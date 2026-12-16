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
const ALLOWED_FORMATS = new Set(["jpeg", "png", "webp", "gif", "avif", "tiff", "svg"]);

function isPrivateOrLoopbackHost(hostname: string): boolean {
    const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
    if (
        host === "localhost" ||
        host === "0.0.0.0" ||
        host === "::1" ||
        host.endsWith(".local") ||
        host.endsWith(".internal")
    ) {
        return true;
    }
    if (/^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host)) {
        return true;
    }
    if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(host)) {
        return true;
    }
    if (/^169\.254\./.test(host)) {
        return true;
    }
    return false;
}

class ImageProcessingService {
    public static async processImage(
        inputBytes: Uint8Array,
        options: ProcessImageOptions = {},
    ): Promise<ProcessedImage> {
        let pipeline = sharp(inputBytes, { failOn: "error" });
        const metadata = await pipeline.metadata();

        if (!metadata.format || !ALLOWED_FORMATS.has(metadata.format)) {
            throw new Error(
                "Unsupported file type. Only image files (PNG, JPEG, WebP, GIF, AVIF, SVG) are allowed.",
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
        let parsed: URL;
        try {
            parsed = new URL(rawUrl);
        } catch {
            throw new Error("Invalid URL format.");
        }

        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
            throw new Error("Only http:// and https:// URLs are supported.");
        }
        if (isPrivateOrLoopbackHost(parsed.hostname)) {
            throw new Error("URLs pointing to localhost or private networks are not allowed.");
        }

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 15_000);
        let res: Response;
        try {
            res = await fetch(parsed.toString(), {
                signal: controller.signal,
                redirect: "follow",
                headers: {
                    "Accept": "image/*,*/*;q=0.8",
                },
            });
        } finally {
            clearTimeout(timeout);
        }

        if (!res.ok) {
            throw new Error(`Failed to fetch image from URL (HTTP ${res.status}).`);
        }

        const contentLengthHeader = res.headers.get("content-length");
        if (contentLengthHeader) {
            const declared = Number(contentLengthHeader);
            if (Number.isFinite(declared) && declared > maxBytes) {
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

        const pathSegment = parsed.pathname.split("/").filter(Boolean).pop() ?? "image";
        const cleanBase = decodeURIComponent(pathSegment).replace(/[^a-zA-Z0-9._-]+/g, "_") || "image";
        const filename = cleanBase.replace(/\.[a-zA-Z0-9]+$/, "") + ".webp";

        return { bytes, filename };
    }
}

export default ImageProcessingService;
