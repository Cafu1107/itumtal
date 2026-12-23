# Değişiklik günlüğü

Bu projedeki önemli değişiklikler. Biçim [Keep a Changelog](https://keepachangelog.com/tr-TR/1.1.0/)'a dayanır, sürümler [anlamsal sürümleme](https://semver.org/lang/tr/) kullanır.

## [Yayımlanmamış]

## [1.2.0] - 2026-12-23

### KVKK
- Öğretmen başvurusunu takip sayfasından iptal edince adı, görevi, telefonu, e-postası, notu ve mesajlar hemen silinir. Okul, ilçe, öğrenci sayısı ve tarih yıllık rapor için kalır.
- Panelde "Kişisel verileri sil" düğmesi: öğretmen silme isterse ya da başvuruyla iş bittiyse.
- Her gece çalışan temizlik: ziyaretten (ya da ret/iptalden, sonuçlanmamış başvuruda son tercih edilen tarihten) 30 gün sonra kişisel veriler silinir; dönem bitiş tarihi ayarlıysa en geç onun ertesi günü.
- Panelde her başvurunun kişisel verilerinin hangi gün silineceği yazıyor.
- Excel/CSV dökümünde IP adresi sütunu yok.
- Aydınlatma metni kodla aynı şeyi söylüyor; Turnstile paragrafı yalnızca doğrulama açıkken görünüyor.

### Güvenlik
- İlk girişte şifre değiştirmek zorunlu: yöneticinin açtığı yeni hesaplar, sıfırlanan şifreler ve (bir kereye mahsus) mevcut yönetici hesabı.
- Yaygın şifreler (12345678, itumtal2026 …), tek karakter tekrarı ve kullanıcı adını içeren şifreler reddediliyor.

### Panel
- "Gün listesi yazdır": kapıdaki görevli için o günün ziyaretleri, imza sütunlu A4 sayfası.
- Ziyaretler sayfasında "İlçelere göre" dağılım.
- Takvim sayfasında "Takvime ekle (.ics)": yaklaşan ziyaretler telefon takvimine (kişisel veri yazılmadan).

### Erişilebilirlik
- axe-core taramasındaki tüm bulgular düzeltildi (kontrast, bölge etiketleri, geçersiz ARIA rolleri).

### Bakım
- wrangler 4.177; CI'da Worker paketleme ve internetsiz sürüm derlemesi; Dependabot.
- İnternetsiz sürüm kayıtlı veritabanına eksik migration'ları uyguluyor.

## [1.1.0] - 2026-10-06

### Eklenenler
- Ziyaret düzeni: gün, sıklık (her hafta … 4 haftada bir) ve başlangıç tarihi ayarları.
- Katılım teyidi: ziyaretten birkaç gün önce öğretmen takip bağlantısından kesin öğrenci sayısını bildirir.
- Hazır mesajlar (kabul, red, iptal, teyit hatırlatması): kopyala, WhatsApp, e-posta.
- Ziyaretler sayfası, Geldi / Gelmedi işareti ve yıllık Excel (yalnızca gelen okullar).
- "Nasıl gelirim?" toplu taşıma bağlantısı; 8 bilişim teknolojileri sınıfı.
- İnternetsiz tanıtım sürümü (ITU-MTAL-Tanitim.zip).
- GPL-3.0 lisansı.

### Güvenlik
- Tüm sayfalarda içerik güvenlik politikası (CSP); e-posta doğrulaması sıkılaştırıldı.

## [1.0.0] - 2026-10-04

### Eklenenler
- Tanıtım sitesi, ziyaret başvuru formu, başvuru takibi ve rehberlik paneli.
- Cloudflare Worker + D1 API, IP sınırları ve engelleme, Turnstile desteği.

[Yayımlanmamış]: https://github.com/cankaragoz11/itumtal/compare/v1.2.0...HEAD
[1.2.0]: https://github.com/cankaragoz11/itumtal/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/cankaragoz11/itumtal/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/cankaragoz11/itumtal/releases/tag/v1.0.0
