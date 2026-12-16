// deno-lint-ignore-file no-explicit-any
import { Queryable } from "./DatabaseService.ts";
import {
    CreateCVInput,
    CVRecord,
    ICVRepository,
    UpdateCVInput,
} from "./types.ts";

function mapCVRow(row: Record<string, any>): CVRecord {
    const data = typeof row.data === "string" ? JSON.parse(row.data) : row.data;
    return {
        id: String(row.id),
        userId: String(row.user_id),
        title: String(row.title),
        data,
        createdAt: new Date(row.created_at).toISOString(),
        updatedAt: new Date(row.updated_at).toISOString(),
    };
}

class CVRepository implements ICVRepository {
    constructor(private db: Queryable) {}

    public async listByUserId(userId: string): Promise<CVRecord[]> {
        const res = await this.db.query(
            `SELECT id, user_id, title, data, created_at, updated_at
             FROM cvs
             WHERE user_id = $1
             ORDER BY updated_at DESC`,
            [userId],
        );
        return res.rows.map(mapCVRow);
    }

    public async countByUserId(userId: string): Promise<number> {
        const res = await this.db.query<{ count: string }>(
            `SELECT COUNT(*)::text AS count FROM cvs WHERE user_id = $1`,
            [userId],
        );
        return Number(res.rows[0]?.count ?? 0);
    }

    public async findById(id: string): Promise<CVRecord | null> {
        const res = await this.db.query(
            `SELECT id, user_id, title, data, created_at, updated_at
             FROM cvs
             WHERE id = $1`,
            [id],
        );
        return res.rows[0] ? mapCVRow(res.rows[0]) : null;
    }

    public async findByIdForUser(userId: string, cvId: string): Promise<CVRecord | null> {
        const res = await this.db.query(
            `SELECT id, user_id, title, data, created_at, updated_at
             FROM cvs
             WHERE id = $1 AND user_id = $2`,
            [cvId, userId],
        );
        return res.rows[0] ? mapCVRow(res.rows[0]) : null;
    }

    public async create(input: CreateCVInput): Promise<CVRecord> {
        const res = await this.db.query(
            `INSERT INTO cvs (user_id, title, data)
             VALUES ($1, $2, $3::jsonb)
             RETURNING id, user_id, title, data, created_at, updated_at`,
            [input.userId, input.title.trim(), JSON.stringify(input.data)],
        );
        return mapCVRow(res.rows[0]);
    }

    public async update(
        userId: string,
        cvId: string,
        input: UpdateCVInput,
    ): Promise<CVRecord | null> {
        const existing = await this.findByIdForUser(userId, cvId);
        if (!existing) return null;

        const nextTitle = input.title !== undefined ? input.title.trim() : existing.title;
        const nextData = input.data !== undefined ? input.data : existing.data;

        const res = await this.db.query(
            `UPDATE cvs
             SET title = $1, data = $2::jsonb, updated_at = NOW()
             WHERE id = $3 AND user_id = $4
             RETURNING id, user_id, title, data, created_at, updated_at`,
            [nextTitle, JSON.stringify(nextData), cvId, userId],
        );
        return res.rows[0] ? mapCVRow(res.rows[0]) : null;
    }

    public async delete(userId: string, cvId: string): Promise<boolean> {
        const res = await this.db.query(
            `DELETE FROM cvs WHERE id = $1 AND user_id = $2`,
            [cvId, userId],
        );
        return (res.rowCount ?? 0) > 0;
    }
}

export default CVRepository;
