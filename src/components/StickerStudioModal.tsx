import React, { useState } from 'react';
import { DESIGN_ASSETS } from '../data/assets.ts';
import { normalizeEquipmentKind, parseDosePair } from '../lib/brewMath.ts';
import { resolvePourSequence, summarizePourSequenceCompact } from '../lib/pourSequences.ts';
import { exportStickerToImage } from '../lib/stickerCanvas.ts';
import { getLocalizedRecipeFields } from '../lib/baristaGuides.ts';
import { Icon } from './Icon.tsx';
import type { Language, Recipe, StickerFormat, StickerTemplate } from '../types/brew.ts';
import type { Translations } from '../i18n/translations.ts';

interface StickerStudioModalProps {
  recipe: Recipe;
  methodLabel: string;
  defaultOrigin?: string;
  defaultNotes?: string;
  lang?: Language;
  t: Translations;
  onClose: () => void;
}

export function StickerStudioModal({
  recipe,
  methodLabel,
  defaultOrigin,
  defaultNotes,
  lang = 'en',
  t,
  onClose,
}: StickerStudioModalProps) {
  const fallbackOrigin =
    defaultOrigin ??
    (lang === 'tr' ? 'Etiyopya Yirgacheffe · Yıkanmış' : 'Ethiopia Yirgacheffe · Washed');
  const fallbackNotes =
    defaultNotes ??
    (lang === 'tr' ? 'Bergamot · Yasemin · Şeftali Çayı' : 'Bergamot · Jasmine · Peach Tea');
  const loc = getLocalizedRecipeFields(recipe, lang);

  const [template, setTemplate] = useState<StickerTemplate>('roaster');
  const [format, setFormat] = useState<StickerFormat>('PNG');
  const [origin, setOrigin] = useState(fallbackOrigin);
  const [notes, setNotes] = useState(fallbackNotes);
  const [photoSrc, setPhotoSrc] = useState<string>(DESIGN_ASSETS.beansCupping);
  const [exportedState, setExportedState] = useState<boolean>(false);

  const safeOrigin = origin.trim() || fallbackOrigin;
  const safeNotes = notes.trim() || fallbackNotes;
  const noteTags = safeNotes
    .split(/[·,|]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 3);

  const parsedDose = parseDosePair(recipe.dose);
  const equipKind = normalizeEquipmentKind(recipe.method);
  const resolvedSequence = resolvePourSequence(
    equipKind,
    recipe.pourSequence,
    recipe.pourSequenceId
  );
  const targetWater = parsedDose?.water ?? (equipKind === 'v60' ? 300 : 266.66);
  const pourSummary = summarizePourSequenceCompact(resolvedSequence, targetWater, lang);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      if (typeof ev.target?.result === 'string') {
        setPhotoSrc(ev.target.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDownload = async () => {
    await exportStickerToImage({
      recipe: {
        ...recipe,
        title: loc.title,
        tag: loc.tag,
        desc: loc.desc,
        grind: loc.grind,
        temp: loc.temp,
      },
      methodLabel,
      origin: safeOrigin,
      notes: safeNotes,
      pourSummary,
      photoSrc,
      logoSrc: DESIGN_ASSETS.logo,
      template,
      format,
      brandSubtitle: t.stickerRecordSub,
      badgeText: t.stickerBadge11,
      labels: {
        ratio: t.ratioLabel,
        grind: t.grind,
        temp: t.tempLabel,
        time: t.timeLabel,
        dose: t.doseWaterLabel,
        stampSuffix: t.stickerStampSuffix,
      },
    });
    setExportedState(true);
    window.setTimeout(() => setExportedState(false), 2000);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="stickerModalTitle"
      className="fixed inset-0 z-[65] flex items-end sm:items-center justify-center bg-primary/40 backdrop-blur-sm p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md max-h-[94dvh] overflow-y-auto bg-surface rounded-t-2xl sm:rounded-2xl shadow-xl p-5 sm:p-6">
        <div className="flex items-center justify-between mb-3">
          <div>
            <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-secondary font-semibold block">
              {t.notebookPrint}
            </span>
            <h3 id="stickerModalTitle" className="text-[18px] text-on-surface font-semibold">
              {t.recipeStickerStudio}
            </h3>
          </div>
          <button
            type="button"
            aria-label={t.closeLabel}
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-surface-container flex items-center justify-center text-on-surface-variant hover:text-on-surface transition-colors"
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        {/* Live 1:1 Printable Notebook Sticker Preview */}
        <div className="py-2">
          {template === 'roaster' && (
            <div
              data-testid="sticker-preview-roaster"
              className="aspect-square w-full max-w-[310px] mx-auto bg-surface text-on-surface p-4 rounded-xl border-[1.5px] border-primary/15 shadow-md flex flex-col justify-between"
            >
              {/* Top Brand & Method/Score Badges matching Recipe_Sticker___1_1_Sample.html */}
              <div className="flex items-center justify-between border-b border-outline-variant/60 pb-2 gap-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <img
                    src={DESIGN_ASSETS.logo}
                    alt="Drip & Ratio"
                    referrerPolicy="no-referrer"
                    className="w-5 h-5 rounded object-cover border border-outline-variant/40 shrink-0"
                  />
                  <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-on-surface-variant font-semibold truncate">
                    {t.stickerRecordSub}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <span className="px-2 py-0.5 rounded-full bg-primary text-on-primary font-mono text-[9px] uppercase tracking-wider font-semibold">
                    {methodLabel}
                  </span>
                  <span className="px-1.5 py-0.5 rounded-full bg-secondary/12 text-secondary font-mono text-[9px] font-bold tabular-nums">
                    ★ {recipe.points.toFixed(1)}
                  </span>
                </div>
              </div>

              {/* Coffee Photo + Origin & Tasting Notes */}
              <div className="flex items-center gap-3 my-1.5">
                <img
                  src={photoSrc}
                  alt={safeOrigin}
                  referrerPolicy="no-referrer"
                  className="w-[72px] h-[72px] rounded-xl object-cover shrink-0 border border-outline-variant/50 shadow-sm"
                />
                <div className="min-w-0 flex-1">
                  <div className="font-mono text-[9px] uppercase tracking-[0.1em] text-secondary font-semibold truncate">
                    {safeOrigin}
                  </div>
                  <div className="text-[15px] leading-tight font-bold tracking-tight text-on-surface mt-0.5 line-clamp-2">
                    {loc.title}
                  </div>
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {noteTags.map((tag) => (
                      <span
                        key={tag}
                        className="px-1.5 py-0.5 rounded-full bg-surface-container-high text-on-surface font-mono text-[9px] font-medium"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* 4-Column Spec Grid matching Recipe_Sticker___1_1_Sample.html */}
              <div className="bg-surface-container-low rounded-xl p-2.5 border border-outline-variant/40">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-semibold text-on-surface truncate">
                    {loc.tag}
                  </span>
                  <span className="font-mono text-[10px] text-secondary font-semibold tabular-nums">
                    {recipe.dose}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1.5 pt-1.5 border-t border-outline-variant/40">
                  <div>
                    <div className="font-mono text-[8px] uppercase text-on-surface-variant">
                      {t.ratioLabel}
                    </div>
                    <div className="font-mono text-[11px] font-bold text-on-surface tabular-nums">
                      {recipe.ratio}
                    </div>
                  </div>
                  <div>
                    <div className="font-mono text-[8px] uppercase text-on-surface-variant">
                      {t.grind}
                    </div>
                    <div className="font-mono text-[11px] font-bold text-on-surface truncate">
                      {loc.grind}
                    </div>
                  </div>
                  <div>
                    <div className="font-mono text-[8px] uppercase text-on-surface-variant">
                      {t.tempLabel}
                    </div>
                    <div className="font-mono text-[11px] font-bold text-on-surface truncate">
                      {loc.temp.split(' ')[0]}
                    </div>
                  </div>
                  <div>
                    <div className="font-mono text-[8px] uppercase text-on-surface-variant">
                      {t.timeLabel}
                    </div>
                    <div className="font-mono text-[11px] font-bold text-on-surface tabular-nums">
                      {recipe.time}
                    </div>
                  </div>
                </div>
                {pourSummary && (
                  <div
                    data-testid="sticker-pour-summary"
                    className="mt-1.5 pt-1.5 border-t border-outline-variant/40 font-mono text-[9px] text-secondary font-semibold truncate tabular-nums"
                  >
                    {pourSummary}
                  </div>
                )}
              </div>

              {/* Notebook Dashed Footer */}
              <div className="flex items-center justify-between pt-1.5 border-t border-dashed border-outline-variant text-[9px] text-on-surface-variant gap-2">
                <span className="italic truncate">&ldquo;{loc.desc}&rdquo;</span>
                <span className="font-mono text-[9px] uppercase tracking-wider font-semibold text-primary shrink-0">
                  1:1 {format}
                </span>
              </div>
            </div>
          )}

          {template === 'polaroid' && (
            <div
              data-testid="sticker-preview-polaroid"
              className="aspect-square w-full max-w-[310px] mx-auto bg-white text-primary p-3.5 rounded-md border border-outline-variant/60 shadow-md flex flex-col justify-between"
            >
              <div className="relative w-full h-[152px] rounded-sm overflow-hidden bg-surface-container">
                <img
                  src={photoSrc}
                  alt={safeOrigin}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-surface/90 text-primary font-mono text-[9px] uppercase font-semibold">
                  {methodLabel}
                </span>
                <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-full bg-primary text-white font-mono text-[10px] font-semibold tabular-nums">
                  ★ {recipe.points.toFixed(1)}/10
                </span>
              </div>
              <div className="pt-2 flex flex-col gap-0.5">
                <div className="text-[15px] font-semibold leading-tight truncate text-on-surface">
                  {safeOrigin}
                </div>
                <div className="text-[11px] text-on-surface-variant truncate">
                  {loc.title} · {safeNotes}
                </div>
                {pourSummary && (
                  <div
                    data-testid="sticker-pour-summary"
                    className="font-mono text-[9px] text-on-surface-variant truncate tabular-nums mt-0.5"
                  >
                    {pourSummary}
                  </div>
                )}
                <div className="flex items-center justify-between mt-1.5 pt-1.5 border-t border-outline-variant/40 font-mono text-[10px] text-secondary font-semibold tabular-nums">
                  <span>
                    {recipe.ratio} · {recipe.dose}
                  </span>
                  <span>
                    {recipe.time} · {format}
                  </span>
                </div>
              </div>
            </div>
          )}

          {template === 'stamp' && (
            <div
              data-testid="sticker-preview-stamp"
              className="aspect-square w-full max-w-[310px] mx-auto bg-primary text-white p-4 rounded-xl shadow-md flex flex-col justify-between"
            >
              <div className="flex items-center justify-between border-b border-white/15 pb-2">
                <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-secondary-container font-semibold">
                  {methodLabel} · {t.stickerStampSuffix}
                </span>
                <span className="font-mono text-[11px] font-bold text-secondary-container tabular-nums">
                  ★ {recipe.points.toFixed(1)}/10
                </span>
              </div>
              <div className="flex items-center gap-3 my-1">
                <img
                  src={photoSrc}
                  alt={safeOrigin}
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 rounded-full object-cover shrink-0 border-2 border-secondary-container/60"
                />
                <div className="min-w-0">
                  <div className="text-[16px] font-semibold leading-tight text-white line-clamp-2">
                    {safeOrigin}
                  </div>
                  <div className="text-[11px] text-white/75 mt-1 truncate">{safeNotes}</div>
                </div>
              </div>
              <div className="bg-white/10 rounded-lg p-2.5 flex flex-col gap-1.5 tabular-nums">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-[9px] uppercase text-white/60 font-mono">{t.ratioLabel}</div>
                    <div className="font-mono text-[14px] font-bold text-white">{recipe.ratio}</div>
                  </div>
                  <div>
                    <div className="text-[9px] uppercase text-white/60 font-mono">
                      {t.doseWaterLabel}
                    </div>
                    <div className="font-mono text-[12px] font-semibold text-white">{recipe.dose}</div>
                  </div>
                  <div>
                    <div className="text-[9px] uppercase text-white/60 font-mono">{t.timeLabel}</div>
                    <div className="font-mono text-[12px] font-semibold text-secondary-container">
                      {recipe.time}
                    </div>
                  </div>
                </div>
                {pourSummary && (
                  <div
                    data-testid="sticker-pour-summary"
                    className="pt-1.5 border-t border-white/15 font-mono text-[9px] text-secondary-container truncate"
                  >
                    {pourSummary}
                  </div>
                )}
              </div>
              <div className="flex items-center justify-between text-[9px] text-white/60 pt-1">
                <span className="truncate max-w-[180px]">{loc.title}</span>
                <span className="font-mono uppercase tracking-wider font-semibold text-white/85">
                  {format} 1:1
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Template Selector & Controls */}
        <div className="flex flex-col gap-3 mt-3">
          <div className="flex flex-wrap gap-1.5 justify-center">
            {(
              [
                { id: 'roaster', label: t.tplRoaster },
                { id: 'polaroid', label: t.tplPolaroid },
                { id: 'stamp', label: t.tplStamp },
              ] as const
            ).map((tpl) => {
              const active = template === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => setTemplate(tpl.id)}
                  className={`px-3 py-1.5 rounded-full font-mono text-[11px] uppercase tracking-[0.08em] transition-colors ${
                    active
                      ? 'bg-primary text-on-primary font-semibold'
                      : 'bg-surface-container text-on-surface-variant font-medium hover:text-on-surface'
                  }`}
                >
                  {tpl.label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <input
              aria-label={t.stickerOriginPlaceholder}
              type="text"
              value={origin}
              onChange={(e) => setOrigin(e.target.value)}
              placeholder={t.stickerOriginPlaceholder}
              className="w-full h-9 px-2.5 rounded-lg bg-surface-container-low border border-outline-variant/60 text-on-surface text-[12px] focus:outline-none focus:border-primary"
            />
            <input
              aria-label={t.stickerNotesPlaceholder}
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t.stickerNotesPlaceholder}
              className="w-full h-9 px-2.5 rounded-lg bg-surface-container-low border border-outline-variant/60 text-on-surface text-[12px] focus:outline-none focus:border-primary"
            />
          </div>

          <div className="flex items-center justify-between gap-2 bg-surface-container-low rounded-xl p-2">
            <div className="flex items-center gap-1.5">
              <label
                htmlFor="stickerPhotoInput"
                className="px-2.5 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface font-mono text-[11px] uppercase tracking-[0.08em] font-semibold cursor-pointer flex items-center gap-1"
              >
                <Icon name="add_a_photo" size={15} />
                <span>{t.photoLabel}</span>
              </label>
              <input
                id="stickerPhotoInput"
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handlePhotoUpload}
              />
              <button
                type="button"
                aria-label="Use cupping beans photo"
                onClick={() => setPhotoSrc(DESIGN_ASSETS.beansCupping)}
                className={`w-8 h-8 rounded-md overflow-hidden border ${
                  photoSrc === DESIGN_ASSETS.beansCupping
                    ? 'border-secondary ring-2 ring-secondary/30'
                    : 'border-outline-variant'
                }`}
              >
                <img
                  src={DESIGN_ASSETS.beansCupping}
                  alt="Beans preset"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </button>
              <button
                type="button"
                aria-label="Use gooseneck pour photo"
                onClick={() => setPhotoSrc(DESIGN_ASSETS.kettlePour)}
                className={`w-8 h-8 rounded-md overflow-hidden border ${
                  photoSrc === DESIGN_ASSETS.kettlePour
                    ? 'border-secondary ring-2 ring-secondary/30'
                    : 'border-outline-variant'
                }`}
              >
                <img
                  src={DESIGN_ASSETS.kettlePour}
                  alt="Pour preset"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </button>
            </div>

            <div className="flex items-center gap-1">
              {(['PNG', 'JPG'] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setFormat(fmt)}
                  className={`px-3 py-1.5 rounded-lg font-mono text-[11px] uppercase tracking-[0.08em] transition-colors ${
                    format === fmt
                      ? 'bg-primary text-on-primary font-semibold'
                      : 'bg-surface-container text-on-surface-variant font-medium hover:text-on-surface'
                  }`}
                >
                  {fmt}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={handleDownload}
            className="w-full h-11 rounded-xl bg-primary text-on-primary text-[14px] font-semibold flex items-center justify-center gap-2 hover:opacity-90 active:scale-[0.99] transition-all"
          >
            <Icon name={exportedState ? 'check_circle' : 'style'} size={18} />
            <span>{exportedState ? t.stickerReady(format) : t.prepareSticker}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
