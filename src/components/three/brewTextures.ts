import * as THREE from 'three';

export interface BrewProceduralTextures {
  woodAlbedo: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  groundsAlbedo: THREE.CanvasTexture;
  groundsBump: THREE.CanvasTexture;
  carafeScale: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  steamPuff: THREE.CanvasTexture;
  scaleDisplay: THREE.CanvasTexture;
  cupScaleDisplay1: THREE.CanvasTexture;
  cupScaleDisplay2: THREE.CanvasTexture;
  updateScaleDisplay: (timeStr: string, weightGrams: number, activeLabel: string) => void;
  updateCupScaleDisplay: (index: 0 | 1, weightGrams: number, label: string) => void;
  dispose: () => void;
}

function drawStaticCanvases() {
  // 1. Warm Oak Countertop Albedo & Bump
  const woodCanvas = document.createElement('canvas');
  woodCanvas.width = 512;
  woodCanvas.height = 512;
  const wCtx = woodCanvas.getContext('2d')!;
  wCtx.fillStyle = '#ddd2c2';
  wCtx.fillRect(0, 0, 512, 512);

  const woodBumpCanvas = document.createElement('canvas');
  woodBumpCanvas.width = 512;
  woodBumpCanvas.height = 512;
  const wbCtx = woodBumpCanvas.getContext('2d')!;
  wbCtx.fillStyle = '#808080';
  wbCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 140; i++) {
    const y = (i / 140) * 512;
    const wave = Math.sin(i * 0.25) * 6;
    const tone = i % 3 === 0 ? 'rgba(148,118,86,0.12)' : 'rgba(255,248,238,0.10)';
    wCtx.strokeStyle = tone;
    wCtx.lineWidth = 1.5 + (i % 4);
    wCtx.beginPath();
    wCtx.moveTo(0, y);
    wCtx.bezierCurveTo(170, y + wave, 340, y - wave, 512, y);
    wCtx.stroke();

    wbCtx.strokeStyle = i % 2 === 0 ? 'rgba(190,190,190,0.22)' : 'rgba(70,70,70,0.22)';
    wbCtx.lineWidth = 1.5;
    wbCtx.beginPath();
    wbCtx.moveTo(0, y);
    wbCtx.bezierCurveTo(170, y + wave, 340, y - wave, 512, y);
    wbCtx.stroke();
  }

  // 2. Coffee Grounds Texture & Bump
  const gCanvas = document.createElement('canvas');
  gCanvas.width = 256;
  gCanvas.height = 256;
  const gCtx = gCanvas.getContext('2d')!;
  const color = gCtx.createImageData(256, 256);
  const gbCanvas = document.createElement('canvas');
  gbCanvas.width = 256;
  gbCanvas.height = 256;
  const gbCtx = gbCanvas.getContext('2d')!;
  const bump = gbCtx.createImageData(256, 256);
  const paint = (index: number, rgb: number, height: number) => {
    color.data[index] = rgb >> 16;
    color.data[index + 1] = (rgb >> 8) & 255;
    color.data[index + 2] = rgb & 255;
    bump.data[index] = bump.data[index + 1] = bump.data[index + 2] = height;
    color.data[index + 3] = bump.data[index + 3] = 255;
  };
  for (let i = 0; i < color.data.length; i += 4) paint(i, 0x3b2416, 128);

  // Deterministic pseudo-random specks for realistic coffee bed
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 2400; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 0.8 + rand() * 2.2;
    const shade = rand();
    const rgb = shade > 0.72 ? 0x6e4223 : shade > 0.35 ? 0x4a2b19 : 0x26150c;
    const height = Math.floor(85 + shade * 130);
    for (let py = Math.max(0, Math.ceil(y - r)); py <= Math.min(255, y + r); py++) {
      for (let px = Math.max(0, Math.ceil(x - r)); px <= Math.min(255, x + r); px++) {
        if ((px - x) ** 2 + (py - y) ** 2 <= r * r) paint((py * 256 + px) * 4, rgb, height);
      }
    }
  }
  gCtx.putImageData(color, 0, 0);
  gbCtx.putImageData(bump, 0, 0);

  // 3. Carafe & French Press 800 ml Measurement Markings
  const scaleCanvas = document.createElement('canvas');
  scaleCanvas.width = 512;
  scaleCanvas.height = 256;
  const sCtx = scaleCanvas.getContext('2d')!;
  sCtx.clearRect(0, 0, 512, 256);
  sCtx.shadowColor = 'rgba(38, 28, 18, 0.42)';
  sCtx.shadowBlur = 3;
  sCtx.shadowOffsetY = 1;
  sCtx.strokeStyle = 'rgba(255, 252, 245, 0.94)';
  sCtx.fillStyle = 'rgba(255, 252, 245, 0.96)';
  sCtx.lineWidth = 3;
  sCtx.font = '600 19px "Space Grotesk", monospace';

  const marks = [
    { y: 38, label: '800 ml' },
    { y: 92, label: '600 ml' },
    { y: 146, label: '400 ml' },
    { y: 200, label: '200 ml' },
  ];
  marks.forEach((m) => {
    sCtx.beginPath();
    sCtx.moveTo(208, m.y);
    sCtx.lineTo(258, m.y);
    sCtx.stroke();
    sCtx.fillText(m.label, 270, m.y + 6);
  });
  // Intermediate 100 ml ticks (700, 500, 300, 100 ml)
  [65, 119, 173, 227].forEach((y) => {
    sCtx.beginPath();
    sCtx.moveTo(226, y);
    sCtx.lineTo(254, y);
    sCtx.stroke();
  });

  // 4. Soft Radial Contact Shadow
  const shCanvas = document.createElement('canvas');
  shCanvas.width = 256;
  shCanvas.height = 256;
  const shCtx = shCanvas.getContext('2d')!;
  const grad = shCtx.createRadialGradient(128, 128, 18, 128, 128, 124);
  grad.addColorStop(0, 'rgba(28, 22, 16, 0.52)');
  grad.addColorStop(0.55, 'rgba(28, 22, 16, 0.22)');
  grad.addColorStop(1, 'rgba(28, 22, 16, 0)');
  shCtx.fillStyle = grad;
  shCtx.fillRect(0, 0, 256, 256);

  // 5. Soft Procedural Steam Puff
  const stCanvas = document.createElement('canvas');
  stCanvas.width = 128;
  stCanvas.height = 128;
  const stCtx = stCanvas.getContext('2d')!;
  const stGrad = stCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  stGrad.addColorStop(0, 'rgba(255, 252, 248, 0.65)');
  stGrad.addColorStop(0.45, 'rgba(255, 250, 242, 0.28)');
  stGrad.addColorStop(1, 'rgba(255, 250, 242, 0)');
  stCtx.fillStyle = stGrad;
  stCtx.fillRect(0, 0, 128, 128);

  return { woodCanvas, woodBumpCanvas, gCanvas, gbCanvas, scaleCanvas, shCanvas, stCanvas };
}

// Share pixels across mounts. GPU objects and mutable displays belong to each renderer.
let staticCanvases: ReturnType<typeof drawStaticCanvases> | undefined;

export function createBrewProceduralTextures(maxAnisotropy: number): BrewProceduralTextures {
  staticCanvases ??= drawStaticCanvases();
  const { woodCanvas, woodBumpCanvas, gCanvas, gbCanvas, scaleCanvas, shCanvas, stCanvas } = staticCanvases;

  const woodAlbedo = new THREE.CanvasTexture(woodCanvas);
  woodAlbedo.colorSpace = THREE.SRGBColorSpace;
  woodAlbedo.wrapS = THREE.RepeatWrapping;
  woodAlbedo.wrapT = THREE.RepeatWrapping;
  woodAlbedo.repeat.set(3, 3);
  woodAlbedo.anisotropy = maxAnisotropy;

  const woodBump = new THREE.CanvasTexture(woodBumpCanvas);
  woodBump.wrapS = THREE.RepeatWrapping;
  woodBump.wrapT = THREE.RepeatWrapping;
  woodBump.repeat.set(3, 3);

  const groundsAlbedo = new THREE.CanvasTexture(gCanvas);
  groundsAlbedo.colorSpace = THREE.SRGBColorSpace;
  groundsAlbedo.anisotropy = maxAnisotropy;

  const groundsBump = new THREE.CanvasTexture(gbCanvas);

  const carafeScale = new THREE.CanvasTexture(scaleCanvas);
  carafeScale.colorSpace = THREE.SRGBColorSpace;
  carafeScale.anisotropy = maxAnisotropy;

  const contactShadow = new THREE.CanvasTexture(shCanvas);

  const steamPuff = new THREE.CanvasTexture(stCanvas);
  steamPuff.colorSpace = THREE.SRGBColorSpace;

  // 6. Dynamic Live OLED Digital Brew Scale Texture (512x128 for razor-sharp timer & gram digits)
  const ledCanvas = document.createElement('canvas');
  ledCanvas.width = 512;
  ledCanvas.height = 128;
  const lCtx = ledCanvas.getContext('2d')!;
  const scaleDisplay = new THREE.CanvasTexture(ledCanvas);
  scaleDisplay.colorSpace = THREE.SRGBColorSpace;
  scaleDisplay.anisotropy = maxAnisotropy;

  let lastDrawKey = '';
  const updateScaleDisplay = (timeStr: string, weightGrams: number, activeLabel: string) => {
    const roundedWeight = Math.max(0, Math.round(weightGrams * 10) / 10);
    const weightStr = `${roundedWeight.toFixed(1)} g`;
    const key = `${timeStr}|${weightStr}|${activeLabel}`;
    if (key === lastDrawKey) return;
    lastDrawKey = key;

    // Deep OLED screen background with subtle glass divider
    lCtx.fillStyle = '#0f0e0d';
    lCtx.fillRect(0, 0, 512, 128);

    lCtx.strokeStyle = 'rgba(255, 210, 165, 0.18)';
    lCtx.lineWidth = 2;
    lCtx.strokeRect(4, 4, 504, 120);

    // Subtle center vertical separator
    lCtx.beginPath();
    lCtx.moveTo(222, 22);
    lCtx.lineTo(222, 106);
    lCtx.stroke();

    // Left panel: Live Timer
    lCtx.textAlign = 'left';
    lCtx.fillStyle = '#a89f93';
    lCtx.font = '600 18px "Space Grotesk", monospace';
    lCtx.fillText('TIME', 26, 36);

    lCtx.fillStyle = '#fca962';
    lCtx.font = '700 48px "Space Grotesk", monospace';
    lCtx.fillText(timeStr, 24, 96);

    // Right panel: Live Weight in grams
    lCtx.textAlign = 'right';
    lCtx.fillStyle = '#a89f93';
    lCtx.font = '600 18px "Space Grotesk", monospace';
    lCtx.fillText(activeLabel.toUpperCase(), 486, 36);

    lCtx.fillStyle = '#ffffff';
    lCtx.font = '700 50px "Space Grotesk", monospace';
    lCtx.fillText(weightStr, 488, 96);

    scaleDisplay.needsUpdate = true;
  };

  // Initial 00:00 | 0.0 g reading
  updateScaleDisplay('00:00', 0, 'READY');

  // 7. Compact Mini-Scale OLED Textures (256x96) for Serving Cups 1 & 2
  const createMiniScaleDisplay = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 96;
    const ctx = canvas.getContext('2d')!;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = maxAnisotropy;
    return { ctx, texture };
  };

  const cupScale1 = createMiniScaleDisplay();
  const cupScale2 = createMiniScaleDisplay();
  const cupScaleDisplays = [cupScale1, cupScale2] as const;
  const lastCupDrawKeys = ['', ''];

  const updateCupScaleDisplay = (index: 0 | 1, weightGrams: number, label: string) => {
    const roundedWeight = Math.max(0, Math.round(weightGrams * 10) / 10);
    const weightStr = `${roundedWeight.toFixed(1)} g`;
    const upperLabel = label.toUpperCase();
    const key = `${weightStr}|${upperLabel}`;
    if (key === lastCupDrawKeys[index]) return;
    lastCupDrawKeys[index] = key;

    const { ctx, texture } = cupScaleDisplays[index];
    ctx.fillStyle = '#0f0e0d';
    ctx.fillRect(0, 0, 256, 96);

    ctx.strokeStyle = 'rgba(255, 210, 165, 0.18)';
    ctx.lineWidth = 2;
    ctx.strokeRect(3, 3, 250, 90);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#a89f93';
    ctx.font = '600 15px "Space Grotesk", monospace';
    ctx.fillText(upperLabel, 18, 30);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 36px "Space Grotesk", monospace';
    ctx.fillText(weightStr, 238, 76);

    texture.needsUpdate = true;
  };

  updateCupScaleDisplay(0, 0, 'READY');
  updateCupScaleDisplay(1, 0, 'READY');

  return {
    woodAlbedo,
    woodBump,
    groundsAlbedo,
    groundsBump,
    carafeScale,
    contactShadow,
    steamPuff,
    scaleDisplay,
    cupScaleDisplay1: cupScale1.texture,
    cupScaleDisplay2: cupScale2.texture,
    updateScaleDisplay,
    updateCupScaleDisplay,
    dispose: () => {
      woodAlbedo.dispose();
      woodBump.dispose();
      groundsAlbedo.dispose();
      groundsBump.dispose();
      carafeScale.dispose();
      contactShadow.dispose();
      steamPuff.dispose();
      scaleDisplay.dispose();
      cupScale1.texture.dispose();
      cupScale2.texture.dispose();
    },
  };
}
