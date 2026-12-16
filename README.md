# CV Tuning Engine

Web application and REST API for authoring, previewing, and tailoring resumes stored as structured JSON.

## What it does
- **Live JSON-to-HTML CV editor** with syntax highlighting, real-time preview, custom fonts, line/letter spacing, print-to-PDF, and 2-second auto-save.
- **Google OAuth & PostgreSQL storage** (via Better Auth) — each user manages their own CVs (create, edit, clone, rename, delete) and compressed WebP images with public URLs.
- **Per-user limits** stored in PostgreSQL (default: 20 CVs, 20k chars/CV, 8 MB/file, 20 MB total image storage).
- **Generate prompt for AI** — builds a ready-to-paste prompt from a job advert with 4 tailoring aggressiveness levels and optional target-language translation.

## Quick start (Docker Compose)

1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```

2. Configure required values in `.env`:
   - `BETTER_AUTH_SECRET` — random 32+ character string
   - `BETTER_AUTH_URL` — public app URL (default `http://localhost:8080`)
   - `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` — OAuth 2.0 Web Client credentials from Google Cloud / Firebase Console  
     *(add `http://localhost:8080/api/auth/callback/google` to **Authorized redirect URIs** and `http://localhost:8080` to **Authorized JavaScript origins**)*
   - `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`

3. Build and start the stack (app + PostgreSQL):
   ```bash
   docker compose up -d --build
   ```

4. Open `http://localhost:8080`.

## Local development (Deno)

Requires [Deno](https://deno.com/) 2.3+.

```bash
# Run server with auto-reload
deno run --watch --allow-all main.ts --server

# Run unit tests
deno test --allow-all tests/unit/RestApi.test.ts
```
