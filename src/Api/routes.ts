// deno-lint-ignore-file no-explicit-any
import { Router, Context } from "https://deno.land/x/oak/mod.ts";
import CV from "../CV/CV.ts";
import CVFactory from "../CV/CVFactory.ts";
import TuningService from "../Tuning/TuningService.ts";
import PromptBuilderService, { isValidPromptAggression } from "../Tuning/PromptBuilderService.ts";
import Advert from "../Tuning/Advert.ts";
import LLMStructureFixerService from "../LLMCommunication/LLMStructureFixerService.ts";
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
    tuningServiceFactory?: () => { tuneCV(cv: CV, advert: Advert | null): Promise<CV> };
    jsonFixer?: (input: string) => Promise<string>;
    cvRepository?: ICVRepository;
    limitsRepository?: IUserLimitsRepository;
    imageRepository?: IImageRepository;
    imageFetcher?: (url: string, maxBytes: number) => Promise<{ bytes: Uint8Array; filename: string }>;
    authService?: IAuthService;
    dbHealthCheck?: () => Promise<boolean>;
    disableRateLimit?: boolean;
}

class HttpError extends Error {
    constructor(public status: number, message: string, public details?: string) {
        super(message);
    }
}

const MAX_JSON_CHARS = 256 * 1024;
const MAX_TITLE_CHARS = 120;
const MAX_FILENAME_CHARS = 120;
const MAX_ADVERT_CHARS = 30_000;
const MAX_LANGUAGE_CHARS = 60;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RENDERED_HTML_CSP =
    "default-src 'none'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src * data: blob:;";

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
            "Database is not configured. Set DATABASE_URL to enable storage.",
        );
    }
    return repo;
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
        "font",
        "lineHeight",
        "letterSpacing",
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
    let rawText: string;
    try {
        rawText = await ctx.request.body.text();
    } catch {
        throw new HttpError(400, "Invalid request body.");
    }

    if (rawText.length > MAX_JSON_CHARS) {
        throw new HttpError(413, `JSON body exceeds maximum allowed size (${MAX_JSON_CHARS} bytes).`);
    }

    try {
        return JSON.parse(rawText);
    } catch {
        throw new HttpError(400, "Invalid JSON request body.");
    }
}

function validateTitle(raw: unknown, fallback?: string): string {
    const str = typeof raw === "string" && raw.trim() ? raw.trim() : fallback;
    if (!str) {
        throw new HttpError(400, "Field 'title' must be a non-empty string.");
    }
    if (str.length > MAX_TITLE_CHARS) {
        throw new HttpError(400, `Field 'title' cannot exceed ${MAX_TITLE_CHARS} characters.`);
    }
    return str;
}

function sanitizeImageFilename(raw: string): string {
    const base = raw
        .trim()
        .slice(0, MAX_FILENAME_CHARS)
        .replace(/[^a-zA-Z0-9._-]+/g, "_")
        .replace(/\.[a-zA-Z0-9]+$/, "");
    return `${base || "image"}.webp`;
}

export function createApiRouter(deps: ApiDependencies = {}): Router {
    const router = new Router();
    const tuningServiceFactory = deps.tuningServiceFactory ?? (() => new TuningService());
    const jsonFixer = deps.jsonFixer ?? ((input: string) => LLMStructureFixerService.fixToJSON(input));
    const cvRepo = deps.cvRepository;
    const limitsRepo = deps.limitsRepository;
    const imageRepo = deps.imageRepository;
    const imageFetcher = deps.imageFetcher ?? ImageProcessingService.fetchImageFromUrl;
    const authService = deps.authService;

    // Per-user async lock to prevent TOCTOU race conditions on max_cvs / max_total_storage_bytes
    const userLocks = new Map<string, Promise<void>>();
    async function withUserLock<T>(userId: string, fn: () => Promise<T>): Promise<T> {
        const previous = userLocks.get(userId) ?? Promise.resolve();
        let release!: () => void;
        const current = new Promise<void>((resolve) => {
            release = resolve;
        });
        const chained = previous.then(() => current);
        userLocks.set(userId, chained);

        await previous;
        try {
            return await fn();
        } finally {
            release();
            if (userLocks.get(userId) === chained) {
                userLocks.delete(userId);
            }
        }
    }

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

    function assertCvSizeWithinLimit(
        cvData: Record<string, any>,
        maxChars: number = DEFAULT_USER_LIMITS.maxCvChars,
    ): void {
        const serializedLength = JSON.stringify(cvData).length;
        if (serializedLength > maxChars) {
            throw new HttpError(
                413,
                `CV exceeds the maximum size limit of ${maxChars.toLocaleString()} characters (current: ${serializedLength.toLocaleString()}).`,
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

    async function requireAuthIfEnabled(ctx: Context): Promise<AuthSession | null> {
        if (!authService) return null;
        return await requireSession(ctx);
    }

    // Minimal health check (no internal paths, versions, or model config leaked)
    router.get("/api/health", async (ctx) => {
        let database: "connected" | "disconnected" | "not_configured" = "not_configured";
        if (deps.dbHealthCheck) {
            database = (await deps.dbHealthCheck()) ? "connected" : "disconnected";
        } else if (cvRepo) {
            database = "connected";
        }
        ctx.response.body = {
            status: "ok",
            database,
            auth: {
                enabled: Boolean(authService),
                google: authService?.isGoogleEnabled() ?? false,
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
        const session = await requireAuthIfEnabled(ctx);
        const body = await readJsonBody(ctx);
        const cvData = extractCVPayload(body);
        const limits = session ? await getLimitsForUser(session.user.id) : null;
        assertCvSizeWithinLimit(cvData, limits?.maxCvChars);
        const cv = CVFactory.fromJSON(cvData);

        ctx.response.body = {
            cv: cv.toJSON(),
            text: cv.toText(),
        };
    });

    // Render CV JSON -> HTML (also supports ?format=html or Accept: text/html)
    router.post("/api/cv/render/html", async (ctx) => {
        const session = await requireAuthIfEnabled(ctx);
        const body = await readJsonBody(ctx);
        const cvData = extractCVPayload(body);
        const limits = session ? await getLimitsForUser(session.user.id) : null;
        assertCvSizeWithinLimit(cvData, limits?.maxCvChars);

        const cv = CVFactory.fromJSON(cvData);
        const html = await cv.renderFromTemplate();

        const format = ctx.request.url.searchParams.get("format");
        const accept = ctx.request.headers.get("accept") ?? "";
        if (
            format === "html" ||
            (format !== "json" && accept.includes("text/html") && !accept.includes("application/json"))
        ) {
            ctx.response.headers.set("Content-Type", "text/html; charset=utf-8");
            ctx.response.headers.set("Content-Security-Policy", RENDERED_HTML_CSP);
            ctx.response.body = html;
            return;
        }

        ctx.response.body = { html };
    });

    // Backward-compatible endpoint
    router.post("/api/json-to-html", async (ctx) => {
        const session = await requireAuthIfEnabled(ctx);
        const body = await readJsonBody(ctx);
        const cvData = extractCVPayload(body);
        const limits = session ? await getLimitsForUser(session.user.id) : null;
        assertCvSizeWithinLimit(cvData, limits?.maxCvChars);

        const cv = CVFactory.fromJSON(cvData);
        const htmlData = await cv.renderFromTemplate();
        ctx.response.body = { result: htmlData };
    });

    // Render CV JSON -> Plain Text
    router.post("/api/cv/render/text", async (ctx) => {
        const session = await requireAuthIfEnabled(ctx);
        const body = await readJsonBody(ctx);
        const cvData = extractCVPayload(body);
        const limits = session ? await getLimitsForUser(session.user.id) : null;
        assertCvSizeWithinLimit(cvData, limits?.maxCvChars);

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
        const session = await requireAuthIfEnabled(ctx);
        const limits = session ? await getLimitsForUser(session.user.id) : null;
        const contentType = ctx.request.headers.get("content-type") ?? "";
        const renderHtml = ctx.request.url.searchParams.get("renderHtml") === "true";
        let cvData: Record<string, any>;

        if (contentType.includes("multipart/form-data")) {
            const formData = await ctx.request.body.formData();
            const file = formData.get("file");
            if (!(file instanceof File)) {
                throw new HttpError(400, "Missing 'file' field in multipart/form-data request.");
            }
            if (file.size > MAX_JSON_CHARS) {
                throw new HttpError(413, `Uploaded JSON file exceeds ${MAX_JSON_CHARS} bytes.`);
            }
            const rawText = await file.text();
            let parsed: any;
            try {
                parsed = JSON.parse(rawText);
            } catch {
                throw new HttpError(400, "Uploaded file is not valid JSON.");
            }
            cvData = extractCVPayload(parsed);
        } else {
            const body = await readJsonBody(ctx);
            cvData = extractCVPayload(body);
        }

        assertCvSizeWithinLimit(cvData, limits?.maxCvChars);
        const cv = CVFactory.fromJSON(cvData);

        const response: Record<string, any> = {
            cv: cv.toJSON(),
            text: cv.toText(),
        };
        if (renderHtml) {
            response.html = await cv.renderFromTemplate();
        }
        ctx.response.body = response;
    });

    // Tune CV with LLM (authenticated)
    router.post("/api/cv/tune", async (ctx) => {
        const session = await requireAuthIfEnabled(ctx);
        const limits = session ? await getLimitsForUser(session.user.id) : null;
        const body = await readJsonBody(ctx);
        const cvData = extractCVPayload(body);
        assertCvSizeWithinLimit(cvData, limits?.maxCvChars);

        let advert: Advert | null = null;
        if (typeof body.advert === "string" && body.advert.trim()) {
            if (body.advert.length > MAX_ADVERT_CHARS) {
                throw new HttpError(413, `Advert exceeds maximum length of ${MAX_ADVERT_CHARS} characters.`);
            }
            advert = new Advert(body.advert.trim());
        }

        const renderHtml = body.renderHtml !== false;
        const cv = CVFactory.fromJSON(cvData);
        const tunedCV = await tuningServiceFactory().tuneCV(cv, advert);

        const result: Record<string, any> = {
            cv: tunedCV.toJSON(),
            text: tunedCV.toText(),
            usedAdvert: advert !== null,
        };

        if (renderHtml) {
            result.html = await tunedCV.renderFromTemplate();
        }

        ctx.response.body = result;
    });

    // Generate a ready-to-copy AI prompt for tailoring a CV to a job advert
    router.post("/api/cv/generate-prompt", async (ctx) => {
        const session = await requireAuthIfEnabled(ctx);
        const limits = session ? await getLimitsForUser(session.user.id) : null;
        const body = await readJsonBody(ctx);
        const cvData = extractCVPayload(body);
        assertCvSizeWithinLimit(cvData, limits?.maxCvChars);
        CVFactory.fromJSON(cvData);

        if (typeof body.advert !== "string" || !body.advert.trim()) {
            throw new HttpError(400, "Field 'advert' must be a non-empty string.");
        }
        if (body.advert.length > MAX_ADVERT_CHARS) {
            throw new HttpError(413, `Field 'advert' cannot exceed ${MAX_ADVERT_CHARS} characters.`);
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
        if (targetLanguage && targetLanguage.length > MAX_LANGUAGE_CHARS) {
            throw new HttpError(400, `Field 'targetLanguage' cannot exceed ${MAX_LANGUAGE_CHARS} characters.`);
        }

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

    // Repair broken JSON using LLMStructureFixerService (authenticated)
    router.post("/api/llm/fix-json", async (ctx) => {
        await requireAuthIfEnabled(ctx);
        const body = await readJsonBody(ctx);
        if (typeof body.input !== "string" || !body.input.trim()) {
            throw new HttpError(400, "Field 'input' must be a non-empty string.");
        }
        if (body.input.length > DEFAULT_USER_LIMITS.maxCvChars) {
            throw new HttpError(413, `Field 'input' exceeds maximum length of ${DEFAULT_USER_LIMITS.maxCvChars} characters.`);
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
        const body = await readJsonBody(ctx);

        const title = validateTitle(body.title, `CV ${new Date().toISOString().slice(0, 10)}`);
        const rawCvData = body.data ?? body.cv ?? body.json ?? body;
        const cvData = extractCVPayload(rawCvData);
        CVFactory.fromJSON(cvData);

        const record = await withUserLock(session.user.id, async () => {
            const limits = await getLimitsForUser(session.user.id);
            assertCvSizeWithinLimit(cvData, limits.maxCvChars);

            const currentCount = await cvs.countByUserId(session.user.id);
            if (currentCount >= limits.maxCvs) {
                throw new HttpError(
                    403,
                    `CV limit reached (${currentCount}/${limits.maxCvs}). Delete an existing CV to create a new one.`,
                );
            }

            return await cvs.create({
                userId: session.user.id,
                title,
                data: cvData,
            });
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
            update.title = validateTitle(body.title);
        }

        const maybeData = body.data ?? body.cv ?? body.json;
        if (maybeData !== undefined) {
            const limits = await getLimitsForUser(session.user.id);
            const cvData = extractCVPayload(maybeData);
            assertCvSizeWithinLimit(cvData, limits.maxCvChars);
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
        ctx.response.headers.set("Content-Security-Policy", RENDERED_HTML_CSP);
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
            if (body.advert.length > MAX_ADVERT_CHARS) {
                throw new HttpError(413, `Advert exceeds maximum length of ${MAX_ADVERT_CHARS} characters.`);
            }
            advert = new Advert(body.advert.trim());
        }

        const cv = CVFactory.fromJSON(record.data);
        const tunedCV = await tuningServiceFactory().tuneCV(cv, advert);
        const tunedJson = tunedCV.toJSON();

        let savedRecord = record;
        if (body.saveAsNew === true) {
            const newTitle = validateTitle(body.newTitle, `${record.title} (tuned)`);
            savedRecord = await withUserLock(session.user.id, async () => {
                const limits = await getLimitsForUser(session.user.id);
                assertCvSizeWithinLimit(tunedJson, limits.maxCvChars);
                const currentCount = await cvs.countByUserId(session.user.id);
                if (currentCount >= limits.maxCvs) {
                    throw new HttpError(403, `CV limit reached (${currentCount}/${limits.maxCvs}).`);
                }
                return await cvs.create({
                    userId: session.user.id,
                    title: newTitle,
                    data: tunedJson,
                });
            });
        } else if (body.updateInPlace === true) {
            const limits = await getLimitsForUser(session.user.id);
            assertCvSizeWithinLimit(tunedJson, limits.maxCvChars);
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

        const record = await withUserLock(session.user.id, async () => {
            const latestLimits = await getLimitsForUser(session.user.id);
            const usedBytes = await images.getTotalBytesByUserId(session.user.id);
            if (usedBytes + processed.sizeBytes > latestLimits.maxTotalStorageBytes) {
                throw new HttpError(
                    413,
                    `Storage limit exceeded (${((usedBytes + processed.sizeBytes) / (1024 * 1024)).toFixed(2)} / ${(latestLimits.maxTotalStorageBytes / (1024 * 1024)).toFixed(1)} MB). Delete existing images to free space.`,
                );
            }

            return await images.create({
                userId: session.user.id,
                filename: sanitizeImageFilename(file.name || "image"),
                mimeType: processed.mimeType,
                sizeBytes: processed.sizeBytes,
                originalSizeBytes: rawBytes.byteLength,
                width: processed.width,
                height: processed.height,
                data: processed.data,
            });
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
        if (body.url.length > 2048) {
            throw new HttpError(400, "Field 'url' is too long.");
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

        const filename = typeof body.filename === "string" && body.filename.trim()
            ? sanitizeImageFilename(body.filename)
            : sanitizeImageFilename(fetched.filename);

        const record = await withUserLock(session.user.id, async () => {
            const latestLimits = await getLimitsForUser(session.user.id);
            const usedBytes = await images.getTotalBytesByUserId(session.user.id);
            if (usedBytes + processed.sizeBytes > latestLimits.maxTotalStorageBytes) {
                throw new HttpError(
                    413,
                    `Storage limit exceeded (${((usedBytes + processed.sizeBytes) / (1024 * 1024)).toFixed(2)} / ${(latestLimits.maxTotalStorageBytes / (1024 * 1024)).toFixed(1)} MB). Delete existing images to free space.`,
                );
            }

            return await images.create({
                userId: session.user.id,
                filename,
                mimeType: processed.mimeType,
                sizeBytes: processed.sizeBytes,
                originalSizeBytes: fetched.bytes.byteLength,
                width: processed.width,
                height: processed.height,
                data: processed.data,
            });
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

        const updated = await withUserLock(session.user.id, async () => {
            const latestLimits = await getLimitsForUser(session.user.id);
            const usedBytes = await images.getTotalBytesByUserId(session.user.id);
            const projected = usedBytes - existing.sizeBytes + processed.sizeBytes;
            if (projected > latestLimits.maxTotalStorageBytes) {
                throw new HttpError(413, "Resized image would exceed your total storage limit.");
            }

            return await images.updateData(session.user.id, imageId, {
                mimeType: processed.mimeType,
                sizeBytes: processed.sizeBytes,
                width: processed.width,
                height: processed.height,
                data: processed.data,
            });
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
        ctx.response.headers.set("X-Content-Type-Options", "nosniff");
        ctx.response.headers.set("Cache-Control", "public, max-age=3600");
        ctx.response.body = record.data;
    });

    return router;
}

export { HttpError };
