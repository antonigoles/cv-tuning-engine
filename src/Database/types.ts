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
    findById(id: string): Promise<CVRecord | null>;
    findByIdForUser(userId: string, cvId: string): Promise<CVRecord | null>;
    create(input: CreateCVInput): Promise<CVRecord>;
    update(userId: string, cvId: string, input: UpdateCVInput): Promise<CVRecord | null>;
    delete(userId: string, cvId: string): Promise<boolean>;
}
