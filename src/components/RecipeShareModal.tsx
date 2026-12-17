import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { TRANSLATIONS } from '../i18n/translations.ts';
import type { Language } from '../types/brew.ts';
import { deriveRecipeStepMeta } from '../lib/pourSequences.ts';
import {
  buildRecipeShareUrl, formatRecipeShareText, parseSharedRecipeFromHashOrText,
  resolveShareSequence, type SharedRecipeInput,
} from '../lib/recipeShare.ts';
import { Icon } from './Icon.tsx';
import { RecipeShareDialog } from './RecipeShareDialog.tsx';

interface Props {
  input: SharedRecipeInput;
  lang: Language;
  onClose: () => void;
}

export function RecipeShareModal({ input, lang, onClose }: Props) {
  const t = TRANSLATIONS[lang].sharing;
  const url = useMemo(() => {
    const link = buildRecipeShareUrl(input);
    // Never offer a link that the receiving app would reject.
    return parseSharedRecipeFromHashOrText(link) ? link : '';
  }, [input]);
  const [svg, setSvg] = useState<string | null>(null);
  const [status, setStatus] = useState<'link' | 'text' | 'error' | null>(null);
  const meta = deriveRecipeStepMeta(resolveShareSequence(input));

  useEffect(() => {
    if (!url || url.length > 4000) {
      setSvg('');
      return;
    }
    let active = true;
    setSvg(null);
    QRCode.toString(url, { type: 'svg', margin: 2, errorCorrectionLevel: 'M' })
      .then(result => { if (active) setSvg(result); })
      .catch(() => { if (active) setSvg(''); });
    return () => { active = false; };
  }, [url]);

  useEffect(() => {
    if (!status || status === 'error') return;
    const timer = window.setTimeout(() => setStatus(null), 2200);
    return () => window.clearTimeout(timer);
  }, [status]);

  async function copy(kind: 'link' | 'text') {
    try {
      await navigator.clipboard.writeText(kind === 'link' ? url : formatRecipeShareText(input, url, lang));
      setStatus(kind);
    } catch {
      setStatus('error');
    }
  }

  async function share() {
    try {
      await navigator.share({ title: input.title, url });
      setStatus(null);
    } catch (error) {
      if (!(error instanceof Error && error.name === 'AbortError')) setStatus('error');
    }
  }

  if (!url) {
    return (
      <RecipeShareDialog title={t.shareRecipe} closeLabel={t.closeShare} icon="share" onClose={onClose}>
        <p role="alert" className="text-sm text-error">{t.unsupportedRecipe}</p>
      </RecipeShareDialog>
    );
  }

  return (
    <RecipeShareDialog title={t.shareRecipe} closeLabel={t.closeShare} icon="share" onClose={onClose}>
      <div>
        <h3 className="text-xl font-semibold tracking-tight">{input.title}</h3>
        <div className="mt-2 flex flex-wrap gap-2 items-center font-mono text-xs text-on-surface-variant">
          <span className="rounded-full px-2.5 py-1 bg-surface-container-high text-secondary font-semibold">
            {input.methodLabel || input.method}
          </span>
          {input.ratio} · {input.dose} · {meta.timeLabel}
        </div>
        {input.coffeeName && <p className="mt-2 text-xs text-secondary">{t.logNotice}</p>}
      </div>

      <figure className="text-center">
        {svg && (
          <div role="img" aria-label={t.qr} className="bg-white p-4 rounded-xl mx-auto w-64 max-w-full [&>svg]:w-full"
            dangerouslySetInnerHTML={{ __html: svg }} />
        )}
        <figcaption className="mt-2 text-xs text-on-surface-variant flex justify-center gap-1.5 items-center">
          <Icon name="qr_code" size={16} />{svg === '' ? t.qrError : t.scan}
        </figcaption>
      </figure>

      <div className="space-y-2 text-sm font-semibold" aria-live="polite">
        <input readOnly aria-label={t.link} value={url} onFocus={e => e.target.select()}
          className="w-full bg-surface-container font-mono text-xs font-normal rounded-lg py-3 px-3 text-on-surface-variant" />
        <button type="button" onClick={() => copy('link')}
          className="w-full flex items-center justify-center gap-2 rounded-full py-3 bg-primary text-on-primary hover:opacity-90">
          <Icon name={status === 'link' ? 'check' : 'link'} />
          {status === 'link' ? t.copied : t.copyLink}
        </button>
        {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
          <button type="button" onClick={share}
            className="w-full flex items-center justify-center gap-2 rounded-full py-3 bg-surface-container-high hover:bg-surface-container-highest">
            <Icon name="share" />{t.native}
          </button>
        )}
        <button type="button" onClick={() => copy('text')}
          className="w-full flex items-center justify-center gap-2 rounded-full py-2 text-secondary hover:bg-secondary/10">
          <Icon name={status === 'text' ? 'check' : 'content_copy'} />
          {status === 'text' ? t.copied : t.copyText}
        </button>
        {status === 'error' && <p role="alert" className="text-xs text-error">{t.shareError}</p>}
      </div>
    </RecipeShareDialog>
  );
}
