// deno-lint-ignore-file no-explicit-any
import { Router, Context } from "https://deno.land/x/oak/mod.ts";
import CV from "../CV/CV.ts";
import CVFactory from "../CV/CVFactory.ts";
import ImportService from "../CV/ImportService.ts";
import ExportService from "../CV/ExportService.ts";
import TuningService from "../Tuning/TuningService.ts";
import PromptBuilderService, { isValidPromptAggression } from "../Tuning/PromptBuilderService.ts";
import Advert from "../Tuning/Advert.ts";
import LLMStructureFixerService from "../LLMCommunication/LLMStructureFixerService.ts";
import Env from "../Core/Env.ts";
import {
    DEFAULT_USER_LIMITS,
    ICVRepository,
    IImageRepository,
    IUserLimitsRepository,
    UserLimitsRecord,
} from "../Database/types.ts";
import { AuthSession, IAuthService } from "../Auth/AuthService.ts";
import ImageProcessingService, { ImageResizePreset } from "../Images/ImageProcessingService.ts";

export interface ApiDependencies {
    importService?: ImportService;
    exportService?: ExportService;
    tuningServiceFactory?: () => { tuneCV(cv: CV, advert: Advert | null): Promise<CV> };
    jsonFixer?: (input: string) => Promise<string>;
    exportsDir?: string;
    assetsDir?: string;
    cvRepository?: ICVRepository;
    limitsRepository?: IUserLimitsRepository;
    imageRepository?: IImageRepository;
    imageFetcher?: (url: string, maxBytes: number) => Promise<{ bytes: Uint8Array; filename: string }>;
    authService?: IAuthService;
    dbHealthCheck?: () => Promise<boolean>;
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

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function assertValidUuid(value: string | undefined, label: string): string {
    if (!value || !UUID_REGEX.test(value)) {
        throw new HttpError(400, `Invalid ${label} format. Expected a UUID.`);
    }
    return value;
}

function requireRepo<T>(repo: T | undefined): T {
    if (!repo) {
        throw new HttpError(
            503,
            "Database is not configured. Set DATABASE_URL to enable users and CV storage.",
        );
    }
    return repo;
}

export function createApiRouter(deps: ApiDependencies = {}): Router {
    const router = new Router();
    const importService = deps.importService ?? new ImportService();
    const exportService = deps.exportService ?? new ExportService();
    const tuningServiceFactory = deps.tuningServiceFactory ?? (() => new TuningService());
    const jsonFixer = deps.jsonFixer ?? ((input: string) => LLMStructureFixerService.fixToJSON(input));
    const exportsDir = resolveExportsDir(deps.exportsDir);
    const assetsDir = resolveAssetsDir(deps.assetsDir);
    const cvRepo = deps.cvRepository;
    const limitsRepo = deps.limitsRepository;
    const imageRepo = deps.imageRepository;
    const imageFetcher = deps.imageFetcher ?? ImageProcessingService.fetchImageFromUrl;
    const authService = deps.authService;

    async function getLimitsForUser(userId: string): Promise<UserLimitsRecord> {
        if (limitsRepo) {
            return await limitsRepo.getOrCreateForUser(userId);
        }
        return {
            userId,
            ...DEFAULT_USER_LIMITS,
            updatedAt: new Date().toISOString(),
        };
    }

    function assertCvSizeWithinLimit(cvData: Record<string, any>, limits: UserLimitsRecord): void {
        const serializedLength = JSON.stringify(cvData).length;
        if (serializedLength > limits.maxCvChars) {
            throw new HttpError(
                413,
                `CV exceeds the maximum size limit of ${limits.maxCvChars.toLocaleString()} characters (current: ${serializedLength.toLocaleString()}).`,
            );
        }
    }

    function parseImagePreset(raw: unknown): ImageResizePreset {
        if (raw === "jobIcon" || raw === "avatar" || raw === "default") {
            return raw;
        }
        return "default";
    }

    function formatPublicImageUrl(ctx: Context, imageId: string): string {
        const origin = ctx.request.url.origin;
        return `${origin}/api/images/${encodeURIComponent(imageId)}`;
    }

    async function requireSession(ctx: Context): Promise<AuthSession> {
        if (!authService) {
            throw new HttpError(
                503,
                "Authentication is not configured. Set DATABASE_URL to enable auth and user sessions.",
            );
        }
        const session = await authService.getSession(ctx.request.headers);
        if (!session) {
            throw new HttpError(401, "Authentication required. Please sign in.");
        }
        return session;
    }

    // Health & system info
    router.get("/api/health", async (ctx) => {
        const uptime = Math.floor(performance.now() / 1000);
        let database: "connected" | "disconnected" | "not_configured" = "not_configured";
        if (deps.dbHealthCheck) {
            database = (await deps.dbHealthCheck()) ? "connected" : "disconnected";
        } else if (cvRepo) {
            database = "connected";
        }
        ctx.response.body = {
            status: "ok",
            uptimeSeconds: uptime,
            denoVersion: Deno.version.deno,
            database,
            auth: {
                enabled: Boolean(authService),
                google: authService?.isGoogleEnabled() ?? false,
            },
            config: {
                model: safeEnvRead(() => Env.getModelName()),
                ollamaUrl: safeEnvRead(() => Env.getOllamaURL()),
                exportsDir,
                assetsDir,
            },
        };
    });

    // Auth provider capabilities (Google OAuth only)
    router.get("/api/auth/providers", (ctx) => {
        ctx.response.body = {
            authEnabled: Boolean(authService),
            google: authService?.isGoogleEnabled() ?? false,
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

    // Generate a ready-to-copy AI prompt for tailoring a CV to a job advert
    router.post("/api/cv/generate-prompt", async (ctx) => {
        const body = await readJsonBody(ctx);
        const cvData = extractCVPayload(body);
        CVFactory.fromJSON(cvData);

        if (typeof body.advert !== "string" || !body.advert.trim()) {
            throw new HttpError(400, "Field 'advert' must be a non-empty string.");
        }

        const aggression = body.aggression ?? "light_polish";
        if (!isValidPromptAggression(aggression)) {
            throw new HttpError(
                400,
                "Invalid 'aggression' level. Expected one of: keywords_only, light_polish, stretch_truth, no_limits.",
            );
        }

        const targetLanguage = typeof body.targetLanguage === "string" && body.targetLanguage.trim()
            ? body.targetLanguage.trim()
            : null;

        const prompt = PromptBuilderService.buildPrompt(
            cvData,
            body.advert,
            aggression,
            targetLanguage,
        );
        ctx.response.body = {
            prompt,
            aggression,
            targetLanguage,
            characterCount: prompt.length,
        };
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

    // ====================================================
    // Current Authenticated User & Their CVs (/api/me/*)
    // ====================================================

    router.get("/api/me", async (ctx) => {
        const session = await requireSession(ctx);
        const limits = await getLimitsForUser(session.user.id);
        ctx.response.body = {
            user: session.user,
            session: session.session,
            limits,
        };
    });

    router.get("/api/me/usage", async (ctx) => {
        const session = await requireSession(ctx);
        const limits = await getLimitsForUser(session.user.id);
        const cvsCount = cvRepo ? await cvRepo.countByUserId(session.user.id) : 0;
        const images = imageRepo ? await imageRepo.listByUserId(session.user.id) : [];
        const totalImageBytes = images.reduce((sum, img) => sum + img.sizeBytes, 0);

        ctx.response.body = {
            limits,
            usage: {
                cvsCount,
                imageCount: images.length,
                totalImageBytes,
            },
        };
    });

    router.get("/api/me/cvs", async (ctx) => {
        const session = await requireSession(ctx);
        const cvs = requireRepo(cvRepo);
        const list = await cvs.listByUserId(session.user.id);
        ctx.response.body = { cvs: list };
    });

    router.post("/api/me/cvs", async (ctx) => {
        const session = await requireSession(ctx);
        const cvs = requireRepo(cvRepo);
        const limits = await getLimitsForUser(session.user.id);

        const currentCount = await cvs.countByUserId(session.user.id);
        if (currentCount >= limits.maxCvs) {
            throw new HttpError(
                403,
                `CV limit reached (${currentCount}/${limits.maxCvs}). Delete an existing CV to create a new one.`,
            );
        }

        const body = await readJsonBody(ctx);

        const title = typeof body.title === "string" && body.title.trim()
            ? body.title.trim()
            : `CV ${new Date().toISOString().slice(0, 10)}`;
        const rawCvData = body.data ?? body.cv ?? body.json ?? body;
        const cvData = extractCVPayload(rawCvData);
        assertCvSizeWithinLimit(cvData, limits);

        CVFactory.fromJSON(cvData);

        const record = await cvs.create({
            userId: session.user.id,
            title,
            data: cvData,
        });

        ctx.response.status = 201;
        ctx.response.body = { cv: record };
    });

    router.get("/api/me/cvs/:cvId", async (ctx) => {
        const session = await requireSession(ctx);
        const cvs = requireRepo(cvRepo);
        const cvId = assertValidUuid(ctx.params.cvId, "cvId");

        const record = await cvs.findByIdForUser(session.user.id, cvId);
        if (!record) {
            throw new HttpError(404, `CV '${cvId}' not found.`);
        }

        const response: Record<string, any> = { cv: record };
        if (ctx.request.url.searchParams.get("renderHtml") === "true") {
            response.html = await CVFactory.fromJSON(record.data).renderFromTemplate();
        }
        ctx.response.body = response;
    });

    router.put("/api/me/cvs/:cvId", async (ctx) => {
        const session = await requireSession(ctx);
        const cvs = requireRepo(cvRepo);
        const cvId = assertValidUuid(ctx.params.cvId, "cvId");
        const body = await readJsonBody(ctx);

        const update: { title?: string; data?: Record<string, any> } = {};
        if (body.title !== undefined) {
            if (typeof body.title !== "string" || !body.title.trim()) {
                throw new HttpError(400, "Field 'title' must be a non-empty string.");
            }
            update.title = body.title.trim();
        }

        const maybeData = body.data ?? body.cv ?? body.json;
        if (maybeData !== undefined) {
            const limits = await getLimitsForUser(session.user.id);
            const cvData = extractCVPayload(maybeData);
            assertCvSizeWithinLimit(cvData, limits);
            CVFactory.fromJSON(cvData);
            update.data = cvData;
        }

        if (update.title === undefined && update.data === undefined) {
            throw new HttpError(400, "Provide at least 'title' or 'data'/'cv' to update.");
        }

        const updated = await cvs.update(session.user.id, cvId, update);
        if (!updated) {
            throw new HttpError(404, `CV '${cvId}' not found.`);
        }

        ctx.response.body = { cv: updated };
    });

    router.delete("/api/me/cvs/:cvId", async (ctx) => {
        const session = await requireSession(ctx);
        const cvs = requireRepo(cvRepo);
        const cvId = assertValidUuid(ctx.params.cvId, "cvId");

        const deleted = await cvs.delete(session.user.id, cvId);
        if (!deleted) {
            throw new HttpError(404, `CV '${cvId}' not found.`);
        }

        ctx.response.body = { deleted: cvId };
    });

    router.get("/api/me/cvs/:cvId/html", async (ctx) => {
        const session = await requireSession(ctx);
        const cvs = requireRepo(cvRepo);
        const cvId = assertValidUuid(ctx.params.cvId, "cvId");

        const record = await cvs.findByIdForUser(session.user.id, cvId);
        if (!record) {
            throw new HttpError(404, `CV '${cvId}' not found.`);
        }

        const html = await CVFactory.fromJSON(record.data).renderFromTemplate();
        ctx.response.headers.set("Content-Type", "text/html; charset=utf-8");
        ctx.response.body = html;
    });

    router.post("/api/me/cvs/:cvId/tune", async (ctx) => {
        const session = await requireSession(ctx);
        const cvs = requireRepo(cvRepo);
        const cvId = assertValidUuid(ctx.params.cvId, "cvId");

        const record = await cvs.findByIdForUser(session.user.id, cvId);
        if (!record) {
            throw new HttpError(404, `CV '${cvId}' not found.`);
        }

        const body = await readJsonBody(ctx);
        let advert: Advert | null = null;
        if (typeof body.advert === "string" && body.advert.trim()) {
            advert = new Advert(body.advert.trim());
        } else if (typeof body.advertFile === "string" && body.advertFile.trim()) {
            const advertFilename = sanitizeFilename(body.advertFile);
            try {
                advert = await Advert.fromPath(`${assetsDir}/${advertFilename}`);
            } catch (err) {
                if (err instanceof Deno.errors.NotFound) {
                    throw new HttpError(404, `Advert file '${advertFilename}' not found in assets.`);
                }
                throw err;
            }
        }

        const cv = CVFactory.fromJSON(record.data);
        const tunedCV = await tuningServiceFactory().tuneCV(cv, advert);
        const tunedJson = tunedCV.toJSON();

        let savedRecord = record;
        if (body.saveAsNew === true) {
            const newTitle = typeof body.newTitle === "string" && body.newTitle.trim()
                ? body.newTitle.trim()
                : `${record.title} (tuned)`;
            savedRecord = await cvs.create({
                userId: session.user.id,
                title: newTitle,
                data: tunedJson,
            });
        } else if (body.updateInPlace === true) {
            savedRecord = (await cvs.update(session.user.id, cvId, { data: tunedJson })) ?? record;
        }

        const response: Record<string, any> = {
            cv: tunedJson,
            record: savedRecord,
            usedAdvert: advert !== null,
        };
        if (body.renderHtml !== false) {
            response.html = await tunedCV.renderFromTemplate();
        }

        ctx.response.body = response;
    });

    // ====================================================
    // User Images (Upload, URL Import, Compress, Resize)
    // ====================================================

    router.get("/api/me/images", async (ctx) => {
        const session = await requireSession(ctx);
        const images = requireRepo(imageRepo);
        const list = await images.listByUserId(session.user.id);
        ctx.response.body = {
            images: list.map((img) => ({
                ...img,
                url: formatPublicImageUrl(ctx, img.id),
                path: `/api/images/${encodeURIComponent(img.id)}`,
            })),
        };
    });

    router.post("/api/me/images", async (ctx) => {
        const session = await requireSession(ctx);
        const images = requireRepo(imageRepo);
        const limits = await getLimitsForUser(session.user.id);

        const contentType = ctx.request.headers.get("content-type") ?? "";
        if (!contentType.includes("multipart/form-data")) {
            throw new HttpError(400, "Expected multipart/form-data with a 'file' field.");
        }

        const formData = await ctx.request.body.formData();
        const file = formData.get("file");
        if (!(file instanceof File)) {
            throw new HttpError(400, "Missing 'file' field in multipart/form-data request.");
        }

        if (file.size === 0) {
            throw new HttpError(400, "Uploaded file is empty.");
        }
        if (file.size > limits.maxFileSizeBytes) {
            throw new HttpError(
                413,
                `File exceeds the maximum upload size of ${(limits.maxFileSizeBytes / (1024 * 1024)).toFixed(1)} MB.`,
            );
        }

        const preset = parseImagePreset(formData.get("preset"));
        const rawBytes = new Uint8Array(await file.arrayBuffer());

        let processed;
        try {
            processed = await ImageProcessingService.processImage(rawBytes, { preset });
        } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            throw new HttpError(400, "Invalid or unsupported image file.", message);
        }

        const usedBytes = await images.getTotalBytesByUserId(session.user.id);
        if (usedBytes + processed.sizeBytes > limits.maxTotalStorageBytes) {
            throw new HttpError(
                413,
                `Storage limit exceeded (${((usedBytes + processed.sizeBytes) / (1024 * 1024)).toFixed(2)} / ${(limits.maxTotalStorageBytes / (1024 * 1024)).toFixed(1)} MB). Delete existing images to free space.`,
            );
        }

        const baseName = (file.name || "image").replace(/[^a-zA-Z0-9._-]+/g, "_").replace(/\.[a-zA-Z0-9]+$/, "");
        const record = await images.create({
            userId: session.user.id,
            filename: `${baseName || "image"}.webp`,
            mimeType: processed.mimeType,
            sizeBytes: processed.sizeBytes,
            originalSizeBytes: rawBytes.byteLength,
            width: processed.width,
            height: processed.height,
            data: processed.data,
        });

        ctx.response.status = 201;
        ctx.response.body = {
            image: {
                ...record,
                url: formatPublicImageUrl(ctx, record.id),
                path: `/api/images/${encodeURIComponent(record.id)}`,
            },
        };
    });

    router.post("/api/me/images/from-url", async (ctx) => {
        const session = await requireSession(ctx);
        const images = requireRepo(imageRepo);
        const limits = await getLimitsForUser(session.user.id);
        const body = await readJsonBody(ctx);

        if (typeof body.url !== "string" || !body.url.trim()) {
            throw new HttpError(400, "Field 'url' is required.");
        }

        const preset = parseImagePreset(body.preset);
        let fetched;
        try {
            fetched = await imageFetcher(body.url.trim(), limits.maxFileSizeBytes);
        } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            const status = message.includes("exceeds the maximum file size") ? 413 : 400;
            throw new HttpError(status, message);
        }

        let processed;
        try {
            processed = await ImageProcessingService.processImage(fetched.bytes, { preset });
        } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            throw new HttpError(400, "Downloaded resource is not a valid image.", message);
        }

        const usedBytes = await images.getTotalBytesByUserId(session.user.id);
        if (usedBytes + processed.sizeBytes > limits.maxTotalStorageBytes) {
            throw new HttpError(
                413,
                `Storage limit exceeded (${((usedBytes + processed.sizeBytes) / (1024 * 1024)).toFixed(2)} / ${(limits.maxTotalStorageBytes / (1024 * 1024)).toFixed(1)} MB). Delete existing images to free space.`,
            );
        }

        const customName = typeof body.filename === "string" && body.filename.trim()
            ? `${body.filename.trim().replace(/[^a-zA-Z0-9._-]+/g, "_").replace(/\.[a-zA-Z0-9]+$/, "")}.webp`
            : fetched.filename;

        const record = await images.create({
            userId: session.user.id,
            filename: customName,
            mimeType: processed.mimeType,
            sizeBytes: processed.sizeBytes,
            originalSizeBytes: fetched.bytes.byteLength,
            width: processed.width,
            height: processed.height,
            data: processed.data,
        });

        ctx.response.status = 201;
        ctx.response.body = {
            image: {
                ...record,
                url: formatPublicImageUrl(ctx, record.id),
                path: `/api/images/${encodeURIComponent(record.id)}`,
            },
        };
    });

    router.post("/api/me/images/:imageId/resize", async (ctx) => {
        const session = await requireSession(ctx);
        const images = requireRepo(imageRepo);
        const limits = await getLimitsForUser(session.user.id);
        const imageId = assertValidUuid(ctx.params.imageId, "imageId");

        const existing = await images.findByIdForUser(session.user.id, imageId);
        if (!existing) {
            throw new HttpError(404, `Image '${imageId}' not found.`);
        }

        const body = await readJsonBody(ctx);
        const preset = parseImagePreset(body.preset);
        const width = typeof body.width === "number" ? body.width : undefined;
        const height = typeof body.height === "number" ? body.height : undefined;

        if (preset === "default" && !width && !height) {
            throw new HttpError(400, "Provide a 'preset' (e.g. 'jobIcon' or 'avatar') or 'width'/'height'.");
        }

        let processed;
        try {
            processed = await ImageProcessingService.processImage(existing.data, {
                preset,
                width,
                height,
            });
        } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            throw new HttpError(400, "Failed to resize image.", message);
        }

        const usedBytes = await images.getTotalBytesByUserId(session.user.id);
        const projected = usedBytes - existing.sizeBytes + processed.sizeBytes;
        if (projected > limits.maxTotalStorageBytes) {
            throw new HttpError(413, "Resized image would exceed your total storage limit.");
        }

        const updated = await images.updateData(session.user.id, imageId, {
            mimeType: processed.mimeType,
            sizeBytes: processed.sizeBytes,
            width: processed.width,
            height: processed.height,
            data: processed.data,
        });
        if (!updated) {
            throw new HttpError(404, `Image '${imageId}' not found.`);
        }

        ctx.response.body = {
            image: {
                ...updated,
                url: formatPublicImageUrl(ctx, updated.id),
                path: `/api/images/${encodeURIComponent(updated.id)}`,
            },
        };
    });

    router.delete("/api/me/images/:imageId", async (ctx) => {
        const session = await requireSession(ctx);
        const images = requireRepo(imageRepo);
        const imageId = assertValidUuid(ctx.params.imageId, "imageId");

        const deleted = await images.delete(session.user.id, imageId);
        if (!deleted) {
            throw new HttpError(404, `Image '${imageId}' not found.`);
        }
        ctx.response.body = { deleted: imageId };
    });

    // Public image endpoint (no auth required so CVs can embed images via public URL)
    router.get("/api/images/:imageId", async (ctx) => {
        const images = requireRepo(imageRepo);
        const imageId = assertValidUuid(ctx.params.imageId, "imageId");

        const record = await images.findPublicById(imageId);
        if (!record) {
            throw new HttpError(404, "Image not found.");
        }

        ctx.response.headers.set("Content-Type", record.mimeType);
        ctx.response.headers.set("Cache-Control", "public, max-age=3600");
        ctx.response.body = record.data;
    });

    return router;
}

export { HttpError };
