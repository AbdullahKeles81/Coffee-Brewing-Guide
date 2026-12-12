import type { Recipe, StickerFormat, StickerTemplate } from '../types/brew.ts';

export interface StickerExportPayload {
  recipe: Recipe;
  methodLabel: string;
  origin: string;
  notes: string;
  pourSummary?: string;
  photoSrc: string;
  logoSrc?: string;
  template: StickerTemplate;
  format: StickerFormat;
  brandSubtitle?: string;
  badgeText?: string;
  labels?: {
    ratio: string;
    grind: string;
    temp: string;
    time: string;
    dose: string;
    stampSuffix?: string;
  };
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, r);
  ctx.clip();
  const imgRatio = img.width / img.height;
  const boxRatio = w / h;
  let dw = w;
  let dh = h;
  let dx = x;
  let dy = y;
  if (imgRatio > boxRatio) {
    dw = h * imgRatio;
    dx = x - (dw - w) / 2;
  } else {
    dh = w / imgRatio;
    dy = y - (dh - h) / 2;
  }
  ctx.drawImage(img, dx, dy, dw, dh);
  ctx.restore();
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let clipped = text;
  while (clipped.length > 3 && ctx.measureText(clipped + '…').width > maxWidth) {
    clipped = clipped.slice(0, -1);
  }
  return clipped + '…';
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const clean = text.trim().replace(/\s+/g, ' ');
  if (!clean || maxLines <= 0) return [];
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
        current = word;
      } else {
        lines.push(truncateText(ctx, word, maxWidth));
        current = '';
      }
      if (lines.length === maxLines) {
        if (current) {
          lines[maxLines - 1] = truncateText(
            ctx,
            `${lines[maxLines - 1]} ${current}`,
            maxWidth
          );
        }
        return lines;
      }
    }
  }

  if (current) {
    lines.push(truncateText(ctx, current, maxWidth));
  }
  return lines.slice(0, maxLines);
}

function fitCanvasFontSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  weight: string,
  maxPx: number,
  minPx: number,
  family: string
): number {
  for (let px = maxPx; px >= minPx; px -= 2) {
    ctx.font = `${weight} ${px}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth) {
      return px;
    }
  }
  return minPx;
}

function parseNoteTags(notes: string): { tags: string[]; hasShortTags: boolean } {
  const tags = notes
    .split(/[,·•|;]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 3);
  const hasShortTags = tags.length > 0 && tags.every((tag) => tag.length <= 22);
  return { tags, hasShortTags };
}

export async function exportStickerToImage(payload: StickerExportPayload): Promise<boolean> {
  const size = 880; // 2x retina of 440x440 Stitch sample
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  const photoImg = await loadImage(payload.photoSrc);

  const { recipe, methodLabel, origin, notes, pourSummary, template, format, labels } = payload;
  const specLabels = {
    ratio: (labels?.ratio || 'RATIO').toUpperCase(),
    grind: (labels?.grind || 'GRIND').toUpperCase(),
    temp: (labels?.temp || 'TEMP').toUpperCase(),
    time: (labels?.time || 'TIME').toUpperCase(),
    dose: (labels?.dose || 'DOSE').toUpperCase(),
  };

  if (template === 'roaster') {
    ctx.fillStyle = '#fcf9f4';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(28, 25, 23, 0.16)';
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, size - 3, size - 3);

    const pad = 44;

    // Top bar: Origin on left, Method + Score badges on right (no Drip & Ratio · Brew Record)
    ctx.font = '600 18px "Space Grotesk", sans-serif';
    const methodText = methodLabel.toUpperCase();
    const methodW = ctx.measureText(methodText).width + 34;
    const scoreStr = `★ ${recipe.points.toFixed(1)}`;
    const scoreW = ctx.measureText(scoreStr).width + 28;
    const rightBadgesW = methodW + 10 + scoreW;

    const originMaxW = size - pad * 2 - rightBadgesW - 18;
    ctx.fillStyle = '#8e4e0c';
    ctx.font = '600 18px "Space Grotesk", sans-serif';
    ctx.fillText(truncateText(ctx, origin.toUpperCase(), originMaxW), pad, pad + 24);

    const methodX = size - pad - rightBadgesW;
    drawRoundedRect(ctx, methodX, pad, methodW, 36, 18);
    ctx.fillStyle = '#000000';
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 18px "Space Grotesk", sans-serif';
    ctx.fillText(methodText, methodX + 17, pad + 24);

    const scoreX = size - pad - scoreW;
    drawRoundedRect(ctx, scoreX, pad, scoreW, 36, 18);
    ctx.fillStyle = 'rgba(142, 78, 12, 0.14)';
    ctx.fill();
    ctx.fillStyle = '#8e4e0c';
    ctx.fillText(scoreStr, scoreX + 14, pad + 24);

    // Hairline
    ctx.strokeStyle = 'rgba(208, 196, 190, 0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pad, pad + 52);
    ctx.lineTo(size - pad, pad + 52);
    ctx.stroke();

    // Photo + Title + Tasting Note Chips / Meta
    const midY = 116;
    if (photoImg) {
      drawCoverImage(ctx, photoImg, pad, midY, 168, 168, 20);
    } else {
      drawRoundedRect(ctx, pad, midY, 168, 168, 20);
      ctx.fillStyle = '#ebe8e3';
      ctx.fill();
    }

    const textX = pad + 194;
    const maxTextW = size - pad - textX;
    const titleSize = fitCanvasFontSize(
      ctx,
      recipe.title,
      maxTextW,
      '700',
      34,
      26,
      '"Plus Jakarta Sans", sans-serif'
    );
    ctx.font = `700 ${titleSize}px "Plus Jakarta Sans", sans-serif`;
    const titleLines = wrapCanvasText(ctx, recipe.title, maxTextW, 2);
    const titleLineH = titleSize + 8;
    ctx.fillStyle = '#1c1917';
    titleLines.forEach((line, idx) => {
      ctx.fillText(line, textX, midY + 34 + idx * titleLineH);
    });

    const { tags, hasShortTags } = parseNoteTags(notes);
    let afterTitleY = midY + 34 + Math.max(1, titleLines.length) * titleLineH + 10;

    if (hasShortTags) {
      ctx.font = '600 18px "Space Grotesk", sans-serif';
      let chipX = textX;
      let chipY = afterTitleY;
      tags.forEach((tag) => {
        const chipText = truncateText(ctx, tag, maxTextW - 24);
        const chipW = ctx.measureText(chipText).width + 24;
        if (chipX + chipW > size - pad && chipX > textX) {
          chipX = textX;
          chipY += 40;
        }
        drawRoundedRect(ctx, chipX, chipY, chipW, 32, 16);
        ctx.fillStyle = '#ebe8e3';
        ctx.fill();
        ctx.fillStyle = '#1c1917';
        ctx.fillText(chipText, chipX + 12, chipY + 22);
        chipX += chipW + 8;
      });
    } else {
      ctx.fillStyle = '#8e4e0c';
      ctx.font = '600 20px "Space Grotesk", sans-serif';
      ctx.fillText(
        truncateText(ctx, `${recipe.tag} · ${recipe.dose}`, maxTextW),
        textX,
        afterTitleY + 20
      );
    }

    // Spec grid card
    const boxY = 312;
    const pourLines = pourSummary
      ? wrapCanvasText(ctx, pourSummary, size - pad * 2 - 64, 2)
      : [];
    const boxH = pourLines.length > 1 ? 276 : pourLines.length === 1 ? 244 : 196;

    drawRoundedRect(ctx, pad, boxY, size - pad * 2, boxH, 24);
    ctx.fillStyle = '#f6f3ee';
    ctx.fill();
    ctx.strokeStyle = 'rgba(208, 196, 190, 0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#8e4e0c';
    ctx.font = '600 22px "Space Grotesk", sans-serif';
    const doseW = ctx.measureText(recipe.dose).width;
    ctx.fillText(recipe.dose, size - pad - 32 - doseW, boxY + 46);

    ctx.fillStyle = '#1c1917';
    ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(truncateText(ctx, recipe.tag, size - pad * 2 - 80 - doseW), pad + 32, boxY + 46);

    ctx.strokeStyle = 'rgba(208, 196, 190, 0.5)';
    ctx.beginPath();
    ctx.moveTo(pad + 32, boxY + 70);
    ctx.lineTo(size - pad - 32, boxY + 70);
    ctx.stroke();

    const cols = [
      { k: specLabels.ratio, v: recipe.ratio },
      { k: specLabels.grind, v: recipe.grind },
      { k: specLabels.temp, v: recipe.temp.split(' ')[0] || recipe.temp },
      { k: specLabels.time, v: recipe.time },
    ];
    const colW = (size - pad * 2 - 64) / 4;
    cols.forEach((c, idx) => {
      const cx = pad + 32 + idx * colW;
      ctx.fillStyle = '#4d4540';
      ctx.font = '600 17px "Space Grotesk", sans-serif';
      ctx.fillText(c.k, cx, boxY + 114);
      const valPx = fitCanvasFontSize(
        ctx,
        c.v,
        colW - 14,
        '700',
        26,
        18,
        '"Space Grotesk", sans-serif'
      );
      ctx.fillStyle = '#1c1917';
      ctx.font = `700 ${valPx}px "Space Grotesk", sans-serif`;
      ctx.fillText(truncateText(ctx, c.v, colW - 14), cx, boxY + 156);
    });

    if (pourLines.length > 0) {
      ctx.strokeStyle = 'rgba(208, 196, 190, 0.5)';
      ctx.beginPath();
      ctx.moveTo(pad + 32, boxY + 186);
      ctx.lineTo(size - pad - 32, boxY + 186);
      ctx.stroke();
      ctx.fillStyle = '#8e4e0c';
      ctx.font = '600 20px "Space Grotesk", sans-serif';
      pourLines.forEach((line, idx) => {
        ctx.fillText(line, pad + 32, boxY + 220 + idx * 28);
      });
    }

    // Full-width dashed footer (no 1:1 PNG/JPG label — reclaimed space for 3 wrapped lines)
    const footerLineY = boxY + boxH + 34;
    ctx.save();
    ctx.setLineDash([8, 8]);
    ctx.strokeStyle = '#d0c4be';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pad, footerLineY);
    ctx.lineTo(size - pad, footerLineY);
    ctx.stroke();
    ctx.restore();

    const footerRaw = !hasShortTags ? notes : recipe.desc || notes;
    ctx.fillStyle = '#4d4540';
    ctx.font = 'italic 22px "Plus Jakarta Sans", sans-serif';
    const footerLines = wrapCanvasText(ctx, `"${footerRaw}"`, size - pad * 2, 3);
    footerLines.forEach((line, idx) => {
      ctx.fillText(line, pad, footerLineY + 46 + idx * 32);
    });
  } else if (template === 'polaroid') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(208, 196, 190, 0.8)';
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, size - 3, size - 3);

    const pad = 44;
    const photoH = 408;
    if (photoImg) {
      drawCoverImage(ctx, photoImg, pad, pad, size - pad * 2, photoH, 14);
    } else {
      drawRoundedRect(ctx, pad, pad, size - pad * 2, photoH, 14);
      ctx.fillStyle = '#f0ede9';
      ctx.fill();
    }

    // Floating photo badges
    ctx.font = '600 20px "Space Grotesk", sans-serif';
    const mW = ctx.measureText(methodLabel.toUpperCase()).width + 38;
    drawRoundedRect(ctx, pad + 24, pad + 24, mW, 42, 21);
    ctx.fillStyle = 'rgba(252, 249, 244, 0.92)';
    ctx.fill();
    ctx.fillStyle = '#000000';
    ctx.fillText(methodLabel.toUpperCase(), pad + 43, pad + 52);

    const sc = `★ ${recipe.points.toFixed(1)}/10`;
    const scW = ctx.measureText(sc).width + 38;
    drawRoundedRect(ctx, size - pad - 24 - scW, pad + photoH - 62, scW, 42, 21);
    ctx.fillStyle = '#000000';
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(sc, size - pad - 24 - scW + 19, pad + photoH - 34);

    // Origin / headline
    const originSize = fitCanvasFontSize(
      ctx,
      origin,
      size - pad * 2,
      '700',
      36,
      24,
      '"Plus Jakarta Sans", sans-serif'
    );
    ctx.fillStyle = '#1c1917';
    ctx.font = `700 ${originSize}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText(truncateText(ctx, origin, size - pad * 2), pad, 506);

    // Notes / body (avoid duplicate coffee name prefix, wrap up to 2 lines)
    const originLead = origin.split(/[,·•]/)[0].trim().toLowerCase();
    const bodyText =
      originLead && recipe.title.toLowerCase().startsWith(originLead)
        ? notes
        : `${recipe.title} · ${notes}`;
    ctx.fillStyle = '#4d4540';
    ctx.font = '400 23px "Plus Jakarta Sans", sans-serif';
    const bodyLines = wrapCanvasText(ctx, bodyText, size - pad * 2, 2);
    bodyLines.forEach((line, idx) => {
      ctx.fillText(line, pad, 552 + idx * 31);
    });

    if (pourSummary) {
      ctx.fillStyle = '#6f655f';
      ctx.font = '600 20px "Space Grotesk", sans-serif';
      const pourLines = wrapCanvasText(ctx, pourSummary, size - pad * 2, 2);
      const pourStartY = bodyLines.length > 1 ? 640 : 614;
      pourLines.forEach((line, idx) => {
        ctx.fillText(line, pad, pourStartY + idx * 27);
      });
    }

    ctx.strokeStyle = 'rgba(208, 196, 190, 0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pad, 742);
    ctx.lineTo(size - pad, 742);
    ctx.stroke();

    // Bottom spec row (no PNG/JPG format label)
    ctx.fillStyle = '#8e4e0c';
    ctx.font = '600 24px "Space Grotesk", sans-serif';
    ctx.fillText(`${recipe.ratio} · ${recipe.dose}`, pad, 800);
    const tW = ctx.measureText(recipe.time).width;
    ctx.fillText(recipe.time, size - pad - tW, 800);
  } else {
    // Espresso Stamp dark editorial card (no 1:1 STAMP / PNG 1:1 labels)
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, size, size);

    const pad = 52;
    ctx.fillStyle = '#fca962';
    ctx.font = '600 20px "Space Grotesk", sans-serif';
    ctx.fillText(methodLabel.toUpperCase(), pad, pad + 26);

    const sc = `★ ${recipe.points.toFixed(1)}/10`;
    ctx.fillText(sc, size - pad - ctx.measureText(sc).width, pad + 26);

    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pad, pad + 54);
    ctx.lineTo(size - pad, pad + 54);
    ctx.stroke();

    if (photoImg) {
      drawCoverImage(ctx, photoImg, pad, 142, 172, 172, 86);
    }
    ctx.strokeStyle = 'rgba(252, 169, 98, 0.7)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(pad + 86, 142 + 86, 86, 0, Math.PI * 2);
    ctx.stroke();

    const tx = pad + 204;
    const maxW = size - pad - tx;
    const originSize = fitCanvasFontSize(
      ctx,
      origin,
      maxW,
      '700',
      36,
      26,
      '"Plus Jakarta Sans", sans-serif'
    );
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${originSize}px "Plus Jakarta Sans", sans-serif`;
    const originLines = wrapCanvasText(ctx, origin, maxW, 2);
    const originLineH = originSize + 6;
    originLines.forEach((line, idx) => {
      ctx.fillText(line, tx, 188 + idx * originLineH);
    });

    const notesStartY = 188 + Math.max(1, originLines.length) * originLineH + 14;
    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    ctx.font = '400 22px "Plus Jakarta Sans", sans-serif';
    const noteLines = wrapCanvasText(ctx, notes, maxW, 3);
    noteLines.forEach((line, idx) => {
      ctx.fillText(line, tx, notesStartY + idx * 30);
    });

    const stampBoxY = 398;
    const stampPourLines = pourSummary
      ? wrapCanvasText(ctx, pourSummary, size - pad * 2 - 64, 2)
      : [];
    const stampBoxH =
      stampPourLines.length > 1 ? 268 : stampPourLines.length === 1 ? 238 : 186;

    drawRoundedRect(ctx, pad, stampBoxY, size - pad * 2, stampBoxH, 22);
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fill();

    const stats = [
      { k: specLabels.ratio, v: recipe.ratio, accent: false },
      { k: specLabels.dose, v: recipe.dose, accent: false },
      { k: specLabels.time, v: recipe.time, accent: true },
    ];
    const sW = (size - pad * 2 - 64) / 3;
    stats.forEach((s, i) => {
      const sx = pad + 32 + i * sW;
      ctx.fillStyle = 'rgba(255,255,255,0.58)';
      ctx.font = '600 18px "Space Grotesk", sans-serif';
      ctx.fillText(s.k, sx, stampBoxY + 52);
      const valPx = fitCanvasFontSize(
        ctx,
        s.v,
        sW - 14,
        '700',
        30,
        20,
        '"Space Grotesk", sans-serif'
      );
      ctx.fillStyle = s.accent ? '#fca962' : '#ffffff';
      ctx.font = `700 ${valPx}px "Space Grotesk", sans-serif`;
      ctx.fillText(truncateText(ctx, s.v, sW - 14), sx, stampBoxY + 106);
    });

    if (stampPourLines.length > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pad + 32, stampBoxY + 144);
      ctx.lineTo(size - pad - 32, stampBoxY + 144);
      ctx.stroke();
      ctx.fillStyle = '#fca962';
      ctx.font = '600 20px "Space Grotesk", sans-serif';
      stampPourLines.forEach((line, idx) => {
        ctx.fillText(line, pad + 32, stampBoxY + 186 + idx * 28);
      });
    }

    // Full-width footer title (no PNG 1:1 / JPG 1:1)
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.font = '500 23px "Plus Jakarta Sans", sans-serif';
    const footerTitleLines = wrapCanvasText(ctx, recipe.title, size - pad * 2, 2);
    footerTitleLines.forEach((line, idx) => {
      ctx.fillText(line, pad, 744 + idx * 32);
    });
  }

  try {
    const mime = format === 'JPG' ? 'image/jpeg' : 'image/png';
    const slug = recipe.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const filename = `drip-ratio-${slug || 'recipe'}-1x1.${format.toLowerCase()}`;

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), mime, 0.94)
    );
    if (!blob) return false;

    // iOS Safari & iOS PWA (standalone) do not reliably support <a download> with data/blob URLs.
    // Use Web Share API with File when supported (opens native iOS Share Sheet: Save Image / Save to Files).
    const isIOS =
      typeof navigator !== 'undefined' &&
      (/iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

    if (isIOS && typeof navigator.share === 'function' && typeof File !== 'undefined') {
      const file = new File([blob], filename, { type: mime });
      const shareData: ShareData = { files: [file], title: recipe.title };
      if (!navigator.canShare || navigator.canShare(shareData)) {
        try {
          await navigator.share(shareData);
          return true;
        } catch (err) {
          if (err instanceof Error && err.name === 'AbortError') {
            return false;
          }
          // Fall through to object URL download if share fails for another reason
        }
      }
    }

    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.download = filename;
    link.href = objectUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    return true;
  } catch {
    return false;
  }
}
