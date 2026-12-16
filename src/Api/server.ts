import { Application, Router } from "https://deno.land/x/oak/mod.ts";
import { ApiDependencies, createApiRouter, HttpError } from "./routes.ts";
import RateLimiter from "./rateLimiter.ts";
import Env from "../Core/Env.ts";

const MAX_JSON_BODY_BYTES = 256 * 1024; // 256 KB
const MAX_UPLOAD_BODY_BYTES = 10 * 1024 * 1024; // 10 MB (multipart overhead over 8 MB image limit)

function getAllowedOrigins(): Set<string> {
    const allowed = new Set<string>();
    try {
        const base = new URL(Env.getAuthBaseURL()).origin;
        allowed.add(base);
    } catch {
        // Ignore invalid base URL
    }
    const extra = Deno.env.get("ALLOWED_ORIGINS") ?? "";
    for (const part of extra.split(",")) {
        const trimmed = part.trim();
        if (trimmed) {
            try {
                allowed.add(new URL(trimmed).origin);
            } catch {
                // Ignore invalid origin
            }
        }
    }
    return allowed;
}

function isHeavyEndpoint(pathname: string, method: string): boolean {
    if (method !== "POST") return false;
    return (
        pathname === "/api/me/images" ||
        pathname === "/api/me/images/from-url" ||
        /^\/api\/me\/images\/[^/]+\/resize$/.test(pathname) ||
        pathname === "/api/cv/tune" ||
        /^\/api\/me\/cvs\/[^/]+\/tune$/.test(pathname) ||
        pathname === "/api/llm/fix-json"
    );
}

class Server {
    private port: number;
    private app: Application;
    private router: Router;
    private deps: ApiDependencies;
    private allowedOrigins: Set<string>;
    private generalLimiter: RateLimiter;
    private heavyLimiter: RateLimiter;

    private constructor(port: number, deps: ApiDependencies = {}) {
        this.port = port;
        this.deps = deps;
        this.allowedOrigins = getAllowedOrigins();
        this.generalLimiter = new RateLimiter(180, 60_000);
        this.heavyLimiter = new RateLimiter(25, 60_000);
        this.app = new Application();
        this.router = createApiRouter(deps);

        this.configureMiddleware();
        this.configureAuthHandler();
        this.configureRoutes();
        this.configureStaticUI();
    }

    private configureMiddleware(): void {
        // Global security headers + strict CORS allowlist
        this.app.use(async (ctx, next) => {
            ctx.response.headers.set("X-Content-Type-Options", "nosniff");
            ctx.response.headers.set("X-Frame-Options", "DENY");
            ctx.response.headers.set("Referrer-Policy", "no-referrer");
            ctx.response.headers.set(
                "Permissions-Policy",
                "camera=(), microphone=(), geolocation=()",
            );

            const origin = ctx.request.headers.get("origin");
            if (origin && this.allowedOrigins.has(origin)) {
                ctx.response.headers.set("Access-Control-Allow-Origin", origin);
                ctx.response.headers.set("Access-Control-Allow-Credentials", "true");
                ctx.response.headers.set("Vary", "Origin");
            }
            ctx.response.headers.set(
                "Access-Control-Allow-Methods",
                "GET, POST, PUT, DELETE, OPTIONS",
            );
            ctx.response.headers.set(
                "Access-Control-Allow-Headers",
                "Content-Type, Accept, Authorization",
            );

            if (ctx.request.method === "OPTIONS") {
                ctx.response.status = 204;
                return;
            }

            await next();
        });

        // Rate limiting (per client IP)
        if (!this.deps.disableRateLimit) {
            this.app.use(async (ctx, next) => {
                const pathname = ctx.request.url.pathname;
                if (!pathname.startsWith("/api/")) {
                    await next();
                    return;
                }

                const ip = ctx.request.ip || "unknown";
                const limiter = isHeavyEndpoint(pathname, ctx.request.method)
                    ? this.heavyLimiter
                    : this.generalLimiter;
                const result = limiter.check(`${ip}:${limiter === this.heavyLimiter ? "heavy" : "gen"}`);
                if (!result.allowed) {
                    ctx.response.status = 429;
                    ctx.response.headers.set("Retry-After", String(result.retryAfterSeconds));
                    ctx.response.body = {
                        error: "Too many requests. Please slow down and try again shortly.",
                    };
                    return;
                }

                await next();
            });
        }

        // Pre-parse body size guard (prevents OOM from oversized Content-Length)
        this.app.use(async (ctx, next) => {
            const method = ctx.request.method;
            if (method === "POST" || method === "PUT" || method === "PATCH") {
                const contentLengthHeader = ctx.request.headers.get("content-length");
                if (contentLengthHeader) {
                    const declared = Number(contentLengthHeader);
                    const pathname = ctx.request.url.pathname;
                    const maxBytes = pathname === "/api/me/images"
                        ? MAX_UPLOAD_BODY_BYTES
                        : MAX_JSON_BODY_BYTES;
                    if (Number.isFinite(declared) && declared > maxBytes) {
                        ctx.response.status = 413;
                        ctx.response.body = {
                            error: `Request body too large (max ${Math.round(maxBytes / 1024)} KB).`,
                        };
                        return;
                    }
                }
            }

            await next();
        });

        // Centralized JSON error handler (never leaks raw internal errors on 500)
        this.app.use(async (ctx, next) => {
            try {
                await next();
            } catch (err) {
                if (err instanceof HttpError) {
                    ctx.response.status = err.status;
                    ctx.response.body = {
                        error: err.message,
                        ...(err.details ? { details: err.details } : {}),
                    };
                    return;
                }

                console.error(`[API Error] ${ctx.request.method} ${ctx.request.url.pathname}:`, err);
                ctx.response.status = 500;
                ctx.response.body = {
                    error: "Internal server error",
                };
            }
        });
    }

    private configureAuthHandler(): void {
        const authService = this.deps.authService;
        if (!authService) return;

        // Forward all /api/auth/* requests (except /api/auth/providers) to Better Auth
        this.app.use(async (ctx, next) => {
            const pathname = ctx.request.url.pathname;
            if (!pathname.startsWith("/api/auth/") || pathname === "/api/auth/providers") {
                await next();
                return;
            }

            const method = ctx.request.method;
            const headers = new Headers(ctx.request.headers);
            let body: BodyInit | undefined = undefined;
            if (method !== "GET" && method !== "HEAD") {
                body = await ctx.request.body.arrayBuffer();
            }

            const webReq = new Request(ctx.request.url.toString(), {
                method,
                headers,
                body,
            });

            const authRes = await authService.handleRequest(webReq);

            ctx.response.status = authRes.status;
            // Preserve all headers including multiple Set-Cookie headers
            authRes.headers.forEach((value, key) => {
                if (key.toLowerCase() === "set-cookie") {
                    ctx.response.headers.append("set-cookie", value);
                } else {
                    ctx.response.headers.set(key, value);
                }
            });

            const resBytes = new Uint8Array(await authRes.arrayBuffer());
            ctx.response.body = resBytes.length > 0 ? resBytes : null;
        });
    }

    private configureRoutes(): void {
        this.app.use(this.router.routes());
        this.app.use(this.router.allowedMethods());
    }

    private configureStaticUI(): void {
        this.app.use(async (ctx, next) => {
            if (ctx.request.url.pathname.startsWith("/api/")) {
                ctx.response.status = 404;
                ctx.response.body = {
                    error: `Endpoint '${ctx.request.method} ${ctx.request.url.pathname}' not found.`,
                };
                return;
            }

            try {
                await ctx.send({
                    root: `${Deno.cwd()}/src/public`,
                    index: "index.html",
                });
            } catch {
                await next();
            }
        });
    }

    public getApp(): Application {
        return this.app;
    }

    public async listen(): Promise<void> {
        console.log(`CV Tuning Engine REST API listening on http://localhost:${this.port}`);
        await this.app.listen({ port: this.port });
    }

    public static create(port?: number, deps: ApiDependencies = {}): Server {
        const envPort = Number(Deno.env.get("PORT"));
        const resolvedPort = port ?? (Number.isInteger(envPort) && envPort > 0 ? envPort : 8080);
        return new Server(resolvedPort, deps);
    }
}

export default Server;
