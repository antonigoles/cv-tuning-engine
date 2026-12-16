// deno-lint-ignore-file no-explicit-any
import Server from "../../src/Api/server.ts";
import CV from "../../src/CV/CV.ts";
import CVFactory from "../../src/CV/CVFactory.ts";
import Advert from "../../src/Tuning/Advert.ts";
import {
    CreateCVInput,
    CreateUserInput,
    CVRecord,
    DuplicateEmailError,
    ICVRepository,
    IUserRepository,
    UpdateCVInput,
    UpdateUserInput,
    UserRecord,
} from "../../src/Database/types.ts";

class InMemoryUserRepository implements IUserRepository {
    private users = new Map<string, UserRecord>();
    constructor(private onDeleteUser?: (userId: string) => void) {}

    async list(): Promise<UserRecord[]> {
        return Array.from(this.users.values());
    }
    async findById(id: string): Promise<UserRecord | null> {
        return this.users.get(id) ?? null;
    }
    async findByEmail(email: string): Promise<UserRecord | null> {
        const lower = email.toLowerCase();
        for (const u of this.users.values()) {
            if (u.email.toLowerCase() === lower) return u;
        }
        return null;
    }
    async create(input: CreateUserInput): Promise<UserRecord> {
        if (await this.findByEmail(input.email)) {
            throw new DuplicateEmailError(input.email);
        }
        const now = new Date().toISOString();
        const user: UserRecord = {
            id: crypto.randomUUID(),
            email: input.email,
            name: input.name,
            createdAt: now,
            updatedAt: now,
        };
        this.users.set(user.id, user);
        return user;
    }
    async update(id: string, input: UpdateUserInput): Promise<UserRecord | null> {
        const existing = this.users.get(id);
        if (!existing) return null;
        if (input.email && input.email.toLowerCase() !== existing.email.toLowerCase()) {
            if (await this.findByEmail(input.email)) {
                throw new DuplicateEmailError(input.email);
            }
        }
        const updated: UserRecord = {
            ...existing,
            email: input.email ?? existing.email,
            name: input.name ?? existing.name,
            updatedAt: new Date().toISOString(),
        };
        this.users.set(id, updated);
        return updated;
    }
    async delete(id: string): Promise<boolean> {
        const existed = this.users.delete(id);
        if (existed) this.onDeleteUser?.(id);
        return existed;
    }
}

class InMemoryCVRepository implements ICVRepository {
    private cvs = new Map<string, CVRecord>();

    deleteByUserId(userId: string): void {
        for (const [id, cv] of this.cvs.entries()) {
            if (cv.userId === userId) this.cvs.delete(id);
        }
    }
    async listByUserId(userId: string): Promise<CVRecord[]> {
        return Array.from(this.cvs.values()).filter((c) => c.userId === userId);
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
    const userRepository = new InMemoryUserRepository((uid) => cvRepository.deleteByUserId(uid));
    const server = Server.create(0, {
        exportsDir: tempExportsDir,
        assetsDir: tempAssetsDir,
        userRepository,
        cvRepository,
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

    return { req, tuneCalls, cleanup, tempExportsDir, tempAssetsDir };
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

Deno.test("Users CRUD and multiple CVs per user stored in DB", async () => {
    const { req, cleanup } = await createTestContext();
    try {
        // Create user
        const createUserRes = await req("/api/users", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: "antoni@example.com", name: "Antoni" }),
        });
        assertEquals(createUserRes.status, 201);
        const { user } = await createUserRes.json();
        assertEquals(user.email, "antoni@example.com");

        // Duplicate email -> 409
        const dupRes = await req("/api/users", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: "ANTONI@example.com", name: "Other" }),
        });
        assertEquals(dupRes.status, 409);

        // Invalid UUID -> 400
        const badUuidRes = await req("/api/users/not-a-uuid");
        assertEquals(badUuidRes.status, 400);

        // Update user
        const updUserRes = await req(`/api/users/${user.id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name: "Antoni Goles" }),
        });
        assertEquals(updUserRes.status, 200);
        assertEquals((await updUserRes.json()).user.name, "Antoni Goles");

        // Create multiple CVs for the same user
        const cv1Res = await req(`/api/users/${user.id}/cvs`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ title: "Backend CV", data: sampleCV }),
        });
        assertEquals(cv1Res.status, 201);
        const { cv: cv1 } = await cv1Res.json();

        const cv2Res = await req(`/api/users/${user.id}/cvs`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                title: "Systems CV",
                data: { ...sampleCV, summary: "Systems Engineer" },
            }),
        });
        assertEquals(cv2Res.status, 201);
        const { cv: cv2 } = await cv2Res.json();

        // List CVs for user -> 2 CVs
        const listRes = await req(`/api/users/${user.id}/cvs`);
        assertEquals(listRes.status, 200);
        const { cvs } = await listRes.json();
        assertEquals(cvs.length, 2);

        // Render stored CV to HTML
        const htmlRes = await req(`/api/users/${user.id}/cvs/${cv1.id}/html`);
        assertEquals(htmlRes.status, 200);
        assert((await htmlRes.text()).includes("Acme Corp"), "stored CV HTML should contain company");

        // Update stored CV
        const updCvRes = await req(`/api/users/${user.id}/cvs/${cv1.id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ title: "Backend CV v2" }),
        });
        assertEquals(updCvRes.status, 200);
        assertEquals((await updCvRes.json()).cv.title, "Backend CV v2");

        // Tune stored CV and save as a 3rd CV for the user
        const tuneRes = await req(`/api/users/${user.id}/cvs/${cv1.id}/tune`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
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

        const listAfterTune = await (await req(`/api/users/${user.id}/cvs`)).json();
        assertEquals(listAfterTune.cvs.length, 3);

        // Delete one CV
        const delCvRes = await req(`/api/users/${user.id}/cvs/${cv2.id}`, { method: "DELETE" });
        assertEquals(delCvRes.status, 200);

        // Delete user (cascades remaining CVs)
        const delUserRes = await req(`/api/users/${user.id}`, { method: "DELETE" });
        assertEquals(delUserRes.status, 200);

        const missingUserRes = await req(`/api/users/${user.id}`);
        assertEquals(missingUserRes.status, 404);
    } finally {
        await cleanup();
    }
});
