# TD.BIO + OPX SOCIETY CLUB — Experimental Audiovisual Collective Platform

Independent, modular web platform combining a collective digital archive, a curated net art directory, a sandboxed audiovisual laboratory, a directory-based workshop system, and a collaborative cloud file-sharing explorer.

Built to run on **GitHub Pages** (frontend) + **Supabase** (PostgreSQL, Row Level Security, Private Storage Buckets, and Edge Functions) with zero personal user accounts and zero paid hosting requirements during initial deployment.

---

## Architecture Overview

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, hash-based routing (`#/...`) for zero-config GitHub Pages compatibility.
- **Database & Security**: Supabase PostgreSQL with Row Level Security (`supabase/migrations/0001_initial_schema.sql` – `0004_storage_buckets.sql`).
- **Private File Storage**: Private `collective-vault` bucket (`public = false`). All downloads and previews use temporary signed URLs generated after server-side permission verification.
- **Atomic Quota Protection**: `reserve_upload_quota` PostgreSQL row-locking function prevents simultaneous uploads from exceeding the configured collective quota (1 GB default).
- **Modular Storage Adapter**: `src/lib/storageProvider.ts` decouples UI components from Supabase Storage so you can migrate to Cloudflare R2 or any S3-compatible provider without redesigning the frontend.
- **Sandboxed Lab**: `src/components/SandboxedLabRunner.tsx` executes HTML, WebGL, and GLSL experiments inside an opaque-origin `<iframe sandbox="allow-scripts">` without `allow-same-origin`, preventing any access to parent storage, session tokens, or admin actions.

---

## Step-by-Step Installation & Deployment Guide

### 1. Create the Supabase Project

1. Sign in at [supabase.com](https://supabase.com) and create a new free-tier project.
2. From **Project Settings → API**, record:
   - `Project URL` (`https://<project-ref>.supabase.co`)
   - `anon public` key (safe for frontend `VITE_SUPABASE_ANON_KEY`)
   - `service_role` secret key (keep strictly on Supabase Edge Functions; never expose in frontend code)

### 2. Configure the Database

Apply the migrations in `/supabase/migrations/` in order (`0001` through `0006`) using either the **Supabase CLI** or the **SQL Editor**:

```bash
npm install -g supabase
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase db push
```

This creates:
- Tables: `site_settings`, `folders`, `workshops`, `files`, `quota_reservations`, `net_art_links`, `lab_projects`, and server-only `access_secrets`, `auth_attempts`, `workshop_access_codes`, `folder_access_codes`, `access_versions`.
- Initial folders (`/ARCHIVE/...` and `/WORKSHOPS/arte-digital-touchdesigner-resolume/...` with folders `01_COURSE_MATERIALS` through `07_DOCUMENTATION`).
- Real storage calculation & access RPCs: `get_storage_stats()`, `get_folder_sizes()`, `get_restricted_access_stubs()`, `is_folder_effectively_public()`, `bump_access_version()`, `reserve_upload_quota()`, and `increment_download_count()`.

### 3. Configure Storage Buckets

`supabase/migrations/0004_storage_buckets.sql` creates the private `collective-vault` bucket with `public = false` and a 50 MB hard ceiling (application defaults to 30 MB, configurable in the Admin Panel). Zero public bucket policies are granted.

### 4. Deploy Backend Edge Functions

All six Edge Functions (`auth-session`, `admin-manage`, `browse-protected`, `storage-sign-upload`, `storage-complete-upload`, `storage-sign-download`) are self-contained single-file `index.ts` files ready for copy-paste deployment in **Supabase Dashboard → Edge Functions** (or CLI deploy with `--no-verify-jwt`):

- Set **Enforce JWT Verification = OFF** (`verify_jwt = false`) on all six functions (`auth-session`, `admin-manage`, `browse-protected`, `storage-sign-upload`, `storage-complete-upload`, `storage-sign-download`) because privileged authorization is verified inside each function using `x-collective-session` HMAC tokens signed with `SESSION_SIGNING_SECRET`.

```bash
supabase functions deploy auth-session --no-verify-jwt
supabase functions deploy admin-manage --no-verify-jwt
supabase functions deploy browse-protected --no-verify-jwt
supabase functions deploy storage-sign-upload --no-verify-jwt
supabase functions deploy storage-complete-upload --no-verify-jwt
supabase functions deploy storage-sign-download --no-verify-jwt
```

### 5. Set Administrator & Contributor Access Codes Securely

Configure your secrets in Supabase Vault / Edge Function Secrets (never in `.env` or frontend code):

```bash
supabase secrets set \
  ADMIN_PASSWORD="your-strong-admin-password" \
  CONTRIBUTOR_CODE="your-shared-contributor-code" \
  SESSION_SIGNING_SECRET="$(openssl rand -hex 32)"
```

Once signed into the website Admin Panel, you can rotate both codes anytime via the **Access Codes** tab (hashed with PBKDF2-SHA256 in `access_secrets`).

### 6. Connect the Frontend to Supabase

Create `.env.local` from `.env.example` for local development:

```env
VITE_SUPABASE_URL="https://YOUR_PROJECT_REF.supabase.co"
VITE_SUPABASE_ANON_KEY="your-public-anon-key"
VITE_BASE_PATH="./"
```

Run locally:

```bash
npm install
npm run dev
```

### 7. Export the Project to GitHub

```bash
git init
git add .
git commit -m "Initial commit: experimental audiovisual collective platform"
git branch -M main
git remote add origin https://github.com/YOUR_USER/YOUR_REPO.git
git push -u origin main
```

Verify `.env.local` is ignored by `.gitignore` before pushing.

### 8. Deploy the Frontend Through GitHub Pages

1. In your GitHub repository, open **Settings → Secrets and variables → Actions → Variables** and add:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
2. Open **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Push to `main` (or run **Actions → Deploy Collective Platform to GitHub Pages → Run workflow**).
4. `.github/workflows/deploy.yml` builds `dist/` with `VITE_BASE_PATH="/<repo-name>/"` and publishes to GitHub Pages.

### 9. Test File Uploads & Downloads from Different Devices

1. Open your published GitHub Pages URL on desktop and mobile.
2. Click **Access**, enter your `CONTRIBUTOR_CODE`, and open **Archive** or **Workshops → ARTE DIGITAL — TOUCHDESIGNER + RESOLUME**.
3. Upload a `.toe` / `.tox` file alongside an `.mp4` / `.webm` preview clip.
4. Confirm real upload progress completes, storage telemetry updates immediately, hover preview plays muted in a loop, and **Download** fetches via a temporary signed URL.

### 10. Verify Restricted Files Cannot Be Accessed Without Authorization

1. In the Admin Panel, create a restricted workshop or folder with an access code.
2. Upload a test file inside it, then click **Lock Session (Sign Out)**.
3. Verify the restricted folder and files are hidden from `anon` queries and `storage-sign-download` returns HTTP `403` until the correct workshop/folder access code is verified server-side.

### 11. Monitor Storage Consumption

The `COLLECTIVE_STORAGE://` terminal monitor computes real usage from `files.size_bytes + files.preview_size_bytes` and displays:
- **< 80%**: Configured accent (`STORAGE_AVAILABLE`)
- **80% – 95%**: Yellow (`STORAGE_WARNING_80_PLUS`)
- **> 95%**: Red (`STORAGE_CRITICAL_95_PLUS`)
- **100%**: Uploads locked (`STORAGE_FULL_UPLOADS_LOCKED`)

### 12. Migrate to Another Storage Provider (e.g. Cloudflare R2)

1. Keep the PostgreSQL metadata schema (`files`, `folders`, `reserve_upload_quota`).
2. Update `storage-sign-upload` and `storage-sign-download` Edge Functions to generate S3/R2 presigned `PUT`/`GET` URLs using AWS Signature V4.
3. Update `SupabaseStorageProvider` (or add `R2StorageProvider` implementing `StorageProvider`) in `src/lib/storageProvider.ts`. No UI components require changes.
