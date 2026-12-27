/**
 * Türkçe sözlük — kaynak dil. Yeni anahtarlar önce buraya eklenir; en.ts
 * `Record<I18nKey, string>` ile bağlandığı için eksik çeviri derleme hatası verir.
 * Metinler, çevrilmeden önceki arayüz metinleriyle birebir aynıdır.
 */
export const tr = {
  'app.name': 'Otomasyon Merkezi',

  'common.save': 'Kaydet',
  'common.saved': 'Ayar kaydedildi.',
  'common.cancel': 'İptal',

  'sidebar.navLabel': 'Ana menü',
  'sidebar.dashboard': 'Genel Bakış',
  'sidebar.files': 'Dosyalar',
  'sidebar.workspaces': 'Çalışma Alanları',
  'sidebar.pdf': 'PDF Araçları',
  'sidebar.automations': 'Otomasyonlar',
  'sidebar.history': 'İşlem Geçmişi',
  'sidebar.settings': 'Ayarlar',
  'sidebar.trashBadge': '${count} öğe çöp kutusunda',

  'routes.dashboard': 'Genel Bakış',
  'routes.files': 'Dosyalar',
  'routes.workspaces': 'Çalışma Alanları',
  'routes.pdf': 'PDF Araçları',
  'routes.automations': 'Otomasyonlar',
  'routes.history': 'İşlem Geçmişi',
  'routes.settings': 'Ayarlar',

  'dashboard.title': 'Hoş geldin',
  'dashboard.subtitle':
    'Kayıtlı otomasyonların, çalışma profillerin ve son işlemlerin tek bakışta özeti.',
  'dashboard.updatedAt': 'Son güncelleme: ${time}',
  'dashboard.refresh': 'Yenile',
  'dashboard.loading': 'Genel bakış yükleniyor…',
  'dashboard.error.title': 'Genel bakış yüklenemedi',
  'dashboard.error.unknown': 'Bilinmeyen hata',
  'dashboard.error.retry': 'Yeniden dene',
  'dashboard.refreshError.title': 'Veriler yenilenemedi',

  'dashboard.stats.aria': 'İstatistikler',
  'dashboard.stats.automations.label': 'Otomasyonlar',
  'dashboard.stats.automations.sub': 'Kayıtlı otomasyon (şablonlar hariç)',
  'dashboard.stats.profiles.label': 'Çalışma Profilleri',
  'dashboard.stats.profiles.sub': 'Hazır çalışma ortamı',
  'dashboard.stats.runs7.label': 'Son 7 Gün',
  'dashboard.stats.runs7.sub': '30 günde ${count} çalıştırma',
  'dashboard.stats.runs7.successRate': 'Başarı oranı (30g)',
  'dashboard.stats.trash.label': 'Çöp Kutusu',
  'dashboard.stats.trash.value': '${count} öğe',
  'dashboard.stats.trash.oldest': ' · en eski ${date}',
  'dashboard.stats.undo.label': 'Geri Alınabilir İşlem',
  'dashboard.stats.undo.subAvailable': "İşlem Geçmişi'nden geri alınabilir",
  'dashboard.stats.undo.subNone': 'Bekleyen geri alma yok',

  'dashboard.actions.run': 'Çalıştır',
  'dashboard.actions.launch': 'Başlat',

  'dashboard.status.success': 'Başarılı',
  'dashboard.status.failed': 'Başarısız',
  'dashboard.status.running': 'Çalışıyor',
  'dashboard.status.cancelled': 'İptal edildi',
  'dashboard.status.pending': 'Bekliyor',

  'dashboard.topAutomations.title': 'Sık Kullanılan Otomasyonlar',
  'dashboard.topAutomations.description': 'Son 30 günde en çok çalıştırılanlar',
  'dashboard.topAutomations.viewAll': 'Tüm otomasyonlar',
  'dashboard.topAutomations.emptyNone.title': 'Henüz otomasyon yok',
  'dashboard.topAutomations.emptyNone.description':
    'İlk otomasyonunuzu oluşturun; burada sık kullanılanlar listelensin.',
  'dashboard.topAutomations.emptyNone.action': "Otomasyonlar'a git",
  'dashboard.topAutomations.emptyRecent.title': 'Son 30 günde çalıştırılan otomasyon yok',
  'dashboard.topAutomations.emptyRecent.description':
    'Bir otomasyonu çalıştırdığınızda burada görünür.',
  'dashboard.topAutomations.rowMeta': 'Son 30 günde ${count} çalıştırma · Son: ${date}',
  'dashboard.topAutomations.unavailable': 'Bu otomasyon artık mevcut değil',
  'dashboard.topAutomations.running': 'Çalışıyor…',

  'dashboard.profiles.title': 'Çalışma Profilleri',
  'dashboard.profiles.description': 'Son 30 günde en çok başlatılanlar — tek tıkla başlat',
  'dashboard.profiles.viewAll': 'Tümü',
  'dashboard.profiles.emptyNone.title': 'Henüz çalışma profili yok',
  'dashboard.profiles.emptyNone.description':
    'Uygulama, klasör ve belgeleri tek tıkla açan bir profil oluşturun.',
  'dashboard.profiles.emptyNone.action': "Çalışma Alanları'na git",
  'dashboard.profiles.emptyRecent.title': 'Son 30 günde başlatılan profil yok',
  'dashboard.profiles.emptyRecent.description': 'Bir profili başlattığınızda burada görünür.',
  'dashboard.profiles.rowMeta': 'Son 30 günde ${count} başlatma · Son: ${date}',
  'dashboard.profiles.unavailable': 'Bu profil artık mevcut değil',
  'dashboard.profiles.launching': 'Başlatılıyor…',

  'dashboard.recentRuns.title': 'Son Çalıştırmalar',
  'dashboard.recentRuns.description': 'En son 10 otomasyon çalıştırması',
  'dashboard.recentRuns.viewAll': 'Tüm geçmiş',
  'dashboard.recentRuns.empty.title': 'Henüz çalıştırma yok',
  'dashboard.recentRuns.empty.description':
    'Bir otomasyon çalıştırdığınızda sonuçları burada listelenir.',
  'dashboard.recentRuns.empty.action': 'İlk otomasyonu oluştur',
  'dashboard.recentRuns.table.time': 'Zaman',
  'dashboard.recentRuns.table.automation': 'Otomasyon',
  'dashboard.recentRuns.table.status': 'Durum',
  'dashboard.recentRuns.table.duration': 'Süre',
  'dashboard.recentRuns.table.steps': 'Adım',

  'dashboard.runDialog.title': 'Otomasyonu çalıştır',
  'dashboard.runDialog.description':
    '“${name}” çalıştırılsın mı? Adımlar hemen uygulanmaya başlayacak.',
  'dashboard.ask.title': 'Otomasyon onayı gerekiyor',
  'dashboard.ask.message': 'Otomasyon devam etsin mi?',
  'dashboard.ask.confirm': 'Onayla',

  'dashboard.toast.itemMissing': '${name} artık mevcut değil. Liste yenilendi.',
  'dashboard.toast.automationFailedWith': '${name} çalıştırılamadı: ${error}',
  'dashboard.toast.automationSucceeded': '${name} başarıyla çalıştırıldı.',
  'dashboard.toast.automationCancelled': '${name} çalıştırması iptal edildi.',
  'dashboard.toast.automationFailedDetail': '${name} çalıştırması başarısız oldu${detail}',
  'dashboard.toast.automationFailedGeneric': '${name} çalıştırılamadı.',
  'dashboard.toast.profileFailedWith': '${name} başlatılamadı: ${error}',
  'dashboard.toast.profileStarted': '${name} başlatıldı (${count} adım).',
  'dashboard.toast.appMissingOne': '${names} uygulaması bulunamadı.',
  'dashboard.toast.appsMissingMany': '${names} uygulamaları bulunamadı.',
  'dashboard.toast.profileFailedDetail': '${name} başlatılamadı${detail}',
  'dashboard.toast.profileFailedGeneric': '${name} başlatılamadı.',

  'settings.title': 'Ayarlar',
  'settings.subtitle': 'Uygulama tercihlerini yönetin.',

  'settings.theme.title': 'Görünüm',
  'settings.theme.description':
    'Bu sürümde arayüz teması koyu olarak sabittir; açık tema ileride eklenebilir.',
  'settings.theme.label': 'Tema',
  'settings.theme.value': 'Koyu (sabit)',
  'settings.theme.hint': 'Koyu tema — bu sürümde sabit. Salt okunur bir göstergedir.',

  'settings.language.title': 'Dil / Language',
  'settings.language.description': 'Bu değişiklik anında uygulanır, yeniden başlatma gerekmez.',
  'settings.language.label': 'Arayüz dili',
  'settings.language.hint':
    'Seçilen dil Sidebar, Genel Bakış ve Ayarlar ekranlarına hemen uygulanır.',

  'settings.trash.title': 'Çöp Kutusu',
  'settings.trash.description':
    'Çöpteki öğeler saklama süresi dolunca uygulama açılışında otomatik temizlenir.',
  'settings.trash.retentionLabel': 'Saklama süresi (gün)',
  'settings.trash.hint':
    '1 ile 365 gün arasında bir değer girin. İlk değer 14 gündür. Değişiklik, sonraki otomatik temizleme (uygulama açılışı) çağrısında etkili olur.',

  'settings.log.title': 'Günlük Kaydı',
  'settings.log.description':
    'Ana sürecin günlük ayrıntı düzeyini belirler. Kaydettiğiniz anda etkili olur.',
  'settings.log.levelLabel': 'Günlük seviyesi',
  'settings.log.hint':
    'Değişiklik kaydedildiği anda ana süreç günlük seviyesine uygulanır; uygulamayı yeniden başlatmanız gerekmez. Varsayılan seviye: info.',
  'settings.log.saved': 'Ayar kaydedildi. Yeni seviye anında etkili.',
  'settings.log.levels.error': 'Hata (error) — yalnızca hatalar',
  'settings.log.levels.warn': 'Uyarı (warn) — uyarılar ve hatalar',
  'settings.log.levels.info': 'Bilgi (info) — varsayılan',
  'settings.log.levels.debug': 'Ayrıntılı (debug) — hata ayıklama'
} as const

export type I18nKey = keyof typeof tr
