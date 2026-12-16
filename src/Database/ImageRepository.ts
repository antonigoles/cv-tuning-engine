// deno-lint-ignore-file no-explicit-any
import { Queryable } from "./DatabaseService.ts";
import {
    CreateImageInput,
    IImageRepository,
    ImageRecord,
    ImageWithDataRecord,
    UpdateImageDataInput,
} from "./types.ts";

function mapImageRow(row: Record<string, any>): ImageRecord {
    return {
        id: String(row.id),
        userId: String(row.user_id),
        filename: String(row.filename),
        mimeType: String(row.mime_type),
        sizeBytes: Number(row.size_bytes),
        originalSizeBytes: Number(row.original_size_bytes),
        width: Number(row.width),
        height: Number(row.height),
        createdAt: new Date(row.created_at).toISOString(),
    };
}

function toUint8Array(raw: unknown): Uint8Array {
    if (raw instanceof Uint8Array) return raw;
    if (raw instanceof ArrayBuffer) return new Uint8Array(raw);
    return new Uint8Array();
}

class ImageRepository implements IImageRepository {
    constructor(private db: Queryable) {}

    public async listByUserId(userId: string): Promise<ImageRecord[]> {
        const res = await this.db.query(
            `SELECT id, user_id, filename, mime_type, size_bytes, original_size_bytes, width, height, created_at
             FROM user_images
             WHERE user_id = $1
             ORDER BY created_at DESC`,
            [userId],
        );
        return res.rows.map(mapImageRow);
    }

    public async getTotalBytesByUserId(userId: string): Promise<number> {
        const res = await this.db.query<{ total: string }>(
            `SELECT COALESCE(SUM(size_bytes), 0)::text AS total
             FROM user_images
             WHERE user_id = $1`,
            [userId],
        );
        return Number(res.rows[0]?.total ?? 0);
    }

    public async findPublicById(imageId: string): Promise<ImageWithDataRecord | null> {
        const res = await this.db.query(
            `SELECT id, user_id, filename, mime_type, size_bytes, original_size_bytes, width, height, data, created_at
             FROM user_images
             WHERE id = $1`,
            [imageId],
        );
        if (!res.rows[0]) return null;
        return {
            ...mapImageRow(res.rows[0]),
            data: toUint8Array(res.rows[0].data),
        };
    }

    public async findByIdForUser(
        userId: string,
        imageId: string,
    ): Promise<ImageWithDataRecord | null> {
        const res = await this.db.query(
            `SELECT id, user_id, filename, mime_type, size_bytes, original_size_bytes, width, height, data, created_at
             FROM user_images
             WHERE id = $1 AND user_id = $2`,
            [imageId, userId],
        );
        if (!res.rows[0]) return null;
        return {
            ...mapImageRow(res.rows[0]),
            data: toUint8Array(res.rows[0].data),
        };
    }

    public async create(input: CreateImageInput): Promise<ImageRecord> {
        const res = await this.db.query(
            `INSERT INTO user_images (user_id, filename, mime_type, size_bytes, original_size_bytes, width, height, data)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
             RETURNING id, user_id, filename, mime_type, size_bytes, original_size_bytes, width, height, created_at`,
            [
                input.userId,
                input.filename.trim(),
                input.mimeType,
                input.sizeBytes,
                input.originalSizeBytes,
                input.width,
                input.height,
                input.data,
            ],
        );
        return mapImageRow(res.rows[0]);
    }

    public async updateData(
        userId: string,
        imageId: string,
        input: UpdateImageDataInput,
    ): Promise<ImageRecord | null> {
        const res = await this.db.query(
            `UPDATE user_images
             SET mime_type = $1, size_bytes = $2, width = $3, height = $4, data = $5
             WHERE id = $6 AND user_id = $7
             RETURNING id, user_id, filename, mime_type, size_bytes, original_size_bytes, width, height, created_at`,
            [
                input.mimeType,
                input.sizeBytes,
                input.width,
                input.height,
                input.data,
                imageId,
                userId,
            ],
        );
        return res.rows[0] ? mapImageRow(res.rows[0]) : null;
    }

    public async delete(userId: string, imageId: string): Promise<boolean> {
        const res = await this.db.query(
            `DELETE FROM user_images WHERE id = $1 AND user_id = $2`,
            [imageId, userId],
        );
        return (res.rowCount ?? 0) > 0;
    }
}

export default ImageRepository;
