import { useRef, useState } from 'react';
import { TRANSLATIONS } from '../i18n/translations.ts';
import {
  collections, computeBackupDiff, createDefaultImportSelection, MAX_BACKUP_BYTES, parseBackupJsonFile,
  type Collection, type FieldChange, type ImportSelection,
} from '../lib/backupImport.ts';
import type { CloudVaultSnapshot } from '../lib/cloudSync.ts';
import type { Language } from '../types/brew.ts';
import { RecipeShareDialog } from './RecipeShareDialog.tsx';

export interface CloudInspection {
  status: 'found' | 'not_found' | 'offline' | 'invalid_code' | 'error';
  snapshot?: CloudVaultSnapshot;
  updatedAt?: string;
  errorCode?: string;
}

interface Props {
  lang: Language;
  current: CloudVaultSnapshot;
  vaultKey: string | null;
  onInspectCloud: (code?: string) => Promise<CloudInspection>;
  onApply: (incoming: CloudVaultSnapshot, selection: ImportSelection, inspectedCloudSnapshot?: CloudVaultSnapshot) => void;
  onClose: () => void;
}

const smallButton = 'rounded-lg bg-surface-container px-2.5 py-2 text-xs font-semibold hover:bg-surface-container-high disabled:opacity-40';
const positive = 'rounded-xl bg-emerald-500/10 p-3 text-sm text-emerald-800 dark:text-emerald-300';
const warning = 'rounded-xl bg-error-container/50 p-3 text-sm text-on-error-container';

function Fields({ changes }: { changes: FieldChange[] }) {
  return <dl className="space-y-1.5 mt-2 text-xs">
    {changes.map(({ field, before, after }) => <div key={field}>
      <dt className="font-semibold text-secondary">{field}</dt>
      <dd className="grid grid-cols-[1fr_auto_1fr] gap-2">
        <span className="text-on-surface-variant">{before}</span>
        <span aria-hidden="true">→</span>
        <span className="font-medium">{after}</span>
      </dd>
    </div>)}
  </dl>;
}

function describe(item: CloudVaultSnapshot[Collection][number], lang: Language): [string, string[]] {
  if ('coffeeName' in item) return [item.coffeeName, [item.methodLabel || item.methodId, item.dateLabel, item.score + '/10']];
  if ('title' in item) return [lang === 'tr' ? item.titleTr || item.title : item.title, [item.method, item.ratio, item.dose]];
  if ('process' in item) return [item.name, [item.process, item.varietal, item.roastLevel]];
  return [item.name, [item.type, '1:' + item.ratioVal, item.tempC + ' °C']];
}

interface ReviewProps extends Pick<Props, 'lang' | 'current' | 'vaultKey' | 'onApply'> {
  incoming: CloudVaultSnapshot;
  readOnly: boolean;
}

function Review({ current, incoming, lang, readOnly, vaultKey, onApply }: ReviewProps) {
  const t = TRANSLATIONS[lang].backupImport;
  const [diff] = useState(() => computeBackupDiff(current, incoming, lang));
  const [selection, setSelection] = useState(() => createDefaultImportSelection(diff));
  if (!diff.hasAnyDifferences) {
    return <p className={positive}>{readOnly ? t.matchesCloud : t.matches}</p>;
  }

  function allIds(key: Collection) {
    return new Set([...diff[key].added.map(r => r.id), ...diff[key].modified.map(r => r.item.id)]);
  }

  function preset(mode: 'new' | 'include' | 'clear') {
    const next = createDefaultImportSelection(diff);
    if (mode === 'include') for (const key of collections) next[key] = allIds(key);
    if (mode === 'clear') {
      for (const key of collections) next[key].clear();
      next.mergeAchievements = false;
    }
    setSelection(next);
  }

  function toggle(key: Collection, id: string) {
    const ids = new Set(selection[key]);
    if (ids.has(id)) ids.delete(id);
    else ids.add(id);
    setSelection({ ...selection, [key]: ids });
  }

  const replace = selection.replaceMissingItems;
  function counts(key: Collection) {
    const group = diff[key];
    const excluded = group.modified.filter(({ item }) => !selection[key].has(item.id)).length;
    const fallback = (key === 'roasts' || key === 'drippers') && !group.unchangedCount && !selection[key].size;
    const retained = group.onlyInCurrent.length + excluded;
    const removed = replace ? Math.max(0, retained - Number(fallback)) : 0;
    return { removed, kept: group.unchangedCount + retained - removed };
  }
  const count = collections.reduce((n, key) => n + selection[key].size + counts(key).removed,
    Number(selection.applyPrefs) + Number(selection.mergeAchievements));

  return <>
    {!readOnly && <div className="flex flex-wrap gap-1.5">
      <button className={smallButton} onClick={() => preset('new')}>{t.newOnly}</button>
      <button className={smallButton} onClick={() => preset('include')}>{t.include}</button>
      <button className={smallButton} onClick={() => preset('clear')}>{t.clearAll}</button>
    </div>}
    {collections.map(key => {
      const group = diff[key];
      const { kept, removed } = counts(key);
      const rows = [
        ...group.added.map(item => ({ item, changes: [] as FieldChange[] })),
        ...group.modified,
      ];
      return <section key={key} className="rounded-xl border border-outline-variant/50 p-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-semibold">{t[key]}</h3>
          {!readOnly && !!rows.length && <div className="flex gap-1">
            <button className={smallButton} onClick={() => setSelection({ ...selection, [key]: allIds(key) })}>{t.select}</button>
            <button className={smallButton} onClick={() => setSelection({ ...selection, [key]: new Set() })}>{t.clear}</button>
          </div>}
        </div>
        <div className="flex flex-wrap gap-x-3 text-xs font-medium">
          <span className="text-secondary">+{group.added.length} {t.added}</span>
          <span>{group.modified.length} {t.different}</span>
          <span className="text-on-surface-variant">{kept} {t.kept}</span>
        </div>
        {rows.map(({ item, changes }) => {
          const [title, parts] = describe(item, lang);
          return <label key={item.id} className="flex items-start gap-3 border-t border-outline-variant/30 pt-2">
            {!readOnly && <input type="checkbox" aria-label={title} className="mt-1 accent-primary"
              checked={selection[key].has(item.id)} onChange={() => toggle(key, item.id)} />}
            <div className="min-w-0 flex-1 text-sm">
              <div className="flex justify-between gap-2">
                <strong>{title}</strong>
                <span className="text-xs text-secondary">{changes.length ? t.different : t.added}</span>
              </div>
              <p className="text-xs text-on-surface-variant">{parts.filter(Boolean).join(' · ')}</p>
              {!!changes.length && <Fields changes={changes} />}
            </div>
          </label>;
        })}
        {(replace ? removed : group.onlyInCurrent.length) > 0 && <p className={replace ? 'text-xs text-error' : 'text-xs text-on-surface-variant'}>
          {replace ? removed : group.onlyInCurrent.length} {replace ? t.removed : t.preserved}
        </p>}
      </section>;
    })}
    {!!diff.prefs.length && <section className="rounded-xl bg-surface-container-low p-3">
      <label className="flex items-center gap-2 text-sm font-semibold">
        {!readOnly && <input type="checkbox" checked={selection.applyPrefs}
          onChange={e => setSelection({ ...selection, applyPrefs: e.target.checked })} />}
        {t.prefs}
      </label>
      <Fields changes={diff.prefs} />
    </section>}
    {diff.achievements.hasNewProgress && <label className="flex items-center gap-2 text-sm font-semibold">
      {!readOnly && <input type="checkbox" checked={selection.mergeAchievements}
        onChange={e => setSelection({ ...selection, mergeAchievements: e.target.checked })} />}
      {t.badges}
    </label>}
    {!readOnly && <>
      <details className="text-sm">
        <summary className="cursor-pointer font-medium text-error">{t.restore}</summary>
        <label className="mt-2 flex gap-2 items-start">
          <input type="checkbox" className="mt-1" aria-label={t.restore} checked={replace}
            onChange={e => setSelection({ ...selection, replaceMissingItems: e.target.checked })} />
          <span>{t.warning} {vaultKey && t.cloudWarning}</span>
        </label>
      </details>
      <div className="sticky -bottom-5 sm:-bottom-6 bg-surface py-3">
        {replace && <p className={warning}>{t.restore} {vaultKey && t.cloudWarning}</p>}
        <button disabled={!count} onClick={() => onApply(incoming, selection)}
          className="w-full mt-2 rounded-full bg-primary text-on-primary font-semibold text-sm py-3 disabled:opacity-40">
          {t.apply} ({count})
        </button>
      </div>
    </>}
  </>;
}

export function BackupImportModal({ lang, current, vaultKey, onInspectCloud, onApply, onClose }: Props) {
  const t = TRANSLATIONS[lang].backupImport;
  const [incoming, setIncoming] = useState<CloudVaultSnapshot>();
  const [inspection, setInspection] = useState<CloudInspection>();
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const [code, setCode] = useState('');
  const [preview, setPreview] = useState(false);
  const [deviceAtCheck, setDeviceAtCheck] = useState(current);
  const [reviewId, setReviewId] = useState(0);
  const request = useRef(0);

  async function inspect(key: string) {
    const token = ++request.current;
    setDeviceAtCheck(current);
    setReviewId(token);
    setChecking(true);
    setInspection(undefined);
    setPreview(false);
    try {
      const result = navigator.onLine ? await onInspectCloud(key) : { status: 'offline' as const };
      if (token === request.current) setInspection(result);
    } catch {
      if (token === request.current) setInspection({ status: 'error' });
    } finally {
      if (token === request.current) setChecking(false);
    }
  }

  async function load(file: File) {
    const token = ++request.current;
    setError('');
    setChecking(false);
    setPreview(false);
    setInspection(undefined);
    setIncoming(undefined);
    try {
      if (file.size > MAX_BACKUP_BYTES) throw new Error('file_too_large');
      const raw = await file.text();
      if (token !== request.current) return;
      setIncoming(parseBackupJsonFile(raw));
      setReviewId(token);
      if (vaultKey) await inspect(vaultKey);
    } catch (err) {
      if (token !== request.current) return;
      const key = err instanceof Error ? err.message : '';
      setError(key === 'file_too_large' || key === 'invalid_backup_format' || key === 'empty_backup' ? t[key] : t.invalid_json);
    }
  }

  const found = inspection?.status === 'found';
  const stale = vaultKey && deviceAtCheck !== current;
  const baseline = found && (vaultKey || preview) ? inspection.snapshot : undefined;
  return <RecipeShareDialog title={t.title} closeLabel={t.close} icon="upload" onClose={onClose}>
    <label className="block text-sm font-medium">{t.pick}
      <input type="file" accept=".json,application/json"
        className="block w-full mt-2 p-3 rounded-xl bg-surface-container-low text-xs file:mr-2 file:font-semibold file:text-secondary"
        onChange={e => {
          const file = e.target.files?.[0];
          if (file) void load(file);
        }} />
    </label>
    {error && <p className={warning} role="status">{error}</p>}
    {incoming && <>
      {!vaultKey && <>
        <p className="text-sm text-on-surface-variant">{preview ? t.readOnly : t.local}</p>
        <details className="text-sm">
          <summary className="cursor-pointer font-medium text-secondary">{t.checkCode}</summary>
          <form className="flex mt-2 gap-2" onSubmit={e => { e.preventDefault(); void inspect(code); }}>
            <input value={code} onChange={e => { setCode(e.target.value); setInspection(undefined); setPreview(false); }}
              disabled={checking} aria-label={t.code} placeholder="DRIP-…" spellCheck={false}
              className="min-w-0 flex-1 rounded-lg bg-surface-container p-2 font-mono text-xs" />
            <button disabled={checking || !code.trim()} className={smallButton}>{t.check}</button>
          </form>
        </details>
      </>}
      {checking && <p role="status" className="text-sm">{t.checking}</p>}
      {inspection && <div role="status" className={found ? positive : warning}>
        <strong>{t[inspection.status]}</strong>
        {found && inspection.updatedAt && <span> · {new Date(inspection.updatedAt).toLocaleString(lang)}</span>}
        {found && vaultKey && <p>{t.connected}</p>}
        {vaultKey && (inspection.status === 'offline' || inspection.status === 'error') && <p>{t.retry}</p>}
        {found && !vaultKey && inspection.snapshot && <button className="block underline mt-1 font-semibold"
          onClick={() => setPreview(!preview)}>{preview ? t.back : t.compare}</button>}
      </div>}
      {!checking && stale && <button className={smallButton} onClick={() => void inspect(vaultKey!)}>{t.refresh}</button>}
      {!checking && !stale && <Review key={preview ? 'cloud' : reviewId} current={baseline ?? current} incoming={incoming}
        readOnly={preview} lang={lang} vaultKey={vaultKey}
        onApply={(data, selection) => onApply(data, selection, vaultKey ? baseline : undefined)} />}
    </>}
  </RecipeShareDialog>;
}
