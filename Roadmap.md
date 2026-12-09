# Drip & Ratio — Roadmap

## Planlanan Özellikler

  - [ ] **README (TR ve EN) Düzenlemesi**
  - `README.md` ve `README.tr.md` dosyalarının güncellenmesi (ana PC'ye geçince yapılacak).

## Alt Öncelikli Özellikler

### 1. Akıllı Asistan ve Dial-in Algoritması (Gerçekleşen Süre Yönetimi)

- [ ] **Süzülme Onayı (Drawdown Check)**
  - V60 ve Clever Dripper gibi süzülme gerektiren yöntemlerde hedef süre dolduğunda kronometrenin otomatik durmaması; sürenin `+sn` olarak akmaya devam edip kullanıcı manuel "Süzülme Bitti" onayı verene kadar gerçek toplam süreyi ölçmesi.
  - Erken bitirmelerde de (ör. hedef süreden önce bitirildiğinde) sürenin hedef süreye yuvarlanmadan gerçekleşen süre olarak kaydedilmesi.
  - French Press gibi süzülme gerektirmeyen yöntemlerde hedef süre dolunca hazır uyarısı verilmesi.
- [ ] **Doğruluğun Kaynağı (Source of Truth)**
  - Geçmiş bir kayıt (log) referans alınarak ("Tekrar Demle") veya aynı kahve + yöntemle yeni demleme başlatıldığında, hedef sürenin o günkü sapan/gerçekleşen süre değil, orijinal reçete süresi olarak baz alınması (log kayıtlarında hedef ve gerçekleşen sürenin ayrı tutulması).
- [ ] **Akıllı Hatırlatıcı (Pre-brew Prompt)**
  - Hem Günlük sekmesinden "Tekrar Demle (Replay)" denildiğinde hem de Ana Ekran'dan aynı kahve + yöntemle yeni demleme başlatılırken en son kayda bakılması.
  - Farklı değirmenlerde klik değerleri tutarsız olduğu için sayısal klik zorunluluğu olmadan, geçmiş süre sapması ve tat geri bildirimine göre sade yönlendirme gösterilmesi (ör. "+45 sn yavaş süzülme → öğütümü bir tık kalınlaştır" veya oran önerisi).
- [ ] **Genişletilmiş Puanlama ve Tat Etiketleri**
  - Log puanlama aralığının `1–10` olarak güncellenmesi (`9+` puan = Kusursuz / Çok İyi eşiği).
  - Log kaydetme ekranına tek dokunuşluk opsiyonel tat ve yoğunluk etiketlerinin eklenmesi (**Ekşi / Dengeli / Acı**, **Seyreltik / Derişik** vb.).
- [ ] **Gelişim (Delta) Analizi**
  - Yeni kayıt tamamlandığında bir önceki demleme verisiyle kıyas yapılarak hedefe/tatlı noktaya ne kadar yaklaşıldığının hesaplanması.
- [ ] **Edge Case Algoritması (Yeni Reçete Türetme)**
  - Süre hedeften belirgin şekilde sapsa bile kullanıcı `9+` puan (Kusursuz / Çok İyi) verdiyse; algoritmanın bunu hata saymayı bırakıp gerçekleşen süzülme sürelerini baz alarak bu profili yeni bir reçete olarak kaydetmeyi önermesi.

### 2. Uygulama İçi Başarım ve Rozet Sistemi

- [ ] **Rozet Altyapısı, Vitrin ve Senkronizasyon**
  - Ekstra veri girişi gerektirmeyen, doğrudan uygulama içi etkileşim ve cihaz saati üzerinden çalışan tetikleyiciler (hazır demo kayıtlar hariç).
  - Günlük (Brew Journal) sekmesinde kompakt bir **Rozetler** özeti/vitrini ve rozet açıldığında anlık bildirim (toast).
  - Kazanılan rozetlerin ve sayaçların mevcut Cloud Sync (Vault) üzerinden cihazlar arası senkronize edilmesi.
  - Gizli başarımların kilitliyken vitrinde `???` olarak gösterilmesi.
- [ ] **Reçete Mühendisi:** `PourSequenceEditor` üzerinden sıfırdan oluşturulan ilk özel tarifi kaydetme.
- [ ] **Sabah Ritüeli / Gece Kuşu:** Cihaz saatine göre sabah (`06:00–09:00`) peş peşe günlerde veya gece yarısı (`00:00–04:00`) demleme kaydı oluşturma.
- [ ] **Kişiselleştirme Ustası & Çıkartma Koleksiyoneri:** `StickerStudioModal` üzerinden ilk defa kendi fotoğrafını yükleyip özel çıkartma oluşturma; buna ek olarak toplam **10**, **50** ve **100** çıkartma indirme kademeleri.
- [ ] **Müdavim:** Uygulama içinde sırasıyla **10**, **50** ve **100** başarılı demleme kaydına (log) ulaşma.
- [ ] **Kıyaslama Manyağı:** Aynı gün içinde arka arkaya 3 farklı yöntem veya reçete ile kronometre çalıştırma.
- [ ] **Çok Yönlü:** Uygulamadaki 3 yöntemin (V60, Clever Dripper, French Press) üçüyle de en az 1 gerçek demleme kaydı oluşturma.
- [ ] **Sabırsız (Gizli Başarım):** Çiçeklenme (Bloom) adımı henüz bitmeden ekranı atlayıp bir sonraki döküşe geçme (kilitliyken `???` görünür).

---

## Audit Raporu

Uygulamanın geri kalanında tespit edilen mantıksal, algoritmik ve veri tutarlılığı bulguları:

- [x] **Manuel Demleme Kaydında Ondalıklı Su ve Süre Kaybı (Çözüldü)**
  - **Basit Açıklama:**
    - **Sorun ne?** Günlük (Log) sekmesinden elle yeni bir demleme kaydı eklerken su miktarına `266.6` yazıldığında uygulama küsuratı atıp `266` olarak kaydediyordu; ayrıca süreye `02:30` yazılsa bile arka planda hep `03:00` (180 sn) olarak saklanıyordu. Bu yüzden o kaydı açıp "Tekrar Demle" dediğinde kronometre `02:30` yerine `03:00` çalışıyordu.
    - **Neyi çözüyor?** Elle girilen kayıtların gerçek ondalıklı su miktarı ve gerçek süresiyle birebir saklanmasını sağlar.
  - **Teknik Açıklama:** `src/components/BrewLogView.tsx` içindeki `handleSubmit` fonksiyonunda (L64 ve L85) `parseInt(waterGrams, 10)` yerine `parseFloat`, sabit `durationSec: 180` yerine `parseDurationToSeconds(cleanDuration)` kullanılacak şekilde düzeltildi.

- [ ] **Özelleştirilmiş Tariflerde "Önce Su ↔ Önce Kahve" Değişiminde Adım Metinlerinin Çelişmesi (Orta)**
  - **Basit Açıklama:**
    - **Sorun ne?** Örneğin Clever veya French Press hazır tarifine buz ya da servis adımı ekleyip özelleştirdikten sonra sıralamayı "Önce Su"dan "Önce Kahve"ye çevirirsen, adımların sırası değişiyor ama adım başlıkları ve sesli komutları güncellenmiyor. Ekranda 1. adım kahve ekleme olmasına rağmen metinde hâlâ *"Suyun üzerine kahveyi dökün"* gibi çelişkili bir ifade kalabiliyor.
    - **Neyi çözüyor?** Sıra değiştirildiğinde hem adım sırasının hem de ekranda/sesli asistanda okunan cümlelerin birbiriyle tutarlı olmasını sağlar.
  - **Teknik Açıklama:** `src/lib/pourSequences.ts` içindeki `flipImmersionIngredientOrder` (L881–914), `sequence.isCustom === true` olduğunda `dose_coffee` ve `pour_water` adımlarının yerini değiştiriyor ancak `labelEn`, `labelTr`, `cueEn` ve `cueTr` alanlarını yeni sıraya göre yenilemiyor. Çözüm: Özel dizilerde yer değişimi sonrası `dose_coffee` ve `pour_water` metinlerinin yeni sıraya göre güncellenmesi.

- [ ] **Hedef Süre Çok Kısa Verildiğinde Son Adımın 1 Saniyeye Sıkışması (Düşük)**
  - **Basit Açıklama:**
    - **Sorun ne?** Çok adımlı bir tarifte toplam hedef süre adımların normal toplamından çok daha kısa seçilirse, her adıma en az 1 saniye verme kuralı yüzünden ilk adımlar süreyi tüketiyor ve son adım 1 saniyeye sıkışıp toplam süreyi biraz aşabiliyor. Sayaç yine tamamlanıyor ama son adım aşırı hızlı geçiyor.
    - **Neyi çözüyor?** Çok kısa hedef sürelerde adımlar arası süre dağılımının orantılı kalmasını ve son adımın ezilmemesini sağlar.
  - **Teknik Açıklama:** `src/lib/pourSequences.ts` içindeki `compileSequenceToMilestones` (L1014–1038) fonksiyonunda `shouldScale` aktifken önceki adımlardaki `Math.max(1, Math.round(...))` yuvarlamaları `targetTotal - cursorSec <= 0` durumuna yol açabiliyor ve son adım `Math.max(1, ...)` ile `targetTotal` değerini aşabiliyor (`createSessionConfig` L548 bunu `targetDurationSec`'i `endSec`'e çekerek telafi ediyor). Çözüm: Kalan süre bütçesini koruyan orantılı dağıtım (largest-remainder vb.).

- [ ] **Kronometreyi Duraklatıp Devam Ettirince Saniye Küsuratının Kaybolması & Eksik Ses Parametresi (Düşük)**
  - **Basit Açıklama:**
    - **Sorun ne?** Demleme sırasında kronometreyi duraklatıp tekrar başlattığında o saniyenin içindeki milisaniye küsuratı sıfırlanıyor; birkaç kez durdur-başlat yaparsan kronometre gerçek zamana göre birkaç saniye geride kalabiliyor. Ayrıca adım atlama/arka plandan dönüş anlarında sesli uyarı türü seçilirken döküş miktarı bilgisi gönderilmiyor.
    - **Neyi çözüyor?** Duraklat-devam et sırasında sürenin daha hassas korunmasını ve özel/eksik tipli adımlarda bile sesli uyarının doğru seçilmesini sağlar.
  - **Teknik Açıklama:** `src/components/ActiveBrewSessionView.tsx` içinde `handleTogglePlay` (L462–466) duraklatırken `Math.floor(...)` kullanıyor ve alt-saniye birikimini atıyor. Ek olarak L368 ve L544'teki `stageKindToCueKind(step.stageKind)` çağrıları `step.pourAmountGrams` ikinci argümanını geçirmiyor (`stageKind` tanımsız olduğunda fallback yanlış dönebilir).

- [ ] **Bulut Senkronizasyonunda Geçmiş Demleme Kayıtlarının Tarih Sırasının Bozulması (Düşük)**
  - **Basit Açıklama:**
    - **Sorun ne?** Eski demleme kayıtlarını yeni bir cihaza veya buluta (Vault) senkronize ettiğinde, sunucu bu kayıtları kahvenin demlendiği tarihe göre değil, buluta yüklendikleri ana göre sıralıyor. Bu yüzden başka cihazdan çekilen eski bir kayıt sanki az önce demlenmiş gibi listenin en üstünde çıkabiliyor.
    - **Neyi çözüyor?** Cihazlar arası eşitleme sonrası günlük kayıtlarının her zaman gerçek demlenme tarihine göre doğru sıralanmasını sağlar.
  - **Teknik Açıklama:** `worker/index.ts` içindeki `buildUpsertStatements` (L194) fonksiyonunda `brew_logs` tablosunun `created_at` sütununa `entry.brewedAt ?? now` yerine `now` bağlanıyor; `GET /api/sync` (L335) ise `ORDER BY created_at DESC` ile sorguluyor. Çözüm: `created_at` için `entry.brewedAt || now` kullanmak (veya `brewed_at` üzerinden sıralamak).

- [ ] **Worker Dosyasında Önceden Kalan TypeScript Tip Uyarısı (Düşük)**
  - **Basit Açıklama:**
    - **Sorun ne?** Uygulamanın ana ekranını etkilemeyen ancak arka uç (`worker`) kodunda geliştirici derleme kontrolü (`tsc`) çalıştırıldığında kırmızı hata veren küçük bir tip uyumsuzluğu bulunuyor.
    - **Neyi çözüyor?** Tüm projede `tsc --noEmit` kontrolünün sıfır hatayla geçmesini sağlar.
  - **Teknik Açıklama:** `worker/index.ts` L340'ta `results[0].results[0] as VaultRow | undefined` dönüşümü `Record<string, unknown>` ile `VaultRow` arasında doğrudan örtüşme olmadığı için `TS2352` hatası veriyor. Çözüm: `as unknown as VaultRow | undefined` şeklinde ara tip dönüşümü veya D1 sorgu generic tipi (`first<VaultRow>()`) kullanmak.

