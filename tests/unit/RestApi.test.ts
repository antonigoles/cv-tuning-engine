// deno-lint-ignore-file no-explicit-any
import sharp from "npm:sharp@0.34.2";
import Server from "../../src/Api/server.ts";
import CV from "../../src/CV/CV.ts";
import CVFactory from "../../src/CV/CVFactory.ts";
import Advert from "../../src/Tuning/Advert.ts";
import {
    CreateCVInput,
    CreateImageInput,
    CVRecord,
    DEFAULT_USER_LIMITS,
    ICVRepository,
    IImageRepository,
    ImageRecord,
    ImageWithDataRecord,
    IUserLimitsRepository,
    UpdateCVInput,
    UpdateImageDataInput,
    UserLimitsRecord,
} from "../../src/Database/types.ts";
import { AuthSession, IAuthService } from "../../src/Auth/AuthService.ts";
import { assertPublicUrl, isPrivateIpAddress } from "../../src/Images/ImageProcessingService.ts";

function assert(condition: unknown, message = ""): void {
    if (!condition) {
        throw new Error(`Assertion failed: ${message}`);
    }
}

function assertEquals<T>(actual: T, expected: T, message = ""): void {
    if (actual !== expected) {
        throw new Error(
            `Assertion failed${message ? ` (${message})` : ""}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
        );
    }
}

class StubAuthService implements IAuthService {
    private sessions = new Map<string, AuthSession>();
    constructor(private googleEnabled = false) {}

    registerToken(token: string, session: AuthSession): void {
        this.sessions.set(token, session);
    }

    isGoogleEnabled(): boolean {
        return this.googleEnabled;
    }

    async handleRequest(_request: Request): Promise<Response> {
        return new Response(JSON.stringify({ ok: true }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
        });
    }

    async getSession(headers: Headers): Promise<AuthSession | null> {
        const cookie = headers.get("cookie") ?? "";
        const match = cookie.match(/test_session=([^;]+)/);
        if (!match) return null;
        return this.sessions.get(match[1]) ?? null;
    }
}

class InMemoryCVRepository implements ICVRepository {
    private cvs = new Map<string, CVRecord>();

    async listByUserId(userId: string): Promise<CVRecord[]> {
        return Array.from(this.cvs.values()).filter((c) => c.userId === userId);
    }
    async countByUserId(userId: string): Promise<number> {
        return (await this.listByUserId(userId)).length;
    }
    async findById(id: string): Promise<CVRecord | null> {
        return this.cvs.get(id) ?? null;
    }
    async findByIdForUser(userId: string, cvId: string): Promise<CVRecord | null> {
        const cv = this.cvs.get(cvId);
        return cv && cv.userId === userId ? cv : null;
    }
    async create(input: CreateCVInput): Promise<CVRecord> {
        const now = new Date().toISOString();
        const rec: CVRecord = {
            id: crypto.randomUUID(),
            userId: input.userId,
            title: input.title,
            data: structuredClone(input.data),
            createdAt: now,
            updatedAt: now,
        };
        this.cvs.set(rec.id, rec);
        return rec;
    }
    async update(userId: string, cvId: string, input: UpdateCVInput): Promise<CVRecord | null> {
        const existing = await this.findByIdForUser(userId, cvId);
        if (!existing) return null;
        const updated: CVRecord = {
            ...existing,
            title: input.title ?? existing.title,
            data: input.data ? structuredClone(input.data) : existing.data,
            updatedAt: new Date().toISOString(),
        };
        this.cvs.set(cvId, updated);
        return updated;
    }
    async delete(userId: string, cvId: string): Promise<boolean> {
        const existing = await this.findByIdForUser(userId, cvId);
        if (!existing) return false;
        return this.cvs.delete(cvId);
    }
}

class InMemoryUserLimitsRepository implements IUserLimitsRepository {
    private overrides = new Map<string, Partial<UserLimitsRecord>>();

    setForUser(userId: string, override: Partial<UserLimitsRecord>): void {
        this.overrides.set(userId, override);
    }

    async getOrCreateForUser(userId: string): Promise<UserLimitsRecord> {
        return {
            userId,
            ...DEFAULT_USER_LIMITS,
            ...(this.overrides.get(userId) ?? {}),
            updatedAt: new Date().toISOString(),
        };
    }
}

class InMemoryImageRepository implements IImageRepository {
    private images = new Map<string, ImageWithDataRecord>();

    async listByUserId(userId: string): Promise<ImageRecord[]> {
        return Array.from(this.images.values())
            .filter((img) => img.userId === userId)
            .map(({ data: _d, ...meta }) => meta);
    }
    async getTotalBytesByUserId(userId: string): Promise<number> {
        let total = 0;
        for (const img of this.images.values()) {
            if (img.userId === userId) total += img.sizeBytes;
        }
        return total;
    }
    async findPublicById(imageId: string): Promise<ImageWithDataRecord | null> {
        return this.images.get(imageId) ?? null;
    }
    async findByIdForUser(userId: string, imageId: string): Promise<ImageWithDataRecord | null> {
        const found = this.images.get(imageId);
        return found && found.userId === userId ? found : null;
    }
    async create(input: CreateImageInput): Promise<ImageRecord> {
        const rec: ImageWithDataRecord = {
            id: crypto.randomUUID(),
            ...input,
            createdAt: new Date().toISOString(),
        };
        this.images.set(rec.id, rec);
        const { data: _d, ...meta } = rec;
        return meta;
    }
    async updateData(
        userId: string,
        imageId: string,
        input: UpdateImageDataInput,
    ): Promise<ImageRecord | null> {
        const existing = await this.findByIdForUser(userId, imageId);
        if (!existing) return null;
        const updated: ImageWithDataRecord = {
            ...existing,
            ...input,
        };
        this.images.set(imageId, updated);
        const { data: _d, ...meta } = updated;
        return meta;
    }
    async delete(userId: string, imageId: string): Promise<boolean> {
        const existing = await this.findByIdForUser(userId, imageId);
        if (!existing) return false;
        return this.images.delete(imageId);
    }
}

const sampleCV = {
    name: "Jan",
    lastName: "Kowalski",
    location: "Wrocław, Poland",
    phone: "+48 123 456 789",
    email: "jan@example.com",
    summary: "Backend developer",
    workExperience: [
        {
            company: "Acme Corp",
            jobTitle: "Software Engineer",
            location: "Wrocław",
            date: "2024 - Now",
            bulletPoints: ["Built REST APIs in TypeScript and Deno"],
        },
    ],
    education: [
        {
            schoolName: "University of Wrocław",
            degree: "BSc",
            location: "Wrocław",
            date: "2020 - 2024",
            description: "Computer Science",
        },
    ],
    activities: [],
    additional: [
        {
            title: "Skills",
            content: "TypeScript, Deno, PostgreSQL",
        },
    ],
};

async function createTestContext(disableRateLimit = true) {
    const tuneCalls: Array<{ cvName: string; advertText: string | null }> = [];
    const cvRepository = new InMemoryCVRepository();
    const limitsRepository = new InMemoryUserLimitsRepository();
    const imageRepository = new InMemoryImageRepository();
    const authService = new StubAuthService(true);
    authService.registerToken("alice-token", {
        user: { id: "user_alice", email: "alice@example.com", name: "Alice" },
        session: { id: "sess_alice", expiresAt: new Date(Date.now() + 3600_000).toISOString() },
    });
    authService.registerToken("bob-token", {
        user: { id: "user_bob", email: "bob@example.com", name: "Bob" },
        session: { id: "sess_bob", expiresAt: new Date(Date.now() + 3600_000).toISOString() },
    });

    const samplePngBytes = new Uint8Array(
        await sharp({
            create: {
                width: 400,
                height: 300,
                channels: 4,
                background: { r: 91, g: 140, b: 255, alpha: 1 },
            },
        }).png().toBuffer(),
    );

    const server = Server.create(0, {
        authService,
        cvRepository,
        limitsRepository,
        imageRepository,
        disableRateLimit,
        imageFetcher: async (_url: string, maxBytes: number) => {
            if (samplePngBytes.byteLength > maxBytes) {
                throw new Error("Remote image exceeds the maximum file size limit");
            }
            return { bytes: samplePngBytes, filename: "remote_logo.webp" };
        },
        dbHealthCheck: async () => true,
        tuningServiceFactory: () => ({
            async tuneCV(cv: CV, advert: Advert | null): Promise<CV> {
                const json = cv.toJSON();
                tuneCalls.push({
                    cvName: json.name,
                    advertText: advert ? advert.getTextContent() : null,
                });
                json.summary = advert
                    ? `Tuned for advert: ${advert.getTextContent()}`
                    : "Universally tuned summary";
                return CVFactory.fromJSON(json);
            },
        }),
        jsonFixer: async (input: string) => {
            return JSON.stringify({ fixedFrom: input.trim(), ok: true });
        },
    });

    const app = server.getApp();
    const aliceCookie = { Cookie: "test_session=alice-token" };
    const bobCookie = { Cookie: "test_session=bob-token" };

    async function req(path: string, init?: RequestInit): Promise<Response> {
        const res = await app.handle(new Request(`http://localhost:8080${path}`, init));
        assert(res !== undefined, `No response returned for ${path}`);
        return res!;
    }

    return { req, tuneCalls, limitsRepository, samplePngBytes, aliceCookie, bobCookie };
}

Deno.test("GET /api/health minimizes info and sets security headers", async () => {
    const { req } = await createTestContext();
    const healthRes = await req("/api/health");
    assertEquals(healthRes.status, 200);
    assertEquals(healthRes.headers.get("x-content-type-options"), "nosniff");
    assertEquals(healthRes.headers.get("x-frame-options"), "DENY");
    assertEquals(healthRes.headers.get("referrer-policy"), "no-referrer");

    const health = await healthRes.json();
    assertEquals(health.status, "ok");
    assertEquals(health.database, "connected");
    assertEquals(health.config, undefined, "health must not leak internal paths/config");
    assertEquals(health.denoVersion, undefined, "health must not leak runtime version");

    const schemaRes = await req("/api/cv/schema");
    assertEquals(schemaRes.status, 200);
    const schema = await schemaRes.json();
    assert(schema.schema.includes("workExperience"), "schema should mention workExperience");
});

Deno.test("CORS rejects untrusted origins and allows configured origin", async () => {
    const { req } = await createTestContext();

    // Untrusted origin must NOT receive Access-Control-Allow-Origin or Credentials
    const evilRes = await req("/api/health", {
        headers: { Origin: "https://evil.example.com" },
    });
    assertEquals(evilRes.headers.get("access-control-allow-origin"), null);
    assertEquals(evilRes.headers.get("access-control-allow-credentials"), null);

    // Configured origin (http://localhost:8080) is allowed
    const okRes = await req("/api/health", {
        headers: { Origin: "http://localhost:8080" },
    });
    assertEquals(okRes.headers.get("access-control-allow-origin"), "http://localhost:8080");
    assertEquals(okRes.headers.get("access-control-allow-credentials"), "true");
});

Deno.test("Protected endpoints reject unauthenticated requests and removed /api/exports & /api/assets return 404", async () => {
    const { req } = await createTestContext();

    assertEquals((await req("/api/exports")).status, 404);
    assertEquals((await req("/api/assets")).status, 404);
    assertEquals((await req("/api/me")).status, 401);
    assertEquals((await req("/api/me/cvs")).status, 401);

    for (const path of ["/api/cv/render/html", "/api/cv/tune", "/api/cv/generate-prompt", "/api/llm/fix-json"]) {
        const res = await req(path, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(sampleCV),
        });
        assertEquals(res.status, 401, `${path} should require authentication`);
    }
});

Deno.test("Authenticated CV render preserves inline HTML while enforcing CSP and sanitizing iconUrl", async () => {
    const { req, aliceCookie } = await createTestContext();
    const richCV = {
        ...sampleCV,
        font: "Inter",
        lineHeight: 1.55,
        letterSpacing: 0.4,
        summary: "Built <strong>high-scale</strong> systems",
        workExperience: [
            {
                company: "Acme Corp",
                jobTitle: "Dev",
                location: "Remote",
                date: "2025",
                bulletPoints: ["Optimized <b>PostgreSQL</b> queries by 50%"],
                iconUrl: "javascript:alert(1)",
            },
        ],
    };

    const res = await req("/api/cv/render/html?format=html", {
        method: "POST",
        headers: { ...aliceCookie, "Content-Type": "application/json" },
        body: JSON.stringify(richCV),
    });
    assertEquals(res.status, 200);
    assert(
        (res.headers.get("content-security-policy") ?? "").includes("default-src 'none'"),
        "rendered HTML should still enforce strict CSP blocking scripts",
    );
    const html = await res.text();
    assert(html.includes("<strong>high-scale</strong>"), "inline HTML in summary should be preserved");
    assert(html.includes("<b>PostgreSQL</b>"), "inline HTML in bulletPoints should be preserved");
    assert(html.includes('font-family: "Inter", sans-serif;'), "selected CV font should be applied");
    assert(html.includes("line-height: 1.55;"), "lineHeight should be applied");
    assert(html.includes("letter-spacing: 0.4px;"), "letterSpacing should be applied");
    assert(html.includes("family=Inter"), "Google Fonts stylesheet for Inter should be included");
    assert(!html.includes("javascript:alert"), "javascript: iconUrl must still be stripped");
});

Deno.test("Authenticated /api/cv/parse, render/text, import, tune, fix-json, and generate-prompt", async () => {
    const { req, aliceCookie } = await createTestContext();

    // Parse
    const parseRes = await req("/api/cv/parse", {
        method: "POST",
        headers: { ...aliceCookie, "Content-Type": "application/json" },
        body: JSON.stringify(sampleCV),
    });
    assertEquals(parseRes.status, 200);
    assertEquals((await parseRes.json()).cv.name, "Jan");

    // Render text
    const textRes = await req("/api/cv/render/text?format=text", {
        method: "POST",
        headers: { ...aliceCookie, "Content-Type": "application/json" },
        body: JSON.stringify(sampleCV),
    });
    assertEquals(textRes.status, 200);
    assert((await textRes.text()).includes("Jan Kowalski"));

    // Import multipart
    const form = new FormData();
    form.append("file", new File([JSON.stringify(sampleCV)], "cv.json", { type: "application/json" }));
    const impRes = await req("/api/cv/import?renderHtml=true", {
        method: "POST",
        headers: aliceCookie,
        body: form,
    });
    assertEquals(impRes.status, 200);
    assertEquals((await impRes.json()).cv.email, "jan@example.com");

    // Tune
    const tuneRes = await req("/api/cv/tune", {
        method: "POST",
        headers: { ...aliceCookie, "Content-Type": "application/json" },
        body: JSON.stringify({ cv: sampleCV, advert: "Senior Deno Dev" }),
    });
    assertEquals(tuneRes.status, 200);
    assertEquals((await tuneRes.json()).usedAdvert, true);

    // Fix JSON
    const fixRes = await req("/api/llm/fix-json", {
        method: "POST",
        headers: { ...aliceCookie, "Content-Type": "application/json" },
        body: JSON.stringify({ input: "{broken" }),
    });
    assertEquals(fixRes.status, 200);
    assertEquals((await fixRes.json()).validJson, true);

    // Generate prompt with targetLanguage
    const promptRes = await req("/api/cv/generate-prompt", {
        method: "POST",
        headers: { ...aliceCookie, "Content-Type": "application/json" },
        body: JSON.stringify({
            cv: sampleCV,
            advert: "Senior Deno & PostgreSQL Developer",
            aggression: "light_polish",
            targetLanguage: "German",
        }),
    });
    assertEquals(promptRes.status, 200);
    const promptBody = await promptRes.json();
    assertEquals(promptBody.targetLanguage, "German");
    assert(promptBody.prompt.includes("TRANSLATE & WRITE ALL CV CONTENT IN GERMAN"));
});

Deno.test("Session-scoped /api/me/cvs enforces isolation, title length, and atomic maxCvs under concurrency", async () => {
    const { req, limitsRepository, aliceCookie, bobCookie } = await createTestContext();
    limitsRepository.setForUser("user_alice", { maxCvs: 2, maxCvChars: 1500 });

    // Oversized title rejected -> 400
    const longTitleRes = await req("/api/me/cvs", {
        method: "POST",
        headers: { ...aliceCookie, "Content-Type": "application/json" },
        body: JSON.stringify({ title: "A".repeat(150), data: sampleCV }),
    });
    assertEquals(longTitleRes.status, 400);

    // Concurrency / TOCTOU test: send 5 parallel creates when maxCvs = 2
    const parallelCreates = await Promise.all(
        [1, 2, 3, 4, 5].map((i) =>
            req("/api/me/cvs", {
                method: "POST",
                headers: { ...aliceCookie, "Content-Type": "application/json" },
                body: JSON.stringify({ title: `CV ${i}`, data: sampleCV }),
            }),
        ),
    );
    const createdCount = parallelCreates.filter((r) => r.status === 201).length;
    const rejectedCount = parallelCreates.filter((r) => r.status === 403).length;
    assertEquals(createdCount, 2, "atomic per-user lock must allow exactly maxCvs=2");
    assertEquals(rejectedCount, 3, "remaining concurrent creates must get 403");

    const aliceList = await (await req("/api/me/cvs", { headers: aliceCookie })).json();
    assertEquals(aliceList.cvs.length, 2);

    // Bob cannot access Alice's CV
    const firstId = aliceList.cvs[0].id;
    assertEquals((await req(`/api/me/cvs/${firstId}`, { headers: bobCookie })).status, 404);
});

Deno.test("Per-user image limits, upload, URL import, resize, public serving, and SSRF protection", async () => {
    const { req, limitsRepository, samplePngBytes, aliceCookie, bobCookie } = await createTestContext();
    limitsRepository.setForUser("user_alice", {
        maxFileSizeBytes: 500_000,
        maxTotalStorageBytes: 50_000,
    });

    // SSRF guard blocks private IPs, localhost, Docker single-label hostnames, IPv6 ULA
    assertEquals(isPrivateIpAddress("127.0.0.1"), true);
    assertEquals(isPrivateIpAddress("172.18.0.2"), true);
    assertEquals(isPrivateIpAddress("169.254.169.254"), true);
    assertEquals(isPrivateIpAddress("::ffff:127.0.0.1"), true);
    assertEquals(isPrivateIpAddress("fc00::1"), true);
    assertEquals(isPrivateIpAddress("8.8.8.8"), false);

    for (const badUrl of [
        "http://localhost:11434/api/tags",
        "http://db:5432/",
        "http://169.254.169.254/latest/meta-data/",
        "file:///etc/passwd",
    ]) {
        let threw = false;
        try {
            await assertPublicUrl(badUrl);
        } catch {
            threw = true;
        }
        assert(threw, `assertPublicUrl must reject ${badUrl}`);
    }

    // Upload image from file -> compressed WebP
    const form = new FormData();
    form.append("file", new File([samplePngBytes], "logo.png", { type: "image/png" }));
    const uploadRes = await req("/api/me/images", {
        method: "POST",
        headers: aliceCookie,
        body: form,
    });
    assertEquals(uploadRes.status, 201);
    const uploaded = await uploadRes.json();
    assertEquals(uploaded.image.mimeType, "image/webp");

    // Public image serving works without auth + sets nosniff
    const publicRes = await req(uploaded.image.path);
    assertEquals(publicRes.status, 200);
    assertEquals(publicRes.headers.get("content-type"), "image/webp");
    assertEquals(publicRes.headers.get("x-content-type-options"), "nosniff");

    // Resize to jobIcon (100x100)
    const resizeRes = await req(`/api/me/images/${uploaded.image.id}/resize`, {
        method: "POST",
        headers: { ...aliceCookie, "Content-Type": "application/json" },
        body: JSON.stringify({ preset: "jobIcon" }),
    });
    assertEquals(resizeRes.status, 200);
    const resized = await resizeRes.json();
    assertEquals(resized.image.width, 100);
    assertEquals(resized.image.height, 100);

    // URL import
    const urlRes = await req("/api/me/images/from-url", {
        method: "POST",
        headers: { ...aliceCookie, "Content-Type": "application/json" },
        body: JSON.stringify({ url: "https://example.com/logo.png", preset: "jobIcon" }),
    });
    assertEquals(urlRes.status, 201);

    // Bob cannot delete Alice's image
    assertEquals(
        (await req(`/api/me/images/${uploaded.image.id}`, {
            method: "DELETE",
            headers: bobCookie,
        })).status,
        404,
    );

    // Alice deletes image
    assertEquals(
        (await req(`/api/me/images/${uploaded.image.id}`, {
            method: "DELETE",
            headers: aliceCookie,
        })).status,
        200,
    );
    assertEquals((await req(uploaded.image.path)).status, 404);
});

Deno.test("Static UI serves sandboxed preview iframe", async () => {
    const { req } = await createTestContext();
    const indexRes = await req("/");
    assertEquals(indexRes.status, 200);
    const indexHtml = await indexRes.text();
    assert(indexHtml.includes('id="jsonEditor"'), "index.html should contain JSON editor");
    assert(
        indexHtml.includes('sandbox="allow-same-origin allow-modals"'),
        "preview iframe must have sandbox without allow-scripts",
    );
});
