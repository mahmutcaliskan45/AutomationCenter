markdown
# AutomationCenter

**Offline Windows automation app** — organize files, work with PDFs, and chain custom automation steps with preview and undo. No cloud, no accounts, no telemetry. Free and open source (MIT). Bilingual UI: English & Türkçe.

[![Latest release](https://img.shields.io/github/v/release/mahmutcaliskan45/AutomationCenter?style=flat-square)](https://github.com/mahmutcaliskan45/AutomationCenter/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue?style=flat-square)](LICENSE)
[![Platform: Windows 10/11](https://img.shields.io/badge/platform-Windows%2010%2F11-0078D6?style=flat-square&logo=windows)](https://github.com/mahmutcaliskan45/AutomationCenter/releases/latest)
[![Offline: 100%](https://img.shields.io/badge/offline-100%25-success?style=flat-square)](#security--privacy)
[![Tests: 560 passing](https://img.shields.io/badge/tests-560%20passing-brightgreen?style=flat-square)](#development)
[![i18n: TR/EN](https://img.shields.io/badge/i18n-TR%20%2F%20EN-9cf?style=flat-square)](#bilingual-ui)

<p align="center">
  <a href="https://github.com/mahmutcaliskan45/AutomationCenter/releases/latest">
    <img src="https://img.shields.io/badge/Download-v1.0.2%20Setup-2ea44f?style=for-the-badge&logo=windows&logoColor=white" alt="Download AutomationCenter for Windows" />
  </a>
</p>

<p align="center">
  <img src="docs/screenshots/dashboard.png" alt="AutomationCenter dashboard" width="820" />
</p>

<p align="center">
  <img src="docs/screenshots/automations.png" alt="Visual automation editor" width="820" />
</p>

<p align="center">
  <img src="docs/screenshots/pdf-tools.png" alt="PDF tools" width="820" />
</p>

---

## Why AutomationCenter?

- **100% offline & private** — your files never leave your PC. No cloud, no telemetry, no analytics, no accounts, no AI API.
- **Preview before you touch anything** — every move, copy, rename, and PDF job shows a dry-run plan first.
- **Undo & trash** — one-click undo for moves, copies, renames, and PDF outputs. Deletions go to an in-app trash with a retention policy.
- **Safe by design** — path guard blocks system folders, network shares, and symlink escapes. Atomic writes mean no half-written files. No shell injection.
- **One place for the boring stuff** — file sorting, duplicate finder, folder analysis, 10 PDF tools, workspace profiles, 17-step automation chains, content-based file organization, scheduled automations, run history, trash.
- **Bilingual UI** — switch between English and Türkçe instantly. No restart. Installer also asks for the language on first run. Error messages and date/number formats follow the active language.

---

## Security & Privacy

AutomationCenter was built around one rule: **your documents are yours, and they stay on your machine**.

### Zero network surface

- **No cloud, no accounts, no telemetry, no analytics.**
- **No AI API calls.** Nothing is sent to any external service.
- The app works fully **offline**.

### Files are never modified in place

- **Dry-run previews are mandatory** for destructive operations.
- **Atomic writes** (`.tmp` → `rename`): crashes never leave half-written files.
- **Original PDFs and documents are never touched.** All PDF tools produce new outputs.
- **Undo is built in.** Move, rename, copy, and PDF outputs can be reversed in one click.
- **Deletion goes through an in-app trash** with configurable retention (default 14 days).

### Safe by construction

- **`pathGuard`** rejects every operation outside allowed roots (`C:\Windows`, `C:\Program Files*`, `C:\ProgramData`, UNC network paths, symlink escapes).
- **Electron isolation defaults**: `contextIsolation: true`, `nodeIntegration: false`. Renderer never sees `fs`, `require`, or `process`.
- **Typed IPC boundary** — every renderer ↔ main call goes through a Zod schema.
- **No shell injection.** `spawn` runs with `shell: false`. `openUrl` accepts only `http` / `https`.
- **No `eval`, no `Function`, no dynamic code.** Condition evaluator is a safe AST walker with regex limits.
- **Every file operation is recorded** in the local SQLite database with its undo token.

### Data lives on your machine

| What | Where |
|---|---|
| Database | `%APPDATA%\automation-center\app.db` |
| Logs | `%APPDATA%\automation-center\logs\` |
| Trash | `%APPDATA%\automation-center\trash\` |
| Backups | `%APPDATA%\automation-center\backups\` |

---

## Features

### Dashboard
Live overview: automations, profiles, runs in last 7/30 days, success rate, trash summary, undo-available operations. Top automations and frequent profiles with one-click Run/Start. Recent runs. Auto-refreshes every 30 seconds.

### Files
Scan any folder, filter by extension/name/size/date. Move, copy, rename in batch with conflict policies (ask/skip/rename/overwrite). Create folder. Quick analysis. Deep analysis (top 10 largest, size histogram, deepest path, empty folders). Duplicate finder using 3-stage hash (size → first 4 KB → full SHA-256 stream). Every operation is previewed and recorded for undo.

### Workspaces (Profiles)
Build a profile: open folder, launch apps, open documents, open URLs, open terminal. App availability check before running. One-click launch, launch history.

### PDF Tools
Ten local, previewed, reversible tools:

| Tool | What it does |
|---|---|
| **Merge** | Combine multiple PDFs |
| **Split** | By page ranges or every page |
| **Extract pages** | Pull selected pages into a new PDF |
| **Reorder** | Reorder pages |
| **Rotate** | Rotate selected pages 90°/180°/270° |
| **Compress** | Object-stream + metadata optimization |
| **Images → PDF** | PNG/JPG to PDF |
| **Extract text** | `pdfjs-dist` text extraction |
| **Create Word** | Build `.docx` from paragraphs |
| **Word → Text** | Extract text from `.docx` |

### Automations
Chain up to **17 step types** with a visual editor — no JSON, no code.

- **Files (7):** Scan folder · Filter files · Move · Copy · Rename · Create folder · **Move by content**
- **PDF (2):** Merge · Split
- **Apps (3):** Launch app · Open folder · Open document
- **Flow (5):** Wait · Wait for URL · Ask user · Notify · Create report

**Content-based organization (`moveByContent`):**
- Define **categories** in Settings: name + keyword list + target folder
- The app indexes text from PDF, DOCX, TXT and MD files (cached in SQLite; re-indexed only when the file changes)
- `moveByContent` matches each file's text against a category's keywords (case-insensitive, Turkish locale aware) and moves matches to the category's target folder
- `minMatches` controls how many keywords must match; `overwrite` controls conflicts
- Dry-run preview shows planned and skipped files before anything moves

**Condition system** (safe, no `eval`): `eq / neq / gt / gte / lt / lte / contains / startsWith / endsWith / matches`, `AND / OR / NOT`, built-in variables (`fileName`, `fileExt`, `filePath`, `fileSizeMB`, `fileCount`, `date`, `time`, `runId`, `lastError`), user-defined variables.

**Runtime:** Dry-run preview, Cancel via `AbortSignal`, per-step error policy (`stop` / `skip`), Ask user modal (5-minute timeout), Notify (toast + Electron notification), Report (JSON/Markdown/Text), Live log.

**Scheduling:**
- Save a **daily** schedule (HH:mm) or an **interval** (every N minutes) for any automation
- Runs while the app is open (in-app scheduler); skipped if the same automation is already running
- Schedules are stored in SQLite and cleaned up when the automation is deleted

**Templates:** *Organize Downloads Folder*, *Merge PDFs*, *Daily Backup*, *Prepare a Software Project*.

### History
**Runs** (per-step detail, durations, variables, rerun with override), **Operations** (undo for moves/copies/renames/PDF outputs), **Trash** (restore, permanent delete, purge expired).

### Settings
Language (English/Türkçe, instant), Appearance (dark, fixed), Trash retention (1–365 days), Log level (`error/warn/info/debug`, applied at runtime), **Categories** (for content-based organization).

---

## Bilingual UI

- **978 translation keys**, `tr` and `en` dictionaries kept in sync by tests.
- **Instant language switch** — no restart.
- **No flash on reload** — active language read before first render.
- **Installer language selector** — NSIS setup asks for English / Türkçe.
- **Priority:** Settings → installer registry → Turkish fallback.
- **Error messages and Zod validation** follow the active language.
- **Date, duration and size formats** follow the active language (`12.12.2026` vs `12/12/2026`, `1.5 sn` vs `1.5 s`, `1,234.56 KB`).

**Still Turkish** (planned for a later release):
- Automation step execution messages (`steps/*.ts`), some service validation errors
- Native file dialog titles
- `report.md` / `report.txt` headings
- Dashboard page date formatting

---

## Install & Quick Start

### Install (Windows 10/11 x64)
1. Download **`AutomationCenter-1.0.2-setup.exe`** from the [latest release](https://github.com/mahmutcaliskan45/AutomationCenter/releases/latest).
2. Run the installer. Choose **English** or **Türkçe**.
3. Windows SmartScreen may warn about an **unsigned publisher** — click **More info → Run anyway**.

### First 5 minutes
1. **Automations** → pick a template → Save → Preview → Run.
2. **PDF Tools** → merge two small PDFs.
3. **Workspaces** → create a profile → Check → Run.
4. **History** → see the run and its operations → try Undo.
5. **Settings → Categories** → create a category with keywords and a target folder → run a `moveByContent` automation.

---

## Development

```powershell
npm install
npm run dev          # launch in dev mode
npm run build        # typecheck + electron-vite build
npm run typecheck
npm run lint
npm test             # Vitest in Electron runtime
npm run build:win    # NSIS installer → release/
Stack: Electron 44 · electron-vite · React 18 · TypeScript (strict) · Tailwind CSS · shadcn/ui · Zustand · better-sqlite3 · Drizzle ORM · Zod · pdf-lib · pdfjs-dist · docx · mammoth · electron-log · electron-builder (NSIS) · Vitest.

Quality gates: 560 tests across 53 files, typecheck, lint, production build green. Packaged .exe verified via real Electron CDP (29/29 PASS).

Roadmap
v1.0.3 — Remaining Turkish strings: automation step execution messages, service validation errors, native file dialog titles, report headings, Dashboard date formatting.

v1.1 — Optional Ollama integration for AI-based classification (still local, no cloud); Windows Task Scheduler integration so schedules can run while the app is closed; PPTX text extraction (officeparser); folder watching (fs.watch); database backup.

Later — OCR (Tesseract), Word → PDF (LibreOffice headless), advanced PDF compression (Ghostscript/qpdf), visual DAG flow editor, macOS port.

Known limitations
Windows 10/11 x64 only.

Installer is unsigned — SmartScreen shows "Unknown publisher".

Basic PDF compression — no image re-sampling.

No OCR, no Word → PDF in this release.

No auto-update — download from GitHub Releases.

Schedules run only while the app is open (in-app scheduler).

PPTX and scanned PDFs are not indexed — moveByContent works on text-based PDF, DOCX, TXT and MD.

Some automation step messages, service validation errors, native dialog titles and Dashboard date formatting are still Turkish.

License
MIT — see LICENSE.

Contributing
Issues and pull requests welcome. For bugs include: Windows version, AutomationCenter version, exact reproduction steps, log lines from %APPDATA%\automation-center\logs\main.log.

For security issues, report privately via GitHub → Security → Report a vulnerability.
