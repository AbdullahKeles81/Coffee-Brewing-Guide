# Drip & Ratio — Geliştirme, Platform ve 3D Yol Haritası Planı

Bu belge; uygulamanın şu anki mevcut kod tabanı incelenerek **iOS Developer hesabı açmadan en mantıklı yayınlama yöntemini**, **eklenebilecek yeni özellikleri**, **mevcut kodda dikkat edilmesi gereken kritik noktaları** ve **Three.js (3D sahne) tarafında yapılabilecek geliştirmeleri** tartışmak için hazırlanmıştır.

---

## 1. Platform Stratejisi: iOS Developer Hesabı Olmadan En Mantıklı Yol Nedir?

Kısa cevap: **Progressive Web App (PWA) olarak Web App yayınlamak.**

iOS App Store için yıllık $99 developer ücreti, Mac/Xcode gereksinimi, sertifika ve inceleme süreçleriyle uğraşmaya hiç gerek yok. Modern bir **PWA**, özellikle filtre kahve demleme gibi günlük bir alışkanlık uygulamasında hem iPhone hem Android hem de masaüstünde **App Store'a çok yakın** bir deneyim verir.

### PWA (Web App) Neden Bu Uygulama İçin Çok Verimli?
- **Ana Ekrana Uygulama Gibi Kurulum:** iPhone'da Safari (*Paylaş → Ana Ekrana Ekle*) veya Android'de Chrome (*Uygulamayı Yükle*) ile telefonun ana ekranına kendi ikonuyla iner, açıldığında tarayıcı adres çubuğu olmadan **tam ekran** çalışır.
- **İnternetsiz (Offline) Çalışma:** Service Worker eklendiğinde mutfakta internet çekmese bile tüm tarifler, oran hesaplayıcı, sesli uyarılar ve 3D sahne sorunsuz çalışır.
- **Sıfır Onay / Sıfır Ücret:** Vercel, Cloudflare Pages veya Netlify'da tamamen ücretsiz yayınlanır; yapılan her iyileştirme kullanıcıya anında yansır.
- **Gerektiğinde Android APK Yolu Açık:** İleride Android'e özel (örneğin Bluetooth tartı) bir ihtiyaç doğarsa aynı React kodundan **Capacitor** ile doğrudan Android APK çıkarılabilir; yani yapılan iş boşa gitmez.

### Web App / PWA Yaparken Dikkat Edilecek Gerçek Kısıtlar ve Çözümleri

| Gerçek Hayattaki Sorun | Çözümü |
| :--- | :--- |
| **Demleme sırasında telefon ekranı kararır / kilitlenir** | **Screen Wake Lock API** eklenir (iOS 16.4+ ve Android Chrome destekler). "Demlemeyi Başlat"a basıldığı an ekran açık kalır. |
| **Başka uygulamaya geçilince sayaç kayabilir** | Şu anki saniye sayacı yerine gerçek saat farkı (`Date.now()`) tabanlı zamanlayıcıya geçilir; kullanıcı WhatsApp'a bakıp dönse bile süre saniyesi saniyesine doğru kalır. |
| **iOS Safari 7 gün açılmayan sitelerin verisini silebilir** | 1) Uygulama ana ekrana PWA olarak eklendiğinde iOS bu sınırı esnetir. 2) Tek tıkla **JSON Yedekle / Geri Yükle** özelliği eklenerek hiçbir veri riske atılmaz. |
| **Bluetooth Akıllı Tartı (Acaia, Felicita vb.)** | Android Chrome'da *Web Bluetooth* çalışır, iOS Safari'de Apple kısıtı vardır. Bu uygulama zaten manuel + rehberli zamanlayıcı üzerine kurulu olduğu için günlük kullanımda engel oluşturmaz. |

---

## 2. Uygulamaya Başka Neler Eklenebilir?

Aşağıdaki öneriler *"Sorun ne? / Neyi çözüyor?"* penceresinden önceliklendirilmiştir:

### A. Tek Tık Yedekleme & Link ile Tarif Paylaşımı
- **Sorun ne?** Şu an tüm çekirdekler, özel tarifler ve demleme günlüğü yalnızca o anki tarayıcının hafızasında (`localStorage`) duruyor. Telefondan bilgisayara geçerken veya tarayıcı önbelleği silindiğinde tüm kayıtlar kaybolabilir.
- **Neyi çözüyor?** Ayarlar menüsünden **"Yedeği İndir / Yükle (JSON)"** ile veriler güvene alınır. Ayrıca bir tarifin yanındaki "Paylaş" butonuna basınca tüm adımları içeren kısa bir link oluşur; arkadaşın linke tıkladığında tarif doğrudan kendi uygulamasına eklenir.

### B. Değirmen & Klik Hafızası (Grinder Click Tracker)
- **Sorun ne?** Uygulama şu an öğütüm boyutunu genel isimlerle ("Orta-İnce", "Kalın") gösteriyor. Oysa kahve severler evde *"Comandante 22 klik"*, *"Timemore C3 16 klik"* veya *"1Zpresso K-Ultra 6.5"* gibi kendi değirmen ayarlarını hatırlar.
- **Neyi çözüyor?** Kullanıcı kendi değirmenini bir kez seçer; her tarif ve demleme kaydında *"Bu kahveyi V60'ta 21 klikle demledim"* bilgisini saklar. Aynı çekirdeği 2 hafta sonra tekrar açtığında *"Kaç klikte tatlı olmuştu?"* diye aramaz.

### C. Çekirdek Paketi Stok & Otomatik Dinlenme Takibi
- **Sorun ne?** Çekirdek kartında "Kaç gün dinlendi" bilgisi sabit bir sayı olarak kalıyor ve paket açıldığında içinde kaç gram kaldığı takip edilmiyor.
- **Neyi çözüyor?** Kavrum tarihi ve paket gramajı (örneğin 250g) bir kez girilir; uygulama her gün dinlenme gününü otomatik sayar (*"Kavrumdan 11. gün — en tatlı dönem"*) ve her demleme bittiğinde kullanılan gramajı stoktan düşer.

### D. Hızlı Tat Geri Bildirimi ve Sonraki Fincan Önerisi
- **Sorun ne?** Demleme bitince puan ve serbest not yazılıyor; ama ertesi gün *"Dün biraz ekşi olmuştu, bugün neyi değiştirmeliyim?"* sorusuna doğrudan rehberlik etmiyor.
- **Neyi çözüyor?** Günlük kaydında tek dokunuşluk **"Ekşi / Sulu / Dengeli / Acı-Buruk"** etiketleri eklenir. Örneğin *"Ekşi"* seçilirse uygulama bir sonraki deneme için *"Öğütümü 1–2 klik incelt veya su sıcaklığını 95°C'ye çıkar"* diye somut öneri gösterir.

### E. Yeni Demleme Yöntemleri
- **Sorun ne?** Şu an Hario V60, Clever Dripper ve French Press yerleşik olarak geliyor; evde AeroPress, Chemex, Kalita Wave, Hario Switch veya Moka Pot kullananlar özel demleyici eklese bile yönteme özel hazır akış şablonu bulamıyor.
- **Neyi çözüyor?** **AeroPress** (Standart & Ters/Inverted), **Chemex**, **Kalita Wave (Düz Taban)** ve **Hario Switch (Hibrit)** yöntemleri kendi hazır döküş adımlarıyla eklenir.

### F. Karanlık Mod (Loş Sabah / Espresso Bar Teması)
- **Sorun ne?** Şu an uygulama tamamen açık krem/kağıt temasında (`#fcf9f4`). Sabah erken saatte loş mutfakta demleme yaparken ekran gözü yorabiliyor.
- **Neyi çözüyor?** Tek dokunuşla açılan **Sıcak Koyu Kahve (Dark)** tema ile göz yormadan ve OLED ekranda pil tasarrufu sağlayarak demleme yapılır.

### G. İsteğe Bağlı Bulut Senkronizasyonu (İleri Faz)
- **Sorun ne?** Hem telefonundan hem bilgisayarından aynı anda otomatik senkron veri görmek isteyen kullanıcılar olabilir.
- **Neyi çözüyor?** İlk fazda gerekmeden, ihtiyaç duyulursa ücretsiz katmanda Supabase/Firebase ile opsiyonel hesap girişi ve otomatik bulut senkronizasyonu eklenebilir.

---

## 3. Mevcut Kodda Nelere Dikkat Etmek Gerekir?

Kod tabanını satır satır incelediğimizde, gerçek kullanıcıya açmadan önce mutlaka ele alınması gereken 6 somut nokta tespit edildi:

1. **Zamanlayıcı Kayması & Ekran Kapanması (`ActiveBrewSessionView.tsx`):**
   - Şu an timer `setInterval(..., 1000)` ile her tikte `prev + 1` artırıyor. Mobil tarayıcı arka plana düştüğünde veya ekran kapandığında sayaç duruyor/gecikiyor. **Çözüm:** `startTimestamp` ve `pausedDuration` üzerinden gerçek saat farkıyla hesaplama + **Screen Wake Lock API**.
2. **Fotoğraf Yüklemede `localStorage` 5 MB Kotası (`CoffeeManagerModal.tsx`, `BrewHomeView.tsx`):**
   - Kullanıcı telefondan 4–5 MB'lık bir kahve paketi veya ekipman fotoğrafı yüklediğinde şu an ham `DataURL` olarak doğrudan `localStorage`'a yazılıyor. 1–2 fotoğrafta tarayıcı depolama kotası (`QuotaExceededError`) dolup yeni kayıtları sessizce engelleyebilir. **Çözüm:** Yüklenen görselleri `<canvas>` ile örneğin max `600×600` JPEG'e sıkıştırarak küçültmek (50–80 KB'a iner).
3. **Kullanılmayan Bağımlılıklar & İlk Açılış Ağırlığı (`package.json`, `BrewRitual3DCanvas.tsx`):**
   - `package.json` içinde şu an hiç kullanılmayan `@google/genai`, `express`, `dotenv`, `motion` paketleri duruyor; temizlenmesi kurulum ve build'i sadeleştirir.
   - Ayrıca Three.js kütüphanesi ana paketle birlikte yükleniyor; `BrewRitual3DCanvas` bileşenini `React.lazy()` ile yalnızca aktif demleme ekranına girildiğinde yüklemek ilk açılışı mobilde ciddi ölçüde hızlandırır.
4. **PWA Temelleri Henüz Yok (`index.html`, `vite.config.ts`):**
   - `manifest.webmanifest`, `apple-touch-icon` (180×180), 192/512 ikonlar ve `vite-plugin-pwa` (Service Worker) henüz projede yok; telefon ana ekranına uygulama gibi kurulum için bunlar şart.
5. **Mobil WebGL Pil & Performans Yönetimi (`BrewRitual3DCanvas.tsx`):**
   - Sürekli 60 FPS WebGL döngüsü eski telefonlarda ısınma ve pil tüketimi yapabilir. Sekme arka plana geçince animasyon durdurulmalı, ayrıca tek tıkla **"Hafif Mod (2D Sayaç)"** seçeneği sunulmalıdır.
6. **Mutfakta Tek El / Islak El Ergonomisi:**
   - Bir elde kaz boynu ibrik varken Duraklat/Devam Et ve Adım Geç butonlarının ekranın alt başparmak bölgesinde büyük ve kolay basılır olması gerekir.

---

## 4. Three.js (`3djs`) Tarafında Başka Neler Yapılabilir?

Mevcut 3D sahne (`BrewRitual3DCanvas.tsx` + `brewModels.ts`) halihazırda çok güçlü bir temel kurmuş durumda (V60, Clever, French Press modelleri, tartı OLED ekranı, döküş animasyonu, buhar ve sinema modu). Bunun üzerine görsel olarak fark yaratan şu özellikler eklenebilir:

- **Yeni 3D Ekipman Modelleri:**
  - **AeroPress:** Şeffaf silindir + kauçuk piston + ters/düz duruş animasyonu + basma hareketi.
  - **Chemex:** İkonik kum saati cam gövde + ahşap yaka ve deri ip detayı.
  - **Kalita Wave:** Dalgalı kağıt filtreli düz taban metal dripper.
- **Gerçekçi Demleme Fiziği & Efektler:**
  - **Bloom Kabarması (Degassing):** İlk su temas ettiğinde kahve yatağının kubbe gibi kabarıp küçük CO₂ baloncukları çıkarması.
  - **Dairesel Döküş İzleri & Islanma:** İbriğin spiral hareketine göre kuru açık kahve dokusunun koyu ıslak kahve yatağına dönüşmesi.
  - **Karıştırma / Çalkalama Animasyonu:** `swirl` adımında V60'ın dairesel çalkalanması ve sıvıda girdap; `stir` / `break_crust` adımında 3D kaşığın girip kabuğu kırması.
  - **Öğütüm Boyutuna Göre Yatak Dokusu:** Seçilen reçete *İnce*, *Orta* veya *Kalın* öğütüm ise `brewTextures.ts`'deki tanecik boyutunun dinamik değişmesi.
- **Tek Tık Kamera Açıları (Kamera Ön Ayarları):**
  - Kullanıcı parmağıyla çevirmek zorunda kalmadan 3 buton: **"Genel Görünüm"**, **"Üstten Kahve Yatağı"** (spiral döküşü görmek için), **"Yandan Su Seviyesi"** (ml çizgisini görmek için).
- **Ortam & Tema Uyumu:**
  - Karanlık mod açıldığında 3D arka planın ve ışıkların sıcak akşam/kafe barı atmosferine geçmesi.
- **Akıllı Performans Ölçekleme:**
  - Mobil veya düşük GPU'lu cihazlarda damla/buhar partikül sayısını ve gölge çözünürlüğünü otomatik düşürerek akıcılığı korumak.

---

## 5. Önerilen Uygulama Yol Haritası (Fazlar)

```mermaid
flowchart LR
    F1["Faz 1: PWA & Sağlam Temel<br/>(Manifest, Offline, Wake Lock,<br/>Date.now Timer, Görsel Sıkıştırma)"] --> F2["Faz 2: Günlük Barista Özellikleri<br/>(JSON Yedek, Değirmen Klik,<br/>Çekirdek Stok, Tat Geri Bildirimi)"]
    F2 --> F3["Faz 3: Yeni Ekipmanlar & 3D<br/>(AeroPress/Chemex, Karanlık Mod,<br/>3D Kamera Açıları & Bloom Fiziği)"]
```

- **Faz 1 — Web App / PWA'ya Hazırlık & Kritik Düzeltmeler (Tamamlandı ✅):**
  - Gemini/AI Studio artıkları, kullanılmayan paketler ve `bun.lock` temizlendi; `npm install` temiz hale getirildi.
  - `Date.now()` tabanlı gerçek saat zamanlayıcı, Screen Wake Lock API, yüklenen fotoğraflar için `<canvas>` sıkıştırma, 3D sahne `React.lazy()` + 2D Hafif Mod ve arka plan WebGL duraklatma eklendi.
  - PWA (`vite-plugin-pwa`, manifest, ikonlar, çevrimdışı Service Worker) ve **Cloudflare Workers Static Assets** (`wrangler.jsonc` + `public/_headers`, GitHub `main` otomatik yayın) yapılandırıldı.
- **Faz 2 — Pratik Kahve Özellikleri:** Değirmen klik hafızası, çekirdek stok/tazelik takibi, hızlı tat önerisi ve JSON/Link paylaşımı.
- **Faz 3 — Yeni Ekipmanlar, Tema & Gelişmiş Three.js:** AeroPress / Chemex / Kalita eklenmesi, Karanlık Mod ve 3D sahnede kamera açıları ile fizik efektleri.

---

## 6. Karar Verilecek Sorular (Tartışma Başlangıcı)

> [!IMPORTANT]
> İlerleyişi netleştirmek için aşağıdaki konularda fikrini bekliyorum:
> 1. **Canlı Test:** Uygulamayı şu an yerel geliştirme sunucusunda (`npm run dev`) başlatıp tarayıcıda açmamı ister misin?
> 2. **Öncelik Sırası:** Önce **Faz 1 (PWA + teknik sağlamlaştırma)** ile telefonuna kurulabilir hale getirip sonra mı yeni özelliklere geçelim, yoksa özellikle hemen istediğin bir özellik (ör. AeroPress, Karanlık Mod, Değirmen Klik) var mı?
> 3. **Yayınlama:** PWA hazır olduğunda GitHub repon üzerinden **Vercel** veya **Cloudflare Pages**'e tek tıkla ücretsiz deploy edecek şekilde ayarlayalım mı?
