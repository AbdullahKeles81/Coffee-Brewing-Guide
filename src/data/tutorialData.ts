import { deriveRecipeStepMeta } from '../lib/pourSequences.ts';
import type { Language, PourSequence, Recipe, TabId } from '../types/brew.ts';

interface Topic {
  pill: string;
  title: string;
  intro: string;
  highlights: string[];
}

interface TutorialStep extends Record<Language, Topic> {
  icon: string;
  shortcut?: { tab: TabId } & Record<Language, string>;
}

export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    icon: 'compass',
    en: {
      pill: 'Map',
      title: 'Welcome to Drip & Ratio',
      intro: 'Ready for a cup? The four tabs take you from choosing a coffee to remembering how it tasted.',
      highlights: [
        'Start in Brew to pick your beans and brewer. Use Calculator to work out how much water you need.',
        'Browse Recipes for a step-by-step plan. Open Log to find a cup you loved and make it again.',
        'Your Coffees shelf lives in the top-right Profile menu. Open Settings there to change temperature units or manage backups.',
      ],
    },
    tr: {
      pill: 'Harita',
      title: 'Drip & Ratio’ya hoş geldin',
      intro: 'Bir kahveye ne dersin? Alttaki dört sekmeyle çekirdek seçiminden tadım notlarına kadar her şey elinin altında.',
      highlights: [
        'Demle’de kahveni ve ekipmanını seç. Ne kadar su gerektiğini Hesaplayıcı’da bul.',
        'Adım adım demlemek için Tarifler’e göz at. Sevdiğin bir fincanı tekrar hazırlamak için Kayıtlar’ı aç.',
        'Sağ üstteki Profil menüsünden Kahveler rafına ulaş. Ayarlardan sıcaklık birimini değiştirebilir ve yedeklerini yönetebilirsin.',
      ],
    },
  },
  {
    icon: 'coffee',
    shortcut: { tab: 'coffees', en: 'Go to Coffees', tr: 'Kahvelerime Git' },
    en: {
      pill: 'Beans',
      title: 'Coffees & your bean shelf',
      intro: 'Switch bags without leaving Brew. Swipe across the row of coffees and tap the one you’re using today.',
      highlights: [
        'Enter a roast date and the freshness badge counts the days your beans have rested.',
        'Add flavor notes like peach or cocoa to help you choose next time.',
        'Open Coffees to add or edit bags and see brew statistics for each coffee.',
      ],
    },
    tr: {
      pill: 'Çekirdek',
      title: 'Kahveler & günün çekirdeği',
      intro: 'Demle’den ayrılmadan kahveni değiştir. Kahveleri yana kaydırıp bugün kullanacağın çekirdeğe dokun.',
      highlights: [
        'Kavrum tarihini gir. Tazelik rozeti kahvenin kaç gündür dinlendiğini otomatik gösterir.',
        'Bir dahaki seçimini kolaylaştırmak için şeftali ya da kakao gibi tat notları ekle.',
        'Kahveler’de yeni paket ekle, bilgileri düzenle ve her kahvenin demleme istatistiklerine bak.',
      ],
    },
  },
  {
    icon: 'menu_book',
    shortcut: { tab: 'recipes', en: 'Browse Recipes', tr: 'Tariflere Göz At' },
    en: {
      pill: 'Recipes',
      title: 'Brewers & starter recipes',
      intro: 'Pick a V60, Clever Dripper or French Press. Have a different brewer? Add it as a custom dripper.',
      highlights: [
        'Set 1–4 cups in Brew and the coffee and water amounts scale together.',
        'Compare the recipes on your shelf or save a new V60 recipe below.',
      ],
    },
    tr: {
      pill: 'Tarifler',
      title: 'Ekipman & başlangıç tarifleri',
      intro: 'V60, Clever Dripper veya French Press seç. Başka bir ekipmanın varsa özel demleyici olarak ekle.',
      highlights: [
        'Demle’de 1–4 fincan seçtiğinde kahve ve su miktarları birlikte değişir.',
        'Tariflerini karşılaştır veya aşağıdan yeni bir V60 tarifi kaydet.',
      ],
    },
  },
  {
    icon: 'scale',
    shortcut: { tab: 'calculator', en: 'Open Calculator', tr: 'Hesaplayıcıyı Aç' },
    en: {
      pill: 'Ratios',
      title: 'Ratio calculator & pour editor',
      intro: 'At 1:15, every gram of coffee gets 15 g of water. Try 1:16 for a lighter cup.',
      highlights: [
        'Grounds hold about 2.1× their weight in water. With 20 g of coffee and 300 g of water, expect about 258 g in your cup.',
        'In the recipe editor, reorder pours, give the first splash time to bloom, then add a swirl or stir.',
        'Add ice or bypass water (water that skips the grounds), serve to the cup and save your changes as a new recipe.',
      ],
    },
    tr: {
      pill: 'Oran',
      title: 'Hassas oran hesaplayıcı & döküş editörü',
      intro: '1:15 oranında her gram kahve için 15 g su kullanırsın. Daha hafif bir fincan için 1:16’yı dene.',
      highlights: [
        'Kahve kendi ağırlığının yaklaşık 2,1 katı su tutar. 20 g kahve ve 300 g suyla fincanına yaklaşık 258 g kahve gelir.',
        'Tarif editöründe döküşlerin sırasını değiştir. Ön demleme için bekleme süresi ekle, demleyiciyi çevir veya kahveyi karıştır.',
        'Buz ya da kahveden geçmeyen ekstra su (bypass) ekle. Fincana dökme adımını seç ve değişiklikleri yeni tarif olarak kaydet.',
      ],
    },
  },
  {
    icon: 'timer',
    en: {
      pill: 'Timer',
      title: 'Live brew timer, 3D & audio',
      intro: 'Start your brew and follow the scale on screen. It shows the gram target for each pour and when to pause for the bloom.',
      highlights: [
        'Switch to the 3D tabletop to watch the brewer fill. Tap the vinyl record for music.',
        'Turn on chimes or hands-free voice prompts so you can keep your eyes on the kettle.',
        'Watch the last drops. Confirm the drawdown yourself when the water has drained.',
      ],
    },
    tr: {
      pill: 'Süre',
      title: 'Canlı zamanlayıcı, 3D sahne & sesli rehber',
      intro: 'Demlemeyi başlat ve ekrandaki tartıyı izle. Her döküşte kaç grama ulaşacağını ve ön demleme için ne zaman bekleyeceğini gösterir.',
      highlights: [
        '3D masa görünümünde demleyicinin doluşunu izle. Müzik için plağa dokun.',
        'Uyarı seslerini veya sesli yönlendirmeyi aç. Böylece ellerin doluyken de adımları takip edebilirsin.',
        'Son damlaları izle. Su tamamen süzüldüğünde süzülmenin bittiğini kendin onayla.',
      ],
    },
  },
  {
    icon: 'award_star',
    shortcut: { tab: 'log', en: 'View Brew Log', tr: 'Kayıtları Gör' },
    en: {
      pill: 'Tasting',
      title: 'Brew log, smart dial-in & badges',
      intro: 'Give your cup a score from 1–10. Tag the taste (Sour / Balanced / Bitter) and strength (Weak / Ideal / Strong).',
      highlights: [
        'Before your next brew, smart dial-in compares your plan with your last cup to suggest a small adjustment.',
        'Tap Replay to repeat a brew, or save your actual timing as a new recipe.',
        'Check your Barista Badges in the log as you try more coffees and methods.',
      ],
    },
    tr: {
      pill: 'Tadım',
      title: 'Demleme kayıtları, akıllı ayar & rozetler',
      intro: 'Fincanına 1–10 arası puan ver. Tadı (Ekşi / Dengeli / Acı) ve yoğunluğu (Seyreltik / İdeal / Derişik) işaretle.',
      highlights: [
        'Akıllı ayar, demlemeye başlamadan önce planını son fincanınla karşılaştırıp küçük bir değişiklik önerir.',
        'Tekrarla’ya dokunarak aynı demlemeyi yap veya gerçek sürelerini yeni bir tarif olarak kaydet.',
        'Farklı kahveler ve yöntemler denedikçe Kayıtlar’daki Barista Rozetlerine göz at.',
      ],
    },
  },
  {
    icon: 'share',
    en: {
      pill: 'Sharing',
      title: 'Sticker Studio & recipe sharing',
      intro: 'Open Sticker Studio from a brew log. Design a square 1:1 sticker for your notebook or a vertical 9:16 Instagram Story card.',
      highlights: [
        'Tap Share at the top right of a recipe or brew log. Show a QR Code, send a Share Link or copy a Text Summary.',
        'A shared brew includes your notes and score. Check them before sending.',
        'Open a friend’s link or paste it into Import Link / Code in Recipes. Review the steps before saving.',
      ],
    },
    tr: {
      pill: 'Paylaşım',
      title: 'Çıkartma Stüdyosu & arkadaşla tarif paylaşımı',
      intro: 'Bir demleme kaydından Çıkartma Stüdyosu’nu aç. Defterin için 1:1 kare çıkartma veya Instagram hikâyen için 9:16 dikey kart tasarla.',
      highlights: [
        'Tarifin veya demleme kaydının sağ üstündeki Paylaş’a dokun. QR kodunu göster, paylaşım linki gönder veya metin özetini kopyala.',
        'Demleme paylaşımında notların ve puanın da görünür. Göndermeden önce gözden geçir.',
        'Arkadaşının bağlantısını aç veya Tarifler’de Link / Kod ile Al’a yapıştır. Kaydetmeden önce adımları incele.',
      ],
    },
  },
  {
    icon: 'cloud',
    en: {
      pill: 'Backup',
      title: 'Cloud sync, JSON backups & you’re ready!',
      intro: 'Your brews stay on this device by default. For another device, enable an anonymous Cloud Vault hosted in the EU.',
      highlights: [
        'Keep your DRIP-… key private. Enter it on your other device to sync the same vault.',
        'Choose Export JSON for a local backup. With Import JSON, the app checks your connected vault and shows what would change.',
        'Review the highlighted differences and choose which entries to import. You’re ready to brew!',
      ],
    },
    tr: {
      pill: 'Yedek',
      title: 'Bulut senkronizasyonu, JSON yedekleme & hazırsın!',
      intro: 'Demlemelerin bu cihazda saklanır. Başka cihazlarda da kullanmak için AB’de barındırılan anonim Bulut Kasası’nı aç.',
      highlights: [
        'DRIP-… anahtarını gizli tut. Aynı kasayı eşitlemek için diğer cihazında bu anahtarı gir.',
        'Yerel yedek için JSON İndir’i seç. JSON Yükle ile uygulama bağlı kasanı doğrular ve nelerin değişeceğini gösterir.',
        'Vurgulanan farkları inceleyip hangi kayıtları içe aktaracağını seç. Artık demlemeye hazırsın!',
      ],
    },
  },
];

export const RECIPE_LIMIT = 200;

function v60Recipe(
  fields: Required<Pick<Recipe, 'id' | 'title' | 'titleTr' | 'tag' | 'tagTr' | 'desc' | 'descTr' | 'ratio' | 'dose' | 'temp'>>,
  steps: PourSequence['steps'],
): Recipe {
  const pourSequence: PourSequence = {
    id: fields.id + '_sequence', equipment: 'v60', isCustom: true,
    nameEn: fields.title, nameTr: fields.titleTr,
    shortTagEn: fields.tag, shortTagTr: fields.tagTr, steps,
  };
  const meta = deriveRecipeStepMeta(pourSequence);
  return {
    ...fields, method: 'v60', grind: 'Med-Fine', grindNote: '', tempTr: fields.temp,
    time: meta.timeLabel, timeNote: meta.shortTagEn, timeNoteTr: meta.shortTagTr,
    points: 9, saved: true, pourSequence,
  };
}

const bloom = {
  id: 'bloom', stageKind: 'pour_water', waterPct: 25,
  labelEn: 'Gentle bloom', labelTr: 'Nazik ön demleme',
  cueEn: 'Wet all the grounds gently, then pause while the bubbles settle.',
  cueTr: 'Tüm kahveyi nazikçe ıslat ve kabarcıklar azalıncaya kadar bekle.',
  durationSec: 40, pourDurationSec: 10, waitDurationSec: 30,
} as const;

const spiral = {
  id: 'spiral', stageKind: 'pour_water', waterPct: 75,
  labelEn: 'Slow spiral', labelTr: 'Yavaş dairesel döküş',
  cueEn: 'Pour in one slow spiral from the center out, then let the water drain.',
  cueTr: 'Merkezden dışa doğru tek seferde yavaşça daireler çizerek dök ve suyun süzülmesini bekle.',
  durationSec: 100, pourDurationSec: 50, waitDurationSec: 50,
} as const;

export const TUTORIAL_BONUS_RECIPES: Recipe[] = [
  v60Recipe({
    id: 'r_tutorial_iced_v60', title: 'Japanese Iced Flash Brew', titleTr: 'Japon Buzlu V60',
    tag: 'Iced V60', tagTr: 'Buzlu V60',
    desc: 'Brew 180 g of hot water over 120 g of ice in the carafe for a refreshing flash chill (300 g total before absorption).',
    descTr: 'Sürahiye 120 g buz koy ve 180 g sıcak suyla demle. Toplam 300 g su ve buzla kahven hızla soğur.',
    ratio: '1:9.0', dose: '20g / 180g', temp: '93°C',
  }, [
    {
      id: 'ice', stageKind: 'add_ice', targetVessel: 'carafe', amountGrams: 120, durationSec: 15,
      labelEn: 'Ice the carafe', labelTr: 'Sürahiye buz ekle',
      cueEn: 'Place {amount} g of ice in the carafe.', cueTr: 'Sürahiye {amount} g buz koy.',
    },
    {
      id: 'dose', stageKind: 'dose_coffee', durationSec: 10,
      labelEn: 'Add coffee', labelTr: 'Kahveyi ekle',
      cueEn: 'Add {coffee} g of coffee to the rinsed filter. Keep the ice weight on the scale.',
      cueTr: 'Islatılmış filtreye {coffee} g kahve ekle. Buzun ağırlığını tartıda tut.',
    },
    bloom, spiral,
    {
      id: 'serve', stageKind: 'serve_cup', durationSec: 15,
      labelEn: 'Chill and serve', labelTr: 'Soğut ve servis et',
      cueEn: 'Swirl the carafe to chill the coffee, then pour into your cup.',
      cueTr: 'Kahveyi soğutmak için sürahiyi hafifçe çevir ve fincanına dök.',
    },
  ]),
  v60Recipe({
    id: 'r_tutorial_sweet_v60', title: 'Sweet Everyday V60 1:16', titleTr: 'Tatlı Günlük V60 1:16',
    tag: 'First pour-over', tagTr: 'İlk döküş',
    desc: 'Start with a gentle bloom, then make one slow spiral pour for a sweet, easy first cup.',
    descTr: 'Nazik bir ön demlemenin ardından tek bir yavaş dairesel döküşle tatlı bir ilk fincan hazırla.',
    ratio: '1:16.0', dose: '15g / 240g', temp: '92°C',
  }, [
    {
      id: 'dose', stageKind: 'dose_coffee', durationSec: 10,
      labelEn: 'Add coffee', labelTr: 'Kahveyi ekle',
      cueEn: 'Add {coffee} g of coffee to the rinsed filter and zero the scale.',
      cueTr: 'Islatılmış filtreye {coffee} g kahve ekle ve tartıyı sıfırla.',
    },
    bloom, spiral,
  ]),
];
