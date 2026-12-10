import { useEffect } from 'react';
import { X } from 'lucide-react';
import { ACHIEVEMENT_CATALOG } from '../lib/achievements.ts';
import type { Translations } from '../i18n/translations.ts';
import type { AchievementId, Language } from '../types/brew.ts';

interface AchievementToastProps {
  id: AchievementId;
  lang: Language;
  t: Translations;
  onDismiss: () => void;
}

export function AchievementToast({ id, lang, t, onDismiss }: AchievementToastProps) {
  useEffect(() => {
    const timeout = window.setTimeout(onDismiss, 4500);
    return () => window.clearTimeout(timeout);
  }, [id, onDismiss]);

  const badge = ACHIEVEMENT_CATALOG.find((item) => item.id === id);
  if (!badge) return null;
  return (
    <aside className="fixed inset-x-3 top-16 z-[100] ml-auto flex max-w-sm items-start gap-3 rounded-xl border border-secondary/35 bg-surface-container-lowest px-4 py-3 shadow-lg sm:left-auto sm:right-5">
      <span aria-hidden="true" className="rounded-lg bg-secondary/10 p-2 text-xl">{badge.icon}</span>
      <div role="status" className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-secondary">{t.achievementUnlocked}</p>
        <p className="text-sm font-semibold text-on-surface">{lang === 'tr' ? badge.titleTr : badge.titleEn}</p>
        <p className="text-xs leading-relaxed text-on-surface-variant">{lang === 'tr' ? badge.descTr : badge.descEn}</p>
      </div>
      <button type="button" className="rounded-md p-1 text-on-surface-variant hover:bg-surface-container"
        onClick={onDismiss} aria-label={t.dismissAchievement}>
        <X aria-hidden="true" size={18} />
      </button>
    </aside>
  );
}
