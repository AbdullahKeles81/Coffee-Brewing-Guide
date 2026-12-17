export type Language = 'en' | 'tr';

export type TabId = 'brew' | 'calculator' | 'recipes' | 'log' | 'coffees' | 'admin';

export type BrewTargetVessel = 'carafe' | 'cup';

export type BrewVisualPhase =
  | 'idle'
  | 'dosing'
  | 'pouring'
  | 'agitating'
  | 'waiting'
  | 'draining'
  | 'adding_ice'
  | 'bypass_water'
  | 'serving'
  | 'ready';

export type BrewEquipmentKind = 'v60' | 'clever' | 'frenchpress';

export type AchievementId =
  | 'recipe_engineer' | 'morning_ritual' | 'night_owl' | 'sticker_customizer'
  | 'sticker_collector_10' | 'sticker_collector_50' | 'sticker_collector_100'
  | 'regular_10' | 'regular_50' | 'regular_100'
  | 'comparison_maniac' | 'versatile' | 'impatient';

export interface AchievementProgressCounters {
  customRecipesBuilt: number;
  customPhotoStickers: number;
  stickerDownloads: number;
  totalRealBrews: number;
  nightBrews: number;
  skippedBlooms: number;
  morningBrewDates: string[];
  brewedMethods: BrewEquipmentKind[];
  dailyTimerRuns: Record<string, string[]>;
}

export interface AchievementState {
  unlocked: Partial<Record<AchievementId, string>>;
  counters: AchievementProgressCounters;
}

export type BrewAgitationKind = 'swirl' | 'stir' | 'break_crust';

export type BrewStageKind =
  | 'dose_coffee'
  | 'pour_water'
  | 'swirl'
  | 'stir'
  | 'break_crust'
  | 'steep'
  | 'release'
  | 'plunge'
  | 'add_ice'
  | 'bypass_water'
  | 'serve_cup';

export type BrewStepSubPhase = 'idle' | 'pouring' | 'waiting' | 'active' | 'complete';

export interface PourSequenceStep {
  id: string;
  stageKind: BrewStageKind;
  labelEn: string;
  labelTr: string;
  cueEn: string;
  cueTr: string;
  durationSec: number;
  pourDurationSec?: number;
  /** Wait/bloom/drawdown pause duration in seconds after pouring finishes */
  waitDurationSec?: number;
  /** Percentage of total water weight (0–100) for pour_water steps */
  waterPct?: number;
  targetVessel?: BrewTargetVessel;
  amountGrams?: number;
}

export interface PourSequence {
  id: string;
  equipment: BrewEquipmentKind;
  nameEn: string;
  nameTr: string;
  shortTagEn: string;
  shortTagTr: string;
  isCustom?: boolean;
  steps: PourSequenceStep[];
}

export type TipPlacement =
  | 'calculator_advice'
  | 'home_flow'
  | 'recipes_curator'
  | 'recipes_taste'
  | 'custom';

export interface BrewTip {
  id: string;
  placement: TipPlacement;
  titleEn: string;
  titleTr: string;
  bodyEn: string;
  bodyTr: string;
  categoryEn?: string;
  categoryTr?: string;
  actionEn?: string;
  actionTr?: string;
  enabled: boolean;
  isBuiltIn?: boolean;
  updatedAt: string;
}

export type DripperType =
  | 'Conical'
  | 'Flat Bed'
  | 'Immersion'
  | 'Hybrid'
  | 'Steep & Release'
  | 'Full Immersion';

export type GrindSize = 'Fine' | 'Med-Fine' | 'Medium' | 'Med-Coarse' | 'Coarse';

export interface DripperMethod {
  id: string;
  name: string;
  type: string;
  description: string;
  descriptionTr?: string;
  ratioVal: number;
  ratioNote: string;
  ratioNoteTr?: string;
  tempC: number;
  tempNote: string;
  grind: GrindSize;
  grindNote: string;
  baseWaterMl: number;
  targetDurationSec: number;
  flowTitle: string;
  flowTitleTr?: string;
  flowNote: string;
  flowNoteTr?: string;
  iconName: string;
  photoUrl?: string;
  isCustom?: boolean;
}

export interface RoastProfile {
  id: string;
  name: string;
  originNote: string;
  originNoteTr?: string;
  process: string;
  varietal: string;
  roastLevel: string;
  roastDate?: string;
  restedDays: number;
  tastingNotes: string[];
  tastingNotesTr?: string[];
  photoUrl: string;
}

export interface Recipe {
  id: string;
  method: string;
  tag: string;
  tagTr?: string;
  title: string;
  titleTr?: string;
  desc: string;
  descTr?: string;
  ratio: string;
  dose: string;
  grind: string;
  grindNote: string;
  time: string;
  timeNote: string;
  timeNoteTr?: string;
  temp: string;
  tempTr?: string;
  points: number;
  saved: boolean;
  pourSequenceId?: string;
  pourSequence?: PourSequence;
}

export interface BrewMilestone {
  id: string;
  stepNumber: number;
  title: string;
  titleTr: string;
  phaseSubtitle: string;
  phaseSubtitleTr: string;
  targetWeightGrams: number;
  pourAmountGrams: number;
  startSec: number;
  endSec: number;
  cue: string;
  cueTr: string;
  stageKind?: BrewStageKind;
  pourDurationSec?: number;
  waitDurationSec?: number;
  /** Elapsed second when active pouring completes and wait/bloom phase begins */
  pourEndSec?: number;
  waterPct?: number;
  targetVessel?: BrewTargetVessel;
  amountGrams?: number;
}

export interface ActiveSessionConfig {
  id: string;
  recipeKey?: string;
  fromDemoLog?: boolean;
  title: string;
  subtitle: string;
  methodId: string;
  methodLabel: string;
  equipmentKind?: BrewEquipmentKind;
  coffeeGrams: number;
  waterGrams: number;
  ratioText: string;
  tempC: number;
  tempLabel: string;
  grindLabel: string;
  grindDetail: string;
  roastName: string;
  targetDurationSec: number;
  milestones: BrewMilestone[];
  pourSequenceName?: string;
  pourSequence?: PourSequence;
  cupCount?: number;
}

export type BrewTasteTag = 'sour' | 'balanced' | 'bitter';
export type BrewStrengthTag = 'weak' | 'ideal' | 'strong';

export interface BrewLogEntry {
  targetDurationSec?: number;
  tasteTag?: BrewTasteTag;
  strengthTag?: BrewStrengthTag;
  isDemo?: boolean;
  id: string;
  score: number;
  coffeeName: string;
  methodId: string;
  methodLabel: string;
  brewedAt?: string;
  dateLabel: string;
  dateLabelTr?: string;
  durationSec: number;
  durationLabel: string;
  /** Final on-scale water including carafe bypass. waterGrams remains the extraction recipe for replay. */
  finalWaterGrams?: number;
  coffeeGrams: number;
  waterGrams: number;
  tempC: number;
  tds: string;
  notes: string;
  notesTr?: string;
  grind: string;
  ratio: string;
  pourSequenceName?: string;
  pourSequenceNameTr?: string;
  pourSequence?: PourSequence;
}

export const CUP_CAPACITY_ML = 350;

export interface CupVisualState {
  visible: boolean;
  hasIce: boolean;
  iceAddCount: number;
  iceGrams: number;
  servedMl: number;
  bypassAddedMl: number;
  fillProgress: number;
  scaleWeightGrams: number;
  scaleLabel: 'READY' | 'ICE' | 'BYPASS' | 'SERVE' | 'DONE';
}

export type StickerTemplate = 'roaster' | 'polaroid' | 'stamp';
export type StickerFormat = 'PNG' | 'JPG';
export type StickerLayout = 'card' | 'story';
