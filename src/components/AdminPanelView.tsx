import React, { useState } from 'react';
import { Icon } from './Icon.tsx';
import type { BrewTip, Language, TipPlacement } from '../types/brew.ts';
import type { Translations } from '../i18n/translations.ts';

interface AdminPanelViewProps {
  tips: BrewTip[];
  lang: Language;
  t: Translations;
  onSaveTip: (tip: BrewTip, isEdit: boolean) => void;
  onToggleTip: (id: string) => void;
  onDeleteTip: (id: string) => void;
  onResetTips: () => void;
}

const PLACEMENTS: TipPlacement[] = [
  'calculator_advice',
  'home_flow',
  'recipes_curator',
  'recipes_taste',
  'custom',
];

export function AdminPanelView({
  tips,
  lang,
  t,
  onSaveTip,
  onToggleTip,
  onDeleteTip,
  onResetTips,
}: AdminPanelViewProps) {
  const [filterPlacement, setFilterPlacement] = useState<'all' | TipPlacement>('all');
  const [editingTip, setEditingTip] = useState<BrewTip | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);

  // Modal Form State
  const [formPlacement, setFormPlacement] = useState<TipPlacement>('calculator_advice');
  const [formTitleTr, setFormTitleTr] = useState('');
  const [formTitleEn, setFormTitleEn] = useState('');
  const [formBodyTr, setFormBodyTr] = useState('');
  const [formBodyEn, setFormBodyEn] = useState('');
  const [formEnabled, setFormEnabled] = useState(true);
  const [formError, setFormError] = useState('');

  const filteredTips = tips.filter(
    (tip) => filterPlacement === 'all' || tip.placement === filterPlacement
  );

  const openEdit = (tip: BrewTip) => {
    setEditingTip(tip);
    setFormPlacement(tip.placement);
    setFormTitleTr(tip.titleTr);
    setFormTitleEn(tip.titleEn);
    setFormBodyTr(tip.bodyTr);
    setFormBodyEn(tip.bodyEn);
    setFormEnabled(tip.enabled);
    setFormError('');
    setModalOpen(true);
  };

  const openCreate = () => {
    setEditingTip(null);
    setFormPlacement(filterPlacement === 'all' ? 'custom' : filterPlacement);
    setFormTitleTr('');
    setFormTitleEn('');
    setFormBodyTr('');
    setFormBodyEn('');
    setFormEnabled(true);
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trBody = formBodyTr.trim();
    const enBody = formBodyEn.trim();
    if (!trBody && !enBody) {
      setFormError(
        lang === 'tr'
          ? 'Lütfen en az bir dilde ipucu içeriği girin.'
          : 'Please enter tip content in at least one language.'
      );
      return;
    }

    const trTitle = formTitleTr.trim() || formTitleEn.trim() || 'Barista Notu';
    const enTitle = formTitleEn.trim() || formTitleTr.trim() || 'Barista Note';

    const payload: BrewTip = {
      id: editingTip?.id || `tip_${Date.now()}`,
      placement: formPlacement,
      titleTr: trTitle,
      titleEn: enTitle,
      bodyTr: trBody || enBody,
      bodyEn: enBody || trBody,
      enabled: formEnabled,
      isBuiltIn: editingTip?.isBuiltIn ?? false,
      updatedAt: new Date().toISOString().slice(0, 10),
    };

    onSaveTip(payload, Boolean(editingTip));
    setModalOpen(false);
    setEditingTip(null);
    setSavedBanner(true);
    window.setTimeout(() => setSavedBanner(false), 2400);
  };

  return (
    <div className="flex flex-col w-full px-4 sm:px-6 pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-5 pb-3">
        <div>
          <div className="flex items-center gap-1.5 text-secondary mb-1">
            <Icon name="admin_panel" size={16} />
            <span className="font-mono text-[11px] uppercase tracking-[0.12em] font-semibold">
              {t.adminKicker}
            </span>
          </div>
          <h2 className="text-[26px] sm:text-[32px] leading-[34px] sm:leading-[40px] text-on-surface font-semibold tracking-tight">
            {t.adminTitle}
          </h2>
          <p className="text-[13px] text-on-surface-variant mt-1 max-w-2xl leading-relaxed">
            {t.adminSubtitle}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onResetTips}
            className="h-10 px-3.5 rounded-full bg-surface-container hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface font-mono text-[11px] uppercase tracking-[0.06em] font-semibold flex items-center gap-1.5 transition-colors"
          >
            <Icon name="restart_alt" size={15} />
            <span>{t.adminResetTips}</span>
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="h-10 px-4 rounded-full bg-primary text-on-primary font-mono text-[11px] uppercase tracking-[0.08em] font-semibold flex items-center gap-1.5 hover:opacity-90 active:scale-95 transition-all shadow-sm"
          >
            <Icon name="add" size={16} />
            <span>{t.adminAddTip}</span>
          </button>
        </div>
      </div>

      {/* Live Saved Feedback */}
      {savedBanner && (
        <div
          role="status"
          className="mb-3 px-4 py-2.5 rounded-xl bg-secondary-fixed text-on-secondary-fixed font-mono text-[12px] font-semibold flex items-center gap-2"
        >
          <Icon name="check_circle" size={16} />
          <span>{t.adminSavedToast}</span>
        </div>
      )}

      {/* Placement Filter Bar */}
      <div
        role="tablist"
        aria-label="Filter tips by placement"
        className="flex items-center gap-2 overflow-x-auto py-2 -mx-4 px-4 sm:mx-0 sm:px-0 no-scrollbar"
      >
        <button
          type="button"
          role="tab"
          aria-selected={filterPlacement === 'all'}
          onClick={() => setFilterPlacement('all')}
          className={`shrink-0 px-4 py-2 rounded-full font-mono text-[11px] uppercase tracking-[0.08em] transition-colors whitespace-nowrap ${
            filterPlacement === 'all'
              ? 'bg-primary text-on-primary font-semibold shadow-sm'
              : 'bg-surface-container text-on-surface-variant hover:text-on-surface font-medium'
          }`}
        >
          {t.adminAllPlacements} ({tips.length})
        </button>
        {PLACEMENTS.map((p) => {
          const active = filterPlacement === p;
          return (
            <button
              key={p}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilterPlacement(p)}
              className={`shrink-0 px-4 py-2 rounded-full font-mono text-[11px] uppercase tracking-[0.06em] transition-colors whitespace-nowrap ${
                active
                  ? 'bg-primary text-on-primary font-semibold shadow-sm'
                  : 'bg-surface-container text-on-surface-variant hover:text-on-surface font-medium'
              }`}
            >
              {t.adminPlacementLabels[p]}
            </button>
          );
        })}
      </div>

      {/* Tips Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-4" data-testid="admin-tips-list">
        {filteredTips.map((tip) => (
          <article
            key={tip.id}
            className={`rounded-xl p-5 shadow-sm flex flex-col justify-between gap-4 border transition-colors ${
              tip.enabled
                ? 'bg-surface-container-low border-outline-variant/30'
                : 'bg-surface-container-low/50 border-dashed border-outline-variant opacity-75'
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className="px-2.5 py-0.5 rounded-full bg-surface-container-high text-secondary font-mono text-[10px] uppercase tracking-[0.08em] font-semibold">
                  {t.adminPlacementLabels[tip.placement] || tip.placement}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label={
                      tip.enabled
                        ? `Hide ${tip.titleTr}`
                        : `Show ${tip.titleTr}`
                    }
                    onClick={() => onToggleTip(tip.id)}
                    className={`px-2.5 py-1 rounded-full font-mono text-[10px] uppercase tracking-[0.06em] font-semibold flex items-center gap-1 transition-colors ${
                      tip.enabled
                        ? 'bg-secondary-fixed text-on-secondary-fixed'
                        : 'bg-surface-container-highest text-on-surface-variant'
                    }`}
                  >
                    <Icon name={tip.enabled ? 'visibility' : 'visibility_off'} size={13} />
                    <span>{tip.enabled ? t.adminVisibleLabel : t.adminHiddenLabel}</span>
                  </button>
                </div>
              </div>

              {/* Bilingual Preview Stack */}
              <div className="flex flex-col gap-3">
                <div className="bg-surface rounded-lg p-3">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-secondary font-semibold">
                      TR · {tip.titleTr}
                    </span>
                  </div>
                  <p className="text-[13px] text-on-surface leading-relaxed">{tip.bodyTr}</p>
                </div>

                <div className="bg-surface-container/60 rounded-lg p-3">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-on-surface-variant font-semibold">
                      EN · {tip.titleEn}
                    </span>
                  </div>
                  <p className="text-[12px] text-on-surface-variant leading-relaxed">
                    {tip.bodyEn}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1 border-t border-outline-variant/30">
              <span className="font-mono text-[10px] text-outline uppercase">
                {tip.updatedAt}
              </span>
              <div className="flex items-center gap-1.5">
                {!tip.isBuiltIn && (
                  <button
                    type="button"
                    aria-label={`Delete ${tip.titleTr}`}
                    onClick={() => onDeleteTip(tip.id)}
                    className="h-9 px-3 rounded-lg bg-surface-container hover:bg-error-container hover:text-on-error-container text-on-surface-variant font-mono text-[11px] uppercase tracking-[0.06em] font-semibold flex items-center gap-1 transition-colors"
                  >
                    <Icon name="delete_outline" size={14} />
                    <span>{t.deleteEntry}</span>
                  </button>
                )}
                <button
                  type="button"
                  aria-label={`Edit ${tip.titleEn}`}
                  onClick={() => openEdit(tip)}
                  className="h-9 px-3.5 rounded-lg bg-primary text-on-primary font-mono text-[11px] uppercase tracking-[0.08em] font-semibold flex items-center gap-1.5 hover:opacity-90 transition-opacity"
                >
                  <Icon name="edit" size={14} />
                  <span>{t.editCoffeeBtn}</span>
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>

      {/* Create / Edit Tip Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="adminTipModalTitle"
          className="fixed inset-0 z-[65] flex items-end sm:items-center justify-center bg-primary/40 backdrop-blur-sm p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
        >
          <div className="w-full max-w-lg max-h-[92dvh] overflow-y-auto bg-surface rounded-t-2xl sm:rounded-2xl shadow-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-secondary font-semibold block">
                  {t.adminKicker}
                </span>
                <h3 id="adminTipModalTitle" className="text-[19px] text-on-surface font-semibold">
                  {editingTip ? t.adminEditTip : t.adminCreateTip}
                </h3>
              </div>
              <button
                type="button"
                aria-label={t.closeLabel}
                onClick={() => setModalOpen(false)}
                className="w-9 h-9 rounded-full bg-surface-container flex items-center justify-center text-on-surface-variant hover:text-on-surface"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            <form className="flex flex-col gap-3.5" onSubmit={handleSubmit} noValidate>
              {/* Placement */}
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="adminPlacementSelect"
                  className="font-mono text-[11px] uppercase tracking-[0.08em] text-on-surface-variant font-semibold"
                >
                  {t.adminPlacementLabel}
                </label>
                <select
                  id="adminPlacementSelect"
                  value={formPlacement}
                  disabled={Boolean(editingTip?.isBuiltIn)}
                  onChange={(e) => setFormPlacement(e.target.value as TipPlacement)}
                  className="w-full h-10 px-3 rounded-lg bg-surface-container-low border border-outline-variant/60 text-on-surface text-[13px] focus:outline-none focus:border-primary disabled:opacity-60"
                >
                  {PLACEMENTS.map((p) => (
                    <option key={p} value={p}>
                      {t.adminPlacementLabels[p]}
                    </option>
                  ))}
                </select>
              </div>

              {/* Turkish Title & Body */}
              <div className="flex flex-col gap-2 bg-surface-container-low rounded-xl p-3.5">
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="adminTitleTrInput"
                    className="font-mono text-[11px] uppercase tracking-[0.08em] text-secondary font-semibold"
                  >
                    {t.adminTitleTr}
                  </label>
                  <input
                    id="adminTitleTrInput"
                    type="text"
                    value={formTitleTr}
                    onChange={(e) => setFormTitleTr(e.target.value)}
                    placeholder="örn. Barista Notu"
                    className="w-full h-9 px-3 rounded-lg bg-surface border border-outline-variant/60 text-on-surface text-[13px] focus:outline-none focus:border-primary"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="adminBodyTrInput"
                    className="font-mono text-[11px] uppercase tracking-[0.08em] text-secondary font-semibold"
                  >
                    {t.adminBodyTr}
                  </label>
                  <textarea
                    id="adminBodyTrInput"
                    rows={3}
                    value={formBodyTr}
                    onChange={(e) => {
                      setFormBodyTr(e.target.value);
                      if (formError) setFormError('');
                    }}
                    placeholder="Türkçe ipucu metnini buraya yazın..."
                    className="w-full p-2.5 rounded-lg bg-surface border border-outline-variant/60 text-on-surface text-[13px] focus:outline-none focus:border-primary"
                  />
                </div>
              </div>

              {/* English Title & Body */}
              <div className="flex flex-col gap-2 bg-surface-container-low rounded-xl p-3.5">
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="adminTitleEnInput"
                    className="font-mono text-[11px] uppercase tracking-[0.08em] text-on-surface-variant font-semibold"
                  >
                    {t.adminTitleEn}
                  </label>
                  <input
                    id="adminTitleEnInput"
                    type="text"
                    value={formTitleEn}
                    onChange={(e) => setFormTitleEn(e.target.value)}
                    placeholder="e.g. Barista Note"
                    className="w-full h-9 px-3 rounded-lg bg-surface border border-outline-variant/60 text-on-surface text-[13px] focus:outline-none focus:border-primary"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="adminBodyEnInput"
                    className="font-mono text-[11px] uppercase tracking-[0.08em] text-on-surface-variant font-semibold"
                  >
                    {t.adminBodyEn}
                  </label>
                  <textarea
                    id="adminBodyEnInput"
                    rows={3}
                    value={formBodyEn}
                    onChange={(e) => {
                      setFormBodyEn(e.target.value);
                      if (formError) setFormError('');
                    }}
                    placeholder="Write English tip content here..."
                    className="w-full p-2.5 rounded-lg bg-surface border border-outline-variant/60 text-on-surface text-[13px] focus:outline-none focus:border-primary"
                  />
                </div>
              </div>

              {formError && <span className="text-[12px] text-error font-medium">{formError}</span>}

              {/* Enabled Checkbox */}
              <label className="flex items-center gap-2.5 px-1 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={formEnabled}
                  onChange={(e) => setFormEnabled(e.target.checked)}
                  className="w-4 h-4 accent-secondary rounded"
                />
                <span className="text-[13px] font-medium text-on-surface">
                  {formEnabled ? t.adminVisibleLabel : t.adminHiddenLabel}
                </span>
              </label>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="flex-1 h-11 rounded-xl bg-surface-container text-on-surface text-[14px] font-medium hover:bg-surface-container-high"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  className="flex-[2] h-11 rounded-xl bg-primary text-on-primary text-[14px] font-semibold hover:opacity-90"
                >
                  {t.adminSaveTip}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
