# AutomationCenter — Proje Günlüğü

## Önceki aşamalar (özet)

| Aşama | Özet | Commit |
| --- | --- | --- |
| 0-2 | İskelet, DB katmanı (SQLite + Drizzle + migration), güvenlik altyapısı (pathGuard, logger, atomik yazma) | `7133855` |
| 3-4 | Dosya yönetimi UI, yinelenen dosya tespiti, derin klasör analizi | `80df26c` |
| 5-7 | Çalışma profilleri, PDF araçları, otomasyon motoru çekirdeği ve adımları | `afc99ae` |
| 7-8 | Otomasyon motoru tamamı (15 adım, koşullar, şablonlar), koşul sistemi | `e4df50d` |
| 7-9 | Görsel otomasyon editörü, şablonlar | `a3b05dd` |
| 10 | İşlem geçmişi, geri alma (undo), çöp kutusu UI | `57d9c60` |
| 11 | Dashboard (Genel Bakış) + entegrasyon cilası; CDP 19/19 PASS | `85d2ce6` |
| 12 | Paketleme, sertleştirme, NSIS kurulum paketi (bu giriş) | — |

Test durumu (Aşama 11 sonu): 29 dosya / 315 test yeşil.

---

## Aşama 12 — Paketleme, sertleştirme ve NSIS kurulum paketi (27.12.2026)

**Hedef:** v1.0 kurulum paketini üretmek; `app.setName` tutarlılığı, `INEFFECTIVE_DYNAMIC_IMPORT`
temizliği, paketlenmiş uygulamanın gerçek CDP ile doğrulanması, NSIS smoke testi ve dokümantasyon cilası.

### Yapılan değişiklikler

- **`src/main/index.ts`**
  - `app.setName('automation-center')` modül yüklenirken, `app.whenReady()` ve herhangi bir `app.getPath` çağrısından
    önce eklendi.
  - Başlangıç günlüğüne `userData` yolu eklendi: `[app] Uygulama başlatıldı {"version":"1.0.0","userData":"..."}`.
- **`src/main/infra/logger.ts`**
  - `await import('electron-log/main')` ve `await import('./appPaths')` → statik `import log from 'electron-log/main'`
    ve `import { appPaths } from './appPaths'`.
  - `electron-log` yalnızca gerçek Electron ana sürecinde (`process.type === 'browser'`) bağlanır; Electron dışı
    ortamda erken dönüş ile konsol yedeği korunur. Davranış (5 MB dosya, `logLevel`, hata halinde konsol fallback) aynı.
  - **Kök neden:** `electron-log/main` ayrıca `src/main/ipc/settings.ipc.ts` içinde statik import edildiğinden çıktıda
    zaten `require("electron-log/main")` vardı; `logger.ts`'deki dinamik import chunk bölünmesi yapamadığı için
    Rolldown `INEFFECTIVE_DYNAMIC_IMPORT` uyarısı üretiyordu. `appPaths` da birden fazla modülde statik import
    edildiğinden `Promise.resolve().then(() => appPaths_exports)` şeklinde satır içine alınmıştı.
- **`src/main/infra/appPaths.ts`**
  - `resolveMigrationsDir(env?: Partial<MigrationDirEnv>)` olarak dışa açıldı (isteğe bağlı `isPackaged`, `resourcesPath`, `cwd`
    enjeksiyonu). Varsayılan davranış korunur: `app.isPackaged ? resourcesPath/drizzle : cwd/drizzle`.
- **Testler**
  - `src/main/__tests__/appPaths.test.ts` (3 test): paketli → `X/drizzle`, dev → `Y/drizzle`, varsayılan → `cwd/drizzle`.
  - `src/main/__tests__/logger.test.ts` (3 test): Electron yokken `initialize` güvenli + `console.log` yedeği, hata yığını
    biçimleme, geçersiz `setLevel` yok sayma.
- **`electron-builder.yml`**
  - `directories.output: release`; `files: out/** + package.json` (üretim node_modules otomatik eklenir).
  - `extraResources`: `drizzle → drizzle`, `resources/icon.ico → icon.ico`.
  - `asarUnpack`: `resources/**`, `**/node_modules/better-sqlite3/**/*.node`.
  - `extraMetadata.name: automation-center`; `npmRebuild: false` (N-API prebuild; node-gyp/Python gerekmez).
  - NSIS: `oneClick: false`, `perMachine: false`, `allowToChangeInstallationDirectory: true`,
    `artifactName: AutomationCenter-${version}-setup.${ext}`, `shortcutName: AutomationCenter`,
    `uninstallDisplayName: AutomationCenter`, `createDesktopShortcut: always`, `runAfterFinish: true`,
    `deleteAppDataOnUninstall: false`.
- **`resources/icon.ico`**: `build/icon.ico` kopyası (extraResources için).
- **`.gitignore`**: `release` eklendi (`dist`, `out` zaten vardı).
- **`README.md` / `AGENTS.md`**: güncel modül listesi, kurulum, paketleme, veri yolları, sorun giderme, v1.1 yol haritası,
  SmartScreen notu; AGENTS'ta Electron 44 + paketleme kuralları.

### Doğrulama

- **Kalite kapıları:** `typecheck` yeşil, `lint` yeşil, `test` **31 dosya / 321 test yeşil** (315 mevcut + 6 yeni),
  `build` yeşil ve **uyarı 0** (`INEFFECTIVE_DYNAMIC_IMPORT` kalktı; `out/main/index.js` içinde `await import(` yok).
- **Paketleme:** `npx electron-builder --win --dir --x64` ve `npx electron-builder --win nsis --x64` başarılı.
  - İlk denemede `@electron/rebuild` → `node-gyp` → "Could not find any Python installation" hatası alındı;
    `postinstall-native.mjs` prebuild doğrulamasına güvenilerek `npmRebuild: false` yapılandırıldı.
  - `release/AutomationCenter-1.0.0-setup.exe` — 156.960.395 bayt (~149,7 MB), imzasız (NotSigned).
- **app.setName / userData doğrulaması**
  - Dev (`npm run dev`): `userData = C:\Users\yay35\AppData\Roaming\automation-center`.
  - Paketli, varsayılan (`release/win-unpacked/AutomationCenter.exe`): `C:\Users\yay35\AppData\Roaming\automation-center`.
  - `--user-data-dir=<tmp>` override (paketli ve kurulu): `userData = <tmp>` (override geçerli; `logs/main.log`,
    `app.db` override dizininde oluştu).
- **Paketlenmiş uygulama CDP (port 9333, izole userData, gerçek `AutomationCenter.exe`):**

| Kontrol | Sonuç |
| --- | --- |
| Pencere + koyu tema (`html.dark`, `rgb(9, 9, 11)`) | PASS |
| Sidebar 7 öğe (Genel Bakış, Dosyalar, Çalışma Alanları, PDF Araçları, Otomasyonlar, İşlem Geçmişi, Ayarlar) | PASS |
| 7 rota açılışı (`#/`, `#/files`, `#/workspaces`, `#/pdf`, `#/automations`, `#/history`, `#/settings`) | PASS (7/7) |
| Bilinmeyen rota → `#/` yönlendirmesi | PASS |
| Renderer hataları (`exceptionThrown`, `Log.entryAdded error`, `console.error`) | 0 / 0 / 0 |
| `window.api` var; `window.require` / `window.process` yok | PASS |
| userData altında `app.db` + migration'lar (8 tablo + `__drizzle_migrations`, 4 açık indeks) | PASS |
| Dosyalar: `scanFolder` → `previewMove` → `move` (2/2 başarılı, dosyalar hedefte) | PASS |
| PDF: iki test PDF'si `merge` → 2 sayfa, `inspect` | PASS |
| Otomasyon: şablon kopya → kaydet → Ön İzle → Çalıştır (`scanFolder` + `report`, 2/2) | PASS |
| `automation_runs` / `automation_run_steps` kayıtları (DB'de doğrulandı) | PASS |
| History: `listRuns` 1 kayıt, `getRun` 2 adım (scanFolder, report) | PASS |
| Profil: kaydet → `check` (`ok:true`) → `run` (`openFolder`, started 1, failed 0) | PASS |
| Settings: `logLevel` `debug` yazıldı; `main.log` satırı ve runtime seviye etkisi (error'da warn bastırıldı, debug'da yazıldı) | PASS |
| Path guard: `C:\Windows`, `C:\Windows\System32`, `C:\Program Files` → "Yasak yola erişim reddedildi" | PASS |
| Dashboard: `automationCount 1`, `profileCount 1`, `runsLast7Days 1`, `successRate30Days 1` | PASS |
| `resources/drizzle` pakette (0000/0001 + meta) ve migration'lar uygulanmış | PASS |

- **NSIS installer smoke**

| Adım | Sonuç |
| --- | --- |
| `AutomationCenter-1.0.0-setup.exe /S` | PASS (exit 0, `%LOCALAPPDATA%\Programs\AutomationCenter`) |
| Başlangıç Menüsü kısayolu | PASS (`...\Start Menu\Programs\AutomationCenter.lnk` → kurulu exe) |
| Masaüstü kısayolu | PASS (`C:\Users\yay35\OneDrive\Desktop\AutomationCenter.lnk`; masaüstü OneDrive'a yönlendirilmiş) |
| Kaldırma kaydı (HKCU Uninstall, AutomationCenter 1.0.0) | PASS |
| Kurulu uygulama CDP (port 9335, `--user-data-dir=<tmp>`): 7 rota + 0 hata | PASS |
| `Uninstall AutomationCenter.exe /S` | PASS (exit 0) |
| Kurulum dizini + kısayollar + registry kaydı kaldırıldı | PASS |
| `%APPDATA%\automation-center` (app.db, logs) kaldırma sonrası korundu | PASS |

### Açık notlar / riskler

- Kurulum paketi imzasız → SmartScreen "Bilinmeyen yayıncı" uyarısı (README'de belgelendi).
- `asar` boyutu ~131 MB: `dependencies` altındaki renderer paketleri (react, lucide-react vb.) da pakete giriyor
  (electron-builder üretim bağımlılıklarını her durumda ekler). Çalışmayı etkilemez; ileride `devDependencies`'e
  taşınarak küçültülebilir (kapsam dışı bırakıldı).
- `npmRebuild: false` yalnızca N-API prebuild kullanan better-sqlite3 için güvenlidir; yeni native bağımlılık eklenirse
  yeniden değerlendirilmelidir.
- v1.1: içerik bazlı dosya toplama, OCR, Playwright E2E, açık tema bilinçli olarak ertelendi.

### Sonuç

**v1.0 HAZIR.** Tüm kabul kriterleri karşılandı; 321/321 test, 0 build uyarısı, CDP 7/7 rota + kritik akışlar PASS,
NSIS sessiz kurulum/kaldırma ve kullanıcı verisi koruma PASS.
