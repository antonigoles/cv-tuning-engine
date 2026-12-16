import sharp from "npm:sharp@0.34.2";

export type ImageResizePreset = "default" | "jobIcon" | "avatar";

export interface ProcessedImage {
    data: Uint8Array;
    mimeType: string;
    sizeBytes: number;
    width: number;
    height: number;
}

export interface ProcessImageOptions {
    preset?: ImageResizePreset;
    width?: number;
    height?: number;
}

export const IMAGE_PRESETS: Record<
    Exclude<ImageResizePreset, "default">,
    { width: number; height: number; fit: "cover" }
> = {
    jobIcon: { width: 100, height: 100, fit: "cover" },
    avatar: { width: 256, height: 256, fit: "cover" },
};

const MAX_DEFAULT_DIMENSION = 1600;
const MAX_INPUT_PIXELS = 25_000_000; // 25 MP cap against decompression bombs
const MAX_REDIRECTS = 3;
const ALLOWED_FORMATS = new Set(["jpeg", "png", "webp", "gif", "avif", "tiff"]);

function isPrivateIpv4(ip: string): boolean {
    const parts = ip.split(".").map(Number);
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
        return false;
    }
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a === 169 && b === 254) return true; // Link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // Private / Docker bridge
    if (a === 192 && b === 168) return true;
    if (a >= 224) return true; // Multicast & reserved
    return false;
}

function isPrivateIpAddress(rawIp: string): boolean {
    const ip = rawIp.toLowerCase().replace(/^\[|\]$/g, "");
    if (isPrivateIpv4(ip)) return true;

    // IPv4-mapped IPv6 (e.g. ::ffff:127.0.0.1)
    if (ip.startsWith("::ffff:")) {
        return isPrivateIpv4(ip.slice(7));
    }

    // IPv6 loopback, unspecified, ULA (fc00::/7), link-local (fe80::/10)
    if (ip === "::" || ip === "::1") return true;
    if (/^f[cd][0-9a-f]{2}:/i.test(ip)) return true;
    if (/^fe[89ab][0-9a-f]:/i.test(ip)) return true;
    return false;
}

function isBlockedHostname(hostname: string): boolean {
    const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
    if (!host) return true;
    if (isPrivateIpAddress(host)) return true;
    if (
        host === "localhost" ||
        host.endsWith(".localhost") ||
        host.endsWith(".local") ||
        host.endsWith(".internal") ||
        host.endsWith(".lan")
    ) {
        return true;
    }
    // Block single-label hostnames (e.g. Docker service names like "db", "redis", "app")
    if (!host.includes(".")) return true;
    return false;
}

async function assertPublicUrl(rawUrl: string): Promise<URL> {
    let parsed: URL;
    try {
        parsed = new URL(rawUrl);
    } catch {
        throw new Error("Invalid URL format.");
    }

    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        throw new Error("Only http:// and https:// URLs are supported.");
    }

    const hostname = parsed.hostname.replace(/^\[|\]$/g, "");
    if (isBlockedHostname(hostname)) {
        throw new Error("URLs pointing to localhost or private networks are not allowed.");
    }

    // If hostname is not a raw IP literal, resolve DNS and verify all A/AAAA records are public
    const isIpv4Literal = /^\d{1,3}(\.\d{1,3}){3}$/.test(hostname);
    const isIpv6Literal = hostname.includes(":");
    if (!isIpv4Literal && !isIpv6Literal) {
        const resolvedIps: string[] = [];
        try {
            resolvedIps.push(...(await Deno.resolveDns(hostname, "A")));
        } catch {
            // No A record
        }
        try {
            resolvedIps.push(...(await Deno.resolveDns(hostname, "AAAA")));
        } catch {
            // No AAAA record
        }

        if (resolvedIps.length === 0) {
            throw new Error("Could not resolve remote hostname.");
        }
        for (const ip of resolvedIps) {
            if (isPrivateIpAddress(ip)) {
                throw new Error("URL resolves to a private or loopback IP address.");
            }
        }
    }

    return parsed;
}

class ImageProcessingService {
    public static async processImage(
        inputBytes: Uint8Array,
        options: ProcessImageOptions = {},
    ): Promise<ProcessedImage> {
        let pipeline = sharp(inputBytes, {
            failOn: "error",
            limitInputPixels: MAX_INPUT_PIXELS,
            animated: false,
        });
        const metadata = await pipeline.metadata();

        if (!metadata.format || !ALLOWED_FORMATS.has(metadata.format)) {
            throw new Error(
                "Unsupported file type. Only raster image files (PNG, JPEG, WebP, GIF, AVIF, TIFF) are allowed.",
            );
        }

        // Auto-orient and strip EXIF/metadata
        pipeline = pipeline.rotate();

        const preset = options.preset ?? "default";
        if (preset === "jobIcon" || preset === "avatar") {
            const target = IMAGE_PRESETS[preset];
            pipeline = pipeline.resize(target.width, target.height, {
                fit: target.fit,
                position: "centre",
            });
        } else if (options.width || options.height) {
            const w = options.width
                ? Math.min(2000, Math.max(16, Math.round(options.width)))
                : undefined;
            const h = options.height
                ? Math.min(2000, Math.max(16, Math.round(options.height)))
                : undefined;
            pipeline = pipeline.resize(w, h, {
                fit: w && h ? "cover" : "inside",
                position: "centre",
            });
        } else {
            pipeline = pipeline.resize(MAX_DEFAULT_DIMENSION, MAX_DEFAULT_DIMENSION, {
                fit: "inside",
                withoutEnlargement: true,
            });
        }

        // Strong WebP compression
        const quality = preset === "jobIcon" ? 58 : 52;
        const { data, info } = await pipeline
            .webp({
                quality,
                effort: 6,
                smartSubsample: true,
            })
            .toBuffer({ resolveWithObject: true });

        const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
        return {
            data: bytes,
            mimeType: "image/webp",
            sizeBytes: bytes.byteLength,
            width: info.width,
            height: info.height,
        };
    }

    public static async fetchImageFromUrl(
        rawUrl: string,
        maxBytes: number,
    ): Promise<{ bytes: Uint8Array; filename: string }> {
        let currentUrl = await assertPublicUrl(rawUrl);
        let res: Response | null = null;

        // Follow redirects manually and re-validate every redirect target against SSRF
        for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
            const controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), 15_000);
            try {
                res = await fetch(currentUrl.toString(), {
                    signal: controller.signal,
                    redirect: "manual",
                    headers: {
                        "Accept": "image/*,*/*;q=0.8",
                    },
                });
            } finally {
                clearTimeout(timeout);
            }

            if (res.status >= 300 && res.status < 400) {
                const location = res.headers.get("location");
                await res.body?.cancel();
                if (!location) {
                    throw new Error("Redirect response missing Location header.");
                }
                if (hop === MAX_REDIRECTS) {
                    throw new Error("Too many redirects while fetching image.");
                }
                const nextUrl = new URL(location, currentUrl).toString();
                currentUrl = await assertPublicUrl(nextUrl);
                continue;
            }
            break;
        }

        if (!res || !res.ok) {
            throw new Error(`Failed to fetch image from URL (HTTP ${res?.status ?? "unknown"}).`);
        }

        const contentLengthHeader = res.headers.get("content-length");
        if (contentLengthHeader) {
            const declared = Number(contentLengthHeader);
            if (Number.isFinite(declared) && declared > maxBytes) {
                await res.body?.cancel();
                throw new Error(
                    `Remote image exceeds the maximum file size limit of ${(maxBytes / (1024 * 1024)).toFixed(1)} MB.`,
                );
            }
        }

        const contentType = (res.headers.get("content-type") ?? "").toLowerCase();
        if (
            contentType &&
            !contentType.startsWith("image/") &&
            !contentType.includes("octet-stream")
        ) {
            await res.body?.cancel();
            throw new Error(`URL did not return an image (Content-Type: ${contentType}).`);
        }

        const reader = res.body?.getReader();
        if (!reader) {
            throw new Error("Empty response body from URL.");
        }

        const chunks: Uint8Array[] = [];
        let total = 0;
        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value) {
                total += value.byteLength;
                if (total > maxBytes) {
                    await reader.cancel();
                    throw new Error(
                        `Remote image exceeds the maximum file size limit of ${(maxBytes / (1024 * 1024)).toFixed(1)} MB.`,
                    );
                }
                chunks.push(value);
            }
        }

        const bytes = new Uint8Array(total);
        let offset = 0;
        for (const chunk of chunks) {
            bytes.set(chunk, offset);
            offset += chunk.byteLength;
        }

        const pathSegment = currentUrl.pathname.split("/").filter(Boolean).pop() ?? "image";
        const cleanBase = decodeURIComponent(pathSegment).replace(/[^a-zA-Z0-9._-]+/g, "_") || "image";
        const filename = cleanBase.replace(/\.[a-zA-Z0-9]+$/, "") + ".webp";

        return { bytes, filename };
    }
}

export { assertPublicUrl, isPrivateIpAddress };
export default ImageProcessingService;
