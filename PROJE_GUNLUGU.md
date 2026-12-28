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

---

## v1.0.1 — Türkçe / İngilizce arayüz (i18n) (27–28.12.2026)

**Hedef:** Arayüze anında uygulanan TR/EN dil desteği eklemek; mevcut Türkçe metinleri birebir korumak, kurulum
dilini registry üzerinden uygulamaya taşımak, şablon adım parametrelerini ve dosya adı varsayılanlarını dile göre
çözmek. Ana süreç hata mesajları, Zod şema mesajları, `Intl` biçimlendirmesi ve çalıştırma günlüğü motor mesajları
bilinçli olarak kapsam dışı bırakıldı (sonraki aşama).

### Aşama A — i18n altyapı + language ayarı + registry/installer hazırlığı (`d4b8437`)

- `src/shared/i18n/{tr.ts,en.ts,index.ts}`: `I18nKey` tipi, `t(key, params?, lang?)`, `${param}` yer tutucu çözümü;
  iki sözlük aynı anahtar kümesinde. `useTranslation()` kancası (`t`, `language`), Zustand `app-store` dili.
- `settings.language` (`'tr' | 'en'`, varsayılan `tr`); Ayarlar sayfasında dil kartı (seç + kaydet, yeniden başlatma
  yok, `settings:language-changed` olayı ile tüm arayüz anında güncellenir).
- `src/main/infra/installerLocale.ts`: açılış dili sırası `settings` → `HKCU\Software\AutomationCenter\InstallerLanguage`
  (`1055→tr`, `1033/2057→en`) → varsayılan `tr`; `main.log` satırı `[i18n] Dil ayarı belirlendi: <dil> (kaynak: ...)`.
- `electron-builder.yml`: `multiLanguageInstaller: true`, `installerLanguages: [en_US, tr_TR]`, `language: '2057'`;
  `build/installer.nsh`: `customInstall` ile `$LANGUAGE` registry'ye yazılır, `customUnInstall` anahtarı siler.
- Dashboard, Sidebar, AppLayout (rota başlıkları) ve Settings i18n'e taşındı; `i18n.test.ts`, `installerLocale.test.ts`
  ve settings testleri eklendi.

### Aşama B1 — Dosyalar modülü i18n + dil flash düzeltmesi (`1f4e524`)

- `features/files/*` (FilesPage, FileTable, FileFilterBar, RenameDialog, TransferDialog, PreviewView, AnalysisCard,
  DeepAnalysisCard, DuplicateResultsDialog, OperationReportCard, fileFormat) tamamen `t()` ile okunur.
- `preload` ilk dili `app:get-initial-language-sync` ile senkron okur; renderer ilk karesini doğru dille çizer
  (açılıştaki TR→EN flaşı kalktı). `filesI18n.test.ts` (TR karakter taraması) ve `preloadLanguage.test.ts` eklendi.

### Aşama B2 — PDF Araçları + Çalışma Alanları i18n + VersionBadge/Dialog (`e516667`)

- `features/pdf/*` (PdfPage, PdfToolsPage) ve `features/profiles/*` (ProfilesPage, ProfileEditor) i18n'e taşındı;
  VersionBadge ve ortak Dialog bileşenleri çevrildi. `pdfProfilesI18n.test.ts` eklendi.

### Aşama B3a — Otomasyonlar i18n + reload flash düzeltmesi (`2290868`)

- `features/automations/*` (AutomationsPage, AutomationEditor, StepList, StepCard, AddStepDialog, StepForm,
  ConditionBuilder, conditionModel, stepMeta) i18n'e taşındı; `automationsI18n.test.ts` eklendi.
- `src/main/infra/currentLanguage.ts` + `app:get-initial-language` senkron kanalı: reload/yeniden yüklemede preload
  eski argv değeri yerine güncel dili okur. `preloadLanguage.test.ts` genişletildi.
- Aşama sonu: **37 dosya / 364 test yeşil** (bu dalın başlangıç noktası).

### Aşama B3b — Geçmiş / Çöp Kutusu / Placeholder i18n + şablon parametreleri + ASCII varsayılanlar

**Yapılan değişiklikler**

- **`src/shared/i18n/{tr,en}.ts`** — yeni anahtarlar (+119; toplam **632 → 751** anahtar, tr = en):
  - `history.*` (80): başlık/alt başlık, sekmeler, aria etiketleri, filtreler, durumlar, çalıştırmalar/operasyonlar
    tabloları, undo ön izleme/onay/sonuç metinleri, yeniden çalıştırma, onay diyaloğu, detay diyaloğu, adım günlüğü,
    sayfalama.
  - `trash.*` (22): başlık, saklama bilgisi, süresi dolanları temizleme, seçim/geri yükleme/kalıcı silme, sonuçlar,
    yükleme/boş/tablo, meta eksik, kalıcı silme onayı.
  - `common.close` (1) + `common.placeholder.{notReady,underConstruction,soon}` (3).
  - `templates.<id>.steps.<stepId>.params.<field>` (6): `mergePdfs` (`outputPath` ×2), `dailyBackup` (`targetDir`,
    `outputPath`), `projectReady` (`title`, `message`).
  - `automations.addStep.defaults.{renameFile.pattern,mergePdf.outputPath,report.outputPath}` (3) ve
    `pdf.defaults.{prefix,pdfFileName,docxFileName,textFileName}` (4).
  - TR metinleri mevcut arayüzle birebir aynıdır (tipografik tırnaklar, `\n\n`, ters bölü ve `${}` parametreleri dahil).
- **`src/renderer/src/features/history/HistoryPage.tsx`** — tüm JSX ve mantık metinleri `t()` ile okunur; `Pagination`
  ve `StepDetails` kendi `useTranslation()` kancasını kullanır. `StatusBadge`, adım durumları, `formatDate` (`Intl`,
  `tr-TR`) ve süre birimleri kapsam dışı olarak değiştirilmedi.
- **`src/renderer/src/components/PlaceholderPage.tsx`** — `common.placeholder.*` anahtarları; `title`/`description`
  prop'ları korunur (şu an rotada kullanılmıyor; `PdfToolsPage` üzerinden erişilir).
- **`src/shared/automationTemplates.ts`** — `TEMPLATE_PARAM_KEYS` haritası, `templateParamKeys()`,
  `fromTemplate(templateKey, newId, language = 'tr')`: kopyanın adı/açıklaması ve çevrilebilir adım param'ları aktif
  dile çözülür; kaynak şablon tanımı (DB'ye seed edilen TR tanımlar) değişmez, kullanıcının sonraki düzenlemeleri
  serbest metindir. `AutomationsPage.fromTemplate` artık bu yardımcıyı çağırır.
- **`src/shared/automationStepDefaults.ts`** — `defaultStepParams` / `defaultStep`; `AddStepDialog` varsayılanları
  buradan gelir. EN: `file_{n}`, `${targetDir}\merged.pdf`, `${targetDir}\report.json`; TR: `dosya_{n}`,
  `${targetDir}\birlesik.pdf`, `${targetDir}\rapor.json` (diğer TR varsayılanlar değişmedi).
- **`src/renderer/src/features/pdf/PdfPage.tsx`** — önek ve çıktı adı varsayılanları `pdf.defaults.*` anahtarlarından:
  EN `part`, `output.pdf`, `document.docx`, `text.txt`; TR `bolum`, `cikti.pdf`, `belge.docx`, `metin.txt`.
- **Testler** — `historyTrashI18n.test.ts` (anahtar eşitliği, referanslar, kullanılmayan anahtar yok, TR/EN yer tutucu
  eşitliği, HistoryPage + PlaceholderPage TR karakter taraması), `templateParamsI18n.test.ts` (`fromTemplate('en')` →
  "Project ready" / `fromTemplate('tr')` → "Proje hazır", dosya adları, kaynak tanımın değişmemesi, anahtar biçimi),
  `asciiDefaultsI18n.test.ts` (EN/TR adım ve PDF varsayılanları, bileşenlerde sabit TR dosya adı kalmadığı);
  `automationsI18n.test.ts` paylaşılan iki dosyayı da tarayacak şekilde güncellendi (feature dosya sayısı 9 kaldı).

**Doğrulama**

- `npm run typecheck` yeşil, `npm run lint` 0 hata, `npm run build` yeşil (uyarı 0), `npm test` **40 dosya / 394 test yeşil**
  (önceki 37/364 + 3 yeni dosya / 30 yeni test).
- `npx electron-builder --win nsis --x64` → `release/AutomationCenter-1.0.1-setup.exe`
  (**156.905.791 bayt**, imzasız).

**Paketlenmiş uygulama CDP (win-unpacked, port 9340, izole `--user-data-dir`, 36/36 PASS)**

| Kontrol | Sonuç |
| --- | --- |
| `window.api` var; `require`/`process` yok; koyu tema (`html.dark`, `rgb(9, 9, 11)`) | PASS |
| 7 rota (`#/`, `#/files`, `#/workspaces`, `#/pdf`, `#/automations`, `#/history`, `#/settings`) + bilinmeyen rota → `#/` | PASS (7/7 + yönlendirme) |
| Ayarlar → English: h1 "Settings", `document.title` EN, `settings.get('language') = en` | PASS |
| EN History: başlık/sekmeler/filtreler, tablist aria-label "History sections", "No runs yet.", "No operations yet.", "Operation type" + placeholder "e.g. move, pdf_merge", Planned/Skipped | PASS |
| EN Trash: "Remove expired items now", "Trash is empty.", saklama bilgisi "(14 days)" | PASS |
| EN Automations: şablon adları (Merge PDFs, Daily Backup, Prepare a Software Project) | PASS |
| EN şablon kopyası: ad "Prepare a Software Project", adım özeti "Project ready" (TR "Proje hazır" yok) | PASS |
| EN Add step: Rename Files → "Pattern: file_{n}"; Merge PDFs → `${targetDir}\merged.pdf`; Create Report → `${targetDir}\report.json` | PASS |
| EN PDF Split: dosya adı öneki "part" | PASS |
| Ayarlar → Türkçe: h1 "Ayarlar", `document.title` TR, `settings.get('language') = tr` | PASS |
| TR History: başlık/sekmeler/filtreler birebir, aria-label "Geçmiş bölümleri", "Henüz çalıştırma yok.", "Henüz operasyon yok." | PASS |
| TR Trash: "Süresi Dolanları Şimdi Temizle", "Çöp Kutusu boş.", saklama bilgisi | PASS |
| TR Automations: şablon adları (PDF'leri Birleştir, Günlük Yedek, Yazılım Projesi Hazırla); şablon kopyası "Proje hazır" | PASS |
| TR Add step: "dosya_{n}", `${targetDir}\birlesik.pdf` korunur | PASS |
| TR PDF Ayır: dosya adı öneki "bolum" | PASS |
| `exceptionThrown` / `console.error` / `Log.entryAdded error` | 0 / 0 / 0 |

**NSIS installer smoke (kurulu exe, izole `--user-data-dir`)**

| Adım | Sonuç |
| --- | --- |
| `AutomationCenter-1.0.1-setup.exe /S` (temiz kurulum) | PASS (exit 0, `AutomationCenter 1.0.1`, `%LOCALAPPDATA%\Programs\AutomationCenter`, exe 1.0.1.0) |
| Registry `HKCU\Software\AutomationCenter\InstallerLanguage` | `1055` (Türkçe Windows arayüz dili; NSIS sessiz kurulumda dil penceresi göstermez) |
| Başlangıç Menüsü + masaüstü kısayolu (OneDrive Desktop) | PASS (ikisi de oluştu) |
| Kurulu uygulama CDP (port 9341, taze userData): 36/36 PASS; log `tr (kaynak: installer)` | PASS |
| Registry `1033` + taze userData → `en (kaynak: installer)`, `document.title` "Dashboard — AutomationCenter", h1 "Welcome" | PASS |
| Registry `2057` + taze userData → `en (kaynak: installer)`, EN arayüz | PASS |
| Registry `2057` + kayıtlı `settings.language = tr` → `tr (kaynak: settings)` (ayar öncelikli) | PASS |
| Registry yok + taze userData → `tr (kaynak: default)` | PASS |
| `Uninstall AutomationCenter.exe /S` | PASS (exit 0; kurulum dizini, kısayollar, Uninstall kaydı ve `HKCU\Software\AutomationCenter` silindi) |
| Kaldırma sonrası `%APPDATA%\automation-center\app.db` korundu (zaman damgası değişmedi) | PASS |
| Kaldırma sonrası tekrar `/S` kurulum → `InstallerLanguage = 1055`, kısayollar, `AutomationCenter 1.0.1`; kurulu uygulama `tr (kaynak: installer)` + CDP hızlı kontrol | PASS |
| Son temizlik: ikinci `Uninstall /S` sonrası kurulum/registry/kısayol yok, `app.db` korunuyor | PASS |

- Not: Bu makinenin Windows arayüz dili Türkçe olduğundan NSIS sessiz kurulumu her zaman `1055` yazar; `/LANG=1033`
  NSIS tarafından sessiz modda dikkate alınmaz. İngilizce Windows'un yazacağı `1033`/`2057` değerleri registry'ye
  doğrudan yazılarak kurulu uygulamanın ilk açılış zinciri (`installer → en`) doğrulandı; eşleme ayrıca birim testlidir.

### v1.0.1 açık notlar / kapsam dışı (ertelenen D maddeleri)

- Ana süreç hata/başarı mesajları ve Zod şema mesajları TR kalmaya devam ediyor (renderer'da göründükleri yerde
  çevrilmiyor).
- `Intl` tarih/sayı biçimlendirmesi (`HistoryPage.formatDate` `tr-TR`, süre birimleri `sn`/`dk`) ve çalıştırma günlüğü
  motor mesajları kapsam dışı; EN arayüzde bu alanlar TR formatında görünebilir.
- `PlaceholderPage` şu an rotada kullanılmıyor (yalnızca `PdfToolsPage` üzerinden); çevirisi ve testi mevcut.
- Kurulum paketi imzasız (SmartScreen uyarısı README'de); GitHub release yüklemesi kullanıcı tarafından yapılacak.
