import type { Translations } from '../i18n/translations.ts';
import type { PreBrewPrompt } from '../lib/dialInAssistant.ts';
import type { BrewStrengthTag, BrewTasteTag } from '../types/brew.ts';

const tastes: BrewTasteTag[] = ['sour', 'balanced', 'bitter'];
const strengths: BrewStrengthTag[] = ['weak', 'ideal', 'strong'];
const pill = 'rounded-full bg-surface-container-high px-2.5 py-1 text-xs text-on-surface';

export function DialInPromptCard({ prompt, t }: { prompt: PreBrewPrompt; t: Translations }) {
  return (
    <aside className="space-y-2 rounded-xl border border-outline-variant bg-surface-container-low px-4 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="mr-auto text-sm font-semibold text-on-surface">{prompt.headline}</h3>
        <span className={pill}>{prompt.badgeText}</span>
        <span className={pill}>{t.dialIn.score} {prompt.lastScore.toFixed(1)}</span>
        {prompt.tasteTag && <span className={pill}>{t.dialIn.tags[prompt.tasteTag]}</span>}
        {prompt.strengthTag && <span className={pill}>{t.dialIn.tags[prompt.strengthTag]}</span>}
      </div>
      <p className="text-sm text-on-surface-variant">{prompt.advice}</p>
    </aside>
  );
}

function TagOptions<Tag extends BrewTasteTag | BrewStrengthTag>({
  t, label, options, value, onChange,
}: {
  t: Translations;
  label: string;
  options: Tag[];
  value?: Tag;
  onChange: (value: Tag | undefined) => void;
}) {
  return (
    <fieldset className="space-y-1.5">
      <legend className="text-xs font-semibold text-on-surface-variant">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((tag) => (
          <button
            key={tag}
            type="button"
            aria-pressed={value === tag}
            onClick={() => onChange(value === tag ? undefined : tag)}
            className={`rounded-full px-3 py-1.5 text-xs font-medium ${
              value === tag ? 'bg-secondary text-on-secondary' : 'bg-surface-container-high text-on-surface'
            }`}
          >
            {t.dialIn.tags[tag]}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function BrewFeedbackTags({
  t, taste, strength, onTaste, onStrength,
}: {
  t: Translations;
  taste?: BrewTasteTag;
  strength?: BrewStrengthTag;
  onTaste: (value: BrewTasteTag | undefined) => void;
  onStrength: (value: BrewStrengthTag | undefined) => void;
}) {
  return (
    <div className="space-y-3">
      <TagOptions t={t} label={t.dialIn.taste} options={tastes} value={taste} onChange={onTaste} />
      <TagOptions t={t} label={t.dialIn.strength} options={strengths} value={strength} onChange={onStrength} />
    </div>
  );
}
