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

function assert(condition: unknown, message: string): void {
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

async function createTestContext() {
    const tempExportsDir = await Deno.makeTempDir({ prefix: "cv_api_exports_" });
    const tempAssetsDir = await Deno.makeTempDir({ prefix: "cv_api_assets_" });

    await Deno.writeTextFile(`${tempAssetsDir}/sample_cv.json`, JSON.stringify(sampleCV, null, 2));
    await Deno.writeTextFile(`${tempAssetsDir}/sample_advert.txt`, "Looking for a TypeScript & Deno Backend Engineer.");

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
        exportsDir: tempExportsDir,
        assetsDir: tempAssetsDir,
        authService,
        cvRepository,
        limitsRepository,
        imageRepository,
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

    async function req(path: string, init?: RequestInit): Promise<Response> {
        const res = await app.handle(new Request(`http://localhost:8080${path}`, init));
        assert(res !== undefined, `No response returned for ${path}`);
        return res!;
    }

    async function cleanup() {
        await Deno.remove(tempExportsDir, { recursive: true });
        await Deno.remove(tempAssetsDir, { recursive: true });
    }

    return { req, tuneCalls, cleanup, tempExportsDir, tempAssetsDir, limitsRepository, samplePngBytes };
}

Deno.test("GET /api/health and GET /api/cv/schema", async () => {
    const { req, cleanup } = await createTestContext();
    try {
        const healthRes = await req("/api/health");
        assertEquals(healthRes.status, 200);
        const health = await healthRes.json();
        assertEquals(health.status, "ok");
        assert(typeof health.denoVersion === "string", "denoVersion should be string");

        const schemaRes = await req("/api/cv/schema");
        assertEquals(schemaRes.status, 200);
        const schema = await schemaRes.json();
        assert(schema.schema.includes("workExperience"), "schema should mention workExperience");
        assert(schema.supportedSections.includes("RODOClause"), "should list RODOClause");
    } finally {
        await cleanup();
    }
});

Deno.test("POST /api/cv/parse, /api/cv/render/html, /api/json-to-html, /api/cv/render/text", async () => {
    const { req, cleanup } = await createTestContext();
    try {
        // Parse
        const parseRes = await req("/api/cv/parse", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(sampleCV),
        });
        assertEquals(parseRes.status, 200);
        const parsed = await parseRes.json();
        assertEquals(parsed.cv.name, "Jan");
        assert(parsed.text.includes("Jan Kowalski"), "text should contain full name");

        // Invalid payload
        const badRes = await req("/api/cv/parse", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ foo: "bar" }),
        });
        assertEquals(badRes.status, 400);

        // Render HTML as JSON
        const htmlJsonRes = await req("/api/cv/render/html", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ cv: sampleCV }),
        });
        assertEquals(htmlJsonRes.status, 200);
        const htmlJson = await htmlJsonRes.json();
        assert(htmlJson.html.includes("Jan"), "HTML should include name");
        assert(htmlJson.html.includes("Acme Corp"), "HTML should include company");

        // Render HTML directly (?format=html)
        const htmlRawRes = await req("/api/cv/render/html?format=html", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(sampleCV),
        });
        assertEquals(htmlRawRes.status, 200);
        assert(
            (htmlRawRes.headers.get("content-type") ?? "").includes("text/html"),
            "should return text/html",
        );
        const htmlRaw = await htmlRawRes.text();
        assert(htmlRaw.includes("Jan"), "raw HTML should include name");

        // Backward-compatible /api/json-to-html
        const legacyRes = await req("/api/json-to-html", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ json: sampleCV }),
        });
        assertEquals(legacyRes.status, 200);
        const legacy = await legacyRes.json();
        assert(legacy.result.includes("Acme Corp"), "legacy result should contain company");

        // Render Text
        const textRes = await req("/api/cv/render/text?format=text", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(sampleCV),
        });
        assertEquals(textRes.status, 200);
        const plainText = await textRes.text();
        assert(plainText.includes("Jan Kowalski"), "plain text should include full name");
    } finally {
        await cleanup();
    }
});

Deno.test("POST /api/cv/import (multipart and assetFile)", async () => {
    const { req, cleanup } = await createTestContext();
    try {
        // Multipart upload
        const form = new FormData();
        form.append(
            "file",
            new File([JSON.stringify(sampleCV)], "cv.json", { type: "application/json" }),
        );
        const uploadRes = await req("/api/cv/import?renderHtml=true", {
            method: "POST",
            body: form,
        });
        assertEquals(uploadRes.status, 200);
        const uploaded = await uploadRes.json();
        assertEquals(uploaded.cv.email, "jan@example.com");
        assert(typeof uploaded.html === "string" && uploaded.html.includes("Jan"), "should include rendered HTML");

        // From assetFile
        const assetImportRes = await req("/api/cv/import", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ assetFile: "sample_cv.json" }),
        });
        assertEquals(assetImportRes.status, 200);
        const fromAsset = await assetImportRes.json();
        assertEquals(fromAsset.cv.name, "Jan");
    } finally {
        await cleanup();
    }
});

Deno.test("POST /api/cv/tune (with advert, without advert, advertFile, saveAs)", async () => {
    const { req, tuneCalls, cleanup } = await createTestContext();
    try {
        // Tune with inline advert + saveAs
        const res1 = await req("/api/cv/tune", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                cv: sampleCV,
                advert: "Senior Deno Developer",
                saveAs: "tuned_deno",
            }),
        });
        assertEquals(res1.status, 200);
        const data1 = await res1.json();
        assertEquals(data1.usedAdvert, true);
        assertEquals(data1.cv.summary, "Tuned for advert: Senior Deno Developer");
        assert(typeof data1.html === "string" && data1.html.includes("Senior Deno Developer"), "HTML should reflect tuned summary");
        assertEquals(data1.savedFiles.html.filename, "tuned_deno.html");
        assertEquals(data1.savedFiles.json.filename, "tuned_deno.json");

        // Verify saved files are downloadable via /api/exports/:filename
        const savedHtmlRes = await req(data1.savedFiles.html.url);
        assertEquals(savedHtmlRes.status, 200);
        assert((await savedHtmlRes.text()).includes("Senior Deno Developer"), "saved HTML should match");

        // Tune without advert
        const res2 = await req("/api/cv/tune", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ cv: sampleCV, renderHtml: false }),
        });
        assertEquals(res2.status, 200);
        const data2 = await res2.json();
        assertEquals(data2.usedAdvert, false);
        assertEquals(data2.cv.summary, "Universally tuned summary");
        assertEquals(data2.html, undefined);

        // Tune with advertFile from assets
        const res3 = await req("/api/cv/tune", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ cv: sampleCV, advertFile: "sample_advert.txt" }),
        });
        assertEquals(res3.status, 200);
        const data3 = await res3.json();
        assertEquals(data3.usedAdvert, true);
        assert(data3.cv.summary.includes("TypeScript & Deno"), "should load advert from assets");

        assertEquals(tuneCalls.length, 3);
    } finally {
        await cleanup();
    }
});

Deno.test("POST /api/llm/fix-json", async () => {
    const { req, cleanup } = await createTestContext();
    try {
        const res = await req("/api/llm/fix-json", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ input: "{broken: json" }),
        });
        assertEquals(res.status, 200);
        const data = await res.json();
        assertEquals(data.validJson, true);
        assertEquals(data.parsed.ok, true);

        const badRes = await req("/api/llm/fix-json", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ input: "" }),
        });
        assertEquals(badRes.status, 400);
    } finally {
        await cleanup();
    }
});

Deno.test("Exports CRUD and Assets browsing + security checks", async () => {
    const { req, cleanup } = await createTestContext();
    try {
        // Create export (HTML + JSON)
        const createRes = await req("/api/exports", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ cv: sampleCV, filename: "my_export", saveJson: true }),
        });
        assertEquals(createRes.status, 201);
        const created = await createRes.json();
        assertEquals(created.html.filename, "my_export.html");
        assertEquals(created.json.filename, "my_export.json");

        // List exports
        const listRes = await req("/api/exports");
        assertEquals(listRes.status, 200);
        const listed = await listRes.json();
        assertEquals(listed.files.length, 2);

        // Delete export
        const delRes = await req("/api/exports/my_export.html", { method: "DELETE" });
        assertEquals(delRes.status, 200);
        const missingRes = await req("/api/exports/my_export.html");
        assertEquals(missingRes.status, 404);

        // Path traversal blocked
        const traversalRes = await req("/api/exports/..%2Fmain.ts");
        assertEquals(traversalRes.status, 400);

        // Assets list + read
        const assetsRes = await req("/api/assets");
        assertEquals(assetsRes.status, 200);
        const assets = await assetsRes.json();
        assert(assets.cvs.includes("sample_cv.json"), "should list sample_cv.json");
        assert(assets.adverts.includes("sample_advert.txt"), "should list sample_advert.txt");

        const cvAssetRes = await req("/api/assets/cv/sample_cv.json");
        assertEquals(cvAssetRes.status, 200);
        assertEquals((await cvAssetRes.json()).cv.name, "Jan");

        const advAssetRes = await req("/api/assets/advert/sample_advert.txt");
        assertEquals(advAssetRes.status, 200);
        assert((await advAssetRes.json()).text.includes("TypeScript"), "should read advert text");

        // CORS preflight & unknown API route
        const optRes = await req("/api/health", { method: "OPTIONS" });
        assertEquals(optRes.status, 204);
        assertEquals(optRes.headers.get("access-control-allow-origin"), "*");

        const notFoundRes = await req("/api/does-not-exist");
        assertEquals(notFoundRes.status, 404);
    } finally {
        await cleanup();
    }
});

Deno.test("Static UI files are served on /, /styles.css, /app.js", async () => {
    const { req, cleanup } = await createTestContext();
    try {
        const indexRes = await req("/");
        assertEquals(indexRes.status, 200);
        const indexHtml = await indexRes.text();
        assert(indexHtml.includes('id="jsonEditor"'), "index.html should contain JSON editor");
        assert(indexHtml.includes('id="previewIframe"'), "index.html should contain preview iframe");

        const cssRes = await req("/styles.css");
        assertEquals(cssRes.status, 200);
        assert((await cssRes.text()).includes(".workspace"), "styles.css should be served");

        const jsRes = await req("/app.js");
        assertEquals(jsRes.status, 200);
        assert((await jsRes.text()).includes("/api/cv/render/html"), "app.js should call render endpoint");
    } finally {
        await cleanup();
    }
});

Deno.test("Session-authenticated /api/me and /api/me/cvs with user isolation", async () => {
    const { req, cleanup } = await createTestContext();
    const aliceCookie = { Cookie: "test_session=alice-token" };
    const bobCookie = { Cookie: "test_session=bob-token" };
    try {
        // Providers endpoint
        const provRes = await req("/api/auth/providers");
        assertEquals(provRes.status, 200);
        const prov = await provRes.json();
        assertEquals(prov.authEnabled, true);
        assertEquals(prov.google, true);

        // Unauthenticated requests -> 401
        assertEquals((await req("/api/me")).status, 401);
        assertEquals((await req("/api/me/cvs")).status, 401);

        // Authenticated /api/me returns current user
        const meRes = await req("/api/me", { headers: aliceCookie });
        assertEquals(meRes.status, 200);
        const me = await meRes.json();
        assertEquals(me.user.email, "alice@example.com");

        // Alice creates multiple CVs
        const cv1Res = await req("/api/me/cvs", {
            method: "POST",
            headers: { ...aliceCookie, "Content-Type": "application/json" },
            body: JSON.stringify({ title: "Backend CV", data: sampleCV }),
        });
        assertEquals(cv1Res.status, 201);
        const { cv: cv1 } = await cv1Res.json();

        const cv2Res = await req("/api/me/cvs", {
            method: "POST",
            headers: { ...aliceCookie, "Content-Type": "application/json" },
            body: JSON.stringify({
                title: "Systems CV",
                data: { ...sampleCV, summary: "Systems Engineer" },
            }),
        });
        assertEquals(cv2Res.status, 201);
        const { cv: cv2 } = await cv2Res.json();

        // Alice sees 2 CVs; Bob sees 0 CVs
        const aliceList = await (await req("/api/me/cvs", { headers: aliceCookie })).json();
        assertEquals(aliceList.cvs.length, 2);

        const bobList = await (await req("/api/me/cvs", { headers: bobCookie })).json();
        assertEquals(bobList.cvs.length, 0);

        // Bob CANNOT access, update, or delete Alice's CV
        assertEquals((await req(`/api/me/cvs/${cv1.id}`, { headers: bobCookie })).status, 404);
        assertEquals(
            (await req(`/api/me/cvs/${cv1.id}`, {
                method: "PUT",
                headers: { ...bobCookie, "Content-Type": "application/json" },
                body: JSON.stringify({ title: "Hacked" }),
            })).status,
            404,
        );
        assertEquals(
            (await req(`/api/me/cvs/${cv1.id}`, { method: "DELETE", headers: bobCookie })).status,
            404,
        );

        // Alice renders her stored CV to HTML
        const htmlRes = await req(`/api/me/cvs/${cv1.id}/html`, { headers: aliceCookie });
        assertEquals(htmlRes.status, 200);
        assert((await htmlRes.text()).includes("Acme Corp"), "stored CV HTML should contain company");

        // Alice updates & tunes her CV saving as a 3rd CV
        const updRes = await req(`/api/me/cvs/${cv1.id}`, {
            method: "PUT",
            headers: { ...aliceCookie, "Content-Type": "application/json" },
            body: JSON.stringify({ title: "Backend CV v2" }),
        });
        assertEquals(updRes.status, 200);
        assertEquals((await updRes.json()).cv.title, "Backend CV v2");

        const tuneRes = await req(`/api/me/cvs/${cv1.id}/tune`, {
            method: "POST",
            headers: { ...aliceCookie, "Content-Type": "application/json" },
            body: JSON.stringify({
                advert: "Rust & Deno Engineer",
                saveAsNew: true,
                newTitle: "Backend CV (Rust/Deno)",
            }),
        });
        assertEquals(tuneRes.status, 200);
        const tuned = await tuneRes.json();
        assertEquals(tuned.record.title, "Backend CV (Rust/Deno)");
        assert(tuned.record.id !== cv1.id, "saveAsNew should create a distinct CV record");

        const listAfterTune = await (await req("/api/me/cvs", { headers: aliceCookie })).json();
        assertEquals(listAfterTune.cvs.length, 3);

        // Alice deletes cv2
        const delRes = await req(`/api/me/cvs/${cv2.id}`, {
            method: "DELETE",
            headers: aliceCookie,
        });
        assertEquals(delRes.status, 200);
    } finally {
        await cleanup();
    }
});

Deno.test("POST /api/cv/generate-prompt supports all 4 aggression levels and validation", async () => {
    const { req, cleanup } = await createTestContext();
    try {
        const levels = ["keywords_only", "light_polish", "stretch_truth", "no_limits"];
        for (const aggression of levels) {
            const res = await req("/api/cv/generate-prompt", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    cv: sampleCV,
                    advert: "Looking for Senior Deno & PostgreSQL Developer",
                    aggression,
                    targetLanguage: aggression === "light_polish" ? "German" : undefined,
                }),
            });
            assertEquals(res.status, 200);
            const body = await res.json();
            assertEquals(body.aggression, aggression);
            assert(body.prompt.includes(aggression), `prompt should mention ${aggression}`);
            assert(body.prompt.includes("Senior Deno & PostgreSQL Developer"), "prompt should include advert");
            assert(body.prompt.includes("Acme Corp"), "prompt should include CV JSON");
            if (aggression === "light_polish") {
                assertEquals(body.targetLanguage, "German");
                assert(body.prompt.includes("TRANSLATE & WRITE ALL CV CONTENT IN GERMAN"), "prompt should include translation instruction");
            }
            assert(body.characterCount > 200, "characterCount should be positive");
        }

        // Missing advert -> 400
        const missingAdvert = await req("/api/cv/generate-prompt", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ cv: sampleCV, advert: "   " }),
        });
        assertEquals(missingAdvert.status, 400);

        // Invalid aggression -> 400
        const badAggression = await req("/api/cv/generate-prompt", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ cv: sampleCV, advert: "Dev", aggression: "ultra_mega" }),
        });
        assertEquals(badAggression.status, 400);
    } finally {
        await cleanup();
    }
});

Deno.test("Per-user limits and Image upload, URL import, resize, and public serving", async () => {
    const { req, cleanup, limitsRepository, samplePngBytes } = await createTestContext();
    const aliceCookie = { Cookie: "test_session=alice-token" };
    const bobCookie = { Cookie: "test_session=bob-token" };
    try {
        // Set strict per-user limits for Alice
        limitsRepository.setForUser("user_alice", {
            maxCvs: 1,
            maxCvChars: 1500,
            maxFileSizeBytes: 500_000,
            maxTotalStorageBytes: 50_000,
        });

        // Create 1st CV succeeds
        const cv1 = await req("/api/me/cvs", {
            method: "POST",
            headers: { ...aliceCookie, "Content-Type": "application/json" },
            body: JSON.stringify({ title: "CV 1", data: sampleCV }),
        });
        assertEquals(cv1.status, 201);

        // 2nd CV blocked by maxCvs = 1 -> 403
        const cv2 = await req("/api/me/cvs", {
            method: "POST",
            headers: { ...aliceCookie, "Content-Type": "application/json" },
            body: JSON.stringify({ title: "CV 2", data: sampleCV }),
        });
        assertEquals(cv2.status, 403);

        // Oversized CV blocked by maxCvChars = 1500 -> 413
        const hugeSummary = "x".repeat(2000);
        const cv1Data = await cv1.json();
        const hugeRes = await req(`/api/me/cvs/${cv1Data.cv.id}`, {
            method: "PUT",
            headers: { ...aliceCookie, "Content-Type": "application/json" },
            body: JSON.stringify({ data: { ...sampleCV, summary: hugeSummary } }),
        });
        assertEquals(hugeRes.status, 413);

        // Upload image from file (400x300 PNG -> compressed WebP)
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
        assertEquals(uploaded.image.width, 400);
        assertEquals(uploaded.image.height, 300);

        // Public image URL works WITHOUT auth cookie
        const publicRes = await req(uploaded.image.path);
        assertEquals(publicRes.status, 200);
        assertEquals(publicRes.headers.get("content-type"), "image/webp");

        // Resize existing image to jobIcon (100x100)
        const resizeRes = await req(`/api/me/images/${uploaded.image.id}/resize`, {
            method: "POST",
            headers: { ...aliceCookie, "Content-Type": "application/json" },
            body: JSON.stringify({ preset: "jobIcon" }),
        });
        assertEquals(resizeRes.status, 200);
        const resized = await resizeRes.json();
        assertEquals(resized.image.width, 100);
        assertEquals(resized.image.height, 100);

        // Upload image from URL with preset=jobIcon
        const urlRes = await req("/api/me/images/from-url", {
            method: "POST",
            headers: { ...aliceCookie, "Content-Type": "application/json" },
            body: JSON.stringify({
                url: "https://example.com/logo.png",
                preset: "jobIcon",
            }),
        });
        assertEquals(urlRes.status, 201);
        const fromUrl = await urlRes.json();
        assertEquals(fromUrl.image.width, 100);
        assertEquals(fromUrl.image.height, 100);

        // Bob cannot delete Alice's image -> 404
        assertEquals(
            (await req(`/api/me/images/${uploaded.image.id}`, {
                method: "DELETE",
                headers: bobCookie,
            })).status,
            404,
        );

        // Usage endpoint reports accurate counts
        const usageRes = await req("/api/me/usage", { headers: aliceCookie });
        assertEquals(usageRes.status, 200);
        const usage = await usageRes.json();
        assertEquals(usage.usage.cvsCount, 1);
        assertEquals(usage.usage.imageCount, 2);

        // Alice deletes her image -> 200 and public URL now 404
        assertEquals(
            (await req(`/api/me/images/${uploaded.image.id}`, {
                method: "DELETE",
                headers: aliceCookie,
            })).status,
            200,
        );
        assertEquals((await req(uploaded.image.path)).status, 404);
    } finally {
        await cleanup();
    }
});
