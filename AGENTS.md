# Sangria — Agent Rules (`AGENTS.md`)

Every agent working in this repository must follow these rules.

## Repository & Toolchain Facts

- **Blood toolchain:** pinned to `0.0.26` (`.blood-version`, `daemon/package.blood`).
- **Blood docs & signatures on this machine:**
  - Skill overview: `~/.blood/toolchains/v0.0.26/share/skill/SKILL.md`
  - Guides: `blood guide <topic>` (`language`, `ownership`, `effects`, `concurrency`, `testing`, `traps`, `packages`, `std`, `style`, `naming`, `ffi`)
  - Signature indices (search with `rg -i`, never load whole):
    - `~/.blood/toolchains/v0.0.26/share/skill/std.sig`
    - `~/.blood/toolchains/v0.0.26/share/skill/pkg.sig`
  - Exact definitions & docs inside `daemon/`: `blood show <name>` and `blood map --sig '<glob>'`
- **Parallel worktree Blood store (`BLOOD_DB`):** Leave `BLOOD_DB` unset. Blood `0.0.26` automatically isolates each checkout path under `~/.cache/blood/v1/ws/` and rejects setting `BLOOD_DB` inside a checkout directory. Verified with parallel divergent builds in T-00.
- **Blood module layout:** Flat files under `daemon/` using `namespace sangria`. Sibling tests live in `daemon/<module>_tests.blood`.
- **Browser / Playwright:** System Chromium at `/usr/bin/chromium` is auto-detected by `web/playwright.config.ts` (or via `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`).
- **Avoid very long lines and very wide Markdown tables** in files you write.

## Build, Test, and Gate Commands

- Full gate: `./scripts/check.sh all`
- Daemon gate: `./scripts/check.sh daemon` (runs `blood check`, `blood lint`, `blood test`, `blood build -o sangria` in `daemon/`)
- Daemon inner loop: `cd daemon && blood test <target>`
- Web gate: `./scripts/check.sh web` (runs `npm run check`, `npm run lint`, `npm test`, `npm run build`, and the 300 KiB gzip bundle budget in `web/`)
- Web inner loop: `cd web && npm test` / `npm run check` / `npm run lint`
- Installer/shell gate: `./scripts/check.sh installer` (`shellcheck` + container smoke test once present)

## File Ownership Rule

Shared files are **orchestrator-owned — workers never edit them**:

- `docs/*` **except** `docs/blood-notes.md` (append-only for workers under `## Known issues`)
- `fixtures/*`
- `daemon/package.blood`, `daemon/model.blood`, `daemon/services.blood`
- `web/package.json`, `web/src/lib/api/types.ts`, `web/src/lib/strings.ts`
- `scripts/check.sh`, `scripts/verify-task.sh`
- `AGENTS.md`, `VERSION`, `.blood-version`

Each worker may create or edit **only** the files listed in its brief's `YOU OWN` line (plus `reports/<id>.md` and append-only entries in `docs/blood-notes.md`). If a change is needed elsewhere, stop and report it in `reports/<id>.md`.

---

## Rules for All Blood Code (implementation-plan.md §5.5 — verbatim)

1. **Never guess an API.** Before using any `std` or package function, confirm it with `blood show <name>` or by searching the signature index (`rg -i '<word>' ~/.blood/toolchains/v0.0.26/share/skill/std.sig` and `pkg.sig`). Never load those two files whole.
2. **No traps on external data.** In any code reached from a request, a file, or an aria2 response: use `get_view` / `get` instead of `v[i]`, `parse_u64(...)` with error handling, `checked_add` or equivalents instead of bare arithmetic on parsed numbers, and never slice a `str` at an unchecked offset. A trap kills the daemon.
3. Inner loop: edit a little, run `blood test <target>`. Finish gate: `blood check`, `blood lint`, `blood build`. All three must be clean.
4. Tests run without network and without a real aria2: provide `Aria2.Fake`, `http.Client.Stub`, `std.sys.MemFs`, a test clock. Integration tests that need real aria2 live in `scripts/e2e.sh` only.
5. Use packages that exist (`http`, `config`/`toml`, `schedule` for back-off) instead of writing your own. Do not add a dependency that is not already in `daemon/package.blood`; ask the orchestrator.
6. Read `blood guide <topic>` when stuck (`language`, `ownership`, `effects`, `concurrency`, `testing`, `traps`, `packages`), and `docs/blood-notes.md` first of all.
7. When a compiler error or behaviour costs more than ten minutes, add a three-line entry to `docs/blood-notes.md` under "Known issues" (symptom, cause, fix).

---

## Worker Brief and Report Format (implementation-plan.md §9.4 — verbatim)

Every delegation uses this template. A worker starts with no memory: the brief is all it knows. Keep it under about 1,500 words plus the listed readings.

```
TASK <id> — <title>
GOAL: <one sentence: the deliverable>
YOU OWN (create or edit only these): <file list>
DO NOT TOUCH: everything else. If you need a change elsewhere, stop and say so in your report.
READ FIRST (in this order, only these):
  1. AGENTS.md
  2. docs/blood-notes.md                      (Blood tasks)   |  docs/design/design-spec.md §<n> + mockups/<file>.html (web tasks)
  3. docs/api-contract.md §<n>
  4. docs/requirements.md: <requirement IDs>
  5. <the interface file and one existing module that is a good example>
INTERFACE YOU IMPLEMENT: <pasted signatures>
BEHAVIOUR: <numbered, testable statements — no "appropriately", no "etc.">
TESTS YOU MUST WRITE: <named cases>
ACCEPTANCE COMMAND: <exact command>; it must exit 0.
RULES: follow AGENTS.md. Build and test after every small change. Look up every API before using it.
  If the same error survives 5 different fix attempts, or you have made 20 build-fix cycles in total, STOP and report.
  Do not weaken, skip or delete tests to make the gate pass. Do not add dependencies.
WHEN DONE: commit on your branch, then write reports/<id>.md with exactly these headings:
  STATUS (done | blocked), COMMIT (hash), FILES CHANGED, ACCEPTANCE OUTPUT (last 30 lines, pasted),
  DEVIATIONS FROM THE BRIEF, QUESTIONS, NOTES ADDED TO blood-notes.md
```

Rules for writing briefs, each tied to a known weakness of the worker model:

1. **One deliverable, one acceptance command, a short file list.** Its agent-benchmark tasks average 17 minutes; long sessions score lower (68%).
2. **Spell out interfaces, error behaviour and edge cases.** It plans fixes correctly only about two times in three; do the planning for it.
3. **Put the language rules in front of it.** For an unfamiliar language, models go from near 5% to over 50% when the rules are in the prompt, and higher with a compile loop. Every Blood brief points to `docs/blood-notes.md` and one existing module that compiles; the worker may also run `blood guide <topic>`.
4. **The compile-and-test loop is mandatory**, with the stop rule above.
5. **One task per session, and keep sessions short** (aim under about 200k tokens). There are open reports of sessions dying at the context limit without compacting. Never continue a second task in a used session; hand over through `reports/<id>.md`.
6. **Tell workers to avoid very long lines and very wide tables in files they write.** A provider-side repetition filter has truncated file writes on such content.
7. **Paste only what the task needs** from the contract and requirements, and name sections for the rest. Never tell a worker to "read the whole plan".
