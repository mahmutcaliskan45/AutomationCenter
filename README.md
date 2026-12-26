# AutomationCenter

Windows için kişisel masaüstü otomasyon merkezi (v1.0). Yerel çalışır, çevrimdışıdır, ticari değildir.
Electron 44 + React 18 + TypeScript (strict) ile geliştirilmiştir.

## Modüller

- **Genel Bakış (Dashboard):** istatistikler, sık kullanılan otomasyonlar/profiller, son çalıştırmalar, çöp kutusu özeti.
- **Dosyalar:** klasör tarama, ön izlemeli (dry-run) taşıma / kopyalama / yeniden adlandırma, klasör oluşturma, klasör analizi, yinelenen dosya tespiti (SHA-256), derin analiz.
- **Çalışma Alanları (profiller):** uygulama, klasör, belge, URL ve terminal açan profiller; kontrol et ve çalıştır.
- **PDF Araçları:** birleştirme, ayırma, sayfa çıkarma / sıralama / döndürme, sıkıştırma, resimden PDF, metin çıkarma, DOCX oluşturma ve DOCX metin çıkarma.
- **Otomasyonlar:** görsel adım editörü, 15 adım türü, koşullar, değişkenler, hazır şablonlar, ön izleme (dry-run), çalıştırma / iptal, kullanıcı onayı.
- **İşlem Geçmişi:** çalıştırma listesi ve adım detayı, işlem geri alma (undo), çöp kutusu (geri yükleme / kalıcı silme / süresi dolanları temizleme).
- **Ayarlar:** tema, çöp saklama süresi, günlük seviyesi.

## Kurulum

```bash
npm install
```

> Not: `postinstall`, Electron ikilisini indirir ve `scripts/postinstall-native.mjs` ile
> better-sqlite3 13.x'in N-API ön-derlenmiş ikilisinin (prebuild) Electron çalışma zamanında
> yüklendiğini doğrular. Yükleniyorsa native rebuild atlanır (Python/MSVC gerekmez).

## Komutlar

| Komut | Açıklama |
| --- | --- |
| `npm run dev` | Geliştirme modunda uygulamayı başlatır (electron-vite) |
| `npm run build` | Typecheck + üretim derlemesi (`out/`) |
| `npm run typecheck` | Main/preload (`tsconfig.node.json`) ve renderer (`tsconfig.web.json`) TypeScript kontrolü |
| `npm run lint` | ESLint denetimi |
| `npm run test` | Vitest testleri (Electron çalışma zamanı, `ELECTRON_RUN_AS_NODE=1`) |
| `npm run test:watch` | Vitest izleme modu |
| `npm run format` | Prettier ile biçimlendirme |
| `npm run db:generate` | Drizzle migration üretimi (`drizzle/`) |
| `npm run build:unpack` | Typecheck + build + paketlenmiş klasör (`release/win-unpacked`) |
| `npm run build:win` | Typecheck + build + Windows NSIS kurulum paketi (`release/AutomationCenter-<sürüm>-setup.exe`) |

## Paketleme (Windows / NSIS)

- Çıktı dizini `release/` (`electron-builder.yml` → `directories.output`; `.gitignore`'da).
- `npm run build:win` (veya derleme sonrası `npx electron-builder --win nsis --x64`) x64 NSIS kurulum paketi üretir:
  `release/AutomationCenter-1.0.0-setup.exe`.
- Hızlı test için `npx electron-builder --win --dir --x64` → `release/win-unpacked/AutomationCenter.exe`.
- Paket içeriği: `out/**`, üretim `node_modules` bağımlılıkları, `package.json`, `resources/drizzle` (extraResources),
  `resources/icon.ico` (extraResources; NSIS/exe ikonu `build/icon.ico`) ve `asar` dışına açılan
  better-sqlite3 native modülleri (`asarUnpack`).
- NSIS ayarları: `oneClick: false`, `perMachine: false` (kullanıcı kurulumu: `%LOCALAPPDATA%\Programs\AutomationCenter`),
  kurulum dizini değiştirilebilir, masaüstü ve başlangıç menüsü kısayolları oluşturulur, kurulum sonrası uygulama açılır,
  **kaldırma kullanıcı verisini silmez** (`deleteAppDataOnUninstall: false`).
- Sessiz kurulum: `AutomationCenter-1.0.0-setup.exe /S` · Sessiz kaldırma: `Uninstall AutomationCenter.exe /S`.
- `npmRebuild: false`: better-sqlite3 13.x N-API prebuild ile gelir; electron-builder'ın `@electron/rebuild`
  (node-gyp → Python + MSVC) adımı atlanır. Prebuild yüklenebilirliği `postinstall-native.mjs` ile doğrulanır.
- `extraMetadata.name: automation-center` ve `src/main/index.ts` içindeki `app.setName('automation-center')`
  userData adlandırmasını geliştirme ve paketli uygulamada aynı tutar.

### İmzasız kurulum paketi (SmartScreen)

Kurulum paketi kod imzalı değildir (kişisel kullanım). Windows SmartScreen ilk çalıştırmada
**"Windows korumalı bilgisayarınızı korudu / Bilinmeyen yayıncı"** uyarısı gösterebilir:
**Daha fazla bilgi → Yine de çalıştır** ile devam edin. Yayıncı doğrulaması için kod imzalama sertifikası gerekir.

## Veri Yolları

- **userData:** `%APPDATA%\automation-center` (`app.setName('automation-center')` sayesinde Electron'un varsayılanı
  ya da `productName` (`AutomationCenter`) değil). `--user-data-dir=<dizin>` anahtarı bu yolu geçersiz kılar.
- **Veritabanı:** `%APPDATA%\automation-center\app.db` (WAL + SHM dosyalarıyla).
- **Günlükler:** `%APPDATA%\automation-center\logs\main.log` (5 MB'ta döndürülür).
- **Çöp kutusu / yedekler:** `%APPDATA%\automation-center\trash`, `%APPDATA%\automation-center\backups`.
- **Migration'lar:** geliştirmede `<proje kökü>\drizzle`, paketlenmiş uygulamada
  `<kurulum>\resources\drizzle` (`process.resourcesPath/drizzle`; `extraResources` ile taşınır).

## Klasör Yapısı

```text
src/
  main/                  Electron ana süreç
    index.ts             app.setName, pencere oluşturma, yaşam döngüsü
    ipc/                 IPC handler kayıtları (channel başına dosya, register.ts)
    services/            İş servisleri (dosya, PDF, profil, otomasyon motoru, geçmiş, dashboard)
    repositories/        Drizzle tabanlı veri erişimi
    db/                  SQLite bağlantısı (client.ts), şema (schema.ts)
    infra/               appPaths, logger, pathGuard, launcher, trash, undoManager, errors
    utils/               Yardımcılar
    __tests__/           Vitest testleri
  preload/
    index.ts             contextBridge ile window.api (sadece kanal açar)
  renderer/
    index.html           Koyu tema (<html class="dark">), CSP
    src/
      main.tsx, App.tsx, router.tsx (HashRouter, 7 rota)
      env.d.ts           window.api tipi
      components/        layout (Sidebar, AppLayout, VersionBadge) ve ui (Button, Card, Dialog, ...)
      features/          dashboard, files, profiles, pdf, automations, history, settings
      stores/            Zustand store'ları
      lib/               cn yardımcısı
  shared/
    ipc.ts               IPC kanal adları (tek kaynak)
    constants.ts         Uygulama adı, pencere ölçüleri
    schemas/             Zod şemaları
    types/               Paylaşılan tipler (window.api)
    automationTemplates.ts  Hazır otomasyon şablonları
drizzle/                 SQL migration'ları ve meta
scripts/                 postinstall-native.mjs
build/                   electron-builder derleme kaynakları (icon.ico, entitlements)
resources/               Uygulama kaynakları (icon.png, icon.ico)
release/                 Kurulum paketi ve win-unpacked çıktısı (git dışı)
```

## Veritabanı

- Motor: SQLite (`better-sqlite3`) + Drizzle ORM. Şema `src/main/db/schema.ts`, migration'lar `drizzle/` altındadır.
- Bağlantı `src/main/db/client.ts` içinde açılır (`journal_mode = WAL`, `foreign_keys = ON`); bekleyen migration'lar uygulama
  açılışında `getDb()` ile uygulanır, çıkışta `closeDb()` çağrılır.
- Tablolar: `settings`, `safe_roots`, `automations`, `automation_runs`, `automation_run_steps`, `work_profiles`,
  `profile_launches`, `operations` (+ `__drizzle_migrations`).
- Migration üretme: şema değişince `npm run db:generate` (veya `npx drizzle-kit generate`).
- Ayar erişimi: `src/main/repositories/settingsRepo.ts`, IPC `settings:get` / `settings:set`
  (`window.api.settings.get/set`), doğrulama şeması `src/shared/schemas/settings.ts` (`theme`, `trashRetentionDays`, `logLevel`).

## Günlükleme

- `electron-log/main` ve `appPaths` `src/main/infra/logger.ts` içinde **statik** import edilir (dinamik import uyarısı yok).
- Electron ana sürecinde `userData/logs/main.log` dosyasına yazar (5 MB üst sınır); `logLevel` ayarı (`error | warn | info | debug`)
  çalışma zamanında uygulanır.
- Electron dışı ortamda (Vitest / saf Node) otomatik olarak konsol yedeğine düşer.

## Test

- `npm run test`: Vitest (31 dosya, 321 test), Electron çalışma zamanı ile:
  `ELECTRON_RUN_AS_NODE=1 electron node_modules/vitest/vitest.mjs run`, `pool: 'threads'`.
- DB testleri `createDb(':memory:')` kullanır. Path guard, servisler, IPC handler'ları ve paket yolu çözümlemesi
  (`resolveMigrationsDir`) birim testleriyle kapsanır.

## Sık Karşılaşılan Sorunlar

- **`better-sqlite3` / `node-gyp` / `Could not find any Python installation`:** better-sqlite3 13.x N-API prebuild kullanır.
  `node scripts/postinstall-native.mjs` prebuild'in Electron'da yüklendiğini doğrular; `electron-builder.yml` içinde
  `npmRebuild: false` olduğundan paketlemede node-gyp çalışmaz. Prebuild'i bozmayın, `npm rebuild better-sqlite3`
  yerine `npm install` yeterlidir.
- **`npm audit` uyarıları:** geliştirme bağımlılıklarında (electron-builder/vite zinciri) görülebilir; çalışma zamanı
  paketine girmeyen dev bağımlılıklarıdır. Gerekmeden `npm audit fix --force` çalıştırmayın (Electron/Vite sürümlerini kırabilir).
- **PowerShell `npm.ps1 cannot be loaded` / execution policy:** `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`
  veya komutları `npm.cmd run ...` / `cmd` üzerinden çalıştırın.
- **SmartScreen "Bilinmeyen yayıncı":** paket imzasızdır; "Daha fazla bilgi → Yine de çalıştır" ile açılır.
- **Kurulumdan sonra eski sürüm açılıyor:** `%LOCALAPPDATA%\Programs\AutomationCenter` klasörünü ve açık
  `AutomationCenter.exe` süreçlerini kontrol edin.

## Yol Haritası (v1.1 — bilinçli olarak ertelendi)

v1.0 kapsamı dışında bırakılan, sonraki sürümde planlanan başlıklar:

- İçerik bazlı dosya toplama (dosya içeriğine göre sınıflandırma / düzenleme)
- OCR ile taranmış belgelerden metin çıkarma
- Playwright ile uçtan uca (E2E) test paketi
- Açık tema (şu an koyu tema varsayılan ve tek temadır)

## Güvenlik Notları

- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: false`.
- Renderer yalnızca `window.api` üzerinden IPC çağırır; `fs`/`require` erişimi yoktur.
- Kanal adları `src/shared/ipc.ts` içinde tek yerde tanımlıdır; preload yalnızca kanal açar.
- Her dosya işlemi `pathGuard.assertAllowed` ile doğrulanır; `C:\Windows`, `C:\Program Files*`, `C:\ProgramData` vb. yasaktır.
- Yıkıcı işlemlerde dry-run ön izleme zorunludur; yazmalar atomiktir (`.tmp` → `rename`).
