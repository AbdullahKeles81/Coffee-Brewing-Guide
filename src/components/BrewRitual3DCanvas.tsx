import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Icon } from './Icon.tsx';
import {
  calculateVesselFillRatio,
  formatTime,
  resolveSceneAmbiance,
  type SceneAmbiancePreset,
} from '../lib/brewMath.ts';
import { createBrewProceduralTextures } from './three/brewTextures.ts';
import {
  BLOOM_BUBBLE_COUNT,
  buildBrewSceneRig,
  CARAFE_LIQUID_BASE_Y,
  CARAFE_MAX_LIQUID_HEIGHT,
  carafeInnerRadiusAtY,
  DROPLET_COUNT,
  GROUNDS_PARTICLE_COUNT,
  STEAM_COUNT,
} from './three/brewModels.ts';
import type {
  BrewAgitationKind,
  BrewEquipmentKind,
  BrewVisualPhase,
  Language,
} from '../types/brew.ts';
import type { Translations } from '../i18n/translations.ts';

interface BrewRitual3DCanvasProps {
  equipment: BrewEquipmentKind;
  visualPhase: BrewVisualPhase;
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
  lang: Language;
  t: Translations;
  onSaveToLog?: () => void;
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
const _coffeeColor = new THREE.Color(0x321406);
const _waterEmissive = new THREE.Color(0x3b5870);
const _coffeeEmissive = new THREE.Color(0x260b02);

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
  equipment,
  visualPhase,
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
  t,
  onSaveToLog,
}: BrewRitual3DCanvasProps) {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const [previewOverride, setPreviewOverride] = useState<'auto' | BrewVisualPhase>('auto');
  const [isCinemaMode, setIsCinemaMode] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [ambiance, setAmbiance] = useState<SceneAmbiancePreset>(() => resolveSceneAmbiance());
  const applyAmbianceRef = useRef<((preset: SceneAmbiancePreset) => void) | null>(null);

  const resolvedOrder: 'coffee_first' | 'water_first' =
    ingredientOrder ?? (equipment === 'v60' ? 'coffee_first' : 'water_first');

  const effectivePhase: BrewVisualPhase =
    previewOverride === 'auto' ? visualPhase : previewOverride;

  // 800 ml vessel capacity scaling (e.g. 300 ml -> 37.5%, 266.66 ml -> 33.3%, >= 800 ml -> capped at 100%)
  const maxRecipeFill = calculateVesselFillRatio(targetWaterGrams);

  const effectiveFill =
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
            : targetWaterGrams;

  const activeBloomWait = previewOverride === 'auto' && effectivePhase === 'waiting' && isBloomWait;
  const activePourWait = previewOverride === 'auto' && effectivePhase === 'waiting' && isPourWait;

  const effectiveScaleLabel =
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
                    : 'STEEP';

  // Mutable ref read by the WebGL loop without tearing down the canvas
  const sceneStateRef = useRef({
    equipment,
    phase: effectivePhase,
    fill: effectiveFill,
    maxFill: maxRecipeFill,
    elapsedSec,
    scaleWeight: effectiveScaleWeight,
    scaleLabel: effectiveScaleLabel,
    hasCoffee: effectiveHasCoffee,
    agitationKind,
    ingredientOrder: resolvedOrder,
    isBloomWait: activeBloomWait,
    userOrbiting: false,
  });

  useEffect(() => {
    const prevPhase = sceneStateRef.current.phase;
    sceneStateRef.current.equipment = equipment;
    sceneStateRef.current.phase = effectivePhase;
    sceneStateRef.current.fill = effectiveFill;
    sceneStateRef.current.maxFill = maxRecipeFill;
    sceneStateRef.current.elapsedSec = elapsedSec;
    sceneStateRef.current.scaleWeight = effectiveScaleWeight;
    sceneStateRef.current.scaleLabel = effectiveScaleLabel;
    sceneStateRef.current.hasCoffee = effectiveHasCoffee;
    sceneStateRef.current.agitationKind = agitationKind;
    sceneStateRef.current.ingredientOrder = resolvedOrder;
    sceneStateRef.current.isBloomWait = activeBloomWait;
    if (prevPhase !== effectivePhase) {
      sceneStateRef.current.userOrbiting = false;
    }
  }, [
    equipment,
    effectivePhase,
    effectiveFill,
    maxRecipeFill,
    elapsedSec,
    effectiveScaleWeight,
    effectiveScaleLabel,
    effectiveHasCoffee,
    agitationKind,
    resolvedOrder,
    activeBloomWait,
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

    const isSoftwareGl = detectSoftwareWebGL();
    const isLowPower = detectLowPowerDevice(isSoftwareGl);
    const initialAmbiance = resolveSceneAmbiance();

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(initialAmbiance.bgHex);
    scene.fog = new THREE.Fog(initialAmbiance.bgHex, 9.5, 22);
    scene.environmentIntensity = initialAmbiance.envIntensity;

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 40);
    camera.position.set(0.35, 2.75, 5.45);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = initialAmbiance.exposure;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : isLowPower ? Math.min(window.devicePixelRatio, 1.35) : Math.min(window.devicePixelRatio, 2)
    );
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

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
    controls.target.set(0.15, 1.4, -0.1);
    controls.update();

    const onControlStart = () => {
      sceneStateRef.current.userOrbiting = true;
    };
    controls.addEventListener('start', onControlStart);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const textures = createBrewProceduralTextures(maxAniso);
    const rig = buildBrewSceneRig(textures, isSoftwareGl, equipment);
    const activeDropletCount = isLowPower ? Math.ceil(DROPLET_COUNT * 0.5) : DROPLET_COUNT;
    const activeGroundsCount = isLowPower ? Math.ceil(GROUNDS_PARTICLE_COUNT * 0.5) : GROUNDS_PARTICLE_COUNT;
    const activeSteamCount = isLowPower ? Math.ceil(STEAM_COUNT * 0.5) : STEAM_COUNT;
    const activeBubbleCount = isLowPower ? Math.ceil(BLOOM_BUBBLE_COUNT * 0.5) : BLOOM_BUBBLE_COUNT;
    rig.dripInstanced.count = activeDropletCount;
    rig.groundsInstanced.count = activeGroundsCount;
    rig.steamInstanced.count = activeSteamCount;
    rig.bloomBubblesInstanced.count = activeBubbleCount;
    scene.add(rig.root);

    // Replace waterStreamMesh geometry with an in-place deformable cylindrical tube
    const radialSegs = 8;
    const heightSegs = 16;
    const streamGeo = new THREE.CylinderGeometry(1, 1, 1, radialSegs, heightSegs, true);
    rig.waterStreamMesh.geometry.dispose();
    rig.waterStreamMesh.geometry = streamGeo;
    const streamPosAttr = streamGeo.attributes.position as THREE.BufferAttribute;

    // Replace coffeeLiquidMesh geometry with an in-place deformable wall-hugging cylinder (zero GC)
    const liquidRadialSegs = 44;
    const liquidHeightSegs = 12;
    const liquidGeo = new THREE.CylinderGeometry(1, 1, 1, liquidRadialSegs, liquidHeightSegs, true);
    rig.coffeeLiquidMesh.geometry.dispose();
    rig.coffeeLiquidMesh.geometry = liquidGeo;
    rig.coffeeLiquidMesh.scale.set(1, 1, 1);
    const liquidPosAttr = liquidGeo.attributes.position as THREE.BufferAttribute;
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

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const resizeObserver = new ResizeObserver(() => {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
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

    // Clever dripper & lid state (starts cleanly seated on left ceramic dish in IDLE)
    let cleverX = -2.05;
    let cleverY = 0.06;
    let cleverZ = -0.12;
    let cleverLidX = -0.95;
    let cleverLidY = 0.08;
    let cleverSlurryLevel = 0;
    let cleverCoffeeMix = 0; // 0 = hot water, 1 = steeped coffee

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

    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let elapsed = 0;

    const updateParabolicStream = (
      timeSec: number,
      radiusScale: number,
      targetX: number,
      targetY: number,
      targetZ: number,
      spiralRadius: number
    ) => {
      rig.spoutTipMarker.getWorldPosition(_spoutWorld);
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
        _binormal.crossVectors(_tangent, _normal).normalize();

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
          streamPosAttr.setXYZ(vertIdx++, _p1.x, _p1.y, _p1.z);
        }
      }
      streamPosAttr.needsUpdate = true;
      streamGeo.computeVertexNormals();
    };

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed || document.hidden) return;

      const now = performance.now();
      const dt = Math.min(isSoftwareGl ? 0.28 : 0.06, (now - lastTime) / 1000);
      lastTime = now;
      elapsed += dt;

      const {
        phase,
        fill,
        maxFill,
        elapsedSec: liveSec,
        scaleWeight,
        scaleLabel,
        hasCoffee,
        agitationKind: activeAgitation,
        isBloomWait: bloomWaitActive,
      } = sceneStateRef.current;

      // Update LIVE dynamic digital scale OLED display!
      textures.updateScaleDisplay(formatTime(liveSec), scaleWeight, scaleLabel);

      const isIdle = phase === 'idle';
      const isDosing = phase === 'dosing';
      const isPouring = phase === 'pouring';
      const isWaiting = phase === 'waiting';
      const isAgitating = phase === 'agitating';
      const isDraining = phase === 'draining';
      const isReady = phase === 'ready';

      const poseRate = isSoftwareGl ? 15 : 5.6;

      // ================================================================
      // 1. Gooseneck Kettle Kinematics (NEVER pours in idle/dosing/waiting/ready!)
      // ================================================================
      const spiralAmt = equipment === 'v60' ? 0.11 : 0.04;
      const spiralX = isPouring ? Math.cos(elapsed * 2.1) * spiralAmt : 0;
      const spiralZ = isPouring ? Math.sin(elapsed * 2.1) * spiralAmt : 0;

      // Pour target coordinate depends on equipment vessel position!
      const pourVesselX = equipment === 'clever' ? -2.05 : 0;
      const pourVesselY =
        equipment === 'clever'
          ? 1.55
          : equipment === 'frenchpress'
            ? 2.2
            : 2.26;
      const pourVesselZ = equipment === 'clever' ? -0.12 : -0.14;

      const targetKettleX = isPouring ? pourVesselX + 2.02 + spiralX : 2.38;
      const targetKettleY = isPouring ? pourVesselY + Math.sin(elapsed * 3.0) * 0.025 : 0.08;
      const targetKettleZ = isPouring ? pourVesselZ + spiralZ : 0.05;
      const targetKettleTilt = isPouring ? 0.36 : 0.0;

      kettlePosX = THREE.MathUtils.damp(kettlePosX, targetKettleX, poseRate, dt);
      kettlePosY = THREE.MathUtils.damp(kettlePosY, targetKettleY, poseRate, dt);
      kettlePosZ = THREE.MathUtils.damp(kettlePosZ, targetKettleZ, poseRate, dt);
      kettleRotZ = THREE.MathUtils.damp(kettleRotZ, targetKettleTilt, poseRate, dt);

      rig.kettleGroup.position.set(kettlePosX, kettlePosY, kettlePosZ);
      rig.kettleGroup.rotation.z = kettleRotZ;
      rig.kettleGroup.updateMatrixWorld(true);

      // Parabolic Water Stream (ONLY visible when actively pouring!)
      const kettleHighEnough = isPouring && kettlePosY > 1.2;
      streamAlpha = THREE.MathUtils.damp(
        streamAlpha,
        kettleHighEnough ? 1 : 0,
        isSoftwareGl ? 18 : 10,
        dt
      );
      rig.waterStreamMesh.visible = streamAlpha > 0.04;
      if (rig.waterStreamMesh.visible) {
        const streamTargetY =
          equipment === 'clever'
            ? 0.92
            : equipment === 'frenchpress'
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
      const doseTargetX = equipment === 'clever' ? -2.05 : 0;
      const doseTargetZ = equipment === 'clever' ? -0.12 : -0.14;
      const dosePourY =
        equipment === 'clever'
          ? 1.85
          : equipment === 'frenchpress'
            ? 2.68
            : 3.12;
      const doseLandingY =
        equipment === 'clever'
          ? 1.02
          : equipment === 'frenchpress'
            ? 1.65
            : 2.22;

      rig.dosingCupGroup.visible = isDosing || dosingY > 0.35;
      const targetDoseX = isDosing ? doseTargetX - 0.72 : -2.6;
      const targetDoseY = isDosing ? dosePourY + Math.sin(elapsed * 4) * 0.03 : 0.05;
      const targetDoseZ = isDosing ? doseTargetZ : 1.05;
      const targetDoseRotZ = isDosing ? -1.18 : 0;

      dosingX = THREE.MathUtils.damp(dosingX, targetDoseX, poseRate, dt);
      dosingY = THREE.MathUtils.damp(dosingY, targetDoseY, poseRate, dt);
      dosingZ = THREE.MathUtils.damp(dosingZ, targetDoseZ, poseRate, dt);
      dosingRotZ = THREE.MathUtils.damp(dosingRotZ, targetDoseRotZ, poseRate, dt);

      rig.dosingCupGroup.position.set(dosingX, dosingY, dosingZ);
      rig.dosingCupGroup.rotation.z = dosingRotZ;
      rig.dosingCupGroup.updateMatrixWorld(true);

      // Falling coffee grounds particles (only active when dosing cup is tilted!)
      const showGrains = isDosing && Math.abs(dosingRotZ) > 0.55;
      if (showGrains) {
        rig.dosingLipMarker.getWorldPosition(_dosingLipWorld);
      }
      for (let i = 0; i < activeGroundsCount; i++) {
        if (!showGrains) {
          _dummy.position.set(0, -10, 0);
          _dummy.scale.setScalar(0.001);
        } else {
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
        }
        _dummy.updateMatrix();
        rig.groundsInstanced.setMatrixAt(i, _dummy.matrix);
      }
      rig.groundsInstanced.instanceMatrix.needsUpdate = true;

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

      if (equipment === 'v60') {
        // V60: Coffee FIRST (dosing) -> Water Pouring -> Bloom/Swirl/Waiting -> Ready (dripper moves to left dish)
        const swirlOffsetX = isAgitating ? Math.cos(elapsed * 5.2) * 0.08 : 0;
        const swirlOffsetZ = isAgitating ? Math.sin(elapsed * 5.2) * 0.08 : 0;
        const targetV60X = isReady ? -2.05 : swirlOffsetX;
        const targetV60Y = isReady ? 0.06 : 1.69;
        const targetV60Z = isReady ? -0.12 : -0.14 + swirlOffsetZ;

        v60X = THREE.MathUtils.damp(v60X, targetV60X, poseRate, dt);
        v60Y = THREE.MathUtils.damp(v60Y, targetV60Y, poseRate, dt);
        v60Z = THREE.MathUtils.damp(v60Z, targetV60Z, poseRate, dt);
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
        rig.groundsBedMesh.position.y = THREE.MathUtils.damp(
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
        v60BedDomeScaleY = THREE.MathUtils.damp(v60BedDomeScaleY, targetDomeScaleY, poseRate, dt);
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
        const targetCarafeFill =
          isIdle || (isDosing && fill <= 0.02)
            ? 0
            : isReady
              ? maxFill
              : Math.min(maxFill, Math.max(Math.min(0.08, maxFill), fill));
        carafeLiquidLevel = THREE.MathUtils.damp(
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

        steamOriginX = 0;
        steamOriginY = isReady
          ? rig.carafeGroup.position.y + 1.38
          : rig.dripperGroup.position.y + 0.85;
        steamOriginZ = -0.14;
        steamIntensity =
          isIdle || (isDosing && carafeLiquidLevel < 0.02)
            ? 0
            : isReady
              ? 1.15
              : isWaiting || isAgitating
                ? 0.9
                : 0.45;
      } else if (equipment === 'clever') {
        // CLEVER DRIPPER (supports both Water-First AND Coffee-First orders + stir/swirl agitation):
        const onCarafe = isDraining;
        const swirlCleverX =
          isAgitating && activeAgitation === 'swirl' ? Math.cos(elapsed * 5.0) * 0.07 : 0;
        const swirlCleverZ =
          isAgitating && activeAgitation === 'swirl' ? Math.sin(elapsed * 5.0) * 0.07 : 0;
        const targetCleverX = (onCarafe ? 0 : -2.05) + swirlCleverX;
        const targetCleverY = onCarafe ? 1.62 : 0.06;
        const targetCleverZ = (onCarafe ? -0.14 : -0.12) + swirlCleverZ;

        cleverX = THREE.MathUtils.damp(cleverX, targetCleverX, poseRate, dt);
        cleverY = THREE.MathUtils.damp(cleverY, targetCleverY, poseRate, dt);
        cleverZ = THREE.MathUtils.damp(cleverZ, targetCleverZ, poseRate, dt);
        rig.cleverGroup.position.set(cleverX, cleverY, cleverZ);

        // Lid closes during waiting (Steep) & release; lifts open during pour/dose/agitation
        const lidClosed = isWaiting || isDraining;
        const targetLidX = lidClosed ? 0 : -0.95;
        const targetLidY = lidClosed ? 1.24 : 0.08;
        cleverLidX = THREE.MathUtils.damp(cleverLidX, targetLidX, poseRate, dt);
        cleverLidY = THREE.MathUtils.damp(cleverLidY, targetLidY, poseRate, dt);
        rig.cleverLidGroup.position.set(cleverLidX, cleverLidY, lidClosed ? 0 : -0.82);

        // Slurry level inside Clever Dripper (handles Water-First AND Coffee-First dry dosing cleanly)
        const cleverMaxSlurry = Math.min(0.96, Math.max(0.32, maxFill * 1.15));
        const targetSlurry = isIdle
          ? 0
          : isDosing
            ? fill > 0.02
              ? Math.min(cleverMaxSlurry, Math.max(cleverMaxSlurry * 0.55, fill * 1.15))
              : 0
            : isPouring
              ? Math.min(cleverMaxSlurry, Math.max(cleverMaxSlurry * 0.45, fill * 1.15))
              : isWaiting || isAgitating
                ? cleverMaxSlurry
                : isDraining
                  ? cleverMaxSlurry * 0.32
                  : 0.06;
        cleverSlurryLevel = THREE.MathUtils.damp(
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
        cleverCoffeeMix = THREE.MathUtils.damp(cleverCoffeeMix, targetMix, poseRate, dt);
        const cMat = rig.cleverSlurryMesh.material as THREE.MeshPhysicalMaterial;
        const csMat = rig.cleverSlurrySurface.material as THREE.MeshPhysicalMaterial;
        cMat.color.copy(_waterColor).lerp(_coffeeColor, cleverCoffeeMix);
        cMat.emissive.copy(_waterEmissive).lerp(_coffeeEmissive, cleverCoffeeMix);
        cMat.opacity = THREE.MathUtils.lerp(0.62, 0.98, cleverCoffeeMix);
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
        const targetCarafeFill = isDraining ? maxFill * 0.72 : isReady ? maxFill : 0;
        carafeLiquidLevel = THREE.MathUtils.damp(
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

        steamOriginX = isReady || isDraining ? 0 : -2.05;
        steamOriginY = isReady
          ? rig.carafeGroup.position.y + 1.4
          : isDraining
            ? rig.cleverGroup.position.y + 1.25
            : 1.38;
        steamOriginZ = isReady || isDraining ? -0.14 : -0.12;
        steamIntensity =
          isIdle || (!showSlurry && isDosing)
            ? 0
            : isReady
              ? 1.15
              : isWaiting || isAgitating
                ? 0.95
                : 0.45;
      } else {
        // FRENCH PRESS (supports Water-First & Coffee-First + Crust Break / Stir agitation):
        // Lid stays parked on left dish during pour, dose, AND crust break / stir agitation so user sees the open slurry!
        const lidOnPress = isWaiting || isDraining || isReady;
        const targetFpLidX = lidOnPress ? 0 : -2.05;
        const targetFpLidY = lidOnPress ? 2.02 : 0.72;
        const targetFpLidZ = lidOnPress ? 0 : 0.02;

        fpLidX = THREE.MathUtils.damp(fpLidX, targetFpLidX, poseRate, dt);
        fpLidY = THREE.MathUtils.damp(fpLidY, targetFpLidY, poseRate, dt);
        fpLidZ = THREE.MathUtils.damp(fpLidZ, targetFpLidZ, poseRate, dt);
        rig.fpLidGroup.position.set(fpLidX, fpLidY, fpLidZ);

        // Plunger travel: 0 = UP (steeping/open), -0.58 = pressing halfway, -0.84 = fully plunged just above grounds!
        const targetPlungerY = isReady ? -0.84 : isDraining ? -0.58 : 0.0;
        fpPlungerY = THREE.MathUtils.damp(fpPlungerY, targetPlungerY, isSoftwareGl ? 12 : 3.2, dt);
        rig.fpPlungerGroup.position.y = fpPlungerY;

        // French Press liquid fill scaled against 800 ml capacity (handles Coffee-First dry dosing cleanly)
        const targetFpFill = isIdle
          ? 0
          : isDosing
            ? fill > 0.02
              ? Math.min(maxFill, fill)
              : 0
            : isPouring
              ? Math.min(maxFill, Math.max(Math.min(0.12, maxFill), fill))
              : maxFill;
        fpLiquidLevel = THREE.MathUtils.damp(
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
        fpCoffeeMix = THREE.MathUtils.damp(fpCoffeeMix, targetFpMix, poseRate, dt);
        const fMat = rig.fpLiquidMesh.material as THREE.MeshPhysicalMaterial;
        const fmMat = rig.fpMeniscusMesh.material as THREE.MeshPhysicalMaterial;
        fMat.color.copy(_waterColor).lerp(_coffeeColor, fpCoffeeMix);
        fMat.emissive.copy(_waterEmissive).lerp(_coffeeEmissive, fpCoffeeMix);
        fMat.opacity = THREE.MathUtils.lerp(0.62, 0.96, fpCoffeeMix);
        fmMat.color.copy(fMat.color);
        fmMat.emissive.copy(fMat.emissive);
        fmMat.opacity = fMat.opacity;

        // Floating grounds crust during dosing/steep/agitation; dry bottom grounds during Coffee-First dosing; pressed bottom bed once plunged
        rig.fpCrustMesh.visible =
          showFpLiquid && hasCoffee && (isDosing || isWaiting || isAgitating || isPouring);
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
          isDraining || isReady || (!showFpLiquid && hasCoffee && !isIdle);

        steamOriginX = 0;
        steamOriginY = 2.42;
        steamOriginZ = -0.14;
        steamIntensity =
          isIdle || (!showFpLiquid && isDosing)
            ? 0
            : isReady
              ? 1.15
              : isWaiting || isAgitating
                ? 0.95
                : 0.45;
      }

      // Apply shared Carafe Liquid visual state (for V60 & Clever), hugging the curved 800 ml glass wall
      if (equipment !== 'frenchpress') {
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
              const rad = carafeInnerRadiusAtY(CARAFE_LIQUID_BASE_Y + localY);
              for (let ix = 0; ix <= liquidRadialSegs; ix++) {
                liquidPosAttr.setXYZ(vIdx++, liquidSin[ix] * rad, localY, liquidCos[ix] * rad);
              }
            }
            liquidPosAttr.needsUpdate = true;
            liquidGeo.computeVertexNormals();
          }
          const meniscusY = CARAFE_LIQUID_BASE_Y + topLocalY;
          rig.coffeeMeniscusMesh.position.y = meniscusY;
          const meniscusRadius = carafeInnerRadiusAtY(meniscusY);
          rig.coffeeMeniscusMesh.scale.set(meniscusRadius / 0.55, meniscusRadius / 0.55, 1);
          rig.carafeRippleRing.position.y = meniscusY + 0.008;
        }
        rig.carafeRippleRing.visible = dripsActive && hasCarafeLiquid;
        if (rig.carafeRippleRing.visible) {
          const rp = (elapsed * (isPouring || isDraining ? 1.8 : 0.95)) % 1;
          const rScale = 0.7 + rp * 3.8;
          rig.carafeRippleRing.scale.set(rScale, rScale, 1);
          const rMat = rig.carafeRippleRing.material as THREE.MeshBasicMaterial;
          rMat.opacity = (1 - rp) * 0.5;
        }
      }

      // Instanced Falling Coffee Droplets (V60 & Clever release only)
      for (let i = 0; i < activeDropletCount; i++) {
        if (!dripsActive || (isWaiting && i % 2 === 1)) {
          _dummy.position.set(0, -10, 0);
          _dummy.scale.setScalar(0.001);
        } else {
          const p = (dropPhases[i] + elapsed * dripRate) % 1;
          const y = THREE.MathUtils.lerp(dripTopY, dripBotY, p * p);
          const jitterX = Math.sin(i * 4.7) * 0.012;
          const jitterZ = Math.cos(i * 3.1) * 0.012;
          _dummy.position.set(jitterX, y, -0.14 + jitterZ);
          _dummy.rotation.set(0, 0, 0);
          _dummy.scale.setScalar(0.75 + p * 0.4);
        }
        _dummy.updateMatrix();
        rig.dripInstanced.setMatrixAt(i, _dummy.matrix);
      }
      rig.dripInstanced.instanceMatrix.needsUpdate = true;

      // Instanced Rising Steam Wisps
      for (let i = 0; i < activeSteamCount; i++) {
        if (steamIntensity <= 0.01) {
          _dummy.position.set(0, -10, 0);
          _dummy.scale.setScalar(0.001);
        } else {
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
        }
        _dummy.updateMatrix();
        rig.steamInstanced.setMatrixAt(i, _dummy.matrix);
      }
      rig.steamInstanced.instanceMatrix.needsUpdate = true;

      // ================================================================
      // 4. Smart Equipment & Phase Camera Framing
      // ================================================================
      if (!sceneStateRef.current.userOrbiting) {
        if (isReady) {
          if (equipment === 'frenchpress') {
            _camGoalPos.set(0.45, 2.5, 5.2);
            _camGoalTarget.set(0.0, 1.12, -0.04);
          } else {
            _camGoalPos.set(0.4, 2.2, 4.5);
            _camGoalTarget.set(-0.04, 0.94, -0.04);
          }
        } else if (isPouring) {
          if (equipment === 'clever') {
            // Frame Clever Dripper on left dish + pouring gooseneck kettle clearly
            _camGoalPos.set(-0.6, 3.05, 6.2);
            _camGoalTarget.set(-1.15, 1.45, -0.1);
          } else if (equipment === 'frenchpress') {
            _camGoalPos.set(1.05, 3.35, 6.6);
            _camGoalTarget.set(0.45, 1.85, -0.1);
          } else {
            _camGoalPos.set(1.1, 3.35, 6.55);
            _camGoalTarget.set(0.5, 1.92, -0.05);
          }
        } else if (isDosing) {
          if (equipment === 'clever') {
            _camGoalPos.set(-1.15, 2.75, 5.4);
            _camGoalTarget.set(-1.95, 1.3, -0.12);
          } else {
            _camGoalPos.set(-0.35, 3.25, 5.85);
            _camGoalTarget.set(-0.25, 1.95, -0.14);
          }
        } else if (isDraining) {
          _camGoalPos.set(0.35, 2.4, 5.25);
          _camGoalTarget.set(0.0, 1.25, -0.08);
        } else if (isAgitating) {
          if (equipment === 'clever') {
            _camGoalPos.set(-0.65, 2.85, 5.55);
            _camGoalTarget.set(-1.15, 1.15, -0.12);
          } else if (equipment === 'frenchpress') {
            _camGoalPos.set(0.35, 2.95, 5.1);
            _camGoalTarget.set(0.0, 1.45, -0.12);
          } else {
            _camGoalPos.set(0.25, 3.05, 5.1);
            _camGoalTarget.set(0.0, 1.85, -0.14);
          }
        } else if (isWaiting) {
          if (equipment === 'clever') {
            _camGoalPos.set(-0.85, 2.45, 5.65);
            _camGoalTarget.set(-0.95, 1.05, -0.12);
          } else {
            _camGoalPos.set(-0.45, 2.55, 5.25);
            _camGoalTarget.set(0.08, 1.28, -0.06);
          }
        } else {
          // IDLE: Wide clean brew-bar overview showing live 00:00 | 0.0g scale + parked kettle + brewer!
          _camGoalPos.set(0.18, 2.85, 5.85);
          _camGoalTarget.set(0.05, 1.08, 0.02);
        }

        const camRate = isSoftwareGl ? 11 : 3.5;
        const camLerp = 1 - Math.exp(-camRate * dt);
        camera.position.lerp(_camGoalPos, camLerp);
        controls.target.lerp(_camGoalTarget, camLerp);
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    const handleVisibilityChange = () => {
      if (disposed) return;
      if (document.hidden) {
        window.cancelAnimationFrame(frameId);
        window.clearTimeout(frameId);
      } else {
        lastTime = performance.now();
        tick();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    if (!document.hidden) {
      tick();
    }

    return () => {
      disposed = true;
      applyAmbianceRef.current = null;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.dispose();
      streamGeo.dispose();
      liquidGeo.dispose();
      rig.dispose();
      textures.dispose();
      envTex.dispose();
      renderer.dispose();
    };
  }, [equipment]);

  const statusTitle =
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

  const statusIcon =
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

  return (
    <div
      data-testid="brew-3d-stage"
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

      {/* Top-Right Cinema Toggle */}
      <button
        type="button"
        aria-label={isCinemaMode ? t.sceneExitCinemaBtn : t.sceneCinemaBtn}
        onClick={() => {
          setIsCinemaMode((prev) => !prev);
          setDockCollapsed(false);
        }}
        className="absolute top-2 right-2 sm:top-3 sm:right-3 z-10 h-8 px-2.5 sm:h-9 sm:px-3 rounded-full bg-[#fcf9f4]/95 hover:bg-surface-container-lowest border border-outline-variant/50 text-on-surface flex items-center gap-1.5 shadow-sm transition-colors"
      >
        <Icon name={isCinemaMode ? 'fullscreen_exit' : 'fullscreen'} size={15} />
        <span className="font-mono text-[10px] uppercase tracking-[0.08em] font-semibold hidden sm:inline">
          {isCinemaMode ? t.sceneExitCinemaBtn : t.sceneCinemaBtn}
        </span>
      </button>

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
          className="flex items-center gap-1 p-1 rounded-full bg-[#fcf9f4]/95 border border-outline-variant/50 shadow-md overflow-x-auto no-scrollbar"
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
