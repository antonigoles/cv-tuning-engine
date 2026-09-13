import { Application, Router, RouterContext } from "https://deno.land/x/oak/mod.ts";
import ImportService from "../CV/ImportService.ts";
import ExportService from "../CV/ExportService.ts";
import CVFactory from "../CV/CVFactory.ts";

class Server
{
    private port: number;
    private app: Application;
    private router: Router;

    private constructor(port: number)
    {
        this.port = port;
        this.app = new Application();
        this.router = new Router()

        this.json_to_html_endpoint();
        this.ui_endpoint();
    }

    public json_to_html_endpoint(): void 
    {
        this.router.post("/api/json-to-html", async (ctx: RouterContext<"/api/json-to-html">) => {
            const body_json = await ctx.request.body.json();
            const cv = CVFactory.fromJSON(body_json.json);
            const htmlData = await cv.renderFromTemplate();
            ctx.response.body = { result: htmlData }
        });
    }

    public ui_endpoint(): void 
    {
        this.app.use(async (ctx, next) => {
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

    public listen(): void 
    {
        this.app.use(this.router.routes());
        this.app.use(this.router.allowedMethods());
        this.app.listen({ port: this.port });
    }

    public static create(): Server
    {
        return new Server(8080);
    }
}

export default Server;