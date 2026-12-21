# AutomationCenter

Windows için kişisel masaüstü otomasyon merkezi. Electron + React + TypeScript iskeleti (Aşama 0).

## Kurulum

```bash
npm install
```

> Not: Electron ikilisi `npm install` sırasında indirilir. İndirme tamamlanmazsa `node node_modules/electron/install.js` komutunu çalıştırın.

## Komutlar

| Komut | Açıklama |
| --- | --- |
| `npm run dev` | Geliştirme modunda uygulamayı başlatır |
| `npm run build` | Typecheck + üretim derlemesi (`out/`) |
| `npm run typecheck` | Main/preload ve renderer için TypeScript kontrolü |
| `npm run lint` | ESLint denetimi |
| `npm run test` | Vitest testleri |
| `npm run format` | Prettier ile biçimlendirme |
| `npm run build:win` | Windows NSIS kurulum paketi üretir |

## Klasör Yapısı

```text
src/
  main/              Electron ana süreç
    index.ts         Pencere oluşturma, uygulama yaşam döngüsü
    ipc/register.ts  IPC handler kayıtları
    services/        İş servisleri (Aşama 1+)
    repositories/    Veri erişimi (Aşama 1+)
    db/              SQLite / Drizzle (Aşama 1+)
    infra/           Log, path guard, dosya sistemi (Aşama 1+)
    utils/           Yardımcılar
    __tests__/       Vitest testleri
  preload/
    index.ts         contextBridge ile window.api
  renderer/
    index.html
    src/
      main.tsx
      App.tsx
      router.tsx     HashRouter rotaları
      env.d.ts       window.api tipi
      components/    layout ve ui (Button, Card, ScrollArea)
      features/      dashboard, files, profiles, pdf, automations, history, settings
      stores/        Zustand store'ları
      lib/           cn yardımcısı
  shared/
    ipc.ts           IPC kanal adları (tek kaynak)
    constants.ts     Uygulama adı, pencere ölçüleri
    schemas/         Zod şemaları (Aşama 1+)
    types/           Paylaşılan tipler (window.api)
```

## Veritabanı

- Motor: SQLite (`better-sqlite3`) + Drizzle ORM. Şema `src/main/db/schema.ts`, migration'lar `drizzle/` altındadır.
- Bağlantı `src/main/db/client.ts` içinde açılır (`journal_mode = WAL`, `foreign_keys = ON`); bekleyen migration'lar uygulama açılışında `getDb()` ile uygulanır, çıkışta `closeDb()` çağrılır.
- `app.db` konumu: `app.getPath('userData')/app.db` (geliştirmede `%APPDATA%\automation-center\app.db`). Aynı klasör altındaki `logs/`, `trash/`, `backups/` yolları `src/main/infra/appPaths.ts` içinde tek yerden tanımlıdır.
- Migration üretme: şema değişince `npm run db:generate` (veya `npx drizzle-kit generate`). Çıktı `drizzle/` altına yazılır. Geliştirmede `process.cwd()/drizzle`, paketlenmiş uygulamada `process.resourcesPath/drizzle` okunur (`electron-builder.yml` → `extraResources`).
- Test: `npm run test` (Vitest, Electron çalışma zamanı ile: `ELECTRON_RUN_AS_NODE=1 electron node_modules/vitest/vitest.mjs run`, `pool: 'threads'`). DB testleri `createDb(':memory:')` kullanır.
- Ayar erişimi: `src/main/repositories/settingsRepo.ts` (`createSettingsRepo(db)`), IPC `settings:get` / `settings:set` (`window.api.settings.get/set`), doğrulama şeması `src/shared/schemas/settings.ts` (`theme`, `trashRetentionDays`, `logLevel`).

## Güvenlik Notları

- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: false`.
- Renderer yalnızca `window.api` üzerinden IPC çağırır; `fs`/`require` erişimi yoktur.
- Kanal adları `src/shared/ipc.ts` içinde tanımlıdır.
