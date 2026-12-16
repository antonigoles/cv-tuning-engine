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

    public async initSchema(): Promise<void> {
        await this.query(`CREATE EXTENSION IF NOT EXISTS "pgcrypto";`);
        await this.query(`
            CREATE TABLE IF NOT EXISTS users (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                email TEXT NOT NULL UNIQUE,
                name TEXT NOT NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
        `);
        await this.query(`
            CREATE TABLE IF NOT EXISTS cvs (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                title TEXT NOT NULL,
                data JSONB NOT NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
        `);
        await this.query(`
            CREATE INDEX IF NOT EXISTS idx_cvs_user_id ON cvs(user_id);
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
