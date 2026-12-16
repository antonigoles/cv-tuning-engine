import { parseArgs } from "jsr:@std/cli/parse-args";
import ImportService from "./src/CV/ImportService.ts";
import ExportService from "./src/CV/ExportService.ts";
import Advert from "./src/Tuning/Advert.ts";
import TuningService from "./src/Tuning/TuningService.ts";
import Server from "./src/Api/server.ts";
import Env from "./src/Core/Env.ts";
import DatabaseService from "./src/Database/DatabaseService.ts";
import CVRepository from "./src/Database/CVRepository.ts";
import UserLimitsRepository from "./src/Database/UserLimitsRepository.ts";
import ImageRepository from "./src/Database/ImageRepository.ts";
import BetterAuthService from "./src/Auth/AuthService.ts";

function IncorrectUsage(message: string) {
    console.error(`Incorrect usage: ${message}`);
    Deno.exit();
}

const flags = parseArgs(Deno.args, {
    string: [
        "html-from-json",
        "tune-json",
        "with-advert",
        "out",
        "port",
    ],
    boolean: [
        "server",
    ],
});

if (flags["server"]) {
    const port = flags["port"] ? Number(flags["port"]) : undefined;
    if (port !== undefined && (!Number.isInteger(port) || port <= 0)) {
        IncorrectUsage("--port must be a valid positive integer");
    }

    const dbUrl = Env.getDatabaseURL();
    let deps = {};
    if (dbUrl) {
        const db = new DatabaseService(dbUrl);
        await db.waitForConnection();
        const authService = new BetterAuthService(db);
        await authService.init();
        await db.initAppSchema();
        console.log(
            `Connected to PostgreSQL, Better Auth ready (Google OAuth: ${authService.isGoogleEnabled() ? "enabled" : "disabled"}).`,
        );
        deps = {
            authService,
            cvRepository: new CVRepository(db),
            limitsRepository: new UserLimitsRepository(db),
            imageRepository: new ImageRepository(db),
            dbHealthCheck: () => db.healthCheck(),
        };
    } else {
        console.log("DATABASE_URL not set; running without database storage or authentication.");
    }

    const server = Server.create(port, deps);
    await server.listen();
    Deno.exit();
}

if (flags["html-from-json"]) {
    if (!flags["out"]) {
        IncorrectUsage("--out parameter is required when using --html-from-json flag");
    } else {
        const importService = new ImportService();
        const exportService = new ExportService();
        const cv = await importService.importCVFromJSONFile(flags["html-from-json"]);
        await exportService.exportHTMLFromCV(cv, "", flags["out"]);
    }
    Deno.exit();
}

if (flags["tune-json"]) {
    if (!flags["out"]) {
        IncorrectUsage("--tune-json flag requires --out flag");
    } else {
        const importService = new ImportService();
        const exportService = new ExportService();
        const tuningService = new TuningService();
        const cv = await importService.importCVFromJSONFile(flags["tune-json"]);
        const advert = flags["with-advert"] ? await Advert.fromPath(flags["with-advert"]) : null;
        const newCV = await tuningService.tuneCV(cv, advert);
        await Deno.writeTextFile(flags["out"]+'/cv.json', JSON.stringify(newCV.toJSON(), null, 4))
        await exportService.exportHTMLFromCV(newCV, "", flags["out"]+'/cv.html');
    }
    Deno.exit();
}

console.log('Correct usage: deno run --allow-all main.ts <flags>')
console.log("Available flags:")
console.log("--server                           - start the REST API server (default port 8080)")
console.log("--port=<number>                    - port for --server (overrides PORT env var)")
console.log("--out=<path>                       - used for commands that create some output file")
console.log("--html-from-json=<path_to_json>    - convert compatible JSON to a HTML CV (requires --out flag)")
console.log("--tune-json=<path_to_json>         - tune a CV JSON using LLM (requires --out directory)")
console.log("--with-advert=<path_to_advert>     - optional job advert file used with --tune-json")
