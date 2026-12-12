import React, { useState } from 'react';
import { DESIGN_ASSETS } from '../data/assets.ts';
import {
  compressImageFileToDataUrl,
  MAX_CLOUD_PHOTO_DATA_URL_LENGTH,
} from '../lib/imageCompress.ts';
import { Icon } from './Icon.tsx';
import { NumericInput } from './NumericInput.tsx';
import { CoffeeManagerModal } from './CoffeeManagerModal.tsx';
import {
  calculateDoseForYield,
  celsiusToFahrenheit,
  formatRatio,
  formatTime,
  formatWaterAmount,
  getRestedDaysFromRoastDate,
  normalizeEquipmentKind,
  parseDosePair,
  parseRatioString,
  round1,
  round2,
} from '../lib/brewMath.ts';
import {
  deriveRecipeStepMeta,
  getDefaultSequenceForEquipment,
  getSequenceTotalDurationSec,
  resolvePourSequence,
  scalePourSequenceForCups,
  summarizePourSequence,
} from '../lib/pourSequences.ts';
import {
  getLocalizedLogFields,
  getLocalizedRecipeFields,
  localizeDripperType,
  localizeGrind,
  localizeProcess,
  localizeRoastLevel,
} from '../lib/baristaGuides.ts';
import type {
  BrewLogEntry,
  BrewTip,
  DripperMethod,
  GrindSize,
  Language,
  PourSequence,
  Recipe,
  RoastProfile,
} from '../types/brew.ts';
import type { Translations } from '../i18n/translations.ts';

import { buildPreBrewPrompt, findLatestRealLogForBrew } from '../lib/dialInAssistant.ts';
import { DialInPromptCard } from './DialInBrewFeedback.tsx';

interface BrewHomeViewProps {
  logs: BrewLogEntry[];
  lang: Language;
  t: Translations;
  tempUnit: 'C' | 'F';
  roasts: RoastProfile[];
  activeRoastId: string;
  onSelectRoast: (id: string) => void;
  onSaveRoast: (roast: RoastProfile, isEdit: boolean) => void;
  onDeleteRoast: (id: string) => void;
  drippers: DripperMethod[];
  activeDripperId: string;
  onSelectDripper: (id: string) => void;
  onAddCustomDripper: (dripper: DripperMethod) => void;
  recipes: Recipe[];
  selectedRecipeId?: string;
  onSelectRecipe: (recipeId: string) => void;
  onOpenRecipes: () => void;
  cups: number;
  onChangeCups: (cups: number) => void;
  latestLog: BrewLogEntry | null;
  homeFlowTip?: BrewTip | null;
  customTips?: BrewTip[];
  onStartBrew: (
    dripper: DripperMethod,
    cups: number,
    sequence: PourSequence,
    recipe?: Recipe | null
  ) => void;
  onReplayLog: (entry: BrewLogEntry) => void;
  onOpenHistory: () => void;
}

const DRIPPER_TYPES = ['Conical', 'Flat Bed', 'Immersion', 'Hybrid'] as const;
const GRIND_SIZES: GrindSize[] = ['Fine', 'Med-Fine', 'Medium', 'Med-Coarse', 'Coarse'];

export function BrewHomeView({
  lang,
  t,
  tempUnit,
  roasts,
  activeRoastId,
  onSelectRoast,
  onSaveRoast,
  onDeleteRoast,
  drippers,
  activeDripperId,
  onSelectDripper,
  onAddCustomDripper,
  recipes,
  selectedRecipeId,
  onSelectRecipe,
  onOpenRecipes,
  cups,
  onChangeCups,
  latestLog,
  logs,
  homeFlowTip,
  customTips = [],
  onStartBrew,
  onReplayLog,
  onOpenHistory,
}: BrewHomeViewProps) {
  const [replayFeedback, setReplayFeedback] = useState(false);
  const [roastPickerOpen, setRoastPickerOpen] = useState(false);
  const [coffeeModalOpen, setCoffeeModalOpen] = useState(false);
  const [editingRoast, setEditingRoast] = useState<RoastProfile | null>(null);

  // Custom Dripper Modal State
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customType, setCustomType] = useState<string>('Conical');
  const [customRatio, setCustomRatio] = useState<number>(16.0);
  const [customTemp, setCustomTemp] = useState<number>(93);
  const [customYield, setCustomYield] = useState<number>(250);
  const [customGrind, setCustomGrind] = useState<GrindSize>('Med-Fine');
  const [customNotes, setCustomNotes] = useState('');
  const [customPhoto, setCustomPhoto] = useState<string>('');
  const [customError, setCustomError] = useState<string>('');

  const activeRoast = roasts.find((r) => r.id === activeRoastId) || roasts[0];
  const activeDripper = drippers.find((d) => d.id === activeDripperId) || drippers[0];
  const activeEquipment = normalizeEquipmentKind(activeDripper.id, activeDripper.type);

  // Only recipes belonging to the active dripper from the Recipes tab
  const methodRecipes = recipes.filter((r) => r.method === activeDripper.id);
  const activeRecipe =
    methodRecipes.find((r) => r.id === selectedRecipeId) || methodRecipes[0] || null;

  const recipeDosePair = activeRecipe ? parseDosePair(activeRecipe.dose) : null;
  const activeRatioVal = activeRecipe
    ? parseRatioString(activeRecipe.ratio)
    : activeDripper.ratioVal;
  const baseWaterMl = recipeDosePair ? recipeDosePair.water : activeDripper.baseWaterMl;
  const totalWater = round2(baseWaterMl * cups);
  const coffeeGrams = recipeDosePair
    ? round1(recipeDosePair.coffee * cups)
    : calculateDoseForYield(totalWater, activeRatioVal);
  const ratioStr = activeRecipe ? activeRecipe.ratio : formatRatio(activeRatioVal);

  const recipeTempMatch = activeRecipe?.temp.match(/(\d{2,3})/);
  const activeTempC = recipeTempMatch ? parseInt(recipeTempMatch[1], 10) : activeDripper.tempC;
  const activeGrind = activeRecipe ? activeRecipe.grind : activeDripper.grind;

  const activeRecipeSequence = activeRecipe
    ? resolvePourSequence(
        activeEquipment,
        activeRecipe.pourSequence,
        activeRecipe.pourSequenceId,
        activeRecipe.id
      )
    : getDefaultSequenceForEquipment(activeEquipment);
  const activeSequenceDuration = getSequenceTotalDurationSec(activeRecipeSequence);
  const preBrewLog = findLatestRealLogForBrew(logs, activeRoast.name, activeDripper.id);
  const activeSequenceMeta = deriveRecipeStepMeta(activeRecipeSequence);
  const scaledHomeSequence = scalePourSequenceForCups(activeRecipeSequence, cups);
  const activeSequenceSummary = summarizePourSequence(scaledHomeSequence, totalWater, lang);

  const tempDisplay =
    tempUnit === 'C'
      ? `${activeTempC}°C`
      : `${celsiusToFahrenheit(activeTempC)}°F`;
  const tempSub =
    lang === 'tr'
      ? tempUnit === 'C'
        ? `${celsiusToFahrenheit(activeTempC)}°F • İdeal sıcaklık`
        : `${activeTempC}°C • İdeal sıcaklık`
      : tempUnit === 'C'
        ? `${celsiusToFahrenheit(activeTempC)}°F off boil`
        : `${activeTempC}°C off boil`;

  const activeRecipeLoc = activeRecipe ? getLocalizedRecipeFields(activeRecipe, lang) : null;
  const latestLogLoc = latestLog ? getLocalizedLogFields(latestLog, lang) : null;

  const handleStartRoutine = () => {
    onStartBrew(activeDripper, cups, activeRecipeSequence, activeRecipe);
  };

  const handleReplay = () => {
    if (!latestLog) return;
    setReplayFeedback(true);
    onReplayLog(latestLog);
    window.setTimeout(() => setReplayFeedback(false), 1200);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFileToDataUrl(file, {
        maxEdge: 480,
        quality: 0.72,
        maxDataUrlLength: MAX_CLOUD_PHOTO_DATA_URL_LENGTH,
      });
      setCustomPhoto(compressed);
      setCustomError('');
    } catch {
      setCustomError(
        lang === 'tr'
          ? 'Görsel sıkıştırılamadı veya çok büyük. Lütfen başka bir fotoğraf seçin.'
          : 'Could not compress image within size limits. Please choose another photo.'
      );
    }
  };

  const handleCreateCustomDripper = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = customName.trim();
    if (!trimmed) {
      setCustomError(lang === 'tr' ? 'Lütfen bir demleyici adı girin.' : 'Please enter a dripper name.');
      return;
    }
    const safeTemp = Math.min(100, Math.max(80, Number(customTemp) || 93));
    const safeYield = Math.min(600, Math.max(100, Number(customYield) || 250));
    const newDripper: DripperMethod = {
      id: `custom_${Date.now()}`,
      name: trimmed,
      type: customType,
      description:
        customNotes.trim() || `${customType} filter profile tuned to your recipe.`,
      descriptionTr:
        customNotes.trim() || `Tarifinize göre ayarlanmış ${localizeDripperType(customType, 'tr').toLowerCase()} filtre profili.`,
      ratioVal: customRatio,
      ratioNote: `Custom ${customType.toLowerCase()} preset`,
      ratioNoteTr: `Özel ${localizeDripperType(customType, 'tr').toLowerCase()} profili`,
      tempC: safeTemp,
      tempNote: `${celsiusToFahrenheit(safeTemp)}°F off boil`,
      grind: customGrind,
      grindNote: '',
      baseWaterMl: safeYield,
      targetDurationSec: 180,
      flowTitle: 'Balanced Custom Pour',
      flowTitleTr: 'Dengeli Özel Döküş',
      flowNote: customNotes.trim() || 'Pour steadily in concentric circles for even extraction.',
      flowNoteTr: customNotes.trim() || 'Eşit ekstraksiyon için sabit ve dairesel akışla dökün.',
      iconName: 'coffee_maker',
      photoUrl: customPhoto || undefined,
      isCustom: true,
    };

    onAddCustomDripper(newDripper);
    setCustomName('');
    setCustomNotes('');
    setCustomPhoto('');
    setCustomRatio(16.0);
    setCustomTemp(93);
    setCustomYield(250);
    setCustomType('Conical');
    setCustomGrind('Med-Fine');
    setCustomError('');
    setCustomModalOpen(false);
  };

  return (
    <div className="flex flex-col w-full pb-8">
      {/* Ritual Greeting / Mood Banner */}
      <section className="px-4 sm:px-6 pt-5 pb-3 flex items-center justify-between gap-3">
        <div className="flex flex-col">
          <div className="flex items-center gap-1.5 text-secondary mb-1">
            <Icon name="wb_twilight" size={16} />
            <span className="font-mono text-[11px] uppercase tracking-[0.12em] font-semibold">
              {t.firstExtraction}
            </span>
          </div>
          <h2 className="text-[26px] sm:text-[32px] leading-[34px] sm:leading-[40px] text-on-surface tracking-tight font-semibold">
            {t.morningPour}
          </h2>
        </div>
        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-container-high text-on-surface-variant shadow-sm shrink-0">
          <span className="w-2 h-2 rounded-full bg-secondary-container animate-pulse" aria-hidden="true" />
          <span className="font-mono text-[11px] tracking-[0.08em] uppercase font-semibold">
            {t.kettleReady}
          </span>
        </div>
      </section>

      {/* Responsive Desktop Split: Left Column (Origin + Dripper Carousel), Right Column (Target Specs + CTA + Latest Log) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-y-2 lg:gap-x-8 px-4 sm:px-6">
        {/* Left / Primary Column */}
        <div className="lg:col-span-7 flex flex-col gap-5">
          {/* Featured Roast Card: Tactile Journal Style */}
          <section className="pt-1">
            <div className="relative overflow-hidden rounded-xl bg-surface-container p-5 sm:p-6 shadow-sm">
              <div className="flex items-start justify-between gap-4 relative z-10">
                <div className="flex flex-col min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 mb-1.5 text-secondary">
                    <Icon name="local_cafe" size={16} />
                    <span className="font-mono text-[11px] uppercase font-semibold tracking-[0.08em]">
                      {t.todaysSingleOrigin}
                    </span>
                  </div>
                  <h3 className="text-[18px] sm:text-[20px] text-on-surface font-semibold tracking-tight leading-snug">
                    {activeRoast.name}
                  </h3>
                  <p className="text-[12px] text-on-surface-variant mt-1">
                    {lang === 'tr' && activeRoast.originNoteTr
                      ? activeRoast.originNoteTr
                      : activeRoast.originNote}
                  </p>
                  <div className="flex flex-wrap gap-1.5 mt-3">
                    {(lang === 'tr' && activeRoast.tastingNotesTr
                      ? activeRoast.tastingNotesTr
                      : activeRoast.tastingNotes
                    ).map((note) => (
                      <span
                        key={note}
                        className="px-2.5 py-0.5 rounded-full bg-surface-container-highest text-on-surface font-mono text-[11px] font-medium"
                      >
                        {note}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-lg overflow-hidden shrink-0 shadow-sm relative">
                  <img
                    src={activeRoast.photoUrl}
                    alt={activeRoast.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-primary/20 via-transparent to-transparent" />
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 bg-surface-container-low rounded-lg px-3.5 py-2.5">
                <div className="flex items-center gap-2">
                  <Icon name="calendar_today" size={16} className="text-secondary" />
                  <span className="text-[12px] text-on-surface-variant">
                    {t.restedDays(
                      getRestedDaysFromRoastDate(activeRoast.roastDate, activeRoast.restedDays)
                    )}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label={`${t.editCoffeeBtn} ${activeRoast.name}`}
                    onClick={() => {
                      setEditingRoast(activeRoast);
                      setCoffeeModalOpen(true);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface font-mono text-[10px] uppercase tracking-[0.06em] font-semibold flex items-center gap-1 transition-colors"
                  >
                    <Icon name="edit" size={13} />
                    <span>{t.editCoffeeBtn}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingRoast(null);
                      setCoffeeModalOpen(true);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-secondary/15 hover:bg-secondary/25 text-secondary font-mono text-[10px] uppercase tracking-[0.06em] font-semibold flex items-center gap-1 transition-colors"
                  >
                    <Icon name="add" size={13} />
                    <span>{t.addCoffeeBtn}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRoastPickerOpen((prev) => !prev)}
                    aria-expanded={roastPickerOpen}
                    className="text-secondary font-mono text-[11px] uppercase tracking-[0.08em] font-semibold hover:opacity-80 transition-opacity flex items-center gap-1 pl-1 min-h-[32px]"
                  >
                    <span>{t.switchRoast}</span>
                    <Icon name={roastPickerOpen ? 'expand_less' : 'arrow_forward'} size={14} />
                  </button>
                </div>
              </div>

              {/* Inline Roast Switcher & Quick Management Drawer */}
              {roastPickerOpen && (
                <div className="mt-3 pt-3 border-t border-outline-variant/40 grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {roasts.map((roast) => {
                    const selected = roast.id === activeRoast.id;
                    return (
                      <div
                        key={roast.id}
                        className={`rounded-lg transition-colors flex items-center justify-between gap-1 p-2 ${
                          selected
                            ? 'bg-primary text-on-primary'
                            : 'bg-surface-container-low hover:bg-surface-container-high text-on-surface'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onSelectRoast(roast.id);
                            setRoastPickerOpen(false);
                          }}
                          className="text-left flex-1 min-w-0 px-1 flex flex-col gap-0.5"
                        >
                          <span className="text-[13px] font-semibold truncate">{roast.name}</span>
                          <span
                            className={`text-[11px] truncate ${
                              selected ? 'text-white/75' : 'text-on-surface-variant'
                            }`}
                          >
                            {localizeProcess(roast.process, lang)} · {localizeRoastLevel(roast.roastLevel, lang)}
                          </span>
                        </button>
                        <button
                          type="button"
                          aria-label={`${t.editCoffeeBtn} ${roast.name}`}
                          onClick={() => {
                            setEditingRoast(roast);
                            setCoffeeModalOpen(true);
                          }}
                          className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 transition-colors ${
                            selected
                              ? 'hover:bg-white/15 text-white/80'
                              : 'hover:bg-surface-container-highest text-on-surface-variant'
                          }`}
                        >
                          <Icon name="edit" size={13} />
                        </button>
                      </div>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => {
                      setEditingRoast(null);
                      setCoffeeModalOpen(true);
                    }}
                    className="p-2.5 rounded-lg border border-dashed border-outline-variant text-secondary hover:bg-surface-container-low font-mono text-[11px] uppercase tracking-[0.06em] font-semibold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Icon name="add" size={14} />
                    <span>{t.addCoffeeBtn}</span>
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* Filter Methods Horizontal Selector */}
          <section className="py-1">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="text-[18px] text-on-surface font-semibold whitespace-nowrap">
                {t.selectDripper}
              </h3>
              <div className="flex items-center gap-2 shrink-0">
                <span className="font-mono text-[11px] text-on-surface-variant tracking-[0.08em] whitespace-nowrap font-semibold">
                  {t.methodsCount(drippers.length)}
                </span>
                <button
                  type="button"
                  onClick={() => setCustomModalOpen(true)}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-secondary/10 text-secondary font-mono text-[11px] uppercase tracking-[0.08em] font-semibold hover:bg-secondary/20 transition-colors active:scale-95 whitespace-nowrap"
                >
                  <Icon name="add" size={14} />
                  <span>{t.custom}</span>
                </button>
              </div>
            </div>

            <div className="flex overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0 gap-4 no-scrollbar pb-2 pt-1">
              {drippers.map((method) => {
                const isActive = method.id === activeDripper.id;
                const desc =
                  lang === 'tr' && method.descriptionTr
                    ? method.descriptionTr
                    : method.description;
                return (
                  <button
                    key={method.id}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => onSelectDripper(method.id)}
                    className={`shrink-0 w-64 text-left p-4 rounded-xl transition-transform duration-150 active:scale-[0.98] flex flex-col justify-between ${
                      isActive
                        ? 'bg-primary text-on-primary shadow-md'
                        : 'bg-surface-container text-on-surface shadow-sm hover:bg-surface-container-high'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div
                          className={`w-9 h-9 rounded-full flex items-center justify-center overflow-hidden shrink-0 ${
                            isActive
                              ? 'bg-white/10 text-white'
                              : 'bg-surface-container-highest text-on-surface'
                          }`}
                        >
                          {method.photoUrl ? (
                            <img
                              src={method.photoUrl}
                              alt={method.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Icon name={method.iconName} size={19} />
                          )}
                        </div>
                        {isActive ? (
                          <span className="px-2.5 py-0.5 rounded-full bg-secondary text-on-secondary font-mono text-[11px] uppercase tracking-[0.08em] font-semibold">
                            {t.active}
                          </span>
                        ) : (
                          <span className="font-mono text-[11px] text-on-surface-variant uppercase tracking-[0.08em] font-medium">
                            {localizeDripperType(method.type, lang)}
                          </span>
                        )}
                      </div>

                      <h4
                        className={`text-[18px] font-semibold mt-4 truncate ${
                          isActive ? 'text-white' : 'text-on-surface'
                        }`}
                      >
                        {method.name}
                      </h4>
                      <p
                        className={`text-[12px] mt-1 leading-snug line-clamp-2 ${
                          isActive ? 'text-white/75' : 'text-on-surface-variant'
                        }`}
                      >
                        {desc}
                      </p>
                    </div>

                    <div
                      className={`mt-4 flex items-center justify-between rounded-lg px-3 py-2 ${
                        isActive
                          ? 'bg-white/10 text-white'
                          : 'bg-surface-container-lowest text-on-surface'
                      }`}
                    >
                      <span
                        className={`font-mono text-[11px] uppercase tracking-[0.08em] ${
                          isActive ? 'opacity-80' : 'text-on-surface-variant'
                        }`}
                      >
                        {t.goldenRatio}
                      </span>
                      <span className="font-mono text-[14px] font-semibold tabular-nums">
                        {formatRatio(method.ratioVal)}
                      </span>
                    </div>
                  </button>
                );
              })}

              {/* Add Custom Dripper Card */}
              <button
                type="button"
                onClick={() => setCustomModalOpen(true)}
                className="shrink-0 w-52 p-4 rounded-xl border border-dashed border-outline-variant bg-surface-container-low/60 hover:bg-surface-container text-on-surface-variant hover:text-on-surface flex flex-col items-center justify-center text-center gap-2 transition-colors active:scale-[0.98]"
              >
                <div className="w-10 h-10 rounded-full bg-surface-container-high flex items-center justify-center text-secondary">
                  <Icon name="add" size={22} />
                </div>
                <span className="text-[16px] text-on-surface font-semibold">
                  {t.customDripperTitle}
                </span>
                <span className="text-[12px] text-on-surface-variant leading-snug">
                  {t.customDripperSub}
                </span>
              </button>
            </div>
          </section>

          {/* Sensory Visual Break: Pour Technique Guide (Admin-controlled) */}
          {(!homeFlowTip || homeFlowTip.enabled) && (
            <section className="py-1">
              <div className="relative rounded-xl overflow-hidden bg-surface-container p-4 flex items-center gap-4">
                <div className="w-14 h-14 rounded-lg bg-surface-container-high shrink-0 overflow-hidden relative flex items-center justify-center">
                  <img
                    src={DESIGN_ASSETS.kettlePour}
                    alt="Gooseneck kettle pour flow guide"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="font-mono text-[11px] text-secondary font-semibold uppercase tracking-[0.08em]">
                    {homeFlowTip
                      ? lang === 'tr'
                        ? homeFlowTip.titleTr
                        : homeFlowTip.titleEn
                      : t.dripFlowAdvisory}
                  </span>
                  <h4 className="text-[14px] font-semibold text-on-surface truncate">
                    {lang === 'tr' && activeDripper.flowTitleTr
                      ? activeDripper.flowTitleTr
                      : activeDripper.flowTitle}
                  </h4>
                  <p className="text-[12px] text-on-surface-variant line-clamp-2">
                    {homeFlowTip
                      ? lang === 'tr'
                        ? homeFlowTip.bodyTr
                        : homeFlowTip.bodyEn
                      : lang === 'tr' && activeDripper.flowNoteTr
                        ? activeDripper.flowNoteTr
                        : activeDripper.flowNote}
                  </p>
                </div>
              </div>
            </section>
          )}

          {/* Custom Admin Tips (if any enabled) */}
          {customTips.filter((tip) => tip.enabled).map((tip) => (
            <section key={tip.id} className="py-0.5">
              <div className="rounded-xl bg-surface-container-low p-4 flex items-start gap-3">
                <Icon name="psychology_alt" size={18} className="text-secondary mt-0.5" />
                <div className="min-w-0">
                  <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-secondary font-semibold block">
                    {lang === 'tr' ? tip.titleTr : tip.titleEn}
                  </span>
                  <p className="text-[12px] text-on-surface-variant mt-0.5 leading-relaxed">
                    {lang === 'tr' ? tip.bodyTr : tip.bodyEn}
                  </p>
                </div>
              </div>
            </section>
          ))}
        </div>

        {/* Right / Dialed Target Specs & CTA Column */}
        <div className="lg:col-span-5 flex flex-col gap-5 mt-3 lg:mt-1">
          {/* Live Dialed Brew Parameter Dashboard */}
          <section>
            <div className="rounded-xl bg-surface-container-low p-4 sm:p-5 shadow-sm">
              <div className="flex items-center justify-between pb-3 mb-2">
                <div className="flex items-center gap-2">
                  <Icon name="tune" size={18} className="text-secondary" />
                  <span className="font-mono text-[11px] uppercase font-semibold text-on-surface tracking-[0.08em]">
                    {t.brewTargetSpecs}
                  </span>
                </div>
                <span className="font-mono text-[11px] uppercase font-bold text-secondary tracking-[0.1em]">
                  {activeDripper.name}
                </span>
              </div>

              {/* Bento Grid for 3 Primary Parameters */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="flex flex-col bg-surface-container rounded-lg p-3 shadow-sm">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-mono text-[10px] uppercase text-on-surface-variant font-semibold tracking-wider">
                      {t.waterTemp}
                    </span>
                    <Icon name="thermostat" size={15} className="text-secondary" />
                  </div>
                  <div className="text-[18px] font-semibold text-on-surface mt-auto tabular-nums">
                    {tempDisplay}
                  </div>
                  <span className="text-[11px] text-on-surface-variant leading-tight mt-0.5 truncate">
                    {tempSub}
                  </span>
                </div>

                <div className="flex flex-col bg-surface-container rounded-lg p-3 shadow-sm">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-mono text-[10px] uppercase text-on-surface-variant font-semibold tracking-wider">
                      {t.grind}
                    </span>
                    <Icon name="grain" size={15} className="text-secondary" />
                  </div>
                  <div
                    data-testid="home-grind-value"
                    className="text-[18px] font-semibold text-on-surface mt-auto truncate"
                  >
                    {localizeGrind(activeGrind, lang)}
                  </div>
                  <span className="text-[11px] text-on-surface-variant leading-tight mt-0.5 truncate">
                    {activeRecipeLoc ? activeRecipeLoc.tag : localizeDripperType(activeDripper.type, lang)}
                  </span>
                </div>

                <div className="flex flex-col bg-surface-container rounded-lg p-3 shadow-sm">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-mono text-[10px] uppercase text-on-surface-variant font-semibold tracking-wider">
                      {t.yield}
                    </span>
                    <Icon name="water_drop" size={15} className="text-secondary" />
                  </div>
                  <div className="text-[18px] font-semibold text-on-surface mt-auto tabular-nums">
                    {formatWaterAmount(totalWater)} ml
                  </div>
                  <span className="text-[11px] text-on-surface-variant leading-tight mt-0.5 tabular-nums">
                    {coffeeGrams.toFixed(1)}
                    {t.beansSuffix}
                  </span>
                </div>
              </div>

              {/* Tactile Interactive Dosage Adjuster Bar */}
              <div className="mt-4 bg-surface rounded-lg p-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-secondary-fixed flex items-center justify-center text-on-secondary-fixed shrink-0">
                    <Icon name="scale" size={17} />
                  </div>
                  <div className="min-w-0">
                    <div className="font-mono text-[14px] text-on-surface font-semibold tabular-nums">
                      {t.ratioPrefix} {ratioStr}
                    </div>
                    <div className="text-[11px] text-on-surface-variant truncate">
                      {activeRecipeLoc
                        ? activeRecipeLoc.title
                        : lang === 'tr' && activeDripper.ratioNoteTr
                          ? activeDripper.ratioNoteTr
                          : activeDripper.ratioNote}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    aria-label="Decrease cups"
                    onClick={() => onChangeCups(Math.max(1, cups - 1))}
                    disabled={cups <= 1}
                    className="w-9 h-9 rounded-lg bg-surface-container flex items-center justify-center text-on-surface hover:bg-surface-container-highest disabled:opacity-40 transition-colors active:scale-95"
                  >
                    <Icon name="remove" size={18} />
                  </button>
                  <span className="font-mono text-[13px] font-semibold px-1.5 min-w-[56px] text-center text-on-surface tabular-nums">
                    {cups === 1 ? t.cupSingular : `${cups} ${t.cupPlural}`}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase cups"
                    onClick={() => onChangeCups(Math.min(4, cups + 1))}
                    disabled={cups >= 4}
                    className="w-9 h-9 rounded-lg bg-surface-container flex items-center justify-center text-on-surface hover:bg-surface-container-highest disabled:opacity-40 transition-colors active:scale-95"
                  >
                    <Icon name="add" size={18} />
                  </button>
                </div>
              </div>

              {/* Recipes from Recipes Tab (synced live!) */}
              <div
                className="mt-3.5 pt-3.5 border-t border-outline-variant/30 flex flex-col gap-2.5"
                data-testid="home-recipe-selector"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-on-surface-variant font-semibold">
                      {t.navRecipes}
                    </span>
                    <span className="font-mono text-[11px] text-outline tabular-nums truncate">
                      · {lang === 'tr' ? activeSequenceMeta.structureSummaryTr : activeSequenceMeta.structureSummaryEn}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenRecipes}
                    className="font-mono text-[10px] uppercase tracking-[0.08em] font-semibold text-secondary hover:opacity-80 transition-opacity shrink-0"
                  >
                    {lang === 'tr' ? 'Tarifleri Düzenle' : 'Edit Recipes'} →
                  </button>
                </div>

                {methodRecipes.length > 0 ? (
                  <>
                    <div
                      className="flex flex-wrap gap-1.5"
                      role="group"
                      aria-label={t.navRecipes}
                    >
                      {methodRecipes.map((recipe) => {
                        const isSelected = activeRecipe?.id === recipe.id;
                        const loc = getLocalizedRecipeFields(recipe, lang);
                        return (
                          <button
                            key={recipe.id}
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() => onSelectRecipe(recipe.id)}
                            className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold transition-all active:scale-[0.98] ${
                              isSelected
                                ? 'bg-primary text-on-primary shadow-sm'
                                : 'bg-surface-container text-on-surface hover:bg-surface-container-high'
                            }`}
                          >
                            {loc.title}
                          </button>
                        );
                      })}
                    </div>
                    <p
                      data-testid="home-recipe-sequence-summary"
                      className="font-mono text-[11px] text-secondary font-medium truncate tabular-nums"
                    >
                      {activeSequenceSummary}
                    </p>
                  </>
                ) : (
                  <div className="flex items-center justify-between gap-2 bg-surface rounded-lg px-3 py-2">
                    <span className="text-[12px] text-on-surface-variant">
                      {lang === 'tr'
                        ? 'Bu demleyici için henüz tarif yok.'
                        : 'No saved recipes for this brewer yet.'}
                    </span>
                    <button
                      type="button"
                      onClick={onOpenRecipes}
                      className="px-2.5 py-1 rounded-md bg-secondary/15 text-secondary font-mono text-[10px] uppercase font-semibold shrink-0"
                    >
                      + {t.newRecipe}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </section>

          <section className="space-y-3">
            {preBrewLog && (
              <DialInPromptCard prompt={buildPreBrewPrompt(preBrewLog, activeSequenceDuration, lang)} t={t} />
            )}
            <button
              type="button"
              onClick={handleStartRoutine}
              className="group relative w-full h-14 rounded-xl bg-primary text-on-primary flex items-center justify-center gap-2.5 shadow-md transition-all active:scale-[0.98] hover:opacity-95 overflow-hidden"
            >
              <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-700" />
              <Icon name="timer" size={22} className="text-secondary-container" />
              <span className="text-[17px] text-white font-semibold tracking-tight">
                {t.startBrewRoutine}
              </span>
              <span className="font-mono text-[11px] text-white/75 uppercase tracking-[0.12em] pl-1 font-medium tabular-nums">
                • {formatTime(activeSequenceDuration)}
              </span>
            </button>
          </section>

          {/* Recent Favorite Brew Log Card with 1-Tap Replay */}
          {latestLog && (
            <section>
              <div className="flex items-center justify-between mb-2.5">
                <h3 className="text-[18px] text-on-surface font-semibold">
                  {t.latestStarExtraction}
                </h3>
                <button
                  type="button"
                  onClick={onOpenHistory}
                  className="font-mono text-[11px] text-on-surface-variant uppercase tracking-[0.08em] font-semibold hover:text-on-surface transition-colors"
                >
                  {t.history}
                </button>
              </div>
              <div className="rounded-xl bg-surface-container p-4 shadow-sm">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-lg bg-surface-container-highest flex items-center justify-center text-on-surface shrink-0">
                      <Icon name="award_star" size={21} className="text-secondary" />
                    </div>
                    <div className="flex flex-col min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[18px] font-semibold text-on-surface leading-tight tabular-nums">
                          {latestLog.score.toFixed(1)}
                        </span>
                        <span className="text-[12px] text-on-surface-variant">
                          {t.cupScoreSuffix}
                        </span>
                      </div>
                      <div className="text-[12px] text-on-surface font-medium mt-0.5 truncate">
                        {latestLog.coffeeName} • {latestLog.methodLabel}
                      </div>
                      <div className="text-[12px] text-on-surface-variant truncate">
                        {latestLogLoc?.dateLabel || latestLog.dateLabel} • {latestLog.durationLabel} {t.totalTimeSuffix}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleReplay}
                    className="shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-lg bg-surface-container-high text-on-surface hover:bg-surface-container-highest transition-colors font-mono text-[11px] uppercase tracking-[0.08em] font-semibold shadow-sm active:scale-95"
                  >
                    <Icon name={replayFeedback ? 'check' : 'replay'} size={15} className="text-secondary" />
                    <span>{replayFeedback ? t.loaded : t.replay}</span>
                  </button>
                </div>

                <div className="mt-3.5 flex items-center justify-between bg-surface-container-low rounded-lg px-4 py-2 text-on-surface-variant font-mono text-[11px] tracking-[0.06em] tabular-nums">
                  <span>
                  {latestLog.coffeeGrams.toFixed(1)}g → {formatWaterAmount(latestLog.finalWaterGrams ?? latestLog.waterGrams)}g
                  </span>
                  <span aria-hidden="true">•</span>
                  <span>
                    {tempUnit === 'C'
                      ? `${latestLog.tempC}°C`
                      : `${celsiusToFahrenheit(latestLog.tempC)}°F`}{' '}
                    {t.tempSuffix}
                  </span>
                  <span aria-hidden="true">•</span>
                  <span className="text-secondary font-semibold">{latestLog.ratio}</span>
                </div>
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Custom Dripper Configuration Modal */}
      {customModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="customDripperTitle"
          className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-primary/40 backdrop-blur-sm p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCustomModalOpen(false);
          }}
        >
          <div className="w-full max-w-md max-h-[92dvh] overflow-y-auto bg-surface rounded-t-2xl sm:rounded-2xl shadow-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-secondary font-semibold block">
                  {t.customBrewerKicker}
                </span>
                <h3 id="customDripperTitle" className="text-[18px] text-on-surface font-semibold">
                  {t.addCustomDripper}
                </h3>
              </div>
              <button
                type="button"
                aria-label={t.closeLabel}
                onClick={() => setCustomModalOpen(false)}
                className="w-9 h-9 rounded-full bg-surface-container flex items-center justify-center text-on-surface-variant hover:text-on-surface transition-colors"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            <form className="flex flex-col gap-4" onSubmit={handleCreateCustomDripper} noValidate>
              {/* Photo Upload + Presets */}
              <div className="flex items-center gap-4 bg-surface-container-low rounded-xl p-3">
                <label
                  htmlFor="customPhotoInput"
                  className="w-16 h-16 rounded-xl bg-surface-container-high border border-dashed border-outline-variant flex flex-col items-center justify-center cursor-pointer overflow-hidden shrink-0 hover:bg-surface-container-highest transition-colors"
                >
                  {customPhoto ? (
                    <img
                      src={customPhoto}
                      alt="Dripper preview"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="flex flex-col items-center text-on-surface-variant">
                      <Icon name="add_a_photo" size={20} />
                      <span className="font-mono text-[9px] uppercase mt-0.5">{t.photoLabel}</span>
                    </div>
                  )}
                </label>
                <input
                  id="customPhotoInput"
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handlePhotoUpload}
                />
                <div className="flex flex-col gap-1.5 min-w-0">
                  <span className="text-[12px] font-medium text-on-surface">{t.dripperPhoto}</span>
                  <span className="text-[11px] text-on-surface-variant leading-tight">
                    {t.dripperPhotoHint}
                  </span>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <button
                      type="button"
                      aria-label="Use kettle pour photo"
                      onClick={() => setCustomPhoto(DESIGN_ASSETS.kettlePour)}
                      className={`w-8 h-8 rounded-lg overflow-hidden border transition-colors ${
                        customPhoto === DESIGN_ASSETS.kettlePour
                          ? 'border-secondary ring-2 ring-secondary/30'
                          : 'border-outline-variant'
                      }`}
                    >
                      <img
                        src={DESIGN_ASSETS.kettlePour}
                        alt="Kettle pour preset"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </button>
                    <button
                      type="button"
                      aria-label="Use coffee beans photo"
                      onClick={() => setCustomPhoto(DESIGN_ASSETS.beansCupping)}
                      className={`w-8 h-8 rounded-lg overflow-hidden border transition-colors ${
                        customPhoto === DESIGN_ASSETS.beansCupping
                          ? 'border-secondary ring-2 ring-secondary/30'
                          : 'border-outline-variant'
                      }`}
                    >
                      <img
                        src={DESIGN_ASSETS.beansCupping}
                        alt="Coffee beans preset"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </button>
                  </div>
                </div>
              </div>

              {/* Dripper Name */}
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="customNameInput"
                  className="font-mono text-[11px] uppercase tracking-[0.08em] text-on-surface-variant font-semibold"
                >
                  {t.dripperName}
                </label>
                <input
                  id="customNameInput"
                  type="text"
                  required
                  value={customName}
                  onChange={(e) => {
                    setCustomName(e.target.value);
                    if (customError) setCustomError('');
                  }}
                  placeholder={t.dripperNamePlaceholder}
                  className="w-full h-10 px-3 rounded-lg bg-surface-container-low border border-outline-variant/60 text-on-surface text-[14px] focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary"
                />
                {customError && (
                  <span className="text-[12px] text-error font-medium">{customError}</span>
                )}
              </div>

              {/* Dripper Type */}
              <div className="flex flex-col gap-1.5">
                <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-on-surface-variant font-semibold">
                  {t.dripperType}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {DRIPPER_TYPES.map((typeOption) => {
                    const active = customType === typeOption;
                    return (
                      <button
                        key={typeOption}
                        type="button"
                        onClick={() => setCustomType(typeOption)}
                        className={`px-3 py-1.5 rounded-full font-mono text-[11px] uppercase tracking-[0.08em] transition-colors ${
                          active
                            ? 'bg-primary text-on-primary font-semibold'
                            : 'bg-surface-container text-on-surface-variant font-medium hover:text-on-surface'
                        }`}
                      >
                        {localizeDripperType(typeOption, lang)}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Golden Ratio Slider */}
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="customRatioInput"
                    className="font-mono text-[11px] uppercase tracking-[0.08em] text-on-surface-variant font-semibold"
                  >
                    {t.goldenRatio}
                  </label>
                  <span className="font-mono text-[14px] font-semibold text-secondary tabular-nums">
                    1:{customRatio.toFixed(1)}
                  </span>
                </div>
                <input
                  id="customRatioInput"
                  type="range"
                  min={12.0}
                  max={18.0}
                  step={0.5}
                  value={customRatio}
                  onChange={(e) => setCustomRatio(parseFloat(e.target.value))}
                  className="w-full accent-secondary"
                />
              </div>

              {/* Temp & Yield */}
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="customTempInput"
                    className="font-mono text-[11px] uppercase tracking-[0.08em] text-on-surface-variant font-semibold"
                  >
                    {t.waterTemp} (°C)
                  </label>
                  <NumericInput
                    id="customTempInput"
                    min={60}
                    max={100}
                    step={1}
                    integer
                    value={customTemp}
                    fallbackValue={93}
                    onCommit={(val) => setCustomTemp(val)}
                    className="w-full h-10 px-3 rounded-lg bg-surface-container-low border border-outline-variant/60 text-on-surface font-mono text-[14px] tabular-nums focus:outline-none focus:border-primary"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="customYieldInput"
                    className="font-mono text-[11px] uppercase tracking-[0.08em] text-on-surface-variant font-semibold"
                  >
                    {t.baseYieldMl}
                  </label>
                  <NumericInput
                    id="customYieldInput"
                    min={50}
                    step={1}
                    integer
                    value={customYield}
                    fallbackValue={250}
                    onCommit={(val) => setCustomYield(val)}
                    className="w-full h-10 px-3 rounded-lg bg-surface-container-low border border-outline-variant/60 text-on-surface font-mono text-[14px] tabular-nums focus:outline-none focus:border-primary"
                  />
                </div>
              </div>

              {/* Grind Size */}
              <div className="flex flex-col gap-1.5">
                <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-on-surface-variant font-semibold">
                  {t.grindSize}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {GRIND_SIZES.map((g) => {
                    const active = customGrind === g;
                    return (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setCustomGrind(g)}
                        className={`px-2.5 py-1.5 rounded-lg text-[12px] transition-colors ${
                          active
                            ? 'bg-primary text-on-primary font-semibold'
                            : 'bg-surface-container text-on-surface-variant font-medium hover:text-on-surface'
                        }`}
                      >
                        {localizeGrind(g, lang)}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Optional Notes */}
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="customNotesInput"
                  className="font-mono text-[11px] uppercase tracking-[0.08em] text-on-surface-variant font-semibold"
                >
                  {t.brewNotes}
                </label>
                <input
                  id="customNotesInput"
                  type="text"
                  value={customNotes}
                  onChange={(e) => setCustomNotes(e.target.value)}
                  placeholder={t.brewNotesPlaceholder}
                  className="w-full h-10 px-3 rounded-lg bg-surface-container-low border border-outline-variant/60 text-on-surface text-[14px] focus:outline-none focus:border-primary"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setCustomModalOpen(false)}
                  className="flex-1 h-11 rounded-xl bg-surface-container text-on-surface text-[14px] font-medium hover:bg-surface-container-high transition-colors"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  className="flex-[2] h-11 rounded-xl bg-primary text-on-primary text-[14px] font-semibold hover:opacity-90 transition-opacity"
                >
                  {t.saveDripper}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Coffee Manager Modal (Add / Edit / Attributes / Delete) */}
      {coffeeModalOpen && (
        <CoffeeManagerModal
          initialRoast={editingRoast}
          lang={lang}
          t={t}
          onSave={onSaveRoast}
          onDelete={onDeleteRoast}
          canDelete={roasts.length > 1}
          onClose={() => {
            setCoffeeModalOpen(false);
            setEditingRoast(null);
          }}
        />
      )}
    </div>
  );
}
