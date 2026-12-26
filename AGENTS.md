# AutomationCenter — Proje Bağlamı

Windows için kişisel masaüstü otomasyon uygulaması. Yerel çalışır, çevrimdışı, ticari değil.

## Stack (kesin)
- Electron 44 (electron-vite), React 18, TypeScript strict
- Tailwind + shadcn/ui (koyu tema varsayılan), lucide-react
- react-router-dom (HashRouter), Zustand
- better-sqlite3 + Drizzle ORM, Zod
- pdf-lib (işlem), pdfjs-dist (metin), docx, mammoth
- electron-log, electron-builder (NSIS)
- Vitest + Playwright

## Mimari kurallar (ihlal etme)
- `contextIsolation: true`, `nodeIntegration: false`. Renderer'da `fs`/`require` YOK.
- IPC kanalları `src/shared/ipc.ts`'de tek yerde; preload sadece kanal açar, iş mantığı yok.
- Service'ler Electron'a bağımlı olmaz (fs/db enjekte) → Vitest ile test edilir.
- Her dosya işlemi `pathGuard.assertAllowed(path)` ile başlar. Yasak: `C:\Windows`, `C:\Program Files*`, `C:\ProgramData`.
- Yıkıcı işlemlerde dry-run ön izleme zorunlu.
- Atomik yazma: `.tmp` → `rename`.
- Yeni adım türü = 1 executor dosyası + 1 Zod şeması + registry kaydı.

## Klasör yapısı
- `src/main/{ipc,services,repositories,db,infra,utils}`
- `src/preload/index.ts`
- `src/renderer/src/{components,features,stores,lib,hooks}`
- `src/shared/{ipc.ts,schemas,types,constants.ts}`

## Komutlar
- `npm run dev` / `typecheck` / `lint` / `test` / `build`
- `npm run build:unpack` → `release/win-unpacked/AutomationCenter.exe`
- `npm run build:win` → `release/AutomationCenter-<version>-setup.exe` (NSIS, x64, imzasız)

## Paketleme kuralları
- `electron-builder.yml`: `directories.output: release`; `files: out/** + package.json` (üretim node_modules otomatik); `extraResources: drizzle → drizzle`, `resources/icon.ico → icon.ico`; `asarUnpack: resources/** + better-sqlite3 .node`.
- `npmRebuild: false` — better-sqlite3 13.x N-API prebuild kullanır (`scripts/postinstall-native.mjs` doğrular); node-gyp/Python çalıştırma.
- `src/main/index.ts` en üstünde `app.setName('automation-center')` kalmalı (userData = `%APPDATA%\automation-center`).
- `electron-log/main` yalnızca statik import edilir (logger.ts); dinamik import `INEFFECTIVE_DYNAMIC_IMPORT` uyarısı üretir.
- Yeni native bağımlılık eklenirse `npmRebuild: false` yeniden değerlendirilmeli.

## Çalışma kuralları
- Görev dışına çıkma, gereksiz bağımlılık ekleme.
- Her görev sonunda typecheck + lint + test yeşil olmalı.
- Değiştirilen dosyaları ve açık riskleri raporla.
- İş mantığı yazmadan önce sor.
