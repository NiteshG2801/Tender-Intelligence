# Tender Intelligence & Bid Management System

A web app that takes a civil construction tender from document upload through to a downloadable analysis report: upload → extract → detect eligibility requirements → manual evidence checklist → eligibility verdict → submission-document tracking → multi-sheet Excel report.

This tool supports a bid/no-bid decision. It never claims or implies that a tender will be awarded.

## Stack

- **App**: Next.js 14 (TypeScript, App Router) — one service serving both the UI and the API routes.
- **Database**: PostgreSQL via Prisma.
- **File storage**: MinIO (S3-compatible), for both uploaded tender documents and the company document library.
- **Auth**: Real login — email + bcrypt password hash + server-side session table + httpOnly cookie. Roles: admin, bid manager, reviewer, viewer.
- **"AI" engine**: see [The Analysis Engine](#the-analysis-engine-important-to-understand) below — this is important to read before relying on its output.

## Running it

You need [Docker Desktop](https://www.docker.com/products/docker-desktop/) installed and running.

```bash
cp .env.example .env
docker compose up -d --build
```

First boot takes a few minutes (native build of the `canvas` OCR-rendering dependency, plus a one-time download of Tesseract's English language data). The app container waits for Postgres, syncs the schema, and seeds demo accounts automatically — no separate migrate/seed step needed.

Open **http://localhost:3000**. MinIO's console is at **http://localhost:9001** if you want to inspect stored files directly.

If you later put this behind a reverse proxy that terminates HTTPS, set `COOKIE_SECURE=true` in `.env` — it defaults to `false` so login works out of the box over plain HTTP (a `Secure` cookie is silently dropped by every browser over HTTP, which breaks login with no visible error).

### Demo accounts (seeded)

| Email | Password | Role |
|---|---|---|
| admin@demo.test | admin123 | Admin |
| bidmanager@demo.test | bidmanager123 | Bid Manager |
| reviewer@demo.test | reviewer123 | Reviewer |
| viewer@demo.test | viewer123 | Viewer (read-only) |

Change these before any real use — see `prisma/seed.ts`.

### Stopping / resetting

```bash
docker compose down          # stop, keep data
docker compose down -v       # stop and wipe Postgres/MinIO volumes
```

## The Analysis Engine (important to understand)

No LLM API is called anywhere in this app — by explicit choice, not as a placeholder. The "AI" is a **deterministic, local, pattern-matching engine** (`src/lib/engine/`): regex and keyword-cluster libraries scan the parsed, page/section-tagged text of your uploaded documents. Every extracted field, eligibility criterion, risk, and submission-document row is a direct match against real text with a captured file/page/clause citation — it cannot hallucinate a number, and anything it can't confidently match is surfaced as "Not mentioned in document" or `CLARIFICATION_REQUIRED` rather than guessed.

This is a genuine trade-off, not a lesser version of "real AI": it's arguably *more* trustworthy for a compliance tool precisely because it structurally cannot invent a figure. The trade-off is recall — a clause worded in an unusual way that isn't in the keyword library won't be picked up automatically, so **always treat the auto-detected checklist as a starting point to verify against the source document, not a finished audit.**

If you later want to swap in a real LLM (e.g. the Anthropic API), everything is built behind one `AnalysisEngine` interface (`src/lib/engine/types.ts`) with a single implementation (`localRuleEngine`, in `src/lib/engine/localRuleEngine.ts`). Write a new implementation of that interface, prompted with the Mandatory Analysis Rules, and swap the import in `src/app/api/tenders/[id]/analyze/route.ts` — no other code needs to change.

## What's implemented in this round

- **Phase 1 — Upload & Document Map**: ZIP/PDF/DOCX/XLSX upload (single or batch), automatic ZIP expansion, per-file section/page map, missing-standard-volume flagging, addendum detection.
- **Phase 2 — Screening**: auto-extracted fields (EMD, tender fee, deadlines, evaluation methodology, etc.) with citations, "Not mentioned in document" handling, addenda supersession chain, manual confirm/correct.
- **Phase 3 — Eligibility Checklist**: tender-specific auto-generated criteria, manual evidence attachment against the company document library, full status enum, a verdict banner that always lists what's still open, and a `readyToSubmit` gate computed server-side (never a UI-only label).
- **Phase 4 — Technical & Commercial Review**: same extraction engine, wider field set, gated behind the eligibility verdict (with an explicit "proceed anyway" override).
- **Phase 5 — Submission Document Tracker**: auto-detected document list (Forms/Annexures/Schedules/Certificates), filterable by mandatory/status, company-library mapping that always requires explicit confirmation.
- **Phase 6 — Report**: a 6-sheet Excel workbook (Management Summary, Bid/No-Bid Recommendation, Eligibility Matrix, Screening Fields, Risk Register, Document Index), plus an automatic 7th "Outstanding Items" sheet whenever mandatory items are still open.
- Risk register and clarification-question log, both editable.
- Company document library with expiry tracking.
- Full audit log (who changed what field, old → new value, when) on every status-changing mutation.
- OCR fallback for scanned/low-text PDF pages via a locally-bundled Tesseract model (no external API call) — pages that still can't be read stay flagged `MANUAL/OCR REVIEW REQUIRED` rather than silently passing.

## Explicitly deferred to a follow-up round

Agreed up front as the MVP scope for this build — not silently dropped:

- **Submission document tracker UI** is a filterable list, not the grouped/virtualized view needed to comfortably browse thousands of rows on the largest multi-volume tenders.
- **Report sheets**: the Clarification Log, Submission Calendar, and Responsibility Matrix sheets from the original spec aren't in the workbook yet (the data exists in-app — Risks & Clarifications screen, and owner/due-date fields throughout — it just isn't exported yet). The Pre-Submission Audit sheet is approximated by the automatic "Outstanding Items" sheet.
- **Dashboard deadline countdown** is a best-effort regex date guess out of the free-text submission-deadline clause (dates are intentionally stored as raw text, not parsed, per the "no silent conversion" rule) — treat the "~Nd left" badge as approximate and verify against the source document.
- A generic virtualized **DataTable**/**Modal**/**Tabs** component kit was scoped in the original design but the screens that got built didn't end up needing them (card/list layouts + native `confirm()` covered every case) — skipped as unneeded abstraction rather than built speculatively.

## Project structure

```
prisma/schema.prisma       Data model (Section 5 entities + supporting tables)
src/lib/parsing/           ZIP/PDF/DOCX/XLSX ingestion, OCR, addendum/volume detection
src/lib/engine/            The local Analysis Engine (see above)
src/lib/excel/report.ts    Excel workbook generation
src/lib/verdict.ts         Eligibility verdict computation (pure, unit-testable)
src/lib/readyToSubmit.ts   The "ready to submit" gate (server-side, not a UI label)
src/lib/tenderStatus.ts    Syncs Tender.status from the verdict after any mutation
src/app/(app)/             Authenticated screens (dashboard, tenders, library)
src/app/api/               Route handlers
src/components/            Neumorphic UI kit (src/components/ui) + screen-specific components
```

## Verification status

This was built and type-checked (`tsc --noEmit`) and production-built (`next build`) successfully throughout, and every parsing/engine module was independently smoke-tested with real inputs (a hand-built PDF, synthetic DOCX HTML, and a generated XLSX workbook) during development — including a real addendum-supersession case and a deliberately ambiguous/decimal-heavy clause that caught two genuine bugs (fixed: a value-extraction window bleeding into an unrelated later sentence, and sentence-boundary detection mistaking a decimal point for a period).

**Full browser click-through end-to-end has not been run yet** — Docker wasn't installed on the build machine at the time of this build. Once you have `docker compose up -d --build` running, a good first pass is:

1. Log in as `admin@demo.test`.
2. Create a tender, upload a real (or test) tender PDF/DOCX/ZIP.
3. Confirm the file inventory and section/page map appear, and any scanned pages get flagged.
4. Run analysis; check the Screening, Checklist, Technical Review, Documents and Risks screens populate with citations.
5. Attach evidence to a mandatory criterion and confirm the verdict banner updates correctly (it should never show a bare "ELIGIBLE" while any mandatory item is open).
6. Download the Excel report and check the sheets match what's in-app.
