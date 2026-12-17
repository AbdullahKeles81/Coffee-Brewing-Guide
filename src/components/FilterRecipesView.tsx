import React, { useState } from 'react';
import { StickerStudioModal } from './StickerStudioModal.tsx';
import { RecipeShareModal } from './RecipeShareModal.tsx';
import type { SharedRecipeInput } from '../lib/recipeShare.ts';
import { PourSequenceEditor } from './PourSequenceEditor.tsx';
import { NumericInput } from './NumericInput.tsx';
import { Icon } from './Icon.tsx';
import {
  computeRecipeRatioFromDose,
  computeRecipeWaterFromRatio,
  formatRecipeDoseString,
  formatRecipeRatioString,
  normalizeEquipmentKind,
  parseDosePair,
  resolveInitialRecipeFormNumbers,
  round1,
  round2,
} from '../lib/brewMath.ts';
import {
  deriveRecipeStepMeta,
  findMatchingBuiltInPreset,
  getDefaultSequenceForEquipment,
  resolvePourSequence,
  summarizePourSequence,
} from '../lib/pourSequences.ts';
import {
  cycleIndex,
  getDailyNoteIndex,
  getLocalizedRecipeFields,
} from '../lib/baristaGuides.ts';
import type {
  BrewTip,
  DripperMethod,
  Language,
  PourSequence,
  Recipe,
  RoastProfile,
} from '../types/brew.ts';
import type { Translations } from '../i18n/translations.ts';

interface FilterRecipesViewProps {
  lang: Language;
  t: Translations;
  recipes: Recipe[];
  drippers: DripperMethod[];
  activeRoast?: RoastProfile;
  curatorTips?: BrewTip[];
  tasteTips?: BrewTip[];
  onSaveRecipe: (recipe: Recipe, isEdit: boolean) => void;
  onImportRecipe?: () => void;
  onCustomRecipeBuilt?: () => void;
  onStickerDownloaded?: (meta: { usedCustomPhoto: boolean }) => void;
  onDeleteRecipe: (id: string) => void;
  onToggleBookmark: (id: string) => void;
  onAdjustPoints: (id: string, delta: number) => void;
  onBrewRecipe: (recipe: Recipe) => void;
}

export function FilterRecipesView({
  lang,
  t,
  recipes,
  drippers,
  activeRoast,
  curatorTips = [],
  tasteTips = [],
  onSaveRecipe,
  onImportRecipe,
  onCustomRecipeBuilt,
  onStickerDownloaded,
  onDeleteRecipe,
  onToggleBookmark,
  onAdjustPoints,
  onBrewRecipe,
}: FilterRecipesViewProps) {
  const [activeFilter, setActiveFilter] = useState<string>('all');
  const [stickerRecipe, setStickerRecipe] = useState<Recipe | null>(null);
  const [shareInput, setShareInput] = useState<SharedRecipeInput | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [curatorIdx, setCuratorIdx] = useState<number>(() =>
    getDailyNoteIndex(curatorTips.length)
  );
  const [selectedTasteId, setSelectedTasteId] = useState<string>(
    () => tasteTips[0]?.id ?? ''
  );
  const [showAllTasteGuides, setShowAllTasteGuides] = useState<boolean>(false);

  const safeCuratorIdx = curatorTips.length > 0 ? curatorIdx % curatorTips.length : 0;
  const activeCuratorTip = curatorTips[safeCuratorIdx] ?? null;
  const activeTasteTip =
    tasteTips.find((tip) => tip.id === selectedTasteId) ?? tasteTips[0] ?? null;

  // Create / Edit Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formMethod, setFormMethod] = useState<string>('v60');
  const [formTitle, setFormTitle] = useState('');
  const [formTag, setFormTag] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formRatioVal, setFormRatioVal] = useState<number>(15.0);
  const [formCoffeeGrams, setFormCoffeeGrams] = useState<number>(20);
  const [formWaterGrams, setFormWaterGrams] = useState<number>(300);
  const [formGrind, setFormGrind] = useState('Medium');
  const [formTemp, setFormTemp] = useState('95°C');
  const [formPoints, setFormPoints] = useState('9.0');
  const [didEditSequenceInEditor, setDidEditSequenceInEditor] = useState(false);
  const [formSequence, setFormSequence] = useState<PourSequence>(() =>
    getDefaultSequenceForEquipment('v60')
  );
  const [formError, setFormError] = useState('');
  const formDerivedTime = deriveRecipeStepMeta(formSequence).timeLabel;

  const methodLabels: Record<string, string> = {
    v60: 'V60',
    clever: 'Clever Dripper',
    frenchpress: 'French Press',
  };
  drippers.forEach((d) => {
    if (!methodLabels[d.id]) {
      methodLabels[d.id] = d.name;
    }
  });

  const getEquipmentForMethod = (methodId: string) => {
    const matched = drippers.find((d) => d.id === methodId);
    return normalizeEquipmentKind(methodId, matched?.type);
  };

  const filterOptions = [
    { id: 'all', label: t.allMethods },
    { id: 'v60', label: 'V60' },
    { id: 'clever', label: 'Clever Dripper' },
    { id: 'frenchpress', label: 'French Press' },
    ...drippers
      .filter((d) => d.isCustom)
      .map((d) => ({ id: d.id, label: d.name })),
  ];

  const filteredRecipes = recipes.filter(
    (r) => activeFilter === 'all' || r.method === activeFilter
  );

  const openCreateModal = () => {
    const defaultMethod = activeFilter !== 'all' ? activeFilter : 'v60';
    const equip = getEquipmentForMethod(defaultMethod);
    const defaultSeq = getDefaultSequenceForEquipment(equip);
    setEditingId(null);
    setFormMethod(defaultMethod);
    setFormTitle('');
    setFormTag('');
    setFormDesc('');
    if (defaultMethod === 'clever' || defaultMethod === 'frenchpress') {
      setFormRatioVal(13.33);
      setFormCoffeeGrams(20);
      setFormWaterGrams(computeRecipeWaterFromRatio(20, 13.33));
    } else {
      setFormRatioVal(15);
      setFormCoffeeGrams(20);
      setFormWaterGrams(300);
    }
    setFormGrind(defaultMethod === 'frenchpress' ? 'Coarse' : 'Medium');
    setFormTemp(defaultMethod === 'v60' ? '93°C' : '95°C');
    setFormPoints('9.0');
    setFormSequence(defaultSeq);
    setDidEditSequenceInEditor(false);
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (recipe: Recipe) => {
    const equip = getEquipmentForMethod(recipe.method);
    const resolved = resolvePourSequence(
      equip,
      recipe.pourSequence,
      recipe.pourSequenceId,
      recipe.id
    );
    const loc = getLocalizedRecipeFields(recipe, lang);
    setEditingId(recipe.id);
    setFormMethod(recipe.method);
    setFormTitle(loc.title);
    setFormTag(loc.tag);
    setFormDesc(loc.desc);
    const initialNums = resolveInitialRecipeFormNumbers(recipe.ratio, recipe.dose);
    setFormRatioVal(initialNums.ratio);
    setFormCoffeeGrams(initialNums.coffeeGrams);
    setFormWaterGrams(initialNums.waterGrams);
    setFormGrind(recipe.grind);
    setFormTemp(loc.temp);
    setFormPoints(String(recipe.points));
    setFormSequence(resolved);
    setDidEditSequenceInEditor(false);
    setFormError('');
    setModalOpen(true);
  };

  const handleMethodSwitchInModal = (methodId: string) => {
    setFormMethod(methodId);
    const equip = getEquipmentForMethod(methodId);
    if (formSequence.equipment !== equip) {
      const nextSeq = getDefaultSequenceForEquipment(equip);
      setFormSequence(nextSeq);
      setDidEditSequenceInEditor(false);
    }
  };

  const handleRatioChange = (nextRatio: number) => {
    const r = round2(Math.min(30, Math.max(5, nextRatio)));
    setFormRatioVal(r);
    setFormWaterGrams(computeRecipeWaterFromRatio(formCoffeeGrams, r));
  };

  const handleCoffeeChange = (nextCoffee: number) => {
    const c = round1(Math.min(200, Math.max(1, nextCoffee)));
    setFormCoffeeGrams(c);
    setFormWaterGrams(computeRecipeWaterFromRatio(c, formRatioVal));
  };

  const handleWaterChange = (nextWater: number) => {
    const w = round1(Math.min(3000, Math.max(10, nextWater)));
    setFormWaterGrams(w);
    setFormRatioVal(computeRecipeRatioFromDose(formCoffeeGrams, w));
  };

  const saveRecipeForm = (mode: 'update' | 'saveAsNew') => {
    if (!formTitle.trim()) {
      setFormError(
        lang === 'tr' ? 'Lütfen bir tarif adı girin.' : 'Please enter a recipe name.'
      );
      return;
    }

    const isUpdatingExisting = mode === 'update' && Boolean(editingId);
    const existing = isUpdatingExisting ? recipes.find((r) => r.id === editingId) : null;
    const parsedPoints = Math.min(10, Math.max(1, parseFloat(formPoints) || 9.0));
    const trimmedTitle = formTitle.trim();
    const trimmedTag = formTag.trim() || (lang === 'tr' ? t.custom : 'Custom');
    const trimmedDesc =
      formDesc.trim() ||
      (lang === 'tr'
        ? 'Damak tadınıza göre ayarlanmış özel filtre kahve demleme profili.'
        : 'Custom dialed filter extraction profile.');
    const trimmedTemp = formTemp.trim() || '93°C';
    const seqMeta = deriveRecipeStepMeta(formSequence);
    const matchedPreset = findMatchingBuiltInPreset(formSequence);

    const payload: Recipe = {
      id: isUpdatingExisting && editingId ? editingId : `r_custom_${Date.now()}`,
      method: formMethod,
      tag: lang === 'tr' && existing ? existing.tag : trimmedTag,
      tagTr: lang === 'tr' ? trimmedTag : existing?.tagTr,
      title: lang === 'tr' && existing ? existing.title : trimmedTitle,
      titleTr: lang === 'tr' ? trimmedTitle : existing?.titleTr,
      desc: lang === 'tr' && existing ? existing.desc : trimmedDesc,
      descTr: lang === 'tr' ? trimmedDesc : existing?.descTr,
      ratio: formatRecipeRatioString(formRatioVal),
      dose: formatRecipeDoseString(formCoffeeGrams, formWaterGrams),
      grind: formGrind.trim() || 'Medium',
      grindNote: '',
      time: seqMeta.timeLabel,
      timeNote: seqMeta.shortTagEn,
      timeNoteTr: seqMeta.shortTagTr,
      temp: lang === 'tr' && existing ? existing.temp : trimmedTemp,
      tempTr: lang === 'tr' ? trimmedTemp : existing?.tempTr,
      points: parsedPoints,
      saved: existing ? existing.saved : true,
      pourSequenceId: matchedPreset?.id,
      pourSequence: formSequence,
    };

    onSaveRecipe(payload, isUpdatingExisting);
    if (!isUpdatingExisting && didEditSequenceInEditor && !matchedPreset) onCustomRecipeBuilt?.();
    setModalOpen(false);
    setEditingId(null);
  };

  const handleSubmitRecipe = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    saveRecipeForm(editingId ? 'update' : 'saveAsNew');
  };

  return (
    <div className="flex flex-col w-full px-4 sm:px-6 pb-8">
      {/* Subtle Editorial Intro Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-5 pb-3">
        <div className="flex flex-col">
          <span className="font-mono text-[11px] uppercase text-secondary tracking-[0.12em] font-semibold">
            {t.anthologyKicker}
          </span>
          <h2 className="text-[26px] sm:text-[32px] leading-[34px] sm:leading-[40px] text-on-surface font-semibold tracking-tight">
            {t.masterPourProfiles}
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onImportRecipe && (
            <button type="button" onClick={onImportRecipe}
              className="flex items-center gap-1.5 px-3 py-2.5 rounded-full bg-surface-container text-secondary font-mono text-xs font-semibold hover:bg-surface-container-high">
              <Icon name="upload" size={16} />{t.sharing.importLink}
            </button>
          )}
          <button
            type="button"
            onClick={openCreateModal}
            className="shrink-0 flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-primary text-on-primary font-mono text-[11px] uppercase tracking-[0.08em] font-semibold shadow-sm hover:opacity-90 active:scale-95 transition-all whitespace-nowrap"
          >
            <Icon name="add" size={16} />
            <span>{t.newRecipe}</span>
          </button>
        </div>
      </div>

      {/* Horizontal Filter Categories Carousel */}
      <div
        role="tablist"
        aria-label="Filter recipes by brewer"
        className="flex items-center gap-2 overflow-x-auto py-2 -mx-4 px-4 sm:mx-0 sm:px-0 no-scrollbar"
      >
        {filterOptions.map((opt) => {
          const active = activeFilter === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={active}
              lang={opt.id === 'all' ? undefined : 'en'}
              onClick={() => setActiveFilter(opt.id)}
              className={`shrink-0 px-4 py-2 rounded-full font-mono text-[11px] uppercase tracking-[0.08em] transition-all whitespace-nowrap ${
                active
                  ? 'bg-primary text-on-primary shadow-sm font-semibold'
                  : 'bg-surface-container text-on-surface-variant hover:text-on-surface font-medium'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* Interactive Daily Barista Note Carousel (12 specialty coffee science notes) */}
      {activeCuratorTip && (
        <section
          aria-label={t.curatorsNote}
          data-testid="daily-barista-note-card"
          className="relative overflow-hidden rounded-xl bg-surface-container mt-3 p-4 sm:p-5 shadow-sm border border-outline-variant/25"
        >
          <div className="flex items-center justify-between gap-3 mb-2">
            <div className="flex items-center gap-2 min-w-0 flex-wrap">
              <span className="inline-flex w-2 h-2 rounded-full bg-secondary shrink-0" aria-hidden="true" />
              <span className="font-mono text-[11px] uppercase text-secondary font-semibold tracking-[0.08em]">
                {t.curatorsNote}
              </span>
              {(lang === 'tr' ? activeCuratorTip.categoryTr : activeCuratorTip.categoryEn) && (
                <>
                  <span className="text-outline-variant" aria-hidden="true">·</span>
                  <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-on-surface-variant font-semibold">
                    {lang === 'tr' ? activeCuratorTip.categoryTr : activeCuratorTip.categoryEn}
                  </span>
                </>
              )}
            </div>

            {curatorTips.length > 1 && (
              <div className="flex items-center gap-1.5 shrink-0">
                <span
                  data-testid="daily-note-counter"
                  className="font-mono text-[11px] text-on-surface-variant font-semibold tabular-nums mr-1"
                >
                  {safeCuratorIdx + 1} / {curatorTips.length}
                </span>
                <button
                  type="button"
                  data-testid="daily-note-prev"
                  aria-label={t.prevNoteAria}
                  onClick={() =>
                    setCuratorIdx((prev) => cycleIndex(prev, -1, curatorTips.length))
                  }
                  className="w-8 h-8 rounded-lg bg-surface-container-low hover:bg-surface-container-high flex items-center justify-center text-on-surface-variant hover:text-on-surface transition-colors active:scale-95"
                >
                  <Icon name="arrow_back_ios_new" size={15} />
                </button>
                <button
                  type="button"
                  data-testid="daily-note-next"
                  aria-label={t.nextNoteAria}
                  onClick={() =>
                    setCuratorIdx((prev) => cycleIndex(prev, 1, curatorTips.length))
                  }
                  className="w-8 h-8 rounded-lg bg-surface-container-low hover:bg-surface-container-high flex items-center justify-center text-on-surface-variant hover:text-on-surface transition-colors active:scale-95"
                >
                  <Icon name="chevron_right" size={15} />
                </button>
              </div>
            )}
          </div>

          <h3
            data-testid="daily-note-title"
            className="text-[15px] sm:text-[16px] text-on-surface font-semibold leading-snug"
          >
            {lang === 'tr' ? activeCuratorTip.titleTr : activeCuratorTip.titleEn}
          </h3>
          <p
            data-testid="daily-note-body"
            className="text-[13px] text-on-surface-variant mt-1.5 leading-relaxed"
          >
            {lang === 'tr' ? activeCuratorTip.bodyTr : activeCuratorTip.bodyEn}
          </p>
        </section>
      )}

      {/* Recipe List Grid (1-col mobile, 2-col desktop) */}
      {filteredRecipes.length > 0 ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-5" data-testid="recipes-list">
          {filteredRecipes.map((recipe) => {
            const loc = getLocalizedRecipeFields(recipe, lang);
            const equip = getEquipmentForMethod(recipe.method);
            const seq = resolvePourSequence(
              equip,
              recipe.pourSequence,
              recipe.pourSequenceId,
              recipe.id
            );
            const stepMeta = deriveRecipeStepMeta(seq);
            const pair = parseDosePair(recipe.dose);
            const summary = summarizePourSequence(seq, pair ? pair.water : 300, lang);
            const isConfirmingDelete = confirmDeleteId === recipe.id;
            return (
              <article
                key={recipe.id}
                className="group relative flex flex-col justify-between bg-surface-container-low rounded-xl p-5 sm:p-6 shadow-sm"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        lang="en"
                        className="px-2.5 py-0.5 rounded-full bg-surface-container-high text-on-surface font-mono text-[11px] uppercase tracking-[0.08em] font-semibold truncate"
                      >
                        {methodLabels[recipe.method] || recipe.method}
                      </span>
                      <span className="font-mono text-[11px] uppercase text-secondary font-semibold tracking-[0.08em] truncate">
                        {loc.tag}
                      </span>
                    </div>
                    <div className="ml-auto flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        aria-label={`${t.sharing.shareRecipe} ${loc.title}`}
                        title={t.sharing.shareRecipe}
                        onClick={() => setShareInput({
                          ...recipe, title: loc.title, tag: loc.tag, desc: loc.desc, temp: loc.temp,
                          equipment: equip, methodLabel: methodLabels[recipe.method], pourSequence: seq,
                        })}
                        className="w-9 h-9 rounded-full bg-surface-container flex items-center justify-center text-secondary hover:bg-secondary/15 transition-colors"
                      >
                        <Icon name="share" size={16} />
                      </button>
                      <button
                        type="button"
                        aria-label={`${t.viewSticker} ${loc.title}`}
                        title={t.recipeStickerStudio}
                        onClick={() => setStickerRecipe(recipe)}
                        className="w-9 h-9 rounded-full bg-surface-container flex items-center justify-center text-secondary hover:bg-secondary/15 transition-colors"
                      >
                        <Icon name="style" size={16} />
                      </button>
                      <button
                        type="button"
                        aria-label={`${t.editRecipe} ${loc.title}`}
                        onClick={() => openEditModal(recipe)}
                        className="w-9 h-9 rounded-full bg-surface-container flex items-center justify-center text-on-surface-variant hover:text-on-surface transition-colors"
                      >
                        <Icon name="edit" size={16} />
                      </button>
                      {isConfirmingDelete ? (
                        <div className="flex items-center gap-1 bg-error/10 rounded-full px-2 py-1">
                          <button
                            type="button"
                            data-testid={`confirm-delete-recipe-${recipe.id}`}
                            onClick={() => {
                              onDeleteRecipe(recipe.id);
                              setConfirmDeleteId(null);
                            }}
                            className="font-mono text-[10px] uppercase font-semibold text-error hover:underline px-1"
                          >
                            {t.deleteRecipeConfirm}
                          </button>
                          <button
                            type="button"
                            aria-label={t.cancel}
                            onClick={() => setConfirmDeleteId(null)}
                            className="w-6 h-6 rounded-full flex items-center justify-center text-on-surface-variant hover:text-on-surface"
                          >
                            <Icon name="close" size={13} />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          data-testid={`delete-recipe-${recipe.id}`}
                          aria-label={`${t.deleteRecipeBtn} ${loc.title}`}
                          onClick={() => setConfirmDeleteId(recipe.id)}
                          className="w-9 h-9 rounded-full bg-surface-container flex items-center justify-center text-on-surface-variant hover:text-error transition-colors"
                        >
                          <Icon name="delete_outline" size={16} />
                        </button>
                      )}
                      <button
                        type="button"
                        aria-label={
                          recipe.saved ? `Unsave ${loc.title}` : `Save ${loc.title}`
                        }
                        aria-pressed={recipe.saved}
                        onClick={() => onToggleBookmark(recipe.id)}
                        className={`w-9 h-9 rounded-full bg-surface-container flex items-center justify-center hover:text-secondary transition-colors ${
                          recipe.saved ? 'text-secondary' : 'text-on-surface-variant'
                        }`}
                      >
                        <Icon
                          name={recipe.saved ? 'bookmark' : 'bookmark_border'}
                          size={17}
                          filled={recipe.saved}
                        />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col mb-3">
                    <h3 className="text-[18px] text-on-surface font-semibold tracking-tight">
                      {loc.title}
                    </h3>
                    <p className="text-[13px] text-on-surface-variant mt-1 leading-relaxed">
                      {loc.desc}
                    </p>
                    <p
                      data-testid={`recipe-sequence-${recipe.id}`}
                      className="font-mono text-[11px] text-secondary font-medium mt-2 tabular-nums truncate"
                    >
                      {summary}
                    </p>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5 bg-surface-container rounded-lg p-3 mb-4">
                    <div className="flex flex-col">
                      <span className="font-mono text-[10px] uppercase text-on-surface-variant font-semibold tracking-wider">
                        {t.ratioLabel}
                      </span>
                      <span className="font-mono text-[14px] text-on-surface font-semibold mt-0.5 tabular-nums">
                        {recipe.ratio}
                      </span>
                      <span className="text-[11px] text-on-surface-variant leading-tight mt-1 tabular-nums">
                        {recipe.dose}
                      </span>
                    </div>

                    <div className="flex flex-col">
                      <span className="font-mono text-[10px] uppercase text-on-surface-variant font-semibold tracking-wider">
                        {t.grind}
                      </span>
                      <div className="flex items-center gap-1 mt-0.5">
                        <Icon name="grain" size={14} className="text-secondary" />
                        <span className="font-mono text-[14px] text-on-surface font-semibold truncate">
                          {loc.grind}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col">
                      <span className="font-mono text-[10px] uppercase text-on-surface-variant font-semibold tracking-wider">
                        {t.totalTimeLabel}
                      </span>
                      <div className="flex items-center gap-1 mt-0.5">
                        <Icon name="timer" size={14} className="text-on-surface-variant" />
                        <span className="font-mono text-[14px] text-on-surface font-semibold tabular-nums">
                          {stepMeta.timeLabel}
                        </span>
                      </div>
                      <span className="text-[11px] text-secondary leading-tight mt-1 truncate">
                        {lang === 'tr' ? stepMeta.shortTagTr : stepMeta.shortTagEn}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Score Stepper + Brew This Action */}
                <div className="flex items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-1.5 bg-surface-container rounded-full px-2.5 py-1">
                    <Icon name="star" size={14} className="text-secondary" filled />
                    <button
                      type="button"
                      aria-label={`Decrease score for ${loc.title}`}
                      onClick={() => onAdjustPoints(recipe.id, -0.5)}
                      className="w-6 h-6 rounded-full hover:bg-surface-container-high flex items-center justify-center text-on-surface-variant"
                    >
                      <Icon name="remove" size={13} />
                    </button>
                    <span className="font-mono text-[13px] text-on-surface font-semibold min-w-[46px] text-center tabular-nums">
                      {recipe.points.toFixed(1)}/10
                    </span>
                    <button
                      type="button"
                      aria-label={`Increase score for ${loc.title}`}
                      onClick={() => onAdjustPoints(recipe.id, 0.5)}
                      className="w-6 h-6 rounded-full hover:bg-surface-container-high flex items-center justify-center text-on-surface-variant"
                    >
                      <Icon name="add" size={13} />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => onBrewRecipe(recipe)}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-primary text-on-primary font-mono text-[11px] uppercase tracking-[0.08em] font-semibold hover:opacity-90 active:scale-95 transition-all shadow-sm whitespace-nowrap"
                  >
                    <span>{t.brewThis}</span>
                    <Icon name="arrow_forward" size={15} />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center p-10 bg-surface-container-low rounded-xl text-center mt-5">
          <div className="w-12 h-12 rounded-full bg-surface-container-high flex items-center justify-center mb-3 text-secondary">
            <Icon name="coffee" size={24} />
          </div>
          <h4 className="text-[18px] text-on-surface font-semibold">{t.noRecipesYet}</h4>
          <p className="text-[13px] text-on-surface-variant mt-1 max-w-[260px]">
            {t.noRecipesHint}
          </p>
          <button
            type="button"
            onClick={() => setActiveFilter('all')}
            className="mt-4 px-4 py-2 rounded-full bg-surface-container-highest text-on-surface font-mono text-[11px] uppercase tracking-[0.08em] font-semibold hover:bg-surface-dim transition-colors"
          >
            {t.viewAllRecipes}
          </button>
        </div>
      )}

      {/* Interactive Dial-In Taste Guide (Coffee Compass Diagnostic Section) */}
      {tasteTips.length > 0 && activeTasteTip && (
        <section
          aria-label={t.quickTasteTip}
          data-testid="dial-in-taste-guide"
          className="mt-7 rounded-xl bg-surface-container-low p-5 sm:p-6 shadow-sm border border-outline-variant/25"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-surface-container flex items-center justify-center text-secondary shrink-0 mt-0.5">
                <Icon name="menu_book" size={18} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-[17px] leading-tight text-on-surface font-semibold">
                    {t.quickTasteTip}
                  </h3>
                  <span className="font-mono text-[11px] text-secondary font-semibold tabular-nums">
                    ({tasteTips.length})
                  </span>
                </div>
                <p className="text-[12px] text-on-surface-variant mt-0.5 leading-snug">
                  {t.dialInGuideSubtitle}
                </p>
              </div>
            </div>

            {tasteTips.length > 1 && (
              <button
                type="button"
                data-testid="toggle-all-taste-guides"
                onClick={() => setShowAllTasteGuides((prev) => !prev)}
                className="px-3 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface font-mono text-[11px] uppercase tracking-[0.06em] font-semibold transition-colors shrink-0"
              >
                {showAllTasteGuides ? t.showFocusedGuide : t.showAllGuides}
              </button>
            )}
          </div>

          {!showAllTasteGuides ? (
            <>
              {/* Symptom Selector Grid */}
              <div
                role="tablist"
                aria-label={t.quickTasteTip}
                className="flex flex-wrap gap-1.5 mb-4"
              >
                {tasteTips.map((tip) => {
                  const selected = tip.id === activeTasteTip.id;
                  const label = lang === 'tr' ? tip.titleTr : tip.titleEn;
                  return (
                    <button
                      key={tip.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      data-testid={`taste-chip-${tip.id}`}
                      onClick={() => setSelectedTasteId(tip.id)}
                      className={`px-3 py-1.5 rounded-lg text-[12px] font-medium transition-all active:scale-[0.98] ${
                        selected
                          ? 'bg-primary text-on-primary shadow-sm font-semibold'
                          : 'bg-surface-container text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              {/* Focused Diagnostic Detail Card */}
              <div
                data-testid="active-taste-guide-detail"
                className="rounded-xl bg-surface-container p-4 sm:p-5 flex flex-col gap-3"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h4 className="text-[16px] font-semibold text-on-surface">
                    {lang === 'tr' ? activeTasteTip.titleTr : activeTasteTip.titleEn}
                  </h4>
                  {(lang === 'tr' ? activeTasteTip.categoryTr : activeTasteTip.categoryEn) && (
                    <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-secondary font-semibold bg-secondary/10 px-2.5 py-0.5 rounded-md">
                      {lang === 'tr' ? activeTasteTip.categoryTr : activeTasteTip.categoryEn}
                    </span>
                  )}
                </div>

                <p className="text-[13px] text-on-surface-variant leading-relaxed">
                  {lang === 'tr' ? activeTasteTip.bodyTr : activeTasteTip.bodyEn}
                </p>

                {(lang === 'tr' ? activeTasteTip.actionTr : activeTasteTip.actionEn) && (
                  <div className="rounded-lg bg-surface-container-low px-3.5 py-2.5 flex flex-col gap-0.5">
                    <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-secondary font-semibold">
                      {t.dialInActionLabel}
                    </span>
                    <span className="text-[13px] text-on-surface font-medium leading-snug">
                      {lang === 'tr' ? activeTasteTip.actionTr : activeTasteTip.actionEn}
                    </span>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div
              data-testid="all-taste-guides-grid"
              className="grid grid-cols-1 md:grid-cols-2 gap-3"
            >
              {tasteTips.map((tip) => (
                <article
                  key={tip.id}
                  className="rounded-xl bg-surface-container p-4 flex flex-col justify-between gap-2.5"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <h4 className="text-[14px] font-semibold text-on-surface">
                        {lang === 'tr' ? tip.titleTr : tip.titleEn}
                      </h4>
                      {(lang === 'tr' ? tip.categoryTr : tip.categoryEn) && (
                        <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-secondary font-semibold shrink-0">
                          {lang === 'tr' ? tip.categoryTr : tip.categoryEn}
                        </span>
                      )}
                    </div>
                    <p className="text-[12px] text-on-surface-variant leading-relaxed">
                      {lang === 'tr' ? tip.bodyTr : tip.bodyEn}
                    </p>
                  </div>
                  {(lang === 'tr' ? tip.actionTr : tip.actionEn) && (
                    <div className="rounded-lg bg-surface-container-low px-3 py-2">
                      <span className="font-mono text-[9px] uppercase tracking-[0.08em] text-secondary font-semibold block">
                        {t.dialInActionLabel}
                      </span>
                      <span className="text-[12px] text-on-surface font-medium leading-snug">
                        {lang === 'tr' ? tip.actionTr : tip.actionEn}
                      </span>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Create / Edit Recipe Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="recipeModalTitle"
          className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-primary/40 backdrop-blur-sm p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
        >
          <div className="w-full max-w-lg max-h-[92dvh] overflow-y-auto bg-surface rounded-t-2xl sm:rounded-2xl shadow-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-secondary font-semibold block">
                  {t.recipeStudio}
                </span>
                <h3 id="recipeModalTitle" className="text-[18px] text-on-surface font-semibold">
                  {editingId ? t.editRecipe : t.createCustomRecipe}
                </h3>
              </div>
              <button
                type="button"
                aria-label={t.closeLabel}
                onClick={() => setModalOpen(false)}
                className="w-9 h-9 rounded-full bg-surface-container flex items-center justify-center text-on-surface-variant hover:text-on-surface transition-colors"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            <form className="flex flex-col gap-3.5" onSubmit={handleSubmitRecipe} noValidate>
              {/* Brewer Method */}
              <div className="flex flex-col gap-1.5">
                <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-on-surface-variant font-semibold">
                  {t.brewerLabel}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {filterOptions
                    .filter((o) => o.id !== 'all')
                    .map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleMethodSwitchInModal(opt.id)}
                        className={`px-3 py-1.5 rounded-full font-mono text-[11px] uppercase tracking-[0.08em] transition-colors ${
                          formMethod === opt.id
                            ? 'bg-primary text-on-primary font-semibold'
                            : 'bg-surface-container text-on-surface-variant font-medium hover:text-on-surface'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                </div>
              </div>

              {/* Title & Tag */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="col-span-2 flex flex-col gap-1">
                  <label
                    htmlFor="recipeTitleInput"
                    className="font-mono text-[11px] uppercase tracking-[0.08em] text-on-surface-variant font-semibold"
                  >
                    {t.recipeName}
                  </label>
                  <input
                    id="recipeTitleInput"
                    type="text"
                    required
                    value={formTitle}
                    onChange={(e) => {
                      setFormTitle(e.target.value);
                      if (formError) setFormError('');
                    }}
                    placeholder={t.recipeNamePlaceholder}
                    className="w-full h-10 px-3 rounded-lg bg-surface-container-low border border-outline-variant/60 text-on-surface text-[14px] focus:outline-none focus:border-primary"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="recipeTagInput"
                    className="font-mono text-[11px] uppercase tracking-[0.08em] text-on-surface-variant font-semibold"
                  >
                    {t.tagLabel}
                  </label>
                  <input
                    id="recipeTagInput"
                    type="text"
                    value={formTag}
                    onChange={(e) => setFormTag(e.target.value)}
                    placeholder={t.custom}
                    className="w-full h-10 px-3 rounded-lg bg-surface-container-low border border-outline-variant/60 text-on-surface text-[13px] focus:outline-none focus:border-primary"
                  />
                </div>
              </div>
              {formError && <span className="text-[12px] text-error font-medium">{formError}</span>}

              {/* Description */}
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="recipeDescInput"
                  className="font-mono text-[11px] uppercase tracking-[0.08em] text-on-surface-variant font-semibold"
                >
                  {t.methodNotes}
                </label>
                <input
                  id="recipeDescInput"
                  type="text"
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  placeholder={t.methodNotesPlaceholder}
                  className="w-full h-10 px-3 rounded-lg bg-surface-container-low border border-outline-variant/60 text-on-surface text-[13px] focus:outline-none focus:border-primary"
                />
              </div>

              {/* Ratio, Coffee, Water, Time */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="recipeRatioInput"
                    className="font-mono text-[11px] uppercase tracking-[0.08em] text-on-surface-variant font-semibold"
                  >
                    {t.ratioLabel}
                  </label>
                  <div className="flex items-center h-10 px-2.5 rounded-lg bg-surface-container-low border border-outline-variant/60 focus-within:border-primary">
                    <span className="font-mono text-[13px] text-on-surface-variant select-none">
                      1:
                    </span>
                    <NumericInput
                      id="recipeRatioInput"
                      value={formRatioVal}
                      min={5}
                      max={30}
                      step={0.1}
                      fallbackValue={15}
                      onCommit={handleRatioChange}
                      className="w-full min-w-0 bg-transparent text-on-surface font-mono text-[13px] tabular-nums focus:outline-none pl-0.5"
                    />
                  </div>
                </div>
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="recipeCoffeeInput"
                    className="font-mono text-[11px] uppercase tracking-[0.08em] text-on-surface-variant font-semibold"
                  >
                    {t.doseGramsLabel}
                  </label>
                  <NumericInput
                    id="recipeCoffeeInput"
                    value={formCoffeeGrams}
                    min={1}
                    max={200}
                    step={0.5}
                    fallbackValue={20}
                    onCommit={handleCoffeeChange}
                    className="w-full h-10 px-3 rounded-lg bg-surface-container-low border border-outline-variant/60 text-on-surface font-mono text-[13px] tabular-nums focus:outline-none focus:border-primary"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="recipeWaterInput"
                    className="font-mono text-[11px] uppercase tracking-[0.08em] text-on-surface-variant font-semibold"
                  >
                    {t.waterGramsLabel}
                  </label>
                  <NumericInput
                    id="recipeWaterInput"
                    value={formWaterGrams}
                    min={10}
                    max={3000}
                    step={5}
                    fallbackValue={300}
                    onCommit={handleWaterChange}
                    className="w-full h-10 px-3 rounded-lg bg-surface-container-low border border-outline-variant/60 text-on-surface font-mono text-[13px] tabular-nums focus:outline-none focus:border-primary"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-on-surface-variant font-semibold">
                    {t.timeLabel}
                  </span>
                  <div
                    id="recipeTimeDisplay"
                    title={t.timeAutoFromSteps}
                    aria-label={`${t.timeLabel}: ${formDerivedTime} (${t.timeAutoFromSteps})`}
                    className="w-full h-10 px-2.5 rounded-lg bg-surface-container/70 border border-outline-variant/40 text-on-surface-variant font-mono text-[13px] tabular-nums flex items-center gap-1.5 select-none"
                  >
                    <Icon name="timer" size={14} className="text-on-surface-variant/80 shrink-0" />
                    <span>{formDerivedTime}</span>
                  </div>
                </div>
              </div>

              {/* Grind, Temp, Points */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="recipeGrindInput"
                    className="font-mono text-[11px] uppercase tracking-[0.08em] text-on-surface-variant font-semibold"
                  >
                    {t.grind}
                  </label>
                  <input
                    id="recipeGrindInput"
                    type="text"
                    value={formGrind}
                    onChange={(e) => setFormGrind(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg bg-surface-container-low border border-outline-variant/60 text-on-surface text-[13px] focus:outline-none focus:border-primary"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="recipeTempInput"
                    className="font-mono text-[11px] uppercase tracking-[0.08em] text-on-surface-variant font-semibold"
                  >
                    {t.tempLabel}
                  </label>
                  <input
                    id="recipeTempInput"
                    type="text"
                    value={formTemp}
                    onChange={(e) => setFormTemp(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg bg-surface-container-low border border-outline-variant/60 text-on-surface text-[13px] focus:outline-none focus:border-primary"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="recipePointsInput"
                    className="font-mono text-[11px] uppercase tracking-[0.08em] text-on-surface-variant font-semibold"
                  >
                    {t.pointsLabel}
                  </label>
                  <input
                    id="recipePointsInput"
                    type="number"
                    inputMode="decimal"
                    min={1}
                    max={10}
                    step={0.1}
                    value={formPoints}
                    onChange={(e) => setFormPoints(e.target.value)}
                    onBlur={() => {
                      const n = parseFloat(formPoints);
                      if (!Number.isFinite(n)) setFormPoints('9.0');
                      else if (n < 1) setFormPoints('1');
                      else if (n > 10) setFormPoints('10');
                    }}
                    className="w-full h-10 px-3 rounded-lg bg-surface-container-low border border-outline-variant/60 text-on-surface font-mono text-[13px] tabular-nums focus:outline-none focus:border-primary"
                  />
                </div>
              </div>

              {/* Pour Sequence Preset & Custom Step Editor inside Recipe Studio */}
              <div className="pt-2 border-t border-outline-variant/30">
                <PourSequenceEditor
                  equipment={getEquipmentForMethod(formMethod)}
                  sequence={formSequence}
                  totalWaterMl={formWaterGrams}
                  coffeeGrams={formCoffeeGrams}
                  lang={lang}
                  t={t}
                  onChange={(nextSeq) => {
                    setDidEditSequenceInEditor(true);
                    setFormSequence(nextSeq);
                  }}
                />
              </div>

              {editingId ? (
                <div className="flex flex-col gap-2 pt-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="submit"
                      data-testid="recipe-modal-update-btn"
                      className="h-11 px-4 rounded-xl bg-primary text-on-primary text-[14px] font-semibold hover:opacity-90 transition-opacity"
                    >
                      {t.updateRecipeBtn}
                    </button>
                    <button
                      type="button"
                      data-testid="recipe-modal-save-as-new-btn"
                      onClick={() => saveRecipeForm('saveAsNew')}
                      className="h-11 px-4 rounded-xl bg-secondary text-on-secondary text-[14px] font-semibold hover:opacity-90 transition-opacity"
                    >
                      {t.saveAsNewRecipeBtn}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="w-full h-10 rounded-xl bg-surface-container text-on-surface text-[13px] font-medium hover:bg-surface-container-high transition-colors"
                  >
                    {t.cancel}
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="flex-1 h-11 rounded-xl bg-surface-container text-on-surface text-[14px] font-medium hover:bg-surface-container-high transition-colors"
                  >
                    {t.cancel}
                  </button>
                  <button
                    type="submit"
                    className="flex-[2] h-11 rounded-xl bg-primary text-on-primary text-[14px] font-semibold hover:opacity-90 transition-opacity"
                  >
                    {t.saveRecipe}
                  </button>
                </div>
              )}
            </form>
          </div>
        </div>
      )}

      {shareInput && <RecipeShareModal input={shareInput} lang={lang} onClose={() => setShareInput(null)} />}

      {/* Printable Notebook Sticker Export Studio Modal */}
      {stickerRecipe && (
        <StickerStudioModal
          onStickerDownloaded={onStickerDownloaded}
          recipe={stickerRecipe}
          methodLabel={methodLabels[stickerRecipe.method] || stickerRecipe.method}
          defaultOrigin={
            activeRoast
              ? [activeRoast.name, activeRoast.process].filter(Boolean).join(', ')
              : undefined
          }
          defaultNotes={
            activeRoast
              ? (
                  (lang === 'tr' && activeRoast.tastingNotesTr?.length
                    ? activeRoast.tastingNotesTr
                    : activeRoast.tastingNotes) || []
                ).join(', ') || undefined
              : undefined
          }
          defaultPhoto={activeRoast?.photoUrl}
          lang={lang}
          t={t}
          onClose={() => setStickerRecipe(null)}
        />
      )}
    </div>
  );
}
