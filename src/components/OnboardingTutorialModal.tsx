import { useEffect, useRef, useState } from 'react';
import { RECIPE_LIMIT, TUTORIAL_BONUS_RECIPES, TUTORIAL_STEPS } from '../data/tutorialData.ts';
import { TRANSLATIONS } from '../i18n/translations.ts';
import { getLocalizedRecipeFields } from '../lib/baristaGuides.ts';
import type { Language, Recipe, TabId } from '../types/brew.ts';
import { Icon } from './Icon.tsx';

interface Props {
  lang: Language;
  onChangeLang: (lang: Language) => void;
  recipes: Recipe[];
  onAddRecipe: (recipe: Recipe) => void;
  onClose: () => void;
  onNavigate?: (tab: TabId) => void;
}

function recipeSamples(recipes: Recipe[]) {
  const samples: Recipe[] = [];
  const extra: Recipe[] = [];
  for (const recipe of recipes) {
    // The bonus cards already show saved recipes with their added status.
    if (TUTORIAL_BONUS_RECIPES.some(bonus => bonus.id === recipe.id)) continue;
    if (samples.some(sample => sample.method === recipe.method)) extra.push(recipe);
    else samples.push(recipe);
    if (samples.length === 4) break;
  }
  return samples.concat(extra).slice(0, 4);
}

function TutorialRecipes({ lang, recipes, onAddRecipe }: Pick<Props, 'lang' | 'recipes' | 'onAddRecipe'>) {
  const t = TRANSLATIONS[lang].tutorial;
  const samples = recipeSamples(recipes);
  const full = recipes.length >= RECIPE_LIMIT;

  function card(recipe: Recipe, bonus: boolean) {
    const fields = getLocalizedRecipeFields(recipe, lang);
    const added = recipes.some(item => item.id === recipe.id);
    return (
      <article key={recipe.id} className="flex flex-col gap-2 rounded-xl border border-outline-variant/60 bg-surface-container-lowest p-3">
        <h4 className="font-semibold text-sm">{fields.title}</h4>
        <p className="font-mono text-xs text-secondary font-semibold">
          {recipe.ratio} · {recipe.dose} · {recipe.time}
        </p>
        <p className="text-xs leading-relaxed text-on-surface-variant">{fields.desc}</p>
        {bonus && (
          <>
            <p className="mt-auto text-xs font-medium">{fields.temp} · {fields.grind}</p>
            <button type="button" disabled={added || full} onClick={() => onAddRecipe(recipe)}
              className="rounded-lg bg-secondary py-2.5 text-sm font-semibold text-on-secondary hover:opacity-90 disabled:bg-surface-container disabled:text-on-surface-variant">
              {added ? t.added : t.add}
            </button>
          </>
        )}
      </article>
    );
  }

  return (
    <>
      {samples.length > 0 && (
        <section>
          <h3 className="font-semibold mb-2">{t.library}</h3>
          <div className="grid sm:grid-cols-2 gap-2">{samples.map(recipe => card(recipe, false))}</div>
        </section>
      )}
      <section>
        <h3 className="font-semibold mb-2">{t.bonus}</h3>
        {full && <p className="mb-2 text-sm text-secondary">{t.full}</p>}
        <div className="grid sm:grid-cols-2 gap-2">{TUTORIAL_BONUS_RECIPES.map(recipe => card(recipe, true))}</div>
      </section>
    </>
  );
}

export function OnboardingTutorialModal({ lang, onChangeLang, recipes, onAddRecipe, onClose, onNavigate }: Props) {
  const t = TRANSLATIONS[lang].tutorial;
  const [index, setIndex] = useState(0);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const step = TUTORIAL_STEPS[index];
  const { shortcut } = step;
  const topic = step[lang];
  const otherLanguage = lang === 'en' ? 'tr' : 'en';
  const total = TUTORIAL_STEPS.length;
  const last = index === total - 1;

  useEffect(() => {
    const dialog = dialogRef.current!;
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.open = true;
    return () => dialog.close?.();
  }, []);

  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    // Without native showModal(), outside clicks can also land behind the backdrop.
    const outside = (event: MouseEvent) => {
      if (event.target instanceof Node && !panelRef.current?.contains(event.target)) onClose();
    };
    document.addEventListener('click', outside, true);
    window.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('click', outside, true);
      window.removeEventListener('keydown', escape);
    };
  }, [onClose]);

  useEffect(() => {
    dialogRef.current?.querySelector('[aria-current="step"]')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [index, lang]);

  return (
    <dialog ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="tutorial-title" lang={lang}
      onCancel={onClose}
      className="fixed inset-0 z-[75] m-0 h-dvh w-full max-h-none max-w-none bg-transparent text-on-surface backdrop:bg-primary/45 backdrop:backdrop-blur-sm open:flex items-end sm:items-center justify-center sm:p-4">
      <div ref={panelRef} className="flex flex-col w-full max-w-xl max-h-[95dvh] bg-surface rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden">
        <header className="px-4 pt-3 sm:px-6 shrink-0">
          <div className="flex items-center gap-2 sm:gap-3">
            <span className="font-mono text-xs font-semibold tracking-wider uppercase text-secondary">{t.kicker}</span>
            <span aria-live="polite" className="whitespace-nowrap font-mono text-sm tabular-nums">
              {index + 1} / {total}<span className="sr-only"> {topic.title}</span>
            </span>
            <button type="button" lang={otherLanguage} onClick={() => onChangeLang(otherLanguage)}
              className="ml-auto text-xs font-semibold py-2 px-1 underline underline-offset-4">{t.switchLanguage}</button>
            <button type="button" aria-label={t.closeAria} onClick={onClose}
              className="grid place-items-center size-10 rounded-full hover:bg-surface-container"><Icon name="close" /></button>
          </div>
          <div className="mt-2 h-1 rounded-full bg-surface-container-high">
            <div className="h-full rounded-full bg-secondary motion-safe:transition-[width]" style={{ width: ((index + 1) / total) * 100 + '%' }} />
          </div>
          <nav aria-label={t.topics} className="flex gap-1.5 overflow-x-auto py-3 no-scrollbar">
            {TUTORIAL_STEPS.map((item, i) => (
              <button type="button" key={item.icon} onClick={() => setIndex(i)} title={item[lang].title}
                aria-current={index === i ? 'step' : undefined}
                className="shrink-0 rounded-full px-3 py-2 font-medium text-xs bg-surface-container text-on-surface-variant hover:bg-surface-container-high aria-[current=step]:bg-primary aria-[current=step]:text-on-primary">
                {i + 1} · {item[lang].pill}
              </button>
            ))}
          </nav>
        </header>
        <div key={index} className="min-h-0 overflow-y-auto overscroll-contain space-y-4 px-4 sm:px-6 py-3 [overflow-wrap:anywhere]">
          <div className="flex items-center gap-3">
            <span className="grid place-items-center shrink-0 size-11 rounded-2xl bg-secondary-fixed text-secondary">
              <Icon name={step.icon} size={24} />
            </span>
            <h2 id="tutorial-title" className="font-serif text-2xl sm:text-3xl leading-tight">{topic.title}</h2>
          </div>
          <p className="text-sm leading-relaxed">{topic.intro}</p>
          <ul className="space-y-3 rounded-2xl bg-surface-container-low p-4">
            {topic.highlights.map(line => (
              <li key={line} className="flex gap-2.5 text-sm leading-relaxed text-on-surface-variant">
                <Icon name="check_circle" size={16} className="mt-1 text-secondary" />{line}
              </li>
            ))}
          </ul>
          {shortcut?.tab === 'recipes' && <TutorialRecipes lang={lang} recipes={recipes} onAddRecipe={onAddRecipe} />}
          {shortcut && onNavigate && (
            <button type="button" onClick={() => { onClose(); onNavigate(shortcut.tab); }}
              className="inline-flex items-center gap-2 rounded-full border border-secondary/40 py-2 px-4 text-sm font-semibold text-secondary hover:bg-secondary-fixed/40">
              {shortcut[lang]}<Icon name="arrow_forward" size={16} />
            </button>
          )}
          <p className="text-xs leading-relaxed text-on-surface-variant">{t.reminder}</p>
        </div>
        <footer className="shrink-0 flex items-center gap-2 border-t border-outline-variant/50 px-3 sm:px-6 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-xs sm:text-sm font-semibold">
          <button type="button" onClick={onClose} className="mr-auto py-3 px-1 text-on-surface-variant hover:underline">{t.skip}</button>
          {index > 0 && <button type="button" onClick={() => setIndex(index - 1)} className="py-3 px-2 hover:underline">{t.back}</button>}
          <button type="button" onClick={last ? onClose : () => setIndex(index + 1)}
            className="flex items-center gap-1.5 bg-primary text-on-primary rounded-full px-4 py-3 hover:opacity-90">
            {last ? t.finish : t.next}<Icon name={last ? 'check' : 'arrow_forward'} size={16} />
          </button>
        </footer>
      </div>
    </dialog>
  );
}
