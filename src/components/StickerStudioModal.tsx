import React, { useEffect, useRef, useState } from 'react';
import { DESIGN_ASSETS } from '../data/assets.ts';
import { normalizeEquipmentKind, parseDosePair } from '../lib/brewMath.ts';
import { resolvePourSequence, summarizePourSequenceCompact } from '../lib/pourSequences.ts';
import { compressImageFileToDataUrl } from '../lib/imageCompress.ts';
import { exportStickerToImage } from '../lib/stickerCanvas.ts';
import { getLocalizedRecipeFields } from '../lib/baristaGuides.ts';
import { Icon } from './Icon.tsx';
import type {
  Language,
  Recipe,
  StickerFormat,
  StickerLayout,
  StickerTemplate,
} from '../types/brew.ts';
import type { Translations } from '../i18n/translations.ts';

interface StickerStudioModalProps {
  recipe: Recipe;
  methodLabel: string;
  defaultOrigin?: string;
  defaultNotes?: string;
  defaultPhoto?: string;
  lang?: Language;
  t: Translations;
  onClose: () => void;
  onStickerDownloaded?: (meta: { usedCustomPhoto: boolean }) => void;
}

function normalizeEditableSeparator(value: string): string {
  return value
    .replace(/\s*[·•|]\s*/g, ', ')
    .replace(/,\s*,+/g, ', ')
    .trim();
}

export function StickerStudioModal({
  recipe,
  methodLabel,
  defaultOrigin,
  defaultNotes,
  defaultPhoto,
  lang = 'en',
  t,
  onClose,
  onStickerDownloaded,
}: StickerStudioModalProps) {
  const fallbackOrigin =
    defaultOrigin ??
    (lang === 'tr' ? 'Etiyopya Yirgacheffe, Yıkanmış' : 'Ethiopia Yirgacheffe, Washed');
  const fallbackNotes =
    defaultNotes ??
    (lang === 'tr' ? 'Bergamot, Yasemin, Şeftali Çayı' : 'Bergamot, Jasmine, Peach Tea');
  const loc = getLocalizedRecipeFields(recipe, lang);

  const [template, setTemplate] = useState<StickerTemplate>('roaster');
  const [layout, setLayout] = useState<StickerLayout>('card');
  const [format, setFormat] = useState<StickerFormat>('PNG');
  const [origin, setOrigin] = useState(() => normalizeEditableSeparator(fallbackOrigin));
  const [notes, setNotes] = useState(() => normalizeEditableSeparator(fallbackNotes));
  const initialPhoto = defaultPhoto || DESIGN_ASSETS.beansCupping;
  const [photoSrc, setPhotoSrc] = useState<string>(initialPhoto);
  const [hasUploadedCustomPhoto, setHasUploadedCustomPhoto] = useState(false);
  const photoVersion = useRef(0);
  const previewPhoto = useRef<HTMLImageElement>(null);
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState(false);
  const [exportedState, setExportedState] = useState<boolean>(false);

  const selectPreset = (src: string) => {
    photoVersion.current++;
    setPhotoSrc(src);
    setHasUploadedCustomPhoto(false);
    setProcessingPhoto(false);
    setPhotoError(false);
  };

  useEffect(() => {
    selectPreset(defaultPhoto || DESIGN_ASSETS.beansCupping);
    return () => { photoVersion.current++; };
  }, [defaultPhoto]);

  const hasCustomDefaultPhoto =
    Boolean(defaultPhoto) &&
    defaultPhoto !== DESIGN_ASSETS.beansCupping &&
    defaultPhoto !== DESIGN_ASSETS.kettlePour;

  const safeOrigin = origin.trim() || fallbackOrigin;
  const safeNotes = notes.trim() || fallbackNotes;
  const noteTags = safeNotes
    .split(/[,·•|;]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 3);
  const hasShortNoteTags = noteTags.length > 0 && noteTags.every((tag) => tag.length <= 22);
  const roasterFooterText = !hasShortNoteTags ? safeNotes : loc.desc || safeNotes;
  const originLead = safeOrigin.split(/[,·•]/)[0].trim().toLowerCase();
  const polaroidBodyText =
    originLead && loc.title.toLowerCase().startsWith(originLead)
      ? safeNotes
      : `${loc.title} · ${safeNotes}`;

  const parsedDose = parseDosePair(recipe.dose);
  const equipKind = normalizeEquipmentKind(recipe.method);
  const resolvedSequence = resolvePourSequence(
    equipKind,
    recipe.pourSequence,
    recipe.pourSequenceId
  );
  const targetWater = parsedDose?.water ?? (equipKind === 'v60' ? 300 : 266.66);
  const pourSummary = summarizePourSequenceCompact(resolvedSequence, targetWater, lang);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    const version = ++photoVersion.current;
    setProcessingPhoto(true);
    setPhotoError(false);
    try {
      const src = await compressImageFileToDataUrl(file, {
        maxEdge: 1000, quality: 0.86, maxDataUrlLength: 800_000,
      });
      if (version !== photoVersion.current) return;
      setPhotoSrc(src);
      setHasUploadedCustomPhoto(true);
    } catch {
      if (version === photoVersion.current) setPhotoError(true);
    } finally {
      if (version === photoVersion.current) setProcessingPhoto(false);
    }
  };

  const handleDownload = async () => {
    const exported = await exportStickerToImage({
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
      previewPhoto: hasUploadedCustomPhoto ? previewPhoto.current : null,
      template,
      format,
      layout,
      brandSubtitle: t.stickerRecordSub,
      labels: {
        ratio: t.ratioLabel,
        grind: t.grind,
        temp: t.tempLabel,
        time: t.timeLabel,
        dose: t.doseWaterLabel,
      },
    });
    if (!exported) return;
    onStickerDownloaded?.({ usedCustomPhoto: hasUploadedCustomPhoto });
    setExportedState(true);
    window.setTimeout(() => setExportedState(false), 2000);
  };

  const storyBackdropStyle: React.CSSProperties =
    template === 'stamp'
      ? {
          background:
            'radial-gradient(circle at 25% 18%, rgba(252,169,98,0.16), transparent 55%), linear-gradient(155deg, #1e1612 0%, #100d0b 52%, #060505 100%)',
        }
      : template === 'polaroid'
        ? {
            background:
              'radial-gradient(circle at 25% 18%, rgba(255,252,247,0.75), transparent 55%), linear-gradient(155deg, #f3eee6 0%, #e6ded2 55%, #d9cfc1 100%)',
          }
        : {
            background:
              'radial-gradient(circle at 25% 18%, rgba(255,252,247,0.72), transparent 55%), linear-gradient(155deg, #f5efe6 0%, #e9dfd1 52%, #ddd0be 100%)',
          };

  const cardPreview = (
    <>
      {template === 'roaster' && (
        <div
          data-testid="sticker-preview-roaster"
          className={`${layout === 'story' ? 'w-[310px] shadow-xl' : 'w-full max-w-[320px] shadow-md'} mx-auto bg-surface text-on-surface p-3.5 rounded-xl border-[1.5px] border-primary/15 flex flex-col gap-2.5`}
        >
              {/* Top Origin & Method/Score Badges */}
              <div className="flex items-center justify-between border-b border-outline-variant/60 pb-1.5 gap-1.5">
                <span className="font-mono text-[9px] uppercase tracking-[0.08em] text-secondary font-semibold truncate min-w-0">
                  {safeOrigin}
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  <span className="px-2 py-0.5 rounded-full bg-primary text-on-primary font-mono text-[9px] uppercase tracking-wider font-semibold whitespace-nowrap">
                    {methodLabel}
                  </span>
                  <span className="px-1.5 py-0.5 rounded-full bg-secondary/12 text-secondary font-mono text-[9px] font-bold tabular-nums whitespace-nowrap">
                    ★ {recipe.points.toFixed(1)}
                  </span>
                </div>
              </div>

              {/* Coffee Photo + Title & Tasting Notes */}
              <div className="flex items-center gap-2.5 my-1">
                <img
                  ref={previewPhoto}
                  src={photoSrc}
                  alt={safeOrigin}
                  referrerPolicy="no-referrer"
                  className="w-[64px] h-[64px] rounded-xl object-cover shrink-0 border border-outline-variant/50 shadow-sm"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-[13.5px] leading-tight font-bold tracking-tight text-on-surface line-clamp-2">
                    {loc.title}
                  </div>
                  {hasShortNoteTags ? (
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {noteTags.map((tag) => (
                        <span
                          key={tag}
                          className="px-1.5 py-0.5 rounded-full bg-surface-container-high text-on-surface font-mono text-[8.5px] font-medium max-w-full truncate"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <div className="font-mono text-[9.5px] text-secondary font-semibold truncate mt-1">
                      {loc.tag} · {recipe.dose}
                    </div>
                  )}
                </div>
              </div>

              {/* 4-Column Spec Grid */}
              <div className="bg-surface-container-low rounded-xl p-2 border border-outline-variant/40">
                <div className="flex items-center justify-between mb-1 gap-2">
                  <span className="text-[10.5px] font-semibold text-on-surface truncate">
                    {loc.tag}
                  </span>
                  <span className="font-mono text-[9.5px] text-secondary font-semibold tabular-nums shrink-0">
                    {recipe.dose}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1.5 pt-1 border-t border-outline-variant/40">
                  <div className="min-w-0">
                    <div className="font-mono text-[7.5px] uppercase text-on-surface-variant">
                      {t.ratioLabel}
                    </div>
                    <div className="font-mono text-[10.5px] font-bold text-on-surface tabular-nums truncate">
                      {recipe.ratio}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="font-mono text-[7.5px] uppercase text-on-surface-variant">
                      {t.grind}
                    </div>
                    <div className="font-mono text-[10.5px] font-bold text-on-surface truncate">
                      {loc.grind}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="font-mono text-[7.5px] uppercase text-on-surface-variant">
                      {t.tempLabel}
                    </div>
                    <div className="font-mono text-[10.5px] font-bold text-on-surface truncate">
                      {loc.temp.split(' ')[0]}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="font-mono text-[7.5px] uppercase text-on-surface-variant">
                      {t.timeLabel}
                    </div>
                    <div className="font-mono text-[10.5px] font-bold text-on-surface tabular-nums truncate">
                      {recipe.time}
                    </div>
                  </div>
                </div>
                {pourSummary && (
                  <div
                    data-testid="sticker-pour-summary"
                    className="mt-1 pt-1 border-t border-outline-variant/40 font-mono text-[8.5px] leading-tight text-secondary font-semibold line-clamp-2 tabular-nums"
                  >
                    {pourSummary}
                  </div>
                )}
              </div>

              {/* Full-Width Notebook Dashed Footer */}
              {roasterFooterText.trim() && (
                <div className="pt-2 border-t border-dashed border-outline-variant text-[9.5px] leading-snug text-on-surface-variant">
                  <p className="italic break-words">&ldquo;{roasterFooterText}&rdquo;</p>
                </div>
              )}
            </div>
          )}

          {template === 'polaroid' && (
            <div
              data-testid="sticker-preview-polaroid"
              className={`${layout === 'story' ? 'w-[310px] shadow-xl' : 'w-full max-w-[320px] shadow-md'} mx-auto bg-white text-primary p-3.5 rounded-md border border-outline-variant/60 flex flex-col gap-2`}
            >
              <div className="relative w-full h-[142px] rounded-sm overflow-hidden bg-surface-container shrink-0">
                <img
                  ref={previewPhoto}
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
              <div className="pt-1.5 flex flex-col gap-0.5 min-w-0">
                <div className="text-[14px] font-semibold leading-tight truncate text-on-surface">
                  {safeOrigin}
                </div>
                <div className="text-[10.5px] leading-snug text-on-surface-variant break-words">
                  {polaroidBodyText}
                </div>
                {pourSummary && (
                  <div
                    data-testid="sticker-pour-summary"
                    className="font-mono text-[8.5px] leading-tight text-on-surface-variant line-clamp-2 tabular-nums mt-0.5"
                  >
                    {pourSummary}
                  </div>
                )}
                <div className="flex items-center justify-between mt-1 pt-1.5 border-t border-outline-variant/40 font-mono text-[10px] text-secondary font-semibold tabular-nums">
                  <span className="truncate">
                    {recipe.ratio} · {recipe.dose}
                  </span>
                  <span className="shrink-0">{recipe.time}</span>
                </div>
              </div>
            </div>
          )}

          {template === 'stamp' && (
            <div
              data-testid="sticker-preview-stamp"
              className={`${layout === 'story' ? 'w-[310px] shadow-xl border border-secondary-container/25' : 'w-full max-w-[320px] shadow-md'} mx-auto bg-primary text-white p-4 rounded-xl flex flex-col gap-3`}
            >
              <div className="flex items-center justify-between border-b border-white/15 pb-1.5 gap-2">
                <span className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-secondary-container font-semibold truncate">
                  {methodLabel}
                </span>
                <span className="font-mono text-[11px] font-bold text-secondary-container tabular-nums shrink-0">
                  ★ {recipe.points.toFixed(1)}/10
                </span>
              </div>
              <div className="flex items-center gap-3 my-1">
                <img
                  ref={previewPhoto}
                  src={photoSrc}
                  alt={safeOrigin}
                  referrerPolicy="no-referrer"
                  className="w-14 h-14 rounded-full object-cover shrink-0 border-2 border-secondary-container/60"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-[14.5px] font-semibold leading-tight text-white line-clamp-2">
                    {safeOrigin}
                  </div>
                  <div className="text-[10.5px] leading-snug text-white/75 mt-1 break-words">
                    {safeNotes}
                  </div>
                </div>
              </div>
              <div className="bg-white/10 rounded-lg p-2.5 flex flex-col gap-1.5 tabular-nums">
                <div className="grid grid-cols-3 gap-2">
                  <div className="min-w-0">
                    <div className="text-[8.5px] uppercase text-white/60 font-mono">{t.ratioLabel}</div>
                    <div className="font-mono text-[12.5px] font-bold text-white truncate">
                      {recipe.ratio}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-[8.5px] uppercase text-white/60 font-mono">
                      {t.doseWaterLabel}
                    </div>
                    <div className="font-mono text-[11.5px] font-semibold text-white truncate">
                      {recipe.dose}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-[8.5px] uppercase text-white/60 font-mono">{t.timeLabel}</div>
                    <div className="font-mono text-[11.5px] font-semibold text-secondary-container truncate">
                      {recipe.time}
                    </div>
                  </div>
                </div>
                {pourSummary && (
                  <div
                    data-testid="sticker-pour-summary"
                    className="pt-1.5 border-t border-white/15 font-mono text-[8.5px] leading-tight text-secondary-container line-clamp-2"
                  >
                    {pourSummary}
                  </div>
                )}
              </div>
              <div className="text-[10px] leading-tight text-white/70 pt-0.5 line-clamp-2">
                {loc.title}
              </div>
            </div>
          )}
    </>
  );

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

        {/* Live Sticker Preview (Dynamic Card or 9:16 Instagram Story) */}
        <div className="py-2">
          {layout === 'story' ? (
            <div
              data-testid="sticker-preview-story"
              style={storyBackdropStyle}
              className="relative aspect-[9/16] w-full max-w-[232px] mx-auto rounded-2xl shadow-lg border border-outline-variant/40 overflow-hidden flex flex-col items-center justify-center"
            >
              <div className="scale-[0.65] origin-center shrink-0 pointer-events-none">
                {cardPreview}
              </div>
              <span
                className={`absolute bottom-5 inset-x-3 text-center font-mono text-[7px] uppercase tracking-[0.14em] font-semibold truncate ${
                  template === 'stamp' ? 'text-secondary-container/65' : 'text-on-surface-variant/65'
                }`}
              >
                {t.stickerRecordSub}
              </span>
            </div>
          ) : (
            cardPreview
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

          {/* Extra Layout Switcher: Dynamic Card vs Instagram Story 9:16 */}
          <div className="flex items-center justify-center gap-1.5">
            {(
              [
                { id: 'card', label: t.stickerLayoutCard },
                { id: 'story', label: t.stickerLayoutStory },
              ] as const
            ).map((opt) => {
              const active = layout === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`sticker-layout-${opt.id}`}
                  aria-pressed={active}
                  onClick={() => setLayout(opt.id)}
                  className={`px-3 py-1.5 rounded-lg font-mono text-[11px] uppercase tracking-[0.06em] transition-colors ${
                    active
                      ? 'bg-secondary text-on-secondary font-semibold shadow-sm'
                      : 'bg-surface-container-low border border-outline-variant/50 text-on-surface-variant font-medium hover:text-on-surface'
                  }`}
                >
                  {opt.label}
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
              {photoError && <span role="alert" className="text-sm text-error">{t.stickerPhotoError}</span>}
              {hasCustomDefaultPhoto && defaultPhoto && (
                <button
                  type="button"
                  data-testid="sticker-coffee-photo-preset"
                  aria-label="Use selected coffee photo"
                  onClick={() => selectPreset(defaultPhoto)}
                  className={`w-8 h-8 rounded-md overflow-hidden border ${
                    photoSrc === defaultPhoto
                      ? 'border-secondary ring-2 ring-secondary/30'
                      : 'border-outline-variant'
                  }`}
                >
                  <img
                    src={defaultPhoto}
                    alt={safeOrigin}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </button>
              )}
              <button
                type="button"
                aria-label="Use cupping beans photo"
                onClick={() => selectPreset(DESIGN_ASSETS.beansCupping)}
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
                onClick={() => selectPreset(DESIGN_ASSETS.kettlePour)}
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
            disabled={processingPhoto}
            onClick={handleDownload}
            className="w-full h-11 rounded-xl bg-primary text-on-primary text-[14px] font-semibold flex items-center justify-center gap-2 hover:opacity-90 active:scale-[0.99] transition-all"
          >
            <Icon name={exportedState ? 'check_circle' : 'style'} size={18} />
            <span>
              {exportedState
                ? layout === 'story'
                  ? t.storyStickerReady(format)
                  : t.stickerReady(format)
                : layout === 'story'
                  ? t.prepareStorySticker
                  : t.prepareSticker}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
