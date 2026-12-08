# Drip & Ratio — Geliştirme ve 3D Yol Haritası

Bu belge; uygulamaya eklenmesi planlanan yeni özellikleri ve Three.js (3D sahne) tarafında yapılacak geliştirmeleri özetler.

---

## 1. Uygulamaya Neler Eklenebilir?

Aşağıdaki öneriler *"Sorun ne? / Neyi çözüyor?"* penceresinden önceliklendirilmiştir:




### C. Çekirdek Paketi Stok & Otomatik Dinlenme Takibi
- **Sorun ne?** Çekirdek kartında "Kaç gün dinlendi" bilgisi sabit bir sayı olarak kalıyor ve paket açıldığında içinde kaç gram kaldığı takip edilmiyor.
- **Neyi çözüyor?** Kavrum tarihi ve paket gramajı (örneğin 250g) bir kez girilir; uygulama her gün dinlenme gününü otomatik sayar (*"Kavrumdan 11. gün — en tatlı dönem"*) ve her demleme bittiğinde kullanılan gramajı stoktan düşer.


## 2. Three.js (3D Sahne) Geliştirmeleri

Mevcut 3D sahne (`BrewRitual3DCanvas.tsx` + `brewModels.ts`) halihazırda çok güçlü bir temel kurmuş durumda (V60, Clever, French Press modelleri, tartı OLED ekranı, döküş animasyonu, buhar ve sinema modu). Bunun üzerine görsel olarak fark yaratan şu özellikler eklenebilir:

- **Gerçekçi Demleme Fiziği & Efektler:**
  - **Bloom Kabarması (Degassing):** İlk su temas ettiğinde kahve yatağının kubbe gibi kabarıp küçük CO₂ baloncukları çıkarması.



- **Ortam & Tema Uyumu:**
  - Akşam saati olduğunda 3D arka planın ve ışıkların sıcak akşam/kafe barı atmosferine geçmesi. Gündüz vakti daha hoş sabaha uygun bir ortamın olması.

- **Akıllı Performans Ölçekleme:**
  - Mobil veya düşük GPU'lu cihazlarda damla/buhar partikül sayısını ve gölge çözünürlüğünü otomatik düşürerek akıcılığı korumak.

---