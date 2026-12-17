import { useState } from 'react';
import { TRANSLATIONS } from '../i18n/translations.ts';
import type { DripperMethod, Language, Recipe } from '../types/brew.ts';
import { localizeGrind } from '../lib/baristaGuides.ts';
import { areSequenceStepsEqual, deriveRecipeStepMeta, resolvePourSequence } from '../lib/pourSequences.ts';
import {
  materializeSharedRecipe, parseSharedRecipeFromHashOrText, sharedMethodId, shareTimeline,
} from '../lib/recipeShare.ts';
import { Icon } from './Icon.tsx';
import { RecipeShareDialog } from './RecipeShareDialog.tsx';

interface Props {
  initialCode: string;
  lang: Language;
  recipes: Recipe[];
  drippers: DripperMethod[];
  onSave: (recipe: Recipe, brew: boolean) => void;
  onClose: () => void;
}

export function SharedRecipeImportModal({ initialCode, lang, recipes, drippers, onSave, onClose }: Props) {
  const t = TRANSLATIONS[lang];
  const labels = t.sharing;
  const [data, setData] = useState(() => parseSharedRecipeFromHashOrText(initialCode));
  const [invalid, setInvalid] = useState(Boolean(initialCode) && !data);

  if (!data) {
    return (
      <RecipeShareDialog title={labels.importLink} closeLabel={labels.closeImport} icon="upload" onClose={onClose}>
        <form className="space-y-3" onSubmit={event => {
          event.preventDefault();
          const code = new FormData(event.currentTarget).get('code');
          const result = parseSharedRecipeFromHashOrText(String(code ?? ''));
          setInvalid(!result);
          setData(result);
        }}>
          <label className="block text-sm font-semibold">
            {labels.paste}
            <textarea name="code" rows={3} autoFocus placeholder="https://…/#share=r1.…"
              autoCapitalize="off" spellCheck={false} onChange={() => setInvalid(false)} aria-invalid={invalid}
              className="mt-2 block w-full p-3 rounded-xl bg-surface-container font-mono text-sm font-normal" />
          </label>
          {invalid && <p role="alert" className="text-sm text-error">{labels.invalid}</p>}
          <button type="submit" className="w-full flex items-center justify-center gap-2 rounded-full py-3 bg-primary text-on-primary text-sm font-semibold">
            {labels.preview}<Icon name="arrow_forward" />
          </button>
        </form>
      </RecipeShareDialog>
    );
  }

  const method = sharedMethodId(data, drippers);
  const brewer = drippers.find(d => d.id === method)?.name ?? method;
  const duplicate = recipes.some(recipe =>
    recipe.method === method && recipe.dose === data.dose && recipe.ratio === data.ratio &&
    recipe.grind === data.grind && (recipe.temp === data.temp || recipe.tempTr === data.temp) &&
    areSequenceStepsEqual(resolvePourSequence(data.equipment, recipe.pourSequence, recipe.pourSequenceId, recipe.id).steps,
      data.pourSequence.steps));
  const full = recipes.length >= 200;
  const save = (brew: boolean) => onSave(materializeSharedRecipe(data, drippers, lang), brew);

  return (
    <RecipeShareDialog title={labels.sharedRecipe} closeLabel={labels.closeImport} icon="menu_book" onClose={onClose}>
      <div>
        <h3 className="text-2xl font-semibold tracking-tight">{data.title}</h3>
        <p className="text-sm font-medium text-secondary mt-1">
          {method === data.method ? brewer : `${data.methodLabel} → ${brewer}`}{data.tag && ' · ' + data.tag}
        </p>
        {data.desc && <p className="mt-2 text-sm text-on-surface-variant">{data.desc}</p>}
      </div>
      <dl className="grid grid-cols-2 gap-3 bg-surface-container p-4 rounded-xl">
        {[
          [t.ratioLabel, data.ratio], [t.doseWaterLabel, data.dose],
          [t.grind, localizeGrind(data.grind, lang)], [t.tempLabel, data.temp],
          [t.totalTimeLabel, deriveRecipeStepMeta(data.pourSequence).timeLabel],
          [t.dialIn.score, (data.score ?? data.points) + ' / 10'],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-on-surface-variant">{label}</dt>
            <dd className="font-semibold text-sm">{value}</dd>
          </div>
        ))}
      </dl>
      {data.coffeeName && (
        <section className="border-l-2 border-secondary/40 pl-3 text-sm">
          <h4 className="text-secondary font-semibold">{labels.fromLog}</h4>
          <p>{labels.coffee} · {data.coffeeName}</p>
          {data.brewNotes && <p className="text-on-surface-variant">{labels.notes} · {data.brewNotes}</p>}
        </section>
      )}
      <section>
        <h4 className="text-xs font-mono font-semibold uppercase tracking-wider text-secondary">{t.pourSequenceLabel}</h4>
        <ol className="divide-y divide-outline-variant/50 mt-1">
          {shareTimeline(data, lang).map((line, index) => (
            <li key={index} className="py-2 text-sm tabular-nums">{line}</li>
          ))}
        </ol>
      </section>
      {full ? <p role="alert" className="text-sm text-error">{labels.limit}</p>
        : duplicate && <p className="text-sm text-secondary">{labels.duplicate}</p>}
      <div className="space-y-2 text-sm font-semibold">
        <button type="button" disabled={full} onClick={() => save(false)}
          className="w-full flex items-center justify-center gap-2 rounded-full py-3 bg-primary text-on-primary disabled:opacity-50">
          <Icon name="bookmark" />{labels.save}
        </button>
        <button type="button" disabled={full} onClick={() => save(true)}
          className="w-full flex items-center justify-center gap-2 rounded-full py-3 bg-surface-container-high text-secondary disabled:opacity-50">
          <Icon name="play_arrow" />{labels.brew}
        </button>
      </div>
    </RecipeShareDialog>
  );
}
