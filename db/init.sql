CREATE EXTENSION IF NOT EXISTS "pgcrypto";
-- Auth tables ("user", "session", "account", "verification") are managed automatically
-- by Better Auth migrations on app startup, followed by the `cvs` table referencing "user"(id).
