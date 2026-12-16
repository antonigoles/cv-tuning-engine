// deno-lint-ignore-file no-explicit-any
import { Queryable } from "./DatabaseService.ts";
import {
    CreateUserInput,
    DuplicateEmailError,
    IUserRepository,
    UpdateUserInput,
    UserRecord,
} from "./types.ts";

function mapUserRow(row: Record<string, any>): UserRecord {
    return {
        id: String(row.id),
        email: String(row.email),
        name: String(row.name),
        createdAt: new Date(row.created_at).toISOString(),
        updatedAt: new Date(row.updated_at).toISOString(),
    };
}

class UserRepository implements IUserRepository {
    constructor(private db: Queryable) {}

    public async list(): Promise<UserRecord[]> {
        const res = await this.db.query(
            `SELECT id, email, name, created_at, updated_at
             FROM users
             ORDER BY created_at DESC`,
        );
        return res.rows.map(mapUserRow);
    }

    public async findById(id: string): Promise<UserRecord | null> {
        const res = await this.db.query(
            `SELECT id, email, name, created_at, updated_at
             FROM users
             WHERE id = $1`,
            [id],
        );
        return res.rows[0] ? mapUserRow(res.rows[0]) : null;
    }

    public async findByEmail(email: string): Promise<UserRecord | null> {
        const res = await this.db.query(
            `SELECT id, email, name, created_at, updated_at
             FROM users
             WHERE LOWER(email) = LOWER($1)`,
            [email],
        );
        return res.rows[0] ? mapUserRow(res.rows[0]) : null;
    }

    public async create(input: CreateUserInput): Promise<UserRecord> {
        try {
            const res = await this.db.query(
                `INSERT INTO users (email, name)
                 VALUES ($1, $2)
                 RETURNING id, email, name, created_at, updated_at`,
                [input.email.trim(), input.name.trim()],
            );
            return mapUserRow(res.rows[0]);
        } catch (err: any) {
            if (err?.code === "23505") {
                throw new DuplicateEmailError(input.email);
            }
            throw err;
        }
    }

    public async update(id: string, input: UpdateUserInput): Promise<UserRecord | null> {
        const existing = await this.findById(id);
        if (!existing) return null;

        const nextEmail = input.email !== undefined ? input.email.trim() : existing.email;
        const nextName = input.name !== undefined ? input.name.trim() : existing.name;

        try {
            const res = await this.db.query(
                `UPDATE users
                 SET email = $1, name = $2, updated_at = NOW()
                 WHERE id = $3
                 RETURNING id, email, name, created_at, updated_at`,
                [nextEmail, nextName, id],
            );
            return res.rows[0] ? mapUserRow(res.rows[0]) : null;
        } catch (err: any) {
            if (err?.code === "23505") {
                throw new DuplicateEmailError(nextEmail);
            }
            throw err;
        }
    }

    public async delete(id: string): Promise<boolean> {
        const res = await this.db.query(`DELETE FROM users WHERE id = $1`, [id]);
        return (res.rowCount ?? 0) > 0;
    }
}

export default UserRepository;
