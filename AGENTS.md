# AutomationCenter — Proje Bağlamı

Windows için kişisel masaüstü otomasyon uygulaması. Yerel çalışır, çevrimdışı, ticari değil.

## Stack (kesin)
- Electron 31+ (electron-vite), React 18, TypeScript strict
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
- `npm run dev` / `build` / `typecheck` / `lint` / `test`

## Çalışma kuralları
- Görev dışına çıkma, gereksiz bağımlılık ekleme.
- Her görev sonunda typecheck + lint + test yeşil olmalı.
- Değiştirilen dosyaları ve açık riskleri raporla.
- İş mantığı yazmadan önce sor.
