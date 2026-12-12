import { useEffect, useMemo, useState } from 'react';
import { DESIGN_ASSETS } from '../data/assets.ts';
import { Icon } from './Icon.tsx';
import { PourSequenceEditor } from './PourSequenceEditor.tsx';
import {
  calculateDoseForYield,
  calculateRatioBreakdown,
  celsiusToFahrenheit,
  formatRatio,
  formatTime,
  formatWaterAmount,
  normalizeEquipmentKind,
  parseDosePair,
  parseRatioString,
  round1,
} from '../lib/brewMath.ts';
import {
  areSequenceStepsEqual,
  cloneSequence,
  compileSequenceToMilestones,
  deriveRecipeStepMeta,
  findMatchingBuiltInPreset,
  getDefaultSequenceForEquipment,
  resolvePourSequence,
} from '../lib/pourSequences.ts';
import { getLocalizedRecipeFields } from '../lib/baristaGuides.ts';
import type {
  BrewTip,
  DripperMethod,
  Language,
  PourSequence,
  Recipe,
} from '../types/brew.ts';
import type { Translations } from '../i18n/translations.ts';

interface RatioCalculatorViewProps {
  lang: Language;
  t: Translations;
  tempUnit: 'C' | 'F';
  drippers: DripperMethod[];
  activeDripperId: string;
  onSelectDripper: (id: string) => void;
  recipes: Recipe[];
  selectedRecipeId?: string;
  onSelectRecipe: (methodId: string, recipeId: string) => void;
  onSaveRecipe: (recipe: Recipe, isEdit: boolean) => void;
  onCustomRecipeBuilt?: () => void;
  adviceTip?: BrewTip | null;
  onStartFromCalculator: (
    dripper: DripperMethod,
    doseGrams: number,
    waterGrams: number,
    ratio: number,
    sequence: PourSequence,
    recipe?: Recipe | null
  ) => void;
}

const PRESET_RATIOS = [
  { value: 13.333, label: '1:13.3', subEn: 'Clever & French Press', subTr: 'Clever ve French Press' },
  { value: 15.0, label: '1:15.0', subEn: 'V60 Standard (20g/300ml)', subTr: 'V60 Standardı (20g/300ml)' },
  { value: 16.0, label: '1:16.0', subEn: 'Balanced Filter', subTr: 'Dengeli Filtre' },
  { value: 16.6, label: '1:16.6', subEn: 'Light & Delicate', subTr: 'Hafif ve Berrak' },
] as const;

export function RatioCalculatorView({
  lang,
  t,
  tempUnit,
  drippers,
  activeDripperId,
  onSelectDripper,
  recipes,
  selectedRecipeId,
  onSelectRecipe,
  onSaveRecipe,
  onCustomRecipeBuilt,
  adviceTip,
  onStartFromCalculator,
}: RatioCalculatorViewProps) {
  const selectedDripper = drippers.find((d) => d.id === activeDripperId) || drippers[0];
  const equipment = normalizeEquipmentKind(selectedDripper.id, selectedDripper.type);

  const methodRecipes = useMemo(
    () => recipes.filter((r) => r.method === selectedDripper.id),
    [recipes, selectedDripper.id]
  );
  const activeRecipe = useMemo(
    () => methodRecipes.find((r) => r.id === selectedRecipeId) || methodRecipes[0] || null,
    [methodRecipes, selectedRecipeId]
  );

  const savedSequence = useMemo(
    () =>
      activeRecipe
        ? resolvePourSequence(
            equipment,
            activeRecipe.pourSequence,
            activeRecipe.pourSequenceId,
            activeRecipe.id
          )
        : getDefaultSequenceForEquipment(equipment),
    [equipment, activeRecipe]
  );

  const savedDosePair = activeRecipe ? parseDosePair(activeRecipe.dose) : null;
  const savedRatio = activeRecipe ? parseRatioString(activeRecipe.ratio) : selectedDripper.ratioVal;
  const savedDose = savedDosePair
    ? savedDosePair.coffee
    : calculateDoseForYield(selectedDripper.baseWaterMl, savedRatio);

  const [dose, setDose] = useState<number>(savedDose);
  const [ratio, setRatio] = useState<number>(savedRatio);
  const [draftSequence, setDraftSequence] = useState<PourSequence>(() => cloneSequence(savedSequence));
  const [didEditSequenceInEditor, setDidEditSequenceInEditor] = useState(false);
  const [saveAsNewOpen, setSaveAsNewOpen] = useState(false);
  const [newRecipeTitle, setNewRecipeTitle] = useState('');
  const [saveToast, setSaveToast] = useState<string | null>(null);

  const syncKey = `${selectedDripper.id}::${activeRecipe?.id ?? 'none'}::${savedDose}::${savedRatio}::${JSON.stringify(savedSequence.steps)}`;

  useEffect(() => {
    setDose(savedDose);
    setRatio(savedRatio);
    setDraftSequence(cloneSequence(savedSequence));
    setDidEditSequenceInEditor(false);
    setSaveAsNewOpen(false);
    setNewRecipeTitle('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncKey]);

  useEffect(() => {
    if (!saveToast) return;
    const id = window.setTimeout(() => setSaveToast(null), 2400);
    return () => window.clearTimeout(id);
  }, [saveToast]);

  const breakdown = calculateRatioBreakdown(dose, ratio);
  const ratioKey = ratio.toFixed(1);
  const flavorDescription = t.ratioProfiles[ratioKey] || t.customRatioSpectrum;
  const isTr = lang === 'tr';

  const isDirty =
    Math.abs(dose - savedDose) > 0.05 ||
    Math.abs(ratio - savedRatio) > 0.05 ||
    !areSequenceStepsEqual(draftSequence.steps, savedSequence.steps);

  const activeRecipeLoc = activeRecipe ? getLocalizedRecipeFields(activeRecipe, lang) : null;
  const activeRecipeTitle = activeRecipeLoc ? activeRecipeLoc.title : selectedDripper.name;
  const tempMatch = activeRecipe?.temp.match(/(\d{2,3})/);
  const activeTempC = tempMatch ? parseInt(tempMatch[1], 10) : selectedDripper.tempC;
  const draftMeta = deriveRecipeStepMeta(draftSequence);

  const compiledMilestones = compileSequenceToMilestones(
    draftSequence,
    dose,
    breakdown.totalWater
  );

  const handleSwitchBrewer = (dripper: DripperMethod) => {
    onSelectDripper(dripper.id);
  };

  const handleDecreaseDose = () => {
    setDose((prev) => Math.max(10, Math.round((prev - 0.5) * 10) / 10));
  };

  const handleIncreaseDose = () => {
    setDose((prev) => Math.min(45, Math.round((prev + 0.5) * 10) / 10));
  };

  const handleDiscardDraft = () => {
    setDose(savedDose);
    setRatio(savedRatio);
    setDraftSequence(cloneSequence(savedSequence));
    setDidEditSequenceInEditor(false);
    setSaveAsNewOpen(false);
  };

  const buildUpdatedSequenceForRecipe = (titleEn: string, titleTr: string): PourSequence => {
    const matchedPreset = findMatchingBuiltInPreset({
      ...draftSequence,
      equipment,
    });
    return {
      ...cloneSequence(draftSequence),
      equipment,
      nameEn: titleEn,
      nameTr: titleTr,
      shortTagEn: draftMeta.shortTagEn,
      shortTagTr: draftMeta.shortTagTr,
      isCustom: !matchedPreset,
    };
  };

  const handleUpdateActiveRecipe = () => {
    if (!activeRecipe) return;
    const doseLabel = `${round1(dose)}g / ${formatWaterAmount(breakdown.totalWater)}g`;
    const ratioLabel = formatRatio(ratio);
    const nextSeq = buildUpdatedSequenceForRecipe(activeRecipe.title, activeRecipe.titleTr || activeRecipe.title);
    const matchedPreset = findMatchingBuiltInPreset(nextSeq);

    onSaveRecipe(
      {
        ...activeRecipe,
        ratio: ratioLabel,
        dose: doseLabel,
        time: draftMeta.timeLabel,
        timeNote: draftMeta.shortTagEn,
        timeNoteTr: draftMeta.shortTagTr,
        pourSequenceId: matchedPreset?.id,
        pourSequence: nextSeq,
      },
      true
    );
    setSaveToast(t.recipeUpdatedToast);
  };

  const handleOpenSaveAsNew = () => {
    const suffix = isTr ? 'Özel' : 'Custom';
    setNewRecipeTitle(`${activeRecipeTitle} (${suffix})`);
    setSaveAsNewOpen(true);
  };

  const handleConfirmSaveAsNew = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = newRecipeTitle.trim();
    if (!trimmed) return;
    const doseLabel = `${round1(dose)}g / ${formatWaterAmount(breakdown.totalWater)}g`;
    const ratioLabel = formatRatio(ratio);
    const nextSeq = buildUpdatedSequenceForRecipe(trimmed, trimmed);
    const matchedPreset = findMatchingBuiltInPreset(nextSeq);

    const newRecipe: Recipe = {
      id: `r_custom_${Date.now()}`,
      method: selectedDripper.id,
      tag: 'Custom',
      tagTr: 'Özel',
      title: trimmed,
      titleTr: trimmed,
      desc: activeRecipeLoc?.desc || `${selectedDripper.name} · ${isTr ? draftMeta.structureSummaryTr : draftMeta.structureSummaryEn}`,
      descTr: activeRecipeLoc?.desc || `${selectedDripper.name} · ${draftMeta.structureSummaryTr}`,
      ratio: ratioLabel,
      dose: doseLabel,
      grind: activeRecipe?.grind || selectedDripper.grind,
      grindNote: activeRecipe?.grindNote || selectedDripper.grindNote,
      time: draftMeta.timeLabel,
      timeNote: draftMeta.shortTagEn,
      timeNoteTr: draftMeta.shortTagTr,
      temp: activeRecipe?.temp || `${activeTempC}°C`,
      tempTr: activeRecipe?.tempTr || `${activeTempC}°C`,
      points: activeRecipe?.points ?? 9.0,
      saved: true,
      pourSequenceId: matchedPreset?.id,
      pourSequence: nextSeq,
    };

    onSaveRecipe(newRecipe, false);
    if (didEditSequenceInEditor && !matchedPreset && JSON.stringify(draftSequence.steps) !== JSON.stringify(savedSequence.steps)) {
      onCustomRecipeBuilt?.();
    }
    setSaveAsNewOpen(false);
    setNewRecipeTitle('');
    setSaveToast(t.recipeCreatedToast);
  };

  return (
    <div className="flex flex-col w-full px-4 sm:px-6 pb-8">
      {/* Top Greeting & Active Brewer Header */}
      <div className="flex items-center justify-between pt-5 pb-3 gap-2">
        <div className="flex items-center gap-1.5">
          <span className="inline-flex w-2 h-2 rounded-full bg-secondary animate-pulse" aria-hidden="true" />
          <span className="font-mono text-[11px] uppercase text-secondary tracking-[0.12em] font-semibold">
            {t.acousticBalance}
          </span>
        </div>
        <span className="font-mono text-[13px] text-on-surface-variant font-medium truncate">
          {selectedDripper.name} · {activeRecipeTitle}
        </span>
      </div>

      {/* Brewer Switcher Directly Inside Calculator */}
      <div
        role="group"
        aria-label={t.brewerSwitcherLabel}
        data-testid="calc-brewer-switcher"
        className="flex items-center gap-2 overflow-x-auto pb-2.5 no-scrollbar"
      >
        {drippers.map((dripper) => {
          const isSelected = dripper.id === selectedDripper.id;
          return (
            <button
              key={dripper.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => handleSwitchBrewer(dripper)}
              className={`shrink-0 inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-[13px] font-semibold transition-all active:scale-[0.98] ${
                isSelected
                  ? 'bg-primary text-on-primary shadow-sm'
                  : 'bg-surface-container text-on-surface hover:bg-surface-container-high'
              }`}
            >
              <Icon
                name={dripper.iconName}
                size={15}
                className={isSelected ? 'text-secondary-container' : 'text-secondary'}
              />
              <span>{dripper.name}</span>
            </button>
          );
        })}
      </div>

      {/* Unified Recipe Switcher for Selected Brewer */}
      {methodRecipes.length > 0 && (
        <div
          role="group"
          aria-label={t.selectRecipeLabel}
          data-testid="calc-recipe-switcher"
          className="flex items-center gap-1.5 overflow-x-auto pb-4 no-scrollbar"
        >
          <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-on-surface-variant font-semibold shrink-0 mr-1">
            {t.selectRecipeLabel}:
          </span>
          {methodRecipes.map((recipe) => {
            const isSelected = activeRecipe?.id === recipe.id;
            const loc = getLocalizedRecipeFields(recipe, lang);
            return (
              <button
                key={recipe.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelectRecipe(selectedDripper.id, recipe.id)}
                className={`shrink-0 px-3 py-1.5 rounded-lg text-[12px] font-semibold transition-all active:scale-[0.98] ${
                  isSelected
                    ? 'bg-secondary text-on-secondary shadow-sm'
                    : 'bg-surface-container-low text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
                }`}
              >
                {loc.title}
              </button>
            );
          })}
        </div>
      )}

      {/* Responsive Desktop 2-Column Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Hero Yield + Dose & Ratio Controls */}
        <div className="lg:col-span-6 flex flex-col gap-5">
          {/* Primary Yield Hero Display (Warm Paper Card Tier) */}
          <div className="relative overflow-hidden rounded-xl bg-surface-container p-6 shadow-sm flex flex-col gap-4">
            <div className="absolute -right-4 -bottom-6 w-32 h-32 opacity-10 pointer-events-none text-secondary">
              <svg fill="currentColor" viewBox="0 0 100 100" aria-hidden="true">
                <path d="M50 10 C35 30, 20 50, 20 68 A30 30 0 0 0 80 68 C80 50, 65 30, 50 10 Z" />
              </svg>
            </div>

            <div className="flex items-start justify-between gap-4 relative z-10">
              <div>
                <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-on-surface-variant font-semibold block mb-1">
                  {t.targetWaterWeight}
                </span>
                <div className="flex items-baseline gap-1">
                  <span
                    data-testid="calc-water-weight"
                    className="font-mono text-[40px] leading-[44px] tracking-tight text-on-surface font-semibold tabular-nums"
                  >
                    {Math.abs(breakdown.totalWater * 10 - Math.round(breakdown.totalWater * 10)) > 0.01
                      ? breakdown.totalWater.toFixed(2)
                      : breakdown.totalWater.toFixed(1)}
                  </span>
                  <span className="font-mono text-[14px] text-secondary font-medium">g</span>
                </div>
              </div>

              <div className="text-right">
                <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-on-surface-variant font-semibold block mb-1">
                  {t.netCupYield}
                </span>
                <div className="flex items-baseline justify-end gap-1">
                  <span className="font-mono text-[11px] text-on-surface-variant font-normal">
                    ~
                  </span>
                  <span
                    data-testid="calc-net-yield"
                    className="text-[24px] text-on-surface font-semibold tabular-nums"
                  >
                    {breakdown.netYield}
                  </span>
                  <span className="font-mono text-[14px] text-on-surface-variant">ml</span>
                </div>
              </div>
            </div>

            {/* Quick Micro Stats Bar */}
            <div className="flex items-center justify-between bg-surface-container-low/80 rounded-lg p-3 relative z-10">
              <div className="flex items-center gap-2">
                <Icon name="water_drop" size={17} className="text-secondary" />
                <span className="text-[12px] text-on-surface-variant">{t.brewAbsorbance}</span>
              </div>
              <div className="flex items-center gap-1">
                <Icon name="thermostat" size={16} className="text-on-surface-variant" />
                <span className="font-mono text-[14px] text-on-surface font-medium tabular-nums">
                  {tempUnit === 'C'
                    ? `${activeTempC}°C`
                    : `${celsiusToFahrenheit(activeTempC)}°F`}
                </span>
              </div>
            </div>
          </div>

          {/* Coffee Dose Stepper & Range */}
          <div className="flex flex-col gap-3 bg-surface-container-lowest rounded-xl p-5 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-on-surface-variant font-semibold block">
                  {t.coffeeDose}
                </span>
                <span className="text-[12px] text-outline">{t.coffeeDoseHint}</span>
              </div>
              <div className="flex items-baseline gap-1">
                <span
                  data-testid="calc-dose-val"
                  className="text-[22px] font-semibold text-on-surface tabular-nums"
                >
                  {dose.toFixed(1)}
                </span>
                <span className="font-mono text-[14px] text-secondary font-medium">g</span>
              </div>
            </div>

            <div className="flex items-center gap-4 pt-1">
              <button
                type="button"
                aria-label="Decrease dose by 0.5g"
                onClick={handleDecreaseDose}
                className="w-12 h-12 flex items-center justify-center rounded-lg bg-surface-container hover:bg-surface-container-high active:scale-95 transition-all text-on-surface shrink-0"
              >
                <Icon name="remove" size={19} />
              </button>
              <div className="flex-1 flex flex-col justify-center px-1">
                <input
                  aria-label="Coffee dose in grams"
                  type="range"
                  min={10}
                  max={45}
                  step={0.5}
                  value={dose}
                  onChange={(e) => setDose(parseFloat(e.target.value))}
                  className="w-full accent-secondary h-2 bg-surface-container rounded-lg cursor-pointer"
                />
                <div className="flex justify-between font-mono text-[11px] text-outline-variant pt-1.5 px-0.5 tabular-nums">
                  <span>10g</span>
                  <span>20g</span>
                  <span>30g</span>
                  <span>45g</span>
                </div>
              </div>
              <button
                type="button"
                aria-label="Increase dose by 0.5g"
                onClick={handleIncreaseDose}
                className="w-12 h-12 flex items-center justify-center rounded-lg bg-surface-container hover:bg-surface-container-high active:scale-95 transition-all text-on-surface shrink-0"
              >
                <Icon name="add" size={19} />
              </button>
            </div>
          </div>

          {/* Ratio Selector & Segmented Chips */}
          <div className="flex flex-col gap-3 bg-surface-container-lowest rounded-xl p-5 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-on-surface-variant font-semibold block">
                  {t.brewRatio}
                </span>
                <span className="text-[12px] text-secondary font-medium">
                  {flavorDescription}
                </span>
              </div>
              <div className="flex items-center bg-surface-container-low px-2.5 py-1 rounded">
                <span className="font-mono text-[14px] text-on-surface font-semibold tabular-nums">
                  1:{ratio.toFixed(1)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              {PRESET_RATIOS.map((preset) => {
                const isSelected = Math.abs(preset.value - ratio) < 0.05;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setRatio(preset.value)}
                    className={`flex flex-col items-start p-3 rounded-lg transition-all text-left active:scale-[0.98] ${
                      isSelected
                        ? 'bg-primary text-on-primary shadow-sm'
                        : 'bg-surface-container-low text-on-surface hover:bg-surface-container'
                    }`}
                  >
                    <span className="font-mono text-[14px] font-semibold tabular-nums">
                      {preset.label}
                    </span>
                    <span
                      className={`text-[12px] mt-0.5 ${
                        isSelected ? 'text-primary-fixed' : 'text-on-surface-variant'
                      }`}
                    >
                      {isTr ? preset.subTr : preset.subEn}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Custom Ratio Slider Drawer */}
            <div className="mt-1 flex items-center justify-between gap-3 bg-surface-container-low/60 rounded-lg p-3">
              <label
                htmlFor="custom-ratio-slider"
                className="font-mono text-[11px] uppercase tracking-[0.08em] text-on-surface-variant font-semibold"
              >
                {t.customProportion}
              </label>
              <div className="flex items-center gap-3">
                <input
                  id="custom-ratio-slider"
                  type="range"
                  min={12.0}
                  max={20.0}
                  step={0.1}
                  value={ratio}
                  onChange={(e) => setRatio(parseFloat(e.target.value))}
                  className="w-28 sm:w-36 accent-secondary h-1.5 bg-surface-container rounded-lg cursor-pointer"
                />
                <span className="font-mono text-[14px] text-on-surface font-medium w-12 text-right tabular-nums">
                  1:{ratio.toFixed(1)}
                </span>
              </div>
            </div>
          </div>

          {/* Admin-Managed Barista Note Tile */}
          {(!adviceTip || adviceTip.enabled) && (
            <div
              data-testid="calculator-barista-advice"
              className="bg-surface-container-low rounded-xl p-4 flex items-center gap-4"
            >
              <div className="w-16 h-16 rounded-lg bg-surface-variant shrink-0 overflow-hidden">
                <img
                  src={DESIGN_ASSETS.beansCraft}
                  alt="Freshly roasted specialty coffee beans"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="flex-1 min-w-0">
                <span className="font-mono text-[11px] uppercase text-secondary font-semibold tracking-[0.08em]">
                  {adviceTip ? (isTr ? adviceTip.titleTr : adviceTip.titleEn) : t.baristaAdvice}
                </span>
                <p className="text-[12px] text-on-surface-variant mt-0.5 leading-relaxed">
                  {adviceTip ? (isTr ? adviceTip.bodyTr : adviceTip.bodyEn) : t.baristaAdviceText}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Pour Structure Editor + Live Timeline + Draft Save Actions */}
        <div className="lg:col-span-6 flex flex-col gap-5">
          {/* Dynamic Pour Sequencing + Live Schedule */}
          <div className="flex flex-col gap-4 bg-surface-container-lowest rounded-xl p-5 shadow-sm">
            <div className="flex items-start justify-between gap-2 pb-1">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-[18px] text-on-surface font-semibold">
                    {t.extractionSchedule}
                  </h2>
                  {isDirty && (
                    <span
                      data-testid="calc-unsaved-badge"
                      className="px-2 py-0.5 rounded-full bg-secondary/15 text-secondary font-mono text-[10px] uppercase tracking-[0.06em] font-semibold"
                    >
                      {t.unsavedChangesBadge}
                    </span>
                  )}
                  {saveToast && (
                    <span className="px-2 py-0.5 rounded-full bg-primary text-on-primary font-mono text-[10px] uppercase tracking-[0.06em] font-semibold">
                      {saveToast}
                    </span>
                  )}
                </div>
                <span className="text-[12px] text-on-surface-variant block truncate">
                  {activeRecipeTitle} · {isTr ? draftMeta.structureSummaryTr : draftMeta.structureSummaryEn}
                </span>
              </div>
              <Icon name="hourglass_bottom" size={20} className="text-secondary shrink-0" />
            </div>

            {/* Draft Save / Update Bar */}
            {(isDirty || saveAsNewOpen) && (
              <div
                data-testid="calc-draft-actions"
                className="flex flex-col gap-2 bg-surface-container-low rounded-xl p-3 border border-secondary/30"
              >
                {!saveAsNewOpen ? (
                  <div className="flex flex-wrap items-center gap-2">
                    {activeRecipe && (
                      <button
                        type="button"
                        data-testid="calc-update-recipe-btn"
                        onClick={handleUpdateActiveRecipe}
                        className="px-3 py-1.5 rounded-lg bg-primary text-on-primary font-mono text-[11px] uppercase tracking-[0.06em] font-semibold hover:opacity-90 transition-opacity"
                      >
                        {t.updateRecipeBtn}
                      </button>
                    )}
                    <button
                      type="button"
                      data-testid="calc-save-as-new-btn"
                      onClick={handleOpenSaveAsNew}
                      className="px-3 py-1.5 rounded-lg bg-secondary text-on-secondary font-mono text-[11px] uppercase tracking-[0.06em] font-semibold hover:opacity-90 transition-opacity"
                    >
                      {t.saveAsNewRecipeBtn}
                    </button>
                    <button
                      type="button"
                      data-testid="calc-discard-draft-btn"
                      onClick={handleDiscardDraft}
                      className="px-2.5 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface-variant font-mono text-[11px] uppercase tracking-[0.06em] font-semibold transition-colors ml-auto"
                    >
                      {t.discardChangesBtn}
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleConfirmSaveAsNew} className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      required
                      value={newRecipeTitle}
                      onChange={(e) => setNewRecipeTitle(e.target.value)}
                      placeholder={t.newRecipeNamePrompt}
                      aria-label={t.newRecipeNamePrompt}
                      className="flex-1 min-w-[160px] h-9 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant/60 text-on-surface text-[13px] focus:outline-none focus:border-primary"
                    />
                    <button
                      type="submit"
                      className="h-9 px-3 rounded-lg bg-primary text-on-primary font-mono text-[11px] uppercase tracking-[0.06em] font-semibold hover:opacity-90"
                    >
                      {t.saveAsNewConfirmBtn}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSaveAsNewOpen(false)}
                      className="h-9 px-2.5 rounded-lg bg-surface-container text-on-surface-variant font-mono text-[11px] uppercase tracking-[0.06em] font-semibold"
                    >
                      {t.cancel}
                    </button>
                  </form>
                )}
              </div>
            )}

            {/* Collapsible Custom Step Editor (No separate preset strip) */}
            <PourSequenceEditor
              equipment={equipment}
              sequence={draftSequence}
              totalWaterMl={breakdown.totalWater}
              coffeeGrams={dose}
              lang={lang}
              t={t}
              resetLabel={t.resetToRecipeBtn}
              onResetSteps={() => {
                setDidEditSequenceInEditor(false);
                setDraftSequence(cloneSequence(savedSequence));
              }}
              onChange={(nextSeq) => {
                setDidEditSequenceInEditor(true);
                setDraftSequence(nextSeq);
              }}
            />

            {/* Live Compiled Timeline */}
            <div
              className="flex flex-col gap-3 relative pt-2"
              data-testid="calc-timeline-steps"
            >
              <div
                className="absolute left-4 top-5 bottom-8 w-0.5 bg-surface-variant"
                aria-hidden="true"
              />

              {compiledMilestones.map((step, idx) => {
                const isFirst = idx === 0;
                const isLast = idx === compiledMilestones.length - 1;
                const isPour = step.stageKind === 'pour_water';
                const isDose = step.stageKind === 'dose_coffee';
                const title = (isTr ? step.titleTr : step.title).replace(
                  /^(Step|Adım)\s+\d+:\s*/i,
                  ''
                );

                return (
                  <div key={step.id} className="flex items-start gap-3.5 relative z-10">
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center font-mono text-[11px] font-bold shrink-0 tabular-nums ${
                        isFirst
                          ? 'bg-secondary-fixed text-on-secondary-fixed shadow-sm'
                          : 'bg-surface-container text-on-surface-variant'
                      }`}
                    >
                      {String(idx + 1).padStart(2, '0')}
                    </div>
                    <div className="flex-1 bg-surface-container-low rounded-lg p-3 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[14px] text-on-surface font-semibold truncate">
                          {title}
                        </span>
                        <span className="font-mono text-[13px] text-secondary font-semibold tabular-nums shrink-0">
                          {isDose
                            ? `${dose.toFixed(1)} g`
                            : isPour
                              ? `+${formatWaterAmount(step.pourAmountGrams)} g`
                              : isTr
                                ? step.phaseSubtitleTr
                                : step.phaseSubtitle}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="text-[12px] text-on-surface-variant line-clamp-2">
                          {isTr ? step.cueTr : step.cue}
                        </span>
                        <span className="font-mono text-[11px] text-on-surface-variant shrink-0 tabular-nums">
                          {formatTime(step.startSec)} – {formatTime(step.endSec)}
                        </span>
                      </div>
                      {(isPour || isLast) && step.targetWeightGrams > 0 && (
                        <div className="mt-1.5 flex items-center justify-between text-[11px] font-mono tabular-nums">
                          <span className="text-outline">
                            {isPour && step.waterPct ? `${step.waterPct}%` : ''}
                          </span>
                          <div>
                            <span className="uppercase text-outline">
                              {isLast ? t.finalWater : t.accumulated}{' '}
                            </span>
                            <span className="text-[12px] font-semibold text-on-surface">
                              {formatWaterAmount(step.targetWeightGrams)} g
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Primary Action: Start Extraction Mode */}
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() =>
                onStartFromCalculator(
                  selectedDripper,
                  dose,
                  breakdown.totalWater,
                  ratio,
                  draftSequence,
                  activeRecipe
                )
              }
              className="w-full h-12 bg-primary text-on-primary rounded-lg text-[16px] font-semibold flex items-center justify-center gap-2 hover:opacity-90 active:scale-[0.99] transition-all shadow-md"
            >
              <Icon name="play_arrow" size={18} />
              <span>{t.initiateBrewRitual}</span>
            </button>
            {isDirty && (
              <button
                type="button"
                onClick={handleDiscardDraft}
                className="w-full py-2.5 bg-transparent text-on-surface-variant font-mono text-[11px] uppercase tracking-[0.08em] font-semibold hover:text-on-surface transition-colors flex items-center justify-center gap-1"
              >
                <Icon name="refresh" size={15} />
                <span>{t.resetToRecipeBtn}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
