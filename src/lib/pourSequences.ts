import { TRANSLATIONS } from '../i18n/translations.ts';
import type {
  BrewAgitationKind,
  BrewEquipmentKind,
  BrewMilestone,
  BrewStageKind,
  BrewTargetVessel,
  Language,
  PourSequence,
  PourSequenceStep,
} from '../types/brew.ts';

function round1Local(val: number): number {
  return Math.round(val * 10) / 10;
}

function round2Local(val: number): number {
  return Math.round(val * 100) / 100;
}

function formatWaterCompact(ml: number): string {
  const r = round2Local(ml);
  if (Math.abs(r - Math.round(r)) < 0.01) {
    return String(Math.round(r));
  }
  return r.toFixed(1).replace(/\.0$/, '');
}

export const POUR_SEQUENCE_PRESETS: PourSequence[] = [
  // ===========================================================================
  // HARIO V60 / CONICAL POUR-OVER PRESETS
  // ===========================================================================
  {
    id: 'v60_standard_3pour',
    equipment: 'v60',
    nameEn: 'Standard 3-Pour',
    nameTr: 'Standart 3 Döküş',
    shortTagEn: '3 Pours',
    shortTagTr: '3 Döküş',
    steps: [
      {
        id: 'dose',
        stageKind: 'dose_coffee',
        labelEn: 'Add Coffee Grounds',
        labelTr: 'Kahveyi Ekle',
        cueEn: 'Add {coffee}g of medium-fine coffee into the rinsed V60 filter, level the bed, and tare the scale to 0g.',
        cueTr: 'Islatılmış V60 filtresine {coffee} g orta-ince kahve ekleyin, yatağı düzleyin ve tartıyı sıfırlayın (dara).',
        durationSec: 12,
      },
      {
        id: 'bloom',
        stageKind: 'pour_water',
        labelEn: 'Wet & Bloom',
        labelTr: 'Ön Demleme (Bloom)',
        cueEn: 'Saturate all grounds evenly, then pause and let CO₂ degas cleanly.',
        cueTr: 'Tüm kahveyi eşitçe ıslatın, ardından durup CO₂ gaz salınımını bekleyin.',
        durationSec: 36,
        pourDurationSec: 10,
        waitDurationSec: 26,
        waterPct: 20,
      },
      {
        id: 'main',
        stageKind: 'pour_water',
        labelEn: 'Main Spiral Pour',
        labelTr: 'Ana Dairesel Döküş',
        cueEn: 'Pour in slow concentric spirals from center outward, avoiding the paper walls.',
        cueTr: 'Kağıt kenarına değdirmeden merkezden dışa yavaş dairesel hareketlerle dökün.',
        durationSec: 62,
        pourDurationSec: 36,
        waitDurationSec: 26,
        waterPct: 42,
      },
      {
        id: 'final',
        stageKind: 'pour_water',
        labelEn: 'Final Pour & Drawdown',
        labelTr: 'Son Döküş ve Süzülme',
        cueEn: 'Top up steadily to final target weight, then let draw down to a flat bed.',
        cueTr: 'Hedef su ağırlığına kadar tamamlayın, ardından düz yatak için süzülmeyi bekleyin.',
        durationSec: 70,
        pourDurationSec: 24,
        waitDurationSec: 46,
        waterPct: 38,
      },
    ],
  },
  {
    id: 'v60_kasuya_46',
    equipment: 'v60',
    nameEn: 'Tetsu Kasuya 4:6',
    nameTr: 'Tetsu Kasuya 4:6',
    shortTagEn: '5 Pours · 4:6',
    shortTagTr: '5 Döküş · 4:6',
    steps: [
      {
        id: 'dose',
        stageKind: 'dose_coffee',
        labelEn: 'Add Coarse Coffee',
        labelTr: 'Kalın Öğütülmüş Kahveyi Ekle',
        cueEn: 'Dose {coffee}g of coarse grounds into the V60, shake gently to level, then tare the scale to 0g.',
        cueTr: 'V60 filtresine {coffee} g kalın öğütülmüş kahve ekleyin, yüzeyi düzleyin ve tartıyı sıfırlayın (dara).',
        durationSec: 10,
      },
      {
        id: 'p1',
        stageKind: 'pour_water',
        labelEn: '1st Pour · Acidity/Sweetness',
        labelTr: '1. Döküş · Tatlılık Dengesi',
        cueEn: 'First 20% pour sets the flavor balance. Pour evenly and let bed drain.',
        cueTr: 'İlk %20 döküş tat dengesini belirler. Eşitçe dökün ve süzülmesini bekleyin.',
        durationSec: 40,
        pourDurationSec: 10,
        waitDurationSec: 30,
        waterPct: 20,
      },
      {
        id: 'p2',
        stageKind: 'pour_water',
        labelEn: '2nd Pour · Balance 40%',
        labelTr: '2. Döküş · Tatlılık Fazı (%40)',
        cueEn: 'Second 20% completes the 40% sweetness/acidity phase. Let water drain fully.',
        cueTr: 'İkinci %20 ile tatlılık-asidite aşamasını tamamlayın ve suyun inmesini bekleyin.',
        durationSec: 40,
        pourDurationSec: 10,
        waitDurationSec: 30,
        waterPct: 20,
      },
      {
        id: 'p3',
        stageKind: 'pour_water',
        labelEn: '3rd Pour · Strength Pulse 1',
        labelTr: '3. Döküş · Gövde Döküşü 1',
        cueEn: 'Begin the 60% strength phase with a steady concentric pour.',
        cueTr: 'Gövde ve yoğunluk aşamasını dengeli dairesel döküşle başlatın.',
        durationSec: 40,
        pourDurationSec: 10,
        waitDurationSec: 30,
        waterPct: 20,
      },
      {
        id: 'p4',
        stageKind: 'pour_water',
        labelEn: '4th Pour · Strength Pulse 2',
        labelTr: '4. Döküş · Gövde Döküşü 2',
        cueEn: 'Keep water level consistent and wait until slurry drops before final pour.',
        cueTr: 'Su seviyesini dengeli tutun ve son döküşten önce yüzeyin inmesini bekleyin.',
        durationSec: 40,
        pourDurationSec: 10,
        waitDurationSec: 30,
        waterPct: 20,
      },
      {
        id: 'p5',
        stageKind: 'pour_water',
        labelEn: '5th Pour · Final Drawdown',
        labelTr: '5. Döküş · Final Süzülme',
        cueEn: 'Finish pouring the final 20% smoothly and allow complete drawdown.',
        cueTr: 'Son %20 suyu sakin bir akışla tamamlayın ve tamamen süzülmesini bekleyin.',
        durationSec: 40,
        pourDurationSec: 10,
        waitDurationSec: 30,
        waterPct: 20,
      },
    ],
  },
  {
    id: 'v60_single_pour',
    equipment: 'v60',
    nameEn: 'Single Continuous Pour',
    nameTr: 'Tek Kesintisiz Döküş',
    shortTagEn: 'Bloom + 1 Pour',
    shortTagTr: 'Bloom + Tek Döküş',
    steps: [
      {
        id: 'dose',
        stageKind: 'dose_coffee',
        labelEn: 'Add Coffee Grounds',
        labelTr: 'Kahveyi Ekle',
        cueEn: 'Add {coffee}g of medium-fine grounds, make a small center divot, and tare the scale to 0g.',
        cueTr: '{coffee} g orta-ince kahveyi ekleyin, merkezde hafif bir çukur açın ve tartıyı sıfırlayın (dara).',
        durationSec: 10,
      },
      {
        id: 'bloom',
        stageKind: 'pour_water',
        labelEn: 'Bloom Saturation',
        labelTr: 'Ön Demleme (Bloom)',
        cueEn: 'Wet all grounds gently with 20% of total water and allow CO₂ release.',
        cueTr: 'Toplam suyun %20’si ile tüm kahveyi nazikçe ıslatın ve gaz çıkışını bekleyin.',
        durationSec: 32,
        pourDurationSec: 10,
        waitDurationSec: 22,
        waterPct: 20,
      },
      {
        id: 'swirl',
        stageKind: 'swirl',
        labelEn: 'Gentle Bloom Swirl',
        labelTr: 'Nazik Bloom Çalkalama',
        cueEn: 'Swirl the V60 gently 2–3 times to eliminate dry pockets before the main pour.',
        cueTr: 'Kuru cep kalmaması için V60’ı 2–3 kez nazikçe dairesel çalkalayın.',
        durationSec: 8,
      },
      {
        id: 'single',
        stageKind: 'pour_water',
        labelEn: 'Single Continuous Pour',
        labelTr: 'Kesintisiz Ana Döküş',
        cueEn: 'Pour the remaining 80% in one slow, uninterrupted spiral stream, then draw down.',
        cueTr: 'Kalan %80 suyu tek ve kesintisiz yavaş dairesel akışla döküp süzülmeye bırakın.',
        durationSec: 130,
        pourDurationSec: 65,
        waitDurationSec: 65,
        waterPct: 80,
      },
    ],
  },
  {
    id: 'v60_hoffmann_5pour',
    equipment: 'v60',
    nameEn: 'Hoffmann 5-Pour Pulse',
    nameTr: 'Hoffmann 5 Aşamalı Döküş',
    shortTagEn: '5 Pulses + Swirl',
    shortTagTr: '5 Döküş + Çalkalama',
    steps: [
      {
        id: 'dose',
        stageKind: 'dose_coffee',
        labelEn: 'Add Fine-Medium Coffee',
        labelTr: 'Kahveyi Ekle',
        cueEn: 'Add {coffee}g of coffee into the hot rinsed V60, level the bed, and tare the scale to 0g.',
        cueTr: 'Isıtılmış V60 filtresine {coffee} g kahve ekleyin, yatağı düzleyin ve tartıyı sıfırlayın (dara).',
        durationSec: 10,
      },
      {
        id: 'bloom',
        stageKind: 'pour_water',
        labelEn: 'Bloom Pour',
        labelTr: 'Bloom Döküşü',
        cueEn: 'Pour 20% of your water briskly to wet all coffee particles evenly.',
        cueTr: 'Tüm kahve tanelerini hızla ıslatmak için suyun %20’sini dökün.',
        durationSec: 32,
        pourDurationSec: 10,
        waitDurationSec: 22,
        waterPct: 20,
      },
      {
        id: 'swirl1',
        stageKind: 'swirl',
        labelEn: 'Bloom Swirl',
        labelTr: 'Bloom Çalkalama',
        cueEn: 'Give the dripper a gentle swirl to mix the bloom slurry evenly.',
        cueTr: 'Homojen ıslanma için demleyiciyi nazikçe çalkalayın.',
        durationSec: 8,
      },
      {
        id: 'pulse2',
        stageKind: 'pour_water',
        labelEn: 'Pulse Pour 2',
        labelTr: '2. Döküş Turu',
        cueEn: 'Pour the next 20% smoothly to lift slurry temperature and maintain thermal mass.',
        cueTr: 'Sıcaklığı korumak için sonraki %20 suyu düzenli bir akışla ekleyin.',
        durationSec: 28,
        pourDurationSec: 12,
        waitDurationSec: 16,
        waterPct: 20,
      },
      {
        id: 'pulse3',
        stageKind: 'pour_water',
        labelEn: 'Pulse Pour 3',
        labelTr: '3. Döküş Turu',
        cueEn: 'Pour another 20% in slow spirals once the slurry dips halfway.',
        cueTr: 'Seviye hafifçe indiğinde sonraki %20 suyu yavaş spirallerle dökün.',
        durationSec: 28,
        pourDurationSec: 12,
        waitDurationSec: 16,
        waterPct: 20,
      },
      {
        id: 'pulse4',
        stageKind: 'pour_water',
        labelEn: 'Pulse Pour 4',
        labelTr: '4. Döküş Turu',
        cueEn: 'Add 20% steadily near the center to keep extraction sweet and clean.',
        cueTr: 'Tatlı ve temiz ekstraksiyon için %20 suyu merkeze yakın ekleyin.',
        durationSec: 28,
        pourDurationSec: 12,
        waitDurationSec: 16,
        waterPct: 20,
      },
      {
        id: 'pulse5',
        stageKind: 'pour_water',
        labelEn: 'Final Pulse Pour',
        labelTr: 'Son Döküş Turu',
        cueEn: 'Complete the final 20% to reach full target weight.',
        cueTr: 'Hedef su ağırlığına ulaşmak için son %20 suyu tamamlayın.',
        durationSec: 26,
        pourDurationSec: 12,
        waitDurationSec: 14,
        waterPct: 20,
      },
      {
        id: 'swirl2',
        stageKind: 'swirl',
        labelEn: 'Final Swirl & Drawdown',
        labelTr: 'Son Çalkalama ve Süzülme',
        cueEn: 'Swirl gently once to wash high grounds off the paper walls for a flat bed.',
        cueTr: 'Kenardaki taneleri indirmek ve düz yatak için son bir nazik çalkalama yapın.',
        durationSec: 25,
      },
    ],
  },

  // ===========================================================================
  // CLEVER DRIPPER / STEEP & RELEASE PRESETS
  // ===========================================================================
  {
    id: 'clever_water_first',
    equipment: 'clever',
    nameEn: 'Water-First Steep & Release',
    nameTr: 'Önce Su · Daldırma ve Valf Açılışı',
    shortTagEn: 'Water-First · 2:00',
    shortTagTr: 'Önce Su · 2:00',
    steps: [
      {
        id: 'water',
        stageKind: 'pour_water',
        labelEn: 'Add Hot Water First',
        labelTr: 'Önce Sıcak Suyu Ekle',
        cueEn: 'Pour full hot water weight into the closed Clever Dripper first to keep the filter unclogged.',
        cueTr: 'Filtre tıkanmasını önlemek için önce tüm sıcak suyu kapalı Clever Dripper içine dökün.',
        durationSec: 18,
        pourDurationSec: 14,
        waitDurationSec: 4,
        waterPct: 100,
      },
      {
        id: 'dose',
        stageKind: 'dose_coffee',
        labelEn: 'Add Coffee Grounds',
        labelTr: 'Kahveyi Ekle',
        cueEn: 'Pour {coffee}g of medium grounds onto the water surface evenly, then tare the scale to 0g.',
        cueTr: '{coffee} g orta öğütülmüş kahveyi sıcak suyun üzerine eşitçe dökün ve tartıyı sıfırlayın (dara).',
        durationSec: 12,
      },
      {
        id: 'stir',
        stageKind: 'stir',
        labelEn: 'Gentle Crust Stir',
        labelTr: 'Nazik Yüzey Karıştırma',
        cueEn: 'Stir gently 3–4 times with a spoon so all floating grounds submerge cleanly.',
        cueTr: 'Üstteki tüm taneler ıslanıp batacak şekilde kaşıkla 3–4 kez nazikçe karıştırın.',
        durationSec: 10,
      },
      {
        id: 'steep',
        stageKind: 'steep',
        labelEn: 'Covered Steep',
        labelTr: 'Kapaklı Demleme',
        cueEn: 'Close the Clever lid and steep undisturbed for sweet, syrupy clarity.',
        cueTr: 'Clever kapağını kapatın ve dengeli tatlılık için karıştırmadan bekleyin.',
        durationSec: 100,
      },
      {
        id: 'release',
        stageKind: 'release',
        labelEn: 'Valve Release & Drawdown',
        labelTr: 'Valf Açılışı ve Süzülme',
        cueEn: 'Set the Clever Dripper onto the glass server to open the valve and draw down cleanly.',
        cueTr: 'Alt valfi açmak için Clever Dripper’ı cam sürahinin üzerine yerleştirin.',
        durationSec: 40,
      },
    ],
  },
  {
    id: 'clever_coffee_first',
    equipment: 'clever',
    nameEn: 'Coffee-First Classic Steep',
    nameTr: 'Önce Kahve · Klasik Demleme',
    shortTagEn: 'Coffee-First · Classic',
    shortTagTr: 'Önce Kahve · Klasik',
    steps: [
      {
        id: 'dose',
        stageKind: 'dose_coffee',
        labelEn: 'Add Coffee First',
        labelTr: 'Önce Kahveyi Ekle',
        cueEn: 'Add {coffee}g of medium coffee into the rinsed, closed Clever Dripper, then tare the scale to 0g.',
        cueTr: 'Islatılmış kapalı Clever Dripper içine önce {coffee} g orta öğütülmüş kahve ekleyin ve tartıyı sıfırlayın (dara).',
        durationSec: 12,
      },
      {
        id: 'water',
        stageKind: 'pour_water',
        labelEn: 'Pour Hot Water',
        labelTr: 'Sıcak Suyu Dök',
        cueEn: 'Pour the full water weight steadily over the bed to saturate all grounds.',
        cueTr: 'Tüm kahve yatağını ıslatacak şekilde hedef sıcak suyu kesintisiz dökün.',
        durationSec: 18,
        pourDurationSec: 14,
        waitDurationSec: 4,
        waterPct: 100,
      },
      {
        id: 'stir',
        stageKind: 'stir',
        labelEn: 'Gentle Stir',
        labelTr: 'Nazik Karıştırma',
        cueEn: 'Give a gentle stir across the surface to break up any dry clumps.',
        cueTr: 'Kuru topak kalmaması için yüzeyi nazikçe karıştırın.',
        durationSec: 10,
      },
      {
        id: 'steep',
        stageKind: 'steep',
        labelEn: 'Covered Steep',
        labelTr: 'Kapaklı Demleme',
        cueEn: 'Place the lid on top and steep quietly for balanced sweetness.',
        cueTr: 'Kapağı kapatın ve dengeli gövde için demlenmeye bırakın.',
        durationSec: 100,
      },
      {
        id: 'release',
        stageKind: 'release',
        labelEn: 'Valve Release & Drawdown',
        labelTr: 'Valf Açılışı ve Süzülme',
        cueEn: 'Place Clever Dripper onto the carafe and let the coffee draw down fully.',
        cueTr: 'Clever Dripper’ı sürahiye oturtun ve tamamen süzülmesini bekleyin.',
        durationSec: 40,
      },
    ],
  },
  {
    id: 'clever_bloom_hybrid',
    equipment: 'clever',
    nameEn: 'Bloom + Immersion Hybrid',
    nameTr: 'Ön Demlemeli Hibrit',
    shortTagEn: 'Bloom → Fill → Steep',
    shortTagTr: 'Bloom → Tamamla → Valf',
    steps: [
      {
        id: 'dose',
        stageKind: 'dose_coffee',
        labelEn: 'Add Coffee Grounds',
        labelTr: 'Kahveyi Ekle',
        cueEn: 'Add {coffee}g of medium grounds to the closed Clever filter, then tare the scale to 0g.',
        cueTr: 'Kapalı Clever filtresine {coffee} g orta öğütülmüş kahve ekleyin ve tartıyı sıfırlayın (dara).',
        durationSec: 10,
      },
      {
        id: 'bloom',
        stageKind: 'pour_water',
        labelEn: 'Hybrid Bloom Pour',
        labelTr: 'Hibrit Bloom Döküşü',
        cueEn: 'Pour 25% of total water to bloom fresh grounds with open aromatics.',
        cueTr: 'Aromaları açmak için toplam suyun %25’i ile ön demleme yapın.',
        durationSec: 25,
        pourDurationSec: 10,
        waitDurationSec: 15,
        waterPct: 25,
      },
      {
        id: 'stir',
        stageKind: 'stir',
        labelEn: 'Fold Bloom Slurry',
        labelTr: 'Bloom Karıştırma',
        cueEn: 'Gently fold the bloom slurry so CO₂ escapes evenly.',
        cueTr: 'CO₂ gazının eşit çıkması için kahveyi nazikçe karıştırın.',
        durationSec: 8,
      },
      {
        id: 'fill',
        stageKind: 'pour_water',
        labelEn: 'Fill Remaining Water',
        labelTr: 'Kalan Suyu Tamamla',
        cueEn: 'Pour the remaining 75% steadily to fill the immersion chamber.',
        cueTr: 'Kalan %75 sıcak suyu düzenli bir akışla ekleyin.',
        durationSec: 17,
        pourDurationSec: 13,
        waitDurationSec: 4,
        waterPct: 75,
      },
      {
        id: 'steep',
        stageKind: 'steep',
        labelEn: 'Covered Immersion Steep',
        labelTr: 'Kapaklı Bekleme',
        cueEn: 'Cover with lid and steep undisturbed for clean sweetness.',
        cueTr: 'Kapağı kapatın ve berrak tatlılık için bekleyin.',
        durationSec: 85,
      },
      {
        id: 'release',
        stageKind: 'release',
        labelEn: 'Valve Release & Drawdown',
        labelTr: 'Valf Açılışı ve Süzülme',
        cueEn: 'Place on carafe to trigger the bottom valve and draw down.',
        cueTr: 'Alt valfi açmak için sürahinin üzerine yerleştirin.',
        durationSec: 35,
      },
    ],
  },

  // ===========================================================================
  // FRENCH PRESS / FULL IMMERSION PRESETS
  // ===========================================================================
  {
    id: 'fp_water_first',
    equipment: 'frenchpress',
    nameEn: 'Water-First Standard',
    nameTr: 'Önce Su · Standart Press',
    shortTagEn: 'Water-First · 4:00',
    shortTagTr: 'Önce Su · 4:00',
    steps: [
      {
        id: 'water',
        stageKind: 'pour_water',
        labelEn: 'Add Hot Water First',
        labelTr: 'Önce Sıcak Suyu Ekle',
        cueEn: 'Pour the full hot water weight into the preheated French Press carafe first.',
        cueTr: 'Önceden ısıtılmış French Press içine önce tüm sıcak suyu dökün.',
        durationSec: 22,
        pourDurationSec: 18,
        waitDurationSec: 4,
        waterPct: 100,
      },
      {
        id: 'dose',
        stageKind: 'dose_coffee',
        labelEn: 'Add Coarse Coffee',
        labelTr: 'Kalın Öğütülmüş Kahveyi Ekle',
        cueEn: 'Pour {coffee}g of coarse grounds onto the water, gently wet the top crust, then tare the scale to 0g.',
        cueTr: '{coffee} g kalın öğütülmüş kahveyi suyun üzerine dökün, yüzeyi ıslatın ve tartıyı sıfırlayın (dara).',
        durationSec: 14,
      },
      {
        id: 'steep',
        stageKind: 'steep',
        labelEn: 'Immersion Steep',
        labelTr: 'Daldırma Demlemesi',
        cueEn: 'Rest the lid on top with plunger raised and steep undisturbed for velvety body.',
        cueTr: 'Kapağı piston yukarıda olacak şekilde kapatın ve kadifemsi gövde için bekleyin.',
        durationSec: 174,
      },
      {
        id: 'plunge',
        stageKind: 'plunge',
        labelEn: 'Slow Plunge & Serve',
        labelTr: 'Yavaş Piston ve Servis',
        cueEn: 'Press the metal mesh plunger smoothly down and serve immediately.',
        cueTr: 'Metal filtre pistonunu yavaşça aşağı indirin ve taze kahvenizi servis edin.',
        durationSec: 30,
      },
    ],
  },
  {
    id: 'fp_coffee_first',
    equipment: 'frenchpress',
    nameEn: 'Coffee-First Classic',
    nameTr: 'Önce Kahve · Klasik Press',
    shortTagEn: 'Coffee-First · 4:00',
    shortTagTr: 'Önce Kahve · 4:00',
    steps: [
      {
        id: 'dose',
        stageKind: 'dose_coffee',
        labelEn: 'Add Coarse Coffee First',
        labelTr: 'Önce Kalın Öğütülmüş Kahveyi Ekle',
        cueEn: 'Add {coffee}g of coarse grounds into the warm French Press carafe, then tare the scale to 0g.',
        cueTr: 'Isıtılmış French Press içine önce {coffee} g kalın öğütülmüş kahve ekleyin ve tartıyı sıfırlayın (dara).',
        durationSec: 14,
      },
      {
        id: 'water',
        stageKind: 'pour_water',
        labelEn: 'Pour Full Hot Water',
        labelTr: 'Sıcak Suyu Dök',
        cueEn: 'Pour full water weight evenly across all grounds to bloom and immerse cleanly.',
        cueTr: 'Tüm kahveyi eşit ıslatacak şekilde sıcak suyu kesintisiz dökün.',
        durationSec: 22,
        pourDurationSec: 18,
        waitDurationSec: 4,
        waterPct: 100,
      },
      {
        id: 'steep',
        stageKind: 'steep',
        labelEn: 'Immersion Steep',
        labelTr: 'Daldırma Demleme',
        cueEn: 'Place the lid on top with plunger up and steep for full rich sweetness.',
        cueTr: 'Kapağı piston yukarıda yerleştirin ve dolgun tatlılık için bekleyin.',
        durationSec: 174,
      },
      {
        id: 'plunge',
        stageKind: 'plunge',
        labelEn: 'Slow Plunge & Serve',
        labelTr: 'Yavaş Piston ve Servis',
        cueEn: 'Press the mesh filter down gently without agitating the sediment, then pour.',
        cueTr: 'Telve kaldırmadan pistonu yavaşça indirin ve hemen servis edin.',
        durationSec: 30,
      },
    ],
  },
  {
    id: 'fp_hoffmann',
    equipment: 'frenchpress',
    nameEn: 'Hoffmann French Press',
    nameTr: 'Hoffmann French Press',
    shortTagEn: 'Break Crust · Clean Cup',
    shortTagTr: 'Kabuk Kır · Temiz Fincan',
    steps: [
      {
        id: 'dose',
        stageKind: 'dose_coffee',
        labelEn: 'Add Medium-Coarse Coffee',
        labelTr: 'Kahveyi Ekle',
        cueEn: 'Add {coffee}g of medium-coarse coffee into the dry French Press vessel, then tare the scale to 0g.',
        cueTr: 'Kuru French Press içine {coffee} g orta-kalın öğütülmüş kahve ekleyin ve tartıyı sıfırlayın (dara).',
        durationSec: 12,
      },
      {
        id: 'water',
        stageKind: 'pour_water',
        labelEn: 'Pour All Hot Water',
        labelTr: 'Tüm Sıcak Suyu Dök',
        cueEn: 'Pour the entire water weight gently to wet every ground evenly.',
        cueTr: 'Tüm taneler ıslanacak şekilde hedef sıcak suyu nazikçe dökün.',
        durationSec: 24,
        pourDurationSec: 20,
        waitDurationSec: 4,
        waterPct: 100,
      },
      {
        id: 'steep1',
        stageKind: 'steep',
        labelEn: '4-Minute Steep',
        labelTr: '4 Dakika Bekleme',
        cueEn: 'Let the coffee steep undisturbed for 4 minutes while a thick crust forms on top.',
        cueTr: 'Üstte yoğun bir kahve kabuğu oluşurken 4 dakika karıştırmadan bekleyin.',
        durationSec: 204,
      },
      {
        id: 'break',
        stageKind: 'break_crust',
        labelEn: 'Break Crust & Skim Foam',
        labelTr: 'Kabuğu Kır ve Köpüğü Al',
        cueEn: 'Stir the top crust gently so grounds sink, then scoop off the remaining foam with two spoons.',
        cueTr: 'Üst kabuğu nazikçe kırıp tanelerin çökmesini sağlayın, ardından iki kaşıkla köpüğü alın.',
        durationSec: 20,
      },
      {
        id: 'settle',
        stageKind: 'steep',
        labelEn: 'Quiet Settle',
        labelTr: 'Telvenin Çökmesini Bekleme',
        cueEn: 'Wait patiently while fine silt settles to the bottom for a remarkably clean cup.',
        cueTr: 'İnce telvenin tabana tamamen çökmesi için karıştırmadan bekleyin.',
        durationSec: 180,
      },
      {
        id: 'plunge',
        stageKind: 'plunge',
        labelEn: 'Gentle Surface Plunge',
        labelTr: 'Yüzeye Kadar Nazik Baskı',
        cueEn: 'Lower the mesh filter just to the liquid surface and pour slowly without disturbing sediment.',
        cueTr: 'Filtreyi yalnızca sıvı yüzeyine kadar indirin ve telveyi bulandırmadan yavaşça servis edin.',
        durationSec: 20,
      },
    ],
  },
];

export const BUILTIN_RECIPE_SEQUENCE_MAP: Record<string, string> = {
  r_v60_standard: 'v60_standard_3pour',
  r_v60_kasuya: 'v60_kasuya_46',
  r_v60_single: 'v60_single_pour',
  r_v60_hoffmann: 'v60_hoffmann_5pour',
  r_clever_standard: 'clever_water_first',
  r_clever_coffee_first: 'clever_coffee_first',
  r_clever_hybrid: 'clever_bloom_hybrid',
  r_french_classic: 'fp_water_first',
  r_french_coffee_first: 'fp_coffee_first',
  r_french_hoffmann: 'fp_hoffmann',
};

export const PRESET_TO_BUILTIN_RECIPE_MAP: Record<string, string> = Object.fromEntries(
  Object.entries(BUILTIN_RECIPE_SEQUENCE_MAP).map(([recipeId, presetId]) => [presetId, recipeId])
);

export function cloneSequence(seq: PourSequence): PourSequence {
  return {
    ...seq,
    steps: seq.steps.map((s) => ({ ...s })),
  };
}

export function reorderSequenceSteps(
  steps: PourSequenceStep[],
  fromIndex: number,
  toIndex: number
): PourSequenceStep[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= steps.length ||
    toIndex >= steps.length
  ) {
    return steps.map((s) => ({ ...s }));
  }
  const next = steps.map((s) => ({ ...s }));
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

export function getPresetsForEquipment(equipment: BrewEquipmentKind): PourSequence[] {
  return POUR_SEQUENCE_PRESETS.filter((p) => p.equipment === equipment).map(cloneSequence);
}

export function getDefaultSequenceForEquipment(equipment: BrewEquipmentKind): PourSequence {
  const presets = getPresetsForEquipment(equipment);
  return presets[0] || cloneSequence(POUR_SEQUENCE_PRESETS[0]);
}

export function getPresetById(id?: string): PourSequence | undefined {
  if (!id) return undefined;
  const found = POUR_SEQUENCE_PRESETS.find((p) => p.id === id);
  return found ? cloneSequence(found) : undefined;
}

export function resolvePourSequence(
  equipment: BrewEquipmentKind,
  customSequence?: PourSequence | null,
  sequenceId?: string,
  recipeId?: string
): PourSequence {
  if (customSequence && Array.isArray(customSequence.steps) && customSequence.steps.length > 0) {
    return cloneSequence({ ...customSequence, equipment });
  }
  const byId = getPresetById(sequenceId);
  if (byId && byId.equipment === equipment) {
    return byId;
  }
  if (recipeId && BUILTIN_RECIPE_SEQUENCE_MAP[recipeId]) {
    const mapped = getPresetById(BUILTIN_RECIPE_SEQUENCE_MAP[recipeId]);
    if (mapped && mapped.equipment === equipment) {
      return mapped;
    }
  }
  return getDefaultSequenceForEquipment(equipment);
}

export interface ResolvedStepDurations {
  pourDurationSec: number;
  waitDurationSec: number;
  totalDurationSec: number;
}

/**
 * Resolves exact pour, wait/bloom, and total duration (in seconds) for any step.
 * Preserves user-entered exact values (e.g. 42s or >600s) without rounding, and
 * gracefully derives waitDurationSec for legacy saved steps that only stored durationSec.
 */
export function resolveStepPourAndWaitDurations(step: PourSequenceStep): ResolvedStepDurations {
  if (step.stageKind !== 'pour_water') {
    const total = Math.max(1, Math.round(Number(step.durationSec) || 1));
    return {
      pourDurationSec: 0,
      waitDurationSec: 0,
      totalDurationSec: total,
    };
  }

  const hasExplicitPour =
    step.pourDurationSec !== undefined && Number.isFinite(Number(step.pourDurationSec));
  const hasExplicitWait =
    step.waitDurationSec !== undefined && Number.isFinite(Number(step.waitDurationSec));

  if (hasExplicitPour && hasExplicitWait) {
    const pour = Math.max(1, Math.round(Number(step.pourDurationSec)));
    const wait = Math.max(0, Math.round(Number(step.waitDurationSec)));
    return {
      pourDurationSec: pour,
      waitDurationSec: wait,
      totalDurationSec: pour + wait,
    };
  }

  if (hasExplicitPour) {
    const pour = Math.max(1, Math.round(Number(step.pourDurationSec)));
    const fallbackTotal = Math.max(pour, Math.round(Number(step.durationSec) || pour));
    const wait = Math.max(0, fallbackTotal - pour);
    return {
      pourDurationSec: pour,
      waitDurationSec: wait,
      totalDurationSec: pour + wait,
    };
  }

  if (hasExplicitWait) {
    const wait = Math.max(0, Math.round(Number(step.waitDurationSec)));
    const rawTotal = Math.round(Number(step.durationSec) || wait + 10);
    const pour = Math.max(1, rawTotal - wait);
    return {
      pourDurationSec: pour,
      waitDurationSec: wait,
      totalDurationSec: pour + wait,
    };
  }

  const total = Math.max(1, Math.round(Number(step.durationSec) || 10));
  const pour = total <= 2 ? total : Math.max(1, Math.round(total * 0.45));
  const wait = Math.max(0, total - pour);
  return {
    pourDurationSec: pour,
    waitDurationSec: wait,
    totalDurationSec: pour + wait,
  };
}

export function getStepTotalDurationSec(step: PourSequenceStep): number {
  return resolveStepPourAndWaitDurations(step).totalDurationSec;
}

export function getSequenceTotalDurationSec(sequence: PourSequence): number {
  const sum = sequence.steps.reduce((acc, s) => acc + getStepTotalDurationSec(s), 0);
  return Math.max(1, sum);
}

export function getSequenceWaterPctSum(sequence: PourSequence): number {
  const sum = sequence.steps.reduce(
    (acc, s) => (s.stageKind === 'pour_water' ? acc + Math.max(0, Number(s.waterPct) || 0) : acc),
    0
  );
  return round1Local(sum);
}

export function normalizePourPercentages(steps: PourSequenceStep[]): PourSequenceStep[] {
  const pourIndices: number[] = [];
  let sum = 0;
  steps.forEach((s, idx) => {
    if (s.stageKind === 'pour_water') {
      pourIndices.push(idx);
      sum += Math.max(0, Number(s.waterPct) || 0);
    }
  });
  if (pourIndices.length === 0) return steps.map((s) => ({ ...s }));

  const result = steps.map((s) => ({ ...s }));
  let running = 0;
  pourIndices.forEach((stepIdx, i) => {
    const isLast = i === pourIndices.length - 1;
    if (isLast) {
      result[stepIdx].waterPct = Math.max(0, round1Local(100 - running));
    } else {
      const pct =
        sum > 0
          ? round1Local((Math.max(0, Number(result[stepIdx].waterPct) || 0) / sum) * 100)
          : round1Local(100 / pourIndices.length);
      result[stepIdx].waterPct = pct;
      running = round1Local(running + pct);
    }
  });
  return result;
}

export function detectIngredientOrder(sequence: PourSequence): 'coffee_first' | 'water_first' {
  const firstCoffee = sequence.steps.findIndex((s) => s.stageKind === 'dose_coffee');
  const firstWater = sequence.steps.findIndex((s) => s.stageKind === 'pour_water');
  if (firstWater !== -1 && (firstCoffee === -1 || firstWater < firstCoffee)) {
    return 'water_first';
  }
  return 'coffee_first';
}

export function flipImmersionIngredientOrder(
  sequence: PourSequence,
  targetOrder: 'coffee_first' | 'water_first'
): PourSequence {
  const current = detectIngredientOrder(sequence);
  if (current === targetOrder) return cloneSequence(sequence);

  const next = cloneSequence(sequence);
  const firstCoffee = next.steps.findIndex((s) => s.stageKind === 'dose_coffee');
  const firstWater = next.steps.findIndex((s) => s.stageKind === 'pour_water');

  // If flipping matches a built-in preset closely, keep custom flag accurate
  if (!sequence.isCustom && next.id === 'clever_water_first' && targetOrder === 'coffee_first') {
    return getPresetById('clever_coffee_first') || next;
  }
  if (!sequence.isCustom && next.id === 'clever_coffee_first' && targetOrder === 'water_first') {
    return getPresetById('clever_water_first') || next;
  }
  if (!sequence.isCustom && next.id === 'fp_water_first' && targetOrder === 'coffee_first') {
    return getPresetById('fp_coffee_first') || next;
  }
  if (!sequence.isCustom && next.id === 'fp_coffee_first' && targetOrder === 'water_first') {
    return getPresetById('fp_water_first') || next;
  }

  if (firstCoffee !== -1 && firstWater !== -1) {
    const coffee = next.steps[firstCoffee];
    const water = next.steps[firstWater];
    const presetPrefix = next.equipment === 'clever' ? 'clever' : next.equipment === 'frenchpress' ? 'fp' : null;
    const preset = presetPrefix ? getPresetById(`${presetPrefix}_${targetOrder}`) : undefined;
    for (const step of [coffee, water]) {
      const wording = preset?.steps.find((candidate) => candidate.stageKind === step.stageKind);
      if (wording) {
        const { labelEn, labelTr, cueEn, cueTr } = wording;
        Object.assign(step, { labelEn, labelTr, cueEn, cueTr });
      }
    }
    next.steps[firstCoffee] = water;
    next.steps[firstWater] = coffee;
  }

  next.isCustom = true;
  return next;
}

export function getAgitationKindFromStage(stageKind?: BrewStageKind): BrewAgitationKind | null {
  if (stageKind === 'swirl' || stageKind === 'stir' || stageKind === 'break_crust') {
    return stageKind;
  }
  return null;
}

export function hasCoffeeBeenDosedAtStep(
  milestones: BrewMilestone[],
  activeStepIdx: number
): boolean {
  if (milestones.length === 0) return true;
  const clamped = Math.min(Math.max(0, activeStepIdx), milestones.length - 1);
  const hasAnyDoseStep = milestones.some((m) => m.stageKind === 'dose_coffee');
  if (!hasAnyDoseStep) return true;
  for (let i = 0; i <= clamped; i++) {
    if (milestones[i].stageKind === 'dose_coffee') return true;
  }
  return false;
}

export function isVesselAddition(kind?: BrewStageKind): kind is 'add_ice' | 'bypass_water' {
  return kind === 'add_ice' || kind === 'bypass_water';
}

export function defaultAdditionGrams(kind: BrewStageKind, target: BrewTargetVessel = 'carafe'): number {
  return kind === 'add_ice' ? (target === 'cup' ? 60 : 100) : 50;
}

export function scalePourSequenceForCups(sequence: PourSequence, cupCount: number): PourSequence {
  if (!Number.isFinite(cupCount) || cupCount <= 1) {
    return cloneSequence(sequence);
  }
  return {
    ...sequence,
    steps: sequence.steps.map((step) => {
      if (!isVesselAddition(step.stageKind)) {
        return { ...step };
      }
      const target = step.targetVessel ?? 'carafe';
      const raw = Number(step.amountGrams);
      const baseAmount =
        Number.isFinite(raw) && raw >= 0
          ? raw
          : defaultAdditionGrams(step.stageKind, target);
      return {
        ...step,
        amountGrams: round1Local(baseAmount * cupCount),
      };
    }),
  };
}

export function formatVesselInstruction(template: string, lang: Language, equipment: BrewEquipmentKind,
  target: BrewTargetVessel, amount: number): string {
  const press = equipment === 'frenchpress';
  const vessel = lang === 'en'
    ? (target === 'cup' ? 'serving cup' : press ? 'French Press' : 'carafe')
    : (target === 'cup' ? 'servis fincanına' : press ? "French Press’e" : 'sürahiye');
  const source = lang === 'en' ? (press ? 'French Press' : 'carafe') : (press ? 'French Press’ten' : 'Sürahiden');
  const text = template.replaceAll('{vessel}', vessel).replaceAll('{source}', source).replaceAll('{amount}', String(amount));
  return lang === 'tr' && template.startsWith('{vessel}') ? text[0].toLocaleUpperCase('tr') + text.slice(1) : text;
}

function phaseSubtitleForKind(kind: BrewStageKind): { en: string; tr: string } {
  switch (kind) {
    case 'add_ice':
    case 'serve_cup':
    case 'bypass_water':
      return { en: TRANSLATIONS.en.vesselStage[kind].scene, tr: TRANSLATIONS.tr.vesselStage[kind].scene };
    case 'dose_coffee':
      return { en: 'Coffee Dosing', tr: 'Kahve Ekleme' };
    case 'pour_water':
      return { en: 'Water Pour', tr: 'Su Döküşü' };
    case 'swirl':
      return { en: 'Gentle Swirl', tr: 'Nazik Çalkalama' };
    case 'stir':
      return { en: 'Gentle Stir', tr: 'Nazik Karıştırma' };
    case 'break_crust':
      return { en: 'Break Crust & Skim', tr: 'Kabuk Kırma ve Köpük Alma' };
    case 'steep':
      return { en: 'Immersion Steep', tr: 'Daldırma Beklemesi' };
    case 'release':
      return { en: 'Valve Release', tr: 'Valf Açılışı' };
    case 'plunge':
      return { en: 'Mesh Plunge', tr: 'Yavaş Piston' };
  }
}

function interpolateCue(template: string, coffeeGrams: number, waterGrams: number): string {
  return template
    .replace(/\{coffee\}/g, String(round1Local(coffeeGrams)))
    .replace(/\{water\}/g, formatWaterCompact(waterGrams));
}

export function allocateStepDurations(weights: number[], targetTotal: number, totalWeight: number): number[] {
  if (targetTotal <= weights.length) return weights.map(() => 1);

  // Fix steps below the minimum first, then apportion the remaining budget.
  let remainingSec = targetTotal;
  let remainingWeight = totalWeight;
  for (const weight of [...weights].sort((a, b) => a - b)) {
    if (weight * remainingSec >= remainingWeight) break;
    remainingSec -= 1;
    remainingWeight -= weight;
  }

  const quotas = weights.map((weight) => Math.max(1, weight * remainingSec / remainingWeight));
  const durations = quotas.map(Math.floor);
  const secondsLeft = targetTotal - durations.reduce((sum, duration) => sum + duration, 0);
  const byRemainder = quotas
    .map((quota, index) => ({ index, remainder: quota - durations[index] }))
    .sort((a, b) => b.remainder - a.remainder);
  for (const { index } of byRemainder.slice(0, secondsLeft)) {
    durations[index] += 1;
  }
  return durations;
}

/**
 * Compiles any PourSequence into timed, gram-accurate BrewMilestones.
 * Guarantees:
 * - Percentages auto-normalize so final pour lands cleanly on exact `waterGrams` (zero drift).
 * - Carafe bypass increases scale weight independently of brewing percentages; cup bypass is off scale.
 * - Monotonically increasing `[startSec, endSec]` intervals.
 */
export function compileSequenceToMilestones(
  sequence: PourSequence,
  coffeeGrams: number,
  waterGrams: number,
  targetDurationOverrideSec?: number
): BrewMilestone[] {
  const safeCoffee = round1Local(Math.max(1, coffeeGrams));
  const safeWater = round2Local(Math.max(10, waterGrams));
  const steps = sequence.steps.length > 0 ? sequence.steps : getDefaultSequenceForEquipment(sequence.equipment).steps;

  // Normalize water percentages across pour steps so final pour hits exact safeWater
  const normalizedSteps = normalizePourPercentages(steps);
  const pourIndices = normalizedSteps
    .map((s, idx) => (s.stageKind === 'pour_water' ? idx : -1))
    .filter((idx) => idx >= 0);
  const lastPourIdx = pourIndices.length > 0 ? pourIndices[pourIndices.length - 1] : -1;

  // Compute duration scaling only when caller provided a different explicit override
  const resolvedStepTimings = normalizedSteps.map((s) => resolveStepPourAndWaitDurations(s));
  const rawDurations = resolvedStepTimings.map((timing) => timing.totalDurationSec);
  const rawDurationSum = rawDurations.reduce((sum, duration) => sum + duration, 0);
  const shouldScale =
    targetDurationOverrideSec !== undefined &&
    Number.isFinite(targetDurationOverrideSec) &&
    targetDurationOverrideSec > 0 &&
    Math.round(targetDurationOverrideSec) !== rawDurationSum;
  const targetTotal = shouldScale ? Math.round(targetDurationOverrideSec!) : rawDurationSum;
  const durationScale = shouldScale && rawDurationSum > 0 ? targetTotal / rawDurationSum : 1;
  const durations = shouldScale ? allocateStepDurations(rawDurations, targetTotal, rawDurationSum) : rawDurations;

  let cursorSec = 0;
  let cumulativeWater = 0;
  let carafeBypass = 0;
  let carafeIce = 0;

  return normalizedSteps.map((step, idx) => {
    const stepTiming = resolvedStepTimings[idx];
    const scaledDur = durations[idx];

    const startSec = cursorSec;
    const endSec = startSec + scaledDur;
    cursorSec = endSec;

    let pourAmountGrams = 0;
    let targetWeightGrams = cumulativeWater;
    let pourDurationSec: number | undefined = undefined;
    let waitDurationSec: number | undefined = undefined;
    let pourEndSec: number | undefined = undefined;

    const addition = isVesselAddition(step.stageKind);
    const targetVessel = step.targetVessel ?? 'carafe';
    const rawAmount = Number(step.amountGrams);
    const amountGrams = Number.isFinite(rawAmount) && rawAmount >= 0
      ? round1Local(rawAmount) : defaultAdditionGrams(step.stageKind, targetVessel);

    if (step.stageKind === 'pour_water') {
      const pct = Math.max(0, Number(step.waterPct) || 0);
      if (idx === lastPourIdx) {
        pourAmountGrams = Math.max(0, round2Local(safeWater + carafeBypass + carafeIce - cumulativeWater));
        cumulativeWater = round2Local(safeWater + carafeBypass + carafeIce);
      } else {
        pourAmountGrams = round1Local((safeWater * pct) / 100);
        cumulativeWater = Math.min(round2Local(safeWater + carafeBypass + carafeIce), round2Local(cumulativeWater + pourAmountGrams));
      }
      targetWeightGrams = cumulativeWater;

      if (!shouldScale) {
        pourDurationSec = stepTiming.pourDurationSec;
        waitDurationSec = stepTiming.waitDurationSec;
      } else if (stepTiming.waitDurationSec === 0) {
        pourDurationSec = scaledDur;
        waitDurationSec = 0;
      } else if (scaledDur <= 1) {
        pourDurationSec = 1;
        waitDurationSec = 0;
      } else {
        const scaledPour = Math.round(stepTiming.pourDurationSec * durationScale);
        pourDurationSec = Math.max(1, Math.min(scaledDur - 1, scaledPour));
        waitDurationSec = Math.max(0, scaledDur - pourDurationSec);
      }
      pourEndSec = startSec + pourDurationSec;
    } else if (step.stageKind === 'bypass_water') {
      pourAmountGrams = amountGrams;
      pourDurationSec = scaledDur;
      waitDurationSec = 0;
      pourEndSec = endSec;
      if (targetVessel === 'carafe') {
        carafeBypass += amountGrams;
        cumulativeWater = round2Local(cumulativeWater + amountGrams);
        targetWeightGrams = cumulativeWater;
      }
    } else if (step.stageKind === 'add_ice') {
      pourDurationSec = scaledDur;
      waitDurationSec = 0;
      pourEndSec = endSec;
      if (targetVessel === 'carafe') {
        carafeIce += amountGrams;
        cumulativeWater = round2Local(cumulativeWater + amountGrams);
        targetWeightGrams = cumulativeWater;
      }
    }

    const render = (template: string, lang: Language) => {
      const text = interpolateCue(template, safeCoffee, safeWater);
      return addition || step.stageKind === 'serve_cup'
        ? formatVesselInstruction(text, lang, sequence.equipment, targetVessel, amountGrams)
        : text;
    };

    const sub = phaseSubtitleForKind(step.stageKind);
    return {
      id: `m${idx + 1}_${step.id}`,
      stepNumber: idx + 1,
      title: `Step ${idx + 1}: ${render(step.labelEn, 'en')}`,
      titleTr: `Adım ${idx + 1}: ${render(step.labelTr, 'tr')}`,
      phaseSubtitle: sub.en,
      phaseSubtitleTr: sub.tr,
      targetWeightGrams,
      pourAmountGrams,
      startSec,
      endSec,
      pourDurationSec,
      waitDurationSec,
      pourEndSec,
      waterPct: step.stageKind === 'pour_water' ? step.waterPct : undefined,
      ...(addition && { targetVessel, amountGrams }),
      cue: render(step.cueEn, 'en'),
      cueTr: render(step.cueTr, 'tr'),
      stageKind: step.stageKind,
    };
  });
}

/**
 * Concise metadata string for Recipe Cards and Brew Logs (unboxed typography separated by ·).
 */
export function summarizePourSequence(
  sequence: PourSequence,
  waterGrams: number,
  lang: Language
): string {
  const name = lang === 'tr' ? sequence.nameTr : sequence.nameEn;
  const milestones = compileSequenceToMilestones(sequence, 20, waterGrams);
  const pourMilestones = milestones.filter((m) => m.stageKind === 'pour_water' && m.pourAmountGrams > 0);

  if (pourMilestones.length >= 2) {
    const weights = pourMilestones.map((m) => formatWaterCompact(m.targetWeightGrams)).join('→');
    const poursLabel =
      lang === 'tr'
        ? `${pourMilestones.length} Döküş`
        : `${pourMilestones.length} Pours`;
    const actions = sequence.steps.flatMap(({ stageKind }) =>
      isVesselAddition(stageKind) || stageKind === 'serve_cup' ? [TRANSLATIONS[lang].vesselStage[stageKind].mode] : []);
    const suffix = [...new Set(actions)].join(' · ');
    return `${name} · ${poursLabel} · ${weights}g${suffix ? ' · ' + suffix : ''}`;
  }

  const order = detectIngredientOrder(sequence);
  const orderLabel =
    lang === 'tr'
      ? order === 'water_first'
        ? 'Önce Su'
        : 'Önce Kahve'
      : order === 'water_first'
      ? 'Water-First'
      : 'Coffee-First';

  const actions = milestones
    .filter((m) => isVesselAddition(m.stageKind) || m.stageKind === 'serve_cup' || m.stageKind === 'swirl' || m.stageKind === 'stir' || m.stageKind === 'break_crust' || m.stageKind === 'release' || m.stageKind === 'plunge')
    .slice(0, 2)
    .map((m) => (lang === 'tr' ? m.phaseSubtitleTr : m.phaseSubtitle));

  if (actions.length > 0) {
    return `${name} · ${orderLabel} · ${actions.join(' → ')}`;
  }
  return `${name} · ${orderLabel} · ${formatWaterCompact(waterGrams)}g`;
}

/**
 * Ultra-compact pour step strip for 1:1 Printable Recipe Stickers (DOM + 880×880 Canvas).
 */
export function summarizePourSequenceCompact(
  sequence: PourSequence,
  waterGrams: number,
  lang: Language
): string {
  const shortTag = lang === 'tr' ? sequence.shortTagTr : sequence.shortTagEn;
  const milestones = compileSequenceToMilestones(sequence, 20, waterGrams);
  const pourMilestones = milestones.filter((m) => m.stageKind === 'pour_water' && m.pourAmountGrams > 0);

  const lastVesselAction = milestones.slice().reverse().find((m) => isVesselAddition(m.stageKind) || m.stageKind === 'serve_cup');
  if (pourMilestones.length >= 2) {
    const weights = pourMilestones.map((m) => formatWaterCompact(m.targetWeightGrams)).join('→');
    const kind = lastVesselAction?.stageKind;
    const suffix = kind && (kind === 'serve_cup' || isVesselAddition(kind)) ? ` · ${TRANSLATIONS[lang].vesselStage[kind].mode}` : '';
    return `${shortTag} · ${weights}g${suffix}`;
  }

  const order = detectIngredientOrder(sequence);
  const orderLabel =
    lang === 'tr'
      ? order === 'water_first'
        ? 'Önce Su'
        : 'Önce Kahve'
      : order === 'water_first'
      ? 'Water-1st'
      : 'Coffee-1st';
  const finishStep = lastVesselAction ?? milestones.find((m) => m.stageKind === 'release' || m.stageKind === 'plunge' || m.stageKind === 'break_crust');
  const finishText = finishStep
    ? lang === 'tr'
      ? finishStep.phaseSubtitleTr
      : finishStep.phaseSubtitle
    : `${formatWaterCompact(waterGrams)}g`;

  return `${orderLabel} · ${shortTag} · ${finishText}`;
}

export function createDefaultStepForKind(
  stageKind: BrewStageKind,
  equipment: BrewEquipmentKind,
  targetVessel: BrewTargetVessel = 'carafe'
): PourSequenceStep {
  const id = `step_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  switch (stageKind) {
    case 'add_ice':
    case 'bypass_water':
    case 'serve_cup': {
      const en = TRANSLATIONS.en.vesselStage[stageKind];
      const tr = TRANSLATIONS.tr.vesselStage[stageKind];
      return {
        id, stageKind, labelEn: en.heading, labelTr: tr.heading, cueEn: en.cue, cueTr: tr.cue,
        durationSec: stageKind === 'add_ice' ? 12 : stageKind === 'bypass_water' ? 18 : 15,
        ...(isVesselAddition(stageKind) && { targetVessel, amountGrams: defaultAdditionGrams(stageKind, targetVessel) }),
      };
    }
    case 'dose_coffee':
      return {
        id,
        stageKind,
        labelEn: 'Add Coffee Grounds',
        labelTr: 'Kahveyi Ekle',
        cueEn: 'Add {coffee}g of freshly ground coffee evenly, then tare the scale to 0g.',
        cueTr: '{coffee} g taze öğütülmüş kahveyi eşitçe ekleyin ve tartıyı sıfırlayın (dara).',
        durationSec: 12,
      };
    case 'pour_water':
      return {
        id,
        stageKind,
        labelEn: equipment === 'v60' ? 'Controlled Pour' : 'Pour Hot Water',
        labelTr: equipment === 'v60' ? 'Kontrollü Döküş' : 'Sıcak Su Dök',
        cueEn: 'Pour smoothly in steady concentric spirals to target weight.',
        cueTr: 'Hedef ağırlığa kadar yavaş ve düzenli bir akışla dökün.',
        durationSec: 40,
        pourDurationSec: 14,
        waitDurationSec: 26,
        waterPct: 20,
      };
    case 'swirl':
      return {
        id,
        stageKind,
        labelEn: 'Gentle Swirl',
        labelTr: 'Nazik Çalkalama',
        cueEn: 'Give the brewer a gentle circular swirl to level the coffee bed.',
        cueTr: 'Kahve yatağını eşitlemek için demleyiciyi nazikçe dairesel çalkalayın.',
        durationSec: 8,
      };
    case 'stir':
      return {
        id,
        stageKind,
        labelEn: 'Gentle Stir',
        labelTr: 'Nazik Karıştırma',
        cueEn: 'Stir gently 3–4 times with a spoon to submerge floating grounds.',
        cueTr: 'Üstte kalan kahveyi ıslatmak için kaşıkla 3–4 kez nazikçe karıştırın.',
        durationSec: 10,
      };
    case 'break_crust':
      return {
        id,
        stageKind,
        labelEn: 'Break Crust & Skim',
        labelTr: 'Kabuğu Kır ve Köpüğü Al',
        cueEn: 'Break the floating coffee crust gently and skim surface foam with two spoons.',
        cueTr: 'Üst kabuğu nazikçe kırın ve yüzeydeki köpüğü iki kaşıkla alın.',
        durationSec: 20,
      };
    case 'steep':
      return {
        id,
        stageKind,
        labelEn: 'Immersion Steep',
        labelTr: 'Daldırma Beklemesi',
        cueEn: 'Allow the brew to steep undisturbed for balanced sweetness.',
        cueTr: 'Dengeli tatlılık için karıştırmadan demlenmeye bırakın.',
        durationSec: 90,
      };
    case 'release':
      return {
        id,
        stageKind,
        labelEn: 'Valve Release & Drawdown',
        labelTr: 'Valf Açılışı ve Süzülme',
        cueEn: 'Set the Clever Dripper on the carafe to open the valve and draw down.',
        cueTr: 'Valfi açmak için Clever Dripper’ı sürahinin üzerine yerleştirin.',
        durationSec: 40,
      };
    case 'plunge':
      return {
        id,
        stageKind,
        labelEn: 'Slow Plunge',
        labelTr: 'Pistonu Yavaşça İndirme',
        cueEn: 'Press the metal plunger down slowly and steadily, then serve.',
        cueTr: 'Metal filtre pistonunu yavaşça aşağı indirin ve servis edin.',
        durationSec: 25,
      };
  }
}

export interface RecipeStepMeta {
  totalDurationSec: number;
  timeLabel: string;
  pourCount: number;
  stepCount: number;
  ingredientOrder: 'water_first' | 'coffee_first';
  shortTagEn: string;
  shortTagTr: string;
  structureSummaryEn: string;
  structureSummaryTr: string;
}

function formatMmSsPadded(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
}

/**
 * Derives pour count, step count, ingredient order, and total duration directly
 * from a PourSequence's steps so recipe cards and headers never drift out of sync.
 */
export function deriveRecipeStepMeta(sequence: PourSequence): RecipeStepMeta {
  const totalDurationSec = getSequenceTotalDurationSec(sequence);
  const mmss = formatMmSsPadded(totalDurationSec);
  const timeLabel = mmss.replace(/^0/, '');
  const pourCount = sequence.steps.filter((s) => s.stageKind === 'pour_water').length;
  const stepCount = sequence.steps.length;
  const ingredientOrder = detectIngredientOrder(sequence);
  const isImmersion = sequence.equipment === 'clever' || sequence.equipment === 'frenchpress';

  let shortTagEn: string;
  let shortTagTr: string;
  if (pourCount >= 2) {
    shortTagEn = `${pourCount} Pours`;
    shortTagTr = `${pourCount} Döküş`;
  } else if (isImmersion) {
    shortTagEn = ingredientOrder === 'water_first' ? 'Water-First' : 'Coffee-First';
    shortTagTr = ingredientOrder === 'water_first' ? 'Önce Su' : 'Önce Kahve';
  } else {
    shortTagEn = `${pourCount} ${pourCount === 1 ? 'Pour' : 'Pours'}`;
    shortTagTr = `${pourCount} Döküş`;
  }

  return {
    totalDurationSec,
    timeLabel,
    pourCount,
    stepCount,
    ingredientOrder,
    shortTagEn,
    shortTagTr,
    structureSummaryEn: `${shortTagEn} · ${stepCount} ${stepCount === 1 ? 'step' : 'steps'} · ${mmss}`,
    structureSummaryTr: `${shortTagTr} · ${stepCount} adım · ${mmss}`,
  };
}

/**
 * Compares two step arrays by stage kind, resolved pour/wait/total durations, and water %.
 */
export function areSequenceStepsEqual(
  a: PourSequenceStep[],
  b: PourSequenceStep[]
): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const sa = a[i];
    const sb = b[i];
    if (sa.stageKind !== sb.stageKind) return false;
    if (isVesselAddition(sa.stageKind)) {
      if ((sa.targetVessel ?? 'carafe') !== (sb.targetVessel ?? 'carafe')) return false;
      if ((sa.amountGrams ?? defaultAdditionGrams(sa.stageKind, sa.targetVessel)) !==
          (sb.amountGrams ?? defaultAdditionGrams(sb.stageKind, sb.targetVessel))) return false;
    }
    const ta = resolveStepPourAndWaitDurations(sa);
    const tb = resolveStepPourAndWaitDurations(sb);
    if (
      ta.pourDurationSec !== tb.pourDurationSec ||
      ta.waitDurationSec !== tb.waitDurationSec ||
      ta.totalDurationSec !== tb.totalDurationSec
    ) {
      return false;
    }
    if (sa.stageKind === 'pour_water') {
      const pctA = Math.round((Number(sa.waterPct) || 0) * 10);
      const pctB = Math.round((Number(sb.waterPct) || 0) * 10);
      if (pctA !== pctB) return false;
    }
  }
  return true;
}

/**
 * Finds a built-in preset matching the given sequence's equipment and exact steps.
 */
export function findMatchingBuiltInPreset(sequence: PourSequence): PourSequence | undefined {
  const found = POUR_SEQUENCE_PRESETS.find(
    (p) => p.equipment === sequence.equipment && areSequenceStepsEqual(p.steps, sequence.steps)
  );
  return found ? cloneSequence(found) : undefined;
}
