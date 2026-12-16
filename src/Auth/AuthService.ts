// deno-lint-ignore-file no-explicit-any
import { betterAuth } from "npm:better-auth@1.2.7";
import { getMigrations } from "npm:better-auth@1.2.7/db";
import DatabaseService from "../Database/DatabaseService.ts";
import Env from "../Core/Env.ts";

export interface AuthUser {
    id: string;
    email: string;
    name: string;
    image?: string | null;
}

export interface AuthSession {
    user: AuthUser;
    session: {
        id: string;
        expiresAt: string;
    };
}

export interface IAuthService {
    handleRequest(request: Request): Promise<Response>;
    getSession(headers: Headers): Promise<AuthSession | null>;
    isGoogleEnabled(): boolean;
}

class BetterAuthService implements IAuthService {
    private auth: ReturnType<typeof betterAuth>;
    private googleEnabled: boolean;

    constructor(db: DatabaseService) {
        const googleClientId = Env.getGoogleClientId();
        const googleClientSecret = Env.getGoogleClientSecret();
        this.googleEnabled = Boolean(googleClientId && googleClientSecret);

        const socialProviders: Record<string, any> = {};
        if (this.googleEnabled && googleClientId && googleClientSecret) {
            socialProviders.google = {
                clientId: googleClientId,
                clientSecret: googleClientSecret,
            };
        }

        const baseURL = Env.getAuthBaseURL();
        this.auth = betterAuth({
            database: db.getPool(),
            secret: Env.getAuthSecret(),
            baseURL,
            basePath: "/api/auth",
            trustedOrigins: [baseURL],
            emailAndPassword: {
                enabled: true,
                minPasswordLength: 8,
            },
            socialProviders,
            session: {
                expiresIn: 60 * 60 * 24 * 7, // 7 days
                updateAge: 60 * 60 * 24, // refresh daily on activity
                cookieCache: {
                    enabled: true,
                    maxAge: 60 * 5, // 5 min signed cookie cache
                },
            },
        });
    }

    public async init(): Promise<void> {
        const { runMigrations } = await getMigrations(this.auth.options);
        await runMigrations();
    }

    public isGoogleEnabled(): boolean {
        return this.googleEnabled;
    }

    public async handleRequest(request: Request): Promise<Response> {
        return await this.auth.handler(request);
    }

    public async getSession(headers: Headers): Promise<AuthSession | null> {
        const result = await this.auth.api.getSession({ headers });
        if (!result || !result.user || !result.session) {
            return null;
        }

        return {
            user: {
                id: String(result.user.id),
                email: String(result.user.email),
                name: String(result.user.name),
                image: result.user.image ?? null,
            },
            session: {
                id: String(result.session.id),
                expiresAt: new Date(result.session.expiresAt).toISOString(),
            },
        };
    }
}

export default BetterAuthService;
