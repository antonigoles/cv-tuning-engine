// deno-lint-ignore-file no-explicit-any
import { Queryable } from "./DatabaseService.ts";
import { IUserLimitsRepository, UserLimitsRecord } from "./types.ts";

function mapLimitsRow(row: Record<string, any>): UserLimitsRecord {
    return {
        userId: String(row.user_id),
        maxCvs: Number(row.max_cvs),
        maxCvChars: Number(row.max_cv_chars),
        maxFileSizeBytes: Number(row.max_file_size_bytes),
        maxTotalStorageBytes: Number(row.max_total_storage_bytes),
        updatedAt: new Date(row.updated_at).toISOString(),
    };
}

class UserLimitsRepository implements IUserLimitsRepository {
    constructor(private db: Queryable) {}

    public async getOrCreateForUser(userId: string): Promise<UserLimitsRecord> {
        await this.db.query(
            `INSERT INTO user_limits (user_id)
             VALUES ($1)
             ON CONFLICT (user_id) DO NOTHING`,
            [userId],
        );
        const res = await this.db.query(
            `SELECT user_id, max_cvs, max_cv_chars, max_file_size_bytes, max_total_storage_bytes, updated_at
             FROM user_limits
             WHERE user_id = $1`,
            [userId],
        );
        return mapLimitsRow(res.rows[0]);
    }
}

export default UserLimitsRepository;
