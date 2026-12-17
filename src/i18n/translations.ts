import type { Language } from '../types/brew.ts';

interface DialInTranslations {
  prompt: string;
  score: string;
  taste: string;
  strength: string;
  tags: Record<'sour' | 'balanced' | 'bitter' | 'weak' | 'ideal' | 'strong', string>;
  awaitingDrawdown: string;
  drawdownDone: string;
  greatScore: string;
  actual: string;
  derive: string;
  saved: string;
  saveRealized: string;
  derivedTag: string;
  derivedDescription: (time: string) => string;
  signedSeconds: (seconds: number) => string;
  slow: (delta: string) => string;
  fast: (delta: string) => string;
  coarser: string;
  finer: string;
  bitterAdvice: string;
  sourAdvice: string;
  weakAdvice: string;
  strongAdvice: string;
  keepSetup: string;
  greatShift: string;
  neutral: string;
  closer: (seconds: number) => string;
  further: (seconds: number) => string;
  steady: string;
}

const tutorialEn = {
  open: 'App Tutorial & Guide',
  kicker: 'Getting Started',
  switchLanguage: 'Türkçe',
  closeAria: 'Close the app tutorial',
  topics: 'Jump to a topic',
  library: 'From your recipes',
  bonus: 'Two more to try',
  add: '+ Add to My Recipes',
  added: 'Added ✓',
  full: 'You have 200 recipes. Remove one to make room for another.',
  reminder: 'Reopen anytime from Profile / Settings → App Tutorial & Guide.',
  skip: 'Skip Tour',
  back: 'Back',
  next: 'Next Step',
  finish: 'Finish Tour',
};

const tutorialTr: typeof tutorialEn = {
  open: 'Uygulama Rehberi (Tutorial)',
  kicker: 'Başlangıç Rehberi',
  switchLanguage: 'English',
  closeAria: 'Uygulama rehberini kapat',
  topics: 'Bir konuya geç',
  library: 'Tariflerinden seçtiklerimiz',
  bonus: 'Deneyebileceğin iki yeni tarif',
  add: '+ Tariflerime Ekle',
  added: 'Eklendi ✓',
  full: '200 tarifin var. Yenisini eklemek için bir tarifi silerek yer açabilirsin.',
  reminder: 'Rehberi istediğin zaman Profil / Ayarlar → Uygulama Rehberi (Tutorial) yoluyla açabilirsin.',
  skip: 'Turu Geç',
  back: 'Önceki',
  next: 'Sonraki Adım',
  finish: 'Demlemeye Başla!',
};

const backupImportEn = {
  button: 'Import JSON',
  title: 'Import a JSON backup',
  close: 'Close backup import',
  pick: 'Choose a JSON backup up to 5 MB',
  file_too_large: 'This file exceeds 5 MB.',
  invalid_json: 'Couldn’t read this JSON file.',
  invalid_backup_format: 'Invalid backup. Choose a Drip & Ratio export with valid entries.',
  empty_backup: 'This backup has no entries to import.',
  checking: 'Checking cloud vault…',
  refresh: 'Device data changed. Review the latest comparison',
  local: 'No cloud vault connected. Comparing with data on this device.',
  found: 'Cloud record found',
  connected: 'Comparing with the latest cloud data and unsynced edits.',
  not_found: 'Cloud record not found. Comparing with this device.',
  offline: 'Offline. Comparing with this device.',
  error: 'Cloud vault unreachable. Comparing with this device.',
  retry: 'Changes will sync when the vault is reachable again.',
  invalid_code: 'Invalid vault code.',
  checkCode: 'Check an existing cloud vault code',
  code: 'Vault code',
  check: 'Check',
  compare: 'Compare with this vault',
  readOnly: 'Read-only cloud comparison. Return to device data to import.',
  back: 'Return to device data',
  matches: 'JSON backup matches your current data.',
  matchesCloud: 'JSON backup matches this vault.',
  newOnly: 'New Only',
  include: 'Include Conflicts',
  clearAll: 'Clear All',
  select: 'Select All',
  clear: 'Clear',
  roasts: 'Coffees',
  drippers: 'Brewers',
  recipes: 'Recipes',
  logs: 'Brew Logs',
  added: 'New',
  different: 'Different',
  kept: 'Kept',
  preserved: 'existing entries missing from JSON will be preserved.',
  removed: 'existing entries will be removed.',
  prefs: 'Preferences',
  badges: 'Achievements / Badges (Merge)',
  restore: 'Full Restore (remove items missing from JSON)',
  warning: 'This deletes missing entries and unchecked conflicts. Matching entries stay. At least one coffee and brewer will remain.',
  cloudWarning: 'This will also replace the connected cloud vault.',
  apply: 'Import Selected',
  dismiss: 'Dismiss import summary',
  yes: 'Yes',
  no: 'No',
  steps: 'steps',
  uploaded: 'Uploaded photo',
  changed: 'Updated',
  summary: (added: number, updated: number, removed: number, settings: number) =>
    `Backup imported · ${added} new · ${updated} updated · ${removed} removed · ${settings} settings`,
  fields: {
    name: 'Name',
    originNote: 'Origin',
    process: 'Process',
    varietal: 'Varietal',
    roastLevel: 'Roast level',
    roastDate: 'Roast date',
    restedDays: 'Days rested',
    tastingNotes: 'Tasting notes',
    photoUrl: 'Photo',
    title: 'Title',
    method: 'Method',
    ratio: 'Ratio',
    dose: 'Dose',
    grind: 'Grind',
    temp: 'Temperature',
    points: 'Points',
    saved: 'Saved',
    pourSequence: 'Pour sequence',
    pourSequenceName: 'Sequence name',
    pourSequenceId: 'Sequence preset',
    tag: 'Tag',
    desc: 'Description',
    time: 'Time',
    timeNote: 'Time note',
    grindNote: 'Grind note',
    type: 'Type',
    ratioNote: 'Ratio note',
    tempNote: 'Temperature note',
    baseWaterMl: 'Yield',
    targetDurationSec: 'Target time',
    flowTitle: 'Flow',
    flowNote: 'Flow note',
    iconName: 'Icon',
    isCustom: 'Custom',
    coffeeName: 'Coffee',
    methodLabel: 'Brewer',
    score: 'Score',
    durationSec: 'Duration',
    durationLabel: 'Duration label',
    coffeeGrams: 'Coffee dose',
    waterGrams: 'Water',
    finalWaterGrams: 'Final water',
    notes: 'Notes',
    tasteTag: 'Taste',
    strengthTag: 'Strength',
    brewedAt: 'Brewed at',
    dateLabel: 'Date',
    tds: 'TDS',
    isDemo: 'Demo',
    lang: 'Language',
    tempUnit: 'Temperature unit',
    activeRoastId: 'Active coffee',
    activeDripperId: 'Active brewer',
    selectedRecipes: 'Selected recipes',
  },
};

const backupImportTr: typeof backupImportEn = {
  button: 'JSON Yükle',
  title: 'JSON yedeğini içe aktar',
  close: 'Yedek içe aktarmayı kapat',
  pick: 'En fazla 5 MB boyutunda bir JSON yedeği seçin',
  file_too_large: 'Bu dosya 5 MB sınırını aşıyor.',
  invalid_json: 'JSON dosyası okunamadı.',
  invalid_backup_format: 'Geçersiz yedek. Geçerli kayıtlar içeren bir Drip & Ratio dosyası seçin.',
  empty_backup: 'Bu yedekte içe aktarılacak kayıt yok.',
  checking: 'Bulut kasası kontrol ediliyor…',
  refresh: 'Cihaz verileri değişti. Güncel karşılaştırmayı inceleyin',
  local: 'Bulut kasası bağlı değil. Bu cihazdaki verilerle karşılaştırılıyor.',
  found: 'Bulut kaydı bulundu',
  connected: 'Güncel bulut verileri ve eşitlenmemiş değişikliklerle karşılaştırılıyor.',
  not_found: 'Bulut kaydı bulunamadı. Bu cihazla karşılaştırılıyor.',
  offline: 'Çevrimdışısınız. Bu cihazla karşılaştırılıyor.',
  error: 'Bulut kasasına ulaşılamıyor. Bu cihazla karşılaştırılıyor.',
  retry: 'Kasaya yeniden erişildiğinde değişiklikler eşitlenecek.',
  invalid_code: 'Geçersiz kasa kodu.',
  checkCode: 'Mevcut bulut kasasını kodla kontrol et',
  code: 'Kasa kodu',
  check: 'Kontrol et',
  compare: 'Bu kasayla karşılaştır',
  readOnly: 'Bulut karşılaştırması salt okunur. İçe aktarmak için cihaz verilerine dönün.',
  back: 'Cihaz verilerine dön',
  matches: 'JSON yedeği mevcut verilerinizle eşleşiyor.',
  matchesCloud: 'JSON yedeği bu kasayla eşleşiyor.',
  newOnly: 'Yalnızca Yenileri Seç',
  include: 'Çakışanları da Seç',
  clearAll: 'Seçimi Temizle',
  select: 'Tümünü Seç',
  clear: 'Temizle',
  roasts: 'Kahveler',
  drippers: 'Demleyiciler',
  recipes: 'Tarifler',
  logs: 'Demleme Kayıtları',
  added: 'Yeni',
  different: 'Farklı',
  kept: 'Korunan',
  preserved: 'mevcut kayıt JSON’da yok ve korunacak.',
  removed: 'mevcut kayıt silinecek.',
  prefs: 'Tercihler',
  badges: 'Başarılar / Rozetler (Birleştir)',
  restore: 'Tam Geri Yükleme (JSON’da olmayanları sil)',
  warning: 'Eksik kayıtlar ve seçilmeyen çakışmalar silinir. Eşleşen kayıtlar ile en az bir kahve ve demleyici korunur.',
  cloudWarning: 'Bağlı bulut kasasının içeriği de değiştirilecek.',
  apply: 'Seçilenleri İçe Aktar',
  dismiss: 'İçe aktarma özetini kapat',
  yes: 'Evet',
  no: 'Hayır',
  steps: 'adım',
  uploaded: 'Yüklenen fotoğraf',
  changed: 'Güncellendi',
  summary: (added: number, updated: number, removed: number, settings: number) =>
    `Yedek içe aktarıldı · ${added} yeni · ${updated} güncellenen · ${removed} silinen · ${settings} ayar`,
  fields: {
    name: 'Ad',
    originNote: 'Menşei',
    process: 'İşleme',
    varietal: 'Varyete',
    roastLevel: 'Kavurma derecesi',
    roastDate: 'Kavurma tarihi',
    restedDays: 'Dinlenme günü',
    tastingNotes: 'Tadım notları',
    photoUrl: 'Fotoğraf',
    title: 'Başlık',
    method: 'Yöntem',
    ratio: 'Oran',
    dose: 'Doz',
    grind: 'Öğütüm',
    temp: 'Sıcaklık',
    points: 'Puan',
    saved: 'Kaydedildi',
    pourSequence: 'Döküş sırası',
    pourSequenceName: 'Döküş adı',
    pourSequenceId: 'Döküş şablonu',
    tag: 'Etiket',
    desc: 'Açıklama',
    time: 'Süre',
    timeNote: 'Süre notu',
    grindNote: 'Öğütüm notu',
    type: 'Tür',
    ratioNote: 'Oran notu',
    tempNote: 'Sıcaklık notu',
    baseWaterMl: 'Miktar',
    targetDurationSec: 'Hedef süre',
    flowTitle: 'Akış',
    flowNote: 'Akış notu',
    iconName: 'Simge',
    isCustom: 'Özel',
    coffeeName: 'Kahve',
    methodLabel: 'Demleyici',
    score: 'Puan',
    durationSec: 'Süre',
    durationLabel: 'Süre etiketi',
    coffeeGrams: 'Kahve dozu',
    waterGrams: 'Su',
    finalWaterGrams: 'Toplam su',
    notes: 'Notlar',
    tasteTag: 'Tat',
    strengthTag: 'Yoğunluk',
    brewedAt: 'Demleme tarihi',
    dateLabel: 'Tarih',
    tds: 'TDS',
    isDemo: 'Örnek',
    lang: 'Dil',
    tempUnit: 'Sıcaklık birimi',
    activeRoastId: 'Seçili kahve',
    activeDripperId: 'Seçili demleyici',
    selectedRecipes: 'Seçili tarifler',
  },
};

export interface Translations {
  tutorial: typeof tutorialEn;
  backupImport: typeof backupImportEn;
  badgesTitle: string;
  badgesUnlocked: string;
  badgeProgress: string;
  badgeLocked: string;
  hiddenBadgeTitle: string;
  hiddenBadgeDescription: string;
  achievementUnlocked: string;
  dismissAchievement: string;
  dialIn: DialInTranslations;
  // Navigation & Header
  navBrew: string;
  navCalculator: string;
  navRecipes: string;
  navLog: string;
  navAdmin: string;
  headerBrew: string;
  headerCalculator: string;
  headerRecipes: string;
  headerLog: string;
  headerAdmin: string;
  headerSession: string;
  // Brew Home
  firstExtraction: string;
  morningPour: string;
  kettleReady: string;
  todaysSingleOrigin: string;
  restedDays: (days: number) => string;
  switchRoast: string;
  selectDripper: string;
  methodsCount: (n: number) => string;
  custom: string;
  active: string;
  goldenRatio: string;
  customDripperTitle: string;
  customDripperSub: string;
  brewTargetSpecs: string;
  waterTemp: string;
  grind: string;
  yield: string;
  beansSuffix: string;
  ratioPrefix: string;
  cupSingular: string;
  cupPlural: string;
  startBrewRoutine: string;
  taringScale: string;
  dripFlowAdvisory: string;
  latestStarExtraction: string;
  history: string;
  replay: string;
  loaded: string;
  cupScoreSuffix: string;
  totalTimeSuffix: string;
  tempSuffix: string;
  // Custom Dripper Modal
  customBrewerKicker: string;
  addCustomDripper: string;
  dripperPhoto: string;
  dripperPhotoHint: string;
  photoLabel: string;
  dripperName: string;
  dripperNamePlaceholder: string;
  dripperType: string;
  baseYieldMl: string;
  grindSize: string;
  brewNotes: string;
  brewNotesPlaceholder: string;
  cancel: string;
  saveDripper: string;
  // Calculator
  acousticBalance: string;
  pourOverMode: string;
  targetWaterWeight: string;
  netCupYield: string;
  brewAbsorbance: string;
  coffeeDose: string;
  coffeeDoseHint: string;
  brewRatio: string;
  customProportion: string;
  extractionSchedule: string;
  classic3Phase: string;
  degassingBloom: string;
  degassingBloomHint: string;
  primaryExtraction: string;
  primaryExtractionHint: string;
  finishPourDrawdown: string;
  finishPourDrawdownHint: string;
  accumulated: string;
  finalWater: string;
  baristaAdvice: string;
  baristaAdviceText: string;
  initiateBrewRitual: string;
  resetDefault: string;
  ratioProfiles: Record<string, string>;
  customRatioSpectrum: string;
  // Recipes & Barista Guides
  anthologyKicker: string;
  masterPourProfiles: string;
  newRecipe: string;
  sharing: {
    shareRecipe: string;
    shareLog: string;
    closeShare: string;
    qr: string;
    scan: string;
    qrError: string;
    link: string;
    copyLink: string;
    copied: string;
    native: string;
    copyText: string;
    shareError: string;
    unsupportedRecipe: string;
    logNotice: string;
    importLink: string;
    paste: string;
    preview: string;
    invalid: string;
    sharedRecipe: string;
    fromLog: string;
    coffee: string;
    notes: string;
    duplicate: string;
    limit: string;
    save: string;
    brew: string;
    closeImport: string;
    wait: string;
  };
  allMethods: string;
  curatorsNote: string;
  curatorsQuote: string;
  prevNoteAria: string;
  nextNoteAria: string;
  noRecipesYet: string;
  noRecipesHint: string;
  viewAllRecipes: string;
  quickTasteTip: string;
  quickTasteTipText: string;
  dialInGuideSubtitle: string;
  dialInActionLabel: string;
  showAllGuides: string;
  showFocusedGuide: string;
  ratioLabel: string;
  totalTimeLabel: string;
  brewThis: string;
  recipeStudio: string;
  createCustomRecipe: string;
  editRecipe: string;
  brewerLabel: string;
  recipeName: string;
  recipeNamePlaceholder: string;
  tagLabel: string;
  methodNotes: string;
  methodNotesPlaceholder: string;
  doseWaterLabel: string;
  timeLabel: string;
  timeAutoFromSteps: string;
  tempLabel: string;
  pointsLabel: string;
  saveRecipe: string;
  // Sticker Modal
  notebookPrint: string;
  recipeStickerStudio: string;
  tplRoaster: string;
  tplPolaroid: string;
  tplStamp: string;
  stickerStampSuffix: string;
  stickerOriginPlaceholder: string;
  stickerNotesPlaceholder: string;
  prepareSticker: string;
  stickerReady: (fmt: string) => string;
  stickerLayoutCard: string;
  stickerLayoutStory: string;
  prepareStorySticker: string;
  storyStickerReady: (fmt: string) => string;
  stickerRecordSub: string;
  stickerBadge11: string;
  // Active Session
  activeRitual: string;
  totalElapsed: string;
  targetPrefix: string;
  phaseOf: (cur: number, total: number) => string;
  liveBadge: string;
  completeBadge: string;
  pourTo: (g: number) => string;
  steepAt: (g: number) => string;
  scaleReading: string;
  scaleTareNextBadge: string;
  scaleTaredZeroBadge: string;
  scaleTaredBadge: string;
  leftSuffix: (g: number) => string;
  completeCheck: string;
  baristaTactileCue: string;
  brewPlan: string;
  milestonesCount: (n: number) => string;
  doneLabel: string;
  currentStageLabel: string;
  grindSpec: string;
  pauseFlow: string;
  resumePour: string;
  nextLabel: string;
  finishLogBtn: string;
  // Brew Log
  journalKicker: string;
  brewJournal: string;
  totalBrews: string;
  avgScore: string;
  favoriteBrewer: string;
  logNewBrew: string;
  coffeeBeanLabel: string;
  doseGramsLabel: string;
  waterGramsLabel: string;
  scoreLabel: string;
  tempCelsiusLabel: string;
  logNotesPlaceholder: string;
  deleteEntry: string;
  viewSticker: string;
  saveToLogTitle: string;
  tastingNotesLabel: string;
  cupScoreLabel: string;
  saveLogEntry: string;
  noLogsYet: string;
  noLogsHint: string;
  // Profile / Settings Modal
  baristaProfile: string;
  preferencesTitle: string;
  temperatureUnit: string;
  openAdminPanelBtn: string;
  resetDemoDataBtn: string;
  resetConfirmTitle: string;
  resetConfirmBody: string;
  resetCloudWarning: string;
  resetConfirmBtn: string;
  stickerPhotoError: string;
  closeLabel: string;
  // Cloud Sync (Zero-PII D1 Vault)
  cloudSyncTitle: string;
  cloudSyncPrivacyNote: string;
  cloudSyncStatusLocal: string;
  cloudSyncStatusSyncing: string;
  cloudSyncStatusSynced: string;
  cloudSyncStatusOffline: string;
  cloudSyncStatusError: string;
  cloudSyncLastSynced: (timeLabel: string) => string;
  cloudSyncEnableBtn: string;
  cloudSyncConnectTitle: string;
  cloudSyncCodePlaceholder: string;
  cloudSyncConnectBtn: string;
  cloudSyncVaultKeyLabel: string;
  cloudSyncCopyBtn: string;
  cloudSyncCopiedBtn: string;
  cloudSyncSaveKeyWarning: string;
  cloudSyncSyncNowBtn: string;
  cloudSyncExportJsonBtn: string;
  cloudSyncDisconnectBtn: string;
  cloudSyncDeleteBtn: string;
  cloudSyncDeleteConfirmTitle: string;
  cloudSyncDeleteConfirmBtn: string;
  cloudSyncErrorInvalidCode: string;
  cloudSyncErrorNotFound: string;
  cloudSyncErrorRateLimited: string;
  cloudSyncErrorPhotoTooLarge: string;
  cloudSyncErrorPayloadTooLarge: string;
  cloudSyncErrorGeneric: string;
  storageWarningBody: string;
  storageWarningExportBtn: string;
  storageWarningDismissBtn: string;
  headerCoffees: string;
  myCoffeesLabel: string;
  allCoffeesBtn: string;
  quickAddCoffee: string;
  newCoffeeBtn: string;
  freshnessDegassing: string;
  freshnessPeak: string;
  freshnessRested: string;
  roastAge: (days: number) => string;
  totalCoffees: string;
  activeBean: string;
  topBrewedBean: string;
  searchCoffees: string;
  allProcesses: string;
  coffeeBrewCount: string;
  lastBrewMethod: string;
  brewWithThis: string;
  setActiveCoffee: string;
  activeCoffeeBadge: string;
  deleteCoffeeConfirm: string;
  noCoffeesFound: string;
  resetCoffeeFilters: string;
  firstCoffeeBrew: string;
  firstCoffeeBrewHint: string;
  // Coffee Manager
  addCoffeeBtn: string;
  editCoffeeBtn: string;
  deleteCoffeeBtn: string;
  coffeeStudioKicker: string;
  addCoffeeTitle: string;
  editCoffeeTitle: string;
  coffeeNameLabel: string;
  processLabel: string;
  varietalLabel: string;
  roastLevelLabel: string;
  roastDateLabel: string;
  restedDaysLabel: string;
  tastingAttributesLabel: string;
  addAttributePlaceholder: string;
  addAttributeBtn: string;
  saveCoffeeBtn: string;
  // 3D Scene & Ready State
  sceneIdleTitle: string;
  sceneDosingTitle: string;
  scenePouringTitle: string;
  sceneWaitingTitle: string;
  sceneDrainingTitle: string;
  scenePlungingTitle: string;
  sceneReadyTitle: string;
  sceneReadySubtitle: string;
  sceneCinemaBtn: string;
  sceneExitCinemaBtn: string;
  sceneHideControls: string;
  sceneShowControls: string;
  sceneModeAuto: string;
  sceneModeDose: string;
  sceneModePour: string;
  sceneModeWait: string;
  sceneModeReady: string;
  startTimerBtn: string;
  addCoffeeStepHeading: (g: number) => string;
  releaseValveHeading: string;
  plungePressHeading: string;
  finishBrewBtn: string;
  saveBrewToLogBtn: string;
  // Hands-Free Audio Cues
  audioCuesLabel: string;
  audioCuesMutedLabel: string;
  voiceCuesLabel: string;
  audioCuesAria: string;
  voiceCuesAria: string;
  voiceReadyTest: string;
  musicPlayAria: string;
  musicPauseAria: string;
  musicNextTrackAria: string;
  musicLabel: string;
  musicPausedLabel: string;
  scene3dToggleLabel: string;
  scene2dModeLabel: string;
  scene3dLoading: string;
  scene3dToggleAria: string;
  // Admin Tips Panel
  adminKicker: string;
  adminTitle: string;
  adminSubtitle: string;
  adminAddTip: string;
  adminResetTips: string;
  adminAllPlacements: string;
  adminPlacementLabels: Record<string, string>;
  adminTitleEn: string;
  adminTitleTr: string;
  adminBodyEn: string;
  adminBodyTr: string;
  adminPlacementLabel: string;
  adminVisibleLabel: string;
  adminHiddenLabel: string;
  adminSaveTip: string;
  adminEditTip: string;
  adminCreateTip: string;
  adminSavedToast: string;
  // Pour Sequencing & Brewer Switcher
  pourSequenceLabel: string;
  customizeStepsBtn: string;
  hideStepEditorBtn: string;
  addStepBtn: string;
  resetPresetBtn: string;
  normalizeWaterBtn: string;
  waterTotalPctLabel: string;
  ingredientOrderLabel: string;
  waterFirstOption: string;
  coffeeFirstOption: string;
  stepActionLabel: string;
  stepWaterPctLabel: string;
  stepDurationSecLabel: string;
  stepPourSecLabel: string;
  stepWaitSecLabel: string;
  subPhasePouringBadge: string;
  subPhaseBloomBadge: string;
  subPhaseWaitBadge: string;
  waitBloomHeading: string;
  waitDrawdownHeading: string;
  timeRemainingSuffix: (sec: number) => string;
  sceneBloomTitle: string;
  customSequenceBadge: string;
  brewerSwitcherLabel: string;
  vesselLabel: string;
  amountLabel: string;
  carafeLabel: string;
  cupLabel: string;
  vesselStage: Record<'add_ice' | 'bypass_water' | 'serve_cup', {
    heading: string;
    cue: string;
    scene: string;
    mode: string;
  }>;
  stageLabels: Record<string, string>;
  sceneSwirlTitle: string;
  sceneStirTitle: string;
  sceneBreakCrustTitle: string;
  swirlStepHeading: string;
  stirStepHeading: string;
  breakCrustStepHeading: string;
  // Unified Recipe Draft & Management
  selectRecipeLabel: string;
  unsavedChangesBadge: string;
  updateRecipeBtn: string;
  saveAsNewRecipeBtn: string;
  discardChangesBtn: string;
  resetToRecipeBtn: string;
  recipeUpdatedToast: string;
  recipeCreatedToast: string;
  newRecipeNamePrompt: string;
  saveAsNewConfirmBtn: string;
  deleteRecipeBtn: string;
  deleteRecipeConfirm: string;
  poursCount: (n: number) => string;
  stepsCount: (n: number) => string;
}

export const TRANSLATIONS: Record<Language, Translations> = {
  en: {
    badgesTitle: 'Badges',
    badgesUnlocked: 'unlocked',
    badgeProgress: 'Progress',
    badgeLocked: 'Locked',
    hiddenBadgeTitle: '???',
    hiddenBadgeDescription: 'Details appear when you unlock this badge.',
    achievementUnlocked: 'Badge unlocked',
    dismissAchievement: 'Dismiss badge notification',
    dialIn: {
      prompt: 'Dial-in Reminder',
      score: 'Score',
      taste: 'Taste',
      strength: 'Strength',
      tags: { sour: 'Sour', balanced: 'Balanced', bitter: 'Bitter', weak: 'Weak', ideal: 'Ideal', strong: 'Strong' },
      awaitingDrawdown: 'Awaiting Drawdown',
      drawdownDone: 'Drawdown Done',
      greatScore: '9+ · Excellent',
      actual: 'Actual',
      derive: 'Save as Recipe',
      saved: 'Saved',
      saveRealized: 'Save this brew’s actual timing as a new recipe',
      derivedTag: 'From Brew Journal',
      derivedDescription: (time) => `Recreates the timing of a brew that finished in ${time}.`,
      signedSeconds: (seconds) => `${seconds >= 0 ? '+' : ''}${seconds}s`,
      slow: (delta) => `${delta} slow drawdown → grind slightly coarser.`,
      fast: (delta) => `${delta} fast drawdown → grind slightly finer.`,
      coarser: 'Try grinding slightly coarser.',
      finer: 'Try grinding slightly finer.',
      bitterAdvice: 'A gentler extraction may soften the bitterness.',
      sourAdvice: 'A little more contact time or slightly hotter water may mellow the sourness.',
      weakAdvice: 'Use slightly less water for a richer cup.',
      strongAdvice: 'Use slightly more water for a lighter cup.',
      keepSetup: 'Your last brew tasted great. Keep your current setup.',
      greatShift: 'Your last brew scored 9+ despite the time shift. Keep the setup or save its timing as a recipe.',
      neutral: 'Repeat your setup and compare the taste.',
      closer: (seconds) => `${seconds}s closer to target`,
      further: (seconds) => `${seconds}s further from target`,
      steady: 'Same distance from target',
    },
    navBrew: 'Brew',
    navCalculator: 'Calculator',
    navRecipes: 'Recipes',
    navLog: 'Log',
    navAdmin: 'Admin',
    headerBrew: 'Brew',
    headerCalculator: 'Calculator',
    headerRecipes: 'Recipes',
    headerLog: 'Log',
    headerAdmin: 'Content Admin',
    headerSession: 'Active Brew Session',
    firstExtraction: 'First Extraction',
    morningPour: 'Morning Pour',
    kettleReady: 'Brew Guide',
    todaysSingleOrigin: "Today's Single Origin",
    restedDays: (days) => `Rested ${days} ${days === 1 ? 'day' : 'days'}`,
    switchRoast: 'Switch Roast',
    selectDripper: 'Select Dripper',
    methodsCount: (n) => `${n} ${n === 1 ? 'METHOD' : 'METHODS'}`,
    custom: 'Custom',
    active: 'Active',
    goldenRatio: 'Golden Ratio',
    customDripperTitle: 'Custom Dripper',
    customDripperSub: 'Add your own brewer, photo, type & ratio',
    brewTargetSpecs: 'Brew Target Specs',
    waterTemp: 'Water Temp',
    grind: 'Grind',
    yield: 'Yield',
    beansSuffix: 'g beans',
    ratioPrefix: 'Ratio',
    cupSingular: '1 Cup',
    cupPlural: 'Cups',
    startBrewRoutine: 'Start Brew Routine',
    taringScale: 'Taring Scale...',
    dripFlowAdvisory: 'Pour Technique',
    latestStarExtraction: 'Latest Star Extraction',
    history: 'History',
    replay: 'Replay',
    loaded: 'Loaded',
    cupScoreSuffix: '/ 10 Cup Score',
    totalTimeSuffix: 'total time',
    tempSuffix: 'Temp',
    customBrewerKicker: 'Custom Brewer',
    addCustomDripper: 'Add Custom Dripper',
    dripperPhoto: 'Dripper Photo',
    dripperPhotoHint: 'Upload your brewer or pick a quick preset:',
    photoLabel: 'Photo',
    dripperName: 'Dripper Name',
    dripperNamePlaceholder: 'e.g. Origami Dripper, Hario Switch',
    dripperType: 'Dripper Type',
    baseYieldMl: 'Base Yield (ml)',
    grindSize: 'Grind Size',
    brewNotes: 'Brew Notes',
    brewNotesPlaceholder: 'e.g. Fast drawdown, crisp acidity',
    cancel: 'Cancel',
    saveDripper: 'Save Dripper',
    acousticBalance: 'Precision Ratio',
    pourOverMode: 'V60 / Pour-Over Mode',
    targetWaterWeight: 'Target Water Weight',
    netCupYield: 'Net Cup Yield',
    brewAbsorbance: 'Water Retention: 2.1× Dose',
    coffeeDose: 'Coffee Dose',
    coffeeDoseHint: 'Freshly ground specialty coffee',
    brewRatio: 'Brew Ratio',
    customProportion: 'Custom Proportion',
    extractionSchedule: 'Pour Structure',
    classic3Phase: 'Classic 3-phase pour sequencing',
    degassingBloom: 'Degassing Bloom',
    degassingBloomHint: 'Swirl gently, saturate all grounds',
    primaryExtraction: 'Primary Extraction',
    primaryExtractionHint: 'Concentric spirals from inside out',
    finishPourDrawdown: 'Finish Pour & Drawdown',
    finishPourDrawdownHint: 'Gentle center pour, flat coffee bed',
    accumulated: 'Accumulated:',
    finalWater: 'Final Water:',
    baristaAdvice: 'Barista Note',
    baristaAdviceText:
      'Dense light roasts open up cleanly at 93–96°C, while medium-dark or anaerobic coffees taste sweeter and smoother at 88–91°C.',
    initiateBrewRitual: 'Initiate Brew Ritual',
    resetDefault: 'Reset to Brewer Default',
    ratioProfiles: {
      '13.3': 'Clever & French Press Standard',
      '15.0': 'V60 Standard (20g / 300ml)',
      '16.0': 'Balanced Pour-Over',
      '16.6': 'SCAA Specialty / Chemex Precision',
      '17.0': 'Light, Delicate & Tea-like',
    },
    customRatioSpectrum: 'Custom Ratio Spectrum',
    anthologyKicker: 'Brew Anthology',
    masterPourProfiles: 'Master Pour Profiles',
    newRecipe: 'New Recipe',
    sharing: {
      shareRecipe: 'Share Recipe',
      shareLog: 'Share Brew',
      closeShare: 'Close sharing',
      qr: 'Recipe QR Code',
      scan: 'Scan with your friend\'s camera',
      qrError: 'QR code unavailable. Send the link instead.',
      link: 'Recipe link',
      copyLink: 'Copy Share Link',
      copied: 'Copied',
      native: 'Share via…',
      copyText: 'Copy Recipe Text',
      shareError: 'Couldn’t share. Select the link and copy it manually.',
      unsupportedRecipe: 'This recipe can’t be shared. Check its measurements and number of steps.',
      logNotice: 'The link includes your coffee, score and brew notes.',
      importLink: 'Import Link / Code',
      paste: 'Paste a recipe link or code',
      preview: 'Preview Recipe',
      invalid: 'Invalid recipe link or code. Check that you copied it in full.',
      sharedRecipe: 'Shared Recipe',
      fromLog: 'From the Brew Journal',
      coffee: 'Coffee',
      notes: 'Brew notes',
      duplicate: 'You already have this recipe. Saving creates a separate copy.',
      limit: 'Your collection has reached 200 recipes. Remove one before importing.',
      save: 'Save to My Recipes',
      brew: 'Save & Brew Now',
      closeImport: 'Close import',
      wait: 'wait',
    },
    allMethods: 'All Methods',
    curatorsNote: 'Daily Barista Note',
    curatorsQuote:
      'Pre-heat your brewer thoroughly before dosing to prevent sudden slurry temperature drops.',
    prevNoteAria: 'Previous barista note',
    nextNoteAria: 'Next barista note',
    noRecipesYet: 'No Recipes Yet',
    noRecipesHint:
      'Create a custom recipe for this brewer or reset the filter to view all profiles.',
    viewAllRecipes: 'View All Recipes',
    quickTasteTip: 'Dial-In Taste Guide',
    quickTasteTipText:
      'Too bitter or harsh? Try a slightly coarser grind next time. Too sour or thin? Grind a bit finer or use hotter water.',
    dialInGuideSubtitle: 'Select what you taste in the cup for exact next-brew adjustments',
    dialInActionLabel: 'Next Brew Adjustment',
    showAllGuides: 'View All',
    showFocusedGuide: 'Compact View',
    ratioLabel: 'Ratio',
    totalTimeLabel: 'Total Time',
    brewThis: 'Brew This',
    recipeStudio: 'Recipe Studio',
    createCustomRecipe: 'Create Custom Recipe',
    editRecipe: 'Edit Recipe',
    brewerLabel: 'Brewer',
    recipeName: 'Recipe Name',
    recipeNamePlaceholder: 'e.g. Morning Sweet Steep',
    tagLabel: 'Tag',
    methodNotes: 'Method Notes',
    methodNotesPlaceholder: 'Pour structure, steep time, and tasting goal',
    doseWaterLabel: 'Dose / Water',
    timeLabel: 'Time',
    timeAutoFromSteps: 'Auto from steps',
    tempLabel: 'Temp',
    pointsLabel: 'Points (1–10)',
    saveRecipe: 'Save Recipe',
    notebookPrint: 'Notebook Print · 1:1',
    recipeStickerStudio: 'Recipe Sticker Studio',
    tplRoaster: "Roaster's Label",
    tplPolaroid: 'Polaroid Journal',
    tplStamp: 'Espresso Stamp',
    stickerStampSuffix: '1:1 Stamp',
    stickerOriginPlaceholder: 'Origin, Roast (e.g. Ethiopia, Washed)',
    stickerNotesPlaceholder: 'Tasting Notes (e.g. Bergamot, Jasmine, Peach)',
    prepareSticker: 'Download 1:1 Sticker',
    stickerReady: (fmt) => `1:1 ${fmt} Sticker Saved`,
    stickerLayoutCard: 'Card',
    stickerLayoutStory: 'IG Story 9:16',
    prepareStorySticker: 'Download IG Story (9:16)',
    storyStickerReady: (fmt) => `9:16 ${fmt} Story Saved`,
    stickerRecordSub: 'Drip & Ratio · Brew Record',
    stickerBadge11: '1:1 Sticker',
    activeRitual: 'Active Ritual',
    totalElapsed: 'Total Elapsed',
    targetPrefix: 'Target',
    phaseOf: (cur, total) => `Phase ${cur} of ${total}`,
    liveBadge: 'Live',
    completeBadge: 'Complete',
    pourTo: (g) => `Pour to ${g}g`,
    steepAt: (g) => `Steep at ${g}g`,
    scaleReading: 'Scale Reading:',
    scaleTareNextBadge: 'Tare to 0g after dosing',
    scaleTaredZeroBadge: 'Tared · 0g',
    scaleTaredBadge: 'Tared',
    leftSuffix: (g) => `+${g}g left`,
    completeCheck: 'Complete ✓',
    baristaTactileCue: 'Barista Tactile Cue',
    brewPlan: 'Brew Plan',
    milestonesCount: (n) => `${n} Milestones`,
    doneLabel: 'Done',
    currentStageLabel: 'Current stage',
    grindSpec: 'Grind Spec',
    pauseFlow: 'Pause Flow',
    resumePour: 'Resume Pour',
    nextLabel: 'Next',
    finishLogBtn: 'Finish & Log',
    journalKicker: 'Tasting Ledger',
    brewJournal: 'Brew Log',
    totalBrews: 'Total Brews',
    avgScore: 'Avg Score',
    favoriteBrewer: 'Top Dripper',
    logNewBrew: 'Log Brew',
    coffeeBeanLabel: 'Single Origin / Bean',
    doseGramsLabel: 'Dose (g)',
    waterGramsLabel: 'Water (g)',
    scoreLabel: 'Score',
    tempCelsiusLabel: 'Temp (°C)',
    logNotesPlaceholder: 'Bergamot, sweet finish, clean drawdown...',
    deleteEntry: 'Delete',
    viewSticker: '1:1 Sticker',
    saveToLogTitle: 'Save Extraction to Log',
    tastingNotesLabel: 'Tasting Notes',
    cupScoreLabel: 'Cup Score (1–10)',
    saveLogEntry: 'Save Entry',
    noLogsYet: 'No Brews Logged Yet',
    noLogsHint: 'Complete an active brew session or add a manual tasting note to track your extractions.',
    baristaProfile: 'Barista Profile',
    preferencesTitle: 'Brew Bar Preferences',
    temperatureUnit: 'Temperature Display',
    openAdminPanelBtn: 'Admin Content Panel',
    resetDemoDataBtn: 'Reset Sample Data',
    resetConfirmTitle: 'Reset all data?',
    resetConfirmBody: 'Your coffees, equipment, recipes, brew logs and tips will be replaced with sample data. Achievement progress will be erased. This cannot be undone.',
    resetCloudWarning: 'Cloud sync is on. This will also reset the data in your cloud vault for all connected devices.',
    resetConfirmBtn: 'Reset all data',
    stickerPhotoError: 'Could not load this photo. Please choose another image.',
    closeLabel: 'Close',
    cloudSyncTitle: 'Cloud Sync (D1)',
    cloudSyncPrivacyNote:
      'No email, name, or personal data is collected. Your brews sync via an anonymous vault code stored in the EU.',
    cloudSyncStatusLocal: 'Local Only',
    cloudSyncStatusSyncing: 'Syncing...',
    cloudSyncStatusSynced: 'Synced',
    cloudSyncStatusOffline: 'Offline · Queued',
    cloudSyncStatusError: 'Sync Error',
    cloudSyncLastSynced: (timeLabel) => `Last synced ${timeLabel}`,
    cloudSyncEnableBtn: 'Enable Cloud Sync',
    cloudSyncConnectTitle: 'Or connect another device',
    cloudSyncCodePlaceholder: 'DRIP-XXXXX-XXXXX-...',
    cloudSyncConnectBtn: 'Connect',
    cloudSyncVaultKeyLabel: 'Anonymous Vault Code',
    cloudSyncCopyBtn: 'Copy',
    cloudSyncCopiedBtn: 'Copied',
    cloudSyncSaveKeyWarning:
      'Save this code to sync other devices. Avoid entering personal info in tasting notes or photos.',
    cloudSyncSyncNowBtn: 'Sync Now',
    cloudSyncExportJsonBtn: 'Export JSON',
    tutorial: tutorialEn,
    backupImport: backupImportEn,
    cloudSyncDisconnectBtn: 'Disconnect Device',
    cloudSyncDeleteBtn: 'Delete Cloud Data',
    cloudSyncDeleteConfirmTitle: 'Permanently delete all cloud data for this vault? Local copy stays.',
    cloudSyncDeleteConfirmBtn: 'Yes, Delete Cloud',
    cloudSyncErrorInvalidCode: 'Please enter a valid DRIP-... vault code.',
    cloudSyncErrorRateLimited: 'Too many sync requests. Try again in a minute.',
    cloudSyncErrorNotFound: 'Cloud vault not found. Your local data is safe. Check your code or disconnect this device and create a new vault.',
    cloudSyncErrorPhotoTooLarge:
      'One of the photos is still too large to sync. Try replacing it with a smaller image.',
    cloudSyncErrorPayloadTooLarge:
      'Total cloud sync size exceeded the 1.5 MB limit. Try removing old photos or exporting JSON.',
    cloudSyncErrorGeneric: 'Could not reach cloud sync. Your data is safe locally.',
    storageWarningBody:
      'Browser storage is full — recent changes may be lost when you reload. Export a JSON backup or remove old photos.',
    storageWarningExportBtn: 'Export JSON',
    storageWarningDismissBtn: 'Dismiss',
    headerCoffees: 'Coffees',
    myCoffeesLabel: 'My Coffees',
    allCoffeesBtn: 'All Coffees',
    quickAddCoffee: 'Add',
    newCoffeeBtn: 'New Coffee',
    freshnessDegassing: 'Degassing',
    freshnessPeak: 'Peak',
    freshnessRested: 'Rested',
    roastAge: days => `${days} ${days === 1 ? 'day' : 'days'}`,
    totalCoffees: 'Total Coffees',
    activeBean: 'Active Bean',
    topBrewedBean: 'Top Brewed Bean',
    searchCoffees: 'Search name, origin, varietal or tasting notes',
    allProcesses: 'All',
    coffeeBrewCount: 'Brews',
    lastBrewMethod: 'Last Method',
    brewWithThis: 'Brew With This',
    setActiveCoffee: 'Set Active',
    activeCoffeeBadge: 'Active',
    deleteCoffeeConfirm: 'Delete coffee?',
    noCoffeesFound: 'No coffees match your filters.',
    resetCoffeeFilters: 'Clear filters',
    firstCoffeeBrew: 'First brew with this pairing',
    firstCoffeeBrewHint: 'Save a tasting note after brewing to get suggestions for this coffee and brewer next time.',
    addCoffeeBtn: 'Add Coffee',
    editCoffeeBtn: 'Edit',
    deleteCoffeeBtn: 'Delete',
    coffeeStudioKicker: 'Coffee Shelf',
    addCoffeeTitle: 'Add New Coffee',
    editCoffeeTitle: 'Edit Coffee Profile',
    coffeeNameLabel: 'Coffee Name',
    processLabel: 'Process',
    varietalLabel: 'Varietal',
    roastLevelLabel: 'Roast Level',
    roastDateLabel: 'Roast Date',
    restedDaysLabel: 'Days Rested',
    tastingAttributesLabel: 'Flavor Notes & Attributes',
    addAttributePlaceholder: 'Add note (e.g. Caramel, Citrus)',
    addAttributeBtn: 'Add',
    saveCoffeeBtn: 'Save Coffee',
    sceneIdleTitle: 'Ready to Brew',
    sceneDosingTitle: 'Adding Coffee',
    scenePouringTitle: 'Pouring Water',
    sceneWaitingTitle: 'Steeping & Waiting',
    sceneDrainingTitle: 'Valve Open · Drawing Down',
    scenePlungingTitle: 'Plunging Filter',
    sceneReadyTitle: 'Coffee is Ready!',
    sceneReadySubtitle: 'Your coffee is freshly brewed and aromatic. Enjoy or log this brew.',
    sceneCinemaBtn: '3D Full View',
    sceneExitCinemaBtn: 'Exit 3D View',
    sceneHideControls: 'Hide Controls',
    sceneShowControls: 'Show Controls',
    sceneModeAuto: 'Live Sync',
    sceneModeDose: 'Coffee',
    sceneModePour: 'Water',
    sceneModeWait: 'Steep',
    sceneModeReady: 'Ready',
    startTimerBtn: 'Start Brew',
    addCoffeeStepHeading: (g) => `Add ${g}g Coffee`,
    releaseValveHeading: 'Release Valve & Drawdown',
    plungePressHeading: 'Press Plunger Slowly',
    finishBrewBtn: 'Finish Brew',
    saveBrewToLogBtn: 'Save to Brew Log',
    audioCuesLabel: 'Chimes',
    audioCuesMutedLabel: 'Muted',
    voiceCuesLabel: 'Voice',
    audioCuesAria: 'Toggle step audio chimes',
    voiceCuesAria: 'Toggle hands-free voice callouts',
    voiceReadyTest: 'Hands-free voice guide enabled.',
    musicPlayAria: 'Play brew music',
    musicPauseAria: 'Pause brew music',
    musicNextTrackAria: 'Next music track',
    musicLabel: 'Music',
    musicPausedLabel: 'Paused',
    scene3dToggleLabel: '3D View',
    scene2dModeLabel: '2D Light',
    scene3dLoading: 'Loading 3D brew station...',
    scene3dToggleAria: 'Toggle 3D brew visualizer',
    adminKicker: 'Editorial Control',
    adminTitle: 'Tips & Content Admin',
    adminSubtitle:
      'Edit, translate, hide, or add brewing tips across the app. Changes apply immediately.',
    adminAddTip: 'New Tip',
    adminResetTips: 'Reset Defaults',
    adminAllPlacements: 'All Sections',
    adminPlacementLabels: {
      calculator_advice: 'Calculator · Barista Note',
      home_flow: 'Brew Home · Pour Technique',
      recipes_curator: 'Recipes · Daily Barista Note',
      recipes_taste: 'Recipes · Dial-In Taste Guide',
      custom: 'Custom Tip',
    },
    adminTitleEn: 'Title (EN)',
    adminTitleTr: 'Title (TR)',
    adminBodyEn: 'Content (EN)',
    adminBodyTr: 'Content (TR)',
    adminPlacementLabel: 'Placement',
    adminVisibleLabel: 'Active',
    adminHiddenLabel: 'Hidden',
    adminSaveTip: 'Save Changes',
    adminEditTip: 'Edit Tip Content',
    adminCreateTip: 'Create New Tip',
    adminSavedToast: 'Tip updated live',
    pourSequenceLabel: 'Pour Sequence',
    customizeStepsBtn: 'Customize Steps',
    hideStepEditorBtn: 'Done Editing',
    addStepBtn: 'Add Step',
    resetPresetBtn: 'Reset Preset',
    normalizeWaterBtn: 'Normalize 100%',
    waterTotalPctLabel: 'Water Total',
    ingredientOrderLabel: 'Order',
    waterFirstOption: 'Water First',
    coffeeFirstOption: 'Coffee First',
    stepActionLabel: 'Action',
    stepWaterPctLabel: 'Water %',
    stepDurationSecLabel: 'Sec',
    stepPourSecLabel: 'Pour (s)',
    stepWaitSecLabel: 'Wait (s)',
    subPhasePouringBadge: 'Pouring',
    subPhaseBloomBadge: 'Bloom / Wait',
    subPhaseWaitBadge: 'Wait / Drawdown',
    waitBloomHeading: 'Pause & Let Bloom',
    waitDrawdownHeading: 'Wait & Draw Down',
    timeRemainingSuffix: (sec) => `${sec}s left`,
    sceneBloomTitle: 'Blooming · Waiting',
    customSequenceBadge: 'Custom',
    brewerSwitcherLabel: 'Select Brewer',
    vesselLabel: 'Vessel',
    amountLabel: 'Amount (g)',
    carafeLabel: 'Carafe',
    cupLabel: 'Serving cup',
    vesselStage: {
      add_ice: { heading: 'Add {amount} g ice to the {vessel}', cue: 'Add {amount} grams of ice to the {vessel}.', scene: 'Adding Ice', mode: 'Ice' },
      bypass_water: { heading: 'Add {amount} g hot water to the {vessel}', cue: 'Dilute with {amount} grams of hot water in the {vessel}.', scene: 'Adding Bypass Water', mode: 'Bypass' },
      serve_cup: { heading: 'Serve from the {source}', cue: 'Pour from the {source} into the serving cup.', scene: 'Pouring into the Serving Cup', mode: 'Serve' },
    },
    stageLabels: {
      add_ice: 'Add Ice',
      bypass_water: 'Bypass Water',
      serve_cup: 'Serve to Cup',
      dose_coffee: 'Add Coffee',
      pour_water: 'Pour Water',
      swirl: 'Gentle Swirl',
      stir: 'Gentle Stir',
      break_crust: 'Break Crust & Skim',
      steep: 'Steep / Rest',
      release: 'Valve Release',
      plunge: 'Slow Plunge',
    },
    sceneSwirlTitle: 'Swirling Gently',
    sceneStirTitle: 'Stirring Crust',
    sceneBreakCrustTitle: 'Breaking Crust & Skimming',
    swirlStepHeading: 'Swirl Brewer Gently',
    stirStepHeading: 'Stir Grounds Gently',
    breakCrustStepHeading: 'Break Crust & Skim Foam',
    selectRecipeLabel: 'Recipe',
    unsavedChangesBadge: 'Unsaved Draft',
    updateRecipeBtn: 'Update Recipe',
    saveAsNewRecipeBtn: 'Save as New Recipe',
    discardChangesBtn: 'Discard Changes',
    resetToRecipeBtn: 'Reset to Recipe',
    recipeUpdatedToast: 'Recipe updated',
    recipeCreatedToast: 'New recipe saved',
    newRecipeNamePrompt: 'New Recipe Name',
    saveAsNewConfirmBtn: 'Save Recipe',
    deleteRecipeBtn: 'Delete',
    deleteRecipeConfirm: 'Delete?',
    poursCount: (n) => `${n} ${n === 1 ? 'Pour' : 'Pours'}`,
    stepsCount: (n) => `${n} ${n === 1 ? 'step' : 'steps'}`,
  },
  tr: {
    badgesTitle: 'Rozetler',
    badgesUnlocked: 'açıldı',
    badgeProgress: 'İlerleme',
    badgeLocked: 'Kilitli',
    hiddenBadgeTitle: '???',
    hiddenBadgeDescription: 'Ayrıntılar rozet açıldığında görünür.',
    achievementUnlocked: 'Rozet açıldı',
    dismissAchievement: 'Rozet bildirimini kapat',
    dialIn: {
      prompt: 'Akıllı Hatırlatıcı',
      score: 'Puan',
      taste: 'Tat',
      strength: 'Yoğunluk',
      tags: { sour: 'Ekşi', balanced: 'Dengeli', bitter: 'Acı', weak: 'Seyreltik', ideal: 'İdeal', strong: 'Derişik' },
      awaitingDrawdown: 'Süzülme Bekleniyor',
      drawdownDone: 'Süzülme Bitti',
      greatScore: '9+ · Çok İyi',
      actual: 'Gerçek',
      derive: 'Yeni Reçete Türet',
      saved: 'Kaydedildi',
      saveRealized: 'Bu gerçekleşen süreyi yeni reçete olarak kaydet',
      derivedTag: 'Demleme Günlüğünden',
      derivedDescription: (time) => `${time} süren bir demlemenin adım sürelerini yeniden uygular.`,
      signedSeconds: (seconds) => `${seconds >= 0 ? '+' : ''}${seconds} sn`,
      slow: (delta) => `${delta} yavaş süzülme → öğütümü bir tık kalınlaştır.`,
      fast: (delta) => `${delta} hızlı süzülme → öğütümü bir tık incelt.`,
      coarser: 'Öğütümü biraz kalınlaştırmayı dene.',
      finer: 'Öğütümü biraz inceltmeyi dene.',
      bitterAdvice: 'Daha hafif bir ekstraksiyon acılığı azaltabilir.',
      sourAdvice: 'Temas süresini biraz uzatmak veya daha sıcak su kullanmak ekşiliği azaltabilir.',
      weakAdvice: 'Daha yoğun bir fincan için biraz daha az su kullan.',
      strongAdvice: 'Daha hafif bir fincan için biraz daha fazla su kullan.',
      keepSetup: 'Son demlemenin tadı çok iyiydi. Mevcut ayarlarla devam et.',
      greatShift: 'Süre farkına rağmen son demlemen 9+ puan aldı. Aynı ayarlarla devam edebilir veya bu süreyi reçete olarak kaydedebilirsin.',
      neutral: 'Aynı ayarlarla demle ve tadı karşılaştır.',
      closer: (seconds) => `Hedef süreye ${seconds} sn daha yaklaştın`,
      further: (seconds) => `Hedef süreden ${seconds} sn daha uzaklaştın`,
      steady: 'Hedef süreye uzaklık aynı',
    },
    navBrew: 'Demle',
    navCalculator: 'Hesaplayıcı',
    navRecipes: 'Tarifler',
    navLog: 'Kayıtlar',
    navAdmin: 'Yönetim',
    headerBrew: 'Demle',
    headerCalculator: 'Hesaplayıcı',
    headerRecipes: 'Tarifler',
    headerLog: 'Demleme Kayıtları',
    headerAdmin: 'İçerik Yönetimi',
    headerSession: 'Aktif Demleme',
    firstExtraction: 'Günün İlk Demlemesi',
    morningPour: 'Sabah Demlemesi',
    kettleReady: 'Demleme Rehberi',
    todaysSingleOrigin: 'Günün Çekirdeği',
    restedDays: (days) => `${days} gün dinlendi`,
    switchRoast: 'Kahve Değiştir',
    selectDripper: 'Demleyici Seç',
    methodsCount: (n) => `${n} YÖNTEM`,
    custom: 'Özel',
    active: 'Aktif',
    goldenRatio: 'Altın Oran',
    customDripperTitle: 'Özel Demleyici',
    customDripperSub: 'Kendi ekipmanınızı, fotoğrafınızı ve oranınızı ekleyin',
    brewTargetSpecs: 'Hedef Demleme Değerleri',
    waterTemp: 'Su Sıcaklığı',
    grind: 'Öğütüm',
    yield: 'Su Miktarı',
    beansSuffix: ' g kahve',
    ratioPrefix: 'Oran',
    cupSingular: '1 Fincan',
    cupPlural: 'Fincan',
    startBrewRoutine: 'Demlemeyi Başlat',
    taringScale: 'Tartı Sıfırlanıyor...',
    dripFlowAdvisory: 'Döküş Tekniği',
    latestStarExtraction: 'Son Favori Demleme',
    history: 'Geçmiş',
    replay: 'Tekrarla',
    loaded: 'Yüklendi',
    cupScoreSuffix: '/ 10 Fincan Puanı',
    totalTimeSuffix: 'toplam süre',
    tempSuffix: 'Sıcaklık',
    customBrewerKicker: 'Özel Ekipman',
    addCustomDripper: 'Özel Demleyici Ekle',
    dripperPhoto: 'Demleyici Fotoğrafı',
    dripperPhotoHint: 'Fotoğraf yükleyin veya hazır görsellerden birini seçin:',
    photoLabel: 'Fotoğraf',
    dripperName: 'Demleyici Adı',
    dripperNamePlaceholder: 'örn. Origami Dripper, Hario Switch',
    dripperType: 'Demleyici Tipi',
    baseYieldMl: 'Temel Su Miktarı (ml)',
    grindSize: 'Öğütüm Kalınlığı',
    brewNotes: 'Demleme Notu',
    brewNotesPlaceholder: 'örn. Hızlı süzülme, canlı asidite',
    cancel: 'Vazgeç',
    saveDripper: 'Demleyiciyi Kaydet',
    acousticBalance: 'Hassas Oran Dengesi',
    pourOverMode: 'V60 / Filtre Modu',
    targetWaterWeight: 'Hedef Su Ağırlığı',
    netCupYield: 'Net Fincan Çıktısı',
    brewAbsorbance: 'Kahvenin Tuttuğu Su: 2,1× Doz',
    coffeeDose: 'Kahve Miktarı',
    coffeeDoseHint: 'Taze öğütülmüş nitelikli kahve',
    brewRatio: 'Demleme Oranı',
    customProportion: 'Özel Oran',
    extractionSchedule: 'Döküş Düzeni',
    classic3Phase: 'Klasik 3 aşamalı döküş akışı',
    degassingBloom: 'Ön Demleme (Bloom)',
    degassingBloomHint: 'Tüm kahveyi ıslatın ve nazikçe çalkalayın',
    primaryExtraction: 'Ana Döküş',
    primaryExtractionHint: 'Merkezden dışa doğru yavaş dairesel döküş',
    finishPourDrawdown: 'Son Döküş ve Süzülme',
    finishPourDrawdownHint: 'Merkezden sakin döküş, düz kahve yatağı',
    accumulated: 'Toplam:',
    finalWater: 'Son Su:',
    baristaAdvice: 'Barista Notu',
    baristaAdviceText:
      'Yoğun dokulu açık kavrum çekirdekler 93–96°C’de çiçeksi ve meyvemsi notalarını berrakça açar; orta-koyu kavrumlar 88–91°C’de daha tatlı ve dengeli bir fincan sunar.',
    initiateBrewRitual: 'Demlemeyi Başlat',
    resetDefault: 'Ekipman Varsayılanına Sıfırla',
    ratioProfiles: {
      '13.3': 'Clever ve French Press Standardı',
      '15.0': 'V60 Standardı (20 g / 300 ml)',
      '16.0': 'Dengeli Filtre Kahve',
      '16.6': 'Berrak Filtre / Chemex Dengesi',
      '17.0': 'Hafif, Zarif ve Çay Benzeri',
    },
    customRatioSpectrum: 'Özel Demleme Oranı',
    anthologyKicker: 'Demleme Seçkisi',
    masterPourProfiles: 'Filtre Kahve Tarifleri',
    newRecipe: 'Yeni Tarif',
    sharing: {
      shareRecipe: 'Tarifi Paylaş',
      shareLog: 'Demlemeyi Paylaş',
      closeShare: 'Paylaşımı kapat',
      qr: 'Tarif QR Kodu',
      scan: 'Arkadaşının kamerasıyla tarat — anında açılsın',
      qrError: 'QR kodu oluşturulamadı. Bağlantıyı gönderin.',
      link: 'Tarif bağlantısı',
      copyLink: 'Paylaşım Linkini Kopyala',
      copied: 'Kopyalandı',
      native: 'Uygulamayla Paylaş…',
      copyText: 'Metin Olarak Kopyala',
      shareError: 'Paylaşılamadı. Bağlantıyı seçip elle kopyalayın.',
      unsupportedRecipe: 'Bu tarif paylaşılamıyor. Ölçüleri ve adım sayısını kontrol edin.',
      logNotice: 'Bağlantıda kahveniz, puanınız ve demleme notlarınız yer alır.',
      importLink: 'Link / Kod ile Al',
      paste: 'Tarif linkini veya kodunu yapıştırın',
      preview: 'Tarifi Önizle',
      invalid: 'Tarif linki veya kodu geçersiz. Tamamını kopyaladığınızdan emin olun.',
      sharedRecipe: 'Paylaşılan Tarif',
      fromLog: 'Demleme Günlüğünden',
      coffee: 'Kahve',
      notes: 'Demleme notları',
      duplicate: 'Bu tarif zaten kayıtlı. Kaydederseniz ayrı bir kopya oluşturulur.',
      limit: '200 tarif sınırına ulaştınız. İçe aktarmadan önce bir tarifi silin.',
      save: 'Tariflerime Kaydet',
      brew: 'Kaydet ve Hemen Demle',
      closeImport: 'İçe aktarmayı kapat',
      wait: 'bekle',
    },
    allMethods: 'Tüm Yöntemler',
    curatorsNote: 'Günün Barista Notu',
    curatorsQuote:
      'Demlemeye başlamadan önce ekipmanınızı bol sıcak suyla ısıtın; sıcaklık kaybını önleyip berrak bir çözünme yakalayın.',
    prevNoteAria: 'Önceki barista notu',
    nextNoteAria: 'Sonraki barista notu',
    noRecipesYet: 'Henüz Tarif Yok',
    noRecipesHint:
      'Bu ekipman için yeni bir tarif oluşturun veya tüm tarifleri görmek için filtreyi sıfırlayın.',
    viewAllRecipes: 'Tüm Tarifleri Gör',
    quickTasteTip: 'Tadım ve Ayar Rehberi',
    quickTasteTipText:
      'Kahve fazla acı veya buruk mu? Bir dahaki sefere biraz daha kalın öğütün. Ekşi veya sulu mu? Öğütümü bir tık inceltin ya da su sıcaklığını artırın.',
    dialInGuideSubtitle: 'Fincanda aldığınız tadı seçin, sonraki demleme için net ayar önerisini görün',
    dialInActionLabel: 'Sonraki Demleme Ayarı',
    showAllGuides: 'Tümünü Gör',
    showFocusedGuide: 'Özet Görünüm',
    ratioLabel: 'Oran',
    totalTimeLabel: 'Toplam Süre',
    brewThis: 'Bunu Demle',
    recipeStudio: 'Tarif Stüdyosu',
    createCustomRecipe: 'Özel Tarif Oluştur',
    editRecipe: 'Tarifi Düzenle',
    brewerLabel: 'Demleyici',
    recipeName: 'Tarif Adı',
    recipeNamePlaceholder: 'örn. Sabah Tatlı Demleme',
    tagLabel: 'Etiket',
    methodNotes: 'Demleme Notları',
    methodNotesPlaceholder: 'Döküş planı, bekleme süresi ve tadım hedefi',
    doseWaterLabel: 'Doz / Su',
    timeLabel: 'Süre',
    timeAutoFromSteps: 'Adımlardan otomatik',
    tempLabel: 'Sıcaklık',
    pointsLabel: 'Puan (1–10)',
    saveRecipe: 'Tarifi Kaydet',
    notebookPrint: 'Defter Baskısı · 1:1',
    recipeStickerStudio: 'Tarif Çıkartma Stüdyosu',
    tplRoaster: 'Kavurucu Etiketi',
    tplPolaroid: 'Polaroid Günlük',
    tplStamp: 'Espresso Damgası',
    stickerStampSuffix: '1:1 Damga',
    stickerOriginPlaceholder: 'Köken, Kavrum (ör. Etiyopya, Yıkanmış)',
    stickerNotesPlaceholder: 'Tadım Notaları (ör. Bergamot, Yasemin, Şeftali)',
    prepareSticker: '1:1 Çıkartmayı İndir',
    stickerReady: (fmt) => `1:1 ${fmt} Çıkartma Kaydedildi`,
    stickerLayoutCard: 'Kart',
    stickerLayoutStory: 'IG Story 9:16',
    prepareStorySticker: 'IG Story (9:16) İndir',
    storyStickerReady: (fmt) => `9:16 ${fmt} Story Kaydedildi`,
    stickerRecordSub: 'Drip & Ratio · Demleme Kaydı',
    stickerBadge11: '1:1 Çıkartma',
    activeRitual: 'Aktif Demleme',
    totalElapsed: 'Geçen Süre',
    targetPrefix: 'Hedef',
    phaseOf: (cur, total) => `Aşama ${cur} / ${total}`,
    liveBadge: 'Canlı',
    completeBadge: 'Tamamlandı',
    pourTo: (g) => `${g} grama kadar dök`,
    steepAt: (g) => `${g} g · Demlenmeye Bırak`,
    scaleReading: 'Tartı:',
    scaleTareNextBadge: 'Kahve sonrası sıfırla (dara)',
    scaleTaredZeroBadge: 'Dara · 0 g',
    scaleTaredBadge: 'Dara alındı',
    leftSuffix: (g) => `+${g} g kaldı`,
    completeCheck: 'Tamam ✓',
    baristaTactileCue: 'Barista İpucu',
    brewPlan: 'Demleme Planı',
    milestonesCount: (n) => `${n} Aşama`,
    doneLabel: 'Tamam',
    currentStageLabel: 'Mevcut aşama',
    grindSpec: 'Öğütüm Ayarı',
    pauseFlow: 'Duraklat',
    resumePour: 'Devam Et',
    nextLabel: 'Sonraki',
    finishLogBtn: 'Bitir ve Kaydet',
    journalKicker: 'Tadım Defteri',
    brewJournal: 'Demleme Kayıtları',
    totalBrews: 'Toplam Demleme',
    avgScore: 'Ort. Puan',
    favoriteBrewer: 'Favori Ekipman',
    logNewBrew: 'Kayıt Ekle',
    coffeeBeanLabel: 'Tek Köken / Kahve Çekirdeği',
    doseGramsLabel: 'Doz (g)',
    waterGramsLabel: 'Su (g)',
    scoreLabel: 'Puan',
    tempCelsiusLabel: 'Sıcaklık (°C)',
    logNotesPlaceholder: 'Bergamot, tatlı bitiş, temiz süzülme...',
    deleteEntry: 'Sil',
    viewSticker: '1:1 Çıkartma',
    saveToLogTitle: 'Demlemeyi Kayda Ekle',
    tastingNotesLabel: 'Tadım Notları',
    cupScoreLabel: 'Fincan Puanı (1–10)',
    saveLogEntry: 'Kaydı Ekle',
    noLogsYet: 'Henüz Demleme Kaydı Yok',
    noLogsHint: 'Aktif bir demlemeyi tamamlayın veya kendi tadım notunuzu manuel olarak ekleyin.',
    baristaProfile: 'Barista Profili',
    preferencesTitle: 'Demleme Barı Tercihleri',
    temperatureUnit: 'Sıcaklık Birimi',
    openAdminPanelBtn: 'İçerik Yönetim Paneli',
    resetDemoDataBtn: 'Örnek Verileri Sıfırla',
    resetConfirmTitle: 'Tüm veriler sıfırlansın mı?',
    resetConfirmBody: 'Kahveleriniz, ekipmanlarınız, tarifleriniz, demleme kayıtlarınız ve ipuçlarınız örnek verilerle değiştirilecek. Başarım ilerlemeniz silinecek. Bu işlem geri alınamaz.',
    resetCloudWarning: 'Bulut eşitleme açık. Buluttaki verileriniz de tüm bağlı cihazlar için sıfırlanacak.',
    resetConfirmBtn: 'Tüm verileri sıfırla',
    stickerPhotoError: 'Fotoğraf yüklenemedi. Lütfen başka bir görsel seçin.',
    closeLabel: 'Kapat',
    cloudSyncTitle: 'Bulut Senkronizasyonu (D1)',
    cloudSyncPrivacyNote:
      'E-posta, ad veya kişisel veri toplanmaz. Kayıtlarınız yalnızca anonim kasa kodunuzla AB sunucularında saklanır.',
    cloudSyncStatusLocal: 'Yalnızca Bu Cihaz',
    cloudSyncStatusSyncing: 'Eşitleniyor...',
    cloudSyncStatusSynced: 'Eşitlendi',
    cloudSyncStatusOffline: 'Çevrimdışı · Kuyrukta',
    cloudSyncStatusError: 'Eşitleme Hatası',
    cloudSyncLastSynced: (timeLabel) => `Son eşitleme: ${timeLabel}`,
    cloudSyncEnableBtn: 'Bulut Senkronizasyonu Aç',
    cloudSyncConnectTitle: 'Veya başka bir cihazı bağla',
    cloudSyncCodePlaceholder: 'DRIP-XXXXX-XXXXX-...',
    cloudSyncConnectBtn: 'Bağlan',
    cloudSyncVaultKeyLabel: 'Anonim Kasa Kodu',
    cloudSyncCopyBtn: 'Kopyala',
    cloudSyncCopiedBtn: 'Kopyalandı',
    cloudSyncSaveKeyWarning:
      'Diğer cihazlar için bu kodu saklayın. Kahve notlarına ve fotoğraflara kişisel bilgi girmeyin.',
    cloudSyncSyncNowBtn: 'Şimdi Eşitle',
    cloudSyncExportJsonBtn: 'JSON İndir',
    tutorial: tutorialTr,
    backupImport: backupImportTr,
    cloudSyncDisconnectBtn: 'Bu Cihazı Ayır',
    cloudSyncDeleteBtn: 'Bulut Verisini Sil',
    cloudSyncDeleteConfirmTitle:
      'Bu kasaya ait tüm bulut verileri kalıcı olarak silinsin mi? Yerel kopya korunur.',
    cloudSyncDeleteConfirmBtn: 'Evet, Bulutu Sil',
    cloudSyncErrorInvalidCode: 'Lütfen geçerli bir DRIP-... kasa kodu girin.',
    cloudSyncErrorRateLimited: 'Çok fazla eşitleme isteği gönderildi. Bir dakika sonra tekrar deneyin.',
    cloudSyncErrorNotFound: 'Bulut kasası bulunamadı. Yerel verileriniz korundu. Kodu kontrol edin veya cihazın bağlantısını kesip yeni bir kasa oluşturun.',
    cloudSyncErrorPhotoTooLarge:
      'Fotoğraflardan biri senkronizasyon için hâlâ çok büyük. Daha küçük bir görsel seçmeyi deneyin.',
    cloudSyncErrorPayloadTooLarge:
      'Toplam bulut veri boyutu 1.5 MB sınırını aştı. Eski fotoğrafları azaltın veya JSON yedeği alın.',
    cloudSyncErrorGeneric: 'Bulut sunucusuna ulaşılamadı. Verileriniz cihazınızda güvende.',
    storageWarningBody:
      'Tarayıcı depolama alanı dolu — son değişiklikler sayfa yenilenince kaybolabilir. JSON yedeği indirin veya eski fotoğrafları azaltın.',
    storageWarningExportBtn: 'JSON Yedeği İndir',
    storageWarningDismissBtn: 'Kapat',
    headerCoffees: 'Kahveler',
    myCoffeesLabel: 'Kahvelerim',
    allCoffeesBtn: 'Tüm Kahveler',
    quickAddCoffee: 'Ekle',
    newCoffeeBtn: 'Yeni Kahve',
    freshnessDegassing: 'Gaz salımı',
    freshnessPeak: 'İdeal',
    freshnessRested: 'Dinlenmiş',
    roastAge: days => `${days} gün`,
    totalCoffees: 'Toplam Kahve',
    activeBean: 'Aktif Çekirdek',
    topBrewedBean: 'En Çok Demlenen',
    searchCoffees: 'Ad, köken, varyete veya tadım notu ara',
    allProcesses: 'Tümü',
    coffeeBrewCount: 'Demleme',
    lastBrewMethod: 'Son Yöntem',
    brewWithThis: 'Bununla Demle',
    setActiveCoffee: 'Aktif Yap',
    activeCoffeeBadge: 'Aktif',
    deleteCoffeeConfirm: 'Kahve silinsin mi?',
    noCoffeesFound: 'Filtrelere uygun kahve bulunamadı.',
    resetCoffeeFilters: 'Filtreleri temizle',
    firstCoffeeBrew: 'Bu ikiliyle ilk demleme',
    firstCoffeeBrewHint: 'Bir sonraki demlemede bu kahve ve ekipmana özel öneriler almak için tadım notunu kaydet.',
    addCoffeeBtn: 'Kahve Ekle',
    editCoffeeBtn: 'Düzenle',
    deleteCoffeeBtn: 'Sil',
    coffeeStudioKicker: 'Kahve Rafı',
    addCoffeeTitle: 'Yeni Kahve Ekle',
    editCoffeeTitle: 'Kahveyi Düzenle',
    coffeeNameLabel: 'Kahve Adı',
    processLabel: 'İşlem Türü',
    varietalLabel: 'Çeşit / Varyete',
    roastLevelLabel: 'Kavrum Derecesi',
    roastDateLabel: 'Kavrum Tarihi',
    restedDaysLabel: 'Dinlenme Süresi (Gün)',
    tastingAttributesLabel: 'Tadım Notaları ve Özellikler',
    addAttributePlaceholder: 'Nota ekleyin (örn. Karamel, Narenciye)',
    addAttributeBtn: 'Ekle',
    saveCoffeeBtn: 'Kahveyi Kaydet',
    sceneIdleTitle: 'Başlamaya Hazır',
    sceneDosingTitle: 'Kahve Ekleniyor',
    scenePouringTitle: 'Su Dökülüyor',
    sceneWaitingTitle: 'Demleniyor · Beklemede',
    sceneDrainingTitle: 'Valf Açıldı · Süzülüyor',
    scenePlungingTitle: 'Piston İndiriliyor',
    sceneReadyTitle: 'Kahveniz Hazır!',
    sceneReadySubtitle: 'Kahveniz taze demlendi ve servise hazır. Afiyet olsun!',
    sceneCinemaBtn: '3D Tam Ekran',
    sceneExitCinemaBtn: '3D Görünümden Çık',
    sceneHideControls: 'Kontrolleri Gizle',
    sceneShowControls: 'Kontrolleri Göster',
    sceneModeAuto: 'Canlı Takip',
    sceneModeDose: 'Kahve',
    sceneModePour: 'Su',
    sceneModeWait: 'Bekleme',
    sceneModeReady: 'Hazır',
    startTimerBtn: 'Demlemeyi Başlat',
    addCoffeeStepHeading: (g) => `${g} g Kahve Ekle`,
    releaseValveHeading: 'Valfi Aç ve Süz',
    plungePressHeading: 'Pistonu Yavaşça İndir',
    finishBrewBtn: 'Demlemeyi Bitir',
    saveBrewToLogBtn: 'Demlemeyi Kaydet',
    audioCuesLabel: 'Sesli Uyarı',
    audioCuesMutedLabel: 'Sessiz',
    voiceCuesLabel: 'Sesli Rehber',
    audioCuesAria: 'Adım ses uyarılarını aç veya kapat',
    voiceCuesAria: 'Eller serbest sesli yönlendirmeyi aç veya kapat',
    voiceReadyTest: 'Sesli demleme rehberi açıldı.',
    musicPlayAria: 'Demleme müziğini çal',
    musicPauseAria: 'Demleme müziğini durdur',
    musicNextTrackAria: 'Sonraki parça',
    musicLabel: 'Müzik',
    musicPausedLabel: 'Durduruldu',
    scene3dToggleLabel: '3D Sahne',
    scene2dModeLabel: '2D Hafif',
    scene3dLoading: '3D demleme sahnesi yükleniyor...',
    scene3dToggleAria: '3D demleme sahnesini aç veya kapat',
    adminKicker: 'İçerik Kontrolü',
    adminTitle: 'İpucu ve İçerik Yönetimi',
    adminSubtitle:
      'Uygulamadaki tüm barista notlarını ve tadım rehberlerini buradan düzenleyebilir, gizleyebilir veya yenisini ekleyebilirsiniz.',
    adminAddTip: 'Yeni İpucu',
    adminResetTips: 'Varsayılanlara Dön',
    adminAllPlacements: 'Tüm Bölümler',
    adminPlacementLabels: {
      calculator_advice: 'Hesaplayıcı · Barista Notu',
      home_flow: 'Ana Sayfa · Döküş Tekniği',
      recipes_curator: 'Tarifler · Günün Barista Notu',
      recipes_taste: 'Tarifler · Tadım ve Ayar Rehberi',
      custom: 'Özel İpucu',
    },
    adminTitleEn: 'Başlık (EN)',
    adminTitleTr: 'Başlık (TR)',
    adminBodyEn: 'İçerik (EN)',
    adminBodyTr: 'İçerik (TR)',
    adminPlacementLabel: 'Görüneceği Yer',
    adminVisibleLabel: 'Yayında',
    adminHiddenLabel: 'Gizli',
    adminSaveTip: 'Değişiklikleri Kaydet',
    adminEditTip: 'İpucunu Düzenle',
    adminCreateTip: 'Yeni İpucu Ekle',
    adminSavedToast: 'İpucu canlı olarak güncellendi',
    pourSequenceLabel: 'Döküş Sıralaması',
    customizeStepsBtn: 'Adımları Düzenle',
    hideStepEditorBtn: 'Düzenlemeyi Bitir',
    addStepBtn: 'Adım Ekle',
    resetPresetBtn: 'Varsayılana Dön',
    normalizeWaterBtn: '%100’e Eşitle',
    waterTotalPctLabel: 'Toplam Su',
    ingredientOrderLabel: 'Sıralama',
    waterFirstOption: 'Önce Su',
    coffeeFirstOption: 'Önce Kahve',
    stepActionLabel: 'Aşama',
    stepWaterPctLabel: 'Su %',
    stepDurationSecLabel: 'Sn',
    stepPourSecLabel: 'Döküş (sn)',
    stepWaitSecLabel: 'Bekleme (sn)',
    subPhasePouringBadge: 'Dökülüyor',
    subPhaseBloomBadge: 'Bloom · Bekleme',
    subPhaseWaitBadge: 'Bekleme · Süzülme',
    waitBloomHeading: 'Dur ve Bloom Bekle',
    waitDrawdownHeading: 'Bekle ve Süzülmesini İzle',
    timeRemainingSuffix: (sec) => `${sec} sn kaldı`,
    sceneBloomTitle: 'Bloom · Beklemede',
    customSequenceBadge: 'Özel',
    brewerSwitcherLabel: 'Ekipman Seç',
    vesselLabel: 'Kap',
    amountLabel: 'Miktar (g)',
    carafeLabel: 'Sürahi',
    cupLabel: 'Servis fincanı',
    vesselStage: {
      add_ice: { heading: '{vessel} {amount} g buz ekle', cue: '{vessel} {amount} gram buz ekleyin.', scene: 'Buz Ekleniyor', mode: 'Buz' },
      bypass_water: { heading: '{vessel} {amount} g sıcak su ekle', cue: 'Seyreltmek için {vessel} {amount} gram sıcak su ekleyin.', scene: 'Seyreltme Suyu Ekleniyor', mode: 'Seyrelt' },
      serve_cup: { heading: '{source} fincana dök', cue: '{source} servis fincanına dökün.', scene: 'Servis Fincanına Dökülüyor', mode: 'Servis' },
    },
    stageLabels: {
      add_ice: 'Buz Ekle',
      bypass_water: 'Seyreltme Suyu',
      serve_cup: 'Fincana Dök',
      dose_coffee: 'Kahve Ekle',
      pour_water: 'Su Dök',
      swirl: 'Nazik Çalkalama',
      stir: 'Nazik Karıştırma',
      break_crust: 'Kabuğu Kır ve Köpüğü Al',
      steep: 'Demlenmeye Bırak',
      release: 'Valf Açılışı',
      plunge: 'Yavaş Piston',
    },
    sceneSwirlTitle: 'Nazikçe Çalkalanıyor',
    sceneStirTitle: 'Yüzey Karıştırılıyor',
    sceneBreakCrustTitle: 'Kabuk Kırılıyor · Köpük Alınıyor',
    swirlStepHeading: 'Demleyiciyi Nazikçe Çalkala',
    stirStepHeading: 'Kahveyi Nazikçe Karıştır',
    breakCrustStepHeading: 'Kabuğu Kır ve Köpüğü Al',
    selectRecipeLabel: 'Tarif',
    unsavedChangesBadge: 'Kaydedilmemiş Taslak',
    updateRecipeBtn: 'Tarifi Güncelle',
    saveAsNewRecipeBtn: 'Yeni Tarif Olarak Kaydet',
    discardChangesBtn: 'Değişiklikleri Geri Al',
    resetToRecipeBtn: 'Tarife Sıfırla',
    recipeUpdatedToast: 'Tarif güncellendi',
    recipeCreatedToast: 'Yeni tarif kaydedildi',
    newRecipeNamePrompt: 'Yeni Tarif Adı',
    saveAsNewConfirmBtn: 'Tarifi Kaydet',
    deleteRecipeBtn: 'Sil',
    deleteRecipeConfirm: 'Silinsin mi?',
    poursCount: (n) => `${n} Döküş`,
    stepsCount: (n) => `${n} adım`,
  },
};
