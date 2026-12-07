import type { BrewTip } from '../types/brew.ts';

/**
 * Admin Content & Feature Configuration (Code-Managed)
 * ----------------------------------------------------
 * Edit brewing tips, guidance text, or future admin flags directly here.
 * The Admin UI is intentionally hidden from end users (`ENABLE_ADMIN_UI = false`),
 * while `AdminPanelView` remains wired in code (accessible via `#admin` if needed).
 */
export const ADMIN_CONFIG = {
  /** Set to true if you want to expose the Admin tab button in the top bar later */
  ENABLE_ADMIN_UI: false,
} as const;

export const ADMIN_CONTENT_TIPS: BrewTip[] = [
  // ===========================================================================
  // CALCULATOR · BARISTA NOTE
  // ===========================================================================
  {
    id: 'tip_calculator_advice',
    placement: 'calculator_advice',
    categoryEn: 'Temperature & Roast',
    categoryTr: 'Sıcaklık ve Kavrum',
    titleEn: 'Barista Note',
    titleTr: 'Barista Notu',
    bodyEn:
      'Dense light roasts open up cleanly at 93–96°C, while medium-dark or heavily processed naturals taste sweeter and less harsh at 88–91°C.',
    bodyTr:
      'Yoğun dokulu açık kavrum çekirdekler 93–96°C’de çiçeksi ve meyvemsi notalarını berrakça açar; orta-koyu kavrum veya anaerobik kahveler 88–91°C’de daha tatlı ve dengeli bir fincan sunar.',
    enabled: true,
    isBuiltIn: true,
    updatedAt: '2026-12-07',
  },

  // ===========================================================================
  // BREW HOME · POUR TECHNIQUE
  // ===========================================================================
  {
    id: 'tip_home_flow',
    placement: 'home_flow',
    categoryEn: 'Pour Physics',
    categoryTr: 'Döküş Fiziği',
    titleEn: 'Pour Technique',
    titleTr: 'Döküş Tekniği',
    bodyEn:
      'Keep the gooseneck spout close to the slurry so the stream stays smooth and unbroken—pouring from high up creates turbulence that pushes fines down and slows drawdown.',
    bodyTr:
      'Kaz boynu ibriğin ucunu kahve yatağına yakın ve sabit tutun. Yüksekten dökülen su damlacıklara ayrılarak ince tanecikleri dibe iter, bu da filtreyi tıkayıp süzülmeyi yavaşlatır.',
    enabled: true,
    isBuiltIn: true,
    updatedAt: '2026-12-07',
  },

  // ===========================================================================
  // RECIPES · DAILY BARISTA NOTES (12 Science-Backed Craft Notes)
  // ===========================================================================
  {
    id: 'tip_curator_thermal_mass',
    placement: 'recipes_curator',
    categoryEn: 'Thermal Stability',
    categoryTr: 'Isı Yönetimi',
    titleEn: 'Pre-Heat Your Brewer Thoroughly',
    titleTr: 'Demleyiciyi İyice Ön Isıtmadan Başlamayın',
    bodyEn:
      'A cold ceramic or glass V60 can strip 4–6°C from your slurry in seconds. Rinse the filter generously with hot water right before dosing to wash away paper taste and lock in extraction temperature.',
    bodyTr:
      'Soğuk bir seramik veya cam V60, demleme suyunun sıcaklığını saniyeler içinde 4–6°C düşürebilir. Kahveyi eklemeden hemen önce kağıt filtreyi bol sıcak suyla ıslatın; hem kağıt kokusunu giderin hem de demleme ısısını koruyun.',
    enabled: true,
    isBuiltIn: true,
    updatedAt: '2026-12-07',
  },
  {
    id: 'tip_curator_water_chemistry',
    placement: 'recipes_curator',
    categoryEn: 'Water Chemistry',
    categoryTr: 'Su Kimyası',
    titleEn: 'Soft Water Unlocks Fruit & Floral Acidity',
    titleTr: 'Dengeli Mineral Yapısı Asiditeyi Parlatır',
    bodyEn:
      'Coffee is 98.5% water. High-bicarbonate tap water neutralizes sparkling fruit acids and leaves Ethiopian or Kenyan light roasts tasting flat. Aim for soft, low-alkalinity water (~40 ppm buffer) with moderate magnesium.',
    bodyTr:
      'Filtre kahvenin %98,5’i sudur. Bikarbonat (alkalinite) oranı yüksek sert musluk suları, Etiyopya ve Kenya gibi açık kavrum kahvelerin canlı meyvemsi asiditesini söndürür. Düşük alkaliniteli (~40 ppm), magnezyum dengeli yumuşak su tercih edin.',
    enabled: true,
    isBuiltIn: true,
    updatedAt: '2026-12-07',
  },
  {
    id: 'tip_curator_degassing',
    placement: 'recipes_curator',
    categoryEn: 'Resting & CO₂',
    categoryTr: 'Dinlenme ve Gaz Salınımı',
    titleEn: 'Respect the Light-Roast Resting Window',
    titleTr: 'Açık Kavrumlarda Dinlenme Süresine Sabredin',
    bodyEn:
      'Dense light roasts trap CO₂ for weeks. Brewing 2–3 days off-roast causes violent bubbling that repels water and tastes sharp or carbonic. Peak sweetness usually arrives at days 10–21; if brewing early, use a 3× bloom and swirl gently.',
    bodyTr:
      'Yüksek rakımlı açık kavrum çekirdekler karbondioksit (CO₂) gazını uzun süre tutar. Kavrumdan 2–3 gün sonra demlendiğinde aşırı kabarma suyu iter ve keskin tatlar çıkarır. En tatlı denge genelde 10–21. günlerde yakalanır; erken demliyorsanız 3 katı suyla ön demleme yapıp nazikçe çalkalayın.',
    enabled: true,
    isBuiltIn: true,
    updatedAt: '2026-12-07',
  },
  {
    id: 'tip_curator_laminar_flow',
    placement: 'recipes_curator',
    categoryEn: 'Pour Physics',
    categoryTr: 'Döküş Fiziği',
    titleEn: 'Low, Unbroken Stream Prevents Clogging',
    titleTr: 'Yakından ve Kesintisiz Akış Tıkanmayı Önler',
    bodyEn:
      'Lowering your gooseneck kettle until the stream stays smooth and glassy (laminar) reduces deep bed turbulence. High pours break into droplets that excavate channels and drive fine particles straight into the filter pores.',
    bodyTr:
      'İbriği kahve yatağına yaklaştırıp su akışını pürüzsüz ve kesintisiz (laminar) tutmak gereksiz türbülansı azaltır. Yüksekten dökülen su damlacıklara bölünerek yatakta çukur açar ve ince tozları filtre gözeneklerine yapıştırır.',
    enabled: true,
    isBuiltIn: true,
    updatedAt: '2026-12-07',
  },
  {
    id: 'tip_curator_rao_spin',
    placement: 'recipes_curator',
    categoryEn: 'Bed Geometry',
    categoryTr: 'Kahve Yatağı',
    titleEn: 'Finish With One Gentle Bed-Flattening Swirl',
    titleTr: 'Son Döküşte Tek Bir Nazik Çalkalama Yapın',
    bodyEn:
      'Right after your final V60 pour, give the dripper one calm circular swirl. It washes stranded grounds off the paper walls and levels the bed so water passes through an even depth of coffee.',
    bodyTr:
      'V60’ta son döküşünüz biter bitmez demleyiciyi tek bir sakin dairesel hareketle çalkalayın. Bu hareket kağıt duvarında kalan kahve tanelerini aşağı indirir ve suyun eşit kalınlıkta düz bir yataktan süzülmesini sağlar.',
    enabled: true,
    isBuiltIn: true,
    updatedAt: '2026-12-07',
  },
  {
    id: 'tip_curator_clever_water_first',
    placement: 'recipes_curator',
    categoryEn: 'Clever Dripper',
    categoryTr: 'Clever Dripper',
    titleEn: 'Water-First Clever Cuts Drawdown Stalls',
    titleTr: 'Clever’da Önce Su Eklemek Tıkanmayı Engeller',
    bodyEn:
      'Adding hot water before coffee in a Clever Dripper prevents dense fines from packing tightly into the bottom of the paper filter. You get the same full-immersion sweetness with a noticeably faster, cleaner release.',
    bodyTr:
      'Clever Dripper’da kahveden önce sıcak suyu eklemek, ince öğütülmüş parçacıkların filtrenin tabanına sıkışmasını önler. Tam daldırmanın şurupsu tatlılığını korurken valf açıldığında çok daha hızlı ve temiz bir süzülme elde edersiniz.',
    enabled: true,
    isBuiltIn: true,
    updatedAt: '2026-12-07',
  },
  {
    id: 'tip_curator_frenchpress_clarity',
    placement: 'recipes_curator',
    categoryEn: 'French Press',
    categoryTr: 'French Press',
    titleEn: 'Don’t Plunge All the Way Down',
    titleTr: 'Pistonu Dibine Kadar Bastırmayın',
    bodyEn:
      'For a silky, silt-free French Press: steep 4 minutes, gently break the crust, skim the floating foam with two spoons, wait 3–4 minutes for grit to settle, and rest the mesh filter just at the liquid surface before pouring slowly.',
    bodyTr:
      'Telvesiz ve ipeksi bir French Press için 4 dakika demleyin, üst kabuğu nazikçe kırıp köpüğü iki kaşıkla alın ve ince telvenin dibe çökmesi için 3–4 dakika daha bekleyin. Metal filtreyi yalnızca sıvı yüzeyinde tutup yavaşça servis edin.',
    enabled: true,
    isBuiltIn: true,
    updatedAt: '2026-12-07',
  },
  {
    id: 'tip_curator_kasuya_46',
    placement: 'recipes_curator',
    categoryEn: 'V60 · 4:6 Method',
    categoryTr: 'V60 · 4:6 Yöntemi',
    titleEn: 'Steering Sweetness vs. Acidity in 4:6',
    titleTr: '4:6 Yönteminde Tatlılık ve Asidite Dengesi',
    bodyEn:
      'In Tetsu Kasuya’s 4:6 method, the first 40% of water shapes flavor balance: make the first pour smaller than the second (e.g., 50g then 70g) for a sweeter cup, or larger (70g then 50g) for brighter acidity.',
    bodyTr:
      'Tetsu Kasuya’nın 4:6 tekniğinde toplam suyun ilk %40’ı tat profilini belirler: İlk döküşü ikinciden küçük tutarsanız (örneğin 50 g + 70 g) daha tatlı, büyük tutarsanız (70 g + 50 g) daha parlak ve canlı asiditeli bir fincan alırsınız.',
    enabled: true,
    isBuiltIn: true,
    updatedAt: '2026-12-07',
  },
  {
    id: 'tip_curator_one_variable',
    placement: 'recipes_curator',
    categoryEn: 'Dial-In Discipline',
    categoryTr: 'Reçete Disiplini',
    titleEn: 'Change Only One Variable Per Brew',
    titleTr: 'Her Demlemede Yalnızca Tek Değişkeni Oynatın',
    bodyEn:
      'When dialing in a new bag, keep dose, ratio, and water temperature locked and adjust only your grind setting first. Changing grind and temperature together makes it impossible to know which tweak fixed the cup.',
    bodyTr:
      'Yeni bir kahve paketini ayarlarken doz, oran ve su sıcaklığını sabit tutun; ilk olarak yalnızca öğütüm kalınlığıyla oynayın. Aynı anda birden fazla değişkeni değiştirmek fincandaki iyileşmenin kaynağını gizler.',
    enabled: true,
    isBuiltIn: true,
    updatedAt: '2026-12-07',
  },
  {
    id: 'tip_curator_roast_density',
    placement: 'recipes_curator',
    categoryEn: 'Extraction Science',
    categoryTr: 'Ekstraksiyon Bilimi',
    titleEn: 'Match Water Temp to Roast Porosity',
    titleTr: 'Su Sıcaklığını Kavrum Gözenekliliğine Göre Seçin',
    bodyEn:
      'High-elevation washed light roasts are dense and harder to extract, so 94–98°C unlocks their floral aromatics cleanly. Medium-dark or anaerobic naturals are far more porous and shine at 88–91°C without bitter edges.',
    bodyTr:
      'Yüksek irtifalı yıkanmış açık kavrumlar yoğun yapılıdır ve 94–98°C suyla çiçeksi aromalarını rahatça verir. Orta-koyu kavrumlar ve anaerobik natürel kahveler ise çok hızlı çözünür; 88–91°C sıcaklık acılaşmayı önleyip tatlılığı öne çıkarır.',
    enabled: true,
    isBuiltIn: true,
    updatedAt: '2026-12-07',
  },
  {
    id: 'tip_curator_bloom_saturation',
    placement: 'recipes_curator',
    categoryEn: 'Bloom Mastery',
    categoryTr: 'Ön Demleme',
    titleEn: 'Wet Every Ground Within the First 10 Seconds',
    titleTr: 'İlk 10 Saniyede Tüm Kahveyi Eşit Islatın',
    bodyEn:
      'Dry clumps left behind during the bloom stay under-extracted for the entire brew. Pour 2.5× to 3× your coffee weight briskly, swirl gently until no dry spots remain, and let CO₂ escape for 35–45 seconds.',
    bodyTr:
      'Ön demleme sırasında ıslanmayan kuru topaklar tüm demleme boyunca eksik çözünür. Kahve ağırlığınızın 2,5–3 katı suyu seri şekilde döküp nazikçe çalkalayın; kuru nokta kalmadığından emin olup 35–45 saniye gaz çıkışını bekleyin.',
    enabled: true,
    isBuiltIn: true,
    updatedAt: '2026-12-07',
  },
  {
    id: 'tip_curator_let_it_cool',
    placement: 'recipes_curator',
    categoryEn: 'Sensory Tasting',
    categoryTr: 'Tadım Sanatı',
    titleEn: 'Taste Again as the Cup Cools',
    titleTr: 'Kahve Ilıdıkça Tekrar Tadın',
    bodyEn:
      'Human taste buds mute sweetness and subtle acidity above 70°C. Swirl your server to homogenize the brew and evaluate flavor balance around 55–62°C—that is where stone fruit, jasmine, and cane sugar truly emerge.',
    bodyTr:
      'İnsan damağı 70°C’nin üzerindeki sıcaklıklarda tatlılığı ve ince asiditeyi tam algılayamaz. Demleme bitince sürahiyi nazikçe çalkalayıp fincanı 55–62°C aralığında tadın; şeftali, yasemin ve şeker kamışı notaları asıl bu sıcaklıkta belirginleşir.',
    enabled: true,
    isBuiltIn: true,
    updatedAt: '2026-12-07',
  },

  // ===========================================================================
  // RECIPES · DIAL-IN TASTE GUIDE (10 Coffee Compass–Aligned Diagnostic Cards)
  // ===========================================================================
  {
    id: 'tip_taste_sour',
    placement: 'recipes_taste',
    categoryEn: 'Under-Extracted',
    categoryTr: 'Eksik Ekstraksiyon',
    titleEn: 'Sour, Sharp or Salty',
    titleTr: 'Ekşi, Keskin veya Tuzlu',
    bodyEn:
      'Organic acids dissolve first while sugars need more energy and time. If the cup hits sharp, puckering, or lacking sweetness, water moved through too fast or without enough thermal energy.',
    bodyTr:
      'Kahvedeki organik asitler ilk çözünür, tatlı bileşenler ise daha fazla zaman ve enerji ister. Fincan keskin, yüz buruşturan bir ekşilikteyse ve tatlılık eksikse kahve yeterince çözünmemiştir.',
    actionEn: 'Grind 2–3 clicks finer · Raise water +2°C · Extend bloom to 45s',
    actionTr: 'Öğütümü 2–3 klik inceltin · Suyu +2°C artırın · Ön demlemeyi 45 sn’ye uzatın',
    enabled: true,
    isBuiltIn: true,
    updatedAt: '2026-12-07',
  },
  {
    id: 'tip_taste_bitter',
    placement: 'recipes_taste',
    categoryEn: 'Over-Extracted',
    categoryTr: 'Aşırı Ekstraksiyon',
    titleEn: 'Bitter, Harsh or Woody',
    titleTr: 'Acı, Sert veya Odunsu',
    bodyEn:
      'Too many late-stage plant compounds were pulled out of the grounds. Expect heavy roasty bitterness that lingers unpleasantly on the back of the tongue and masks delicate origin character.',
    bodyTr:
      'Kahveden geç aşamada çözünen ağır ve acı bileşenler gereğinden fazla suya geçmiştir. Dilin gerisinde kalan kavruk ve sert bir acılık, çekirdeğin ince aromalarını bastırır.',
    actionEn: 'Grind 2–3 clicks coarser · Lower water 2–3°C · Reduce extra swirling',
    actionTr: 'Öğütümü 2–3 klik kalınlaştırın · Suyu 2–3°C düşürün · Fazla çalkalamayı azaltın',
    enabled: true,
    isBuiltIn: true,
    updatedAt: '2026-12-07',
  },
  {
    id: 'tip_taste_astringent',
    placement: 'recipes_taste',
    categoryEn: 'Channeling',
    categoryTr: 'Kanallanma',
    titleEn: 'Dry, Chalky or Astringent',
    titleTr: 'Kuru, Tebeşirsi veya Buruk',
    bodyEn:
      'A drying, sandpaper-like sensation on your cheeks and tongue—like over-steeped black tea—usually points to localized channeling rather than overall over-extraction. Fast streams tear pockets through the bed.',
    bodyTr:
      'Yanaklarda ve dilde aşırı demlenmiş siyah çay gibi kuruluk ve büzüşme hissi bırakıyorsa sebep genelde kanallanmadır. Hızlı veya yüksek döküş yatakta delik açarak belirli bölgeleri aşırı çözer.',
    actionEn: 'Pour closer & slower · Level dry bed · Grind 1–2 clicks coarser',
    actionTr: 'Daha alçaktan ve yavaş dökün · Kuru yatağı düzleyin · Öğütümü 1–2 klik kalınlaştırın',
    enabled: true,
    isBuiltIn: true,
    updatedAt: '2026-12-07',
  },
  {
    id: 'tip_taste_watery',
    placement: 'recipes_taste',
    categoryEn: 'Weak & Under-Extracted',
    categoryTr: 'Zayıf ve Eksik Çözünmüş',
    titleEn: 'Watery, Thin or Hollow',
    titleTr: 'Sulu, İnce veya Boş Gövdeli',
    bodyEn:
      'When a cup tastes faint, tea-like, and empty in the middle of the palate, both strength (concentration) and extraction are too low. Adjusting only grind won’t fully fix an overly long ratio.',
    bodyTr:
      'Fincan damakta şeffaf, hafif ve ortası boş hissediyorsa hem demleme yoğunluğu hem de çözünme düşüktür. Çok uzun bir oranda yalnızca öğütümü değiştirmek tek başına yeterli gövdeyi vermez.',
    actionEn: 'Tighten ratio (e.g. 1:16.5 → 1:15) · Grind 1–2 clicks finer',
    actionTr: 'Oranı sıkılaştırın (örn. 1:16,5 → 1:15) · Öğütümü 1–2 klik inceltin',
    enabled: true,
    isBuiltIn: true,
    updatedAt: '2026-12-07',
  },
  {
    id: 'tip_taste_heavy',
    placement: 'recipes_taste',
    categoryEn: 'Too Concentrated',
    categoryTr: 'Aşırı Yoğun',
    titleEn: 'Heavy, Muddy or Overwhelming',
    titleTr: 'Ağır, Boğucu veya Fazla Yoğun',
    bodyEn:
      'If flavors taste balanced underneath but feel syrupy, intense, and fatiguing, your extraction is likely fine while your brew ratio is too strong (high TDS).',
    bodyTr:
      'Tat dengesi aslında yerindeyse ancak fincan fazla yoğun, ağır ve yorucu geliyorsa çözünme doğru, demleme oranı ise gereğinden güçlü olabilir.',
    actionEn: 'Lengthen ratio (e.g. 1:13.3 → 1:15) · Or add 15–25 ml hot bypass water',
    actionTr: 'Oranı açın (örn. 1:13,3 → 1:15) · Veya fincana 15–25 ml sıcak su ekleyin',
    enabled: true,
    isBuiltIn: true,
    updatedAt: '2026-12-07',
  },
  {
    id: 'tip_taste_sour_bitter',
    placement: 'recipes_taste',
    categoryEn: 'Uneven Extraction',
    categoryTr: 'Dengesiz Ekstraksiyon',
    titleEn: 'Both Sour AND Bitter Together',
    titleTr: 'Hem Ekşi Hem Acı Bir Arada',
    bodyEn:
      'Sharp sourness upfront followed by a dry bitter finish is the hallmark of uneven extraction—boulders under-extract while fines over-extract, or water bypasses parts of the coffee bed.',
    bodyTr:
      'Başta keskin bir ekşilik, bitişte ise kuru bir acılık alıyorsanız ekstraksiyon homojen değildir. Değirmendeki iri parçalar eksik, ince tozlar aşırı çözünmüş ya da yatakta kanallanma oluşmuştur.',
    actionEn: 'Try water-first Clever immersion · Use gentle pulse pours · Check burr alignment',
    actionTr: 'Önce suyla Clever daldırma deneyin · Nazik çoklu döküş yapın · Değirmen homojenliğini kontrol edin',
    enabled: true,
    isBuiltIn: true,
    updatedAt: '2026-12-07',
  },
  {
    id: 'tip_taste_flat',
    placement: 'recipes_taste',
    categoryEn: 'Water & Freshness',
    categoryTr: 'Su ve Tazelik',
    titleEn: 'Flat, Dull or Muted Aromas',
    titleTr: 'Düz, Donuk veya Sönük Aromalar',
    bodyEn:
      'When neither sour nor bitter dominates yet the cup feels lifeless and muted, suspect high-alkalinity hard water neutralizing acidity, stale beans past 8 weeks, or an under-heated brewer.',
    bodyTr:
      'Fincan ne ekşi ne de acı olduğu halde cansız ve sönük kalıyorsa; yüksek alkaliniteli sert su asiditeyi bastırıyor, çekirdek 8 haftayı aşarak bayatlamış ya da demleyici soğuk kalmış olabilir.',
    actionEn: 'Switch to soft low-alkalinity water · Pre-heat brewer · Check roast date',
    actionTr: 'Yumuşak ve düşük alkaliniteli su kullanın · Ekipmanı ısıtın · Kavrum tarihini kontrol edin',
    enabled: true,
    isBuiltIn: true,
    updatedAt: '2026-12-07',
  },
  {
    id: 'tip_taste_stalled',
    placement: 'recipes_taste',
    categoryEn: 'Flow Issue',
    categoryTr: 'Akış Sorunu',
    titleEn: 'Choked or Stalled Drawdown (>4:30)',
    titleTr: 'Tıkanan veya Çok Yavaş Süzülme (>4:30)',
    bodyEn:
      'When your V60 or Clever slows to a crawl, microscopic fines have migrated down and sealed the filter paper—especially common with dense Ethiopian washed coffees or aggressive stirring.',
    bodyTr:
      'V60 veya Clever süzülmesi durma noktasına geliyorsa ince kahve tozları filtre kağıdının gözeneklerini tıkamıştır. Özellikle yoğun Etiyopya kahvelerinde veya sert karıştırma sonrası sık görülür.',
    actionEn: 'Grind 2–3 clicks coarser · Lower spout height · Use water-first on Clever',
    actionTr: 'Öğütümü 2–3 klik kalınlaştırın · İbriği yaklaştırın · Clever’da önce su ekleyin',
    enabled: true,
    isBuiltIn: true,
    updatedAt: '2026-12-07',
  },
  {
    id: 'tip_taste_fast_flow',
    placement: 'recipes_taste',
    categoryEn: 'Flow Issue',
    categoryTr: 'Akış Sorunu',
    titleEn: 'Gushing, Too-Fast Drawdown (<2:00)',
    titleTr: 'Aşırı Hızlı Süzülme (<2:00)',
    bodyEn:
      'If water rushes straight through in under two minutes, contact time is too short for rich sweetness. This happens when grind is too coarse, filter walls don’t seal cleanly, or pours hit the paper edges.',
    bodyTr:
      'Su iki dakikanın altında hızla akıp gidiyorsa tatlı bileşenlerin çözünmesi için temas süresi yetersiz kalır. Genellikle fazla kalın öğütüm veya filtre duvarına su dökülmesi (bypass) buna yol açar.',
    actionEn: 'Grind finer · Keep spiral pours inside center 70% · Split into 3–4 pours',
    actionTr: 'Öğütümü inceltin · Dairesel döküşü merkez %70 alanda tutun · Suyu 3–4 tura bölün',
    enabled: true,
    isBuiltIn: true,
    updatedAt: '2026-12-07',
  },
  {
    id: 'tip_taste_gritty_press',
    placement: 'recipes_taste',
    categoryEn: 'French Press',
    categoryTr: 'French Press',
    titleEn: 'Gritty, Silty Finish in French Press',
    titleTr: 'French Press’te Yoğun Telveli Bitiş',
    bodyEn:
      'Pressing the plunger forcefully to the bottom kicks settled silt back up through the metal mesh and clouds the final sips with bitter muddiness.',
    bodyTr:
      'Pistonu hızla tabana kadar bastırmak dibe çöken ince telveyi tekrar havalandırır; metal filtreden geçen bu parçacıklar son yudumlarda acı ve çamurlu bir doku bırakır.',
    actionEn: 'Break crust & skim foam at 4:00 · Wait 3 min to settle · Plunge only to surface',
    actionTr: '4:00’te kabuğu kırıp köpüğü alın · Çökmesi için 3 dk bekleyin · Pistonu yüzeyde tutun',
    enabled: true,
    isBuiltIn: true,
    updatedAt: '2026-12-07',
  },
];
