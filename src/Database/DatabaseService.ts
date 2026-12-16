// deno-lint-ignore-file no-explicit-any
import pg from "npm:pg@8.16.0";
import Env from "../Core/Env.ts";

const { Pool } = pg;

export type QueryResult<T = Record<string, any>> = {
    rows: T[];
    rowCount: number | null;
};

export interface Queryable {
    query<T = Record<string, any>>(text: string, params?: unknown[]): Promise<QueryResult<T>>;
}

class DatabaseService implements Queryable {
    private pool: InstanceType<typeof Pool>;

    constructor(connectionString?: string) {
        const url = connectionString ?? Env.getDatabaseURL();
        if (!url) {
            throw new Error("DATABASE_URL is not configured.");
        }
        this.pool = new Pool({ connectionString: url });
    }

    public getPool(): InstanceType<typeof Pool> {
        return this.pool;
    }

    public async query<T = Record<string, any>>(
        text: string,
        params?: unknown[],
    ): Promise<QueryResult<T>> {
        const result = await this.pool.query(text, params);
        return {
            rows: result.rows as T[],
            rowCount: result.rowCount,
        };
    }

    /**
     * Ensures the application-specific `cvs` table exists and references
     * Better Auth's `"user"(id)` table (TEXT primary key).
     * Must be called AFTER Better Auth migrations have created `"user"`.
     */
    public async initAppSchema(): Promise<void> {
        await this.query(`CREATE EXTENSION IF NOT EXISTS "pgcrypto";`);

        // If a legacy `cvs` table from pre-auth setup exists with UUID user_id, migrate cleanly
        const legacyCheck = await this.query<{ data_type: string }>(
            `SELECT data_type
             FROM information_schema.columns
             WHERE table_schema = 'public' AND table_name = 'cvs' AND column_name = 'user_id'`,
        );
        if (legacyCheck.rows[0]?.data_type === "uuid") {
            await this.query(`DROP TABLE IF EXISTS cvs CASCADE;`);
            await this.query(`DROP TABLE IF EXISTS users CASCADE;`);
        }

        await this.query(`
            CREATE TABLE IF NOT EXISTS cvs (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
                title TEXT NOT NULL,
                data JSONB NOT NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
        `);
        await this.query(`
            CREATE INDEX IF NOT EXISTS idx_cvs_user_id ON cvs(user_id);
        `);

        await this.query(`
            CREATE TABLE IF NOT EXISTS user_limits (
                user_id TEXT PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
                max_cvs INTEGER NOT NULL DEFAULT 20,
                max_cv_chars INTEGER NOT NULL DEFAULT 20000,
                max_file_size_bytes BIGINT NOT NULL DEFAULT 8388608,
                max_total_storage_bytes BIGINT NOT NULL DEFAULT 20971520,
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
        `);

        await this.query(`
            CREATE TABLE IF NOT EXISTS user_images (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
                filename TEXT NOT NULL,
                mime_type TEXT NOT NULL,
                size_bytes INTEGER NOT NULL,
                original_size_bytes INTEGER NOT NULL,
                width INTEGER NOT NULL,
                height INTEGER NOT NULL,
                data BYTEA NOT NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
        `);
        await this.query(`
            CREATE INDEX IF NOT EXISTS idx_user_images_user_id ON user_images(user_id);
        `);
    }

    public async waitForConnection(retries = 10, delayMs = 1000): Promise<void> {
        let lastError: unknown;
        for (let attempt = 1; attempt <= retries; attempt++) {
            try {
                await this.query("SELECT 1");
                return;
            } catch (err) {
                lastError = err;
                if (attempt < retries) {
                    await new Promise((resolve) => setTimeout(resolve, delayMs));
                }
            }
        }
        throw lastError;
    }

    public async healthCheck(): Promise<boolean> {
        try {
            await this.query("SELECT 1");
            return true;
        } catch {
            return false;
        }
    }

    public async close(): Promise<void> {
        await this.pool.end();
    }
}

export default DatabaseService;
