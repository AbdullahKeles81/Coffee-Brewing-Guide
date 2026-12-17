import { useMemo, useState } from 'react';
import type { Translations } from '../i18n/translations.ts';
import { localizeProcess, localizeRoastLevel } from '../lib/baristaGuides.ts';
import type { BrewLogEntry, Language, RoastProfile } from '../types/brew.ts';
import { CoffeeFreshness, CoffeeNotes } from './CoffeeDetails.tsx';
import { CoffeeManagerModal } from './CoffeeManagerModal.tsx';
import { Icon } from './Icon.tsx';

interface CoffeesViewProps {
  lang: Language;
  t: Translations;
  roasts: RoastProfile[];
  logs: BrewLogEntry[];
  activeRoastId: string;
  onSelectRoast: (id: string) => void;
  onSaveRoast: (roast: RoastProfile, isEdit: boolean) => void;
  onDeleteRoast: (id: string) => void;
  onBackToBrew: () => void;
}

function coffeeKey(name: string) {
  return name.trim().toLowerCase();
}

function summarizeBrews(logs: BrewLogEntry[]) {
  const stats = new Map<string, { count: number; scoreSum: number; latest: BrewLogEntry }>();
  for (const log of logs) {
    const key = coffeeKey(log.coffeeName);
    const row = stats.get(key) ?? { count: 0, scoreSum: 0, latest: log };
    row.count++;
    row.scoreSum += log.score;
    // Legacy entries without a date keep their newest-first list order.
    if (Date.parse(log.brewedAt ?? '') > Date.parse(row.latest.brewedAt ?? '')) row.latest = log;
    stats.set(key, row);
  }
  return stats;
}

function searchKey(value: string) {
  return value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ı/g, 'i');
}

const caption = 'font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-on-surface-variant';
const iconButton = 'grid size-9 place-items-center rounded-full text-on-surface-variant hover:bg-surface-container-high';

export function CoffeesView({
  lang, t, roasts, logs, activeRoastId, onSelectRoast, onSaveRoast, onDeleteRoast, onBackToBrew,
}: CoffeesViewProps) {
  const [query, setQuery] = useState('');
  const [process, setProcess] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [editor, setEditor] = useState<RoastProfile | 'new' | null>(null);
  const stats = useMemo(() => summarizeBrews(logs), [logs]);
  const active = roasts.find(roast => roast.id === activeRoastId);
  const processLabel = (value: string) => localizeProcess(value.trim(), lang);
  const processes = new Map(roasts.map(roast => [processLabel(roast.process), roast.process]));
  const selectedProcess = processes.has(processLabel(process)) ? processLabel(process) : '';
  let topName = '—';
  let topCount = 0;
  for (const roast of roasts) {
    const count = stats.get(coffeeKey(roast.name))?.count ?? 0;
    if (count > topCount) {
      topName = roast.name;
      topCount = count;
    }
  }

  const term = searchKey(query.trim());
  const filtered = roasts.filter(roast => {
    if (selectedProcess && processLabel(roast.process) !== selectedProcess) return false;
    return !term || [
      roast.name, roast.varietal, roast.originNote, roast.originNoteTr,
      ...roast.tastingNotes, ...(roast.tastingNotesTr ?? []),
    ].some(value => value && searchKey(value).includes(term));
  });

  function resetFilters() {
    setQuery('');
    setProcess('');
    setConfirmDeleteId(null);
  }

  function openEditor(roast: RoastProfile | 'new') {
    setConfirmDeleteId(null);
    setEditor(roast);
  }

  return (
    <div className="px-4 sm:px-6 pt-5 pb-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-secondary">{t.coffeeStudioKicker}</p>
          <h2 className="text-[26px] sm:text-[32px] font-semibold tracking-tight">{t.myCoffeesLabel}</h2>
        </div>
        <div className="flex items-center gap-2 text-xs font-semibold">
          <button type="button" onClick={onBackToBrew} className="rounded-full bg-surface-container px-3 py-2.5 hover:bg-surface-container-high">
            ← {t.navBrew}
          </button>
          <button type="button" onClick={() => openEditor('new')} className="rounded-full bg-primary px-4 py-2.5 text-on-primary shadow-sm hover:opacity-90">
            + {t.newCoffeeBtn}
          </button>
        </div>
      </div>

      <dl className="mb-5 grid grid-cols-3 gap-2 sm:gap-3">
        {[[t.totalCoffees, roasts.length], [t.activeBean, active?.name ?? '—'], [t.topBrewedBean, topName]].map(([label, value]) => (
          <div key={label} className="min-w-0 rounded-xl bg-surface-container p-3 sm:p-4">
            <dt className={caption}>{label}</dt>
            <dd title={String(value)} className="mt-1 line-clamp-2 h-10 wrap-anywhere text-sm font-semibold sm:h-14 sm:text-lg">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <label className="flex min-w-0 flex-1 basis-80 items-center gap-2 rounded-xl border border-outline-variant/50 bg-surface-container-low px-3 text-on-surface-variant focus-within:ring-2 focus-within:ring-secondary">
          <Icon name="search" size={18} />
          <input
            type="search"
            aria-label={t.searchCoffees}
            placeholder={t.searchCoffees}
            value={query}
            onChange={event => {
              setQuery(event.target.value);
              setConfirmDeleteId(null);
            }}
            className="h-11 min-w-0 flex-1 bg-transparent text-sm outline-none"
          />
        </label>
        <div role="group" aria-label={t.processLabel} className="flex flex-wrap gap-2">
          {['', ...processes.keys()].map(value => (
            <button
              key={value}
              type="button"
              aria-pressed={selectedProcess === value}
              onClick={() => {
                setProcess(processes.get(value) ?? '');
                setConfirmDeleteId(null);
              }}
              className={`rounded-full px-3 py-2 text-xs font-medium transition-colors ${selectedProcess === value
                ? 'bg-primary text-on-primary' : 'bg-surface-container hover:bg-surface-container-high'}`}
            >
              {value || t.allProcesses}
            </button>
          ))}
        </div>
      </div>

      {!filtered.length && (
        <div className="rounded-xl bg-surface-container-low px-4 py-12 text-center text-sm">
          <p>{t.noCoffeesFound}</p>
          <button type="button" onClick={resetFilters} className="mt-3 rounded-full bg-surface-container-high px-4 py-2 font-semibold">
            {t.resetCoffeeFilters}
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map(roast => {
          const selected = roast.id === activeRoastId;
          const row = stats.get(coffeeKey(roast.name));
          const origin = lang === 'tr' && roast.originNoteTr ? roast.originNoteTr : roast.originNote;
          const details = [processLabel(roast.process), roast.varietal, localizeRoastLevel(roast.roastLevel, lang)];
          // The editor and sample data already summarize these fields as three comma-separated parts.
          const extraDetails = origin.split(',').length >= 3 && searchKey(origin).includes(searchKey(details[0]))
            ? [] : details.filter(field => !searchKey(origin).includes(searchKey(field)));
          return (
            <article
              key={roast.id}
              aria-label={roast.name}
              className={`flex min-w-0 flex-col gap-3 rounded-2xl border bg-surface-container-low p-4 shadow-sm transition-colors ${selected
                ? 'border-secondary ring-1 ring-secondary' : 'border-outline-variant/40'}`}
            >
              <div className="flex items-start gap-3">
                <div className="relative shrink-0">
                  <img src={roast.photoUrl} alt="" referrerPolicy="no-referrer" className="size-20 rounded-xl object-cover shadow-sm" />
                  {selected && (
                    <span className="absolute inset-x-1 bottom-1 rounded-full bg-primary py-1 text-center font-mono text-[10px] font-semibold text-on-primary">
                      {t.activeCoffeeBadge}
                    </span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="wrap-anywhere text-lg font-semibold leading-snug tracking-tight">{roast.name}</h3>
                  <p className="mt-1 wrap-anywhere text-xs leading-relaxed text-on-surface-variant">
                    {[origin, ...extraDetails].filter(Boolean).join(' · ')}
                  </p>
                </div>
              </div>
              <CoffeeNotes roast={roast} lang={lang} />
              <div className="mt-auto flex flex-wrap items-center justify-between gap-1">
                <CoffeeFreshness roast={roast} t={t} />
                <div className="flex items-center">
                  <button type="button" className={iconButton} aria-label={`${t.editCoffeeBtn} ${roast.name}`} onClick={() => openEditor(roast)}>
                    <Icon name="edit" size={16} />
                  </button>
                  {roasts.length > 1 && (confirmDeleteId === roast.id ? (
                    <div className="flex items-center rounded-full bg-error/10">
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteRoast(roast.id);
                          setConfirmDeleteId(null);
                        }}
                        className="pl-3 text-xs font-semibold text-error hover:underline"
                      >
                        {t.deleteCoffeeConfirm}
                      </button>
                      <button type="button" className={iconButton} aria-label={t.cancel} onClick={() => setConfirmDeleteId(null)}>
                        <Icon name="close" size={15} />
                      </button>
                    </div>
                  ) : (
                    <button type="button" className={iconButton} aria-label={`${t.deleteCoffeeBtn} ${roast.name}`} onClick={() => setConfirmDeleteId(roast.id)}>
                      <Icon name="delete_outline" size={16} />
                    </button>
                  ))}
                </div>
              </div>
              <dl className="grid grid-cols-[1fr_1fr_1.5fr] gap-2 border-t border-outline-variant/40 pt-3 text-sm font-semibold tabular-nums">
                <div><dt className={caption}>{t.coffeeBrewCount}</dt><dd>{row?.count ?? 0}</dd></div>
                <div><dt className={caption}>{t.avgScore}</dt><dd>{row ? (row.scoreSum / row.count).toFixed(1) : '—'}</dd></div>
                <div><dt className={caption}>{t.lastBrewMethod}</dt><dd className="wrap-anywhere">{row?.latest.methodLabel ?? '—'}</dd></div>
              </dl>
              <div className="flex items-stretch gap-2 text-xs font-semibold">
                <button
                  type="button"
                  aria-pressed={selected}
                  disabled={selected}
                  onClick={() => onSelectRoast(roast.id)}
                  className="flex-1 rounded-xl bg-surface-container-high px-2 py-3 hover:bg-surface-container-highest disabled:bg-secondary/10 disabled:text-secondary"
                >
                  {selected ? `${t.activeCoffeeBadge} ✓` : t.setActiveCoffee}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSelectRoast(roast.id);
                    onBackToBrew();
                  }}
                  className="flex-[1.5] rounded-xl bg-primary px-2 py-3 text-on-primary hover:opacity-90"
                >
                  {t.brewWithThis} →
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {editor && (
        <CoffeeManagerModal
          initialRoast={editor === 'new' ? null : editor}
          lang={lang}
          t={t}
          onSave={(roast, isEdit) => {
            onSaveRoast(roast, isEdit);
            resetFilters();
          }}
          onDelete={onDeleteRoast}
          canDelete={roasts.length > 1}
          onClose={() => setEditor(null)}
        />
      )}
    </div>
  );
}
