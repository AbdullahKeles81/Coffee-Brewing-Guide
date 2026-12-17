import type { Translations } from '../i18n/translations.ts';
import { getRestedDaysFromRoastDate } from '../lib/brewMath.ts';
import type { Language, RoastProfile } from '../types/brew.ts';

export function CoffeeFreshness({ roast, t }: { roast: RoastProfile; t: Translations }) {
  const days = getRestedDaysFromRoastDate(roast.roastDate, roast.restedDays);
  const [label, dot] = days < 4
    ? [t.freshnessDegassing, 'bg-amber-500']
    : days <= 28
      ? [t.freshnessPeak, 'bg-emerald-600']
      : [t.freshnessRested, 'bg-outline'];

  return (
    <span className="inline-flex w-fit items-center gap-1.5 whitespace-nowrap rounded-full bg-surface/80 px-2 py-1 font-mono text-[11px] font-medium text-on-surface-variant">
      <span className={`size-1.5 rounded-full ${dot}`} aria-hidden="true" />
      {label} · {t.roastAge(days)}
    </span>
  );
}

export function CoffeeNotes({ roast, lang, singleRow = false }: {
  roast: RoastProfile;
  lang: Language;
  singleRow?: boolean;
}) {
  const notes = lang === 'tr' && roast.tastingNotesTr?.length ? roast.tastingNotesTr : roast.tastingNotes;
  return (
    <div className={`flex min-h-[26px] items-center gap-1.5 ${singleRow ? 'overflow-x-auto no-scrollbar' : 'flex-wrap'}`}>
      {notes.map((note, index) => (
        <span key={index} className={`rounded-full bg-surface-container-highest px-2.5 py-1 font-mono text-[11px] font-medium ${singleRow ? 'whitespace-nowrap' : 'break-all'}`}>
          {note}
        </span>
      ))}
    </div>
  );
}
