# Drip & Ratio — Roadmap

> Durum: Tüm maddeler tamamlandı ve `main` dalına pushlandı.

## 1. Üst Navigasyon Kaymasını Giderme

- **Durum:** [x] Tamamlandı
- **Sorun:** Üst menüdeki sekme butonlarına basıldığında navigasyon kapsülü sağa-sola kayıyor, yerinde sabit durmuyor.
- **Kök Neden:**
  - `src/components/AppShell.tsx` üst barında `flex justify-between` kullanılması ve soldaki sayfa başlığının (`Brew` / `Calculator` / `Recipes` / `Log`) her sekmede farklı genişlikte olması.
  - Aktif/pasif sekme butonlarında `font-semibold` / `font-medium` değişiminin kapsül içi genişliği hafifçe oynatması.
  - Sekmeler arasında dikey scrollbar görünürlüğü değiştiğinde oluşan yatay kayma.
- **Planlanan Çözüm:**
  - `src/components/AppShell.tsx`: Masaüstü üst barını 3 kolonlu grid (`md:grid md:grid-cols-[1fr_auto_1fr] items-center`) yapısına alarak `<nav>` kapsülünü tam ortaya sabitleme (`justify-self-center`, sağ alan `justify-self-end`).
  - `src/components/AppShell.tsx`: Sekme butonlarında genişlik değiştirmeyen sabit font ağırlığı (`font-semibold`) kullanma.
  - `src/index.css`: `html` için `scrollbar-gutter: stable` ekleyerek scrollbar kaynaklı yatay sıçramayı önleme.
- **Etkilenecek Dosyalar:** `src/components/AppShell.tsx`, `src/index.css`

## 2. Mobil Demleme Ekranı Konumlandırması (Hiçbir Öğe Silinmeden)

- **Durum:** [x] Tamamlandı
- **Sorun:** Mobilde aktif demleme ekranında (`ActiveBrewSessionView`) 3D sahne çok yüksek (`310px`) kaldığı için ilk ekranda sadece 3D alan ve üstüne binen alt kontrol barı görünüyor; kronometre (`256px` daire) ve aktif dökme adımı tamamen ekran dışında (scroll altında) kalıyor.
- **Hedeflenen Mobil Sıralama (Hiçbir öğe silinmeyecek):**
  1. **Üst Seans Özeti** (mobilde daha kompakt dikey boşluk)
  2. **Kompakt 3D Sahne** (mobilde `~190px–200px`, sinema modunda yine tam ekran; masaüstünde mevcut yükseklik korunur)
  3. **Kronometre + Aktif Aşama Kartı Yan Yana / Tek Bakışta** (mobilde kronometre halkası kompakt boyuta çekilip aktif dökme adımı, hedef gram, kalan süre ve ilerleme çubuğu ile aynı ekranda görünür hale getirilecek; barista dokunsal ipucu hemen altında korunacak — böylece ilk açılışta **3D + Kronometre + Aktif Adım + Alt Kontrol Barı** kaydırmadan aynı anda görünecek)
  4. **Demleme Planı (Dökme Adımları)** listesi (mobilde daha sıkı dikey aralıkla birden fazla adım aynı anda görülebilecek)
  5. **Su Sıcaklığı & Öğütüm Kartları** en altta korunacak (alt sabit kontrol barı içeriği kapatmayacak şekilde alt boşluk korunacak)
- **Etkilenecek Dosyalar:** `src/components/ActiveBrewSessionView.tsx`, `src/components/BrewRitual3DCanvas.tsx`

## 3. Etiket Stüdyosu (Sticker) Temizliği ve Yazı Sığdırma İyileştirmeleri

- **Durum:** [x] Tamamlandı
- **Sorun:**
  - Etiketlerin içinde gereksiz sistem/format metinleri yer kaplıyor (`Drip & Ratio · Brew Record`, `1:1 PNG` / `1:1 JPG` / `· PNG`, `1:1 STAMP`).
  - Uzun kahve adı, menşei, tadım notu ve döküş özeti satırları tek satırda kesiliyor (`...`), taşıyor veya kart dışına itiliyor.
- **Planlanan Çözüm (Hem canlı önizleme hem 880×880 PNG/JPG Canvas çıktısı birebir senkron):**
  1. **Gereksiz metinlerin kaldırılması:**
     - **Roaster's Label:** Üstteki logo + `Drip & Ratio · Brew Record` satırı tamamen kaldırılacak; en üst satırda doğrudan kahve adı/menşei + sağda demleyici (`V60` vb.) ve puan rozetleri yer alacak.
     - **Tüm şablonlar (Roaster, Polaroid, Stamp):** `1:1 PNG`, `1:1 JPG`, `· PNG`, `PNG 1:1` gibi format/oran metinleri kart içinden tamamen kaldırılacak.
     - **Espresso Stamp:** Üstteki `1:1 STAMP` eki kaldırılacak (sadece demleyici adı + puan rozeti kalacak).
  2. **Kazanılan alanla yazı taşma/kesilme sorununu çözme:**
     - **Roaster's Label:** Kazanılan üst ve alt alan sayesinde tadım notları/alt alıntı tam genişlikte 2–3 satıra rahatça sarılacak; etiket rozetleri + alt not birbirini sıkıştırmayacak ve kart sınırından taşmayacak.
     - **Polaroid Journal:** Fotoğraf yüksekliği dengeli biçimde hafifçe azaltılarak (`~132px` önizleme / `~420px` canvas) başlık, tadım notları (2 satır sarma), döküş özeti ve alt oran/süre satırı kesilmeden sığdırılacak.
     - **Espresso Stamp:** `PNG 1:1` ve `1:1 STAMP` kalktığı için alt başlık tam genişlik kullanacak, tadım notları 2 satıra temiz şekilde sarılacak.
     - **Canvas export (`stickerCanvas.ts`):** Tek satır kesme (`truncateText`) yerine çok satırlı kelime sarma (`wrapCanvasText`) ve uzun başlıklar için dinamik punto küçültme eklenecek; böylece indirilen 880×880 PNG/JPG ile ekrandaki önizleme birebir tutarlı olacak.
- **Etkilenecek Dosyalar:** `src/components/StickerStudioModal.tsx`, `src/lib/stickerCanvas.ts`
