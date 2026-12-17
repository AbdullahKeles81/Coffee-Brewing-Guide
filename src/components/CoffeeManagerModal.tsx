import React, { useState } from 'react';
import { DESIGN_ASSETS } from '../data/assets.ts';
import { getRestedDaysFromRoastDate, toIsoDateOffset } from '../lib/brewMath.ts';
import {
  compressImageFileToDataUrl,
  MAX_CLOUD_PHOTO_DATA_URL_LENGTH,
} from '../lib/imageCompress.ts';
import { Icon } from './Icon.tsx';
import type { Language, RoastProfile } from '../types/brew.ts';
import type { Translations } from '../i18n/translations.ts';

export function localizedTastingNotes(
  lang: Language,
  notes: string[],
  initial: Pick<RoastProfile, 'tastingNotes' | 'tastingNotesTr'> | null
) {
  return {
    tastingNotes: lang === 'tr' && initial?.tastingNotes.length ? initial.tastingNotes : notes,
    tastingNotesTr: lang === 'tr' ? notes : initial?.tastingNotesTr,
  };
}

interface CoffeeManagerModalProps {
  initialRoast: RoastProfile | null;
  lang: Language;
  t: Translations;
  onSave: (roast: RoastProfile, isEdit: boolean) => void;
  onDelete?: (id: string) => void;
  canDelete: boolean;
  onClose: () => void;
}

const PROCESS_PRESETS = [
  { en: 'Washed', tr: 'Yıkanmış' },
  { en: 'Natural', tr: 'Natürel' },
  { en: 'Honey', tr: 'Honey (Bal)' },
  { en: 'Anaerobic', tr: 'Anaerobik' },
] as const;

const ROAST_PRESETS = [
  { en: 'Light Roast', tr: 'Açık Kavrum' },
  { en: 'Light-Medium', tr: 'Açık-Orta' },
  { en: 'Medium Roast', tr: 'Orta Kavrum' },
  { en: 'Medium-Dark', tr: 'Orta-Koyu' },
] as const;

const SUGGESTED_ATTRIBUTES_EN = [
  'Bergamot',
  'Jasmine',
  'Chocolate',
  'Caramel',
  'Hazelnut',
  'Peach',
  'Blueberry',
  'Citrus',
];

const SUGGESTED_ATTRIBUTES_TR = [
  'Bergamot',
  'Yasemin',
  'Bitter Çikolata',
  'Karamel',
  'Fındık',
  'Şeftali',
  'Yaban Mersini',
  'Narenciye',
];

export function CoffeeManagerModal({
  initialRoast,
  lang,
  t,
  onSave,
  onDelete,
  canDelete,
  onClose,
}: CoffeeManagerModalProps) {
  const isEdit = Boolean(initialRoast);
  const [name, setName] = useState(initialRoast?.name ?? '');
  const [process, setProcess] = useState(initialRoast?.process ?? 'Washed');
  const [varietal, setVarietal] = useState(initialRoast?.varietal ?? 'Heirloom');
  const [roastLevel, setRoastLevel] = useState(initialRoast?.roastLevel ?? 'Light Roast');
  const [roastDate, setRoastDate] = useState<string>(
    () => initialRoast?.roastDate ?? toIsoDateOffset(initialRoast?.restedDays ?? 7)
  );
  const computedRestedDays = getRestedDaysFromRoastDate(roastDate, initialRoast?.restedDays ?? 7);
  const [attributes, setAttributes] = useState<string[]>(() => {
    if (!initialRoast) return lang === 'tr' ? ['Çikolata', 'Karamel'] : ['Chocolate', 'Caramel'];
    return lang === 'tr' && initialRoast.tastingNotesTr?.length
      ? [...initialRoast.tastingNotesTr]
      : [...initialRoast.tastingNotes];
  });
  const [attrInput, setAttrInput] = useState('');
  const [photoUrl, setPhotoUrl] = useState(initialRoast?.photoUrl ?? DESIGN_ASSETS.beansCupping);
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const suggested = lang === 'tr' ? SUGGESTED_ATTRIBUTES_TR : SUGGESTED_ATTRIBUTES_EN;

  const handleAddAttribute = (raw?: string) => {
    const val = (raw ?? attrInput).trim();
    if (!val) return;
    if (!attributes.some((a) => a.toLowerCase() === val.toLowerCase())) {
      setAttributes((prev) => [...prev, val]);
    }
    if (!raw) setAttrInput('');
  };

  const handleRemoveAttribute = (note: string) => {
    setAttributes((prev) => prev.filter((item) => item !== note));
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
      setPhotoUrl(compressed);
      setError('');
    } catch {
      setError(
        lang === 'tr'
          ? 'Görsel sıkıştırılamadı veya çok büyük. Lütfen başka bir fotoğraf seçin.'
          : 'Could not compress image within size limits. Please choose another photo.'
      );
    }
  };

  const handleSubmit = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (confirmDelete && canDelete) return;
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError(lang === 'tr' ? 'Lütfen bir kahve adı girin.' : 'Please enter a coffee name.');
      return;
    }

    const safeProcess = process.trim() || 'Washed';
    const safeVarietal = varietal.trim() || 'Single Lot';
    const safeRoast = roastLevel.trim() || 'Light Roast';
    const safeDays = computedRestedDays;
    const finalNotes = attributes.length > 0 ? attributes : [lang === 'tr' ? 'Dengeli' : 'Balanced'];

    const matchedProcess = PROCESS_PRESETS.find(
      (p) => p.en.toLowerCase() === safeProcess.toLowerCase() || p.tr.toLowerCase() === safeProcess.toLowerCase()
    );
    const matchedRoast = ROAST_PRESETS.find(
      (r) => r.en.toLowerCase() === safeRoast.toLowerCase() || r.tr.toLowerCase() === safeRoast.toLowerCase()
    );

    const originNoteEn = `${matchedProcess ? matchedProcess.en : safeProcess}, ${safeVarietal}, ${matchedRoast ? matchedRoast.en : safeRoast}`;
    const originNoteTr = `${matchedProcess ? matchedProcess.tr : safeProcess}, ${safeVarietal}, ${matchedRoast ? matchedRoast.tr : safeRoast}`;

    const payload: RoastProfile = {
      id: initialRoast?.id || `roast_${Date.now()}`,
      name: trimmedName,
      originNote: originNoteEn,
      originNoteTr: originNoteTr,
      process: matchedProcess ? matchedProcess.en : safeProcess,
      varietal: safeVarietal,
      roastLevel: matchedRoast ? matchedRoast.en : safeRoast,
      roastDate: roastDate || undefined,
      restedDays: safeDays,
      ...localizedTastingNotes(lang, finalNotes, initialRoast),
      photoUrl: photoUrl || DESIGN_ASSETS.beansCupping,
    };

    onSave(payload, isEdit);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="coffeeManagerTitle"
      className="fixed inset-0 z-[65] flex items-end sm:items-center justify-center bg-primary/40 backdrop-blur-sm p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg max-h-[92dvh] overflow-y-auto bg-surface rounded-t-2xl sm:rounded-2xl shadow-xl p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-secondary font-semibold block">
              {t.coffeeStudioKicker}
            </span>
            <h3 id="coffeeManagerTitle" className="text-[19px] text-on-surface font-semibold">
              {isEdit ? t.editCoffeeTitle : t.addCoffeeTitle}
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

        <form className="flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
          {/* Photo Picker */}
          <div className="flex items-center gap-3.5 bg-surface-container-low rounded-xl p-3">
            <label
              htmlFor="coffeePhotoInput"
              className="w-16 h-16 rounded-xl bg-surface-container-high border border-dashed border-outline-variant flex items-center justify-center cursor-pointer overflow-hidden shrink-0"
            >
              <img
                src={photoUrl}
                alt="Coffee preview"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </label>
            <input
              id="coffeePhotoInput"
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handlePhotoUpload}
            />
            <div className="flex flex-col gap-1.5 min-w-0">
              <span className="text-[12px] font-semibold text-on-surface">{t.photoLabel}</span>
              <div className="flex items-center gap-1.5">
                {[DESIGN_ASSETS.beansCupping, DESIGN_ASSETS.kettlePour].map((preset, idx) => (
                  <button
                    key={preset}
                    type="button"
                    aria-label={`Coffee photo preset ${idx + 1}`}
                    onClick={() => setPhotoUrl(preset)}
                    className={`w-8 h-8 rounded-lg overflow-hidden border transition-colors ${
                      photoUrl === preset
                        ? 'border-secondary ring-2 ring-secondary/30'
                        : 'border-outline-variant'
                    }`}
                  >
                    <img
                      src={preset}
                      alt={`Preset ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Coffee Name */}
          <div className="flex flex-col gap-1">
            <label
              htmlFor="coffeeNameInput"
              className="font-mono text-[11px] uppercase tracking-[0.08em] text-on-surface-variant font-semibold"
            >
              {t.coffeeNameLabel}
            </label>
            <input
              id="coffeeNameInput"
              type="text"
              required
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError('');
              }}
              placeholder={lang === 'tr' ? 'örn. Guatemala Antigua, Etiyopya Guji' : 'e.g. Guatemala Antigua, Ethiopia Guji'}
              className="w-full h-10 px-3 rounded-lg bg-surface-container-low border border-outline-variant/60 text-on-surface text-[14px] focus:outline-none focus:border-primary"
            />
            {error && <span className="text-[12px] text-error font-medium">{error}</span>}
          </div>

          {/* Process Presets */}
          <div className="flex flex-col gap-1.5">
            <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-on-surface-variant font-semibold">
              {t.processLabel}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {PROCESS_PRESETS.map((p) => {
                const active =
                  process.toLowerCase() === p.en.toLowerCase() ||
                  process.toLowerCase() === p.tr.toLowerCase();
                return (
                  <button
                    key={p.en}
                    type="button"
                    onClick={() => setProcess(p.en)}
                    className={`px-3 py-1.5 rounded-full font-mono text-[11px] uppercase tracking-[0.06em] transition-colors ${
                      active
                        ? 'bg-primary text-on-primary font-semibold'
                        : 'bg-surface-container text-on-surface-variant hover:text-on-surface font-medium'
                    }`}
                  >
                    {lang === 'tr' ? p.tr : p.en}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Varietal, Roast Level, Rested Days */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="flex flex-col gap-1">
              <label
                htmlFor="coffeeVarietalInput"
                className="font-mono text-[11px] uppercase tracking-[0.08em] text-on-surface-variant font-semibold"
              >
                {t.varietalLabel}
              </label>
              <input
                id="coffeeVarietalInput"
                type="text"
                value={varietal}
                onChange={(e) => setVarietal(e.target.value)}
                placeholder="Bourbon, SL28..."
                className="w-full h-10 px-3 rounded-lg bg-surface-container-low border border-outline-variant/60 text-on-surface text-[13px] focus:outline-none focus:border-primary"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label
                htmlFor="coffeeRoastSelect"
                className="font-mono text-[11px] uppercase tracking-[0.08em] text-on-surface-variant font-semibold"
              >
                {t.roastLevelLabel}
              </label>
              <select
                id="coffeeRoastSelect"
                value={roastLevel}
                onChange={(e) => setRoastLevel(e.target.value)}
                className="w-full h-10 px-2.5 rounded-lg bg-surface-container-low border border-outline-variant/60 text-on-surface text-[13px] focus:outline-none focus:border-primary"
              >
                {ROAST_PRESETS.map((r) => (
                  <option key={r.en} value={r.en}>
                    {lang === 'tr' ? r.tr : r.en}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <label
                htmlFor="coffeeRoastDateInput"
                className="font-mono text-[11px] uppercase tracking-[0.08em] text-on-surface-variant font-semibold"
              >
                {t.roastDateLabel}
              </label>
              <input
                id="coffeeRoastDateInput"
                type="date"
                max={toIsoDateOffset(0)}
                value={roastDate}
                onChange={(e) => setRoastDate(e.target.value)}
                className="w-full h-10 px-2.5 rounded-lg bg-surface-container-low border border-outline-variant/60 text-on-surface font-mono text-[12px] tabular-nums focus:outline-none focus:border-primary"
              />
              <span className="text-[11px] text-secondary font-medium">
                {t.restedDays(computedRestedDays)}
              </span>
            </div>
          </div>

          {/* Interactive Tasting Attributes / Features Editor (Add & Remove) */}
          <div className="flex flex-col gap-2 bg-surface-container-low rounded-xl p-3.5">
            <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-on-surface-variant font-semibold">
              {t.tastingAttributesLabel}
            </span>

            {/* Current Active Tags with Remove '×' */}
            <div className="flex flex-wrap gap-1.5" data-testid="coffee-attributes-list">
              {attributes.map((note) => (
                <span
                  key={note}
                  className="inline-flex items-center gap-1 pl-2.5 pr-1.5 py-1 rounded-full bg-primary text-on-primary font-mono text-[11px] font-medium"
                >
                  <span>{note}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${note}`}
                    onClick={() => handleRemoveAttribute(note)}
                    className="w-4 h-4 rounded-full hover:bg-white/20 flex items-center justify-center"
                  >
                    <Icon name="close" size={11} />
                  </button>
                </span>
              ))}
            </div>

            {/* Add Custom Attribute Input */}
            <div className="flex items-center gap-2 mt-1">
              <input
                id="coffeeAttributeInput"
                aria-label={t.tastingAttributesLabel}
                type="text"
                value={attrInput}
                onChange={(e) => setAttrInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddAttribute();
                  }
                }}
                placeholder={t.addAttributePlaceholder}
                className="flex-1 h-9 px-3 rounded-lg bg-surface border border-outline-variant/60 text-on-surface text-[13px] focus:outline-none focus:border-primary"
              />
              <button
                type="button"
                onClick={() => handleAddAttribute()}
                className="h-9 px-3.5 rounded-lg bg-secondary text-on-secondary font-mono text-[11px] uppercase tracking-[0.08em] font-semibold hover:opacity-90 shrink-0"
              >
                + {t.addAttributeBtn}
              </button>
            </div>

            {/* Quick-Add Preset Chips */}
            <div className="flex flex-wrap gap-1.5 pt-1">
              {suggested
                .filter((s) => !attributes.some((a) => a.toLowerCase() === s.toLowerCase()))
                .slice(0, 6)
                .map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => handleAddAttribute(s)}
                    className="px-2.5 py-1 rounded-full bg-surface-container hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface font-mono text-[10px] font-medium transition-colors"
                  >
                    + {s}
                  </button>
                ))}
            </div>
          </div>

          {/* Actions */}
          {confirmDelete && initialRoast && canDelete && onDelete ? (
            <div className="flex items-center gap-2 pt-1 text-sm font-semibold">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="h-11 flex-1 rounded-xl bg-surface-container"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  onDelete(initialRoast.id);
                  onClose();
                }}
                className="h-11 flex-1 rounded-xl bg-error-container text-on-error-container"
              >
                {t.deleteCoffeeConfirm}
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 pt-1">
              {isEdit && initialRoast && canDelete && onDelete && (
                <button
                  type="button"
                  aria-label={`${t.deleteCoffeeBtn} ${initialRoast.name}`}
                  onClick={() => setConfirmDelete(true)}
                  className="h-11 px-3.5 rounded-xl bg-error-container text-on-error-container font-medium text-[13px] flex items-center gap-1.5 hover:opacity-90 shrink-0"
                >
                  <Icon name="delete_outline" size={16} />
                  <span>{t.deleteCoffeeBtn}</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="flex-1 h-11 rounded-xl bg-surface-container text-on-surface text-[14px] font-medium hover:bg-surface-container-high transition-colors"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                className="flex-[2] h-11 rounded-xl bg-primary text-on-primary text-[14px] font-semibold hover:opacity-90 transition-opacity"
              >
                {t.saveCoffeeBtn}
              </button>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
