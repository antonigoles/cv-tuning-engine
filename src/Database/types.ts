// deno-lint-ignore-file no-explicit-any

export interface CVRecord {
    id: string;
    userId: string;
    title: string;
    data: Record<string, any>;
    createdAt: string;
    updatedAt: string;
}

export interface CreateCVInput {
    userId: string;
    title: string;
    data: Record<string, any>;
}

export interface UpdateCVInput {
    title?: string;
    data?: Record<string, any>;
}

export interface ICVRepository {
    listByUserId(userId: string): Promise<CVRecord[]>;
    countByUserId(userId: string): Promise<number>;
    findById(id: string): Promise<CVRecord | null>;
    findByIdForUser(userId: string, cvId: string): Promise<CVRecord | null>;
    create(input: CreateCVInput): Promise<CVRecord>;
    update(userId: string, cvId: string, input: UpdateCVInput): Promise<CVRecord | null>;
    delete(userId: string, cvId: string): Promise<boolean>;
}

export interface UserLimitsRecord {
    userId: string;
    maxCvs: number;
    maxCvChars: number;
    maxFileSizeBytes: number;
    maxTotalStorageBytes: number;
    updatedAt: string;
}

export const DEFAULT_USER_LIMITS = {
    maxCvs: 20,
    maxCvChars: 20_000,
    maxFileSizeBytes: 8 * 1024 * 1024, // 8 MB
    maxTotalStorageBytes: 20 * 1024 * 1024, // 20 MB
} as const;

export interface IUserLimitsRepository {
    getOrCreateForUser(userId: string): Promise<UserLimitsRecord>;
}

export interface ImageRecord {
    id: string;
    userId: string;
    filename: string;
    mimeType: string;
    sizeBytes: number;
    originalSizeBytes: number;
    width: number;
    height: number;
    createdAt: string;
}

export interface ImageWithDataRecord extends ImageRecord {
    data: Uint8Array;
}

export interface CreateImageInput {
    userId: string;
    filename: string;
    mimeType: string;
    sizeBytes: number;
    originalSizeBytes: number;
    width: number;
    height: number;
    data: Uint8Array;
}

export interface UpdateImageDataInput {
    mimeType: string;
    sizeBytes: number;
    width: number;
    height: number;
    data: Uint8Array;
}

export interface IImageRepository {
    listByUserId(userId: string): Promise<ImageRecord[]>;
    getTotalBytesByUserId(userId: string): Promise<number>;
    findPublicById(imageId: string): Promise<ImageWithDataRecord | null>;
    findByIdForUser(userId: string, imageId: string): Promise<ImageWithDataRecord | null>;
    create(input: CreateImageInput): Promise<ImageRecord>;
    updateData(userId: string, imageId: string, input: UpdateImageDataInput): Promise<ImageRecord | null>;
    delete(userId: string, imageId: string): Promise<boolean>;
}
