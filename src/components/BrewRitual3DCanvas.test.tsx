// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { BrewRitual3DCanvas } from './BrewRitual3DCanvas.tsx';
import { buildBrewSceneRig } from './three/brewModels.ts';
import { createBrewProceduralTextures } from './three/brewTextures.ts';
import { TRANSLATIONS } from '../i18n/translations.ts';
import { computeVesselVisualState } from '../lib/brewMath.ts';
import type { BrewVisualPhase } from '../types/brew.ts';

const gpu = vi.hoisted(() => ({
  render: vi.fn(), compileAsync: vi.fn(), compile: vi.fn(), shadows: [] as boolean[],
  probe: vi.fn(), scale: 1,
}));

// Keep the real scene graph, geometry, materials and damped OrbitControls.
vi.mock('three', async importOriginal => {
  const three = await importOriginal<typeof import('three')>();
  return {
    ...three,
    WebGLRenderer: class {
      domElement = document.createElement('canvas');
      shadowMap = { enabled: false, autoUpdate: true, needsUpdate: false };
      capabilities = { getMaxAnisotropy: () => 4 };
      set transmissionResolutionScale(value: number) { gpu.scale = value; }
      setSize() {}
      setPixelRatio() {}
      getContext() { return {}; }
      compileAsync = gpu.compileAsync;
      compile = gpu.compile;
      render(scene: THREE.Scene) {
        expect(this.shadowMap.autoUpdate).toBe(false);
        gpu.shadows.push(this.shadowMap.needsUpdate);
        this.shadowMap.needsUpdate = false;
        gpu.render(scene);
      }
      dispose() {}
    },
    PMREMGenerator: class {
      fromScene() { return { texture: new three.Texture(), dispose() {} }; }
      dispose() {}
    },
  };
});

const putImageData = vi.fn();
beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((type: string) => {
    if (type === 'webgl2') {
      gpu.probe();
      return { getExtension: () => null, getParameter: () => 'GPU' } as unknown as WebGL2RenderingContext;
    }
    return {
      beginPath() {}, moveTo() {}, bezierCurveTo() {}, lineTo() {}, stroke() {},
      fillRect() {}, clearRect() {}, strokeRect() {}, fillText() {},
      createRadialGradient: () => ({ addColorStop() {} }),
      createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      putImageData,
    } as unknown as CanvasRenderingContext2D;
  });
});

let mounted: ReturnType<typeof createRoot> | undefined;
afterEach(async () => {
  if (mounted) await act(async () => mounted?.unmount());
  mounted = undefined;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test('grounds use two pixel buffers and static canvases are shared without sharing OLEDs or GPU resources', () => {
  const a = createBrewProceduralTextures(2);
  const b = createBrewProceduralTextures(8);
  expect(putImageData).toHaveBeenCalledTimes(2);
  for (const name of ['woodAlbedo', 'woodBump', 'groundsAlbedo', 'groundsBump', 'steamPuff', 'contactShadow', 'carafeScale'] as const) {
    expect(a[name].image).toBe(b[name].image);
    expect(a[name]).not.toBe(b[name]);
  }
  for (const name of ['scaleDisplay', 'cupScaleDisplay1', 'cupScaleDisplay2'] as const) {
    expect(a[name].image).not.toBe(b[name].image);
  }
  expect(b.groundsAlbedo.anisotropy).toBe(8);
  a.dispose();
  b.dispose();
});

test.each(['v60', 'clever', 'frenchpress'] as const)('builds only %s with instanced ice and low-power glass', equipment => {
  const textures = createBrewProceduralTextures(4);
  for (const lowPower of [true, false]) {
    const rig = buildBrewSceneRig(textures, lowPower, equipment);
    expect('dripperGroup' in rig).toBe(equipment === 'v60');
    expect('cleverGroup' in rig).toBe(equipment === 'clever');
    expect('frenchPressGroup' in rig).toBe(equipment === 'frenchpress');
    expect('carafeGroup' in rig).toBe(equipment !== 'frenchpress');
    if ('coffeeLiquidMesh' in rig) expect(rig.coffeeLiquidMesh.geometry.type).toBe('CylinderGeometry');
    expect(rig.sourceIce.isInstancedMesh).toBe(true);
    expect(rig.servingCups.every(cup => cup.iceGroup.isInstancedMesh)).toBe(true);
    expect((rig.steamInstanced.material as THREE.Material).side).toBe(THREE.FrontSide);
    const physical = new Set<THREE.MeshPhysicalMaterial>();
    rig.root.traverse(obj => {
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshPhysicalMaterial) physical.add(obj.material);
    });
    expect([...physical].some(mat => mat.transmission > 0)).toBe(!lowPower);
    if (equipment === 'clever') {
      const tritan = [...physical].find(mat => mat.color.getHex() === 0x8d6748)!;
      expect(tritan.forceSinglePass).toBe(true);
      expect(tritan.opacity).toBe(lowPower ? 0.42 : 0.88);
    }
    rig.dispose();
  }
  textures.dispose();
});

test('the scene sleeps at rest, wakes for OLED, controls and motion, and suspends offscreen', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.spyOn(navigator, 'hardwareConcurrency', 'get').mockReturnValue(8);
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  let intersect!: (visible: boolean) => void;
  const disconnect = vi.fn();
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
      intersect = visible => callback([{ isIntersecting: visible }]);
    }
    observe() {}
    disconnect = disconnect;
  });
  const controls = vi.spyOn(OrbitControls.prototype, 'update');
  const root = createRoot(document.createElement('div'));
  mounted = root;
  const vesselState = computeVesselVisualState({
    milestones: [], activeStepIdx: 0, elapsedSec: 0, hasStarted: false, isComplete: false, brewWaterGrams: 300,
  });
  const unavailable = vi.fn();
  const show = (phase: BrewVisualPhase, paused = false, elapsedSec = 0, equipment: 'v60' | 'clever' | 'frenchpress' = 'v60') =>
    act(async () => root.render(<BrewRitual3DCanvas equipment={equipment} visualPhase={phase}
      paused={paused} vesselState={vesselState} milestones={[]} fillProgress={0.3} elapsedSec={elapsedSec}
      liveWeightGrams={0} coffeeDoseGrams={20} targetWaterGrams={300} roastName="Coffee" methodLabel="V60"
      lang="en" t={TRANSLATIONS.en} onUnavailable={unavailable} />));
  const advance = (ms: number) => vi.advanceTimersByTime(ms);
  const expectSleep = () => {
    advance(5000);
    const frames = gpu.render.mock.calls.length;
    expect(frames).toBeGreaterThan(0);
    advance(500);
    expect(gpu.render).toHaveBeenCalledTimes(frames);
    expect(unavailable).not.toHaveBeenCalled();
  };
  await show('idle');
  expect(gpu.compileAsync).toHaveBeenCalledOnce();
  expect(gpu.scale).toBe(0.5);
  expectSleep();
  expect(gpu.shadows[0]).toBe(true);
  const scene: THREE.Scene = gpu.render.mock.calls[0][0];
  const particles: THREE.InstancedMesh[] = [];
  scene.traverse(obj => { if (obj instanceof THREE.InstancedMesh) particles.push(obj); });
  expect(particles.every(mesh => !mesh.visible && mesh.instanceMatrix.version === 0)).toBe(true);
  gpu.render.mockClear();
  await show('idle', false, 1);
  advance(100);
  expect(gpu.render).toHaveBeenCalledOnce();
  expect(gpu.shadows.at(-1)).toBe(false);
  (controls.mock.contexts[0] as OrbitControls).dispatchEvent({ type: 'change' });
  advance(100);
  expect(gpu.render).toHaveBeenCalledTimes(2);
  await show('dosing');
  advance(1000);
  expect(particles.some(mesh => mesh.visible && mesh.instanceMatrix.version > 0)).toBe(true);
  expect(gpu.shadows.at(-1)).toBe(true);
  intersect(false);
  gpu.render.mockClear();
  await show('pouring');
  advance(500);
  expect(gpu.render).not.toHaveBeenCalled();
  intersect(true);
  advance(1000);
  expect(gpu.render.mock.calls.length).toBeGreaterThan(20);
  // During a pour the droplets, steam and bloom bubbles remain active.
  expect(particles.filter(mesh => mesh.visible)).toHaveLength(3);
  await show('waiting', true);
  expectSleep();
  await show('ready');
  expectSleep();
  gpu.compileAsync.mockRejectedValueOnce(new Error('unsupported driver'));
  await show('ready', false, 0, 'clever');
  expectSleep();
  await show('ready', false, 0, 'frenchpress');
  expectSleep();
  expect(gpu.probe).toHaveBeenCalledOnce();
  await act(async () => root.render(null));
  expect(disconnect).toHaveBeenCalledTimes(3);
});
