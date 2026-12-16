import "jsr:@std/dotenv/load";

class Env {
    private static readVariableOrCrash(key: string): string {
        const variable = Deno.env.get(key);
        if (!variable) {
            throw new Error(`Uninitialized env variable \"${key}\"`);
        }
        return variable;
    }

    public static getExportsPath(): string {
        return Env.readVariableOrCrash('EXPORTS_FOLDER_PATH')
    }

    public static getAssetsPath(): string {
        return Env.readVariableOrCrash('ASSETS_FOLDER_PATH')
    }

    public static getOpenAIToken(): string {
        return Env.readVariableOrCrash('OPEN_AI_TOKEN')
    }

    public static getOllamaURL(): string {
        return Env.readVariableOrCrash('OLLAMA_URL')
    }

    public static getModelName(): string {
        return Env.readVariableOrCrash('LOCAL_MODEL')
    }

    public static getDatabaseURL(): string | null {
        return Deno.env.get('DATABASE_URL') ?? null;
    }

    public static getAuthSecret(): string {
        const secret = Deno.env.get('BETTER_AUTH_SECRET')?.trim();
        const isProd = Deno.env.get('NODE_ENV') === 'production';
        const isWeak = !secret || secret.length < 32 || secret.startsWith('change-this-secret');
        if (isProd && isWeak) {
            throw new Error(
                'BETTER_AUTH_SECRET must be set to a strong random string (32+ chars) in production.',
            );
        }
        if (isWeak) {
            console.warn(
                '[Security Warning] Using weak or default BETTER_AUTH_SECRET. Set a strong 32+ char secret in .env before deploying.',
            );
        }
        return secret || 'dev-only-change-me-in-production-32-chars-min';
    }

    public static getAuthBaseURL(): string {
        const port = Deno.env.get('PORT') ?? '8080';
        return Deno.env.get('BETTER_AUTH_URL') ?? `http://localhost:${port}`;
    }

    public static getGoogleClientId(): string | null {
        const val = Deno.env.get('GOOGLE_CLIENT_ID')?.trim();
        return val ? val : null;
    }

    public static getGoogleClientSecret(): string | null {
        const val = Deno.env.get('GOOGLE_CLIENT_SECRET')?.trim();
        return val ? val : null;
    }
}

export default Env;