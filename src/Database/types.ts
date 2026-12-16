// deno-lint-ignore-file no-explicit-any

export interface UserRecord {
    id: string;
    email: string;
    name: string;
    createdAt: string;
    updatedAt: string;
}

export interface CVRecord {
    id: string;
    userId: string;
    title: string;
    data: Record<string, any>;
    createdAt: string;
    updatedAt: string;
}

export interface CreateUserInput {
    email: string;
    name: string;
}

export interface UpdateUserInput {
    email?: string;
    name?: string;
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

export interface IUserRepository {
    list(): Promise<UserRecord[]>;
    findById(id: string): Promise<UserRecord | null>;
    findByEmail(email: string): Promise<UserRecord | null>;
    create(input: CreateUserInput): Promise<UserRecord>;
    update(id: string, input: UpdateUserInput): Promise<UserRecord | null>;
    delete(id: string): Promise<boolean>;
}

export interface ICVRepository {
    listByUserId(userId: string): Promise<CVRecord[]>;
    findById(id: string): Promise<CVRecord | null>;
    findByIdForUser(userId: string, cvId: string): Promise<CVRecord | null>;
    create(input: CreateCVInput): Promise<CVRecord>;
    update(userId: string, cvId: string, input: UpdateCVInput): Promise<CVRecord | null>;
    delete(userId: string, cvId: string): Promise<boolean>;
}

export class DuplicateEmailError extends Error {
    constructor(email: string) {
        super(`User with email '${email}' already exists.`);
    }
}
