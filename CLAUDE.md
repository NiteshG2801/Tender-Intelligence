# CLAUDE.md

This file orients a Claude Code session working in this repository. Read this first. For full detail, read **`MIGRATION.md`** (comprehensive architecture/setup reference) and **`PHASE2_HANDOFF.md`** (dated history of the most recent development round, with reasoning). If anything here disagrees with the actual code, the code is correct — re-verify before trusting any doc.

## What this is

**Tender Intelligence**: a Next.js app that takes a civil-construction tender from document upload through analysis, an eligibility checklist, a document tracker, an AI Q&A assistant, and an Excel report. It supports a human bid/no-bid decision — it never claims a tender will be awarded, and its extraction is designed to **never invent a value it can't cite back to a source document**.

Stack: Next.js 14 (App Router) + PostgreSQL (Prisma) + MinIO (S3-compatible storage) + a self-hosted Ollama LLM (AI Assistant only) — all in Docker Compose. No other external services, no third-party API keys anywhere in this project.

## Non-negotiable project rules

- **The core extraction engine (`src/lib/engine/`) is deterministic regex/keyword matching, not an LLM — this is an explicit standing decision, not a placeholder.** Don't "upgrade" it to call an LLM without being asked; if genuinely asked, implement it as a new `AnalysisEngine` (see `src/lib/engine/types.ts`) rather than replacing the existing one.
- **Never invent data.** Every extracted field/criterion/document must carry a source citation (file, page, clause, and now a line number) or be explicitly marked "Not mentioned in document." Conflicting values across documents must be surfaced structurally (see `ConflictEvidence` in `src/lib/engine/types.ts`), never silently resolved by picking one.
- **The AI Assistant (`src/lib/assistant/`) must stay self-hosted/open-source (Ollama), never a paid hosted API** — this was an explicit user decision resolving an earlier "no external API keys" constraint. It must keep saying "Information not found in the available sources." when retrieval finds nothing, rather than guessing. Public web search is intentionally not implemented.
- **Form auto-fill (`src/lib/formFill/`) must never alter an official document's existing wording/layout** — only fill detected blank fields, and always write the result to a new object, never overwrite the original upload.
- **Never delete existing tender data or uploaded documents** as a side effect of a code or schema change. Schema changes should be additive (see `prisma/schema.prisma` history of `onDelete: SetNull`, new nullable columns) rather than destructive.

## Live deployment — read before touching

There is a live deployment on a Hostinger VPS (`76.13.42.128:3000`, VM `1340184`) that is also shared with the project owner's unrelated WordPress/n8n/nginx-proxy-manager. Full mechanics in `MIGRATION.md` §9, but the two things that matter most:

1. **A plain redeploy does not rebuild the app image** — it silently reuses the old one even with new commits pushed. The only rebuild path available through the deploy tooling used previously is delete-project-then-recreate, which **wipes the Postgres/MinIO volumes**. Never do that without explicit, informed confirmation from the user that current live data can be lost. If you have direct SSH access instead, `docker compose up -d --build` rebuilds safely without wiping anything — prefer that.
2. **Never touch the VPS's other projects** (WordPress, n8n, nginx-proxy-manager). They are not part of this project.
3. **Do not deploy or push speculatively.** Only commit/push/deploy when the user asks, or when a completed, verified batch of work is ready to go live — and confirm push/deploy as separate, explicit steps even if a broader "do it" was given, since they affect shared/live state.

## Working in this repo

- Run `npx tsc --noEmit` and `npm run build` after changes — there is no automated test suite (see `MIGRATION.md` §15), so these plus manual reasoning/smoke tests are the verification bar.
- No `.env` file exists in the repo (and shouldn't — it's gitignored). Copy `.env.example` to `.env` for local Docker runs.
- This repo has no committed Prisma migrations — schema changes apply via `prisma db push --accept-data-loss` (see `docker-entrypoint.sh`). Regenerate the client after schema edits: `npx prisma generate`.
- UI convention: structured cards/labeled rows with citations, not raw paragraph dumps — see `src/components/fields/ExtractedFieldsView.tsx` for the pattern (Requirement / Value / Source / Page / Clause / Line, plus a distinct "conflict detected" state).
- Only commit when the user asks. Only push/deploy when the user explicitly asks, as a separate confirmation from "commit."
- This project's own convention for ending a development round is to update `PHASE2_HANDOFF.md` (detailed log) — keep doing that so the next session (regardless of which Claude account runs it) has accurate context without replaying this conversation.

## Where to look for X

| Need | Location |
|---|---|
| Full architecture reference | `MIGRATION.md` |
| Detailed history / reasoning for the latest round | `PHASE2_HANDOFF.md` |
| User-facing project README, feature list | `README.md` |
| Data model | `prisma/schema.prisma` |
| Auth / sessions / roles | `src/lib/auth/` |
| Document parsing (PDF/DOCX/XLSX/ZIP/OCR) | `src/lib/parsing/` |
| Extraction engine | `src/lib/engine/` |
| AI Assistant | `src/lib/assistant/` |
| Form auto-fill | `src/lib/formFill/` |
| Object storage (MinIO) | `src/lib/storage/s3.ts` |
| Docker/deploy config | `docker-compose.yml`, `Dockerfile`, `docker-entrypoint.sh` |
