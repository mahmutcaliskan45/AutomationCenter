# AutomationCenter

**Offline Windows automation app** — organize files, work with PDFs, and chain custom automation steps with preview and undo. No cloud, no accounts, no telemetry. Free and open source (MIT). Bilingual UI: English & Türkçe.

[![Latest release](https://img.shields.io/github/v/release/mahmutcaliskan45/AutomationCenter?style=flat-square)](https://github.com/mahmutcaliskan45/AutomationCenter/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue?style=flat-square)](LICENSE)
[![Platform: Windows 10/11](https://img.shields.io/badge/platform-Windows%2010%2F11-0078D6?style=flat-square&logo=windows)](https://github.com/mahmutcaliskan45/AutomationCenter/releases/latest)
[![Offline: 100%](https://img.shields.io/badge/offline-100%25-success?style=flat-square)](#security--privacy)
[![Tests: 394 passing](https://img.shields.io/badge/tests-394%20passing-brightgreen?style=flat-square)](#development)
[![i18n: TR/EN](https://img.shields.io/badge/i18n-TR%20%2F%20EN-9cf?style=flat-square)](#bilingual-ui)

<p align="center">
  <a href="https://github.com/mahmutcaliskan45/AutomationCenter/releases/latest">
    <img src="https://img.shields.io/badge/Download-v1.0.1%20Setup-2ea44f?style=for-the-badge&logo=windows&logoColor=white" alt="Download AutomationCenter for Windows" />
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
- **One place for the boring stuff** — file sorting, duplicate finder, folder analysis, 10 PDF tools, workspace profiles, 15-step automation chains, run history, trash.
- **Bilingual UI** — switch between English and Türkçe instantly. No restart. Installer also asks for the language on first run.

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
Chain up to **15 step types** with a visual editor — no JSON, no code.

- **Files (6):** Scan folder · Filter files · Move · Copy · Rename · Create folder
- **PDF (2):** Merge · Split
- **Apps (3):** Launch app · Open folder · Open document
- **Flow (4):** Wait · Ask user · Notify · Create report

**Condition system** (safe, no `eval`): `eq / neq / gt / gte / lt / lte / contains / startsWith / endsWith / matches`, `AND / OR / NOT`, built-in variables (`fileName`, `fileExt`, `filePath`, `fileSizeMB`, `fileCount`, `date`, `time`, `runId`, `lastError`), user-defined variables.

**Runtime:** Dry-run preview, Cancel via `AbortSignal`, per-step error policy (`stop` / `skip`), Ask user modal (5-minute timeout), Notify (toast + Electron notification), Report (JSON/Markdown/Text), Live log.

**Templates:** *Organize Downloads Folder*, *Merge PDFs*, *Daily Backup*, *Prepare a Software Project*.

### History
**Runs** (per-step detail, durations, variables, rerun with override), **Operations** (undo for moves/copies/renames/PDF outputs), **Trash** (restore, permanent delete, purge expired).

### Settings
Language (English/Türkçe, instant), Appearance (dark, fixed), Trash retention (1–365 days), Log level (`error/warn/info/debug`, applied at runtime).

---

## Bilingual UI

- 751 translation keys, `tr` and `en` dictionaries kept in sync by tests.
- **Instant language switch** — no restart.
- **No flash on reload** — active language read before first render.
- **Installer language selector** — NSIS setup asks for English / Türkçe.
- **Priority:** Settings → installer registry → Turkish fallback.
- **Still Turkish** (planned): main-process error messages, Zod schema messages, `Intl` date/number formatting.

---

## Install & Quick Start

### Install (Windows 10/11 x64)
1. Download **`AutomationCenter-1.0.1-setup.exe`** from the [latest release](https://github.com/mahmutcaliskan45/AutomationCenter/releases/latest).
2. Run the installer. Choose **English** or **Türkçe**.
3. Windows SmartScreen may warn about an **unsigned publisher** — click **More info → Run anyway**.

### First 5 minutes
1. **Automations** → pick a template → Save → Preview → Run.
2. **PDF Tools** → merge two small PDFs.
3. **Workspaces** → create a profile → Check → Run.
4. **History** → see the run and its operations → try Undo.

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

Quality gates: 394 tests across 40 files, typecheck, lint, production build green. Packaged .exe and installer verified via real Electron CDP.

Roadmap
v1.0.2 — Main-process error messages and date/number formatting in English.

v1.1 — Content-based file organization, scheduled automations, folder watching, DB backup.

Later — OCR, Word → PDF, advanced PDF compression, visual DAG flow editor, macOS support.

Known limitations
Windows 10/11 x64 only.

Installer is unsigned — SmartScreen shows "Unknown publisher".

Basic PDF compression — no image re-sampling.

No OCR, no Word → PDF in this release.

No auto-update — download from GitHub Releases.

Main-process error messages, Zod messages, and date/number formatting still Turkish.

License
MIT — see LICENSE.

Contributing
Issues and pull requests welcome. For bugs include: Windows version, AutomationCenter version, exact reproduction steps, log lines from %APPDATA%\automation-center\logs\main.log.

For security issues, report privately via GitHub → Security → Report a vulnerability