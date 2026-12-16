import { Application, Router } from "https://deno.land/x/oak/mod.ts";
import { ApiDependencies, createApiRouter, HttpError } from "./routes.ts";

class Server {
    private port: number;
    private app: Application;
    private router: Router;

    private constructor(port: number, deps: ApiDependencies = {}) {
        this.port = port;
        this.app = new Application();
        this.router = createApiRouter(deps);

        this.configureMiddleware();
        this.configureRoutes();
        this.configureStaticUI();
    }

    private configureMiddleware(): void {
        // CORS headers + preflight support
        this.app.use(async (ctx, next) => {
            ctx.response.headers.set("Access-Control-Allow-Origin", "*");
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

        // Centralized JSON error handler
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

                const message = err instanceof Error ? err.message : String(err);
                console.error(`[API Error] ${ctx.request.method} ${ctx.request.url.pathname}:`, err);
                ctx.response.status = 500;
                ctx.response.body = {
                    error: "Internal server error",
                    details: message,
                };
            }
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
