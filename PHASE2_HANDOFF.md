# Phase 2 Handoff — Tender Intelligence System

Generated from direct inspection of the actual repository/Git state, not from conversation memory. If anything here ever disagrees with the live code or `git log`, **the code is correct and this file is stale** — re-verify before trusting it.

## 1. Location / Identity

- **Project**: Tender Intelligence & Bid Management System
- **Local path**: `D:\Project\Tender final model`
- **Repository**: https://github.com/NiteshG2801/Tender-Intelligence
- **Branches**: `main` and `master` are kept identical.

## 2. Current Git State (verified)

```
Current branch: main
Current commit: 2c5b82a "Phase 2: dashboard/tender lifecycle, structured citations, AI Assistant, form auto-fill"
Pushed to origin main and master (fast-forward, both in sync).
```

Working tree is clean — this batch is committed and pushed. `tsc --noEmit` and `next build` both pass clean.

## 3. Phase 1 Status: COMPLETE, LIVE, VERIFIED (unchanged this session)

Full 6-phase tender workflow, custom neumorphic UI, local deterministic pattern-matching analysis engine, Docker Compose deployment (app + Postgres + MinIO), real auth with 4 roles. See git history before `a5cd4ab` for detail — not touched this session.

## 4. Phase 2 Status: Features 1–10, 12–14 COMPLETE and verified (typecheck+build); Feature 11 explicitly NOT started (scoping needed); Feature 15 COMPLETE (new capability, first pass)

This session picked up from a prior handoff that had Phase 2A done (BOQ/XLSM parsing overhaul, tender-metadata backfill, volume-detection and excerpt-truncation fixes — all already committed at `da97562`) and completed the rest of the originally-requested 15-feature list, working in the numbered order the user specified:

### [COMPLETE]

1. **Dashboard** (`src/app/(app)/dashboard/page.tsx`, `src/components/dashboard/DeleteTenderButton.tsx`): per-tender file count; a real submission-deadline countdown with explicit copy ("N days remaining" / "Due today" / "1 day remaining" / "Submission deadline passed" / "Submission deadline not available" / a conflict notice) driven off the CONFIRMED/NOT_MENTIONED/CLARIFICATION_REQUIRED status of the `submissionDeadline` extracted field, never invented; a "Delete" action per tender (role-gated to Bid Manager/Admin) that deletes the DB row (cascades) and explicitly cleans up every associated MinIO object (`DELETE /api/tenders/[id]`, new).
2. **New Tender creation** (`src/app/(app)/tenders/new/page.tsx`): now title-only. Number/authority/issue date/estimated value are backfilled from confirmed extraction results after the first "Run analysis" (`src/lib/tenderMetadata.ts`, from the prior session) — never invented, shown as "Not mentioned in document" if genuinely absent.
3. **Standard volume detection** (`src/lib/parsing/volumeCheck.ts`, rewritten as `checkStandardVolumes()`): now returns a full DETECTED/NOT DETECTED status per standard volume (added Annexures/Appendices and Forms/Schedules to the list) with filename/heading/page evidence for detected ones, surfaced on the Upload page instead of only warning about missing ones.
4. **Document View** (`src/app/(app)/tenders/[id]/files/[fileId]/view/page.tsx`, `src/app/(app)/library/[id]/view/page.tsx`): inline PDF preview via `?mode=inline` on the existing download routes (native browser PDF viewer, zero new dependencies); for non-PDF formats, an honest "can't preview this format, download it" fallback for library docs, and a fallback to the already-extracted text (per page/section) for tender files. Wired in everywhere a source citation appears (Upload file list, Documents tracker, Checklist, Screening/Technical Review, AI Assistant sources, Library).
5/6/9. **Structured extraction + conflicts + line numbers** (`src/lib/engine/types.ts`, `extractFields.ts`, `requirementDetection.ts`, `documentDetection.ts`, `textUtils.ts::getLineNumber`, schema: new `line Int?` on `ExtractedField`/`EligibilityCriterion`/`SubmissionDocument`, new `conflicts Json?` on `ExtractedField`): every extracted item now carries a line number (position within its cited page/section text — an honest approximation, not the original document's own line numbering) alongside page/clause. Conflicting values across documents are now a structured `ConflictEvidence[]` array (value/filename/sourceFileId/page/clause/line per source) instead of one formatted string — `ExtractedFieldsView.tsx` (shared by Screening and Technical Review) renders this as a "CONFLICT DETECTED" block with one card per source, and the Excel report's Screening Fields sheet was updated to render the same structured data. Verified with a targeted smoke test (conflicting-deadline case + single-match case, both checked for correct line numbers).
7. **Checklist**: the actual checklist item list was never capped (verified, not a bug) — the verdict banner's *reasons* list was capped at 8 with static "…and N more." text; that's now a working expand button. Added a search box (requirement/category) alongside the existing mandatory/status filters.
8. **Evidence document upload** (`src/components/library/InlineUploadForm.tsx`, new, shared): both the Checklist's evidence picker and the Documents tracker's company-file mapping now have an inline "Add document" upload (reuses `POST /api/library`) instead of only being able to select a document already in the library.
10. **Global presentation**: covered incrementally by 1–9 above — every screen touched this session uses labeled detail rows / cards instead of raw paragraphs; verified no other screen (Report, Library) still dumps unstructured text.
12/12A/12B. **Documents section**: Owner and Due Date fields removed from this section's UI only (Checklist still has them, per the scoping note in the original request); status simplified to a HAVE/DO NOT HAVE toggle (maps to `READY`/`COMPANY_INPUT_REQUIRED` internally — the 4-state enum is untouched at the data layer, used elsewhere); added a "View" action for the mapped company file next to the existing dropdown.
13. **Risks & Clarifications removed**: tab, page, both API route groups (`risks/*`, `clarifications/*`), the `RisksClient` component, the `riskDetection.ts` engine module and its wiring in `localRuleEngine.ts`/`persist.ts`/`analyze/route.ts`, and the Excel report's Risk Register sheet + summary line, all removed. **Deviation from a prior, more conservative note that suggested keeping the API/engine/report sheet and only removing the nav tab** — this session went with the current request's literal wording ("remove backend/API usage... unnecessary database/UI dependencies"), on the reasoning that an always-empty Risk Register sheet once nothing populates it is worse than not having it. The `RiskItem`/`ClarificationQuestion` Prisma models themselves were **not** dropped (no destructive migration; any historical rows are simply orphaned from the UI). **Flag this to the user if they wanted the more conservative version.**
14. **Admin account**: seed changed to `info@goodwilladvance.com` / `admin123` / display name `GACC` / role ADMIN (confirmed spelling — not "goodwilladvanced.com"). The public login page's "Demo accounts (seeded)" credential hint block was removed entirely (was showing a password on a public screen). **The other 3 demo accounts (bidmanager/reviewer/viewer @demo.test) were intentionally kept** in `prisma/seed.ts` for RBAC to keep working and weren't shown anywhere in the UI to begin with — a stricter reading of the request would delete them outright, which needs an `AuditLog.userId` FK fix (`onDelete: SetNull`) first since old audit rows reference them. **Flag this to the user** — not done, by design, pending confirmation it's actually wanted (deleting real login accounts felt like it needed an explicit yes).
15. **AI Assistant** (`src/lib/assistant/`, `src/app/api/tenders/[id]/assistant/route.ts`, `src/app/(app)/tenders/[id]/assistant/page.tsx`, new `ollama`/`pull-ollama-model` services in `docker-compose.yml`): the user explicitly resolved the "no external API keys" constraint by asking for a free, open-source, self-hosted model instead of a paid API — implemented via Ollama (`llama3.2:3b` default, configurable via `OLLAMA_MODEL`). First checks for a direct match against already-extracted, cited fields (instant, no LLM call, zero hallucination risk for common questions like "what is the EMD"); otherwise keyword-searches parsed document text + Company Library and asks the local model to summarize strictly from those passages (prompt explicitly forbids outside knowledge); says "Information not found in the available sources" if nothing matches; degrades to showing raw keyword-matched passages if Ollama isn't reachable/ready rather than failing. **Public web search is explicitly NOT implemented** (scoped to internal sources only, per user's answer) — labeled honestly in the UI. Verified with a smoke test confirming an unreachable Ollama host throws the expected typed error and doesn't crash the request path; the actual LLM call itself has **not** been live-tested (no Docker/Ollama available in this environment — see §13).

11. **Annexure/official-form auto-fill** (`src/lib/formFill/`, new — added after a user scoping decision to cover both DOCX and PDF): detects blank fields and generates a filled copy without ever modifying the original upload.
    - **DOCX** (`docxFill.ts`): finds runs of 4+ underscores in `word/document.xml` (a dedicated "blank line" run, or an inline `"Label: ____"` run), using the preceding text as the field label. Filling does a surgical byte-range replacement of only those spans; every other byte of the zip (styles, media, headers, any VBA) is copied through untouched. Verified with a hand-built real `.docx` smoke test asserting `[Content_Types].xml`/`_rels/.rels` are byte-identical before/after, the unrelated clause text is untouched, and the result re-parses correctly via `mammoth`.
    - **PDF** (`pdfFill.ts`, new dependency `pdf-lib@1.17.1`): if the PDF has real AcroForm text fields, fills those directly (the safe, standard case). Otherwise, uses `pdfjs-dist`'s positioned text extraction to find the same underscore-run pattern at an exact (page, x, y), then fills by drawing a white mask rectangle + the new text on top via `pdf-lib` — additive only, the original content stream is never edited. **Disclosed limitation**: because the edit is additive, the original underscore text is still technically present if the filled PDF is re-extracted as text (only visually covered when viewed/printed) — this is the necessary trade-off for never touching the original bytes, not a bug. Verified with a hand-built real `.pdf` smoke test (correct label detected, filled value present on re-extraction, unrelated text untouched, output reloads cleanly).
    - Generated copies are stored as new `FilledFormOutput` rows/objects (never overwriting `TenderFile`), downloadable/re-visitable from the same "Fill in" page. UI: a "Fill in" link next to View/Download for any `.docx`/`.pdf` file in the Upload file list, opening `/tenders/[id]/files/[fileId]/fill`.
    - **Known scope limit, disclosed rather than silently gapped**: detection is pattern-based (underscore runs / real form fields only) — a form using a different blank convention (bare trailing whitespace, Word content controls) will correctly report "no blanks detected" rather than guess.

## 5. Exact Current Task

**No task is currently in progress. All 15 features from the original request are now implemented and build-clean.** Three decisions were confirmed directly with the user this session (superseding the more conservative/deferred notes both this handoff and its predecessor originally carried):
- Feature 11 scope → both DOCX and PDF (not DOCX-only, not deferred) — done, see item 11 above.
- Risks & Clarifications removal → keep it fully removed, including backend/API/report sheet (not the more conservative nav-only removal a prior handoff suggested) — already done, no further action.
- Demo accounts → keep the 3 non-admin ones (bidmanager/reviewer/viewer) for RBAC testing, only the admin identity mattered — already done, no further action.

Nothing is blocked. The next task is whatever the user wants next — most likely: review/commit this batch, and/or a real `docker compose up` click-through pass once Docker is available (see §13).

## 6. Files Modified/Created/Deleted This Session

See `git status --porcelain` for the authoritative list — roughly 37 modified, plus new directories/files including `src/lib/assistant/`, `src/lib/formFill/` (`docxFill.ts`, `pdfFill.ts`, `shared.ts`, `index.ts`), `src/components/assistant/`, `src/components/formFill/FormFillClient.tsx`, `src/components/dashboard/`, `src/components/library/InlineUploadForm.tsx`, `src/app/(app)/tenders/[id]/assistant/`, `src/app/(app)/tenders/[id]/files/[fileId]/view/`, `src/app/(app)/tenders/[id]/files/[fileId]/fill/`, `src/app/(app)/library/[id]/view/`, `src/app/api/tenders/[id]/assistant/`, `src/app/api/tenders/[id]/files/[fileId]/route.ts`, `src/app/api/tenders/[id]/files/[fileId]/fill/route.ts`, `src/app/api/tenders/[id]/filled-forms/[filledFormId]/download/route.ts`; 6 deleted (the Risks/Clarifications page, component, and both API route groups, plus `riskDetection.ts`).

## 7. Database / Schema Changes

Additive only, applied via `prisma db push` (this repo doesn't use migration files) on next container start/`docker compose up`:
- `ExtractedField`: `+line Int?`, `+conflicts Json?`
- `EligibilityCriterion`: `+line Int?`
- `SubmissionDocument`: `+line Int?`
- `ExtractedField.sourceFileId` / `EligibilityCriterion.sourceFileId` / `SubmissionDocument.sourceFileId` / `RiskItem.sourceFileId`: added `onDelete: SetNull` (needed so deleting a `TenderFile` doesn't fail or cascade-delete the extracted data that cited it — the citation is just cleared).
- New model `FilledFormOutput` (id, tenderId, sourceFileId, storageKey, filename, mimeType, values Json, createdById, createdAt) — tracks generated filled copies from Feature 11, with `TenderFile.filledForms[]` / `Tender.filledForms[]` / `User.filledForms[]` back-relations.

No columns were dropped, no destructive changes. `npx prisma generate` was run locally to keep the TypeScript client in sync. New dependency: `pdf-lib@1.17.1` (exact-pinned, matching this project's convention — MIT licensed, no external network calls, used only for PDF form-fill).

## 8. Backend / API Changes

New: `DELETE /api/tenders/[id]` (tender delete + MinIO cleanup), `DELETE /api/tenders/[id]/files/[fileId]` (file delete + MinIO cleanup), `POST /api/tenders/[id]/assistant` (AI Assistant), `GET`/`POST /api/tenders/[id]/files/[fileId]/fill` (detect blanks / generate a filled copy), `GET /api/tenders/[id]/filled-forms/[filledFormId]/download` (download a generated copy, `?mode=inline` supported). Changed: `GET /api/tenders/[id]/files/[fileId]/download` and `GET /api/library/[id]/download` both accept `?mode=inline` for the document viewer. Removed: all `risks`/`clarifications` route groups under `/api/tenders/[id]/`.

## 9. Frontend Changes

Covered in full in §4. New tab: "AI Assistant". Removed tab: "Risks & Clarifications".

## 10. Document Extraction / BOQ Changes

None this session beyond what's in §4 items 5/6/9 (line numbers, structured conflicts) — the BOQ/XLSM overhaul itself was the prior session's work and is unchanged.

## 11. Authentication Changes

Admin re-seeded as GACC / `info@goodwilladvance.com` (§4 item 14). No auth mechanism changes.

## 12. Deployment Status

**DEPLOYED — the live VPS (`http://76.13.42.128:3000`, Hostinger VM `1340184`) is now running commit `2c5b82a`, verified live**, at the user's explicit request this session. Deployment required `VPS_deleteProjectV1` + `VPS_createNewProjectV1` (content = the GitHub URL, not raw YAML — a plain repeat `docker_compose_up` on the existing project silently reused the old cached image instead of rebuilding; confirmed via the build log showing `app Skipped No image to be pulled` and the seed log still listing the old `admin@demo.test` account). **This delete+recreate step wipes the Postgres/MinIO volumes** — the user was told this explicitly and confirmed it was fine (the live site only had test/demo data). A VM snapshot was taken immediately beforehand as a safety net regardless. See [[tender_intelligence_deployment]] memory for the full mechanics.

Post-deploy verification (live, via browser): login page no longer shows the demo-credential hint; login as `info@goodwilladvance.com` works and TopNav shows "GACC · ADMIN"; New Tender form is title-only; tab bar shows the new "AI Assistant" tab and no "Risks & Clarifications" tab; a test tender's AI Assistant correctly returned "Information not found in the available sources." (no documents uploaded, so no hallucination); tender/file delete works live (used it to clean up the test tender). VM metrics post-deploy: ~1.0GB RAM / ~5% CPU, no signs of resource pressure from adding Ollama — but see [[tender_intelligence_deployment]] for the standing capacity caveat (1 vCPU / 4GB total, shared with WordPress/n8n) that wasn't stress-tested under real AI Assistant load.

## 13. Tests Performed

- `tsc --noEmit` — clean after every batch of changes, and again at the end against the full accumulated diff.
- `next build` — clean production build after every batch, and again at the end.
- Targeted smoke tests (via `tsx`, one-off scripts written to the repo root and deleted after running): conflicting-values-across-documents extraction (verified `CLARIFICATION_REQUIRED` status, structured `conflicts` array, correct per-source line numbers) and a single-unambiguous-match case (verified `CONFIRMED` + line number); an unreachable-Ollama case (verified the AI Assistant's `OllamaUnavailableError` path throws cleanly instead of hanging or crashing); a hand-built real `.docx` round-tripped through detect+fill (correct labels, only the target spans changed, `[Content_Types].xml`/`_rels/.rels` byte-identical, re-parses via `mammoth`) -- this caught and fixed a real bug where a label was bleeding text in from the previous paragraph; a hand-built real `.pdf` (via `pdf-lib`) round-tripped through detect+fill (correct label, filled value present on re-extraction, unrelated text untouched, output reloads cleanly).
- **No live database, no live MinIO, no live Ollama, and no browser click-through were available in this environment** (Docker is not installed/reachable here) — this is a continuation of the same limitation noted in the prior handoff, not a regression. Everything DB/storage/LLM-dependent is verified by code review + the smoke tests above only.

## 14. Known Bugs

None found this session in the surface area touched. Not independently re-audited: Phase 1 code (already through one xhigh-effort review) and the BOQ/XLSM/metadata-backfill work from the prior session (already verified there).

## 15. Known Limitations

- Everything from the prior handoff's §17 still applies (deterministic-engine recall trade-off, no real Prisma migration history, `persist.ts` double-click race).
- The AI Assistant's retrieval is keyword-overlap based, not embeddings/semantic search — a question phrased very differently from the document's wording may retrieve nothing even if the answer is present. It will correctly say "not found" rather than guess in that case, but recall (not precision) is the trade-off, same philosophy as the extraction engine.
- Line numbers on citations are positions within the already-extracted page/section text, not the original document's own typeset line numbers (impossible to recover from parsed text) — labeled as "Line N" without over-claiming precision.
- Form-fill blank detection is pattern-based (underscore runs, or real PDF AcroForm fields) — a form using a different convention for its blanks won't be detected; it correctly reports zero blanks rather than guessing, but that means real coverage depends on how the actual tender annexures are formatted. The PDF non-AcroForm fill path is a visual overlay only (see §4 item 11) — the original blank's raw text is still present if the output is re-extracted as text, only visually covered.
- This handoff, like the prior one, has not been validated against a running instance beyond the hand-built-file smoke tests in §13. Treat "should work" claims here as code-review-plus-targeted-smoke-test confidence, not full click-tested confidence, until Docker is available.

## 16. Next Exact Implementation Task

Discuss Feature 11's scope with the user (document types, exact-format-preservation approach) before writing code for it. In parallel, the two flagged deviations in §4/§5 (demo account deletion, Risks backend/report restoration) are quick user decisions that unblock immediately if answered.

## 17. Important Notes for the Next Session

- This file and its companion `PHASE2_START_PROMPT.md` are this project's own convention for handing off context between Claude Code sessions — read this file first, before any pasted restart prompt, and treat it as more authoritative for anything it explicitly covers (the pasted restart prompt used to start this session had a typo'd admin email that this file — and the user, when asked directly — both correct to `info@goodwilladvance.com`).
- Nothing has been committed or pushed this session — the working tree currently holds the full Phase 2 diff. Confirm with the user before committing, and separately before deploying (do not assume one implies the other).
- The VPS (`76.13.42.128`, Hostinger VM `1340184`) is shared with the user's WordPress/n8n/nginx-proxy-manager — never touch those when eventually deploying this.
- Ollama needs real RAM to run even a 3B model acceptably — check the VPS's actual spec before deploying the AI Assistant there; if it's tight, that's a conversation to have with the user rather than deploying and finding out.
