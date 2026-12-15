import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Icon } from './Icon.tsx';
import {
  calculateVesselFillRatio,
  computeVesselVisualState,
  computeBrewStateAtElapsedSec,
  type VesselVisualState,
  formatTime,
  resolveSceneAmbiance,
  type SceneAmbiancePreset,
} from '../lib/brewMath.ts';
import { createBrewProceduralTextures, type BrewProceduralTextures } from './three/brewTextures.ts';
import {
  BLOOM_BUBBLE_COUNT,
  buildBrewSceneRig,
  CARAFE_LIQUID_BASE_Y,
  CARAFE_MAX_LIQUID_HEIGHT,
  LIQUID_HEIGHT_SEGMENTS, LIQUID_RADIAL_SEGMENTS,
  carafeInnerRadiusAtY,
  CUP_SINGLE_POS,
  CUP_PAIR_POS,
  CUP_LIQUID_BASE,
  CUP_LIQUID_HEIGHT,
  MAX_ICE_CUBES,
  STREAM_HEIGHT_SEGMENTS, STREAM_RADIAL_SEGMENTS,
  DROPLET_COUNT,
  GROUNDS_PARTICLE_COUNT,
  STEAM_COUNT,
} from './three/brewModels.ts';
import type {
  BrewAgitationKind,
  BrewEquipmentKind,
  BrewMilestone,
  BrewVisualPhase,
  Language,
} from '../types/brew.ts';
import type { Translations } from '../i18n/translations.ts';

interface BrewRitual3DCanvasProps {
  onUnavailable: () => void;
  equipment: BrewEquipmentKind;
  visualPhase: BrewVisualPhase;
  paused?: boolean;
  activeStageKind?: BrewMilestone['stageKind'];
  vesselState: VesselVisualState;
  milestones: BrewMilestone[];
  fillProgress: number; // 0..1
  elapsedSec: number;
  liveWeightGrams: number;
  coffeeDoseGrams: number;
  targetWaterGrams: number;
  roastName: string;
  methodLabel: string;
  hasCoffeeDosed?: boolean;
  agitationKind?: BrewAgitationKind | null;
  ingredientOrder?: 'coffee_first' | 'water_first';
  isBloomWait?: boolean;
  isPourWait?: boolean;
  requestedCups?: number;
  lang: Language;
  t: Translations;
  onSaveToLog?: () => void;
  isMusicPlaying?: boolean;
  isMusicBuffering?: boolean;
  musicTrackTitle?: string;
  onToggleMusic?: () => void;
  onNextMusicTrack?: () => void;
}

// Pre-allocated scratch helpers outside the render loop (zero GC churn)
const _dummy = new THREE.Object3D();
const _spoutWorld = new THREE.Vector3();
const _dosingLipWorld = new THREE.Vector3();
const _bedTarget = new THREE.Vector3();
const _ctrlPt = new THREE.Vector3();
const _p0 = new THREE.Vector3();
const _p1 = new THREE.Vector3();
const _tangent = new THREE.Vector3();
const _normal = new THREE.Vector3();
const _binormal = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();
const _waterColor = new THREE.Color(0x99bcd8);
const _coffeeColor = new THREE.Color(0x421c0a);
const _waterEmissive = new THREE.Color(0x3b5870);
const _coffeeEmissive = new THREE.Color(0x381506);
const CUP_TUMBLER_Z_OFFSET = -0.07;

const vesselPreviewModes = [
  { stage: 'add_ice', phase: 'adding_ice', icon: 'cube_3d', scaleLabel: 'ICE' },
  { stage: 'bypass_water', phase: 'bypass_water', icon: 'water_drop', scaleLabel: 'BYPASS' },
  { stage: 'serve_cup', phase: 'serving', icon: 'local_cafe', scaleLabel: 'SERVE' },
] as const;

function iceCubeCount(additions: number, isCup = false): number {
  if (additions <= 0) return 0;
  if (isCup) return additions === 1 ? 7 : 11;
  return additions === 1 ? 9 : 15;
}

function iceDistance(index: number, count: number, radius: number, minRadius: number) {
  return THREE.MathUtils.lerp(minRadius, Math.max(minRadius + 0.04, radius - 0.14), Math.sqrt(index / Math.max(1, count - 1)));
}

function updateRestingIce(group: THREE.InstancedMesh, count: number, bottom: number, surface: number, radius: number, time: number, minRadius = 0) {
  group.visible = count > 0;
  if (!group.visible) return;
  const isWet = surface > bottom + 0.04;
  group.count = count;
  _dummy.scale.setScalar(1);
  for (let i = 0; i < count; i++) {
    const angle = i * 2.4;
    const layer = isWet ? 0 : Math.floor(i / 6);
    const layerIdx = isWet ? i : i % 6;
    const layerDenom = isWet ? Math.max(1, count - 1) : 5;
    const maxR = Math.max(minRadius + 0.04, radius - 0.14 - layer * 0.05);
    const distance = THREE.MathUtils.lerp(minRadius, maxR, Math.sqrt(layerIdx / layerDenom));
    const y = isWet
      ? surface + 0.032 + 0.016 * Math.sin(time * 1.7 + i)
      : bottom + 0.09 + layer * 0.155;
    _dummy.position.set(Math.cos(angle) * distance, y, Math.sin(angle) * distance);
    _dummy.rotation.set(0.14 * Math.sin(i), angle, 0.18 * Math.cos(i));
    _dummy.updateMatrix();
    group.setMatrixAt(i, _dummy.matrix);
  }
  group.instanceMatrix.needsUpdate = true;
}

let softwareWebGL: boolean | undefined;

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function detectLowPowerDevice(isSoftwareGl: boolean): boolean {
  if (isSoftwareGl) return true;
  const isNarrowMobile = typeof window !== 'undefined' && window.innerWidth < 768;
  const lowCores =
    typeof navigator !== 'undefined' &&
    typeof navigator.hardwareConcurrency === 'number' &&
    navigator.hardwareConcurrency <= 4;
  const reducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  return Boolean(isNarrowMobile || lowCores || reducedMotion);
}

export function BrewRitual3DCanvas({
  onUnavailable,
  equipment,
  visualPhase,
  paused = false,
  activeStageKind,
  vesselState,
  milestones,
  fillProgress,
  elapsedSec,
  liveWeightGrams,
  coffeeDoseGrams,
  targetWaterGrams,
  roastName,
  methodLabel,
  hasCoffeeDosed = true,
  agitationKind = null,
  ingredientOrder,
  isBloomWait = false,
  isPourWait = false,
  requestedCups,
  t,
  onSaveToLog,
  isMusicPlaying = false,
  isMusicBuffering = false,
  musicTrackTitle,
  onToggleMusic,
  onNextMusicTrack,
}: BrewRitual3DCanvasProps) {
  const [contextVersion, setContextVersion] = useState(0);
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const [previewOverride, setPreviewOverride] = useState<'auto' | BrewVisualPhase>('auto');
  const [isCinemaMode, setIsCinemaMode] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [ambiance, setAmbiance] = useState<SceneAmbiancePreset>(() => resolveSceneAmbiance());
  const wakeRef = useRef<(() => void) | null>(null);
  const scaleDisplayRef = useRef<BrewProceduralTextures['updateScaleDisplay'] | null>(null);
  const cupScaleDisplayRef = useRef<BrewProceduralTextures['updateCupScaleDisplay'] | null>(null);
  const applyAmbianceRef = useRef<((preset: SceneAmbiancePreset) => void) | null>(null);

  const resolvedOrder: 'coffee_first' | 'water_first' =
    ingredientOrder ?? (equipment === 'v60' ? 'coffee_first' : 'water_first');

  const effectivePhase: BrewVisualPhase =
    previewOverride === 'auto' ? visualPhase : previewOverride;

  // 800 ml vessel capacity scaling (e.g. 300 ml -> 37.5%, 266.66 ml -> 33.3%, >= 800 ml -> capped at 100%)
  const maxRecipeFill = calculateVesselFillRatio(targetWaterGrams);

  let effectiveFill =
    previewOverride === 'idle'
      ? 0
      : previewOverride === 'dosing'
        ? resolvedOrder === 'coffee_first'
          ? 0
          : maxRecipeFill
        : previewOverride === 'pouring'
          ? Math.max(fillProgress, maxRecipeFill * 0.65)
          : previewOverride === 'waiting' || previewOverride === 'agitating'
            ? Math.max(fillProgress, maxRecipeFill * 0.85)
            : previewOverride === 'draining'
              ? maxRecipeFill * 0.85
              : previewOverride === 'ready' || effectivePhase === 'ready'
                ? maxRecipeFill
                : Math.min(maxRecipeFill, fillProgress);

  const vesselPreview = vesselPreviewModes.find((mode) => mode.phase === previewOverride);
  let shownVessels = vesselState;
  let previewScaleWeight = targetWaterGrams;
  if (previewOverride !== 'auto') {
    let idx = -1;
    if (vesselPreview) {
      idx = milestones.findIndex((step) => step.stageKind === vesselPreview.stage);
    } else if (previewOverride === 'dosing') {
      idx = milestones.findIndex((step) => step.stageKind === 'dose_coffee');
    } else if (previewOverride === 'pouring') {
      idx = milestones.findIndex((step) => step.stageKind === 'pour_water');
    } else if (previewOverride === 'agitating') {
      idx = milestones.findIndex(
        (step) => step.stageKind === 'swirl' || step.stageKind === 'stir' || step.stageKind === 'break_crust'
      );
      if (idx < 0) idx = milestones.map((step) => step.stageKind).lastIndexOf('pour_water');
    } else if (previewOverride === 'draining') {
      idx = milestones.findIndex(
        (step) => step.stageKind === 'release' || step.stageKind === 'plunge'
      );
      if (idx < 0) idx = milestones.map((step) => step.stageKind).lastIndexOf('steep');
      if (idx < 0) idx = milestones.map((step) => step.stageKind).lastIndexOf('pour_water');
    } else if (previewOverride === 'waiting') {
      idx = milestones.findIndex((step) => step.stageKind === 'steep');
      if (idx < 0) {
        idx = milestones.findIndex((step) => step.stageKind === 'pour_water' && (step.waitDurationSec ?? 0) > 0);
      }
      if (idx < 0) idx = milestones.map((step) => step.stageKind).lastIndexOf('pour_water');
    }
    if (idx < 0) idx = previewOverride === 'dosing' ? 0 : Math.max(0, milestones.length - 1);
    const step = milestones[idx];
    const previewStart = previewOverride === 'waiting' && step?.stageKind === 'pour_water'
      ? step.pourEndSec ?? step.startSec : step?.startSec ?? 0;
    const midpoint = step ? (previewStart + step.endSec) / 2 : 0;
    shownVessels = computeVesselVisualState({
      milestones, activeStepIdx: idx, elapsedSec: midpoint, hasStarted: previewOverride !== 'idle',
      isComplete: previewOverride === 'ready', brewWaterGrams: targetWaterGrams, equipment,
      requestedCups,
    });
    if (vesselPreview && step) {
      const previewWeight = computeBrewStateAtElapsedSec({ milestones, elapsedSec: midpoint,
        targetDurationSec: milestones[milestones.length - 1].endSec, waterGrams: targetWaterGrams });
      previewScaleWeight = previewWeight.currentWeightGrams;
      effectiveFill = calculateVesselFillRatio(
        Math.max(0, previewScaleWeight - shownVessels.carafeBypassAddedMl - shownVessels.carafeIceGrams)
      );
    }
  }

  const effectiveHasCoffee =
    previewOverride === 'auto'
      ? hasCoffeeDosed
      : previewOverride === 'idle'
        ? false
        : previewOverride === 'dosing'
          ? true
          : previewOverride === 'pouring'
            ? resolvedOrder === 'coffee_first'
            : true;

  // Compute live weight shown on the 3D digital scale LCD
  const effectiveScaleWeight =
    previewOverride === 'auto'
      ? liveWeightGrams
      : previewOverride === 'idle'
        ? 0
        : previewOverride === 'dosing'
          ? resolvedOrder === 'coffee_first'
            ? coffeeDoseGrams
            : targetWaterGrams + coffeeDoseGrams
          : previewOverride === 'pouring'
            ? Math.round(targetWaterGrams * 0.65 * 10) / 10
            : previewOverride === 'ready' ? (milestones.at(-1)?.targetWeightGrams ?? targetWaterGrams) : previewScaleWeight;

  const activeBloomWait = previewOverride === 'auto' && effectivePhase === 'waiting' && isBloomWait;
  const activePourWait = previewOverride === 'auto' && effectivePhase === 'waiting' && isPourWait;

  const activeVesselMode = vesselPreviewModes.find((mode) => mode.phase === effectivePhase);
  const effectiveScaleLabel = activeVesselMode?.scaleLabel ?? (
    effectivePhase === 'idle'
      ? 'READY'
      : effectivePhase === 'dosing'
        ? 'DOSE'
        : effectivePhase === 'pouring'
          ? 'POUR'
          : effectivePhase === 'agitating'
            ? agitationKind === 'break_crust'
              ? 'CRUST'
              : agitationKind === 'stir'
                ? 'STIR'
                : 'SWIRL'
            : effectivePhase === 'draining'
              ? equipment === 'frenchpress'
                ? 'PLUNGE'
                : 'VALVE'
              : effectivePhase === 'ready'
                ? 'DONE'
                : activeBloomWait
                  ? 'BLOOM'
                  : activePourWait
                    ? 'WAIT'
                    : 'STEEP');

  // Mutable ref read by the WebGL loop without tearing down the canvas
  const pausedIce = previewOverride === 'auto' && effectivePhase === 'waiting' && activeStageKind === 'add_ice';
  const splitCupIce =
    shownVessels.cupCount === 2 &&
    milestones.filter((m) => m.stageKind === 'add_ice' && m.targetVessel === 'cup').length === 1;
  const sceneStateRef = useRef({
    equipment,
    phase: effectivePhase,
    paused: paused && previewOverride === 'auto',
    vessels: shownVessels,
    previewIce: previewOverride === 'adding_ice',
    pausedIce,
    splitCupIce,
    fill: effectiveFill,
    maxFill: maxRecipeFill,
    hasCoffee: effectiveHasCoffee,
    agitationKind,
    ingredientOrder: resolvedOrder,
    isBloomWait: activeBloomWait,
    userOrbiting: false,
    isMusicPlaying,
    onToggleMusic,
  });

  useEffect(() => {
    const prevPhase = sceneStateRef.current.phase;
    sceneStateRef.current.equipment = equipment;
    sceneStateRef.current.phase = effectivePhase;
    sceneStateRef.current.paused = paused && previewOverride === 'auto';
    sceneStateRef.current.fill = effectiveFill;
    sceneStateRef.current.vessels = shownVessels;
    sceneStateRef.current.previewIce = previewOverride === 'adding_ice';
    sceneStateRef.current.pausedIce = pausedIce;
    sceneStateRef.current.splitCupIce = splitCupIce;
    sceneStateRef.current.maxFill = maxRecipeFill;
    sceneStateRef.current.hasCoffee = effectiveHasCoffee;
    sceneStateRef.current.agitationKind = agitationKind;
    sceneStateRef.current.ingredientOrder = resolvedOrder;
    sceneStateRef.current.isBloomWait = activeBloomWait;
    sceneStateRef.current.isMusicPlaying = isMusicPlaying;
    sceneStateRef.current.onToggleMusic = onToggleMusic;
    if (prevPhase !== effectivePhase) {
      sceneStateRef.current.userOrbiting = false;
    }
    wakeRef.current?.();
  }, [
    equipment,
    effectivePhase,
    paused,
    shownVessels,
    previewOverride,
    pausedIce,
    splitCupIce,
    effectiveFill,
    maxRecipeFill,
    effectiveHasCoffee,
    agitationKind,
    resolvedOrder,
    activeBloomWait,
    isMusicPlaying,
    onToggleMusic,
  ]);

  // Refresh morning vs evening cafe-bar ambiance if clock crosses 06:00 or 19:00
  useEffect(() => {
    const intervalId = window.setInterval(() => {
      const next = resolveSceneAmbiance();
      setAmbiance((prev) => (prev.mode === next.mode ? prev : next));
    }, 60_000);
    return () => window.clearInterval(intervalId);
  }, []);

  useEffect(() => {
    applyAmbianceRef.current?.(ambiance);
  }, [ambiance]);

  // Keyboard shortcut 'H' to toggle collapsible dock in Cinema mode
  useEffect(() => {
    if (!isCinemaMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      } else if (e.key === 'Escape') {
        setIsCinemaMode(false);
        setDockCollapsed(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isCinemaMode]);

  // Initialize Three.js once per equipment type
  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    softwareWebGL ??= detectSoftwareWebGL();
    const isSoftwareGl = softwareWebGL;
    const isLowPower = detectLowPowerDevice(isSoftwareGl);
    const initialAmbiance = resolveSceneAmbiance();

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(initialAmbiance.bgHex);
    scene.fog = new THREE.Fog(initialAmbiance.bgHex, 9.5, 22);
    scene.environmentIntensity = initialAmbiance.envIntensity;

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 40);
    const idleCameraPosition = new THREE.Vector3(0.18, 7.85, 3.3);
    const idleCameraTarget = new THREE.Vector3(0.05, 0.98, -1.0);
    camera.position.copy(idleCameraPosition);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      onUnavailable();
      return;
    }
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = initialAmbiance.exposure;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : isLowPower ? Math.min(window.devicePixelRatio, 1.35) : Math.min(window.devicePixelRatio, 2)
    );
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    if (!isLowPower) renderer.transmissionResolutionScale = 0.5;
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    let envRT: THREE.WebGLRenderTarget;
    try {
      envRT = pmremGenerator.fromScene(roomEnv, 0.04);
      scene.environment = envRT.texture;
    } catch {
      renderer.dispose();
      renderer.domElement.remove();
      onUnavailable();
      return;
    } finally {
      roomEnv.dispose();
      pmremGenerator.dispose();
    }

    const hemiLight = new THREE.HemisphereLight(
      initialAmbiance.hemiSky,
      initialAmbiance.hemiGround,
      initialAmbiance.hemiIntensity
    );
    hemiLight.position.set(0, 8, 0);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(
      initialAmbiance.keyColor,
      initialAmbiance.keyIntensity
    );
    keyLight.position.set(...initialAmbiance.keyPosition);
    const shadowSize = isLowPower ? 512 : 1024;
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = shadowSize;
    keyLight.shadow.mapSize.height = shadowSize;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 18;
    const d = 4.4;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(
      initialAmbiance.rimColor,
      initialAmbiance.rimIntensity
    );
    rimLight.position.set(-4.2, 4.6, -3.5);
    scene.add(rimLight);

    const cafeAccentLight = new THREE.PointLight(
      0xffa652,
      initialAmbiance.cafeAccentIntensity,
      10,
      1.6
    );
    cafeAccentLight.position.set(-1.2, 3.6, 1.8);
    scene.add(cafeAccentLight);

    applyAmbianceRef.current = (preset: SceneAmbiancePreset) => {
      (scene.background as THREE.Color).setHex(preset.bgHex);
      if (scene.fog instanceof THREE.Fog) {
        scene.fog.color.setHex(preset.bgHex);
      }
      scene.environmentIntensity = preset.envIntensity;
      renderer.toneMappingExposure = preset.exposure;
      hemiLight.color.setHex(preset.hemiSky);
      hemiLight.groundColor.setHex(preset.hemiGround);
      hemiLight.intensity = preset.hemiIntensity;
      keyLight.color.setHex(preset.keyColor);
      keyLight.intensity = preset.keyIntensity;
      keyLight.position.set(...preset.keyPosition);
      renderer.shadowMap.needsUpdate = true;
      wakeRef.current?.();
      rimLight.color.setHex(preset.rimColor);
      rimLight.intensity = preset.rimIntensity;
      cafeAccentLight.intensity = preset.cafeAccentIntensity;
    };

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 2.8;
    controls.maxDistance = 8.8;
    controls.minPolarAngle = 0.35;
    controls.maxPolarAngle = Math.PI / 2 - 0.06;
    controls.target.copy(idleCameraTarget);
    controls.update();

    const onControlStart = () => {
      sceneStateRef.current.userOrbiting = true;
    };
    controls.addEventListener('start', onControlStart);

    // Click-to-toggle raycasting for the 3D vinyl turntable
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let pointerDownPos: { x: number; y: number } | null = null;
    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      if (!pointerDownPos || !sceneStateRef.current.onToggleMusic) {
        pointerDownPos = null;
        return;
      }
      const dx = e.clientX - pointerDownPos.x;
      const dy = e.clientY - pointerDownPos.y;
      pointerDownPos = null;
      if (dx * dx + dy * dy > 36) return;
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const [hit] = raycaster.intersectObject(rig.vinyl.hitBox, false);
      if (!hit) return;

      // Ignore clicks through opaque equipment in front of the turntable.
      raycaster.far = hit.distance;
      const foregroundMeshes: THREE.Mesh[] = [];
      for (const object of rig.root.children) {
        if (object === rig.vinyl.group) continue;
        object.traverseVisible((child) => {
          if (child instanceof THREE.Mesh) foregroundMeshes.push(child);
        });
      }
      const isObscured = raycaster.intersectObjects(foregroundMeshes, false).some(({ object, face }) => {
        const { material } = object as THREE.Mesh;
        const surface = Array.isArray(material) ? material[face?.materialIndex ?? 0] : material;
        return surface?.visible && !surface.transparent;
      });
      raycaster.far = Infinity;
      if (!isObscured) sceneStateRef.current.onToggleMusic();
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const textures = createBrewProceduralTextures(maxAniso);
    scaleDisplayRef.current = textures.updateScaleDisplay;
    cupScaleDisplayRef.current = textures.updateCupScaleDisplay;
    const rig = buildBrewSceneRig(textures, isLowPower, equipment);
    const activeDropletCount = isLowPower ? Math.ceil(DROPLET_COUNT * 0.5) : DROPLET_COUNT;
    const activeGroundsCount = isLowPower ? Math.ceil(GROUNDS_PARTICLE_COUNT * 0.5) : GROUNDS_PARTICLE_COUNT;
    const activeSteamCount = isLowPower ? Math.ceil(STEAM_COUNT * 0.5) : STEAM_COUNT;
    const activeBubbleCount = isLowPower ? Math.ceil(BLOOM_BUBBLE_COUNT * 0.5) : BLOOM_BUBBLE_COUNT;
    rig.dripInstanced.count = activeDropletCount;
    rig.groundsInstanced.count = activeGroundsCount;
    rig.steamInstanced.count = activeSteamCount;
    if (rig.equipment === 'v60') rig.bloomBubblesInstanced.count = activeBubbleCount;
    scene.add(rig.root);

    // Both streams use the same cylinder topology and independent vertex buffers.
    const radialSegs = STREAM_RADIAL_SEGMENTS;
    const heightSegs = STREAM_HEIGHT_SEGMENTS;

    const liquidRadialSegs = LIQUID_RADIAL_SEGMENTS;
    const liquidHeightSegs = LIQUID_HEIGHT_SEGMENTS;
    const liquidSin = new Float32Array(liquidRadialSegs + 1);
    const liquidCos = new Float32Array(liquidRadialSegs + 1);
    for (let ix = 0; ix <= liquidRadialSegs; ix++) {
      const theta = (ix / liquidRadialSegs) * Math.PI * 2;
      liquidSin[ix] = Math.sin(theta);
      liquidCos[ix] = Math.cos(theta);
    }
    let lastLiquidDeformLevel = -1;

    // Pre-seed deterministic phases for droplets, coffee grounds grains & steam
    const dropPhases = new Float32Array(DROPLET_COUNT);
    for (let i = 0; i < DROPLET_COUNT; i++) dropPhases[i] = i / DROPLET_COUNT;

    const grainSeeds = new Float32Array(GROUNDS_PARTICLE_COUNT * 4);
    for (let i = 0; i < GROUNDS_PARTICLE_COUNT; i++) {
      grainSeeds[i * 4] = i / GROUNDS_PARTICLE_COUNT;
      grainSeeds[i * 4 + 1] = (((i * 61) % 100) / 100 - 0.5) * 0.24; // spread X
      grainSeeds[i * 4 + 2] = (((i * 29) % 100) / 100 - 0.5) * 0.24; // spread Z
      grainSeeds[i * 4 + 3] = 0.65 + ((i * 19) % 100) / 140; // grain scale
    }

    const steamSeeds = new Float32Array(STEAM_COUNT * 3);
    for (let i = 0; i < STEAM_COUNT; i++) {
      steamSeeds[i * 3] = i / STEAM_COUNT;
      steamSeeds[i * 3 + 1] = ((i * 73) % 100) / 100 - 0.5;
      steamSeeds[i * 3 + 2] = ((i * 37) % 100) / 100 - 0.5;
    }

    const bubbleSeeds = new Float32Array(BLOOM_BUBBLE_COUNT * 4);
    for (let i = 0; i < BLOOM_BUBBLE_COUNT; i++) {
      bubbleSeeds[i * 4] = i / BLOOM_BUBBLE_COUNT;
      bubbleSeeds[i * 4 + 1] = ((i * 137.5) % 360) * (Math.PI / 180);
      bubbleSeeds[i * 4 + 2] = 0.06 + ((i * 43) % 100) / 360;
      bubbleSeeds[i * 4 + 3] = 0.55 + ((i * 29) % 100) / 140;
    }

    const resizeObserver = new ResizeObserver(() => {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      wakeRef.current?.();
    });
    resizeObserver.observe(container);

    // Kinematic state variables — initialized cleanly to IDLE (zero pouring on open!)
    let kettlePosX = 2.38;
    let kettlePosY = 0.08;
    let kettlePosZ = 0.05;
    let kettleRotZ = 0;

    let dosingX = -2.25;
    let dosingY = 0.05;
    let dosingZ = 0.95;
    let dosingRotZ = 0;

    // V60 dripper & bloom dome state
    let v60X = 0;
    let v60Y = 1.69;
    let v60Z = -0.14;
    let v60BedDomeScaleY = 0.04;

    // Clever dripper & lid state (starts seated on main scale in IDLE; carafe parks on left dish)
    let cleverX = rig.equipment === 'clever' ? 0 : -2.05;
    let cleverY = rig.equipment === 'clever' ? 0.295 : 0.055;
    let cleverZ = rig.equipment === 'clever' ? -0.14 : -0.12;
    let cleverLidX = rig.equipment === 'clever' ? -0.85 : 0;
    let cleverLidY = rig.equipment === 'clever' ? -0.22 : 1.24;
    let cleverLidZ = rig.equipment === 'clever' ? -1.48 : 0;
    let cleverSlurryLevel = 0;
    let cleverCoffeeMix = 0; // 0 = hot water, 1 = steeped coffee
    if (rig.equipment === 'clever') {
      rig.cleverGroup.position.set(cleverX, cleverY, cleverZ);
      rig.carafeGroup.position.set(-2.05, 0.055, -0.12);
    }

    // French Press lid & plunger state
    let fpLidX = -2.05;
    let fpLidY = -0.22; // parked on left ceramic dish while open
    let fpLidZ = 0.02;
    let fpPlungerY = 0; // 0 = UP, -1.16 = PLUNGED DOWN
    let fpLiquidLevel = 0;
    let fpCoffeeMix = 0;

    // Shared carafe liquid & stream
    let carafeLiquidLevel = 0;
    let streamAlpha = 0;
    const cupFills = [0, 0];
    let iceProgress: number | null = null;
    let iceTime = 0;
    let vinylSpinSpeed = 0;

    // Only these transforms can move a shadow caster. Compare local transforms
    // so camera movement and liquid/particle effects reuse the same depth map.
    const movingCasters = [
      rig.kettleGroup, rig.dosingCupGroup, ...rig.servingCups.map(cup => cup.group),
      ...(rig.equipment === 'v60' ? [rig.dripperGroup]
        : rig.equipment === 'clever' ? [rig.cleverGroup, rig.cleverLidGroup]
        : [rig.frenchPressGroup, rig.fpLidGroup, rig.fpPlungerGroup]),
    ].map(group => ({ group, matrix: new THREE.Matrix4(), visible: false }));

    let inView = true;
    let compiling = true;
    let frameId: number | null = null;
    let disposed = false;
    let contextLost = false;
    let restoreTimer: number | undefined;
    let lastTime = performance.now();
    let elapsed = 0;

    const updateParabolicStream = (
      timeSec: number,
      radiusScale: number,
      targetX: number,
      targetY: number,
      targetZ: number,
      spiralRadius: number,
      source = rig.spoutTipMarker,
      geometry = rig.waterStreamMesh.geometry
    ) => {
      const streamPosAttr = geometry.attributes.position;
      const normals = geometry.attributes.normal;
      source.getWorldPosition(_spoutWorld);
      _bedTarget.set(
        targetX + Math.cos(timeSec * 2.1) * spiralRadius,
        targetY,
        targetZ + Math.sin(timeSec * 2.1) * spiralRadius
      );
      _ctrlPt.set(
        THREE.MathUtils.lerp(_spoutWorld.x, _bedTarget.x, 0.65),
        _spoutWorld.y - 0.14,
        THREE.MathUtils.lerp(_spoutWorld.z, _bedTarget.z, 0.55)
      );

      let vertIdx = 0;
      for (let iy = 0; iy <= heightSegs; iy++) {
        const u = iy / heightSegs;
        const inv = 1 - u;
        _p0.set(
          inv * inv * _spoutWorld.x + 2 * inv * u * _ctrlPt.x + u * u * _bedTarget.x,
          inv * inv * _spoutWorld.y + 2 * inv * u * _ctrlPt.y + u * u * _bedTarget.y,
          inv * inv * _spoutWorld.z + 2 * inv * u * _ctrlPt.z + u * u * _bedTarget.z
        );
        _tangent
          .set(
            2 * inv * (_ctrlPt.x - _spoutWorld.x) + 2 * u * (_bedTarget.x - _ctrlPt.x),
            2 * inv * (_ctrlPt.y - _spoutWorld.y) + 2 * u * (_bedTarget.y - _ctrlPt.y),
            2 * inv * (_ctrlPt.z - _spoutWorld.z) + 2 * u * (_bedTarget.z - _ctrlPt.z)
          )
          .normalize();

        _normal.crossVectors(_tangent, _up);
        if (_normal.lengthSq() < 0.0001) _normal.set(1, 0, 0);
        else _normal.normalize();
        _binormal.crossVectors(_normal, _tangent).normalize();

        const shimmer = 1 + Math.sin(u * 14 - timeSec * 18) * 0.14;
        const rad = THREE.MathUtils.lerp(0.036, 0.022, u) * shimmer * radiusScale;

        for (let ix = 0; ix <= radialSegs; ix++) {
          const theta = (ix / radialSegs) * Math.PI * 2;
          const ct = Math.cos(theta) * rad;
          const st = Math.sin(theta) * rad;
          _p1
            .copy(_p0)
            .addScaledVector(_normal, ct)
            .addScaledVector(_binormal, st);
          streamPosAttr.setXYZ(vertIdx, _p1.x, _p1.y, _p1.z);
          _p1.sub(_p0).normalize();
          normals.setXYZ(vertIdx++, _p1.x, _p1.y, _p1.z);
        }
      }
      streamPosAttr.needsUpdate = true;
      normals.needsUpdate = true;
    };

    const gl = renderer.getContext() as WebGL2RenderingContext;
    let pendingFence: WebGLSync | null = null;
    const clearFence = () => {
      if (pendingFence) gl.deleteSync(pendingFence);
      pendingFence = null;
    };
    const pollFrame = () => {
      if (disposed || contextLost || document.hidden || !inView) return;
      if (pendingFence && gl.getSyncParameter(pendingFence, gl.SYNC_STATUS) === gl.UNSIGNALED) {
        frameId = window.setTimeout(pollFrame, 5);
      } else {
        clearFence();
        frameId = window.setTimeout(tick, 80);
      }
    };

    const wake = () => {
      if (disposed || contextLost || document.hidden || !inView || compiling || frameId !== null) return;
      if (isSoftwareGl) frameId = window.setTimeout(tick, 0);
      else frameId = window.requestAnimationFrame(tick);
    };

    // OrbitControls also emits change synchronously from update(). In that
    // case the current frame owns scheduling (including the software GPU fence).
    let updatingControls = false;
    const onControlsChange = () => {
      if (!updatingControls) wake();
    };

    const tick = () => {
      frameId = null;
      if (disposed || contextLost || document.hidden || !inView) return;
      try {
        renderFrame();
      } catch {
        onUnavailable();
      }
    };

    let settling = false;
    const damp = (value: number, target: number, rate: number, dt: number) => {
      const next = THREE.MathUtils.damp(value, target, rate, dt);
      if (Math.abs(next - target) < 0.0001) return target;
      settling = true;
      return next;
    };

    const renderFrame = () => {
      settling = false;
      const now = performance.now();
      const dt = Math.min(isSoftwareGl ? 0.28 : 0.06, (now - lastTime) / 1000);
      lastTime = now;
      if (!sceneStateRef.current.paused) elapsed += dt;

      const {
        phase,
        fill,
        maxFill,
        vessels,
        previewIce,
        pausedIce,
        splitCupIce: isSplitCupIce,
        hasCoffee,
        agitationKind: activeAgitation,
        isBloomWait: bloomWaitActive,
      } = sceneStateRef.current;

      const isIdle = phase === 'idle';
      const isDosing = phase === 'dosing';
      const isPouring = phase === 'pouring';
      const isWaiting = phase === 'waiting';
      const isAgitating = phase === 'agitating';
      const isDraining = phase === 'draining';
      const isReady = phase === 'ready';

      const isIce = phase === 'adding_ice' || pausedIce;
      const isBypass = phase === 'bypass_water';
      const isServing = phase === 'serving';
      const targetCup = vessels.activeTargetVessel === 'cup';
      const activeIdx: 0 | 1 = vessels.activeCupIndex ?? 0;
      const cup0Target = vessels.cupCount === 2 ? CUP_PAIR_POS[0] : CUP_SINGLE_POS;
      const activeCupTargetPos = activeIdx === 1 ? CUP_PAIR_POS[1] : cup0Target;
      const activeCupWorldX = rig.servingCups[activeIdx].group.position.x || activeCupTargetPos.x;
      const activeCupWorldZ = (rig.servingCups[activeIdx].group.position.z || activeCupTargetPos.z) + CUP_TUMBLER_Z_OFFSET;
      const activeCupSurface = CUP_LIQUID_BASE + cupFills[activeIdx] * CUP_LIQUID_HEIGHT;

      const pourFromKettle = isPouring || isBypass;
      const retained = 1 - vessels.carafeServedFraction;
      const bypassFill = vessels.carafeBypassAddedMl / 800;
      const wetFill = Math.min(1, (fill + bypassFill) * retained);
      const poseRate = isSoftwareGl ? 15 : 5.6;

      // ================================================================
      // 1. Gooseneck Kettle Kinematics (NEVER pours in idle/dosing/waiting/ready!)
      // ================================================================
      const spiralAmt = isBypass ? 0.02 : rig.equipment === 'v60' ? 0.11 : 0.04;
      const spiralX = isPouring ? Math.cos(elapsed * 2.1) * spiralAmt : 0;
      const spiralZ = isPouring ? Math.sin(elapsed * 2.1) * spiralAmt : 0;

      // Pour target coordinate depends on equipment vessel position (Clever sits on main scale during pour!)
      const pourVesselX = isBypass ? (targetCup ? activeCupWorldX : 0) : 0;
      const pourVesselY = isBypass ? (targetCup ? 1.55 : rig.equipment === 'frenchpress' ? 2.25 : 1.75) :
        rig.equipment === 'clever'
          ? 1.78
          : rig.equipment === 'frenchpress'
            ? 2.2
            : 2.26;
      const pourVesselZ = isBypass ? (targetCup ? activeCupWorldZ : -0.14) : -0.14;

      const targetKettleX = pourFromKettle ? pourVesselX + 2.02 + spiralX : 2.38;
      const targetKettleY = pourFromKettle ? pourVesselY + Math.sin(elapsed * 3.0) * 0.025 : 0.08;
      const targetKettleZ = pourFromKettle ? pourVesselZ + spiralZ : 0.05;
      const targetKettleTilt = pourFromKettle ? 0.36 : 0.0;

      kettlePosX = damp(kettlePosX, targetKettleX, poseRate, dt);
      kettlePosY = damp(kettlePosY, targetKettleY, poseRate, dt);
      kettlePosZ = damp(kettlePosZ, targetKettleZ, poseRate, dt);
      kettleRotZ = damp(kettleRotZ, targetKettleTilt, poseRate, dt);

      rig.kettleGroup.position.set(kettlePosX, kettlePosY, kettlePosZ);
      rig.kettleGroup.rotation.z = kettleRotZ;
      rig.kettleGroup.updateMatrixWorld(true);

      // Parabolic Water Stream (ONLY visible when actively pouring!)
      const kettleHighEnough = pourFromKettle && kettlePosY > 1.2 && Math.abs(kettlePosX - targetKettleX) < 0.35;
      streamAlpha = damp(
        streamAlpha,
        kettleHighEnough ? 1 : 0,
        isSoftwareGl ? 18 : 10,
        dt
      );
      rig.waterStreamMesh.visible = streamAlpha > 0.04;
      if (rig.waterStreamMesh.visible) {
        const streamTargetY = isBypass
          ? targetCup ? activeCupSurface
            : rig.equipment === 'frenchpress' ? 0.48 + fpLiquidLevel * 1.42
            : rig.carafeGroup.position.y + CARAFE_LIQUID_BASE_Y + carafeLiquidLevel * CARAFE_MAX_LIQUID_HEIGHT
          : rig.equipment === 'clever'
            ? rig.cleverGroup.position.y + 0.86
            : rig.equipment === 'frenchpress'
              ? 1.15
              : rig.dripperGroup.position.y + 0.56;
        updateParabolicStream(
          elapsed,
          streamAlpha,
          pourVesselX,
          streamTargetY,
          pourVesselZ,
          spiralAmt
        );
        const sMat = rig.waterStreamMesh.material as THREE.MeshPhysicalMaterial;
        sMat.opacity = 0.9 * streamAlpha;
      }

      // ================================================================
      // 2. Coffee Grounds Dosing Cup & Falling Coffee Particles Animation
      // ================================================================
      const doseTargetX = 0;
      const doseTargetZ = -0.14;
      const dosePourY =
        rig.equipment === 'clever'
          ? 2.08
          : rig.equipment === 'frenchpress'
            ? 2.68
            : 3.12;
      const doseLandingY =
        rig.equipment === 'clever'
          ? 1.25
          : rig.equipment === 'frenchpress'
            ? 1.65
            : 2.22;

      rig.dosingCupGroup.visible = isDosing || dosingY > 0.35;
      const targetDoseX = isDosing ? doseTargetX - 0.72 : -2.6;
      const targetDoseY = isDosing ? dosePourY + Math.sin(elapsed * 4) * 0.03 : 0.05;
      const targetDoseZ = isDosing ? doseTargetZ : 1.05;
      const targetDoseRotZ = isDosing ? -1.18 : 0;

      dosingX = damp(dosingX, targetDoseX, poseRate, dt);
      dosingY = damp(dosingY, targetDoseY, poseRate, dt);
      dosingZ = damp(dosingZ, targetDoseZ, poseRate, dt);
      dosingRotZ = damp(dosingRotZ, targetDoseRotZ, poseRate, dt);

      rig.dosingCupGroup.position.set(dosingX, dosingY, dosingZ);
      rig.dosingCupGroup.rotation.z = dosingRotZ;
      rig.dosingCupGroup.updateMatrixWorld(true);

      // Falling coffee grounds particles (only active when dosing cup is tilted!)
      const showGrains = isDosing && Math.abs(dosingRotZ) > 0.55;
      rig.groundsInstanced.visible = showGrains;
      if (showGrains) {
        rig.dosingLipMarker.getWorldPosition(_dosingLipWorld);
        for (let i = 0; i < activeGroundsCount; i++) {
          const p = (grainSeeds[i * 4] + elapsed * 1.95) % 1;
          const sx = grainSeeds[i * 4 + 1];
          const sz = grainSeeds[i * 4 + 2];
          const gScale = grainSeeds[i * 4 + 3];
          const x = THREE.MathUtils.lerp(_dosingLipWorld.x, doseTargetX + sx, p);
          const y = THREE.MathUtils.lerp(_dosingLipWorld.y, doseLandingY, p * p);
          const z = THREE.MathUtils.lerp(_dosingLipWorld.z, doseTargetZ + sz, p);
          _dummy.position.set(x, y, z);
          _dummy.rotation.set(elapsed * 4 + i, elapsed * 3 + i, 0);
          _dummy.scale.setScalar(gScale * (1 - p * 0.2));
          _dummy.updateMatrix();
          rig.groundsInstanced.setMatrixAt(i, _dummy.matrix);
        }
        rig.groundsInstanced.instanceMatrix.needsUpdate = true;
      }

      // ================================================================
      // 3. Equipment-Specific Kinematics & Liquids
      // ================================================================
      let dripsActive = false;
      let dripTopY = 1.7;
      let dripBotY = 0.5;
      let dripRate = 0;
      let steamOriginX = 0;
      let steamOriginY = 2.4;
      let steamOriginZ = -0.14;
      let steamIntensity = 0;

      if (rig.equipment === 'v60') {
        // V60: Coffee FIRST (dosing) -> Water Pouring -> Bloom/Swirl/Waiting -> Ready (dripper moves to left dish)
        const swirlOffsetX = isAgitating ? Math.cos(elapsed * 5.2) * 0.08 : 0;
        const swirlOffsetZ = isAgitating ? Math.sin(elapsed * 5.2) * 0.08 : 0;
        const targetV60X = vessels.dripperShouldPark ? -2.05 : swirlOffsetX;
        const targetV60Y = vessels.dripperShouldPark ? 0.06 : 1.69;
        const targetV60Z = vessels.dripperShouldPark ? -0.12 : -0.14 + swirlOffsetZ;

        v60X = damp(v60X, targetV60X, poseRate, dt);
        v60Y = damp(v60Y, targetV60Y, poseRate, dt);
        v60Z = damp(v60Z, targetV60Z, poseRate, dt);
        rig.dripperGroup.position.set(v60X, v60Y, v60Z);

        // Coffee grounds bed appears once dosing starts or past idle; swells into a dome during bloom degassing
        const hasGrounds = !isIdle && hasCoffee;
        rig.groundsBedMesh.visible = hasGrounds;
        rig.bloomFoamRing.visible = isPouring || isWaiting || isAgitating;
        const bedRise = isPouring
          ? 0.57 + Math.sin(elapsed * 4.5) * 0.01
          : isAgitating
            ? 0.56 + Math.sin(elapsed * 6.0) * 0.014
            : isWaiting && bloomWaitActive
              ? 0.575 + Math.sin(elapsed * 2.2) * 0.012
              : isWaiting
                ? 0.55 + Math.sin(elapsed * 1.8) * 0.01
                : 0.53;
        rig.groundsBedMesh.position.y = damp(
          rig.groundsBedMesh.position.y,
          bedRise,
          poseRate,
          dt
        );
        const targetDomeScaleY =
          isWaiting && bloomWaitActive
            ? 0.28 + Math.sin(elapsed * 2.4) * 0.045
            : isPouring
              ? 0.14 + Math.sin(elapsed * 4.5) * 0.025
              : isAgitating || isWaiting
                ? 0.1 + Math.sin(elapsed * 2.0) * 0.018
                : 0.04;
        v60BedDomeScaleY = damp(v60BedDomeScaleY, targetDomeScaleY, poseRate, dt);
        rig.groundsBedMesh.scale.set(1, v60BedDomeScaleY, 1);
        rig.groundsBedMesh.rotation.x = 0;
        rig.groundsBedMesh.rotation.z = 0;
        if (isAgitating) {
          rig.groundsBedMesh.rotation.y += dt * 2.4;
          rig.bloomFoamRing.rotation.z += dt * 2.4;
        }
        const foamTargetScale = isWaiting && bloomWaitActive ? 1.08 + Math.sin(elapsed * 2.2) * 0.04 : 1.0;
        rig.bloomFoamRing.scale.set(foamTargetScale, foamTargetScale, 1);
        rig.bloomFoamRing.position.y = rig.groundsBedMesh.position.y + v60BedDomeScaleY * 0.34 + 0.015;

        // CO2 degassing bubbles on V60 coffee bed during bloom wait & initial pour
        const showBloomBubbles = hasGrounds && ((isWaiting && bloomWaitActive) || isPouring);
        rig.bloomBubblesInstanced.visible = showBloomBubbles;
        if (showBloomBubbles) {
          const bubbleSpeed = bloomWaitActive ? 1.45 : 1.05;
          const domeApexY = rig.groundsBedMesh.position.y + v60BedDomeScaleY * 0.38;
          for (let i = 0; i < activeBubbleCount; i++) {
            const life = (bubbleSeeds[i * 4] + elapsed * bubbleSpeed) % 1;
            const angle = bubbleSeeds[i * 4 + 1] + elapsed * 0.35;
            const radius = bubbleSeeds[i * 4 + 2] * (bloomWaitActive ? 1.05 : 0.85);
            const bScale = bubbleSeeds[i * 4 + 3];
            const bx = Math.cos(angle) * radius;
            const bz = Math.sin(angle) * radius;
            const domeFalloff = Math.max(0, 1 - (radius / 0.43) * (radius / 0.43));
            const by =
              rig.groundsBedMesh.position.y +
              (domeApexY - rig.groundsBedMesh.position.y) * domeFalloff +
              life * 0.055;
            const popScale = Math.sin(life * Math.PI) * bScale * (bloomWaitActive ? 1.15 : 0.75);
            _dummy.position.set(bx, by, bz);
            _dummy.rotation.set(0, 0, 0);
            _dummy.scale.setScalar(Math.max(0.001, popScale));
            _dummy.updateMatrix();
            rig.bloomBubblesInstanced.setMatrixAt(i, _dummy.matrix);
          }
          rig.bloomBubblesInstanced.instanceMatrix.needsUpdate = true;
        }

        // Carafe liquid stays 0 during idle & coffee dosing (before water), scaled proportionally to 800 ml capacity
        const targetCarafeFill = isIdle ? 0 : wetFill;
        carafeLiquidLevel = damp(
          carafeLiquidLevel,
          targetCarafeFill,
          isSoftwareGl ? 13 : 3.8,
          dt
        );

        dripsActive =
          (isPouring || isWaiting || isAgitating) && v60X > -0.3 && carafeLiquidLevel > 0.02;
        dripTopY = rig.dripperGroup.position.y + 0.02;
        dripBotY =
          rig.carafeGroup.position.y +
          CARAFE_LIQUID_BASE_Y +
          carafeLiquidLevel * CARAFE_MAX_LIQUID_HEIGHT;
        dripRate = isPouring ? 1.55 : isAgitating ? 1.15 : 0.72;

        steamOriginY = rig.dripperGroup.position.y + 0.85;
        steamIntensity =
          isIdle || (carafeLiquidLevel < 0.02 && !isPouring)
            ? 0
            : isReady
              ? 1.15
              : isWaiting || isAgitating
                ? 0.9
                : 0.45;
      } else if (rig.equipment === 'clever') {
        // CLEVER DRIPPER Scale Choreography:
        // !cleverCarafeOnScale -> Clever on Main Scale (0, 0.295, -0.14), Carafe on Left Dish (-2.05, 0.055, -0.12)
        // cleverCarafeOnScale  -> Carafe on Main Scale, Clever on Left Dish (or atop Carafe during release)
        const carafeOnScale = vessels.cleverCarafeOnScale;
        const onCarafe = isDraining;
        const swirlCleverX =
          isAgitating && activeAgitation === 'swirl' ? Math.cos(elapsed * 5.0) * 0.07 : 0;
        const swirlCleverZ =
          isAgitating && activeAgitation === 'swirl' ? Math.sin(elapsed * 5.0) * 0.07 : 0;
        const baseCleverX = onCarafe || !carafeOnScale ? 0 : -2.05;
        const baseCleverY = onCarafe ? 1.62 : !carafeOnScale ? 0.295 : 0.055;
        const baseCleverZ = onCarafe || !carafeOnScale ? -0.14 : -0.12;

        // Smooth Z/Y arc separation during horizontal swaps so Clever and Carafe never clip
        const cleverSwapArc = Math.abs(cleverX - baseCleverX) > 0.06
          ? Math.sin(THREE.MathUtils.clamp((cleverX + 2.05) / 2.05, 0, 1) * Math.PI)
          : 0;
        const targetCleverX = baseCleverX + swirlCleverX;
        const targetCleverY = baseCleverY + 0.65 * cleverSwapArc;
        const targetCleverZ = baseCleverZ + swirlCleverZ - 0.42 * cleverSwapArc;

        cleverX = damp(cleverX, targetCleverX, poseRate, dt);
        cleverY = damp(cleverY, targetCleverY, poseRate, dt);
        cleverZ = damp(cleverZ, targetCleverZ, poseRate, dt);
        rig.cleverGroup.position.set(cleverX, cleverY, cleverZ);

        // Lid closes when parked on dish OR waiting (Steep) / draining (Release); parks behind scale when open on scale
        const cleverParked = carafeOnScale && !isDraining;
        const lidClosed = cleverParked || isWaiting || isDraining;
        const targetLidX = lidClosed ? 0 : -0.85;
        const targetLidY = lidClosed ? 1.24 : -0.22;
        const targetLidZ = lidClosed ? 0 : -1.48;
        cleverLidX = damp(cleverLidX, targetLidX, poseRate, dt);
        cleverLidY = damp(cleverLidY, targetLidY, poseRate, dt);
        cleverLidZ = damp(cleverLidZ, targetLidZ, poseRate, dt);
        rig.cleverLidGroup.position.set(cleverLidX, cleverLidY, cleverLidZ);

        // Slurry level inside Clever Dripper (handles Water-First AND Coffee-First dry dosing cleanly)
        const cleverMaxSlurry = Math.min(0.96, Math.max(0.32, maxFill * 1.15));
        const targetSlurry = isIdle || vessels.hasCompletedRelease || (fill === 0 && (isIce || isBypass))
          ? 0
          : isDosing
            ? fill > 0.02
              ? Math.min(cleverMaxSlurry, Math.max(cleverMaxSlurry * 0.55, fill * 1.15))
              : 0
            : isPouring
              ? Math.min(cleverMaxSlurry, Math.max(cleverMaxSlurry * 0.45, fill * 1.15))
              : isWaiting || isAgitating || ((isIce || isBypass) && fill > 0.02)
                ? cleverMaxSlurry
                : isDraining
                  ? cleverMaxSlurry * 0.32
                  : 0.06;
        cleverSlurryLevel = damp(
          cleverSlurryLevel,
          targetSlurry,
          isSoftwareGl ? 13 : 4.2,
          dt
        );
        const showSlurry = cleverSlurryLevel > 0.03;
        rig.cleverSlurryMesh.visible = showSlurry;
        rig.cleverSlurrySurface.visible = showSlurry;
        if (showSlurry) {
          rig.cleverSlurryMesh.scale.set(1, cleverSlurryLevel, 1);
          const surfY = 0.26 + cleverSlurryLevel * 0.72;
          rig.cleverSlurrySurface.position.y = surfY;
          const surfRad = THREE.MathUtils.lerp(0.35, 0.57, cleverSlurryLevel);
          rig.cleverSlurrySurface.scale.set(surfRad / 0.57, surfRad / 0.57, 1);
          rig.cleverGroundsCrust.position.y =
            surfY + 0.015 + (isAgitating ? Math.sin(elapsed * 6.0) * 0.009 : 0);
          rig.cleverGroundsCrust.scale.set(surfRad / 0.55, surfRad / 0.55, 1);
          if (isAgitating) {
            rig.cleverSlurrySurface.rotation.z += dt * 3.0;
            rig.cleverGroundsCrust.rotation.z += dt * 3.0;
          }
        } else if (hasCoffee && !isIdle) {
          // Coffee-First dosing before water: show dry grounds bed resting at bottom of filter
          rig.cleverGroundsCrust.position.y = 0.34;
          rig.cleverGroundsCrust.scale.set(0.62, 0.62, 1);
        }

        // Slurry color stays clear hot water until coffee has been dosed (Water-First), or immediately darkens (Coffee-First)
        const targetMix = isIdle || !hasCoffee ? 0 : 1;
        cleverCoffeeMix = damp(cleverCoffeeMix, targetMix, poseRate, dt);
        const cMat = rig.cleverSlurryMesh.material as THREE.MeshPhysicalMaterial;
        const csMat = rig.cleverSlurrySurface.material as THREE.MeshPhysicalMaterial;
        cMat.color.copy(_waterColor).lerp(_coffeeColor, cleverCoffeeMix);
        cMat.emissive.copy(_waterEmissive).lerp(_coffeeEmissive, cleverCoffeeMix);
        cMat.opacity = THREE.MathUtils.lerp(0.62, 0.76, cleverCoffeeMix);
        csMat.color.copy(cMat.color);
        csMat.emissive.copy(cMat.emissive);
        csMat.opacity = cMat.opacity;

        rig.cleverGroundsCrust.visible =
          !isIdle &&
          hasCoffee &&
          (showSlurry
            ? isDosing || isWaiting || isDraining || isAgitating || isPouring
            : isDosing);

        // Glass Carafe stays EMPTY until Valve Release (`draining`) or `ready`, scaled to 800 ml capacity!
        const releasedFill = isDraining ? fill * vessels.activeStepProgress : isReady || vessels.hasCompletedRelease ? fill : 0;
        const targetCarafeFill = Math.min(1, (releasedFill + bypassFill) * retained);
        carafeLiquidLevel = damp(
          carafeLiquidLevel,
          targetCarafeFill,
          isSoftwareGl ? 13 : 3.5,
          dt
        );

        dripsActive = isDraining && cleverX > -0.35;
        dripTopY = rig.cleverGroup.position.y + 0.08;
        dripBotY =
          rig.carafeGroup.position.y +
          CARAFE_LIQUID_BASE_Y +
          carafeLiquidLevel * CARAFE_MAX_LIQUID_HEIGHT;
        dripRate = 1.9;

        const hasCleverHotLiquid = showSlurry || carafeLiquidLevel >= 0.02 || isPouring;
        steamOriginX = carafeOnScale && !isDraining ? rig.carafeGroup.position.x : cleverX;
        steamOriginY = carafeOnScale && !isDraining
          ? rig.carafeGroup.position.y + 1.4
          : cleverY + 1.25;
        steamOriginZ = carafeOnScale && !isDraining ? rig.carafeGroup.position.z : cleverZ;
        steamIntensity =
          isIdle || !hasCleverHotLiquid
            ? 0
            : isReady
              ? 1.15
              : isWaiting || isAgitating
                ? 0.95
                : 0.45;
      } else {
        // FRENCH PRESS (supports Water-First & Coffee-First + Crust Break / Stir agitation):
        // Lid stays parked on left dish during pour, dose, AND crust break / stir agitation so user sees the open slurry!
        const needsOpenPress = (isIce || isBypass) && !targetCup;
        const lidOnPress = !needsOpenPress && (isWaiting || isDraining || isReady || isServing || vessels.hasCompletedPlunge);
        const targetFpLidX = lidOnPress ? 0 : -2.05;
        const targetFpLidY = lidOnPress ? 2.02 : vessels.hasCompletedPlunge ? 1.52 : 0.72;
        const targetFpLidZ = lidOnPress ? 0 : 0.02;

        fpLidX = damp(fpLidX, targetFpLidX, poseRate, dt);
        fpLidY = damp(fpLidY, targetFpLidY, poseRate, dt);
        fpLidZ = damp(fpLidZ, targetFpLidZ, poseRate, dt);
        rig.fpLidGroup.position.set(fpLidX, fpLidY, fpLidZ);

        // Plunger travel: 0 = UP (steeping/open), -0.58 = pressing halfway, -0.84 = fully plunged just above grounds!
        const targetPlungerY = isReady || isServing || vessels.hasCompletedPlunge ? -0.84 : isDraining ? -0.84 * vessels.activeStepProgress : 0;
        fpPlungerY = damp(fpPlungerY, targetPlungerY, isSoftwareGl ? 12 : 3.2, dt);
        rig.fpPlungerGroup.position.y = fpPlungerY;

        // French Press liquid fill scaled against 800 ml capacity (handles Coffee-First dry dosing cleanly)
        const targetFpFill = isIdle ? 0 : wetFill;
        fpLiquidLevel = damp(
          fpLiquidLevel,
          targetFpFill,
          isSoftwareGl ? 13 : 3.8,
          dt
        );
        const showFpLiquid = fpLiquidLevel > 0.02;
        rig.fpLiquidMesh.visible = showFpLiquid;
        rig.fpMeniscusMesh.visible = showFpLiquid;
        if (showFpLiquid) {
          rig.fpLiquidMesh.scale.set(1, fpLiquidLevel, 1);
          rig.fpMeniscusMesh.position.y = 0.19 + fpLiquidLevel * 1.42;
        }

        // Liquid stays clear hot water until coffee has been dosed (Water-First), or immediately darkens (Coffee-First)
        const targetFpMix = isIdle || !hasCoffee ? 0 : 1;
        fpCoffeeMix = damp(fpCoffeeMix, targetFpMix, poseRate, dt);
        const fMat = rig.fpLiquidMesh.material as THREE.MeshPhysicalMaterial;
        const fmMat = rig.fpMeniscusMesh.material as THREE.MeshPhysicalMaterial;
        fMat.color.copy(_waterColor).lerp(_coffeeColor, fpCoffeeMix);
        fMat.emissive.copy(_waterEmissive).lerp(_coffeeEmissive, fpCoffeeMix);
        fMat.opacity = THREE.MathUtils.lerp(0.62, 0.76, fpCoffeeMix);
        fmMat.color.copy(fMat.color);
        fmMat.emissive.copy(fMat.emissive);
        fmMat.opacity = fMat.opacity;

        // Floating grounds crust during dosing/steep/agitation; dry bottom grounds during Coffee-First dosing; pressed bottom bed once plunged
        rig.fpCrustMesh.visible =
          showFpLiquid && hasCoffee && !vessels.hasCompletedPlunge && (isDosing || isWaiting || isAgitating || isPouring);
        const crustSinkOffset =
          isAgitating && activeAgitation === 'break_crust'
            ? 0.065 + Math.sin(elapsed * 4.4) * 0.018
            : isAgitating
              ? 0.025 + Math.sin(elapsed * 5.8) * 0.012
              : 0.02;
        rig.fpCrustMesh.position.y = 0.19 + fpLiquidLevel * 1.42 - crustSinkOffset;
        rig.fpCrustMesh.rotation.x = 0;
        rig.fpCrustMesh.rotation.z = 0;
        if (isAgitating) {
          rig.fpCrustMesh.rotation.y += dt * 3.0;
        }
        rig.fpBottomGrounds.visible =
          isDraining || isReady || vessels.hasCompletedPlunge || (!showFpLiquid && hasCoffee && !isIdle);

        steamOriginX = 0;
        steamOriginY = 2.42;
        steamOriginZ = -0.14;
        steamIntensity =
          isIdle || (!showFpLiquid && !isPouring)
            ? 0
            : isReady
              ? 1.15
              : isWaiting || isAgitating
                ? 0.95
                : 0.45;
      }

      // Apply shared Carafe Liquid visual state (for V60 & Clever), hugging the curved 800 ml glass wall
      if (rig.equipment !== 'frenchpress') {
        const liquidGeo = rig.coffeeLiquidMesh.geometry;
        const liquidPosAttr = liquidGeo.attributes.position;
        const hasCarafeLiquid = carafeLiquidLevel > 0.02;
        rig.coffeeLiquidMesh.visible = hasCarafeLiquid;
        rig.coffeeMeniscusMesh.visible = hasCarafeLiquid;
        if (hasCarafeLiquid) {
          const topLocalY = carafeLiquidLevel * CARAFE_MAX_LIQUID_HEIGHT;
          if (Math.abs(carafeLiquidLevel - lastLiquidDeformLevel) > 0.0015) {
            lastLiquidDeformLevel = carafeLiquidLevel;
            let vIdx = 0;
            for (let iy = 0; iy <= liquidHeightSegs; iy++) {
              const localY = (1 - iy / liquidHeightSegs) * topLocalY;
              const height = CARAFE_LIQUID_BASE_Y + localY;
              const rad = carafeInnerRadiusAtY(height);
              const slope = (carafeInnerRadiusAtY(height + 0.001) - rad) / 0.001;
              const invLength = 1 / Math.hypot(1, slope);
              for (let ix = 0; ix <= liquidRadialSegs; ix++) {
                liquidPosAttr.setXYZ(vIdx, liquidSin[ix] * rad, localY, liquidCos[ix] * rad);
                liquidGeo.attributes.normal.setXYZ(vIdx++, liquidSin[ix] * invLength, -slope * invLength, liquidCos[ix] * invLength);
              }
            }
            liquidPosAttr.needsUpdate = true;
            liquidGeo.attributes.normal.needsUpdate = true;
          }
          const meniscusY = CARAFE_LIQUID_BASE_Y + topLocalY;
          rig.coffeeMeniscusMesh.position.y = meniscusY;
          const meniscusRadius = carafeInnerRadiusAtY(meniscusY);
          rig.coffeeMeniscusMesh.scale.set(meniscusRadius / 0.55, meniscusRadius / 0.55, 1);
          rig.carafeRippleRing.position.y = meniscusY + 0.008;
        }
        rig.carafeRippleRing.visible = (dripsActive || (isBypass && !targetCup)) && hasCarafeLiquid;
        if (rig.carafeRippleRing.visible) {
          const rp = (elapsed * (isPouring || isDraining ? 1.8 : 0.95)) % 1;
          const rScale = 0.7 + rp * 3.8;
          rig.carafeRippleRing.scale.set(rScale, rScale, 1);
          const rMat = rig.carafeRippleRing.material as THREE.MeshBasicMaterial;
          rMat.opacity = (1 - rp) * 0.5;
        }
      }

      const press = rig.equipment === 'frenchpress';
      const source = press ? rig.frenchPressGroup : rig.carafeGroup;
      const carafeOnScale = press || rig.equipment !== 'clever' || vessels.cleverCarafeOnScale;
      const sourceRestX = carafeOnScale ? 0 : -2.05;
      const sourceRestY = press ? 0.29 : carafeOnScale ? 0.305 : 0.055;
      const sourceRestZ = carafeOnScale ? -0.14 : -0.12;
      const carafeSwapArc = !isServing && rig.equipment === 'clever' && Math.abs(source.position.x - sourceRestX) > 0.06
        ? Math.sin(THREE.MathUtils.clamp((source.position.x + 2.05) / 2.05, 0, 1) * Math.PI)
        : 0;
      const serveX = activeCupWorldX - (press ? 1.99 : 1.57);
      const serveY = press ? 0.88 : 0.98;
      const serveZ = activeCupWorldZ;
      source.position.x = damp(source.position.x, isServing ? serveX : sourceRestX, poseRate, dt);
      source.position.y = damp(source.position.y, isServing ? serveY : sourceRestY + 0.32 * carafeSwapArc, poseRate, dt);
      source.position.z = damp(source.position.z, isServing ? serveZ : sourceRestZ + 0.42 * carafeSwapArc, poseRate, dt);
      source.rotation.z = damp(source.rotation.z, isServing ? -0.58 : 0, poseRate, dt);
      source.updateMatrixWorld(true);
      if (isServing || (rig.equipment === 'v60' && (vessels.dripperShouldPark || isReady))) {
        steamOriginX = source.position.x;
        steamOriginY = source.position.y + (press ? 1.95 : 1.38);
        steamOriginZ = source.position.z;
      }

      // Position & animate both 350 ml Serving Cups + Mini Digital Scales
      for (let cIdx = 0; cIdx < 2; cIdx++) {
        const cupState = vessels.cups[cIdx];
        const cupRig = rig.servingCups[cIdx];
        const targetPos = cIdx === 0 ? cup0Target : CUP_PAIR_POS[1];
        cupRig.group.position.x = damp(cupRig.group.position.x, targetPos.x, poseRate, dt);
        cupRig.group.position.z = damp(cupRig.group.position.z, targetPos.z, poseRate, dt);
        cupRig.group.scale.setScalar(damp(cupRig.group.scale.x, cupState.visible ? 1 : 0.001, poseRate, dt));
        cupRig.group.visible = cupRig.group.scale.x > 0.01;

        cupFills[cIdx] = damp(cupFills[cIdx], cupState.fillProgress, 5, dt);
        const cSurface = CUP_LIQUID_BASE + cupFills[cIdx] * CUP_LIQUID_HEIGHT;
        cupRig.liquidMesh.visible = cupRig.meniscus.visible = cupFills[cIdx] > 0.002;
        cupRig.liquidMesh.scale.y = Math.max(0.001, cupFills[cIdx]);
        cupRig.meniscus.position.y = cSurface + 0.002;
        const hasCoffeeInCup = cupState.servedMl > 0;
        cupRig.liquidMesh.material.color.copy(_waterColor).lerp(_coffeeColor, hasCoffeeInCup ? 1 : 0);
        cupRig.liquidMesh.material.emissive.copy(_waterEmissive).lerp(_coffeeEmissive, hasCoffeeInCup ? 1 : 0);
        cupRig.liquidMesh.material.opacity = hasCoffeeInCup ? 0.76 : 0.65;
        const isActiveCup = activeIdx === cIdx;
        cupRig.ripple.visible = cupFills[cIdx] > 0.002 && isActiveCup && (isServing || ((isIce || isBypass) && targetCup));
        cupRig.ripple.position.y = cSurface + 0.008;
        if (cupRig.ripple.visible) {
          const rp = (elapsed * 1.45) % 1;
          cupRig.ripple.scale.setScalar(0.6 + rp * 3.4);
          cupRig.ripple.material.opacity = (1 - rp) * 0.5;
        }
      }

      if (press) {
        rig.fpRipple.visible = isBypass && !targetCup && fpLiquidLevel > 0.002;
        rig.fpRipple.position.y = rig.fpMeniscusMesh.position.y + 0.008;
        if (rig.fpRipple.visible) {
          const rp = (elapsed * 1.45) % 1;
          rig.fpRipple.scale.setScalar(0.7 + rp * 4.3);
          rig.fpRipple.material.opacity = (1 - rp) * 0.5;
        }
      }

      const sourceBottom = press ? 0.19 : CARAFE_LIQUID_BASE_Y;
      const sourceSurface = sourceBottom + (press ? fpLiquidLevel * 1.42 : carafeLiquidLevel * CARAFE_MAX_LIQUID_HEIGHT);
      const sourceRadius = press ? 0.56 : Math.min(carafeInnerRadiusAtY(sourceSurface), carafeInnerRadiusAtY(sourceSurface + 0.11));
      const minRadius = press ? 0.16 : 0;
      if (!pausedIce) iceTime += dt;
      let sourceCubes = iceCubeCount(vessels.carafeIceAddCount, false);
      const cupCubesArr = [
        iceCubeCount(vessels.cups[0].iceAddCount, true),
        iceCubeCount(vessels.cups[1].iceAddCount, true),
      ];

      rig.fallingIceInstanced.visible = isIce;
      if (isIce) {
        const landingY = targetCup ? Math.max(CUP_LIQUID_BASE + 0.09, activeCupSurface)
          : sourceRestY + Math.max(sourceBottom + 0.09, sourceSurface);
        const rimY = targetCup ? 1.18 : sourceRestY + (press ? 1.99 : 1.4);
        const height = rimY + 0.85 - landingY;
        const additions = targetCup ? vessels.cups[activeIdx].iceAddCount : vessels.carafeIceAddCount;
        const oldCount = iceCubeCount(additions - 1, targetCup);
        const newCount = iceCubeCount(additions, targetCup);
        const drops = Math.min(MAX_ICE_CUBES, newCount > oldCount ? newCount - oldCount : 4);
        const rawProgress = vessels.activeStepProgress;
        const progress =
          targetCup && isSplitCupIce
            ? rawProgress < 0.5
              ? rawProgress * 2
              : (rawProgress - 0.5) * 2
            : rawProgress;
        if (iceProgress === null || progress < iceProgress) iceProgress = progress;
        else if (!pausedIce) iceProgress = damp(iceProgress, progress, 6.5, dt);
        const burst = previewIce ? (elapsed % 2.1) / 2.1 : iceProgress;
        let landed = oldCount;
        rig.fallingIceInstanced.count = drops;
        for (let i = 0; i < drops; i++) {
          const fall = (burst - (i / drops) * 0.82) / 0.14;
          if (fall >= 1) landed++;
          const index = (oldCount + i) % MAX_ICE_CUBES;
          const clampedFall = THREE.MathUtils.clamp(fall, 0, 1);
          const y = landingY + height * (1 - clampedFall * clampedFall);
          // Keep cubes inside the neck until their top has cleared the taper.
          const radius = targetCup ? 0.36 : press ? sourceRadius : Math.min(sourceRadius,
            carafeInnerRadiusAtY(Math.min(1.32, y - sourceRestY + 0.15)));
          const distance = iceDistance(index, newCount, radius, targetCup ? 0 : minRadius);
          _dummy.position.set((targetCup ? activeCupWorldX : sourceRestX) + distance * Math.cos(index * 2.4),
            y, (targetCup ? activeCupWorldZ : sourceRestZ) + distance * Math.sin(index * 2.4));
          _dummy.rotation.set(i + clampedFall * 1.9, clampedFall * 2.4, i - clampedFall);
          _dummy.scale.setScalar(fall <= 0 || fall >= 1 ? 0 : Math.min(1, fall * 8));
          _dummy.updateMatrix();
          rig.fallingIceInstanced.setMatrixAt(i, _dummy.matrix);
        }
        rig.fallingIceInstanced.instanceMatrix.needsUpdate = true;
        if (targetCup) cupCubesArr[activeIdx] = Math.min(newCount, landed);
        else sourceCubes = Math.min(newCount, landed);
      } else {
        iceProgress = null;
      }
      updateRestingIce(rig.sourceIce, sourceCubes,
        sourceBottom, sourceSurface, sourceRadius, iceTime, minRadius);
      for (let cIdx = 0; cIdx < 2; cIdx++) {
        const cSurface = CUP_LIQUID_BASE + cupFills[cIdx] * CUP_LIQUID_HEIGHT;
        updateRestingIce(rig.servingCups[cIdx].iceGroup, cupCubesArr[cIdx], CUP_LIQUID_BASE, cSurface, 0.36, iceTime);
      }

      rig.coffeeStreamMesh.visible = isServing && source.rotation.z < -0.42 && (press ? fpLiquidLevel : carafeLiquidLevel) > 0.01;
      if (rig.coffeeStreamMesh.visible) {
        updateParabolicStream(elapsed, 0.94, activeCupWorldX, activeCupSurface, activeCupWorldZ, 0.014,
          rig.sourceSpout, rig.coffeeStreamMesh.geometry);
      }

      // Instanced Falling Coffee Droplets (V60 & Clever release only)
      rig.dripInstanced.visible = dripsActive;
      if (dripsActive) {
        const stride = isWaiting ? 2 : 1;
        rig.dripInstanced.count = Math.ceil(activeDropletCount / stride);
        for (let i = 0; i < activeDropletCount; i += stride) {
          const p = (dropPhases[i] + elapsed * dripRate) % 1;
          const y = THREE.MathUtils.lerp(dripTopY, dripBotY, p * p);
          const jitterX = Math.sin(i * 4.7) * 0.012;
          const jitterZ = Math.cos(i * 3.1) * 0.012;
          _dummy.position.set(jitterX, y, -0.14 + jitterZ);
          _dummy.rotation.set(0, 0, 0);
          _dummy.scale.setScalar(0.75 + p * 0.4);
          _dummy.updateMatrix();
          rig.dripInstanced.setMatrixAt(i / stride, _dummy.matrix);
        }
        rig.dripInstanced.instanceMatrix.needsUpdate = true;
      }

      // Instanced Rising Steam Wisps
      rig.steamInstanced.visible = steamIntensity > 0.01;
      if (rig.steamInstanced.visible) {
        for (let i = 0; i < activeSteamCount; i++) {
          const phaseOffset = steamSeeds[i * 3];
          const jx = steamSeeds[i * 3 + 1];
          const jz = steamSeeds[i * 3 + 2];
          const life = (phaseOffset + elapsed * (isReady ? 0.36 : 0.28)) % 1;
          const riseY = steamOriginY + life * (isReady ? 1.55 : 1.15);
          const swayX =
            steamOriginX + jx * (0.28 + life * 0.55) + Math.sin(elapsed * 1.4 + i) * 0.08 * life;
          const swayZ =
            steamOriginZ + jz * (0.26 + life * 0.45) + Math.cos(elapsed * 1.1 + i) * 0.06 * life;
          const fade = Math.sin(life * Math.PI) * steamIntensity;
          _dummy.position.set(swayX, riseY, swayZ);
          _dummy.quaternion.copy(camera.quaternion);
          _dummy.scale.setScalar(Math.max(0.001, (0.35 + life * 0.95) * fade));
          _dummy.updateMatrix();
          rig.steamInstanced.setMatrixAt(i, _dummy.matrix);
        }
        rig.steamInstanced.instanceMatrix.needsUpdate = true;
      }

      // ================================================================
      // 3b. Mini Vinyl Turntable Animation (Spin, Tonearm & Amber LED)
      // ================================================================
      const vinylPlaying = sceneStateRef.current.isMusicPlaying;
      const vinylRate = isSoftwareGl ? 10 : 5.5;
      const vinylLerp = 1 - Math.exp(-vinylRate * dt);
      vinylSpinSpeed = THREE.MathUtils.lerp(vinylSpinSpeed, vinylPlaying ? 2.2 : 0, vinylLerp);
      rig.vinyl.platterGroup.rotation.y -= vinylSpinSpeed * dt;
      rig.vinyl.tonearmPivot.rotation.y = THREE.MathUtils.lerp(
        rig.vinyl.tonearmPivot.rotation.y,
        vinylPlaying ? -0.42 : 0.02,
        vinylLerp
      );
      rig.vinyl.tonearmPivot.rotation.x = THREE.MathUtils.lerp(
        rig.vinyl.tonearmPivot.rotation.x,
        vinylPlaying ? 0.0 : -0.07,
        vinylLerp
      );
      const targetLed = vinylPlaying ? 2.1 + 0.35 * Math.sin(elapsed * 3.0) : 0.08;
      rig.vinyl.ledMat.emissiveIntensity = THREE.MathUtils.lerp(
        rig.vinyl.ledMat.emissiveIntensity,
        targetLed,
        vinylLerp
      );

      // ================================================================
      // 4. Smart Equipment & Phase Camera Framing
      // ================================================================
      if (!sceneStateRef.current.userOrbiting) {
        const twoCups = vessels.cupCount === 2;
        if (isServing || (isReady && vessels.cupVisible)) {
          _camGoalPos.set(twoCups ? 1.45 : 1.25, isServing ? (twoCups ? 3.55 : 3.25) : (twoCups ? 2.95 : 2.6), isServing ? (twoCups ? 8.3 : 7.5) : (twoCups ? 7.35 : 6.5));
          _camGoalTarget.set(twoCups ? 0.95 : 0.84, isServing ? 1.7 : 1.0, twoCups ? 0.78 : 0.64);
        } else if (isIce || isBypass) {
          const x = targetCup ? activeCupWorldX : 0;
          const z = targetCup ? activeCupWorldZ : -0.14;
          const pullBack = targetCup && twoCups ? 0.6 : 0;
          _camGoalPos.set(x + 0.85, isIce ? 3.15 : 3.4, z + (isBypass ? 6.8 : 5.3) + pullBack);
          _camGoalTarget.set(x + (isBypass ? 0.6 : 0), targetCup ? 1.05 : 1.5, z);
        } else if (isReady) {
          if (rig.equipment === 'frenchpress') {
            _camGoalPos.set(0.45, 2.5, 5.2);
            _camGoalTarget.set(0.0, 1.12, -0.04);
          } else {
            _camGoalPos.set(0.4, 2.2, 4.5);
            _camGoalTarget.set(-0.04, 0.94, -0.04);
          }
        } else if (isPouring) {
          if (rig.equipment === 'clever') {
            // Frame Clever Dripper on main scale + pouring gooseneck kettle clearly
            _camGoalPos.set(1.05, 3.15, 6.25);
            _camGoalTarget.set(0.45, 1.55, -0.05);
          } else if (rig.equipment === 'frenchpress') {
            _camGoalPos.set(1.05, 3.35, 6.6);
            _camGoalTarget.set(0.45, 1.85, -0.1);
          } else {
            _camGoalPos.set(1.1, 3.35, 6.55);
            _camGoalTarget.set(0.5, 1.92, -0.05);
          }
        } else if (isDosing) {
          if (rig.equipment === 'clever') {
            _camGoalPos.set(-0.35, 3.05, 5.65);
            _camGoalTarget.set(-0.25, 1.65, -0.14);
          } else {
            _camGoalPos.set(-0.35, 3.25, 5.85);
            _camGoalTarget.set(-0.25, 1.95, -0.14);
          }
        } else if (isDraining) {
          _camGoalPos.set(0.35, 2.4, 5.25);
          _camGoalTarget.set(0.0, 1.25, -0.08);
        } else if (isAgitating) {
          if (rig.equipment === 'clever') {
            _camGoalPos.set(0.25, 2.95, 5.1);
            _camGoalTarget.set(0.0, 1.5, -0.14);
          } else if (rig.equipment === 'frenchpress') {
            _camGoalPos.set(0.35, 2.95, 5.1);
            _camGoalTarget.set(0.0, 1.45, -0.12);
          } else {
            _camGoalPos.set(0.25, 3.05, 5.1);
            _camGoalTarget.set(0.0, 1.85, -0.14);
          }
        } else if (isWaiting) {
          if (rig.equipment === 'clever') {
            _camGoalPos.set(-0.45, 2.45, 5.25);
            _camGoalTarget.set(0.05, 1.25, -0.08);
          } else {
            _camGoalPos.set(-0.45, 2.55, 5.25);
            _camGoalTarget.set(0.08, 1.28, -0.06);
          }
        } else {
          _camGoalPos.copy(idleCameraPosition);
          _camGoalTarget.copy(idleCameraTarget);
        }

        const camRate = isSoftwareGl ? 11 : 3.5;
        const camLerp = 1 - Math.exp(-camRate * dt);
        camera.position.lerp(_camGoalPos, camLerp);
        controls.target.lerp(_camGoalTarget, camLerp);
      }

      updatingControls = true;
      const controlsChanged = controls.update();
      updatingControls = false;
      if (renderer.shadowMap.enabled) {
        for (const caster of movingCasters) {
          const { group } = caster;
          group.updateMatrix();
          if (group.visible !== caster.visible || (group.visible && !group.matrix.equals(caster.matrix))) {
            renderer.shadowMap.needsUpdate = true;
            caster.matrix.copy(group.matrix);
            caster.visible = group.visible;
          }
        }
      }
      renderer.render(scene, camera);

      const resting = isIdle || isReady || sceneStateRef.current.paused;
      if (resting && !settling && !controlsChanged && !vinylPlaying && vinylSpinSpeed < 0.001) return;

      if (isSoftwareGl) {
        pendingFence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        frameId = window.setTimeout(pollFrame, 5);
      } else {
        wake();
      }
    };

    const stopLoop = () => {
      if (frameId !== null) {
        if (isSoftwareGl) window.clearTimeout(frameId);
        else window.cancelAnimationFrame(frameId);
        frameId = null;
      }
      clearFence();
    };
    const handleContextLost = (event: Event) => {
      event.preventDefault();
      if (disposed || contextLost) return;
      contextLost = true;
      stopLoop();
      restoreTimer = window.setTimeout(onUnavailable, 3000);
    };
    const handleContextRestored = () => {
      if (disposed || !contextLost) return;
      window.clearTimeout(restoreTimer);
      // Rebuild PMREM, textures and the render loop from current brew state.
      setContextVersion((version) => version + 1);
    };
    const handleVisibilityChange = () => {
      if (disposed || contextLost) return;
      if (document.hidden || !inView) {
        stopLoop();
      } else {
        lastTime = performance.now();
        wake();
      }
    };

    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      handleVisibilityChange();
    });
    observer?.observe(container);
    wakeRef.current = wake;
    controls.addEventListener('change', onControlsChange);

    const warmUp = async () => {
      try {
        if (renderer.compileAsync) await renderer.compileAsync(scene, camera);
        else if (!isSoftwareGl) renderer.compile?.(scene, camera);
      } catch {
        // Rendering also compiles missing programs on older drivers.
      }
      compiling = false;
      wake();
    };
    void warmUp();

    return () => {
      disposed = true;
      wakeRef.current = null;
      observer?.disconnect();
      controls.removeEventListener('change', onControlsChange);
      applyAmbianceRef.current = null;
      scaleDisplayRef.current = null;
      cupScaleDisplayRef.current = null;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      window.clearTimeout(restoreTimer);
      stopLoop();
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.removeEventListener('start', onControlStart);
      controls.dispose();
      rig.dispose();
      textures.dispose();
      scene.environment = null;
      envRT.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [equipment, contextVersion, onUnavailable]);

  useEffect(() => {
    scaleDisplayRef.current?.(formatTime(elapsedSec), effectiveScaleWeight, effectiveScaleLabel);
    wakeRef.current?.();
  }, [equipment, contextVersion, elapsedSec, effectiveScaleWeight, effectiveScaleLabel]);

  useEffect(() => {
    cupScaleDisplayRef.current?.(0, shownVessels.cups[0].scaleWeightGrams, shownVessels.cups[0].scaleLabel);
    cupScaleDisplayRef.current?.(1, shownVessels.cups[1].scaleWeightGrams, shownVessels.cups[1].scaleLabel);
    wakeRef.current?.();
  }, [equipment, contextVersion, shownVessels]);

  const statusTitle = activeVesselMode ? t.vesselStage[activeVesselMode.stage].scene :
    effectivePhase === 'idle'
      ? t.sceneIdleTitle
      : effectivePhase === 'dosing'
        ? t.sceneDosingTitle
        : effectivePhase === 'pouring'
          ? t.scenePouringTitle
          : effectivePhase === 'agitating'
            ? agitationKind === 'break_crust'
              ? t.sceneBreakCrustTitle
              : agitationKind === 'stir'
                ? t.sceneStirTitle
                : t.sceneSwirlTitle
            : effectivePhase === 'draining'
              ? equipment === 'frenchpress'
                ? t.scenePlungingTitle
                : t.sceneDrainingTitle
              : effectivePhase === 'waiting'
                ? activeBloomWait
                  ? t.sceneBloomTitle
                  : t.sceneWaitingTitle
                : t.sceneReadyTitle;

  const statusIcon = activeVesselMode ? activeVesselMode.icon :
    effectivePhase === 'idle'
      ? 'coffee_maker'
      : effectivePhase === 'dosing'
        ? 'grain'
        : effectivePhase === 'pouring'
          ? 'water_drop'
          : effectivePhase === 'agitating'
            ? 'replay'
            : effectivePhase === 'draining'
              ? 'filter_vintage'
              : effectivePhase === 'waiting'
                ? 'hourglass_top'
                : 'check_circle';

  // Order dock buttons to match the active recipe's Coffee-First vs Water-First sequence!
  const modeButtons: Array<{ id: 'auto' | BrewVisualPhase; label: string }> =
    resolvedOrder === 'coffee_first'
      ? [
          { id: 'auto', label: t.sceneModeAuto },
          { id: 'dosing', label: t.sceneModeDose },
          { id: 'pouring', label: t.sceneModePour },
          { id: 'waiting', label: t.sceneModeWait },
          { id: 'ready', label: t.sceneModeReady },
        ]
      : [
          { id: 'auto', label: t.sceneModeAuto },
          { id: 'pouring', label: t.sceneModePour },
          { id: 'dosing', label: t.sceneModeDose },
          { id: 'waiting', label: t.sceneModeWait },
          { id: 'ready', label: t.sceneModeReady },
        ];

  for (const mode of vesselPreviewModes) {
    if (milestones.some((m) => m.stageKind === mode.stage)) {
      modeButtons.splice(modeButtons.length - 1, 0, { id: mode.phase, label: t.vesselStage[mode.stage].mode });
    }
  }

  return (
    <div
      data-testid="brew-3d-stage"
      data-cup-visible={shownVessels.cupVisible}
      data-carafe-ice={shownVessels.carafeHasIce}
      data-cup-ice={shownVessels.cupHasIce}
      data-equipment={equipment}
      data-phase={effectivePhase}
      data-subphase={activeBloomWait ? 'bloom_wait' : activePourWait ? 'pour_wait' : effectivePhase}
      data-order={resolvedOrder}
      data-agitation={agitationKind || 'none'}
      data-ambiance={ambiance.mode}
      style={{ backgroundColor: ambiance.bgCss }}
      className={
        isCinemaMode
          ? 'fixed inset-0 z-[80] w-screen h-screen overflow-hidden'
          : 'relative w-full h-[196px] sm:h-[290px] lg:h-[360px] rounded-2xl overflow-hidden border border-outline-variant/40 shadow-sm'
      }
    >
      {/* Isolated WebGL Canvas Container */}
      <div ref={canvasMountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Top-Left Status Badge OR Celebratory "Kahve Hazır!" Card */}
      {effectivePhase === 'ready' ? (
        <div
          data-testid="coffee-ready-banner"
          className="absolute top-2 left-2 sm:top-3 sm:left-3 z-10 max-w-[min(74%,380px)] bg-[#1c1c19]/95 text-white rounded-xl px-3 py-2 sm:px-3.5 sm:py-2.5 shadow-lg flex items-center gap-2.5 sm:gap-3"
        >
          <div className="w-8 h-8 rounded-lg bg-secondary flex items-center justify-center text-white shrink-0">
            <Icon name="local_cafe" size={17} />
          </div>
          <div className="min-w-0">
            <div className="text-[13px] font-semibold leading-tight truncate">
              {t.sceneReadyTitle}
            </div>
            <div className="text-[11px] text-white/80 truncate">
              {roastName} • {methodLabel}
            </div>
          </div>
          {onSaveToLog && (
            <button
              type="button"
              onClick={() => {
                setIsCinemaMode(false);
                onSaveToLog();
              }}
              className="shrink-0 px-2.5 py-1.5 rounded-lg bg-secondary text-white font-mono text-[10px] uppercase tracking-[0.08em] font-semibold hover:opacity-90 transition-opacity"
            >
              {t.saveBrewToLogBtn}
            </button>
          )}
        </div>
      ) : (
        <div className="absolute top-2 left-2 sm:top-3 sm:left-3 z-10 flex items-center gap-1.5 sm:gap-2 px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-full bg-[#fcf9f4]/95 border border-outline-variant/50 shadow-sm pointer-events-none">
          <Icon name={statusIcon} size={14} className="text-secondary" />
          <span className="font-mono text-[10px] sm:text-[11px] uppercase tracking-[0.08em] font-semibold text-on-surface">
            {statusTitle}
          </span>
        </div>
      )}

      {/* Top-Right Music Pill + Cinema Toggle */}
      <div className="absolute top-2 right-2 sm:top-3 sm:right-3 z-10 flex items-center gap-1.5 sm:gap-2">
        {onToggleMusic && (
          <div className="h-8 sm:h-9 px-1.5 sm:px-2 rounded-full bg-[#fcf9f4]/95 border border-outline-variant/50 text-on-surface flex items-center gap-1 shadow-sm">
            <button
              type="button"
              data-testid="brew-music-toggle"
              aria-pressed={isMusicPlaying}
              aria-label={isMusicPlaying ? t.musicPauseAria : t.musicPlayAria}
              onClick={onToggleMusic}
              className="h-6 px-1 sm:px-1.5 rounded-full flex items-center gap-1.5 hover:bg-surface-container-highest/70 transition-colors"
            >
              <Icon
                name="vinyl"
                size={15}
                className={
                  isMusicPlaying
                    ? 'text-secondary animate-spin [animation-duration:4s]'
                    : 'text-on-surface-variant'
                }
              />
              <Icon
                name={isMusicPlaying ? 'pause' : 'play_arrow'}
                size={13}
                className={isMusicPlaying ? 'text-secondary' : 'text-on-surface'}
              />
              <span className="font-mono text-[10px] uppercase tracking-[0.06em] font-semibold hidden md:inline max-w-[130px] truncate">
                {isMusicBuffering
                  ? '...'
                  : musicTrackTitle || (isMusicPlaying ? t.musicLabel : t.musicPausedLabel)}
              </span>
            </button>
            {onNextMusicTrack && (
              <>
                <span className="w-px h-3.5 bg-outline-variant/40" aria-hidden="true" />
                <button
                  type="button"
                  data-testid="brew-music-next"
                  aria-label={t.musicNextTrackAria}
                  onClick={onNextMusicTrack}
                  className="w-6 h-6 rounded-full flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:bg-surface-container-highest/70 transition-colors"
                >
                  <Icon name="skip_next" size={13} />
                </button>
              </>
            )}
          </div>
        )}

        <button
          type="button"
          aria-label={isCinemaMode ? t.sceneExitCinemaBtn : t.sceneCinemaBtn}
          onClick={() => {
            setIsCinemaMode((prev) => !prev);
            setDockCollapsed(false);
          }}
          className="h-8 px-2.5 sm:h-9 sm:px-3 rounded-full bg-[#fcf9f4]/95 hover:bg-surface-container-lowest border border-outline-variant/50 text-on-surface flex items-center gap-1.5 shadow-sm transition-colors"
        >
          <Icon name={isCinemaMode ? 'fullscreen_exit' : 'fullscreen'} size={15} />
          <span className="font-mono text-[10px] uppercase tracking-[0.08em] font-semibold hidden sm:inline">
            {isCinemaMode ? t.sceneExitCinemaBtn : t.sceneCinemaBtn}
          </span>
        </button>
      </div>

      {/* Unified Collapsible Bottom Control Dock (zero backdrop-filter over WebGL) */}
      <div
        className={`absolute z-10 flex flex-col transition-transform duration-300 ${
          isCinemaMode
            ? 'left-1/2 -translate-x-1/2 bottom-5 items-center max-w-[min(94vw,640px)]'
            : 'right-2 bottom-2 sm:right-3 sm:bottom-3 items-end max-w-[calc(100%-16px)] sm:max-w-[calc(100%-24px)]'
        } ${dockCollapsed ? 'translate-y-[calc(100%-30px)]' : 'translate-y-0'}`}
      >
        {isCinemaMode && (
          <button
            type="button"
            onClick={() => setDockCollapsed((c) => !c)}
            className="mb-1.5 px-3 py-1 rounded-full bg-[#fcf9f4]/95 border border-outline-variant/50 text-on-surface-variant hover:text-on-surface font-mono text-[10px] uppercase tracking-[0.08em] font-semibold flex items-center gap-1 shadow-sm"
          >
            <Icon name={dockCollapsed ? 'expand_less' : 'expand_more'} size={13} />
            <span>{dockCollapsed ? t.sceneShowControls : t.sceneHideControls}</span>
          </button>
        )}
        <div
          role="group"
          aria-label="3D brew state controls"
          className="flex max-w-full items-center gap-1 p-1 rounded-full bg-[#fcf9f4]/95 border border-outline-variant/50 shadow-md overflow-x-auto no-scrollbar"
        >
          {modeButtons.map((btn) => {
            const active = previewOverride === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                aria-pressed={active}
                onClick={() => setPreviewOverride(btn.id)}
                className={`px-2 sm:px-3 py-0.5 sm:py-1 rounded-full font-mono text-[9px] sm:text-[10px] uppercase tracking-[0.06em] font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-primary text-on-primary'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {btn.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
