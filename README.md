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

First boot takes a few minutes: a native build of the `canvas` OCR-rendering dependency, a one-time download of Tesseract's English language data, and (in the background) a one-time pull of the local AI Assistant model into the `ollama` container. The app container waits for Postgres, syncs the schema, and seeds demo accounts automatically — no separate migrate/seed step needed. The app itself doesn't wait on the Ollama model pull, so it's usable immediately; the AI Assistant tab just reports itself unavailable until the pull finishes.

Open **http://localhost:3000**. MinIO's console is at **http://localhost:9001** if you want to inspect stored files directly.

If you later put this behind a reverse proxy that terminates HTTPS, set `COOKIE_SECURE=true` in `.env` — it defaults to `false` so login works out of the box over plain HTTP (a `Secure` cookie is silently dropped by every browser over HTTP, which breaks login with no visible error).

### Accounts (seeded)

| Email | Password | Role |
|---|---|---|
| info@goodwilladvance.com | admin123 | Admin (GACC) |
| bidmanager@demo.test | bidmanager123 | Bid Manager |
| reviewer@demo.test | reviewer123 | Reviewer |
| viewer@demo.test | viewer123 | Viewer (read-only) |

Only the admin account is real/rebranded; the other three roles are still demo-seeded for RBAC testing and aren't shown anywhere in the UI. Change all of these before any real use — see `prisma/seed.ts`.

### Stopping / resetting

```bash
docker compose down          # stop, keep data
docker compose down -v       # stop and wipe Postgres/MinIO volumes
```

## The Analysis Engine (important to understand)

No LLM API is called anywhere in this app — by explicit choice, not as a placeholder. The "AI" is a **deterministic, local, pattern-matching engine** (`src/lib/engine/`): regex and keyword-cluster libraries scan the parsed, page/section-tagged text of your uploaded documents. Every extracted field, eligibility criterion, risk, and submission-document row is a direct match against real text with a captured file/page/clause citation — it cannot hallucinate a number, and anything it can't confidently match is surfaced as "Not mentioned in document" or `CLARIFICATION_REQUIRED` rather than guessed.

This is a genuine trade-off, not a lesser version of "real AI": it's arguably *more* trustworthy for a compliance tool precisely because it structurally cannot invent a figure. The trade-off is recall — a clause worded in an unusual way that isn't in the keyword library won't be picked up automatically, so **always treat the auto-detected checklist as a starting point to verify against the source document, not a finished audit.**

If you later want to swap in a real LLM (e.g. the Anthropic API), everything is built behind one `AnalysisEngine` interface (`src/lib/engine/types.ts`) with a single implementation (`localRuleEngine`, in `src/lib/engine/localRuleEngine.ts`). Write a new implementation of that interface, prompted with the Mandatory Analysis Rules, and swap the import in `src/app/api/tenders/[id]/analyze/route.ts` — no other code needs to change.

## AI Assistant

A separate, optional chat feature (`src/lib/assistant/`) sits alongside the deterministic engine above — it does not replace it. It answers open-ended questions ("what is the JV requirement?") by:

1. Checking whether the question matches an already-extracted, cited field first (instant, zero-hallucination-risk answer straight from the Screening/Technical Review data).
2. Otherwise, keyword-searching the tender's parsed document text and the Company Library for relevant passages.
3. If any passages were found, asking a **self-hosted, open-source Ollama model** (no external API key, nothing leaves your infrastructure) to summarize strictly from those passages — the prompt explicitly forbids using outside knowledge, and the raw passages are always shown as citations regardless of what the model says.
4. If nothing relevant was found at all, it says so ("Information not found in the available sources.") rather than guessing.

If Ollama or the model isn't ready, the assistant degrades to showing the raw keyword-matched passages instead of failing outright. **Public web search is not implemented yet** — the assistant is scoped to this tender's documents, the tender database, and the Company Library only; it always labels a source as "Internal tender document" or "Company Library" so it's never ambiguous where an answer came from.

## What's implemented in this round

- **Phase 1 — Upload & Document Map**: ZIP/PDF/DOCX/XLSX upload (single or batch), automatic ZIP expansion, per-file section/page map, missing-standard-volume flagging, addendum detection.
- **Phase 2 — Screening**: auto-extracted fields (EMD, tender fee, deadlines, evaluation methodology, etc.) with citations, "Not mentioned in document" handling, addenda supersession chain, manual confirm/correct.
- **Phase 3 — Eligibility Checklist**: tender-specific auto-generated criteria, manual evidence attachment against the company document library, full status enum, a verdict banner that always lists what's still open, and a `readyToSubmit` gate computed server-side (never a UI-only label).
- **Phase 4 — Technical & Commercial Review**: same extraction engine, wider field set, gated behind the eligibility verdict (with an explicit "proceed anyway" override).
- **Phase 5 — Submission Document Tracker**: auto-detected document list (Forms/Annexures/Schedules/Certificates), filterable by mandatory + a simple Have/Don't Have status, company-library mapping (with inline "add a new company document" upload) that always requires explicit confirmation, and an in-app document viewer alongside download.
- **Phase 6 — Report**: a 5-sheet Excel workbook (Management Summary, Bid/No-Bid Recommendation, Eligibility Matrix, Screening Fields, Document Index), plus an automatic 6th "Outstanding Items" sheet whenever mandatory items are still open.
- **AI Assistant** — see [AI Assistant](#ai-assistant) above.
- **Annexure/official-form auto-fill** (`src/lib/formFill/`): detects blank fields in `.docx` (underscore-run text patterns) and `.pdf` (real AcroForm fields if present, otherwise the same underscore-run pattern via positioned text extraction) and generates a filled copy — never modifies the original upload. DOCX filling is a surgical byte-range replacement of only the detected blank's text inside `word/document.xml`; every other byte of the file (styles, media, headers, any VBA) is copied through unchanged — verified with a smoke test asserting byte-identical `[Content_Types].xml`/`_rels/.rels` before and after. PDF filling is a strictly additive overlay (a white mask rectangle + new text drawn on top) when there's no real form field to use instead — the original content stream is never edited, only drawn over, which means the original blank's raw text is still technically present if the PDF is re-extracted as text (just visually covered when viewed/printed) — an inherent limitation of "never touch the original," not a bug. Detection is pattern-based (long runs of underscores) — a form using a different visual convention for its blanks (e.g. plain trailing whitespace with no underscores, or Word content controls) won't be picked up; it'll report no blanks found rather than guess.
- Company document library with expiry tracking, and an in-app viewer (PDF inline, other formats via download).
- Dashboard: per-tender file/criteria/document counts, a clear submission-countdown line ("N days remaining" / "Due today" / "Submission deadline passed" / "not available" / a conflict notice — never invented), and file/tender delete (with object-storage cleanup) alongside upload.
- Full audit log (who changed what field, old → new value, when) on every status-changing mutation.
- OCR fallback for scanned/low-text PDF pages via a locally-bundled Tesseract model (no external API call) — pages that still can't be read stay flagged `MANUAL/OCR REVIEW REQUIRED` rather than silently passing.

The Risks & Clarifications screen and risk-detection engine that shipped in the first round were removed from Phase 2 onward at the user's request (nav, page, API routes, and the report's Risk Register sheet); the `RiskItem`/`ClarificationQuestion` tables remain in the schema for any historical data but nothing in the app writes to them anymore.

## Explicitly deferred to a follow-up round

Agreed up front as the MVP scope for this build — not silently dropped:

- **Submission document tracker UI** is a filterable list, not the grouped/virtualized view needed to comfortably browse thousands of rows on the largest multi-volume tenders.
- **Report sheets**: the Submission Calendar and Responsibility Matrix sheets from the original spec aren't in the workbook yet (owner/due-date fields exist on the Checklist and in the DB — they just aren't exported yet). The Pre-Submission Audit sheet is approximated by the automatic "Outstanding Items" sheet.
- **Dashboard deadline countdown** is still ultimately built on a best-effort regex date guess out of the free-text submission-deadline clause (dates are intentionally stored as raw text, not parsed, per the "no silent conversion" rule) — the wording is now explicit ("N days remaining" / "not available" / a conflict notice) but still verify against the source document via "View source" before relying on it.
- **AI Assistant web/public-source lookup** is deferred — the assistant currently answers from this tender's documents, the tender database, and the Company Library only (see [AI Assistant](#ai-assistant)).
- A generic virtualized **DataTable**/**Modal**/**Tabs** component kit was scoped in the original design but the screens that got built didn't end up needing them (card/list layouts + native `confirm()` covered every case) — skipped as unneeded abstraction rather than built speculatively.

## Project structure

```
prisma/schema.prisma       Data model (Section 5 entities + supporting tables)
src/lib/parsing/           ZIP/PDF/DOCX/XLSX ingestion, OCR, addendum/volume detection
src/lib/engine/            The local Analysis Engine (see above)
src/lib/assistant/         AI Assistant: retrieval + self-hosted Ollama client (see above)
src/lib/formFill/          Annexure/form blank detection + fill (DOCX/PDF, see above)
src/lib/excel/report.ts    Excel workbook generation
src/lib/verdict.ts         Eligibility verdict computation (pure, unit-testable)
src/lib/readyToSubmit.ts   The "ready to submit" gate (server-side, not a UI label)
src/lib/tenderStatus.ts    Syncs Tender.status from the verdict after any mutation
src/app/(app)/             Authenticated screens (dashboard, tenders, library)
src/app/api/               Route handlers
src/components/            Neumorphic UI kit (src/components/ui) + screen-specific components
```

## Verification status

This was built and type-checked (`tsc --noEmit`) and production-built (`next build`) successfully throughout every round of changes, and every parsing/engine module was independently smoke-tested with real inputs during development — including a real addendum-supersession case, a deliberately ambiguous/decimal-heavy clause, a conflicting-values-across-documents case (verifying the structured `conflicts` array + per-source line numbers), an unreachable-Ollama case (verifying the AI Assistant degrades to raw citations instead of failing), and a real hand-built `.docx`/`.pdf` round-trip through the form-fill code (verifying detected labels are correct, the filled value appears, unrelated text is provably byte-identical/unaltered, and the output re-parses cleanly with `mammoth`/`pdfjs-dist`/`pdf-lib`).

**Full browser click-through end-to-end has still not been run** — Docker has not been available on the machine used for any round of this build, Phase 2 included. Once you have `docker compose up -d --build` running (first boot also pulls the Ollama model in the background — see [AI Assistant](#ai-assistant)), a good first pass is:

1. Log in as `info@goodwilladvance.com`.
2. Create a tender (title only), upload a real (or test) tender PDF/DOCX/XLSX/ZIP.
3. Confirm the file inventory, section/page map, and standard-volume detection appear; try "View" and "Remove" on an uploaded file.
4. Run analysis; check the Screening, Checklist, Technical Review, Documents and AI Assistant tabs populate with citations, and that a genuinely conflicting field (if any) shows a structured conflict card rather than a raw string.
5. Attach evidence to a mandatory criterion — including via the inline "Add document" upload, not just the existing-library dropdown — and confirm the verdict banner updates correctly (it should never show a bare "ELIGIBLE" while any mandatory item is open).
6. Ask the AI Assistant one of the suggested questions and confirm it either answers with a citation or says it wasn't found.
7. Download the Excel report and check the sheets match what's in-app.
8. Delete a file and a tender from the dashboard and confirm the MinIO objects are actually gone (check the MinIO console), not just the DB rows.
