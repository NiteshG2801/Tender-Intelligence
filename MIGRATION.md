# MIGRATION.md — Tender Intelligence

This file is a complete, standalone handoff packet for moving development of this project to a different Claude account / different machine / different developer. It documents the **actual, verified current state** of the repository and its live deployment as of **2026-08-12**, not an aspirational design.

It complements, rather than replaces, two other files at the repo root:
- **`PHASE2_HANDOFF.md`** — a detailed, dated log of exactly what changed in the most recent development round and why. Read this for history/reasoning.
- **`README.md`** — the project's own user-facing documentation (setup, architecture philosophy, feature list).
- **`CLAUDE.md`** — short orientation + operating rules for a Claude Code session working in this repo. Read this first in a new session.

If anything here disagrees with the actual code, **the code is correct and this file is stale** — re-verify before trusting it, the same rule `PHASE2_HANDOFF.md` uses.

---

## 1. Project Overview

**Tender Intelligence** is a web app that takes a civil-construction tender from document upload through to a downloadable analysis report and back-office workflow: upload → parse → extract fields/eligibility criteria/submission documents → manual evidence checklist → eligibility verdict → document tracker → AI Q&A → Excel report → (optionally) fill in prescribed annexures/forms.

It explicitly supports a human bid/no-bid decision. It never claims or implies a tender will be awarded, and its extraction engine is designed to **never invent a value it can't cite** — anything not found in the source documents is marked "Not mentioned in document" rather than guessed, and conflicting values across documents are surfaced, not silently resolved.

- **Name**: `tender-intelligence` (see `package.json`)
- **GitHub**: https://github.com/NiteshG2801/Tender-Intelligence (branches `main` and `master`, kept identical)
- **Live deployment**: `http://76.13.42.128:3000` (see §9)

---

## 2. Current Architecture

Single Next.js application (both UI and API routes) + Postgres + MinIO (S3-compatible object storage) + a self-hosted Ollama LLM runtime, all orchestrated via Docker Compose. No separate backend service — Next.js App Router route handlers under `src/app/api/**` are the entire backend.

```
Browser
  │
  ▼
Next.js app (single container, port 3000)
  ├─ App Router pages (src/app/(app)/**, src/app/login, src/app/api/**)
  ├─ Session auth via httpOnly cookie + DB-backed session table (src/lib/auth/)
  ├─ Local deterministic extraction engine (src/lib/engine/**) — regex/keyword based, NOT an LLM
  ├─ Document parsing (src/lib/parsing/**) — PDF/DOCX/XLSX/ZIP + OCR fallback
  ├─ Form-fill engine (src/lib/formFill/**) — DOCX/PDF blank detection + fill
  ├─ AI Assistant (src/lib/assistant/**) — retrieval + Ollama HTTP client
  │
  ├──▶ PostgreSQL 16 (Prisma ORM, schema in prisma/schema.prisma)
  ├──▶ MinIO (S3 API) — original uploaded files, company library files, generated filled-form copies
  └──▶ Ollama (self-hosted LLM runtime, HTTP API on :11434) — AI Assistant only
```

No message queue, no separate worker process, no CDN, no external API keys of any kind. Everything the app depends on runs inside the same Docker Compose project.

---

## 3. Frontend

- **Framework**: Next.js 14.2.35, App Router, TypeScript, React 18.
- **Styling**: Tailwind CSS (`tailwind.config.ts`), a small custom neumorphic UI kit in `src/components/ui/` (`Badge`, `Button`, `Card`, `Input`, `ProgressBar`, `Select`) — no external component library.
- **Routing structure**:
  - `src/app/login/page.tsx` — public login page (no credential hints shown).
  - `src/app/(app)/layout.tsx` — authenticated shell (`TopNav`).
  - `src/app/(app)/dashboard/page.tsx` — tender list, submission countdown, delete.
  - `src/app/(app)/tenders/new/page.tsx` — title-only tender creation.
  - `src/app/(app)/tenders/[id]/layout.tsx` — per-tender header + tab bar (`TenderTabs`).
  - `src/app/(app)/tenders/[id]/{upload,screening,checklist,technical-review,documents,assistant,report}/page.tsx` — the seven tender tabs.
  - `src/app/(app)/tenders/[id]/files/[fileId]/{view,fill}/page.tsx` — document viewer and form-fill UI.
  - `src/app/(app)/library/page.tsx` + `library/[id]/view/page.tsx` — Company Document Library.
- Server Components fetch data directly via Prisma (`src/lib/db.ts`) in `page.tsx` files; interactive pieces are `'use client'` components (e.g. `ChecklistClient.tsx`, `DocumentsClient.tsx`, `UploadClient.tsx`, `AssistantClient.tsx`, `FormFillClient.tsx`) that call the API routes via `fetch`.
- No client-side state management library (no Redux/Zustand) — local `useState` plus `router.refresh()` to re-pull server data after a mutation.

---

## 4. Backend

All backend logic lives in Next.js Route Handlers (`src/app/api/**/route.ts`) plus plain TypeScript modules under `src/lib/`. Key subsystems:

- **Auth** (`src/lib/auth/`): email + bcrypt password hash, opaque DB-backed session ID in an httpOnly cookie (`SESSION_COOKIE`, see `constants.ts`) — no JWT, no signing secret. `src/middleware.ts` gates every non-public route, redirecting to `/login` (or returning 401 for `/api/*`) when the session cookie is absent. Roles: `ADMIN`, `BID_MANAGER`, `REVIEWER`, `VIEWER` (ascending trust order used by `roleAtLeast()`/`requireRoleOrResponse()` in `session.ts`).
- **Document ingestion** (`src/lib/parsing/`): `zip.ts` (ZIP expansion via `adm-zip`), `pdf.ts` (`pdfjs-dist`, page-by-page text + low-text-page OCR flagging), `docx.ts` (`mammoth`), `xlsx.ts` (`exceljs` — handles `.xlsm`, hidden sheets, password-protected-workbook detection, BOQ header-aware column labeling), `ocr.ts` (Tesseract.js fallback for scanned pages), `ingest.ts` (dispatches by MIME type), `volumeCheck.ts` (standard-volume detection with evidence), `mime.ts`/`types.ts` (MIME/kind routing).
- **Analysis engine** (`src/lib/engine/`): a deterministic, local, regex/keyword-cluster engine — **no LLM call**, by explicit standing project decision (see README's "The Analysis Engine" section). `extractFields.ts` (screening/technical fields with citations + structured conflict detection), `requirementDetection.ts` (eligibility criteria clustering), `documentDetection.ts` (Forms/Annexures/Schedules detection), `corpus.ts` (builds the per-tender searchable chunk list from parsed `FileSection` rows), `persist.ts` (idempotent upserts that never clobber user edits), `localRuleEngine.ts` (the concrete `AnalysisEngine` implementation), `types.ts` (the `AnalysisEngine` interface — swap in an LLM-backed implementation here later without touching call sites).
- **AI Assistant** (`src/lib/assistant/`): `retrieval.ts` (keyword-overlap search over `FileSection` text + a fast-path direct match against already-extracted `ExtractedField` rows + `CompanyDocumentLibrary` search), `ollamaClient.ts` (thin fetch wrapper around Ollama's `/api/generate`, throws a typed `OllamaUnavailableError` on any failure), `assistant.ts` (orchestrates: direct-field fast path → keyword retrieval → Ollama summarization strictly scoped to retrieved passages → graceful degrade to raw citations if Ollama is unreachable → honest "not found" if nothing matches).
- **Form fill** (`src/lib/formFill/`): `docxFill.ts` (raw-XML underscore-run detection/replacement inside `word/document.xml`, byte-exact elsewhere), `pdfFill.ts` (AcroForm field fill via `pdf-lib`, or positioned-overlay fill via `pdfjs-dist` detection + `pdf-lib` drawing), `shared.ts` (label-guessing heuristic), `index.ts` (dispatch by MIME type).
- **Excel report** (`src/lib/excel/report.ts`): 5-sheet `exceljs` workbook (Management Summary, Bid/No-Bid Recommendation, Eligibility Matrix, Screening Fields, Document Index) + an automatic 6th "Outstanding Items" sheet.
- **Cross-cutting**: `audit.ts` (append-only audit log on every mutation), `verdict.ts` (pure eligibility-verdict computation), `readyToSubmit.ts` (the submission-readiness gate, computed server-side), `tenderStatus.ts` (syncs `Tender.status` from the verdict after any change), `tenderMetadata.ts` (backfills `Tender.number/authority/issueDate/estimatedValue` from confirmed extraction once analysis has run), `storage/s3.ts` (MinIO client wrapper), `dateGuess.ts` (best-effort free-text date parsing for the dashboard countdown).

---

## 5. Database

- **Engine**: PostgreSQL 16 (Alpine image in Docker Compose).
- **ORM**: Prisma 5.19.1. Schema: `prisma/schema.prisma` (full model list below).
- **No migration files are used or committed.** Schema changes are applied by running `prisma db push --accept-data-loss` — this happens automatically on every container start via `docker-entrypoint.sh`. This is a known, disclosed limitation (see §15) — fine pre-production, but means there's no migration history to review for schema evolution; the schema file itself is the only source of truth.
- **Seeding**: `prisma/seed.ts` runs after every schema sync (also via `docker-entrypoint.sh`), upserting 4 accounts by email (see §13 for current values) — it never deletes accounts not in its list.

**Models** (see `prisma/schema.prisma` for exact fields): `User`, `Session`, `Tender`, `TenderFile`, `FileSection`, `ExtractedField` (has `line`, `conflicts: Json?` for structured multi-source conflict citations), `EligibilityCriterion`, `SubmissionDocument`, `CompanyDocumentLibrary`, `RiskItem` (unused by app code, kept for any historical data — see §15), `ClarificationQuestion` (same), `FilledFormOutput` (generated form-fill copies), `AuditLog`.

Notable relation detail: every `sourceFileId` foreign key to `TenderFile` uses `onDelete: SetNull` — deleting an uploaded file clears its citation on any extracted data rather than deleting the extracted data itself or failing.

---

## 6. MinIO (Object Storage)

- S3-compatible, self-hosted, single bucket (`S3_BUCKET`, default `tender-files`).
- Client wrapper: `src/lib/storage/s3.ts` (`@aws-sdk/client-s3`, path-style addressing).
- Stores three kinds of objects, all keyed as `<prefix>/<uuid>-<sanitized-original-filename>`:
  - `tenders/<tenderId>/...` — original uploaded tender files (never modified after upload).
  - `library/...` — Company Document Library files.
  - `tenders/<tenderId>/filled-forms/...` — generated filled-form copies (see §4 Form fill) — the original source `TenderFile` object is never touched.
- The bucket is created automatically by the one-shot `createbuckets` Compose service (`minio/mc`) on every `docker compose up`.
- Download routes support `?mode=inline` (vs. the default `attachment`) for the in-app document viewer.

---

## 7. Ollama (AI Assistant)

- **Why**: the app's core extraction engine is deliberately non-LLM (see §4). The AI Assistant is a separate, optional feature layered on top, added specifically with a **self-hosted, open-source, no-external-API-key** requirement — nothing about this app calls a paid hosted LLM API anywhere.
- **Runtime**: `ollama/ollama:latest` Docker image, one Compose service (`ollama`), model configured via `OLLAMA_MODEL` (default `llama3.2:3b`), pulled automatically on first boot by a one-shot `pull-ollama-model` Compose service.
- **App-side integration**: `src/lib/assistant/ollamaClient.ts` calls `http://ollama:11434/api/generate` (non-streaming, `temperature: 0.1`, 60s timeout). `OLLAMA_BASE_URL` and `OLLAMA_MODEL` are the only two env vars involved.
- **Scope discipline**: the assistant only ever answers from (a) this tender's already-extracted fields, (b) this tender's parsed document text, (c) the Company Document Library. It is explicitly instructed (system prompt in `assistant.ts`) never to use outside knowledge, and to say `"Information not found in the available sources."` verbatim if the retrieved context doesn't answer the question. **Public web search is not implemented** — deferred, and the UI says so honestly.
- **Failure mode**: if Ollama is unreachable or the model isn't loaded, the app does not error out — it falls back to showing the raw keyword-matched passages it already retrieved, clearly labeled "AI summarization unavailable."

---

## 8. Docker / Services

`docker-compose.yml` defines 6 services:

| Service | Image | Purpose | Persists data? |
|---|---|---|---|
| `db` | `postgres:16-alpine` | Primary database | Yes — `postgres-data` volume |
| `minio` | `minio/minio:latest` | Object storage | Yes — `minio-data` volume |
| `createbuckets` | `minio/mc:latest` | One-shot: creates the S3 bucket, exits | No |
| `ollama` | `ollama/ollama:latest` | LLM runtime for AI Assistant | Yes — `ollama-data` volume (model weights) |
| `pull-ollama-model` | `ollama/ollama:latest` | One-shot: pulls `OLLAMA_MODEL`, exits (no-op if already pulled) | No |
| `app` | built from `./Dockerfile` | The Next.js app itself | No (stateless) |

`db` and `minio` ports are bound to `127.0.0.1` only (not exposed externally) — a deliberate security fix from an earlier round. `app` publishes `3000` and `ollama` publishes `127.0.0.1:11434` only.

`Dockerfile`: `node:20-bookworm` base, installs native build deps for `canvas` (OCR page rasterization — see `optionalDependencies` in `package.json`), runs `npm install`, `prisma generate`, `next build`, and `npm run prepare-tessdata` (downloads the English Tesseract language file into the image at build time — see `scripts/fetch-tessdata.ts`). `docker-entrypoint.sh` is the container's `ENTRYPOINT`: waits for Postgres, runs `prisma db push --accept-data-loss`, runs `npm run seed`, then execs the `CMD` (`npm start`).

---

## 9. VPS / Deployment Setup

- **Provider**: Hostinger.
- **VM ID**: `1340184`, hostname `srv1340184.hstgr.cloud`, public IP `76.13.42.128`.
- **Plan**: KVM 1 — **1 vCPU, 4096 MB RAM, 51200 MB disk**. This is a small, tightly-shared box (see §15 — it also hosts unrelated WordPress, n8n, and nginx-proxy-manager instances for the project owner; those must never be touched by this project's deploys).
- **Docker Compose project name on the VPS**: `tender-intelligence`.
- **Deployed via**: Hostinger's own Docker Compose management API (not plain SSH + `docker compose` by hand), through an internal MCP tool integration the previous Claude sessions used directly. If you don't have that same integration available, the equivalent manual steps are:
  1. SSH into the VPS.
  2. `cd` into wherever the project's compose directory lives (or `git clone` the repo fresh).
  3. Create a `.env` (or equivalent) with the required variables (§10) — **reuse the existing `POSTGRES_PASSWORD`/`MINIO_ROOT_PASSWORD` values if you want the app to keep reading its existing Postgres/MinIO data**; Postgres will not re-run `initdb` (and thus won't apply a new password) against an existing data directory.
  4. `docker compose up -d --build` (the `--build` flag matters — see the gotcha below).
- **Critical gotcha, confirmed by direct testing on 2026-08-11**: re-running a plain `docker compose up` (or the equivalent Hostinger "redeploy" action) against an **already-existing** project does **not** rebuild the `app` image even when new commits exist upstream — it silently reuses whatever image was built last time. The only way to force a real rebuild through Hostinger's management API is to delete the project entirely and recreate it from the GitHub URL, which also **destroys the Postgres/MinIO volumes** (there is no partial/selective rebuild exposed through that API). If deploying manually via SSH instead, `docker compose up -d --build` (or `docker compose build && docker compose up -d`) achieves a real rebuild **without** any data loss — prefer that path if you have shell access.
- **Current live commit**: `eac5dbc` (verified live as of 2026-08-11 — see §13).
- **Current live data state**: the Postgres/MinIO volumes were wiped during the most recent deploy (see `PHASE2_HANDOFF.md` §12) — the live site currently has **zero tenders**, a clean slate. This was an explicit, confirmed tradeoff at the time (the data being wiped was test/demo data), not an accident.

---

## 10. Environment Variables Required

None of the actual values below are secrets in the traditional sense (no third-party API keys are used anywhere in this project), but the Postgres/MinIO passwords **do** gate access to whatever real data ends up in this app, so still treat them as credentials. See `.env.example` for the authoritative list with inline explanations — reproduced here for completeness (**no real values included**):

| Variable | Purpose | Notes |
|---|---|---|
| `POSTGRES_USER` | Postgres username | |
| `POSTGRES_PASSWORD` | Postgres password | Also embedded in `DATABASE_URL` |
| `POSTGRES_DB` | Postgres database name | |
| `DATABASE_URL` | Prisma connection string | Must match the three vars above |
| `COOKIE_SECURE` | `true`/`false` | Set `true` only once served over HTTPS — a `Secure` cookie is silently dropped over plain HTTP, breaking login with no visible error |
| `MINIO_ROOT_USER` | MinIO access key | |
| `MINIO_ROOT_PASSWORD` | MinIO secret key | App's `S3_ACCESS_KEY`/`S3_SECRET_KEY` are derived from these directly in `docker-compose.yml` |
| `S3_BUCKET` | Bucket name | Default `tender-files` |
| `TESSDATA_PATH` | OCR language-data path | Set at image build time, `/app/tessdata` |
| `OLLAMA_MODEL` | Ollama model tag | Default `llama3.2:3b` — must be pullable from https://ollama.com/library |

App-internal (not user-configured, hardcoded in `docker-compose.yml`): `S3_ENDPOINT`, `S3_REGION`, `S3_FORCE_PATH_STYLE`, `OLLAMA_BASE_URL`, `NODE_ENV`.

**No `.env` file exists in this repository** (confirmed absent on disk at handoff time) and none should ever be committed — `.gitignore` already excludes `.env`/`.env.local`.

---

## 11. How to Run Locally

Requires Docker Desktop.

```bash
cp .env.example .env
docker compose up -d --build
```

First boot takes several minutes: native `canvas` compilation, a Tesseract language-data download, and a ~2GB Ollama model pull happen in the background. The app itself becomes available well before the model finishes pulling — the AI Assistant just reports itself unavailable until it's ready.

- App: **http://localhost:3000**
- MinIO console: **http://localhost:9001**
- Seeded accounts: see §13.

To run without Docker (not the primary supported path, but works for quick iteration against an already-running `db`/`minio`): `npm install`, point `DATABASE_URL`/`S3_*` env vars at your own Postgres/MinIO, `npx prisma db push`, `npm run seed`, `npm run dev`. OCR and the AI Assistant will not work without `TESSDATA_PATH` and a reachable Ollama instance respectively, but the rest of the app functions.

**Verification commands** (no live DB needed for these): `npx tsc --noEmit` and `npm run build`.

---

## 12. How to Deploy

See §9 for the full VPS-specific mechanics and the critical rebuild gotcha. Summary:

1. Push commits to `origin main` (and `master`, kept in sync).
2. On the target host, get fresh source (`git pull` or a fresh clone) and rebuild the `app` image (`docker compose build app`), then `docker compose up -d`. If using Hostinger's compose-management API instead of direct SSH, be aware that only a full delete+recreate forces a real rebuild there, and that **destroys existing data** — always get explicit, informed confirmation before doing that, and take a VM snapshot first if that capability is available.
3. Verify: log in, check the top nav shows the expected admin identity, spot-check one or two of the newer tabs (AI Assistant, a document's "View"/"Fill in" links).

**Do not deploy speculatively** — only when there's a concrete reason to (a completed batch of work ready to go live, or an explicit user request).

---

## 13. Current Working Features

Everything below is implemented and was verified either via `tsc --noEmit` + `next build` + targeted smoke tests, or (for the items marked ✅live) directly against the running production deployment on 2026-08-11:

- ✅live Auth: login/logout, 4 roles, session cookie, route-level gating via middleware.
- ✅live Admin identity: **GACC**, `info@goodwilladvance.com` / `admin123` (change this before any real use). Three additional demo-seeded accounts exist for RBAC testing (`bidmanager@demo.test` / `bidmanager123`, `reviewer@demo.test` / `reviewer123`, `viewer@demo.test` / `viewer123`) — never shown in the UI.
- ✅live Dashboard: tender list, per-tender file/criteria/document counts, submission-deadline countdown with explicit copy, tender delete (+ MinIO cleanup).
- ✅live Title-only tender creation; rest of the metadata is backfilled from extraction with citations after the first analysis run.
- Upload & Map: ZIP/PDF/DOCX/XLSX/XLSM upload (batch or single, auto-expands ZIPs), per-file section/page map, addendum detection, standard-volume detection (shows what WAS found, with evidence, not just what's missing), file delete (+ MinIO cleanup), in-app document "View" (inline PDF / extracted-text fallback) alongside Download, "Fill in" link for `.docx`/`.pdf` files.
- Screening & Technical Review: auto-extracted fields with citations (document/page/clause/line), addenda-aware supersession, structured multi-source conflict cards when documents disagree, manual confirm/correct.
- Eligibility Checklist: auto-generated tender-specific criteria grouped by category, evidence attachment (pick from Company Library or upload inline), verdict banner (never a bare "ELIGIBLE" while any mandatory item is open), search + mandatory/status filters.
- Submission Document Tracker: auto-detected document list, HAVE/DO NOT HAVE status, company-file mapping with inline upload + View, filterable.
- ✅live AI Assistant: tender-scoped Q&A grounded in extracted fields + document text + Company Library, self-hosted Ollama, honest "not found" fallback, source citations distinguishing internal-document vs. company-library.
- Annexure/form auto-fill: detects blank fields in `.docx` (underscore-run patterns) and `.pdf` (real AcroForm fields, or the same underscore pattern via positioned overlay), generates a filled copy without ever touching the original upload.
- Report: 5-sheet Excel export (see §4) + an automatic 6th sheet when mandatory items are open.
- Company Document Library: upload, expiry tracking, in-app viewer.
- Full audit log on every mutation.
- OCR fallback for scanned/low-text PDF pages (Tesseract, fully offline, no external API).

## 14. Features Already Completed (against the original 15-item Phase 2 request)

All 15 requested features from the most recent development round are **complete**. See `PHASE2_HANDOFF.md` §4 for the detailed, itemized writeup of each (dashboard/tender lifecycle, title-only creation, standard-volume evidence, document viewer, structured citations + line numbers + conflicts, checklist fixes, inline evidence upload, global presentation, DOCX/PDF form auto-fill, company-file-mapping cleanup, Risks & Clarifications removal, GACC admin, AI Assistant).

Two deliberate scope decisions were made and confirmed with the user (not oversights):
- Risks & Clarifications was removed **entirely** (nav, pages, API routes, detection engine, Excel sheet) rather than kept as a dormant backend — the `RiskItem`/`ClarificationQuestion` tables remain in the schema, unused, for any historical data.
- The 3 non-admin demo accounts were kept (for RBAC testing) rather than deleted, since only the admin identity was ever user-facing.

---

## 15. Known Issues / Limitations (disclosed, not hidden)

- **Extraction engine recall trade-off**: the engine is deterministic regex/keyword matching, not an LLM — a requirement phrased in an unusual way that doesn't match a known synonym list won't be picked up automatically. This is an explicit architectural choice (never invent, always cite), not a bug to "fix" generically.
- **AI Assistant retrieval** is keyword-overlap based, not semantic/embedding search — same recall trade-off as above. It correctly says "not found" rather than guessing when retrieval comes up empty.
- **Form-fill detection is pattern-based** (underscore runs, or real PDF AcroForm fields only) — a form using a different blank convention (bare whitespace, Word content controls) will correctly report zero blanks rather than guessing at them.
- **PDF form-fill (non-AcroForm path) is a visual overlay only**: the original underscore text is still technically present if the filled PDF is re-extracted as text — only visually covered when viewed/printed. This is the necessary tradeoff for never editing the original content stream.
- **No Prisma migration history** — schema changes apply via `prisma db push`, which is fine pre-production but should be revisited before this holds real, long-lived production data.
- **`persist.ts` double-click race**: rapidly double-clicking "Run analysis" can create duplicate extracted rows. Identified in an earlier code review, not yet fixed.
- **No automated test suite** — verification throughout has been `tsc --noEmit` + `next build` + hand-written, one-off smoke test scripts (written, run, and deleted; not committed). There is no `npm test`.
- **VPS capacity is tight for the AI Assistant**: 1 vCPU / 4GB RAM total, shared with unrelated WordPress/n8n instances. Baseline usage post-deploy was healthy (~1GB RAM, ~5% CPU), but real concurrent load on the AI Assistant (which needs the single CPU core for inference) has not been stress-tested.
- **Live database is currently empty** — the most recent deploy wiped it (confirmed, intentional — see §9). There is no real tender data to validate the full workflow against yet.
- **Report workbook** doesn't yet export a Submission Calendar or Responsibility Matrix sheet (the underlying owner/due-date data exists on the Checklist and in the DB, just isn't exported).

---

## 16. Remaining TODOs

Nothing from the originally-scoped 15-feature request is outstanding. Forward-looking, not-yet-requested work worth considering next:

1. Upload real tender documents to the live (or a local) instance and exercise the full pipeline end-to-end, including the AI Assistant's actual Ollama generation path (not yet exercised against real content — only its "not found" and "unreachable" fallback paths have been verified live).
2. Monitor the VPS under real AI Assistant usage; decide whether the 1 vCPU / 4GB plan needs upgrading, or whether to point `OLLAMA_MODEL` at something even smaller.
3. Consider adding the Submission Calendar / Responsibility Matrix Excel sheets.
4. Consider whether `persist.ts`'s double-click race is worth fixing (add a request-level lock or debounce).
5. Consider adding a real automated test suite if this project keeps growing.
6. If real annexures reveal blank-field conventions the current detector misses, extend `src/lib/formFill/shared.ts`'s pattern rather than guessing at a generic solution.

## 17. Exact Point Where Development Should Continue

**There is no task in progress.** The repository is in a clean, fully-committed, fully-pushed state (`git status` shows nothing to commit as of this writing), and the live deployment matches the latest commit. A new session should:

1. Read `CLAUDE.md`, then this file, then `PHASE2_HANDOFF.md` for full history — in that order.
2. Treat §16 above as the candidate backlog, but confirm priority with the user rather than assuming — none of it was explicitly requested yet.
3. Before touching the live VPS in any way, re-read §9's rebuild gotcha and the shared-VPS warning (§15/§9) — this has already caused one near-miss (a redeploy attempt that silently did nothing) and one confirmed data wipe (explicitly approved) in the most recent session.
