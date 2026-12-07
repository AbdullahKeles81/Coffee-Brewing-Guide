import type { Recipe, StickerFormat, StickerTemplate } from '../types/brew.ts';

export interface StickerExportPayload {
  recipe: Recipe;
  methodLabel: string;
  origin: string;
  notes: string;
  pourSummary?: string;
  photoSrc: string;
  logoSrc: string;
  template: StickerTemplate;
  format: StickerFormat;
  brandSubtitle: string;
  badgeText: string;
  labels?: {
    ratio: string;
    grind: string;
    temp: string;
    time: string;
    dose: string;
    stampSuffix: string;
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

export async function exportStickerToImage(payload: StickerExportPayload): Promise<boolean> {
  const size = 880; // 2x retina of 440x440 Stitch sample
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  const [photoImg, logoImg] = await Promise.all([
    loadImage(payload.photoSrc),
    loadImage(payload.logoSrc),
  ]);

  const {
    recipe,
    methodLabel,
    origin,
    notes,
    pourSummary,
    template,
    format,
    brandSubtitle,
    badgeText,
    labels,
  } = payload;
  const specLabels = {
    ratio: (labels?.ratio || 'RATIO').toUpperCase(),
    grind: (labels?.grind || 'GRIND').toUpperCase(),
    temp: (labels?.temp || 'TEMP').toUpperCase(),
    time: (labels?.time || 'TIME').toUpperCase(),
    dose: (labels?.dose || 'DOSE').toUpperCase(),
    stampSuffix: (labels?.stampSuffix || '1:1 STAMP').toUpperCase(),
  };

  if (template === 'roaster') {
    // Warm paper background matching Recipe_Sticker___1_1_Sample.html
    ctx.fillStyle = '#fcf9f4';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(28, 25, 23, 0.16)';
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, size - 3, size - 3);

    // Top bar
    const pad = 44;
    if (logoImg) {
      drawCoverImage(ctx, logoImg, pad, pad, 44, 44, 10);
    }
    ctx.fillStyle = '#4d4540';
    ctx.font = '600 19px "Space Grotesk", sans-serif';
    ctx.fillText(brandSubtitle.toUpperCase(), pad + 58, pad + 29);

    // Method badge
    ctx.font = '600 18px "Space Grotesk", sans-serif';
    const methodW = ctx.measureText(methodLabel.toUpperCase()).width + 36;
    drawRoundedRect(ctx, size - pad - methodW - 140, pad + 4, methodW, 36, 18);
    ctx.fillStyle = '#000000';
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(methodLabel.toUpperCase(), size - pad - methodW - 122, pad + 28);

    // Score badge
    const scoreStr = `★ ${recipe.points.toFixed(1)}/10`;
    drawRoundedRect(ctx, size - pad - 128, pad + 4, 128, 36, 18);
    ctx.fillStyle = 'rgba(142, 78, 12, 0.14)';
    ctx.fill();
    ctx.fillStyle = '#8e4e0c';
    ctx.fillText(scoreStr, size - pad - 110, pad + 28);

    // Hairline
    ctx.strokeStyle = 'rgba(208, 196, 190, 0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pad, pad + 66);
    ctx.lineTo(size - pad, pad + 66);
    ctx.stroke();

    // Photo + origin block
    const midY = 170;
    if (photoImg) {
      drawCoverImage(ctx, photoImg, pad, midY, 196, 196, 22);
    } else {
      drawRoundedRect(ctx, pad, midY, 196, 196, 22);
      ctx.fillStyle = '#ebe8e3';
      ctx.fill();
    }

    const textX = pad + 226;
    const maxTextW = size - pad - textX;
    ctx.fillStyle = '#8e4e0c';
    ctx.font = '600 20px "Space Grotesk", sans-serif';
    ctx.fillText(truncateText(ctx, origin.toUpperCase(), maxTextW), textX, midY + 28);

    ctx.fillStyle = '#1c1917';
    ctx.font = '700 38px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(truncateText(ctx, recipe.title, maxTextW), textX, midY + 80);

    ctx.fillStyle = '#4d4540';
    ctx.font = '400 23px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(truncateText(ctx, notes, maxTextW), textX, midY + 122);

    ctx.fillStyle = '#8e4e0c';
    ctx.font = '600 20px "Space Grotesk", sans-serif';
    ctx.fillText(truncateText(ctx, `${recipe.dose} · ${recipe.temp}`, maxTextW), textX, midY + 168);

    // Spec grid card
    const boxY = 414;
    const boxH = pourSummary ? 268 : 236;
    drawRoundedRect(ctx, pad, boxY, size - pad * 2, boxH, 24);
    ctx.fillStyle = '#f6f3ee';
    ctx.fill();
    ctx.strokeStyle = 'rgba(208, 196, 190, 0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#1c1917';
    ctx.font = '600 26px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(truncateText(ctx, recipe.title, 480), pad + 32, boxY + 52);

    ctx.fillStyle = '#8e4e0c';
    ctx.font = '600 22px "Space Grotesk", sans-serif';
    ctx.fillText(recipe.dose, size - pad - 32 - ctx.measureText(recipe.dose).width, boxY + 52);

    ctx.strokeStyle = 'rgba(208, 196, 190, 0.5)';
    ctx.beginPath();
    ctx.moveTo(pad + 32, boxY + 80);
    ctx.lineTo(size - pad - 32, boxY + 80);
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
      ctx.font = '600 18px "Space Grotesk", sans-serif';
      ctx.fillText(c.k, cx, boxY + 128);
      ctx.fillStyle = '#1c1917';
      ctx.font = '700 28px "Space Grotesk", sans-serif';
      ctx.fillText(truncateText(ctx, c.v, colW - 10), cx, boxY + 174);
    });

    if (pourSummary) {
      ctx.strokeStyle = 'rgba(208, 196, 190, 0.5)';
      ctx.beginPath();
      ctx.moveTo(pad + 32, boxY + 206);
      ctx.lineTo(size - pad - 32, boxY + 206);
      ctx.stroke();
      ctx.fillStyle = '#8e4e0c';
      ctx.font = '600 21px "Space Grotesk", sans-serif';
      ctx.fillText(truncateText(ctx, pourSummary, size - pad * 2 - 64), pad + 32, boxY + 244);
    }

    // Footer dashed strip
    ctx.save();
    ctx.setLineDash([8, 8]);
    ctx.strokeStyle = '#d0c4be';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pad, size - 110);
    ctx.lineTo(size - pad, size - 110);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#4d4540';
    ctx.font = 'italic 22px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(truncateText(ctx, `"${recipe.desc}"`, 560), pad, size - 56);

    ctx.fillStyle = '#1c1917';
    ctx.font = '600 20px "Space Grotesk", sans-serif';
    const rightTxt = `${badgeText.toUpperCase()} · ${format}`;
    ctx.fillText(rightTxt, size - pad - ctx.measureText(rightTxt).width, size - 56);
  } else if (template === 'polaroid') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(208, 196, 190, 0.8)';
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, size - 3, size - 3);

    const pad = 44;
    const photoH = pourSummary ? 474 : 510;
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
    drawRoundedRect(ctx, size - pad - 168, pad + photoH - 62, 144, 42, 21);
    ctx.fillStyle = '#000000';
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(sc, size - pad - 148, pad + photoH - 34);

    ctx.fillStyle = '#1c1917';
    ctx.font = '700 36px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(truncateText(ctx, origin, size - pad * 2), pad, pourSummary ? 592 : 628);

    ctx.fillStyle = '#4d4540';
    ctx.font = '400 24px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(
      truncateText(ctx, `${recipe.title} · ${notes}`, size - pad * 2),
      pad,
      pourSummary ? 638 : 676
    );

    if (pourSummary) {
      ctx.fillStyle = '#6f655f';
      ctx.font = '600 20px "Space Grotesk", sans-serif';
      ctx.fillText(truncateText(ctx, pourSummary, size - pad * 2), pad, 684);
    }

    ctx.strokeStyle = 'rgba(208, 196, 190, 0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pad, 730);
    ctx.lineTo(size - pad, 730);
    ctx.stroke();

    ctx.fillStyle = '#8e4e0c';
    ctx.font = '600 24px "Space Grotesk", sans-serif';
    ctx.fillText(`${recipe.ratio} · ${recipe.dose}`, pad, 788);
    const tW = ctx.measureText(recipe.time).width;
    ctx.fillText(recipe.time, size - pad - tW, 788);
  } else {
    // Espresso Stamp dark editorial card
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, size, size);

    const pad = 52;
    ctx.fillStyle = '#fca962';
    ctx.font = '600 20px "Space Grotesk", sans-serif';
    ctx.fillText(`${methodLabel.toUpperCase()} · ${specLabels.stampSuffix}`, pad, pad + 26);

    const sc = `★ ${recipe.points.toFixed(1)}/10`;
    ctx.fillText(sc, size - pad - ctx.measureText(sc).width, pad + 26);

    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pad, pad + 56);
    ctx.lineTo(size - pad, pad + 56);
    ctx.stroke();

    if (photoImg) {
      drawCoverImage(ctx, photoImg, pad, 176, 184, 184, 92);
    }
    ctx.strokeStyle = 'rgba(252, 169, 98, 0.7)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(pad + 92, 176 + 92, 92, 0, Math.PI * 2);
    ctx.stroke();

    const tx = pad + 216;
    const maxW = size - pad - tx;
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 40px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(truncateText(ctx, origin, maxW), tx, 248);

    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.font = '400 24px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(truncateText(ctx, notes, maxW), tx, 298);

    const stampBoxY = pourSummary ? 426 : 444;
    const stampBoxH = pourSummary ? 236 : 196;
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
      ctx.fillText(s.k, sx, stampBoxY + 56);
      ctx.fillStyle = s.accent ? '#fca962' : '#ffffff';
      ctx.font = '700 32px "Space Grotesk", sans-serif';
      ctx.fillText(truncateText(ctx, s.v, sW - 12), sx, stampBoxY + 114);
    });

    if (pourSummary) {
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pad + 32, stampBoxY + 154);
      ctx.lineTo(size - pad - 32, stampBoxY + 154);
      ctx.stroke();
      ctx.fillStyle = '#fca962';
      ctx.font = '600 21px "Space Grotesk", sans-serif';
      ctx.fillText(truncateText(ctx, pourSummary, size - pad * 2 - 64), pad + 32, stampBoxY + 200);
    }

    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.font = '500 22px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(truncateText(ctx, recipe.title, 540), pad, size - 68);

    const fmtLabel = `${format} 1:1`;
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.font = '600 20px "Space Grotesk", sans-serif';
    ctx.fillText(fmtLabel, size - pad - ctx.measureText(fmtLabel).width, size - 68);
  }

  try {
    const mime = format === 'JPG' ? 'image/jpeg' : 'image/png';
    const dataUrl = canvas.toDataURL(mime, 0.94);
    const link = document.createElement('a');
    const slug = recipe.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    link.download = `drip-ratio-${slug || 'recipe'}-1x1.${format.toLowerCase()}`;
    link.href = dataUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return true;
  } catch {
    return false;
  }
}
