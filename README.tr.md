# Drip & Ratio

[Türkçe](README.tr.md) · [English](README.md)

**Drip & Ratio**; React 19, TypeScript, Tailwind CSS v4 ve Three.js ile geliştirilmiş etkileşimli bir filtre kahve demleme rehberidir. Hassas oran hesaplayıcı, özelleştirilebilir döküş adımları, etkileşimli 3D demleme sahnesine sahip canlı zamanlayıcı, eller serbest sesli/sözlü uyarılar, kürasyonlu tarif ve tat teşhis rehberi, demleme günlüğü ve 1:1 defter sticker stüdyosunu tamamen tarayıcı üzerinde **Türkçe / İngilizce (`TR` / `EN`)** desteğiyle sunar.

![Drip & Ratio — Demleme Ana Ekranı](docs/screenshots/07-brew-home-tr.png)

---

## Özellikler

- **Demleme Ana Ekranı ve Çekirdek Profilleri**
  - Tek köken çekirdek profillerini (işlem yöntemi, varyete, kavrum seviyesi, dinlenme günü, tadım notaları ve özel fotoğraf) yönetin.
  - **Hario V60**, **Clever Coffee Dripper** ve **French Press** arasında geçiş yapın veya kendi oran, öğütüm, sıcaklık ve çıktı değerlerinizle özel demleyiciler ekleyin.
  - Fincan sayısına göre dozaj ölçekleyin, döküş özetini görüntüleyin, son yıldızlı demlemenizi tek dokunuşla tekrarlayın ve canlı seansı başlatın.
- **Hassas Oran Hesaplayıcı ve Döküş Sırası Düzenleyici**
  - Kahve dozu kaydırıcısı/artırıcısı ve hazır oranlar (`1:13.3`, `1:15.0`, `1:16.0`, `1:16.6` + özel oran) ile su tutulumunu (`2.1×` doz) ve net fincan çıktısını hesaplayın.
  - Yerleşik döküş şablonları: **Standart 3 Döküş**, **Tetsu Kasuya 4:6**, **Tek Kesintisiz Döküş**, **Hoffmann 5 Aşamalı Döküş**, **Önce Su / Önce Kahve** Clever ve French Press akışları ve **Hoffmann French Press**.
  - Sürükle-bırak adım sıralama, süre/yüzde düzenleme, tek tıkla %100 su dengeleme ve Önce Su / Önce Kahve sıralaması değiştirme.
- **Canlı Demleme Seansı ve Etkileşimli 3D Görselleştirici**
  - Canlı süre halkası, adım kilometre taşları ve simüle edilmiş dijital tartı okuması.
  - V60, Clever Dripper ve French Press ekipmanlarını; ibrikten döküş akışı, kahve ekleme, çalkalama/karıştırma, valf süzülmesi/piston basma, buhar ve 800 ml karaf doluluk ölçeklemesiyle prosedürel olarak çizen **Three.js 3D sahne** (yakınlaştırma/döndürme ve tam ekran Sinema modu dahil).
  - Eller serbest **Web Audio API** zil uyarıları (3-2-1 geri sayım ve aşama geçiş tonları) ile Türkçe/İngilizce **Web Speech API** sesli yönlendirmeler.
- **Tarifler, Günlük Barista Notları ve Tat Rehberi**
  - Özel döküş adımlarıyla yeni tarifler oluşturun, düzenleyin, yer imine ekleyin ve puanlayın.
  - Değişen **Günlük Barista Notları** ve ekşi, acı, sulu veya tıkanmış demlemeleri düzeltmeye yardımcı etkileşimli **Tat Ayar Rehberi**.
- **1:1 Defter Sticker Stüdyosu**
  - **Kavurmacı Etiketi**, **Polaroid Günlük** ve **Espresso Damgası** şablonlarıyla `880×880` çözünürlükte PNG veya JPG tarif kartları oluşturup indirin.
- **Demleme Günlüğü ve Yerel Veri Saklama**
  - Toplam demleme, ortalama puan ve favori demleyici istatistiklerini görün; manuel kayıt ekleyin, eski demlemeleri tekrar başlatın veya doğrudan kayıtlardan sticker çıktısı alın.
  - Tüm veriler tarayıcının `localStorage` alanında saklanır; `TR` / `EN` dil seçimi, `°C` / `°F` sıcaklık birimi, demo verisi sıfırlama ve `#admin` üzerinden erişilen gizli içerik yönetim paneli içerir.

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
- **Ses ve Dışa Aktarım:** Web Audio API prosedürel tonlar, Web Speech API sesli yönlendirme, HTML5 Canvas 2D (`880×880` PNG/JPG çıktı)
- **Testler:** `tsx` ile çalıştırılan Node.js yerleşik test koşucusu (`node:test`)

---

## Kurulum ve Çalıştırma

### Gereksinimler
- Node.js (v20+ önerilir) ve npm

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

# 29 birim testinin tamamını çalıştır
npm test

# Üretim (production) derlemesi al
npm run build

# Üretim derlemesini önizle
npm run preview
```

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
├── src/
│   ├── components/            # Sayfalar, modallar, PourSequenceEditor, 3D sahne
│   │   └── three/             # Prosedürel Three.js modelleri ve dokular
│   ├── data/                  # Başlangıç çekirdekleri, demleyiciler, tarifler ve notlar
│   ├── i18n/                  # Türkçe ve İngilizce çeviri sözlüğü
│   ├── lib/                   # Demleme matematiği, döküş akışları, ses uyarıları, görsel sıkıştırma ve testler
│   ├── types/                 # TypeScript veri tipleri
│   ├── App.tsx                # Ana durum yönetimi ve localStorage kalıcılığı
│   └── main.tsx               # Uygulama giriş noktası
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
└── wrangler.jsonc             # Cloudflare Workers Static Assets yapılandırması
```
