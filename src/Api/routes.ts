// deno-lint-ignore-file no-explicit-any
import { Router, Context } from "https://deno.land/x/oak/mod.ts";
import CV from "../CV/CV.ts";
import CVFactory from "../CV/CVFactory.ts";
import ImportService from "../CV/ImportService.ts";
import ExportService from "../CV/ExportService.ts";
import TuningService from "../Tuning/TuningService.ts";
import Advert from "../Tuning/Advert.ts";
import LLMStructureFixerService from "../LLMCommunication/LLMStructureFixerService.ts";
import Env from "../Core/Env.ts";

export interface ApiDependencies {
    importService?: ImportService;
    exportService?: ExportService;
    tuningServiceFactory?: () => { tuneCV(cv: CV, advert: Advert | null): Promise<CV> };
    jsonFixer?: (input: string) => Promise<string>;
    exportsDir?: string;
    assetsDir?: string;
}

class HttpError extends Error {
    constructor(public status: number, message: string, public details?: string) {
        super(message);
    }
}

function resolveExportsDir(override?: string): string {
    if (override) return override;
    try {
        return Env.getExportsPath();
    } catch {
        return `${Deno.cwd()}/exports`;
    }
}

function resolveAssetsDir(override?: string): string {
    if (override) return override;
    try {
        return Env.getAssetsPath();
    } catch {
        return `${Deno.cwd()}/assets`;
    }
}

function sanitizeFilename(raw: string): string {
    const trimmed = raw.trim();
    if (!trimmed || trimmed.includes("/") || trimmed.includes("\\") || trimmed.includes("..")) {
        throw new HttpError(400, "Invalid filename. Path separators and '..' are not allowed.");
    }
    return trimmed;
}

function stripExtension(filename: string, ext: string): string {
    return filename.endsWith(ext) ? filename.slice(0, -ext.length) : filename;
}

function extractCVPayload(body: any): Record<string, any> {
    if (!body || typeof body !== "object" || Array.isArray(body)) {
        throw new HttpError(400, "Request body must be a JSON object.");
    }

    const candidate = body.cv ?? body.json ?? body;
    if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
        throw new HttpError(400, "CV data must be a JSON object.");
    }

    const knownKeys = [
        "name",
        "lastName",
        "location",
        "phone",
        "email",
        "summary",
        "workExperience",
        "education",
        "activities",
        "additional",
        "RODOClause",
        "customHTML",
        "order",
    ];
    const hasAnyKnownKey = knownKeys.some((key) => key in candidate);
    if (!hasAnyKnownKey) {
        throw new HttpError(
            400,
            "Invalid CV payload. Provide CV fields directly or under 'cv' / 'json'.",
        );
    }

    return candidate;
}

async function readJsonBody(ctx: Context): Promise<any> {
    try {
        return await ctx.request.body.json();
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        throw new HttpError(400, "Invalid JSON request body.", message);
    }
}

function getContentTypeForFile(filename: string): string {
    if (filename.endsWith(".html")) return "text/html; charset=utf-8";
    if (filename.endsWith(".json")) return "application/json; charset=utf-8";
    if (filename.endsWith(".txt") || filename.endsWith(".advert")) return "text/plain; charset=utf-8";
    return "application/octet-stream";
}

function safeEnvRead(reader: () => string): string | null {
    try {
        return reader();
    } catch {
        return null;
    }
}

export function createApiRouter(deps: ApiDependencies = {}): Router {
    const router = new Router();
    const importService = deps.importService ?? new ImportService();
    const exportService = deps.exportService ?? new ExportService();
    const tuningServiceFactory = deps.tuningServiceFactory ?? (() => new TuningService());
    const jsonFixer = deps.jsonFixer ?? ((input: string) => LLMStructureFixerService.fixToJSON(input));
    const exportsDir = resolveExportsDir(deps.exportsDir);
    const assetsDir = resolveAssetsDir(deps.assetsDir);

    // Health & system info
    router.get("/api/health", (ctx) => {
        const uptime = Math.floor(performance.now() / 1000);
        ctx.response.body = {
            status: "ok",
            uptimeSeconds: uptime,
            denoVersion: Deno.version.deno,
            config: {
                model: safeEnvRead(() => Env.getModelName()),
                ollamaUrl: safeEnvRead(() => Env.getOllamaURL()),
                exportsDir,
                assetsDir,
            },
        };
    });

    // CV JSON schema & supported sections
    router.get("/api/cv/schema", (ctx) => {
        ctx.response.body = {
            schema: TuningService.getCVStructureAsString().trim(),
            supportedSections: [
                "workExperience",
                "education",
                "activities",
                "additional",
                "RODOClause",
                "customHTML",
            ],
            optionalMetaFields: ["order"],
        };
    });

    // Parse & normalize CV JSON
    router.post("/api/cv/parse", async (ctx) => {
        const body = await readJsonBody(ctx);
        const cvData = extractCVPayload(body);
        const cv = CVFactory.fromJSON(cvData);

        ctx.response.body = {
            cv: cv.toJSON(),
            text: cv.toText(),
        };
    });

    // Render CV JSON -> HTML (also supports ?format=html or Accept: text/html)
    router.post("/api/cv/render/html", async (ctx) => {
        const body = await readJsonBody(ctx);
        const cvData = extractCVPayload(body);
        const cv = CVFactory.fromJSON(cvData);
        const html = await cv.renderFromTemplate();

        const format = ctx.request.url.searchParams.get("format");
        const accept = ctx.request.headers.get("accept") ?? "";
        if (format === "html" || (format !== "json" && accept.includes("text/html") && !accept.includes("application/json"))) {
            ctx.response.headers.set("Content-Type", "text/html; charset=utf-8");
            ctx.response.body = html;
            return;
        }

        ctx.response.body = { html };
    });

    // Backward-compatible endpoint from original src/Api/server.ts
    router.post("/api/json-to-html", async (ctx) => {
        const body = await readJsonBody(ctx);
        const cvData = extractCVPayload(body);
        const cv = CVFactory.fromJSON(cvData);
        const htmlData = await cv.renderFromTemplate();
        ctx.response.body = { result: htmlData };
    });

    // Render CV JSON -> Plain Text
    router.post("/api/cv/render/text", async (ctx) => {
        const body = await readJsonBody(ctx);
        const cvData = extractCVPayload(body);
        const cv = CVFactory.fromJSON(cvData);
        const text = cv.toText();

        const format = ctx.request.url.searchParams.get("format");
        if (format === "text") {
            ctx.response.headers.set("Content-Type", "text/plain; charset=utf-8");
            ctx.response.body = text;
            return;
        }

        ctx.response.body = { text };
    });

    // Import CV from uploaded JSON file (multipart/form-data) or JSON body
    router.post("/api/cv/import", async (ctx) => {
        const contentType = ctx.request.headers.get("content-type") ?? "";
        const renderHtml = ctx.request.url.searchParams.get("renderHtml") === "true";
        let cv: CV;

        if (contentType.includes("multipart/form-data")) {
            const formData = await ctx.request.body.formData();
            const file = formData.get("file");
            if (!(file instanceof File)) {
                throw new HttpError(400, "Missing 'file' field in multipart/form-data request.");
            }
            const rawText = await file.text();
            let parsed: any;
            try {
                parsed = JSON.parse(rawText);
            } catch (err) {
                const message = err instanceof Error ? err.message : String(err);
                throw new HttpError(400, "Uploaded file is not valid JSON.", message);
            }
            cv = CVFactory.fromJSON(extractCVPayload(parsed));
        } else {
            const body = await readJsonBody(ctx);
            if (typeof body.assetFile === "string") {
                const filename = sanitizeFilename(body.assetFile);
                const fullPath = `${assetsDir}/${filename}`;
                try {
                    cv = await importService.importCVFromJSONFile(fullPath);
                } catch (err) {
                    if (err instanceof Deno.errors.NotFound) {
                        throw new HttpError(404, `Asset CV file '${filename}' not found.`);
                    }
                    throw err;
                }
            } else {
                cv = CVFactory.fromJSON(extractCVPayload(body));
            }
        }

        const response: Record<string, any> = {
            cv: cv.toJSON(),
            text: cv.toText(),
        };
        if (renderHtml) {
            response.html = await cv.renderFromTemplate();
        }
        ctx.response.body = response;
    });

    // Tune CV with LLM (with optional job advert, optional HTML rendering, optional save to exports)
    router.post("/api/cv/tune", async (ctx) => {
        const contentType = ctx.request.headers.get("content-type") ?? "";
        let cvData: Record<string, any>;
        let advert: Advert | null = null;
        let renderHtml = true;
        let saveAs: string | null = null;

        if (contentType.includes("multipart/form-data")) {
            const formData = await ctx.request.body.formData();
            const cvFile = formData.get("cv");
            if (!(cvFile instanceof File)) {
                throw new HttpError(400, "Missing 'cv' JSON file in multipart/form-data request.");
            }
            try {
                cvData = extractCVPayload(JSON.parse(await cvFile.text()));
            } catch (err) {
                if (err instanceof HttpError) throw err;
                const message = err instanceof Error ? err.message : String(err);
                throw new HttpError(400, "Invalid JSON in 'cv' file.", message);
            }

            const advertField = formData.get("advert");
            if (advertField instanceof File) {
                const advertText = (await advertField.text()).trim();
                if (advertText) advert = new Advert(advertText);
            } else if (typeof advertField === "string" && advertField.trim()) {
                advert = new Advert(advertField.trim());
            }

            const saveAsField = formData.get("saveAs");
            if (typeof saveAsField === "string" && saveAsField.trim()) {
                saveAs = sanitizeFilename(saveAsField);
            }
            const renderHtmlField = formData.get("renderHtml");
            if (renderHtmlField === "false") {
                renderHtml = false;
            }
        } else {
            const body = await readJsonBody(ctx);
            cvData = extractCVPayload(body);

            if (typeof body.advert === "string" && body.advert.trim()) {
                advert = new Advert(body.advert.trim());
            } else if (typeof body.advertFile === "string" && body.advertFile.trim()) {
                const advertFilename = sanitizeFilename(body.advertFile);
                const advertPath = `${assetsDir}/${advertFilename}`;
                try {
                    advert = await Advert.fromPath(advertPath);
                } catch (err) {
                    if (err instanceof Deno.errors.NotFound) {
                        throw new HttpError(404, `Advert file '${advertFilename}' not found in assets.`);
                    }
                    throw err;
                }
            }

            if (typeof body.renderHtml === "boolean") {
                renderHtml = body.renderHtml;
            }
            if (typeof body.saveAs === "string" && body.saveAs.trim()) {
                saveAs = sanitizeFilename(body.saveAs);
            }
        }

        const cv = CVFactory.fromJSON(cvData);
        const tuningService = tuningServiceFactory();
        const tunedCV = await tuningService.tuneCV(cv, advert);

        const result: Record<string, any> = {
            cv: tunedCV.toJSON(),
            text: tunedCV.toText(),
            usedAdvert: advert !== null,
        };

        if (renderHtml) {
            result.html = await tunedCV.renderFromTemplate();
        }

        if (saveAs) {
            await Deno.mkdir(exportsDir, { recursive: true });
            const baseName = stripExtension(stripExtension(saveAs, ".html"), ".json");
            const htmlFilename = `${baseName}.html`;
            const jsonFilename = `${baseName}.json`;
            const htmlPath = `${exportsDir}/${htmlFilename}`;
            const jsonPath = `${exportsDir}/${jsonFilename}`;

            await exportService.exportHTMLFromCV(tunedCV, baseName, htmlPath);
            await Deno.writeTextFile(jsonPath, JSON.stringify(tunedCV.toJSON(), null, 4));

            result.savedFiles = {
                html: { filename: htmlFilename, url: `/api/exports/${encodeURIComponent(htmlFilename)}` },
                json: { filename: jsonFilename, url: `/api/exports/${encodeURIComponent(jsonFilename)}` },
            };
        }

        ctx.response.body = result;
    });

    // Repair broken JSON using LLMStructureFixerService
    router.post("/api/llm/fix-json", async (ctx) => {
        const body = await readJsonBody(ctx);
        if (typeof body.input !== "string" || !body.input.trim()) {
            throw new HttpError(400, "Field 'input' must be a non-empty string.");
        }

        const fixedRaw = await jsonFixer(body.input);
        let parsed: any = null;
        let isValidJson = false;
        try {
            parsed = JSON.parse(fixedRaw);
            isValidJson = true;
        } catch {
            isValidJson = false;
        }

        ctx.response.body = {
            fixed: fixedRaw,
            validJson: isValidJson,
            parsed,
        };
    });

    // List exported files
    router.get("/api/exports", async (ctx) => {
        const files: Array<{
            filename: string;
            size: number;
            modifiedAt: string | null;
            url: string;
        }> = [];

        try {
            for await (const entry of Deno.readDir(exportsDir)) {
                if (!entry.isFile) continue;
                const stat = await Deno.stat(`${exportsDir}/${entry.name}`);
                files.push({
                    filename: entry.name,
                    size: stat.size,
                    modifiedAt: stat.mtime ? stat.mtime.toISOString() : null,
                    url: `/api/exports/${encodeURIComponent(entry.name)}`,
                });
            }
        } catch (err) {
            if (!(err instanceof Deno.errors.NotFound)) {
                throw err;
            }
        }

        files.sort((a, b) => a.filename.localeCompare(b.filename));
        ctx.response.body = { files };
    });

    // Export CV to HTML (and optionally JSON) in exports directory
    router.post("/api/exports", async (ctx) => {
        const body = await readJsonBody(ctx);
        const cvData = extractCVPayload(body);
        const cv = CVFactory.fromJSON(cvData);

        const rawName = typeof body.filename === "string" && body.filename.trim()
            ? sanitizeFilename(body.filename)
            : `cv_${Date.now()}`;
        const baseName = stripExtension(stripExtension(rawName, ".html"), ".json");
        const saveJson = body.saveJson === true;

        await Deno.mkdir(exportsDir, { recursive: true });
        const htmlFilename = `${baseName}.html`;
        const htmlPath = `${exportsDir}/${htmlFilename}`;
        await exportService.exportHTMLFromCV(cv, baseName, htmlPath);

        const response: Record<string, any> = {
            html: {
                filename: htmlFilename,
                url: `/api/exports/${encodeURIComponent(htmlFilename)}`,
            },
        };

        if (saveJson) {
            const jsonFilename = `${baseName}.json`;
            const jsonPath = `${exportsDir}/${jsonFilename}`;
            await Deno.writeTextFile(jsonPath, JSON.stringify(cv.toJSON(), null, 4));
            response.json = {
                filename: jsonFilename,
                url: `/api/exports/${encodeURIComponent(jsonFilename)}`,
            };
        }

        ctx.response.status = 201;
        ctx.response.body = response;
    });

    // Download / view an exported file
    router.get("/api/exports/:filename", async (ctx) => {
        const filename = sanitizeFilename(ctx.params.filename ?? "");
        const fullPath = `${exportsDir}/${filename}`;
        try {
            const content = await Deno.readTextFile(fullPath);
            ctx.response.headers.set("Content-Type", getContentTypeForFile(filename));
            ctx.response.body = content;
        } catch (err) {
            if (err instanceof Deno.errors.NotFound) {
                throw new HttpError(404, `Export file '${filename}' not found.`);
            }
            throw err;
        }
    });

    // Delete an exported file
    router.delete("/api/exports/:filename", async (ctx) => {
        const filename = sanitizeFilename(ctx.params.filename ?? "");
        const fullPath = `${exportsDir}/${filename}`;
        try {
            await Deno.remove(fullPath);
            ctx.response.body = { deleted: filename };
        } catch (err) {
            if (err instanceof Deno.errors.NotFound) {
                throw new HttpError(404, `Export file '${filename}' not found.`);
            }
            throw err;
        }
    });

    // List available assets (base CVs & adverts)
    router.get("/api/assets", async (ctx) => {
        const cvs: string[] = [];
        const adverts: string[] = [];

        try {
            for await (const entry of Deno.readDir(assetsDir)) {
                if (!entry.isFile) continue;
                if (entry.name.endsWith(".json")) {
                    cvs.push(entry.name);
                } else if (entry.name.endsWith(".txt") || entry.name.endsWith(".advert")) {
                    adverts.push(entry.name);
                }
            }
        } catch (err) {
            if (!(err instanceof Deno.errors.NotFound)) {
                throw err;
            }
        }

        cvs.sort();
        adverts.sort();
        ctx.response.body = { cvs, adverts };
    });

    // Load a CV JSON from assets (preserves raw JSON fields like 'order' after validating via CVFactory)
    router.get("/api/assets/cv/:filename", async (ctx) => {
        const filename = sanitizeFilename(ctx.params.filename ?? "");
        const fullPath = `${assetsDir}/${filename}`;
        try {
            const rawText = await Deno.readTextFile(fullPath);
            const rawJson = JSON.parse(rawText);
            // Validate that it can be constructed into a CV
            CVFactory.fromJSON(rawJson);
            ctx.response.body = {
                filename,
                cv: rawJson,
            };
        } catch (err) {
            if (err instanceof Deno.errors.NotFound) {
                throw new HttpError(404, `Asset CV '${filename}' not found.`);
            }
            throw err;
        }
    });

    // Load an advert text file from assets
    router.get("/api/assets/advert/:filename", async (ctx) => {
        const filename = sanitizeFilename(ctx.params.filename ?? "");
        const fullPath = `${assetsDir}/${filename}`;
        try {
            const advert = await Advert.fromPath(fullPath);
            ctx.response.body = {
                filename,
                text: advert.getTextContent(),
            };
        } catch (err) {
            if (err instanceof Deno.errors.NotFound) {
                throw new HttpError(404, `Advert '${filename}' not found.`);
            }
            throw err;
        }
    });

    return router;
}

export { HttpError };
