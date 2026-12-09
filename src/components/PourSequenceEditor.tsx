import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icon.tsx';
import { NumericInput } from './NumericInput.tsx';
import {
  compileSequenceToMilestones,
  createDefaultStepForKind,
  defaultAdditionGrams,
  isVesselAddition,
  deriveRecipeStepMeta,
  detectIngredientOrder,
  flipImmersionIngredientOrder,
  getDefaultSequenceForEquipment,
  getSequenceWaterPctSum,
  normalizePourPercentages,
  reorderSequenceSteps,
  resolveStepPourAndWaitDurations,
} from '../lib/pourSequences.ts';
import { formatTime, formatWaterAmount } from '../lib/brewMath.ts';
import type {
  BrewEquipmentKind,
  BrewStageKind,
  BrewTargetVessel,
  Language,
  PourSequence,
  PourSequenceStep,
} from '../types/brew.ts';
import type { Translations } from '../i18n/translations.ts';

interface PourSequenceEditorProps {
  equipment: BrewEquipmentKind;
  sequence: PourSequence;
  totalWaterMl: number;
  coffeeGrams: number;
  lang: Language;
  t: Translations;
  compact?: boolean;
  defaultExpanded?: boolean;
  onResetSteps?: () => void;
  resetLabel?: string;
  onChange: (nextSequence: PourSequence) => void;
}

const vesselStages = ['add_ice', 'bypass_water', 'serve_cup'] as const;

const STAGE_OPTIONS_BY_EQUIPMENT: Record<BrewEquipmentKind, BrewStageKind[]> = {
  v60: ['dose_coffee', 'pour_water', 'swirl', 'stir', 'steep', ...vesselStages],
  clever: ['dose_coffee', 'pour_water', 'stir', 'swirl', 'steep', 'release', ...vesselStages],
  frenchpress: ['dose_coffee', 'pour_water', 'stir', 'break_crust', 'steep', 'plunge', ...vesselStages],
};

export function PourSequenceEditor({
  equipment,
  sequence,
  totalWaterMl,
  coffeeGrams,
  lang,
  t,
  compact = false,
  defaultExpanded = false,
  onResetSteps,
  resetLabel,
  onChange,
}: PourSequenceEditorProps) {
  const [editorOpen, setEditorOpen] = useState(defaultExpanded);
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);
  const pointerDragFromRef = useRef<number | null>(null);
  const pointerDragOverRef = useRef<number | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const isImmersion = equipment === 'clever' || equipment === 'frenchpress';
  const currentOrder = detectIngredientOrder(sequence);
  const pctSum = getSequenceWaterPctSum(sequence);
  const isPctBalanced = Math.abs(pctSum - 100) < 0.2;
  const meta = deriveRecipeStepMeta(sequence);
  const compiled = compileSequenceToMilestones(sequence, coffeeGrams, totalWaterMl);

  const stageOptions = STAGE_OPTIONS_BY_EQUIPMENT[equipment];

  const emitCustom = (nextSteps: PourSequenceStep[]) => {
    const nextMeta = deriveRecipeStepMeta({
      ...sequence,
      equipment,
      steps: nextSteps,
    });
    onChange({
      ...sequence,
      equipment,
      shortTagEn: nextMeta.shortTagEn,
      shortTagTr: nextMeta.shortTagTr,
      isCustom: true,
      steps: nextSteps,
    });
  };

  const latestStepsRef = useRef(sequence.steps);
  latestStepsRef.current = sequence.steps;
  const emitCustomRef = useRef(emitCustom);
  emitCustomRef.current = emitCustom;

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      if (pointerDragFromRef.current === null) return;
      const listEl = listRef.current;
      if (!listEl) return;
      const rows = Array.from(
        listEl.querySelectorAll<HTMLElement>('[data-step-index]')
      );
      if (rows.length === 0) return;

      let targetIdx = pointerDragFromRef.current;
      for (let i = 0; i < rows.length; i++) {
        const rect = rows[i].getBoundingClientRect();
        const midY = rect.top + rect.height / 2;
        if (e.clientY >= rect.top && e.clientY <= rect.bottom) {
          targetIdx = i;
          break;
        }
        if (i === 0 && e.clientY < rect.top) {
          targetIdx = 0;
          break;
        }
        if (i === rows.length - 1 && e.clientY > rect.bottom) {
          targetIdx = rows.length - 1;
          break;
        }
        if (e.clientY < midY) {
          targetIdx = i;
          break;
        }
      }
      pointerDragOverRef.current = targetIdx;
      setDragOverIdx(targetIdx);
    };

    const handlePointerUp = () => {
      const fromIdx = pointerDragFromRef.current;
      const toIdx = pointerDragOverRef.current;
      pointerDragFromRef.current = null;
      pointerDragOverRef.current = null;
      if (fromIdx !== null) {
        if (toIdx !== null && toIdx !== fromIdx) {
          emitCustomRef.current(
            reorderSequenceSteps(latestStepsRef.current, fromIdx, toIdx)
          );
        }
        setDraggingIdx(null);
        setDragOverIdx(null);
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, []);

  const handleFlipOrder = (order: 'water_first' | 'coffee_first') => {
    onChange(flipImmersionIngredientOrder(sequence, order));
  };

  const handleUpdateStep = (idx: number, patch: Partial<PourSequenceStep>) => {
    const nextSteps = sequence.steps.map((step, i) => {
      if (i !== idx) return step;
      const updated = { ...step, ...patch };
      if (patch.stageKind && patch.stageKind !== step.stageKind) {
        const template = createDefaultStepForKind(patch.stageKind, equipment);
        updated.amountGrams = template.amountGrams;
        updated.targetVessel = template.targetVessel;
        updated.labelEn = template.labelEn;
        updated.labelTr = template.labelTr;
        updated.cueEn = template.cueEn;
        updated.cueTr = template.cueTr;
        updated.durationSec = template.durationSec;
        if (patch.stageKind === 'pour_water') {
          updated.waterPct = step.waterPct && step.waterPct > 0 ? step.waterPct : 20;
          updated.pourDurationSec = template.pourDurationSec ?? 14;
          updated.waitDurationSec = template.waitDurationSec ?? 26;
          updated.durationSec = updated.pourDurationSec + updated.waitDurationSec;
        } else {
          updated.waterPct = undefined;
          updated.pourDurationSec = undefined;
          updated.waitDurationSec = undefined;
        }
      } else if (patch.targetVessel && isVesselAddition(step.stageKind)) {
        if (step.amountGrams === undefined || step.amountGrams === defaultAdditionGrams(step.stageKind, step.targetVessel)) {
          updated.amountGrams = defaultAdditionGrams(step.stageKind, patch.targetVessel);
        }
      } else if (updated.stageKind === 'pour_water') {
        const resolved = resolveStepPourAndWaitDurations(updated);
        updated.pourDurationSec = resolved.pourDurationSec;
        updated.waitDurationSec = resolved.waitDurationSec;
        updated.durationSec = resolved.totalDurationSec;
      }
      return updated;
    });
    emitCustom(nextSteps);
  };

  const handleMoveStep = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= sequence.steps.length) return;
    emitCustom(reorderSequenceSteps(sequence.steps, idx, target));
  };

  const handleRemoveStep = (idx: number) => {
    if (sequence.steps.length <= 1) return;
    const nextSteps = sequence.steps.filter((_, i) => i !== idx);
    emitCustom(nextSteps);
  };

  const handleAddStep = (stageKind: BrewStageKind = 'pour_water') => {
    const newStep = createDefaultStepForKind(stageKind, equipment);
    const nextSteps = [...sequence.steps, newStep];
    emitCustom(nextSteps);
  };

  const handleNormalize = () => {
    emitCustom(normalizePourPercentages(sequence.steps));
  };

  const handleResetToPreset = () => {
    if (onResetSteps) {
      onResetSteps();
      return;
    }
    onChange(getDefaultSequenceForEquipment(equipment));
  };

  return (
    <div className="flex flex-col gap-3" data-testid="pour-sequence-editor">
      {/* Header row with derived pour count, steps & duration + Customize toggle */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-on-surface-variant font-semibold">
            {t.pourSequenceLabel}
          </span>
          <span className="font-mono text-[11px] text-outline tabular-nums truncate">
            · {lang === 'tr' ? meta.structureSummaryTr : meta.structureSummaryEn}
          </span>
        </div>
        {!compact && (
          <button
            type="button"
            aria-expanded={editorOpen}
            onClick={() => setEditorOpen((prev) => !prev)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface-container hover:bg-surface-container-high text-secondary font-mono text-[10px] uppercase tracking-[0.08em] font-semibold transition-colors shrink-0"
          >
            <Icon name={editorOpen ? 'check' : 'tune'} size={13} />
            <span>{editorOpen ? t.hideStepEditorBtn : t.customizeStepsBtn}</span>
          </button>
        )}
      </div>

      {/* Immersion Ingredient Order Toggle (Clever & French Press) */}
      {isImmersion && (
        <div className="flex items-center justify-between gap-2 bg-surface-container-low rounded-lg px-3 py-2">
          <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-on-surface-variant font-semibold">
            {t.ingredientOrderLabel}
          </span>
          <div
            className="inline-flex rounded-lg bg-surface-container p-0.5"
            role="group"
            aria-label={t.ingredientOrderLabel}
          >
            <button
              type="button"
              aria-pressed={currentOrder === 'water_first'}
              onClick={() => handleFlipOrder('water_first')}
              className={`px-2.5 py-1 rounded-md font-mono text-[10px] uppercase tracking-[0.06em] font-semibold transition-colors ${
                currentOrder === 'water_first'
                  ? 'bg-primary text-on-primary shadow-sm'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {t.waterFirstOption}
            </button>
            <button
              type="button"
              aria-pressed={currentOrder === 'coffee_first'}
              onClick={() => handleFlipOrder('coffee_first')}
              className={`px-2.5 py-1 rounded-md font-mono text-[10px] uppercase tracking-[0.06em] font-semibold transition-colors ${
                currentOrder === 'coffee_first'
                  ? 'bg-primary text-on-primary shadow-sm'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {t.coffeeFirstOption}
            </button>
          </div>
        </div>
      )}

      {/* Collapsible Custom Step Editor */}
      {!compact && editorOpen && (
        <div className="flex flex-col gap-2.5 bg-surface-container-low rounded-xl p-3.5 border border-outline-variant/30">
          {/* Water % Balance Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-outline-variant/30">
            <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
              <span className="uppercase text-on-surface-variant font-semibold">
                {t.waterTotalPctLabel}:
              </span>
              <span
                className={`font-bold ${
                  isPctBalanced ? 'text-secondary' : 'text-error'
                }`}
              >
                {pctSum.toFixed(Math.abs(pctSum - Math.round(pctSum)) < 0.05 ? 0 : 1)}%
              </span>
              <span className="text-outline">
                ({formatWaterAmount(totalWaterMl)}g)
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              {!isPctBalanced && (
                <button
                  type="button"
                  onClick={handleNormalize}
                  className="px-2 py-1 rounded-md bg-secondary text-on-secondary font-mono text-[10px] uppercase tracking-[0.06em] font-semibold hover:opacity-90 transition-opacity"
                >
                  {t.normalizeWaterBtn}
                </button>
              )}
              {(onResetSteps || resetLabel) && (
                <button
                  type="button"
                  onClick={handleResetToPreset}
                  className="px-2 py-1 rounded-md bg-surface-container hover:bg-surface-container-high text-on-surface-variant font-mono text-[10px] uppercase tracking-[0.06em] font-semibold transition-colors"
                >
                  {resetLabel || t.resetPresetBtn}
                </button>
              )}
            </div>
          </div>

          {/* Step Rows (Drag & Drop via Grip Handle or Row + Up/Down Buttons) */}
          <div ref={listRef} className="flex flex-col gap-2">
            {sequence.steps.map((step, idx) => {
              const milestone = compiled[idx];
              const isPour = step.stageKind === 'pour_water';
              const isDragging = draggingIdx === idx;
              const isDragTarget =
                dragOverIdx === idx && draggingIdx !== null && draggingIdx !== idx;
              return (
                <div
                  key={`${step.id}_${idx}`}
                  data-testid={`sequence-step-row-${idx}`}
                  data-step-index={idx}
                  draggable
                  onDragStart={(e) => {
                    const targetEl = e.target as HTMLElement | null;
                    if (targetEl?.closest('input, select, button, [data-drag-handle]')) {
                      e.preventDefault();
                      return;
                    }
                    setDraggingIdx(idx);
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', String(idx));
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (dragOverIdx !== idx) setDragOverIdx(idx);
                  }}
                  onDragLeave={(e) => {
                    if (
                      dragOverIdx === idx &&
                      !e.currentTarget.contains(e.relatedTarget as Node | null)
                    ) {
                      setDragOverIdx(null);
                    }
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const parsed = Number(e.dataTransfer.getData('text/plain'));
                    const sourceIdx =
                      draggingIdx !== null
                        ? draggingIdx
                        : Number.isInteger(parsed)
                          ? parsed
                          : null;
                    if (sourceIdx !== null && sourceIdx !== idx) {
                      emitCustom(reorderSequenceSteps(sequence.steps, sourceIdx, idx));
                    }
                    setDraggingIdx(null);
                    setDragOverIdx(null);
                  }}
                  onDragEnd={() => {
                    setDraggingIdx(null);
                    setDragOverIdx(null);
                  }}
                  className={`flex flex-col gap-2 bg-surface-container-lowest rounded-lg p-2.5 border transition-all cursor-grab active:cursor-grabbing ${
                    isDragging
                      ? 'opacity-45 border-secondary/60 scale-[0.99]'
                      : isDragTarget
                        ? 'border-secondary ring-2 ring-secondary/35 bg-secondary-fixed/15'
                        : 'border-outline-variant/20 hover:border-outline-variant/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0 flex-1">
                      <span
                        data-drag-handle="true"
                        data-testid={`sequence-step-handle-${idx}`}
                        draggable={false}
                        onPointerDown={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          pointerDragFromRef.current = idx;
                          pointerDragOverRef.current = idx;
                          setDraggingIdx(idx);
                          setDragOverIdx(idx);
                        }}
                        title={lang === 'tr' ? 'Sıralamak için sürükleyin' : 'Drag to reorder'}
                        className="text-outline hover:text-on-surface-variant flex items-center justify-center shrink-0 select-none touch-none cursor-grab active:cursor-grabbing p-1 -ml-1 rounded hover:bg-surface-container"
                      >
                        <Icon name="drag_indicator" size={16} />
                      </span>
                      <span className="w-6 h-6 rounded-full bg-surface-container text-on-surface-variant font-mono text-[10px] font-bold flex items-center justify-center shrink-0 tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <select
                        aria-label={`${t.stepActionLabel} ${idx + 1}`}
                        value={step.stageKind}
                        onChange={(e) =>
                          handleUpdateStep(idx, {
                            stageKind: e.target.value as BrewStageKind,
                          })
                        }
                        className="h-8 px-2 rounded-md bg-surface-container-low border border-outline-variant/50 text-[12px] font-semibold text-on-surface focus:outline-none focus:border-primary flex-1 min-w-0"
                      >
                        {stageOptions.map((opt) => (
                          <option key={opt} value={opt}>
                            {t.stageLabels[opt] || opt}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Reorder & Remove Controls */}
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        aria-label={`Move step ${idx + 1} up`}
                        disabled={idx === 0}
                        onClick={() => handleMoveStep(idx, -1)}
                        className="w-7 h-7 rounded-md flex items-center justify-center text-on-surface-variant hover:bg-surface-container disabled:opacity-30 transition-colors"
                      >
                        <Icon name="keyboard_arrow_up" size={16} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Move step ${idx + 1} down`}
                        disabled={idx === sequence.steps.length - 1}
                        onClick={() => handleMoveStep(idx, 1)}
                        className="w-7 h-7 rounded-md flex items-center justify-center text-on-surface-variant hover:bg-surface-container disabled:opacity-30 transition-colors"
                      >
                        <Icon name="keyboard_arrow_down" size={16} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove step ${idx + 1}`}
                        disabled={sequence.steps.length <= 1}
                        onClick={() => handleRemoveStep(idx)}
                        className="w-7 h-7 rounded-md flex items-center justify-center text-on-surface-variant hover:text-error hover:bg-error/10 disabled:opacity-30 transition-colors"
                      >
                        <Icon name="delete_outline" size={15} />
                      </button>
                    </div>
                  </div>

                  {/* Numeric controls: Water %, Pour (s) + Wait (s) for pours; Duration (s) for non-pours */}
                  {(() => {
                    const timing = resolveStepPourAndWaitDurations(step);
                    return (
                      <div className="flex flex-wrap items-center justify-between gap-2 pl-8">
                        <div className="flex flex-wrap items-center gap-2.5">
                          {isVesselAddition(step.stageKind) && (
                            <>
                              <label className="flex items-center gap-1 font-mono text-[11px] text-on-surface-variant">
                                {t.vesselLabel}
                                <select className="h-7 rounded border border-outline-variant/50 bg-surface-container-low px-1 text-on-surface text-[12px] tabular-nums focus:outline-none focus:border-primary"
                                  aria-label={t.vesselLabel} data-testid={`step-vessel-${idx}`}
                                  value={step.targetVessel ?? 'carafe'}
                                  onChange={(e) => handleUpdateStep(idx, { targetVessel: e.target.value as BrewTargetVessel })}>
                                  <option value="carafe">{equipment === 'frenchpress' ? 'French Press' : t.carafeLabel}</option>
                                  <option value="cup">{t.cupLabel}</option>
                                </select>
                              </label>
                              <label className="flex items-center gap-1 font-mono text-[11px] text-on-surface-variant">
                                {t.amountLabel}
                                <NumericInput min={5} max={500} step={1} integer
                                  aria-label={t.amountLabel} data-testid={`step-amount-g-${idx}`}
                                  value={step.amountGrams ?? defaultAdditionGrams(step.stageKind, step.targetVessel)}
                                  fallbackValue={defaultAdditionGrams(step.stageKind, step.targetVessel)}
                                  onCommit={(amountGrams) => handleUpdateStep(idx, { amountGrams })}
                                  className="w-14 h-7 rounded border border-outline-variant/50 bg-surface-container-low px-1 text-on-surface text-[12px] text-right tabular-nums focus:outline-none focus:border-primary" />
                              </label>
                            </>
                          )}
                          {isPour && (
                            <label className="flex items-center gap-1 font-mono text-[11px] text-on-surface-variant whitespace-nowrap">
                              <span>{t.stepWaterPctLabel}</span>
                              <NumericInput
                                aria-label={`Step ${idx + 1} water percentage`}
                                data-testid={`step-water-pct-${idx}`}
                                min={0}
                                max={100}
                                step={0.1}
                                value={step.waterPct ?? 20}
                                fallbackValue={0}
                                onCommit={(val) =>
                                  handleUpdateStep(idx, {
                                    waterPct: Math.round(val * 10) / 10,
                                  })
                                }
                                className="w-14 h-7 px-1.5 rounded bg-surface-container-low border border-outline-variant/50 text-on-surface font-mono text-[12px] text-right tabular-nums focus:outline-none focus:border-primary"
                              />
                              <span className="text-secondary font-semibold tabular-nums">
                                +{formatWaterAmount(milestone?.pourAmountGrams || 0)}g
                              </span>
                            </label>
                          )}

                          {isPour ? (
                            <>
                              <label className="flex items-center gap-1 font-mono text-[11px] text-on-surface-variant whitespace-nowrap">
                                <span>{t.stepPourSecLabel}</span>
                                <NumericInput
                                  aria-label={`Step ${idx + 1} pour duration seconds`}
                                  data-testid={`step-pour-sec-${idx}`}
                                  min={1}
                                  step={1}
                                  integer
                                  value={timing.pourDurationSec}
                                  fallbackValue={10}
                                  onCommit={(val) =>
                                    handleUpdateStep(idx, {
                                      pourDurationSec: val,
                                      waitDurationSec: timing.waitDurationSec,
                                      durationSec: val + timing.waitDurationSec,
                                    })
                                  }
                                  className="w-14 h-7 px-1.5 rounded bg-surface-container-low border border-outline-variant/50 text-on-surface font-mono text-[12px] text-right tabular-nums focus:outline-none focus:border-primary"
                                />
                              </label>
                              <label className="flex items-center gap-1 font-mono text-[11px] text-on-surface-variant whitespace-nowrap">
                                <span>{t.stepWaitSecLabel}</span>
                                <NumericInput
                                  aria-label={`Step ${idx + 1} wait duration seconds`}
                                  data-testid={`step-wait-sec-${idx}`}
                                  min={0}
                                  step={1}
                                  integer
                                  value={timing.waitDurationSec}
                                  fallbackValue={0}
                                  onCommit={(val) =>
                                    handleUpdateStep(idx, {
                                      pourDurationSec: timing.pourDurationSec,
                                      waitDurationSec: val,
                                      durationSec: timing.pourDurationSec + val,
                                    })
                                  }
                                  className="w-14 h-7 px-1.5 rounded bg-surface-container-low border border-outline-variant/50 text-on-surface font-mono text-[12px] text-right tabular-nums focus:outline-none focus:border-primary"
                                />
                              </label>
                            </>
                          ) : (
                            <label className="flex items-center gap-1 font-mono text-[11px] text-on-surface-variant whitespace-nowrap">
                              <span>{t.stepDurationSecLabel}</span>
                              <NumericInput
                                aria-label={`Step ${idx + 1} duration seconds`}
                                data-testid={`step-duration-sec-${idx}`}
                                min={1}
                                step={1}
                                integer
                                value={timing.totalDurationSec}
                                fallbackValue={10}
                                onCommit={(val) =>
                                  handleUpdateStep(idx, {
                                    durationSec: val,
                                  })
                                }
                                className="w-16 h-7 px-1.5 rounded bg-surface-container-low border border-outline-variant/50 text-on-surface font-mono text-[12px] text-right tabular-nums focus:outline-none focus:border-primary"
                              />
                            </label>
                          )}
                        </div>

                        <span className="font-mono text-[10px] text-outline tabular-nums whitespace-nowrap">
                          {formatTime(milestone?.startSec || 0)}–{formatTime(milestone?.endSec || 0)}
                          {isPour || ((step.stageKind === 'bypass_water' || step.stageKind === 'add_ice') && (step.targetVessel ?? 'carafe') === 'carafe') ? ` → ${formatWaterAmount(milestone?.targetWeightGrams || 0)}g` : ''}
                        </span>
                      </div>
                    );
                  })()}
                </div>
              );
            })}
          </div>

          {/* Quick Add Step Bar */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => handleAddStep('pour_water')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface font-mono text-[10px] uppercase tracking-[0.06em] font-semibold transition-colors"
            >
              <Icon name="add" size={13} className="text-secondary" />
              <span>{t.stageLabels.pour_water}</span>
            </button>
            <button
              type="button"
              onClick={() => handleAddStep(equipment === 'v60' ? 'swirl' : equipment === 'frenchpress' ? 'break_crust' : 'stir')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface font-mono text-[10px] uppercase tracking-[0.06em] font-semibold transition-colors"
            >
              <Icon name="add" size={13} className="text-secondary" />
              <span>
                {equipment === 'v60'
                  ? t.stageLabels.swirl
                  : equipment === 'frenchpress'
                    ? t.stageLabels.break_crust
                    : t.stageLabels.stir}
              </span>
            </button>
            <button
              type="button"
              onClick={() => handleAddStep('steep')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface font-mono text-[10px] uppercase tracking-[0.06em] font-semibold transition-colors"
            >
              <Icon name="add" size={13} className="text-secondary" />
              <span>{t.stageLabels.steep}</span>
            </button>
            {vesselStages.map((kind) => (
              <button key={kind} type="button" onClick={() => handleAddStep(kind)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface font-mono text-[10px] uppercase tracking-[0.06em] font-semibold transition-colors">
                <Icon name="add" size={13} className="text-secondary" />
                {t.stageLabels[kind]}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
