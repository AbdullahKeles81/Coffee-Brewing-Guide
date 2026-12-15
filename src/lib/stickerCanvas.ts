import type { Recipe, StickerFormat, StickerLayout, StickerTemplate } from '../types/brew.ts';

export interface StickerExportPayload {
  recipe: Recipe;
  methodLabel: string;
  origin: string;
  notes: string;
  pourSummary?: string;
  photoSrc: string;
  previewPhoto?: HTMLImageElement | null;
  logoSrc?: string;
  template: StickerTemplate;
  format: StickerFormat;
  layout?: StickerLayout;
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
    if (!src.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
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
  const imgRatio = (img.naturalWidth || img.width) / (img.naturalHeight || img.height);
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

export async function renderStickerToCanvas(
  payload: StickerExportPayload
): Promise<HTMLCanvasElement | null> {
  const width = 880; // 2x retina width; height scales dynamically to content
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = width;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const preview = payload.previewPhoto;
  const photoImg = preview?.complete && preview.naturalWidth && preview.src === payload.photoSrc
    ? preview
    : await loadImage(payload.photoSrc);

  const { recipe, methodLabel, origin, notes, pourSummary, template, labels } = payload;
  const specLabels = {
    ratio: (labels?.ratio || 'RATIO').toUpperCase(),
    grind: (labels?.grind || 'GRIND').toUpperCase(),
    temp: (labels?.temp || 'TEMP').toUpperCase(),
    time: (labels?.time || 'TIME').toUpperCase(),
    dose: (labels?.dose || 'DOSE').toUpperCase(),
  };

  if (template === 'roaster') {
    const pad = 44;

    // --- Measure dynamic layout ---
    const midY = pad + 72; // 116
    const photoSize = 168;
    const textX = pad + photoSize + 26;
    const maxTextW = width - pad - textX;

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
    const titleBlockH = Math.max(1, titleLines.length) * titleLineH;

    const { tags, hasShortTags } = parseNoteTags(notes);
    interface MeasuredChip {
      text: string;
      x: number;
      relY: number;
      w: number;
    }
    const measuredChips: MeasuredChip[] = [];
    let subBlockH = 26;

    if (hasShortTags) {
      ctx.font = '600 18px "Space Grotesk", sans-serif';
      let chipX = textX;
      let chipRelY = 0;
      tags.forEach((tag) => {
        const chipText = truncateText(ctx, tag, maxTextW - 24);
        const chipW = ctx.measureText(chipText).width + 24;
        if (chipX + chipW > width - pad && chipX > textX) {
          chipX = textX;
          chipRelY += 40;
        }
        measuredChips.push({ text: chipText, x: chipX, relY: chipRelY, w: chipW });
        chipX += chipW + 8;
      });
      subBlockH = chipRelY + 32;
    }

    const rightBlockH = titleBlockH + 14 + subBlockH;
    const rightTopY = midY + Math.max(0, Math.round((photoSize - rightBlockH) / 2));
    const midBottom = Math.max(midY + photoSize, rightTopY + rightBlockH);

    const boxY = midBottom + 28;
    ctx.font = '600 20px "Space Grotesk", sans-serif';
    const pourLines = pourSummary
      ? wrapCanvasText(ctx, pourSummary, width - pad * 2 - 64, 3)
      : [];
    const boxH =
      pourLines.length > 0 ? 186 + 34 + (pourLines.length - 1) * 28 + 26 : 190;

    const footerRaw = (!hasShortTags ? notes : recipe.desc || notes).trim();
    const footerLineH = 34;
    ctx.font = 'italic 23px "Plus Jakarta Sans", sans-serif';
    const footerLines = footerRaw
      ? wrapCanvasText(ctx, `“${footerRaw}”`, width - pad * 2, 14)
      : [];

    const footerLineY = boxY + boxH + 30;
    const footerFirstBaseline = footerLineY + 44;
    const contentBottom =
      footerLines.length > 0
        ? footerFirstBaseline + (footerLines.length - 1) * footerLineH + 10
        : boxY + boxH;
    const height = Math.round(contentBottom + pad);

    // Resize canvas before drawing
    canvas.height = height;

    // --- Draw Roaster Card ---
    ctx.fillStyle = '#fcf9f4';
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = 'rgba(28, 25, 23, 0.14)';
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, width - 3, height - 3);

    // Top bar: Origin on left, Method + Score badges on right
    ctx.font = '600 18px "Space Grotesk", sans-serif';
    const methodText = methodLabel.toUpperCase();
    const methodW = ctx.measureText(methodText).width + 34;
    const scoreStr = `★ ${recipe.points.toFixed(1)}`;
    const scoreW = ctx.measureText(scoreStr).width + 28;
    const rightBadgesW = methodW + 10 + scoreW;

    const originMaxW = width - pad * 2 - rightBadgesW - 18;
    ctx.fillStyle = '#8e4e0c';
    ctx.font = '600 18px "Space Grotesk", sans-serif';
    ctx.fillText(truncateText(ctx, origin.toUpperCase(), originMaxW), pad, pad + 24);

    const methodX = width - pad - rightBadgesW;
    drawRoundedRect(ctx, methodX, pad, methodW, 36, 18);
    ctx.fillStyle = '#000000';
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 18px "Space Grotesk", sans-serif';
    ctx.fillText(methodText, methodX + 17, pad + 24);

    const scoreX = width - pad - scoreW;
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
    ctx.lineTo(width - pad, pad + 52);
    ctx.stroke();

    // Photo + Title + Tasting Note Chips / Meta
    if (photoImg) {
      drawCoverImage(ctx, photoImg, pad, midY, photoSize, photoSize, 20);
    } else {
      drawRoundedRect(ctx, pad, midY, photoSize, photoSize, 20);
      ctx.fillStyle = '#ebe8e3';
      ctx.fill();
    }

    ctx.font = `700 ${titleSize}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillStyle = '#1c1917';
    titleLines.forEach((line, idx) => {
      ctx.fillText(line, textX, rightTopY + titleSize + idx * titleLineH);
    });

    const subTopY = rightTopY + titleBlockH + 14;
    if (hasShortTags) {
      ctx.font = '600 18px "Space Grotesk", sans-serif';
      measuredChips.forEach((chip) => {
        const cy = subTopY + chip.relY;
        drawRoundedRect(ctx, chip.x, cy, chip.w, 32, 16);
        ctx.fillStyle = '#ebe8e3';
        ctx.fill();
        ctx.fillStyle = '#1c1917';
        ctx.fillText(chip.text, chip.x + 12, cy + 22);
      });
    } else {
      ctx.fillStyle = '#8e4e0c';
      ctx.font = '600 20px "Space Grotesk", sans-serif';
      ctx.fillText(
        truncateText(ctx, `${recipe.tag} · ${recipe.dose}`, maxTextW),
        textX,
        subTopY + 18
      );
    }

    // Spec grid card
    drawRoundedRect(ctx, pad, boxY, width - pad * 2, boxH, 24);
    ctx.fillStyle = '#f6f3ee';
    ctx.fill();
    ctx.strokeStyle = 'rgba(208, 196, 190, 0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#8e4e0c';
    ctx.font = '600 22px "Space Grotesk", sans-serif';
    const doseW = ctx.measureText(recipe.dose).width;
    ctx.fillText(recipe.dose, width - pad - 32 - doseW, boxY + 46);

    ctx.fillStyle = '#1c1917';
    ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(truncateText(ctx, recipe.tag, width - pad * 2 - 80 - doseW), pad + 32, boxY + 46);

    ctx.strokeStyle = 'rgba(208, 196, 190, 0.5)';
    ctx.beginPath();
    ctx.moveTo(pad + 32, boxY + 70);
    ctx.lineTo(width - pad - 32, boxY + 70);
    ctx.stroke();

    const cols = [
      { k: specLabels.ratio, v: recipe.ratio },
      { k: specLabels.grind, v: recipe.grind },
      { k: specLabels.temp, v: recipe.temp.split(' ')[0] || recipe.temp },
      { k: specLabels.time, v: recipe.time },
    ];
    const colW = (width - pad * 2 - 64) / 4;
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
      ctx.lineTo(width - pad - 32, boxY + 186);
      ctx.stroke();
      ctx.fillStyle = '#8e4e0c';
      ctx.font = '600 20px "Space Grotesk", sans-serif';
      pourLines.forEach((line, idx) => {
        ctx.fillText(line, pad + 32, boxY + 220 + idx * 28);
      });
    }

    // Dynamic full-width dashed footer
    if (footerLines.length > 0) {
      ctx.save();
      ctx.setLineDash([8, 8]);
      ctx.strokeStyle = '#d0c4be';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pad, footerLineY);
      ctx.lineTo(width - pad, footerLineY);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = '#4d4540';
      ctx.font = 'italic 23px "Plus Jakarta Sans", sans-serif';
      footerLines.forEach((line, idx) => {
        ctx.fillText(line, pad, footerFirstBaseline + idx * footerLineH);
      });
    }
  } else if (template === 'polaroid') {
    const pad = 44;
    const photoH = 408;

    // --- Measure dynamic layout ---
    const originSize = fitCanvasFontSize(
      ctx,
      origin,
      width - pad * 2,
      '700',
      36,
      24,
      '"Plus Jakarta Sans", sans-serif'
    );
    const originY = pad + photoH + 54;

    const originLead = origin.split(/[,·•]/)[0].trim().toLowerCase();
    const bodyText =
      originLead && recipe.title.toLowerCase().startsWith(originLead)
        ? notes
        : `${recipe.title} · ${notes}`;
    ctx.font = '400 23px "Plus Jakarta Sans", sans-serif';
    const bodyLines = wrapCanvasText(ctx, bodyText, width - pad * 2, 12);
    const bodyStartY = originY + 42;
    let cursorY =
      bodyLines.length > 0 ? bodyStartY + (bodyLines.length - 1) * 32 + 10 : originY + 12;

    ctx.font = '600 20px "Space Grotesk", sans-serif';
    const pourLines = pourSummary ? wrapCanvasText(ctx, pourSummary, width - pad * 2, 3) : [];
    const pourStartY = cursorY + 28;
    if (pourLines.length > 0) {
      cursorY = pourStartY + (pourLines.length - 1) * 28 + 10;
    }

    const dividerY = cursorY + 26;
    const bottomRowY = dividerY + 48;
    const height = Math.round(bottomRowY + pad);

    // Resize canvas before drawing
    canvas.height = height;

    // --- Draw Polaroid Card ---
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = 'rgba(208, 196, 190, 0.8)';
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, width - 3, height - 3);

    if (photoImg) {
      drawCoverImage(ctx, photoImg, pad, pad, width - pad * 2, photoH, 14);
    } else {
      drawRoundedRect(ctx, pad, pad, width - pad * 2, photoH, 14);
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
    drawRoundedRect(ctx, width - pad - 24 - scW, pad + photoH - 62, scW, 42, 21);
    ctx.fillStyle = '#000000';
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(sc, width - pad - 24 - scW + 19, pad + photoH - 34);

    // Origin / headline
    ctx.fillStyle = '#1c1917';
    ctx.font = `700 ${originSize}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText(truncateText(ctx, origin, width - pad * 2), pad, originY);

    // Notes / body
    ctx.fillStyle = '#4d4540';
    ctx.font = '400 23px "Plus Jakarta Sans", sans-serif';
    bodyLines.forEach((line, idx) => {
      ctx.fillText(line, pad, bodyStartY + idx * 32);
    });

    if (pourLines.length > 0) {
      ctx.fillStyle = '#6f655f';
      ctx.font = '600 20px "Space Grotesk", sans-serif';
      pourLines.forEach((line, idx) => {
        ctx.fillText(line, pad, pourStartY + idx * 28);
      });
    }

    ctx.strokeStyle = 'rgba(208, 196, 190, 0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pad, dividerY);
    ctx.lineTo(width - pad, dividerY);
    ctx.stroke();

    // Bottom spec row
    ctx.fillStyle = '#8e4e0c';
    ctx.font = '600 24px "Space Grotesk", sans-serif';
    ctx.fillText(`${recipe.ratio} · ${recipe.dose}`, pad, bottomRowY);
    const tW = ctx.measureText(recipe.time).width;
    ctx.fillText(recipe.time, width - pad - tW, bottomRowY);
  } else {
    // Espresso Stamp dark editorial card
    const pad = 52;
    const photoY = 138;
    const photoSize = 172;
    const tx = pad + photoSize + 32;
    const maxW = width - pad - tx;

    // --- Measure dynamic layout ---
    const originSize = fitCanvasFontSize(
      ctx,
      origin,
      maxW,
      '700',
      36,
      26,
      '"Plus Jakarta Sans", sans-serif'
    );
    ctx.font = `700 ${originSize}px "Plus Jakarta Sans", sans-serif`;
    const originLines = wrapCanvasText(ctx, origin, maxW, 2);
    const originLineH = originSize + 6;
    const originBlockH = Math.max(1, originLines.length) * originLineH;

    ctx.font = '400 22px "Plus Jakarta Sans", sans-serif';
    const noteLines = wrapCanvasText(ctx, notes, maxW, 10);
    const noteLineH = 30;
    const notesBlockH = noteLines.length > 0 ? noteLines.length * noteLineH : 0;

    const rightBlockH = originBlockH + (notesBlockH > 0 ? 14 + notesBlockH : 0);
    const rightTopY = photoY + Math.max(0, Math.round((photoSize - rightBlockH) / 2));
    const midBottom = Math.max(photoY + photoSize, rightTopY + rightBlockH);

    const stampBoxY = midBottom + 34;
    ctx.font = '600 20px "Space Grotesk", sans-serif';
    const stampPourLines = pourSummary
      ? wrapCanvasText(ctx, pourSummary, width - pad * 2 - 64, 3)
      : [];
    const stampBoxH =
      stampPourLines.length > 0
        ? 144 + 42 + (stampPourLines.length - 1) * 28 + 26
        : 146;

    ctx.font = '500 23px "Plus Jakarta Sans", sans-serif';
    const footerTitleLines = wrapCanvasText(ctx, recipe.title, width - pad * 2, 3);
    const footerStartY = stampBoxY + stampBoxH + 46;
    const contentBottom =
      footerTitleLines.length > 0
        ? footerStartY + (footerTitleLines.length - 1) * 32 + 10
        : stampBoxY + stampBoxH;
    const height = Math.round(contentBottom + pad);

    // Resize canvas before drawing
    canvas.height = height;

    // --- Draw Stamp Card ---
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = '#fca962';
    ctx.font = '600 20px "Space Grotesk", sans-serif';
    ctx.fillText(methodLabel.toUpperCase(), pad, pad + 26);

    const sc = `★ ${recipe.points.toFixed(1)}/10`;
    ctx.fillText(sc, width - pad - ctx.measureText(sc).width, pad + 26);

    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pad, pad + 54);
    ctx.lineTo(width - pad, pad + 54);
    ctx.stroke();

    if (photoImg) {
      drawCoverImage(ctx, photoImg, pad, photoY, photoSize, photoSize, photoSize / 2);
    }
    ctx.strokeStyle = 'rgba(252, 169, 98, 0.7)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(pad + photoSize / 2, photoY + photoSize / 2, photoSize / 2, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${originSize}px "Plus Jakarta Sans", sans-serif`;
    originLines.forEach((line, idx) => {
      ctx.fillText(line, tx, rightTopY + originSize + idx * originLineH);
    });

    const notesStartY = rightTopY + originBlockH + 14 + 20;
    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    ctx.font = '400 22px "Plus Jakarta Sans", sans-serif';
    noteLines.forEach((line, idx) => {
      ctx.fillText(line, tx, notesStartY + idx * noteLineH);
    });

    drawRoundedRect(ctx, pad, stampBoxY, width - pad * 2, stampBoxH, 22);
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fill();

    const stats = [
      { k: specLabels.ratio, v: recipe.ratio, accent: false },
      { k: specLabels.dose, v: recipe.dose, accent: false },
      { k: specLabels.time, v: recipe.time, accent: true },
    ];
    const sW = (width - pad * 2 - 64) / 3;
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
      ctx.lineTo(width - pad - 32, stampBoxY + 144);
      ctx.stroke();
      ctx.fillStyle = '#fca962';
      ctx.font = '600 20px "Space Grotesk", sans-serif';
      stampPourLines.forEach((line, idx) => {
        ctx.fillText(line, pad + 32, stampBoxY + 186 + idx * 28);
      });
    }

    // Full-width footer title
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.font = '500 23px "Plus Jakarta Sans", sans-serif';
    footerTitleLines.forEach((line, idx) => {
      ctx.fillText(line, pad, footerStartY + idx * 32);
    });
  }

  if (payload.layout === 'story') {
    return composeInstagramStoryCanvas(canvas, template, payload.brandSubtitle);
  }

  return canvas;
}

function composeInstagramStoryCanvas(
  cardCanvas: HTMLCanvasElement,
  template: StickerTemplate,
  brandSubtitle?: string
): HTMLCanvasElement {
  const storyW = 1080;
  const storyH = 1920;
  const storyCanvas = document.createElement('canvas');
  storyCanvas.width = storyW;
  storyCanvas.height = storyH;
  const ctx = storyCanvas.getContext('2d');
  if (!ctx) return cardCanvas;

  const isDark = template === 'stamp';

  // Editorial 9:16 backdrop matched to selected sticker template
  const bgGrad = ctx.createLinearGradient(0, 0, storyW, storyH);
  if (isDark) {
    bgGrad.addColorStop(0, '#1e1612');
    bgGrad.addColorStop(0.52, '#100d0b');
    bgGrad.addColorStop(1, '#060505');
  } else if (template === 'polaroid') {
    bgGrad.addColorStop(0, '#f3eee6');
    bgGrad.addColorStop(0.55, '#e6ded2');
    bgGrad.addColorStop(1, '#d9cfc1');
  } else {
    bgGrad.addColorStop(0, '#f5efe6');
    bgGrad.addColorStop(0.52, '#e9dfd1');
    bgGrad.addColorStop(1, '#ddd0be');
  }
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, storyW, storyH);

  // Subtle radial ambient glow (100% iOS Safari safe — no ctx.filter dependency)
  const topGlow = ctx.createRadialGradient(storyW * 0.25, storyH * 0.18, 40, storyW * 0.25, storyH * 0.18, 680);
  if (isDark) {
    topGlow.addColorStop(0, 'rgba(252, 169, 98, 0.16)');
    topGlow.addColorStop(1, 'rgba(252, 169, 98, 0)');
  } else {
    topGlow.addColorStop(0, 'rgba(255, 252, 247, 0.72)');
    topGlow.addColorStop(1, 'rgba(255, 252, 247, 0)');
  }
  ctx.fillStyle = topGlow;
  ctx.fillRect(0, 0, storyW, storyH);

  const bottomGlow = ctx.createRadialGradient(storyW * 0.82, storyH * 0.84, 40, storyW * 0.82, storyH * 0.84, 620);
  if (isDark) {
    bottomGlow.addColorStop(0, 'rgba(142, 78, 12, 0.14)');
    bottomGlow.addColorStop(1, 'rgba(142, 78, 12, 0)');
  } else {
    bottomGlow.addColorStop(0, 'rgba(142, 78, 12, 0.10)');
    bottomGlow.addColorStop(1, 'rgba(142, 78, 12, 0)');
  }
  ctx.fillStyle = bottomGlow;
  ctx.fillRect(0, 0, storyW, storyH);

  // Instagram Story Safe Zones (leave space for top profile bar & bottom reply bar)
  const safeTop = 250;
  const safeBottom = 270;
  const sidePad = 68;
  const maxCardW = storyW - sidePad * 2;
  const maxCardH = storyH - safeTop - safeBottom;

  const scale = Math.min(maxCardW / cardCanvas.width, maxCardH / cardCanvas.height);
  const drawW = Math.round(cardCanvas.width * scale);
  const drawH = Math.round(cardCanvas.height * scale);
  const drawX = Math.round((storyW - drawW) / 2);
  const drawY = Math.round(safeTop + (maxCardH - drawH) / 2);
  const cardRadius = template === 'polaroid' ? 18 : 34;

  // Soft drop shadow behind card
  ctx.save();
  ctx.shadowColor = isDark ? 'rgba(0, 0, 0, 0.65)' : 'rgba(28, 25, 23, 0.18)';
  ctx.shadowBlur = 54;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 22;
  drawRoundedRect(ctx, drawX, drawY, drawW, drawH, cardRadius);
  ctx.fillStyle = isDark ? '#000000' : '#fcf9f4';
  ctx.fill();
  ctx.restore();

  // Clip card to rounded corners and draw high-res sticker card
  ctx.save();
  drawRoundedRect(ctx, drawX, drawY, drawW, drawH, cardRadius);
  ctx.clip();
  ctx.drawImage(cardCanvas, drawX, drawY, drawW, drawH);
  ctx.restore();

  // Crisp subtle outer rim for separation
  ctx.save();
  drawRoundedRect(ctx, drawX, drawY, drawW, drawH, cardRadius);
  ctx.strokeStyle = isDark ? 'rgba(252, 169, 98, 0.24)' : 'rgba(28, 25, 23, 0.10)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.restore();

  // Minimal editorial footer label inside safe zone
  const labelText = (brandSubtitle || 'DRIP & RATIO · BREW JOURNAL').toUpperCase();
  const labelY = Math.min(storyH - safeBottom + 44, drawY + drawH + 74);
  if (labelY <= storyH - 170) {
    ctx.save();
    ctx.font = '600 22px "Space Grotesk", sans-serif';
    ctx.fillStyle = isDark ? 'rgba(252, 169, 98, 0.62)' : 'rgba(77, 69, 64, 0.62)';
    const textW = ctx.measureText(labelText).width;
    ctx.fillText(labelText, Math.round((storyW - textW) / 2), labelY);
    ctx.restore();
  }

  return storyCanvas;
}

export async function exportStickerToImage(payload: StickerExportPayload): Promise<boolean> {
  const canvas = await renderStickerToCanvas(payload);
  if (!canvas) return false;
  const { recipe, format } = payload;

  try {
    const mime = format === 'JPG' ? 'image/jpeg' : 'image/png';
    const slug = recipe.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const suffix = payload.layout === 'story' ? '-story' : '';
    const filename = `drip-ratio-${slug || 'recipe'}${suffix}.${format.toLowerCase()}`;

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
