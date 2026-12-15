// @vitest-environment jsdom
import { describe, expect, test, vi, afterEach } from 'vitest';
import { renderStickerToCanvas } from './stickerCanvas.ts';
import type { Recipe } from '../types/brew.ts';

const SAMPLE_RECIPE: Recipe = {
  id: 'r_test',
  method: 'v60',
  tag: '13.12.2026',
  title: 'Guatamala Arabica SHP EP · Hario V60',
  desc: 'Short tasting note.',
  ratio: '1:15.0',
  dose: '20.0g → 300g',
  grind: 'Molent-30',
  grindNote: '',
  time: '03:28',
  timeNote: '3 Döküş',
  temp: '93°C',
  points: 8.9,
  saved: true,
};

function stubCanvasAndImage() {
  const ctxMock = {
    font: '20px sans-serif',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    save: vi.fn(),
    restore: vi.fn(),
    clip: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    arc: vi.fn(),
    arcTo: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    fillText: vi.fn(),
    drawImage: vi.fn(),
    setLineDash: vi.fn(),
    createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    createRadialGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    shadowColor: '',
    shadowBlur: 0,
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    measureText: vi.fn((text: string) => {
      const match = String(ctxMock.font).match(/(\d+(?:\.\d+)?)px/);
      const px = match ? parseFloat(match[1]) : 20;
      return { width: text.length * px * 0.58 };
    }),
  };

  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    ctxMock as unknown as CanvasRenderingContext2D
  );

  class FakeImage {
    width = 400;
    height = 400;
    crossOrigin = '';
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    set src(_val: string) {
      queueMicrotask(() => this.onload?.());
    }
  }
  vi.stubGlobal('Image', FakeImage);
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('renderStickerToCanvas dynamic height', () => {
  test('roaster template stays compact for short notes and grows for long notes', async () => {
    stubCanvasAndImage();

    const shortCanvas = await renderStickerToCanvas({
      recipe: SAMPLE_RECIPE,
      methodLabel: 'Hario V60',
      origin: 'GUATAMALA ARABICA SHP EP, 1:15.0',
      notes: 'Hafif tatlı biraz seyreltik; Çamurlu bir kahve yatağı Sonraki 35 klik olur',
      pourSummary: '3 Döküş · 60→180→300g',
      photoSrc: 'data:image/jpeg;base64,abc',
      template: 'roaster',
      format: 'PNG',
    });

    const longCanvas = await renderStickerToCanvas({
      recipe: SAMPLE_RECIPE,
      methodLabel: 'Hario V60',
      origin: 'GUATAMALA ARABICA SHP EP, 1:15.0',
      notes:
        'Hafif tatlı biraz seyreltik; Çamurlu bir kahve yatağı oluştu. İkinci döküşte su sıcaklığını 91 dereceye indirip öğütümü 35 klik yapınca çok daha temiz, parlak narenciye asiditesi ve uzun karamel bitişi verdi. Bir sonraki demlemede 1:15.5 oran da denenebilir.',
      pourSummary: '3 Döküş · 60→180→300g',
      photoSrc: 'data:image/jpeg;base64,abc',
      template: 'roaster',
      format: 'PNG',
    });

    expect(shortCanvas).not.toBeNull();
    expect(longCanvas).not.toBeNull();
    expect(shortCanvas!.width).toBe(880);
    // Compact when notes are short (no huge empty bottom space like old fixed 880px)
    expect(shortCanvas!.height).toBeLessThan(760);
    expect(shortCanvas!.height).toBeGreaterThan(640);
    // Expands dynamically when notes are longer
    expect(longCanvas!.height).toBeGreaterThan(shortCanvas!.height + 80);
  });

  test('polaroid and stamp templates scale height dynamically to note length', async () => {
    stubCanvasAndImage();

    for (const template of ['polaroid', 'stamp'] as const) {
      const shortCanvas = await renderStickerToCanvas({
        recipe: SAMPLE_RECIPE,
        methodLabel: 'Hario V60',
        origin: 'Guatemala Arabica',
        notes: 'Sweet citrus, clean finish.',
        pourSummary: '3 Döküş · 60→180→300g',
        photoSrc: 'data:image/jpeg;base64,abc',
        template,
        format: 'PNG',
      });

      const longCanvas = await renderStickerToCanvas({
        recipe: SAMPLE_RECIPE,
        methodLabel: 'Hario V60',
        origin: 'Guatemala Arabica',
        notes:
          'Sweet citrus, jasmine aroma, syrupy caramel body, crisp bergamot finish with gentle floral lift and zero astringency even as the cup cools completely down to room temperature.',
        pourSummary: '3 Döküş · 60→180→300g',
        photoSrc: 'data:image/jpeg;base64,abc',
        template,
        format: 'PNG',
      });

      expect(shortCanvas).not.toBeNull();
      expect(longCanvas).not.toBeNull();
      expect(longCanvas!.height).toBeGreaterThan(shortCanvas!.height);
    }
  });

  test('Instagram Story layout outputs exact 1080x1920 (9:16) canvas for all templates', async () => {
    stubCanvasAndImage();

    for (const template of ['roaster', 'polaroid', 'stamp'] as const) {
      const storyCanvas = await renderStickerToCanvas({
        recipe: SAMPLE_RECIPE,
        methodLabel: 'Hario V60',
        origin: 'GUATAMALA ARABICA SHP EP, 1:15.0',
        notes: 'Hafif tatlı biraz seyreltik; Çamurlu bir kahve yatağı Sonraki 35 klik olur',
        pourSummary: '3 Döküş · 60→180→300g',
        photoSrc: 'data:image/jpeg;base64,abc',
        template,
        format: 'PNG',
        layout: 'story',
        brandSubtitle: 'Drip & Ratio · Demleme Kaydı',
      });

      expect(storyCanvas).not.toBeNull();
      expect(storyCanvas!.width).toBe(1080);
      expect(storyCanvas!.height).toBe(1920);
    }
  });
});

test('the selected image preview can be exported without another image decode', async () => {
  stubCanvasAndImage();
  const previewPhoto = document.createElement('img');
  previewPhoto.src = 'data:image/jpeg;base64,abc';
  Object.defineProperties(previewPhoto, {
    complete: { value: true }, naturalWidth: { value: 1000 }, naturalHeight: { value: 750 },
  });
  const decode = vi.fn();
  vi.stubGlobal('Image', decode);
  const canvas = await renderStickerToCanvas({
    recipe: SAMPLE_RECIPE, methodLabel: 'V60', origin: 'Brazil', notes: 'Coffee',
    photoSrc: previewPhoto.src, previewPhoto, template: 'roaster', format: 'PNG',
  });
  expect(decode).not.toHaveBeenCalled();
  expect(canvas?.getContext('2d')?.drawImage).toHaveBeenCalledWith(previewPhoto,
    expect.any(Number), expect.any(Number), expect.any(Number), expect.any(Number));
});
