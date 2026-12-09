# Drip & Ratio — Roadmap

## Planlanan Özellikler

- [ ] **Sürahiden Bardağa Dökme Adımı ve 3D Gösterimi**
  - Tarif/demleme adımlarına sürahiden servis bardağına dökme adımı eklenmesi.
  - Three.js 3D sahnesinde bu adıma gelindiğinde bardağın sahnede ortaya çıkması ve sürahiden bardağa döküş animasyonunun gösterilmesi.
- [ ] **Buzlu Kahve İçin Buz Ekleme Adımı ve 3D Animasyonu**
  - Sürahiye veya bardağa demleme öncesinde ya da sonrasında buz ekleme adımı ve 3D animasyonu.
  - Birden fazla buz ekleme adımı olduğunda (ör. sürahiye ve bardağa ayrı ayrı) her kapta buz bulunup bulunmadığının takip edilerek görsel bütünlüğün korunması.
- [ ] **Demleme Sonrası Sıcak Su Ekleme (Seyreltme / Bypass) Adımı**
  - Demleme sonrasında seyreltme amacıyla sürahiye veya bardağa sıcak su ekleme adımının desteklenmesi.

  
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
