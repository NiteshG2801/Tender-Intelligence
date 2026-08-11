# Phase 2 Handoff — Tender Intelligence System

Generated from direct inspection of the actual repository/Git state, not from conversation memory. If anything here ever disagrees with the live code or `git log`, **the code is correct and this file is stale** — re-verify before trusting it.

## 1. Location / Identity

- **Project**: Tender Intelligence & Bid Management System
- **Local path**: `D:\Project\Tender final model`
- **Repository**: https://github.com/NiteshG2801/Tender-Intelligence
- **Branches**: `main` and `master` are kept identical (both pushed on every checkpoint) — either can be used, deploy resolves against whichever the Hostinger project's git-URL resolver picks up.

## 2. Current Git State (verified)

```
Current branch: main
Current commit: a5cd4ab  "phase2: checkpoint before context handoff"
Previous commit: 5c59090 "Fix 15 code-review findings from xhigh-effort review"
```

Both `main` and `master` point at `a5cd4ab` on `origin` as of this handoff. Working tree is clean (everything committed and pushed).

**Latest stable checkpoint**: `a5cd4ab` — type-checks (`tsc --noEmit`), builds (`next build`), and passes a full engine regression pass (see §17).

## 3. Phase 1 Status: COMPLETE, LIVE, VERIFIED

Full 6-phase tender workflow (upload → screening → checklist → technical review → documents → Excel report), custom neumorphic UI, local deterministic pattern-matching analysis engine (no LLM, by explicit project decision), Docker Compose deployment (app + Postgres + MinIO), real auth with 4 roles. Two rounds of fixes already applied and verified:
- A live-testing fix (session cookie `Secure` flag breaking login over plain HTTP → `COOKIE_SECURE` env var).
- An xhigh-effort code review: 15 findings fixed (missing role checks, a manual-correction-revert bug, a stale-Tender.status bug, an addendum tie-break bug, a middleware/Prisma Edge-bundling issue, missing audit log entries, stale UI badges, dead code wired up, duplicated auth boilerplate consolidated into `requireRoleOrResponse()`, etc.)

Do not re-investigate or redo any of this — it is done and deployed (VPS is currently running commit `5c59090`, which includes all of it).

## 4. Phase 2 Status: IN PROGRESS — Phase 2A complete, 2B–2H not started

### [COMPLETED — implemented AND verified]

**Phase 2 Audit** — inspected the full codebase against the 20-item Phase 2 request; confirmed root causes (see §9) rather than guessing.

**Phase 2A — Core extraction pipeline:**
1. **Standard-volume detection fixed** (`src/lib/parsing/volumeCheck.ts`) — was only searching `section.heading`, which is `null` for every PDF-derived section (PDF pages are tagged by page number only, never a heading — see `src/lib/parsing/pdf.ts`). A PDF-only tender therefore always reported every standard volume as "not detected" regardless of content. Now also searches full section text. Verified with a smoke test simulating heading-less PDF sections.
2. **Requirement-text truncation fixed** (`src/lib/engine/textUtils.ts`, `extractExcerpt()`) — the backward sentence-boundary search was hard-capped at 300 chars before the match; a requirement with no period in that stretch had its opening words silently cut off. Now searches back to the start of the (already page/section-bounded) chunk instead of an arbitrary cutoff, so the beginning of a requirement is never trimmed. Verified with a realistic multi-sentence test case.
3. **Real bug found and fixed via testing**: `"Rs."` (a very common Indian currency prefix, e.g. `"Rs. 5,00,000"`) was being misread as a sentence-ending period by `isRealSentenceBoundary()`, which truncated the extraction window immediately before the amount it introduced. This directly explains cases of "value exists in the document but shows Not mentioned." Added an abbreviation check (`Rs, No, Nos, Mr, Mrs, Ms, Dr, vs, St, Fig, Pg, Pp, Vol, Para, Sec, Cl, Sr, Jr`) alongside the existing decimal-point check. Verified with a targeted test plus a full regression pass across every existing engine test scenario (addenda, criteria detection, risk detection, document detection) — all passed, and one test even improved (an Annexure's format-spec detection now correctly captures both "notarized" and "stamp paper" instead of just the first, because the window no longer cuts off early).
4. **XLSX/XLSM parsing overhaul** (`src/lib/parsing/xlsx.ts`, `src/lib/parsing/types.ts`, `src/lib/parsing/mime.ts`):
   - `.xlsm` now recognized and parsed (previously routed to `'unsupported'`).
   - Hidden/very-hidden sheets are detected via `sheet.state` and tagged in the section heading (`"SheetName (hidden sheet)"`) rather than silently skipped or silently included with no indication.
   - Password-encrypted workbooks are detected up front by checking for the OLE Compound File magic bytes (the container format both legacy `.xls` and encrypted `.xlsx`/`.xlsm` use, since a normal `.xlsx`/`.xlsm` is always a ZIP) and reported as a clear warning — **never attempted to bypass, per the explicit requirement**.
   - BOQ sheets get header-aware parsing: if a row in the first 10 rows has ≥3 recognizable BOQ column headers (Item/Description/Unit/Qty/Rate/Amount/Schedule), subsequent rows are labelled by column (`"Item: 1 | Description: ... | Unit: Cum | Quantity: 1500 | Rate: 250 | Amount: 375000"`) instead of an unlabelled flat dump. Falls back to the old flat format if no header row is recognized.
   - Formula cells already read via `.result` (unchanged, was already correct).
   - The original uploaded file is never re-saved through ExcelJS (only read), so macros in a `.xlsm` are never touched — the file stored in MinIO is the raw upload buffer, untouched by parsing.
   - Verified with a smoke test covering hidden sheets, header-aware BOQ parsing with a formula cell, and a synthetic OLE-signature buffer for encryption detection.
5. **Tender-level metadata backfill** (`src/lib/tenderMetadata.ts`, new file) — added two new extraction fields (`tenderNumber`, `tenderIssueDate` in `src/lib/engine/fieldPatterns.ts`) and `backfillTenderMetadata(tenderId)`, called from the analyze route after `syncTenderStatusFromVerdict()`. Fills `Tender.number` / `Tender.authority` / `Tender.issueDate` / `Tender.estimatedValue` from confirmed extraction results, **only when the column is currently empty** (never overwrites a value already present, whether extracted earlier or user-entered). This is the prerequisite for Phase 2B's "title-only tender creation" — not yet wired into the creation form itself. Verified with a smoke test confirming all three new/backfillable fields extract correctly together, including through the Rs. fix.

### [IN PROGRESS]

None — Phase 2A finished cleanly, no task was mid-edit at handoff time.

### [PENDING — not started, 0 files touched]

**Phase 2B — Tender creation / dashboard:**
- Simplify `/tenders/new` form to title-only; rely on `backfillTenderMetadata` (already built) to fill the rest after first analysis.
- Add tender delete: confirmation dialog, cascade DB cleanup (Prisma relations already have `onDelete: Cascade` from `Tender`, so DB rows are fine), but **must also explicitly delete the MinIO objects for every `TenderFile.storageKey`** before/alongside the DB delete — nothing currently does this, so a plain cascade delete would orphan files in object storage.
- Real submission countdown on dashboard cards, color-coded (>7 days / 3–7 / 1–2 / today / passed). `src/lib/dateGuess.ts` already has a best-effort date parser (`guessDateFromText`) used lightly on the dashboard today — needs to be made more robust/prominent for this.

**Phase 2C — Screening:**
- Structured conflict/clause presentation. `extractFields.ts` already detects conflicts and produces a value like `"CONFLICTING VALUES FOUND: \"X\" (file, p.Y) vs. \"Z\" (file, p.W)"` (see `CLARIFICATION_REQUIRED` status) — currently rendered as one text blob in `ExtractedFieldsView.tsx`. Needs restructuring into separate per-source cards. Likely worth changing `FieldExtractionResult` to carry a structured `conflicts: {value, sourceFileId, page}[]` array instead of a formatted string, so the UI doesn't have to re-parse it.
- Apply the same "separate card per requirement" structure (Title/Clause/Source/Page/Line/Evidence) throughout Screening for JV rules, bid security, eligibility, etc. — largely a UI layer change on top of already-correct extraction.

**Phase 2D — Checklist:**
- Remove the `.slice(0, 8)` + `"…and N more."` cap in the verdict banner reasons list (`src/components/checklist/ChecklistClient.tsx` — this is almost certainly the exact "33 mandatory item(s)... and 25 more" the user is seeing; note the actual checklist item list below the banner is *not* capped, only this summary list is).
- Add a text search box alongside the existing mandatory/status filters.
- Add inline "Add Document" evidence upload directly against a checklist criterion (currently only supports selecting an *existing* company-library document from a dropdown, via `evidenceFileId`) — reuse the upload flow already built for `POST /api/library`.

**Phase 2E — Technical Review:**
- Shares `ExtractedFieldsView.tsx` with Screening, so the excerpt-truncation fix (Phase 2A #2) already flows through here. Remaining work is presentation-only, same as 2C.

**Phase 2F — Document Tracker:**
- Add inline "View" (not just Download) for tender files and library docs. For PDFs, the closest safe implementation is opening the existing download route with `Content-Disposition: inline` instead of `attachment`, letting the browser's native PDF viewer handle it (zero new dependencies). DOCX/XLSX/XLSM have no safe in-browser preview without an external converter service — plan is an honest "Preview not available for this format — download to view" fallback, not a new external API.
- "Add Document" inline upload+map for `SubmissionDocument` (mirrors the Checklist evidence upload above).
- Simplify document status to a primary HAVE/DON'T HAVE toggle (mapping to `READY`/`COMPANY_INPUT_REQUIRED` internally), keeping the 4-state enum for internal bookkeeping (`IN_PROGRESS`/`SUBMITTED` still reachable via a secondary control) per the explicit "internal states may exist, user-facing control stays simple" instruction.
- Remove `Owner` and `Due Date` fields from the Documents section UI only (`src/components/documents/DocumentsClient.tsx`) — **the Checklist keeps Owner/Due Date**, the removal request was Documents-section-specific.
- "View Format" for tender-prescribed document formats: plan is to link to the source citation (file + page) via the same inline-PDF-view mechanism above, since building an actual form-filling/document-generation feature (stamping company data into a tender-prescribed layout while never altering wording) is a large, high-risk undertaking explicitly out of scope for this pass — flagged to the user as a scoping decision, not silently dropped.

**Phase 2G — Remove Risks & Clarifications from user-facing nav:**
- Remove the tab from `src/components/layout/TenderTabs.tsx`, the page route, and any dashboard/nav references.
- **Keep** the Prisma models, the risk-detection engine (`riskDetection.ts`), the API routes, and the Excel report's Risk Register sheet — nothing in the Phase 2 request asks to remove risk data from the report, only the interactive tab from the workflow. Confirm this interpretation still holds before removing.

**Phase 2H — Admin:**
- Update `prisma/seed.ts`: seed only one account — name "GACC", email `info@goodwilladvance.com` (confirmed spelling — **not** "goodwilladvanced.com", which was a typo in the original request), password `admin123`, role `ADMIN`.
- Safely remove the 4 existing demo accounts (`admin@demo.test`, `bidmanager@demo.test`, `reviewer@demo.test`, `viewer@demo.test`). **Watch out**: these accounts likely have `AuditLog` rows referencing them via `AuditLog.userId`, and that relation currently has no `onDelete` behavior (defaults to Postgres `NO ACTION`/`RESTRICT`), so a hard `db.user.delete()` on an account with audit history will throw a foreign-key error. Either add `onDelete: SetNull` to the `AuditLog.user` relation in `schema.prisma` (small, safe, non-destructive-to-tender-data schema change; this repo uses `prisma db push`, not migrations, so it applies automatically) before deleting, or leave old demo rows in place and simply stop advertising/creating them (functionally fine, just less clean).
- Remove the demo-credentials hint block from `src/app/login/page.tsx` — must not show any password on a public login page once there's a single real admin account.
- `TopNav.tsx`'s `{userName} · {userRole}` display is **already dynamic** — no code change needed there; it will automatically show "GACC · ADMIN" once the seed change lands and someone logs in as GACC.

**AI Assistant (original item 20)**: explicitly **deferred** per user decision — requires an LLM API key and/or a web-search API key, which conflicts with the project's standing "no external API keys" decision. Not scoped into this handoff at all; revisit as its own decision later if wanted.

**UI/UX redesign (original item 19)**: explicitly folded into each section's work above rather than done as a separate monolithic pass, per an earlier scoping note to the user (avoids a slow, high-risk "redesign everything at once" effort). No dedicated task for this — don't add one unless asked.

## 5. Exact Current Task

**No task is currently in progress.** Phase 2A (5 sub-items above) is the last fully-completed unit of work. The next task to start is **Phase 2B, item 1: simplify the `/tenders/new` creation form to title-only.**

## 6. Files Modified This Session (Phase 2A only — see §3 for the larger Phase 1 + code-review file list already on `main`)

- `src/lib/parsing/volumeCheck.ts` — content-based volume detection
- `src/lib/engine/textUtils.ts` — excerpt truncation fix + Rs./abbreviation sentence-boundary fix
- `src/lib/parsing/xlsx.ts` — XLSM/hidden-sheet/encryption/BOQ-header overhaul
- `src/lib/parsing/types.ts` — `.xlsm` → `'xlsx'` kind routing
- `src/lib/parsing/mime.ts` — `.xlsm` MIME type
- `src/lib/engine/fieldPatterns.ts` — new `tenderNumber`/`tenderIssueDate` field patterns
- `src/app/api/tenders/[id]/analyze/route.ts` — calls `backfillTenderMetadata()`
- `src/components/upload/UploadClient.tsx` — passes section `text` through for volume detection; accept-attribute/help-text updated for `.xlsm`
- `src/app/(app)/tenders/[id]/upload/page.tsx` — passes section `text` to the client

## 7. Files Created This Session

- `src/lib/tenderMetadata.ts` — `backfillTenderMetadata()`
- `PHASE2_HANDOFF.md` (this file)
- `PHASE2_START_PROMPT.md` (companion file, see below)

## 8. Database / Schema Changes

**None yet.** Phase 2A required no schema changes. Phase 2H (admin cleanup) will likely need one small, safe change: `onDelete: SetNull` on `AuditLog.user` (see §4). No other Phase 2 item identified so far requires a schema change — Documents-section status simplification and Owner/Due-Date removal are UI-layer only (the underlying enum/columns stay, just not surfaced).

## 9. Backend / API Changes

- `POST /api/tenders/[id]/analyze` now also calls `backfillTenderMetadata()` after `syncTenderStatusFromVerdict()`. No new routes yet — Phase 2B/2F will need: a tender-delete route (with MinIO cleanup), possibly a document "view" route variant (inline vs. attachment `Content-Disposition`), and inline-evidence-upload routes for checklist/documents (or reuse of the existing `POST /api/library` + a mapping PATCH, need to decide which when implementing).

## 10. Frontend Changes

`UploadClient.tsx` and its server page updated to plumb section text through (needed for volume detection) and advertise `.xlsm` support. No screen redesigns yet — all of Phase 2C/2D/2E/2F/2G/2H UI work is pending.

## 11. Document Extraction / BOQ Changes

Covered in §4 (Phase 2A). This is the most substantial and highest-confidence part of this session's work — all of it root-caused from actual bugs found by reading the code and writing targeted tests, not guessed at.

## 12. Authentication Changes

None this session. Phase 2H (GACC admin, demo-account removal) is pending — see §4 for the FK caveat.

## 13. Deployment Status

**The live VPS (http://76.13.42.128:3000) is running commit `5c59090`** — i.e., Phase 1 + the 15 code-review fixes, but **not** any of this session's Phase 2A work. Per the explicit "don't redeploy just for a context handoff" instruction, no redeploy was performed. The repo (`a5cd4ab`) is ahead of what's live. Redeploy whenever it's convenient to test Phase 2A live, or bundle it with later Phase 2 batches — either is fine.

Deployment mechanism (for reference, already proven twice this session): push to `origin main`/`master`, then call Hostinger's `VPS_createNewProjectV1` (project name `tender-intelligence`, VM id `1340184`, `content` = `https://github.com/NiteshG2801/Tender-Intelligence`, `environment` = fresh `POSTGRES_PASSWORD`/`MINIO_ROOT_PASSWORD` + `COOKIE_SECURE=false` + the other fixed vars). **Important**: `VPS_updateProjectV1`/plain `docker_compose_up` do **not** rebuild a locally-built (`build:` context) image — only deleting and recreating the project forces a real rebuild picking up new source. This VPS also hosts WordPress/n8n/nginx-proxy-manager for the user — do not touch those.

## 14. Tests Performed (this session, Phase 2A)

- `tsc --noEmit` — clean after every change.
- `next build` (full production build with dummy env vars) — clean, including a bundle-size check confirming the middleware stays free of `PrismaClient` (an earlier, separate fix from the code-review round — re-verified still holds).
- Targeted smoke tests (via `tsx`, one-off scripts deleted after running) for: volume detection on heading-less PDF-style sections; excerpt truncation with a realistic long lead-in paragraph; XLSM header-aware BOQ parsing + hidden-sheet tagging + OLE/encryption detection; the three new/backfillable extraction fields together (`tenderNumber`, `tenderIssueDate`, `estimatedValue` with the Rs. fix).
- Full engine regression pass covering: addendum supersession, all four detection functions (fields/criteria/risks/documents), and a direct excerpt-boundary check — run **after** the Rs. fix specifically to confirm it didn't regress anything the fields/criteria/risk/document detectors rely on. One assertion in that pass initially "failed" but turned out to be a wrong test expectation, not a bug — the Rs. fix improved an Annexure's format-spec detection to catch two hints instead of one; the test was corrected, not the code.

## 15. Test Results

All of the above: **PASS**, after one self-corrected test assertion (see §14).

## 16. Known Bugs

None currently open in the Phase 2A surface area. The three bugs found during this session (volume-detection heading blindness, excerpt truncation, Rs. sentence-boundary misdetection) are fixed and verified, not just found.

## 17. Known Limitations

- The engine is a deterministic regex/keyword pattern matcher, not an LLM — it can still miss a value if the document's actual phrasing doesn't match any known synonym/pattern. This is a standing, disclosed architectural trade-off (see README.md), not a bug to "fix" generically — if a specific real tender document's real phrasing is provided and something is still missed, that's a concrete, fixable pattern-coverage gap, not evidence the whole approach is broken.
- `guessDateFromText` (dashboard countdown source) is a best-effort regex date parser on free text, not a true date parser — flagged as approximate in the UI already; Phase 2B should keep that honesty even while making the countdown more prominent.
- No real Prisma migration history — schema changes apply via `prisma db push` in the Docker entrypoint. Fine pre-production; flagged in the Phase 2 initialization report as something to address before this holds real production tender data long-term.
- Concurrency races in `persist.ts` (double-click "Run analysis" can create duplicate rows) — identified during the earlier code review, not selected for fixing in that round, still open. Not touched this session.

## 18. Next Exact Implementation Task

**Phase 2B, item 1**: Simplify `src/app/(app)/tenders/new/page.tsx` to a single "Tender Title" field (remove Number/Authority/Issue Date/Estimated Value inputs from the creation form — they're now optional and get backfilled by `backfillTenderMetadata()` after the first "Run analysis"). Then item 2 (tender delete with MinIO cleanup) and item 3 (dashboard countdown) in the same phase.

## 19. Important Notes for the Next Session

- **The task-tracking tool's task list was reset/cleared during this session** (likely a context/session boundary event, unrelated to git). It is *not* a source of truth — this file and the actual repository are. Don't be alarmed if `TaskList` comes back empty; just recreate tasks from the Pending list in §4 if task-tracking is useful, starting from Phase 2B.
- The user corrected the admin email mid-conversation: use `info@goodwilladvance.com`, not `info@goodwilladvanced.com` (the latter was a typo in their original request; **do not use the "advanced.com" spelling**).
- The user explicitly deferred the AI Assistant feature — do not build it, do not add any LLM/search API key, unless the user explicitly revisits that decision.
- The VPS (`76.13.42.128`, Hostinger VM `1340184`) is a **shared, multi-purpose production server** also running the user's WordPress/n8n/nginx-proxy-manager. Never touch those. During this project, unrelated VPS activity (n8n/nginx-proxy-manager briefly stopped, an unexplained `traefik-1qge` project appeared) turned out to be the user's own concurrent infrastructure work — confirmed directly by the user, not assumed. If similar things are observed again, ask before acting, don't assume it's caused by this project's deploy actions.
- This repo is genuinely large (99+ files) and has already been through one full xhigh-effort code review; don't re-run that review from scratch on unchanged Phase 1 code — focus new review effort on whatever Phase 2 code gets added.
