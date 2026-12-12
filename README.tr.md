# Drip & Ratio

[brew.kelesa.dev](https://brew.kelesa.dev/)

[Türkçe](README.tr.md) · [English](README.md)

**Drip & Ratio**; React 19, TypeScript, Tailwind CSS v4 ve Three.js ile geliştirilmiş etkileşimli bir filtre kahve demleme rehberidir. Hassas oran hesaplayıcı, özelleştirilebilir döküş adımları, etkileşimli 3D demleme sahnesine sahip canlı zamanlayıcı, eller serbest sesli/sözlü uyarılar, kürasyonlu tarif ve tat teşhis rehberi, demleme günlüğü ve 1:1 defter sticker stüdyosunu **Türkçe / İngilizce (`TR` / `EN`)** desteğiyle sunar. Veriler yerelde saklanır ve isteğe bağlı olarak bulutla eşitlenebilir.

![Drip & Ratio — Demleme Ana Ekranı](docs/screenshots/07-brew-home-tr.png)

---

## Özellikler

- **Demleme Ana Ekranı ve Çekirdek Profilleri**
  - Köken, işleme yöntemi, varyete, kavrum seviyesi, dinlenme süresi, tadım notları ve özel fotoğraf içeren çekirdek profillerini yönetin.
  - **Hario V60**, **Clever Coffee Dripper**, **French Press** veya özel bir demleyici kullanın. Her demleyici için tarif seçin, fincan sayısına göre miktarları ayarlayın, döküş adımlarını önizleyin ve kayıtlı demlemeleri tek tıkla tekrarlayın.
  - **Akıllı Demleme Öncesi Öneri**, seçili kahve ve yöntemle yaptığınız son gerçek demlemeye göre değirmen klik ayarı gerektirmeyen pratik öneriler sunar. Demo kayıtları değerlendirme dışı kalır.
- **Hassas Oran Hesaplayıcı ve Döküş Sırası Düzenleyici**
  - Kahve dozunu ve oranı ayarlayın, su tutulumunu ve net fincan çıktısını hesaplayın.
  - **10 hazır döküş şablonundan** birini seçin, adımları sürükleyip bırakın, süreleri ve su yüzdelerini düzenleyin, toplam suyu %100'e dengeleyin ve Önce Su ile Önce Kahve arasında geçiş yapın.
  - `add_ice`, `bypass_water` ve `serve_cup` adımlarıyla buz ekleyin, seyreltme suyu ilave edin ve fincana servis edin.
- **Canlı Demleme Seansı ve Etkileşimli 3D Görselleştirici**
  - Canlı süre halkasını, adım geçişlerini ve simüle edilen tartıyı takip edin. **Manuel Süzülme Onayı**, V60 ve Clever'da hedef süre geçince onay verene kadar süreyi `+sn` olarak sayar. Erken bitirirseniz geçen gerçek süre kaydedilir. French Press, hedef sürede hazır uyarısıyla otomatik tamamlanır.
  - Tekrar demlemede orijinal tarif süresi referans alınır. Gerçekleşen süre ayrı kaydedilir.
  - Prosedürel **Three.js** sahnesinde döküşü, karıştırmayı, süzülmeyi, pistonu, karaf veya fincandaki buzu, seyreltme suyunu, servisi ve buharı görün. Görünümü yörünge kontrolleriyle değiştirin veya Sinema moduna geçin.
  - Web Audio zil sesleri ve Türkçe/İngilizce Web Speech yönlendirmeleriyle adımları eller serbest takip edin. **Demleme Müziği** çevrimiçi parçalar çalar ve sesli yönlendirme ya da zil sırasında müziğin sesini otomatik kısar.
- **Akıllı Demleme Ayarı ve Demleme Günlüğü**
  - Demlemeyi **1–10** arasında puanlayın. **9+** puanlar vurgulanır. İsteğe bağlı **Tat** (Ekşi / Dengeli / Acı) ve **Yoğunluk** (Seyreltik / İdeal / Derişik) etiketlerini tek dokunuşla ekleyin.
  - **Gelişim Analizi**, her gerçek demlemeyi aynı kahve ve yöntemle yaptığınız önceki demlemeyle karşılaştırır. **9+** puan verdiğiniz bir demleme hedef süreden en az **20 saniye** önce veya sonra biterse gerçek zamanlamayı tek tıkla yeni bir özel tarif olarak kaydedebilirsiniz.
  - **Uygulama İçi Başarımlar** 13 iki dilli rozet içerir. Reçete Mühendisi, Sabah Ritüeli (üst üste üç gün), Gece Kuşu, Kişiselleştirme Ustası, Çıkartma Koleksiyoneri (10/50/100), Müdavim (10/50/100), Kıyaslama Manyağı, Çok Yönlü ve kilidi açılana kadar `???` görünen Sabırsız rozetlerini kazanın. Günlükte açılıp kapanabilen rozet vitrini, ilerleme çubukları ve rozet bildirimleri bulunur. Demo kayıtları rozetlere sayılmaz.
  - Toplam demleme sayısını, ortalama puanı ve favori demleyiciyi görün. Manuel kayıt ekleyin, önceki demlemeleri tekrarlayın ve günlük kartlarından sticker çıktısı alın.
- **Filtre Tarifleri, Barista Rehberleri ve 1:1 Defter Sticker Stüdyosu**
  - Tarifleri filtreleyin, yer imlerinize ekleyin, puanlayın ve özel döküş adımlarıyla oluşturup düzenleyin. **Günlük Barista Notları** ve etkileşimli **Tat Ayar Rehberi** ile demleme ayarlarınızı gözden geçirin.
  - Tarif ve günlük kayıtlarından kendi fotoğrafınız, köken bilgisi ve tadım notlarınızla `880×880` PNG veya JPG defter sticker'ları hazırlayın. Kavurmacı Etiketi, Polaroid Günlük ve Espresso Damgası şablonları arasından seçim yapın.
- **Kişisel Bilgi Gerektirmeyen Bulut Eşitleme ve Yerel Veri Saklama**
  - Veriler tarayıcıdaki `localStorage` alanında saklanır. İsteğe bağlı Cloudflare D1 Vault eşitlemesi, anonim bir `DRIP-...` anahtarıyla cihazlar arasında hesap açmadan çalışır. Başarımlar birleştirilirken en erken açılış tarihleri ve en yüksek sayaç değerleri korunur.
  - JSON yedeği dışa aktarın, `TR` / `EN` dilini veya `°C` / `°F` sıcaklık birimini değiştirin, demo verilerini sıfırlayın ve gizli `#admin` ipucu yöneticisini açın.

---

## Ekran Görüntüleri

| Canlı Demleme Seansı (3D Sahne) | Hassas Oran Hesaplayıcı |
| :---: | :---: |
| ![Canlı Demleme Seansı 3D](docs/screenshots/02-active-brew-3d.png) | ![Oran Hesaplayıcı](docs/screenshots/03-ratio-calculator.png) |

| Tarifler ve Barista Notları | 1:1 Tarif Sticker Stüdyosu |
| :---: | :---: |
| ![Filtre Tarifleri](docs/screenshots/04-recipes.png) | ![Sticker Stüdyosu](docs/screenshots/05-sticker-studio.png) |

| Demleme Günlüğü |
| :---: |
| ![Demleme Günlüğü](docs/screenshots/06-brew-log.png) |

---

## Teknoloji Yığını

- **Ön Yüz:** React 19, TypeScript, Vite 8
- **Stil ve Arayüz:** Tailwind CSS v4, Lucide React ikonları, Plus Jakarta Sans ve Space Grotesk yazı tipleri
- **3D Sahne:** Three.js (prosedürel 3D modeller, canvas dokuları, OrbitControls, RoomEnvironment)
- **Ses ve Dışa Aktarım:** Web Audio API prosedürel tonlar, Web Speech API sesli yönlendirme, otomatik ses kısma özellikli çevrimiçi Demleme Müziği, HTML5 Canvas 2D (`880×880` PNG/JPG çıktı)
- **Bulut Eşitleme ve Arka Uç:** Cloudflare Workers ve Cloudflare D1 (SQLite), `migrations/` dizinindeki SQL dosyaları
- **Testler:** Vitest, jsdom ve `node:sqlite`

---

## Kurulum ve Çalıştırma

### Gereksinimler
- Node.js 22.22.2+, 24.15+ veya 26+ ve npm

### Kurulum

```bash
git clone https://github.com/AbdullahKeles81/Coffee-Brewing-Guide.git
cd Coffee-Brewing-Guide
npm install
```

### Geliştirme ve Doğrulama Komutları

```bash
# Yerel geliştirme sunucusunu başlat (http://localhost:3000)
npm run dev

# TypeScript tip kontrolü
npm run lint

# Tüm Vitest testlerini çalıştır
npm test

# Üretim (production) derlemesi al
npm run build

# Üretim derlemesini önizle
npm run preview

# İsteğe bağlı yerel Worker ve D1 geliştirmesi
npm run db:migrate:local
npm run dev:api
```

D1 şemasının tek kaynağı `migrations/*.sql` dosyalarıdır. Yerelde ilk çalıştırmadan önce ve her yeni geçişte `npm run db:migrate:local` çalıştırın. Testler aynı dosyaları bellekteki boş bir SQLite veritabanına uygular. Wrangler bağlantıları değiştiğinde `npm run cf:typegen` ile tipleri yenileyin.

Uzaktaki veritabanında daha önce otomatik oluşturulan sütunlar varsa geçiş geçmişini mevcut şemayla karşılaştırın. Uygulanmış bir `ADD COLUMN` adımını yeniden çalıştırmayın. Yeni bir sürümü yayınlamadan önce eksik geçişleri uygulayın.

> **İpucu Yönetimi (`#admin`):** Tarayıcı adres çubuğunun sonuna `#admin` ekleyerek Türkçe/İngilizce Barista Notlarını ve Tat Rehberlerini düzenleyebileceğiniz gizli yönetim paneline ulaşabilirsiniz.

### Cloudflare Workers (Static Assets + GitHub Otomatik Yayın) ile Yayınlama

1. **Cloudflare Dashboard → Workers & Pages → Create → Import a repository** üzerinden GitHub reponuzu bağlayın.
2. **Build command** alanına `npm run build`, **Deploy command** alanına `npx wrangler deploy` yazın.
3. `main` dalına her push'ta `wrangler.jsonc` üzerinden SPA yönlendirme (`single-page-application`), güvenlik başlıkları (`public/_headers`) ve çevrimdışı PWA desteğiyle otomatik yayınlanır.

---

## Proje Yapısı

```text
Coffee-Brewing-Guide/
├── docs/screenshots/          # Dokümantasyonda kullanılan uygulama görüntüleri
├── public/                    # Statik ikonlar, PWA dosyaları, _headers ve optimize görseller
├── migrations/                # D1 SQL şema geçişleri
├── src/
│   ├── components/            # Sayfalar, modallar, PourSequenceEditor, 3D sahne
│   │   ├── AchievementToast.tsx
│   │   ├── AchievementsShowcase.tsx
│   │   ├── DialInBrewFeedback.tsx
│   │   └── three/             # Prosedürel Three.js modelleri ve dokular
│   ├── data/                  # Başlangıç çekirdekleri, demleyiciler, tarifler ve notlar
│   ├── i18n/                  # Türkçe ve İngilizce çeviri sözlüğü
│   ├── lib/                   # Demleme matematiği, döküş akışları, ses uyarıları, görsel sıkıştırma ve testler
│   │   ├── achievements.ts
│   │   ├── brewMusicPlayer.ts
│   │   ├── cloudSync.ts
│   │   ├── dialInAssistant.ts
│   │   └── recipeMigration.ts
│   ├── types/                 # TypeScript veri tipleri
│   ├── App.tsx                # Ana durum yönetimi ve localStorage kalıcılığı
│   └── main.tsx               # Uygulama giriş noktası
├── worker/                    # Vault API ve veri doğrulama
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
└── wrangler.jsonc             # Cloudflare Worker, statik dosyalar ve D1 bağlantısı
```
