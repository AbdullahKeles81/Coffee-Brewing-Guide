import { ChevronDown, LockKeyhole, Medal } from 'lucide-react';
import { ACHIEVEMENT_CATALOG, getAchievementProgress } from '../lib/achievements.ts';
import type { Translations } from '../i18n/translations.ts';
import type { AchievementState, Language } from '../types/brew.ts';

interface AchievementsShowcaseProps {
  state: AchievementState;
  lang: Language;
  t: Translations;
}

export function AchievementsShowcase({ state, lang, t }: AchievementsShowcaseProps) {
  const earned = ACHIEVEMENT_CATALOG.filter(({ id }) => state.unlocked[id]);
  return (
    <details className="group mb-5 rounded-xl border border-outline-variant/50 bg-surface-container-low">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-xl px-4 py-3 focus-visible:outline-2 focus-visible:outline-secondary [&::-webkit-details-marker]:hidden">
        <Medal aria-hidden="true" size={20} className="shrink-0 text-secondary" />
        <span className="text-sm font-semibold text-on-surface">{t.badgesTitle}</span>
        <span aria-hidden="true" className="hidden text-sm sm:inline group-open:hidden">
          {earned.slice(0, 3).map(({ id, icon }) => <span key={id} className="ml-1">{icon}</span>)}
        </span>
        <span className="ml-auto text-xs tabular-nums text-on-surface-variant">
          {earned.length} / {ACHIEVEMENT_CATALOG.length} {t.badgesUnlocked}
        </span>
        <ChevronDown aria-hidden="true" size={17} className="shrink-0 text-on-surface-variant group-open:rotate-180" />
      </summary>
      <ul className="grid gap-2 px-3 pb-3 sm:grid-cols-2 lg:grid-cols-3">
        {ACHIEVEMENT_CATALOG.map((badge) => {
          const unlocked = Boolean(state.unlocked[badge.id]);
          const masked = badge.hidden && !unlocked;
          const title = masked ? t.hiddenBadgeTitle : lang === 'tr' ? badge.titleTr : badge.titleEn;
          const description = masked ? t.hiddenBadgeDescription : lang === 'tr' ? badge.descTr : badge.descEn;
          const { current, target } = getAchievementProgress(badge.id, state);
          const progress = unlocked ? target : Math.min(current, target);
          return (
            <li key={badge.id} className={`flex gap-3 rounded-lg border p-3 ${unlocked
              ? 'border-secondary/30 bg-surface-container-lowest' : 'border-transparent bg-surface-container'}`}>
              <span aria-hidden="true" className="pt-0.5 text-lg leading-none">
                {masked ? <LockKeyhole size={16} /> : badge.icon}
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-semibold text-on-surface">
                  {title}<span className="sr-only"> ({unlocked ? t.badgesUnlocked : t.badgeLocked})</span>
                </h3>
                <p className="mt-0.5 text-xs leading-relaxed text-on-surface-variant">{description}</p>
                {target > 1 && (
                  <div className="mt-2 flex items-center gap-2">
                    <progress
                      className="h-1.5 w-full accent-secondary"
                      aria-label={`${t.badgeProgress} · ${title}`}
                      value={progress}
                      max={target}
                    />
                    <span className="shrink-0 text-xs tabular-nums text-on-surface-variant">{progress}/{target}</span>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </details>
  );
}
