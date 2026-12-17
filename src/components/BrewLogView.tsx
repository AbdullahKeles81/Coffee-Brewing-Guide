import React, { useMemo, useState } from 'react';
import { BrewFeedbackTags } from './DialInBrewFeedback.tsx';
import {
  analyzeBrewDelta, deriveRecipeFromBrewLog, buildPreviousLogIndex,
  getLogTargetDurationSec, shouldSuggestRecipeDerivation,
} from '../lib/dialInAssistant.ts';
import { celsiusToFahrenheit, formatBrewDateTime, formatTime, formatWaterAmount, parseDurationToSeconds } from '../lib/brewMath.ts';
import { getLocalizedLogFields } from '../lib/baristaGuides.ts';
import { StickerStudioModal } from './StickerStudioModal.tsx';
import { RecipeShareModal } from './RecipeShareModal.tsx';
import { recipeFromBrewLog, type SharedRecipeInput } from '../lib/recipeShare.ts';
import { AchievementsShowcase } from './AchievementsShowcase.tsx';
import { isDemoBrewLog } from '../lib/dialInAssistant.ts';
import type { AchievementState } from '../types/brew.ts';
import { Icon } from './Icon.tsx';
import type {
  BrewLogEntry,
  BrewStrengthTag,
  BrewTasteTag,
  DripperMethod,
  Language,
  Recipe,
  RoastProfile,
} from '../types/brew.ts';
import type { Translations } from '../i18n/translations.ts';

interface BrewLogViewProps {
  lang: Language;
  t: Translations;
  tempUnit: 'C' | 'F';
  logs: BrewLogEntry[];
  drippers?: DripperMethod[];
  roasts?: RoastProfile[];
  activeRoast?: RoastProfile;
  achievements: AchievementState;
  onStickerDownloaded?: (meta: { usedCustomPhoto: boolean }) => void;
  onAddLog: (entry: BrewLogEntry) => void;
  onDeleteLog: (id: string) => void;
  onReplayLog: (entry: BrewLogEntry) => void;
  onSaveDerivedRecipe?: (recipe: Recipe) => void;
}

export function BrewLogView({
  lang,
  t,
  tempUnit,
  logs,
  drippers = [],
  roasts = [],
  activeRoast,
  achievements,
  onStickerDownloaded,
  onAddLog,
  onDeleteLog,
  onReplayLog,
  onSaveDerivedRecipe,
}: BrewLogViewProps) {
  const [addOpen, setAddOpen] = useState(false);
  const [stickerLog, setStickerLog] = useState<BrewLogEntry | null>(null);
  const [shareInput, setShareInput] = useState<SharedRecipeInput | null>(null);
  const [derivedLogIds, setDerivedLogIds] = useState<Set<string>>(() => new Set());
  const prevLogById = useMemo(() => buildPreviousLogIndex(logs), [logs]);
  const avgScore = useMemo(() =>
    logs.length > 0
      ? (logs.reduce((acc, l) => acc + l.score, 0) / logs.length).toFixed(1)
      : '—', [logs]);

  const topMethod = useMemo(() => {
    if (logs.length === 0) return '—';
    const counts: Record<string, number> = {};
    logs.forEach((l) => {
      counts[l.methodLabel] = (counts[l.methodLabel] || 0) + 1;
    });
    return Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
  }, [logs]);

  const resolvePhotoForLog = (entry: BrewLogEntry): string | undefined => {
    const targetName = entry.coffeeName.trim().toLowerCase();
    if (targetName && roasts.length > 0) {
      const exactMatch = roasts.find((r) => r.name.trim().toLowerCase() === targetName);
      if (exactMatch?.photoUrl) return exactMatch.photoUrl;
      const partialMatch = roasts.find((r) => {
        const candidate = r.name.trim().toLowerCase();
        return candidate && (candidate.includes(targetName) || targetName.includes(candidate));
      });
      if (partialMatch?.photoUrl) return partialMatch.photoUrl;
    }
    return activeRoast?.photoUrl;
  };

  const toRecipeForSticker = (entry: BrewLogEntry): Recipe => {
    const loc = getLocalizedLogFields(entry, lang);
    return {
      id: entry.id,
      method: entry.methodId,
      tag: loc.stickerDateLabel,
      tagTr: loc.stickerDateLabel,
      title: `${entry.coffeeName} · ${entry.methodLabel}`,
      desc: loc.notes,
      ratio: entry.ratio,
      dose: `${entry.coffeeGrams.toFixed(1)}g → ${formatWaterAmount(entry.finalWaterGrams ?? entry.waterGrams)}g`,
      grind: entry.grind,
      grindNote: loc.grind,
      time: entry.durationLabel,
      timeNote: loc.pourSequenceName || entry.ratio,
      temp: `${entry.tempC}°C`,
      points: entry.score,
      saved: true,
      pourSequence: entry.pourSequence,
    };
  };

  return (
    <div className="flex flex-col w-full px-4 sm:px-6 pb-8">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 pt-5 pb-3">
        <div className="flex flex-col">
          <span className="font-mono text-[11px] uppercase text-secondary tracking-[0.12em] font-semibold">
            {t.journalKicker}
          </span>
          <h2 className="text-[26px] sm:text-[32px] leading-[34px] sm:leading-[40px] text-on-surface font-semibold tracking-tight">
            {t.brewJournal}
          </h2>
        </div>
        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className="shrink-0 flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-primary text-on-primary font-mono text-[11px] uppercase tracking-[0.08em] font-semibold shadow-sm hover:opacity-90 active:scale-95 transition-all whitespace-nowrap"
        >
          <Icon name="add" size={16} />
          <span>{t.logNewBrew}</span>
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-3 gap-3 mt-2 mb-5">
        <div className="rounded-xl bg-surface-container p-4 flex flex-col">
          <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-on-surface-variant font-semibold">
            {t.totalBrews}
          </span>
          <span className="font-mono text-[24px] font-semibold text-on-surface mt-1 tabular-nums">
            {logs.length}
          </span>
        </div>
        <div className="rounded-xl bg-surface-container p-4 flex flex-col">
          <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-on-surface-variant font-semibold">
            {t.avgScore}
          </span>
          <span className="font-mono text-[24px] font-semibold text-secondary mt-1 tabular-nums">
            {avgScore}
          </span>
        </div>
        <div className="rounded-xl bg-surface-container p-4 flex flex-col min-w-0">
          <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-on-surface-variant font-semibold truncate">
            {t.favoriteBrewer}
          </span>
          <span className="text-[16px] sm:text-[18px] font-semibold text-on-surface mt-1.5 truncate">
            {topMethod}
          </span>
        </div>
      </div>

      <AchievementsShowcase state={achievements} lang={lang} t={t} />

      {/* Log Cards */}
      {logs.length > 0 ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {logs.map((entry) => {
            const loc = getLocalizedLogFields(entry, lang);
            const delta = analyzeBrewDelta(entry, prevLogById.get(entry.id) ?? null, lang);
            const target = getLogTargetDurationSec(entry);
            const deviation = entry.durationSec - target;
            const derived = derivedLogIds.has(entry.id);
            return (
              <article
                key={entry.id}
                className="rounded-xl bg-surface-container p-5 shadow-sm flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-lg bg-surface-container-highest flex items-center justify-center shrink-0">
                      <Icon name="award_star" size={21} className="text-secondary" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[19px] font-semibold text-on-surface tabular-nums">
                          {entry.score.toFixed(1)}
                        </span>
                        <span className="text-[12px] text-on-surface-variant">
                          {t.cupScoreSuffix}
                        </span>
                      </div>
                      <h3 className="text-[15px] font-semibold text-on-surface truncate">
                        {entry.coffeeName} • {entry.methodLabel}
                      </h3>
                      <div
                        data-testid={`log-meta-${entry.id}`}
                        className="text-[12px] text-on-surface-variant truncate"
                      >
                        {loc.dateLabel} • {entry.durationLabel} {t.totalTimeSuffix}
                        {loc.pourSequenceName ? ` · ${loc.pourSequenceName}` : ''}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      aria-label={`${t.sharing.shareLog} ${entry.coffeeName}`}
                      title={t.sharing.shareLog}
                      onClick={() => setShareInput(recipeFromBrewLog(entry, drippers, lang))}
                      className="w-9 h-9 rounded-lg bg-surface-container-high text-secondary hover:bg-surface-container-highest flex items-center justify-center transition-colors"
                    >
                      <Icon name="share" size={17} />
                    </button>
                    <button
                      type="button"
                      aria-label={`${t.viewSticker} ${entry.coffeeName}`}
                      onClick={() => setStickerLog(entry)}
                      className="w-9 h-9 rounded-lg bg-surface-container-high text-secondary hover:bg-surface-container-highest flex items-center justify-center transition-colors"
                    >
                      <Icon name="style" size={17} />
                    </button>
                    <button
                      type="button"
                      aria-label={`${t.deleteEntry} ${entry.coffeeName}`}
                      onClick={() => onDeleteLog(entry.id)}
                      className="w-9 h-9 rounded-lg bg-surface-container-high text-on-surface-variant hover:text-error flex items-center justify-center transition-colors"
                    >
                      <Icon name="delete_outline" size={17} />
                    </button>
                  </div>
                </div>

                <p className="text-[13px] text-on-surface-variant leading-relaxed">{loc.notes}</p>

                <div className="flex flex-wrap items-center gap-2 text-xs text-secondary empty:hidden">
                  {entry.score >= 9 && (
                    <span className="rounded-full bg-surface-container-high px-2.5 py-1">{t.dialIn.greatScore}</span>
                  )}
                  {([entry.tasteTag, entry.strengthTag] as const).map((tag) => tag && (
                    <span key={tag} className="rounded-full bg-surface-container-high px-2.5 py-1">{t.dialIn.tags[tag]}</span>
                  ))}
                  {entry.targetDurationSec !== undefined && Math.abs(deviation) >= 5 && (
                    <span
                      title={`${t.targetPrefix} ${formatTime(target)} → ${t.dialIn.actual} ${formatTime(entry.durationSec)}`}
                      className="rounded-full bg-surface-container-high px-2.5 py-1 tabular-nums"
                    >
                      {t.dialIn.signedSeconds(deviation)}
                    </span>
                  )}
                </div>
                {delta && <p className="text-xs text-on-surface-variant">{delta.summary}</p>}
                {onSaveDerivedRecipe && shouldSuggestRecipeDerivation(entry) && (
                  <button
                    type="button"
                    disabled={derived}
                    onClick={() => {
                      onSaveDerivedRecipe(deriveRecipeFromBrewLog(entry, lang));
                      setDerivedLogIds((ids) => new Set([...ids, entry.id]));
                    }}
                    className="self-start rounded-lg border border-outline-variant px-3 py-2 text-xs font-semibold text-secondary hover:bg-surface-container-high disabled:opacity-70"
                  >
                    {derived ? t.dialIn.saved : t.dialIn.derive}
                  </button>
                )}

                <div className="flex items-center justify-between gap-2 bg-surface-container-low rounded-lg px-3.5 py-2">
                  <div className="flex items-center gap-2 font-mono text-[11px] text-on-surface-variant tabular-nums flex-wrap">
                    <span>
                      {entry.coffeeGrams.toFixed(1)}g → {formatWaterAmount(entry.finalWaterGrams ?? entry.waterGrams)}g
                    </span>
                    <span>•</span>
                    <span>
                      {tempUnit === 'C'
                        ? `${entry.tempC}°C`
                        : `${celsiusToFahrenheit(entry.tempC)}°F`}
                    </span>
                    <span>•</span>
                    <span className="text-secondary font-semibold">{entry.ratio}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onReplayLog(entry)}
                    className="shrink-0 flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-primary text-on-primary font-mono text-[10px] uppercase tracking-[0.08em] font-semibold hover:opacity-90 active:scale-95 transition-all"
                  >
                    <Icon name="replay" size={13} />
                    <span>{t.replay}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center p-10 bg-surface-container-low rounded-xl text-center mt-4">
          <div className="w-12 h-12 rounded-full bg-surface-container-high flex items-center justify-center mb-3 text-secondary">
            <Icon name="history_edu" size={22} />
          </div>
          <h4 className="text-[18px] text-on-surface font-semibold">{t.noLogsYet}</h4>
          <p className="text-[13px] text-on-surface-variant mt-1 max-w-[280px]">{t.noLogsHint}</p>
        </div>
      )}

      <ManualLogModal open={addOpen} onClose={() => setAddOpen(false)} t={t} onAddLog={onAddLog} />

      {shareInput && <RecipeShareModal input={shareInput} lang={lang} onClose={() => setShareInput(null)} />}

      {/* 1:1 Sticker preview for logged brew */}
      {stickerLog && (
        <StickerStudioModal
          onStickerDownloaded={isDemoBrewLog(stickerLog) ? undefined : onStickerDownloaded}
          recipe={toRecipeForSticker(stickerLog)}
          methodLabel={stickerLog.methodLabel}
          defaultOrigin={`${stickerLog.coffeeName}, ${stickerLog.ratio}`}
          defaultNotes={getLocalizedLogFields(stickerLog, lang).notes}
          defaultPhoto={resolvePhotoForLog(stickerLog)}
          lang={lang}
          t={t}
          onClose={() => setStickerLog(null)}
        />
      )}
    </div>
  );
}

function ManualLogModal({ open, onClose, t, onAddLog }: Pick<BrewLogViewProps, 't' | 'onAddLog'> & {
  open: boolean;
  onClose: () => void;
}) {
  const [coffeeName, setCoffeeName] = useState('Ethiopia Yirgacheffe');
  const [methodId, setMethodId] = useState('v60');
  const [coffeeGrams, setCoffeeGrams] = useState('15.5');
  const [waterGrams, setWaterGrams] = useState('250');
  const [tempC, setTempC] = useState('93');
  const [durationLabel, setDurationLabel] = useState('');
  const [score, setScore] = useState('9.2');
  const [tasteTag, setTasteTag] = useState<BrewTasteTag>();
  const [strengthTag, setStrengthTag] = useState<BrewStrengthTag>();
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');
  const targetDurationSec = methodId === 'frenchpress' ? 240 : 180;

  const handleSubmit = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!coffeeName.trim()) {
      setFormError(
        t.navBrew === 'Demle' ? 'Lütfen kahve adını girin.' : 'Please enter the coffee name.'
      );
      return;
    }
    const cGrams = Math.max(5, parseFloat(coffeeGrams) || 15);
    const wGrams = Math.max(50, parseFloat(waterGrams) || 250);
    const tC = Math.min(100, Math.max(75, parseInt(tempC, 10) || 93));
    const sc = Math.min(10, Math.max(1, parseFloat(score) || 9.0));
    const labelMap: Record<string, string> = {
      v60: 'V60',
      clever: 'Clever Dripper',
      frenchpress: 'French Press',
    };

    const trimmedNotes = notes.trim();
    const now = new Date();
    const formattedDate = formatBrewDateTime(now);
    const durationSec = parseDurationToSeconds(durationLabel.trim() || formatTime(targetDurationSec), 1);
    const entry: BrewLogEntry = {
      id: `log_${Date.now()}`,
      score: sc,
      coffeeName: coffeeName.trim(),
      methodId,
      methodLabel: labelMap[methodId] || methodId,
      brewedAt: now.toISOString(),
      dateLabel: formattedDate,
      dateLabelTr: formattedDate,
      durationSec,
      durationLabel: formatTime(durationSec),
      targetDurationSec,
      tasteTag,
      strengthTag,
      isDemo: false,
      coffeeGrams: cGrams,
      waterGrams: wGrams,
      tempC: tC,
      tds: '1.38%',
      notes: trimmedNotes || 'Balanced morning extraction.',
      notesTr: trimmedNotes || 'Dengeli sabah demlemesi.',
      grind: methodId === 'frenchpress' ? 'Coarse' : methodId === 'clever' ? 'Medium' : 'Med-Fine',
      ratio: `1:${(wGrams / cGrams).toFixed(1)}`,
    };
    onAddLog(entry);
    setNotes('');
    setTasteTag(undefined);
    setStrengthTag(undefined);
    setFormError('');
    onClose();
  };

  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="logModalTitle"
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-primary/40 backdrop-blur-sm p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md max-h-[92dvh] overflow-y-auto bg-surface rounded-t-2xl sm:rounded-2xl shadow-xl p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-secondary font-semibold block">
              {t.journalKicker}
            </span>
            <h3 id="logModalTitle" className="text-[18px] text-on-surface font-semibold">
              {t.logNewBrew}
            </h3>
          </div>
          <button
            type="button"
            aria-label={t.closeLabel}
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-surface-container flex items-center justify-center text-on-surface-variant"
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        <form className="flex flex-col gap-3.5" onSubmit={handleSubmit} noValidate>
          <div className="flex flex-col gap-1">
            <label
              htmlFor="logCoffeeInput"
              className="font-mono text-[11px] uppercase tracking-[0.08em] text-on-surface-variant font-semibold"
            >
              {t.coffeeBeanLabel}
            </label>
            <input
              id="logCoffeeInput"
              type="text"
              required
              value={coffeeName}
              onChange={(e) => {
                setCoffeeName(e.target.value);
                if (formError) setFormError('');
              }}
              className="w-full h-10 px-3 rounded-lg bg-surface-container-low border border-outline-variant/60 text-on-surface text-[14px] focus:outline-none focus:border-primary"
            />
            {formError && <span className="text-[12px] text-error font-medium">{formError}</span>}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'v60', label: 'V60' },
              { id: 'clever', label: 'Clever Dripper' },
              { id: 'frenchpress', label: 'French Press' },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMethodId(m.id)}
                className={`px-3 py-1.5 rounded-full font-mono text-[11px] uppercase tracking-[0.08em] transition-colors ${
                  methodId === m.id
                    ? 'bg-primary text-on-primary font-semibold'
                    : 'bg-surface-container text-on-surface-variant font-medium'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="flex flex-col gap-1">
              <label
                htmlFor="logCoffeeGrams"
                className="font-mono text-[10px] uppercase text-on-surface-variant font-semibold"
              >
                {t.doseGramsLabel}
              </label>
              <input
                id="logCoffeeGrams"
                type="number"
                inputMode="decimal"
                min="0.1"
                step="0.1"
                value={coffeeGrams}
                onChange={(e) => setCoffeeGrams(e.target.value)}
                onBlur={() => {
                  const n = parseFloat(coffeeGrams);
                  if (!Number.isFinite(n) || n < 0.1) setCoffeeGrams('0.1');
                }}
                className="w-full h-10 px-3 rounded-lg bg-surface-container-low border border-outline-variant/60 font-mono text-[13px] tabular-nums"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label
                htmlFor="logWaterGrams"
                className="font-mono text-[10px] uppercase text-on-surface-variant font-semibold"
              >
                {t.waterGramsLabel}
              </label>
              <input
                id="logWaterGrams"
                type="number"
                inputMode="decimal"
                min="1"
                step="0.1"
                value={waterGrams}
                onChange={(e) => setWaterGrams(e.target.value)}
                onBlur={() => {
                  const n = parseFloat(waterGrams);
                  if (!Number.isFinite(n) || n < 1) setWaterGrams('1');
                }}
                className="w-full h-10 px-3 rounded-lg bg-surface-container-low border border-outline-variant/60 font-mono text-[13px] tabular-nums"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label
                htmlFor="logScoreInput"
                className="font-mono text-[10px] uppercase text-on-surface-variant font-semibold"
              >
                {t.scoreLabel}
                {parseFloat(score) >= 9 && <span className="ml-2 text-secondary">{t.dialIn.greatScore}</span>}
              </label>
              <input
                id="logScoreInput"
                type="number"
                inputMode="decimal"
                min="1"
                max="10"
                step="0.1"
                value={score}
                onChange={(e) => setScore(e.target.value)}
                onBlur={() => {
                  const n = parseFloat(score);
                  if (!Number.isFinite(n)) setScore('9.0');
                  else if (n < 1) setScore('1');
                  else if (n > 10) setScore('10');
                }}
                className="w-full h-10 px-3 rounded-lg bg-surface-container-low border border-outline-variant/60 font-mono text-[13px] tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="flex flex-col gap-1">
              <label
                htmlFor="logTempInput"
                className="font-mono text-[10px] uppercase text-on-surface-variant font-semibold"
              >
                {t.tempCelsiusLabel}
              </label>
              <input
                id="logTempInput"
                type="number"
                inputMode="numeric"
                min="1"
                step="1"
                value={tempC}
                onChange={(e) => setTempC(e.target.value)}
                onBlur={() => {
                  const n = parseInt(tempC, 10);
                  if (!Number.isFinite(n) || n < 1) setTempC('93');
                }}
                className="w-full h-10 px-3 rounded-lg bg-surface-container-low border border-outline-variant/60 font-mono text-[13px] tabular-nums"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label
                htmlFor="logDurationInput"
                className="font-mono text-[10px] uppercase text-on-surface-variant font-semibold"
              >
                {t.timeLabel}
              </label>
              <input
                id="logDurationInput"
                placeholder={formatTime(targetDurationSec)}
                type="text"
                value={durationLabel}
                onChange={(e) => setDurationLabel(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-surface-container-low border border-outline-variant/60 font-mono text-[13px]"
              />
            </div>
          </div>

          <BrewFeedbackTags t={t} taste={tasteTag} strength={strengthTag} onTaste={setTasteTag} onStrength={setStrengthTag} />

          <div className="flex flex-col gap-1">
            <label
              htmlFor="logNotesInput"
              className="font-mono text-[10px] uppercase text-on-surface-variant font-semibold"
            >
              {t.tastingNotesLabel}
            </label>
            <textarea
              id="logNotesInput"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t.logNotesPlaceholder}
              className="w-full p-3 rounded-lg bg-surface-container-low border border-outline-variant/60 text-[13px]"
            />
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 h-11 rounded-xl bg-surface-container text-on-surface text-[14px] font-medium"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              className="flex-[2] h-11 rounded-xl bg-primary text-on-primary text-[14px] font-semibold"
            >
              {t.saveLogEntry}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
