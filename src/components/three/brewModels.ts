import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { BrewProceduralTextures } from './brewTextures.ts';
import type { BrewEquipmentKind } from '../../types/brew.ts';

export interface ServingCupRig {
  group: THREE.Group;
  liquidMesh: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshPhysicalMaterial>;
  meniscus: THREE.Mesh;
  ripple: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  iceGroup: THREE.Group;
}

export interface VinylTurntableRig {
  group: THREE.Group;
  platterGroup: THREE.Group;
  tonearmPivot: THREE.Group;
  ledMat: THREE.MeshStandardMaterial;
  hitBox: THREE.Mesh;
}

export interface BrewSceneRig {
  root: THREE.Group;
  equipment: BrewEquipmentKind;
  scaleGroup: THREE.Group;
  // Shared Server Carafe (used by V60 & Clever)
  carafeGroup: THREE.Group;
  coffeeLiquidMesh: THREE.Mesh;
  coffeeMeniscusMesh: THREE.Mesh;
  carafeRippleRing: THREE.Mesh;
  // V60 Dripper
  dripperGroup: THREE.Group;
  groundsBedMesh: THREE.Mesh;
  bloomFoamRing: THREE.Mesh;
  bloomBubblesInstanced: THREE.InstancedMesh;
  // Clever Coffee Dripper
  cleverGroup: THREE.Group;
  cleverLidGroup: THREE.Group;
  cleverSlurryMesh: THREE.Mesh;
  cleverSlurrySurface: THREE.Mesh;
  cleverGroundsCrust: THREE.Mesh;
  // French Press
  frenchPressGroup: THREE.Group;
  fpLidGroup: THREE.Group;
  fpPlungerGroup: THREE.Group;
  fpLiquidMesh: THREE.Mesh;
  fpMeniscusMesh: THREE.Mesh;
  fpCrustMesh: THREE.Mesh;
  fpBottomGrounds: THREE.Mesh;
  // Shared Kettle & Coffee Dosing Cup
  kettleGroup: THREE.Group;
  spoutTipMarker: THREE.Object3D;
  dosingCupGroup: THREE.Group;
  dosingLipMarker: THREE.Object3D;
  // Dynamic Effects
  waterStreamMesh: THREE.Mesh;
  coffeeStreamMesh: THREE.Mesh;
  servingCups: [ServingCupRig, ServingCupRig];
  fpRipple: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  carafeSpoutMarker: THREE.Object3D;
  fpSpoutMarker: THREE.Object3D;
  carafeIceGroup: THREE.Group;
  fpIceGroup: THREE.Group;
  fallingIceInstanced: THREE.InstancedMesh;
  dripInstanced: THREE.InstancedMesh;
  groundsInstanced: THREE.InstancedMesh;
  steamInstanced: THREE.InstancedMesh;
  vinyl: VinylTurntableRig;
  dispose: () => void;
}

export const STREAM_RADIAL_SEGMENTS = 8;
export const STREAM_HEIGHT_SEGMENTS = 16;
export const MAX_ICE_CUBES = 16;
export const CUP_SINGLE_POS = { x: 1.65, z: 1.62 } as const;
export const CUP_PAIR_POS = [
  { x: 0.95, z: 1.88 },
  { x: 2.35, z: 1.72 },
] as const;
export const CUP_LIQUID_BASE = 0.28;
export const CUP_LIQUID_HEIGHT = 0.84;
export const DROPLET_COUNT = 22;
export const GROUNDS_PARTICLE_COUNT = 44;
export const STEAM_COUNT = 26;
export const BLOOM_BUBBLE_COUNT = 18;

export const CARAFE_LIQUID_BASE_Y = 0.032;
export const CARAFE_MAX_LIQUID_HEIGHT = 0.972; // 0.032 + 0.972 = 1.004 (exact 800 ml mark)

const CARAFE_PROFILE_STOPS: ReadonlyArray<readonly [number, number]> = [
  [0.015, 0.55],
  [0.045, 0.61],
  [0.13, 0.68],
  [0.34, 0.72],
  [0.78, 0.62],
  [1.15, 0.49],
  [1.32, 0.47],
  [1.4, 0.53],
];

/** Exact outer borosilicate radius of the 800 ml carafe at local height `y`. */
export function carafeOuterRadiusAtY(y: number): number {
  if (y <= CARAFE_PROFILE_STOPS[0][0]) return CARAFE_PROFILE_STOPS[0][1];
  for (let i = 1; i < CARAFE_PROFILE_STOPS.length; i++) {
    const [y0, r0] = CARAFE_PROFILE_STOPS[i - 1];
    const [y1, r1] = CARAFE_PROFILE_STOPS[i];
    if (y <= y1) {
      const t = (y - y0) / (y1 - y0);
      return r0 + (r1 - r0) * t;
    }
  }
  return CARAFE_PROFILE_STOPS[CARAFE_PROFILE_STOPS.length - 1][1];
}

/** Inner liquid radius inside the 800 ml carafe at local height `y` (sits cleanly inside glass wall). */
export function carafeInnerRadiusAtY(y: number): number {
  return Math.max(0.4, carafeOuterRadiusAtY(y) - 0.035);
}

export function buildBrewSceneRig(
  textures: BrewProceduralTextures,
  isSoftwareGl: boolean,
  equipment: BrewEquipmentKind
): BrewSceneRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const root = new THREE.Group();

  // Shared PBR Materials with crisp roughness/metalness contrast
  const matteBlackMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1a1817,
      roughness: 0.72,
      metalness: 0.18,
    })
  );
  const rubberMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x252220,
      roughness: 0.92,
      metalness: 0.04,
    })
  );
  const brushedSteelMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd6d2cc,
      roughness: 0.24,
      metalness: 0.88,
    })
  );
  const brushedBrassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xc98845,
      roughness: 0.26,
      metalness: 0.86,
    })
  );
  const walnutWoodMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x6f4728,
      roughness: 0.46,
      metalness: 0.04,
    })
  );
  const ceramicAlabasterMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xf4ece0,
      roughness: 0.22,
      metalness: 0.02,
      clearcoat: 0.55,
      clearcoatRoughness: 0.16,
    })
  );
  const paperFilterMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe3d1b6,
      roughness: 0.94,
      metalness: 0.0,
      side: THREE.DoubleSide,
    })
  );
  const borosilicateGlassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: isSoftwareGl ? 0xe4eef7 : 0xffffff,
      roughness: 0.06,
      metalness: 0.02,
      transmission: isSoftwareGl ? 0 : 0.92,
      transparent: true,
      opacity: isSoftwareGl ? 0.24 : 1.0,
      ior: 1.5,
      thickness: 0.26,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      depthWrite: false,
      side: THREE.FrontSide,
    })
  );
  const glassRimMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xd9e7f4,
      roughness: 0.1,
      metalness: 0.1,
      transparent: true,
      opacity: 0.62,
      clearcoat: 1.0,
    })
  );
  // Smoked-Amber Tritan material for authentic Clever Coffee Dripper
  const cleverTritanMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x8d6748,
      roughness: 0.14,
      metalness: 0.04,
      transmission: isSoftwareGl ? 0 : 0.68,
      transparent: true,
      opacity: isSoftwareGl ? 0.42 : 0.88,
      ior: 1.49,
      thickness: 0.28,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const cleverRimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x5c3e26,
      roughness: 0.32,
      metalness: 0.12,
    })
  );
  const valveSiliconeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xb64b2a,
      roughness: 0.62,
      metalness: 0.05,
    })
  );
  const brewedCoffeeMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x421c0a,
      emissive: 0x381506,
      emissiveIntensity: 0.38,
      roughness: 0.09,
      metalness: 0.05,
      transparent: true,
      opacity: 0.76,
      depthWrite: false,
      clearcoat: 0.95,
      clearcoatRoughness: 0.06,
    })
  );
  const clearHotWaterMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x99bcd8,
      emissive: 0x3b5870,
      emissiveIntensity: 0.18,
      roughness: 0.06,
      metalness: 0.05,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      clearcoat: 1.0,
    })
  );
  const coffeeMeniscusMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x421c0a,
      emissive: 0x381506,
      emissiveIntensity: 0.38,
      roughness: 0.07,
      metalness: 0.08,
      transparent: true,
      opacity: 0.76,
      depthWrite: false,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
    })
  );
  const groundsMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.groundsAlbedo,
      bumpMap: textures.groundsBump,
      bumpScale: 0.045,
      roughness: 0.88,
      metalness: 0.02,
    })
  );
  const bloomFoamMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xc27e40,
      roughness: 0.72,
      metalness: 0.02,
      transparent: true,
      opacity: 0.88,
    })
  );
  const waterStreamMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xdff2ff,
      emissive: 0x9cd1ff,
      emissiveIntensity: 0.38,
      roughness: 0.05,
      metalness: 0.08,
      transparent: true,
      opacity: 0.9,
      clearcoat: 1.0,
    })
  );
  const dosingCupMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x2e2a27,
      roughness: 0.36,
      metalness: 0.12,
      clearcoat: 0.45,
    })
  );

  // ------------------------------------------------------------------
  // 0. Barista Countertop & Grounding Contact Shadows
  // ------------------------------------------------------------------
  const counterGeo = track(new THREE.CylinderGeometry(7.2, 7.2, 0.28, 48));
  const counterMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xcab092,
      map: textures.woodAlbedo,
      bumpMap: textures.woodBump,
      bumpScale: 0.018,
      roughness: 0.76,
      metalness: 0.03,
    })
  );
  const counterMesh = new THREE.Mesh(counterGeo, counterMat);
  counterMesh.position.y = -0.14;
  counterMesh.receiveShadow = true;
  root.add(counterMesh);

  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    })
  );
  const mainShadow = new THREE.Mesh(track(new THREE.CircleGeometry(1.75, 32)), shadowMat);
  mainShadow.rotation.x = -Math.PI / 2;
  mainShadow.position.set(0, 0.015, 0);
  root.add(mainShadow);

  const kettlePadShadow = new THREE.Mesh(track(new THREE.CircleGeometry(1.15, 32)), shadowMat);
  kettlePadShadow.rotation.x = -Math.PI / 2;
  kettlePadShadow.position.set(2.38, 0.015, 0.05);
  root.add(kettlePadShadow);

  const dishShadow = new THREE.Mesh(track(new THREE.CircleGeometry(0.88, 32)), shadowMat);
  dishShadow.rotation.x = -Math.PI / 2;
  dishShadow.position.set(-2.05, 0.015, -0.12);
  root.add(dishShadow);

  // Side Resting Ceramic Dish (left side)
  const dishPoints = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.48, 0.0),
    new THREE.Vector2(0.65, 0.07),
    new THREE.Vector2(0.68, 0.13),
    new THREE.Vector2(0.62, 0.14),
    new THREE.Vector2(0.45, 0.05),
    new THREE.Vector2(0.0, 0.05),
  ];
  const restingDish = new THREE.Mesh(
    track(new THREE.LatheGeometry(dishPoints, 32)),
    ceramicAlabasterMat
  );
  restingDish.position.set(-2.05, 0.0, -0.12);
  restingDish.castShadow = true;
  restingDish.receiveShadow = true;
  root.add(restingDish);

  // Side Walnut Kettle Coaster Pad (right side)
  const kettlePad = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.86, 0.9, 0.08, 36)),
    walnutWoodMat
  );
  kettlePad.position.set(2.38, 0.04, 0.05);
  kettlePad.castShadow = true;
  kettlePad.receiveShadow = true;
  root.add(kettlePad);

  // ------------------------------------------------------------------
  // 1. Composite Digital Brew Scale with LIVE Dynamic OLED Display
  // ------------------------------------------------------------------
  const scaleGroup = new THREE.Group();
  const scaleShape = new THREE.Shape();
  const sw = 1.98;
  const sd = 2.12;
  const r = 0.22;
  scaleShape.moveTo(-sw / 2 + r, -sd / 2);
  scaleShape.lineTo(sw / 2 - r, -sd / 2);
  scaleShape.quadraticCurveTo(sw / 2, -sd / 2, sw / 2, -sd / 2 + r);
  scaleShape.lineTo(sw / 2, sd / 2 - r);
  scaleShape.quadraticCurveTo(sw / 2, sd / 2, sw / 2 - r, sd / 2);
  scaleShape.lineTo(-sw / 2 + r, sd / 2);
  scaleShape.quadraticCurveTo(-sw / 2, sd / 2, -sw / 2, sd / 2 - r);
  scaleShape.lineTo(-sw / 2, -sd / 2 + r);
  scaleShape.quadraticCurveTo(-sw / 2, -sd / 2, -sw / 2 + r, -sd / 2);

  const scaleBodyGeo = track(
    new THREE.ExtrudeGeometry(scaleShape, {
      depth: 0.16,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.03,
      bevelSegments: 3,
    })
  );
  scaleBodyGeo.rotateX(Math.PI / 2);
  const scaleBody = new THREE.Mesh(scaleBodyGeo, matteBlackMat);
  scaleBody.position.y = 0.21;
  scaleBody.castShadow = true;
  scaleBody.receiveShadow = true;
  scaleGroup.add(scaleBody);

  const footGeo = track(new THREE.CylinderGeometry(0.09, 0.1, 0.03, 12));
  [
    [-0.72, -0.75],
    [0.72, -0.75],
    [-0.72, 0.75],
    [0.72, 0.75],
  ].forEach(([fx, fz]) => {
    const foot = new THREE.Mesh(footGeo, rubberMat);
    foot.position.set(fx, 0.015, fz);
    scaleGroup.add(foot);
  });

  const weighPlate = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.76, 0.78, 0.03, 36)),
    brushedSteelMat
  );
  weighPlate.position.set(0, 0.255, -0.14);
  weighPlate.receiveShadow = true;
  scaleGroup.add(weighPlate);

  const weighPad = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.72, 0.72, 0.02, 36)),
    rubberMat
  );
  weighPad.position.set(0, 0.28, -0.14);
  weighPad.receiveShadow = true;
  scaleGroup.add(weighPad);

  // High-contrast Dynamic OLED Display Panel on angled front bezel
  const displayMat = track(
    new THREE.MeshBasicMaterial({
      map: textures.scaleDisplay,
    })
  );
  const displayPlate = new THREE.Mesh(track(new THREE.PlaneGeometry(1.52, 0.36)), displayMat);
  displayPlate.rotation.x = -Math.PI / 2 + 0.14;
  displayPlate.position.set(0, 0.254, 0.81);
  scaleGroup.add(displayPlate);

  root.add(scaleGroup);

  // ------------------------------------------------------------------
  // 2. Shared Borosilicate Glass Server Carafe (for V60 & Clever)
  // ------------------------------------------------------------------
  const carafeGroup = new THREE.Group();
  carafeGroup.position.set(0, 0.305, -0.14);
  carafeGroup.visible = equipment !== 'frenchpress';

  // Open-bottom Lathe profile (no x=0 center pole!) prevents radial starburst normal pinching
  const carafePoints = [
    new THREE.Vector2(0.55, 0.015),
    new THREE.Vector2(0.61, 0.045),
    new THREE.Vector2(0.68, 0.13),
    new THREE.Vector2(0.72, 0.34),
    new THREE.Vector2(0.62, 0.78),
    new THREE.Vector2(0.49, 1.15),
    new THREE.Vector2(0.47, 1.32),
    new THREE.Vector2(0.53, 1.4),
  ];
  const carafeGlass = new THREE.Mesh(
    track(new THREE.LatheGeometry(carafePoints, 48)),
    borosilicateGlassMat
  );
  carafeGlass.renderOrder = 6;
  carafeGroup.add(carafeGlass);

  // Clean flat borosilicate bottom disc (pure +Y normals, zero Z-fighting with scale pad)
  const carafeBottomMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xdce8f4,
      roughness: 0.08,
      metalness: 0.02,
      transparent: true,
      opacity: isSoftwareGl ? 0.26 : 0.34,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      depthWrite: false,
      side: THREE.FrontSide,
    })
  );
  const carafeBottomDisc = new THREE.Mesh(
    track(new THREE.CircleGeometry(0.55, 48)),
    carafeBottomMat
  );
  carafeBottomDisc.rotation.x = -Math.PI / 2;
  carafeBottomDisc.position.y = 0.016;
  carafeBottomDisc.renderOrder = 5;
  carafeGroup.add(carafeBottomDisc);

  // Crisp circular thick-glass base bevel ring
  const carafeBaseRing = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.555, 0.022, 14, 48)),
    glassRimMat
  );
  carafeBaseRing.rotation.x = Math.PI / 2;
  carafeBaseRing.position.y = 0.022;
  carafeBaseRing.renderOrder = 6;
  carafeGroup.add(carafeBaseRing);

  const neckCollar = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.49, 0.035, 14, 36)),
    brushedBrassMat
  );
  neckCollar.rotation.x = Math.PI / 2;
  neckCollar.position.y = 1.24;
  carafeGroup.add(neckCollar);

  const carafeHandleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.49, 1.18, 0),
    new THREE.Vector3(-0.88, 1.12, 0),
    new THREE.Vector3(-0.96, 0.68, 0),
    new THREE.Vector3(-0.82, 0.32, 0),
    new THREE.Vector3(-0.67, 0.28, 0),
  ]);
  const carafeHandle = new THREE.Mesh(
    track(new THREE.TubeGeometry(carafeHandleCurve, 28, 0.048, 12, false)),
    borosilicateGlassMat
  );
  carafeHandle.renderOrder = 6;
  carafeGroup.add(carafeHandle);

  const markingsMat = track(
    new THREE.MeshBasicMaterial({
      map: textures.carafeScale,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  // Conform 200-800 ml glass markings directly onto the curved carafe exterior
  const markingsHeight = 1.152; // 0 ml @ y=0.032, 800 ml (v=0.8516) @ y=1.004
  const markingsCenterY = 0.023 + markingsHeight / 2;
  const markingsGeo = track(
    new THREE.CylinderGeometry(1, 1, markingsHeight, 32, 12, true, -0.78, 1.56)
  );
  const mPos = markingsGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < mPos.count; i++) {
    const vx = mPos.getX(i);
    const vy = mPos.getY(i);
    const vz = mPos.getZ(i);
    const carafeY = markingsCenterY + vy;
    const rad = carafeOuterRadiusAtY(carafeY) + 0.008;
    mPos.setXYZ(i, vx * rad, vy, vz * rad);
  }
  mPos.needsUpdate = true;
  markingsGeo.computeVertexNormals();

  const markingsCyl = new THREE.Mesh(markingsGeo, markingsMat);
  markingsCyl.position.y = markingsCenterY;
  markingsCyl.renderOrder = 7;
  carafeGroup.add(markingsCyl);

  const carafeTopRim = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.525, 0.018, 12, 36)),
    glassRimMat
  );
  carafeTopRim.rotation.x = Math.PI / 2;
  carafeTopRim.position.y = 1.4;
  carafeTopRim.renderOrder = 7;
  carafeGroup.add(carafeTopRim);

  const liquidPoints = [
    new THREE.Vector2(0.53, 0.0),
    new THREE.Vector2(0.64, 0.12),
    new THREE.Vector2(0.67, 0.34),
    new THREE.Vector2(0.59, 0.74),
    new THREE.Vector2(0.49, 0.972),
  ];
  const coffeeLiquidMesh = new THREE.Mesh(
    track(new THREE.LatheGeometry(liquidPoints, 44)),
    brewedCoffeeMat
  );
  coffeeLiquidMesh.position.y = CARAFE_LIQUID_BASE_Y;
  coffeeLiquidMesh.scale.set(1, 1, 1);
  coffeeLiquidMesh.visible = false;
  coffeeLiquidMesh.renderOrder = 2;
  carafeGroup.add(coffeeLiquidMesh);

  const coffeeMeniscusMesh = new THREE.Mesh(
    track(new THREE.CircleGeometry(0.55, 36)),
    coffeeMeniscusMat
  );
  coffeeMeniscusMesh.rotation.x = -Math.PI / 2;
  coffeeMeniscusMesh.position.y = 0.06;
  coffeeMeniscusMesh.visible = false;
  coffeeMeniscusMesh.renderOrder = 3;
  carafeGroup.add(coffeeMeniscusMesh);

  const rippleMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xd99652,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    })
  );
  const carafeRippleRing = new THREE.Mesh(
    track(new THREE.RingGeometry(0.04, 0.08, 28)),
    rippleMat
  );
  carafeRippleRing.rotation.x = -Math.PI / 2;
  carafeRippleRing.position.y = 0.13;
  carafeRippleRing.visible = false;
  carafeRippleRing.renderOrder = 4;
  carafeGroup.add(carafeRippleRing);

  root.add(carafeGroup);

  // ------------------------------------------------------------------
  // 3A. Composite Ceramic V60 Dripper (when equipment === 'v60')
  // ------------------------------------------------------------------
  const dripperGroup = new THREE.Group();
  dripperGroup.position.set(0, 1.69, -0.14);
  dripperGroup.visible = equipment === 'v60';

  const dripperFlange = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.6, 0.58, 0.06, 36)),
    ceramicAlabasterMat
  );
  dripperFlange.position.y = 0.03;
  dripperFlange.castShadow = true;
  dripperFlange.receiveShadow = true;
  dripperGroup.add(dripperFlange);

  const dripperAccentBand = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.59, 0.018, 12, 36)),
    brushedBrassMat
  );
  dripperAccentBand.rotation.x = Math.PI / 2;
  dripperAccentBand.position.y = 0.03;
  dripperGroup.add(dripperAccentBand);

  const conePoints = [
    new THREE.Vector2(0.14, 0.02),
    new THREE.Vector2(0.24, 0.2),
    new THREE.Vector2(0.45, 0.52),
    new THREE.Vector2(0.68, 0.88),
    new THREE.Vector2(0.74, 0.94),
    new THREE.Vector2(0.69, 0.95),
    new THREE.Vector2(0.41, 0.52),
    new THREE.Vector2(0.19, 0.2),
    new THREE.Vector2(0.11, 0.02),
  ];
  const dripperCone = new THREE.Mesh(
    track(new THREE.LatheGeometry(conePoints, 40)),
    ceramicAlabasterMat
  );
  dripperCone.castShadow = true;
  dripperCone.receiveShadow = true;
  dripperGroup.add(dripperCone);

  const dripperTopRim = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.715, 0.015, 10, 36)),
    brushedBrassMat
  );
  dripperTopRim.rotation.x = Math.PI / 2;
  dripperTopRim.position.y = 0.945;
  dripperGroup.add(dripperTopRim);

  const dripperHandleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.62, 0.8, 0),
    new THREE.Vector3(-0.92, 0.72, 0),
    new THREE.Vector3(-0.92, 0.35, 0),
    new THREE.Vector3(-0.48, 0.22, 0),
  ]);
  const dripperHandle = new THREE.Mesh(
    track(new THREE.TubeGeometry(dripperHandleCurve, 24, 0.042, 10, false)),
    ceramicAlabasterMat
  );
  dripperHandle.castShadow = true;
  dripperGroup.add(dripperHandle);

  const filterPoints = [
    new THREE.Vector2(0.08, 0.06),
    new THREE.Vector2(0.42, 0.55),
    new THREE.Vector2(0.72, 1.05),
  ];
  const paperFilter = new THREE.Mesh(
    track(new THREE.LatheGeometry(filterPoints, 32)),
    paperFilterMat
  );
  dripperGroup.add(paperFilter);

  const groundsBedMesh = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.43, 28, 12, 0, Math.PI * 2, 0, Math.PI * 0.5)),
    groundsMat
  );
  groundsBedMesh.position.y = 0.53;
  groundsBedMesh.scale.set(1, 0.04, 1);
  groundsBedMesh.visible = false;
  dripperGroup.add(groundsBedMesh);

  const bloomFoamRing = new THREE.Mesh(
    track(new THREE.RingGeometry(0.14, 0.39, 32)),
    bloomFoamMat
  );
  bloomFoamRing.rotation.x = -Math.PI / 2;
  bloomFoamRing.position.y = 0.56;
  bloomFoamRing.visible = false;
  dripperGroup.add(bloomFoamRing);

  const bubbleGeo = track(new THREE.SphereGeometry(0.022, 8, 8));
  const bubbleMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xd99b56,
      emissive: 0x6b3a14,
      emissiveIntensity: 0.22,
      roughness: 0.28,
      metalness: 0.05,
      transparent: true,
      opacity: 0.88,
      clearcoat: 0.85,
    })
  );
  const bloomBubblesInstanced = new THREE.InstancedMesh(
    bubbleGeo,
    bubbleMat,
    BLOOM_BUBBLE_COUNT
  );
  bloomBubblesInstanced.frustumCulled = false;
  bloomBubblesInstanced.renderOrder = 5;
  bloomBubblesInstanced.visible = false;
  dripperGroup.add(bloomBubblesInstanced);

  root.add(dripperGroup);

  // ------------------------------------------------------------------
  // 3B. Composite Clever Coffee Dripper (8 parts, smoked-amber Tritan + valve + lid)
  // ------------------------------------------------------------------
  const cleverGroup = new THREE.Group();
  cleverGroup.position.set(-2.05, 0.06, -0.12);
  cleverGroup.visible = equipment === 'clever';

  // Bottom skirt & seating ring that triggers the release valve when lowered onto carafe
  const cleverBaseSkirt = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.46, 0.55, 0.24, 36, 1, true)),
    cleverRimMat
  );
  cleverBaseSkirt.position.y = 0.12;
  cleverBaseSkirt.castShadow = true;
  cleverGroup.add(cleverBaseSkirt);

  // Silicone bottom release valve ring (distinctive Clever detail)
  const cleverValveRing = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.22, 0.24, 0.1, 24)),
    valveSiliconeMat
  );
  cleverValveRing.position.y = 0.16;
  cleverGroup.add(cleverValveRing);

  // Main Smoked-Amber Translucent Vessel (classic flat-bottomed trapezoidal Clever profile, no center pole)
  const cleverBodyPts = [
    new THREE.Vector2(0.22, 0.2),
    new THREE.Vector2(0.42, 0.2),
    new THREE.Vector2(0.56, 0.52),
    new THREE.Vector2(0.7, 1.05),
    new THREE.Vector2(0.74, 1.18),
    new THREE.Vector2(0.69, 1.18),
    new THREE.Vector2(0.64, 1.04),
    new THREE.Vector2(0.5, 0.52),
    new THREE.Vector2(0.36, 0.24),
    new THREE.Vector2(0.22, 0.24),
  ];
  const cleverBody = new THREE.Mesh(
    track(new THREE.LatheGeometry(cleverBodyPts, 44)),
    cleverTritanMat
  );
  cleverBody.renderOrder = 6;
  cleverGroup.add(cleverBody);

  // Dark bronze top lip rim for crisp silhouette
  const cleverTopLip = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.72, 0.025, 12, 36)),
    cleverRimMat
  );
  cleverTopLip.rotation.x = Math.PI / 2;
  cleverTopLip.position.y = 1.18;
  cleverGroup.add(cleverTopLip);

  // Solid matte-black Clever side handle
  const cleverHandleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.68, 1.04, 0),
    new THREE.Vector3(-1.02, 0.96, 0),
    new THREE.Vector3(-1.02, 0.45, 0),
    new THREE.Vector3(-0.56, 0.34, 0),
  ]);
  const cleverHandle = new THREE.Mesh(
    track(new THREE.TubeGeometry(cleverHandleCurve, 24, 0.055, 12, false)),
    matteBlackMat
  );
  cleverHandle.castShadow = true;
  cleverGroup.add(cleverHandle);

  // Internal trapezoidal paper filter cone inside Clever
  const cleverFilterPts = [
    new THREE.Vector2(0.0, 0.25),
    new THREE.Vector2(0.34, 0.25),
    new THREE.Vector2(0.67, 1.24),
  ];
  const cleverPaperFilter = new THREE.Mesh(
    track(new THREE.LatheGeometry(cleverFilterPts, 32)),
    paperFilterMat
  );
  cleverGroup.add(cleverPaperFilter);

  // Internal Clever Immersion Liquid Slurry (changes from hot water -> rich dark coffee!)
  const cleverSlurryPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.33, 0.0),
    new THREE.Vector2(0.58, 0.72),
  ];
  const cleverSlurryMat = track(clearHotWaterMat.clone());
  const cleverSlurryMesh = new THREE.Mesh(
    track(new THREE.LatheGeometry(cleverSlurryPts, 32)),
    cleverSlurryMat
  );
  cleverSlurryMesh.position.y = 0.26;
  cleverSlurryMesh.scale.set(1, 0.001, 1);
  cleverSlurryMesh.visible = false;
  cleverSlurryMesh.renderOrder = 3;
  cleverGroup.add(cleverSlurryMesh);

  const cleverSlurrySurfaceMat = track(clearHotWaterMat.clone());
  const cleverSlurrySurface = new THREE.Mesh(
    track(new THREE.CircleGeometry(0.57, 32)),
    cleverSlurrySurfaceMat
  );
  cleverSlurrySurface.rotation.x = -Math.PI / 2;
  cleverSlurrySurface.position.y = 0.96;
  cleverSlurrySurface.visible = false;
  cleverSlurrySurface.renderOrder = 4;
  cleverGroup.add(cleverSlurrySurface);

  // Floating Coffee Grounds Crust atop water in Clever
  const cleverGroundsCrust = new THREE.Mesh(
    track(new THREE.CircleGeometry(0.55, 32)),
    groundsMat
  );
  cleverGroundsCrust.rotation.x = -Math.PI / 2;
  cleverGroundsCrust.position.y = 0.975;
  cleverGroundsCrust.visible = false;
  cleverGroundsCrust.renderOrder = 5;
  cleverGroup.add(cleverGroundsCrust);

  // Animated Clever Immersion Lid (closes cleanly during Steep, parks to side when open)
  const cleverLidGroup = new THREE.Group();
  const cleverLidDisc = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.75, 0.73, 0.06, 36)),
    cleverRimMat
  );
  cleverLidDisc.castShadow = true;
  cleverLidGroup.add(cleverLidDisc);
  const cleverLidKnob = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.11, 0.14, 0.1, 24)),
    walnutWoodMat
  );
  cleverLidKnob.position.y = 0.08;
  cleverLidGroup.add(cleverLidKnob);
  cleverLidGroup.position.set(0, 1.24, 0);
  cleverGroup.add(cleverLidGroup);

  root.add(cleverGroup);

  // ------------------------------------------------------------------
  // 3C. Composite French Press (9 parts, borosilicate beaker + frame + animated mesh plunger)
  // ------------------------------------------------------------------
  const frenchPressGroup = new THREE.Group();
  frenchPressGroup.position.set(0, 0.29, -0.14);
  frenchPressGroup.visible = equipment === 'frenchpress';

  // Matte-black metal base cradle
  const fpBase = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.68, 0.71, 0.18, 40)),
    matteBlackMat
  );
  fpBase.position.y = 0.09;
  fpBase.castShadow = true;
  fpBase.receiveShadow = true;
  frenchPressGroup.add(fpBase);

  // Brass lower accent ring
  const fpBrassBase = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.69, 0.018, 12, 36)),
    brushedBrassMat
  );
  fpBrassBase.rotation.x = Math.PI / 2;
  fpBrassBase.position.y = 0.18;
  frenchPressGroup.add(fpBrassBase);

  // Tall Cylindrical Borosilicate Glass Beaker
  const fpGlass = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.64, 0.64, 1.82, 40, 12, true)),
    borosilicateGlassMat
  );
  fpGlass.position.y = 1.08;
  fpGlass.renderOrder = 6;
  frenchPressGroup.add(fpGlass);

  // Crisp top glass rim & pouring spout collar
  const fpTopGlassRim = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.645, 0.018, 12, 36)),
    glassRimMat
  );
  fpTopGlassRim.rotation.x = Math.PI / 2;
  fpTopGlassRim.position.y = 1.99;
  fpTopGlassRim.renderOrder = 7;
  frenchPressGroup.add(fpTopGlassRim);

  // Matte-black frame vertical struts & upper collar ring
  const fpTopCollar = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.665, 0.032, 12, 36)),
    matteBlackMat
  );
  fpTopCollar.rotation.x = Math.PI / 2;
  fpTopCollar.position.y = 1.72;
  frenchPressGroup.add(fpTopCollar);

  const fpStrutGeo = track(new THREE.BoxGeometry(0.05, 1.56, 0.04));
  [-0.66, 0.66].forEach((sx) => {
    const strut = new THREE.Mesh(fpStrutGeo, matteBlackMat);
    strut.position.set(sx, 0.95, 0);
    frenchPressGroup.add(strut);
  });

  // Ergonomic curved French Press handle (-X side)
  const fpHandleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.67, 1.66, 0),
    new THREE.Vector3(-1.12, 1.6, 0),
    new THREE.Vector3(-1.16, 1.0, 0),
    new THREE.Vector3(-1.06, 0.44, 0),
    new THREE.Vector3(-0.68, 0.34, 0),
  ]);
  const fpHandle = new THREE.Mesh(
    track(new THREE.TubeGeometry(fpHandleCurve, 28, 0.06, 12, false)),
    rubberMat
  );
  fpHandle.castShadow = true;
  frenchPressGroup.add(fpHandle);

  // Measurement ticks on French Press glass (200–800 ml, exact match to liquid y=0.19..1.61)
  const fpMarkings = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.65, 0.65, 1.683, 32, 1, true, -0.75, 1.5)),
    markingsMat
  );
  fpMarkings.position.y = 1.018;
  fpMarkings.renderOrder = 7;
  frenchPressGroup.add(fpMarkings);

  // Internal French Press Liquid (clear hot water -> dark rich coffee once grounds added)
  const fpLiquidMat = track(clearHotWaterMat.clone());
  const fpLiquidGeo = track(new THREE.CylinderGeometry(0.59, 0.59, 1.42, 36));
  fpLiquidGeo.translate(0, 0.71, 0); // pivot at bottom y=0
  const fpLiquidMesh = new THREE.Mesh(fpLiquidGeo, fpLiquidMat);
  fpLiquidMesh.position.y = 0.19;
  fpLiquidMesh.scale.set(1, 0.001, 1);
  fpLiquidMesh.visible = false;
  fpLiquidMesh.renderOrder = 2;
  frenchPressGroup.add(fpLiquidMesh);

  const fpMeniscusMat = track(clearHotWaterMat.clone());
  const fpMeniscusMesh = new THREE.Mesh(
    track(new THREE.CircleGeometry(0.59, 36)),
    fpMeniscusMat
  );
  fpMeniscusMesh.rotation.x = -Math.PI / 2;
  fpMeniscusMesh.position.y = 0.2;
  fpMeniscusMesh.visible = false;
  fpMeniscusMesh.renderOrder = 3;
  frenchPressGroup.add(fpMeniscusMesh);

  // Floating Coarse Coffee Grounds Crust (top during dosing/steep)
  const fpCrustMesh = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.585, 0.585, 0.06, 36)),
    groundsMat
  );
  fpCrustMesh.position.y = 1.58;
  fpCrustMesh.visible = false;
  fpCrustMesh.renderOrder = 4;
  frenchPressGroup.add(fpCrustMesh);

  // Compressed Coffee Grounds Bed at bottom (visible after plunger presses down)
  const fpBottomGrounds = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.585, 0.585, 0.14, 36)),
    groundsMat
  );
  fpBottomGrounds.position.y = 0.26;
  fpBottomGrounds.visible = false;
  fpBottomGrounds.renderOrder = 3;
  frenchPressGroup.add(fpBottomGrounds);

  // French Press Dome Lid + Animated Stainless Plunger Rod & Mesh Screen
  const fpLidGroup = new THREE.Group();
  fpLidGroup.position.set(0, 2.02, 0);

  const fpLidDome = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.62, 0.67, 0.14, 36)),
    matteBlackMat
  );
  fpLidDome.castShadow = true;
  fpLidGroup.add(fpLidDome);

  const fpLidBrassCollar = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.11, 0.13, 0.08, 20)),
    brushedBrassMat
  );
  fpLidBrassCollar.position.y = 0.1;
  fpLidGroup.add(fpLidBrassCollar);

  // Sliding Plunger Sub-Group (moves along local Y: 0 = UP, -1.24 = PLUNGED DOWN)
  const fpPlungerGroup = new THREE.Group();
  const fpRod = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.028, 0.028, 1.78, 16)),
    brushedSteelMat
  );
  fpRod.position.y = 0.05;
  fpPlungerGroup.add(fpRod);

  const fpKnobStem = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.05, 0.06, 0.08, 18)),
    brushedBrassMat
  );
  fpKnobStem.position.y = 0.94;
  fpPlungerGroup.add(fpKnobStem);

  const fpPlungerKnob = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.15, 0.12, 0.13, 24)),
    walnutWoodMat
  );
  fpPlungerKnob.position.y = 1.03;
  fpPlungerKnob.castShadow = true;
  fpPlungerGroup.add(fpPlungerKnob);

  // Fine Metal Mesh Plunger Disc + Spiral Retainer Plate inside glass cylinder
  const fpMeshScreen = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.57, 0.57, 0.035, 36)),
    brushedSteelMat
  );
  fpMeshScreen.position.y = -0.82;
  fpMeshScreen.renderOrder = 4;
  fpPlungerGroup.add(fpMeshScreen);

  const fpMeshRing = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.56, 0.025, 10, 36)),
    brushedBrassMat
  );
  fpMeshRing.rotation.x = Math.PI / 2;
  fpMeshRing.position.y = -0.82;
  fpPlungerGroup.add(fpMeshRing);

  fpLidGroup.add(fpPlungerGroup);
  frenchPressGroup.add(fpLidGroup);

  root.add(frenchPressGroup);

  // ------------------------------------------------------------------
  // 4. Composite Matte-Black Gooseneck Kettle (8 parts)
  // ------------------------------------------------------------------
  const kettleGroup = new THREE.Group();
  kettleGroup.position.set(2.38, 0.08, 0.05);

  const kettlePoints = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.68, 0.0),
    new THREE.Vector2(0.71, 0.08),
    new THREE.Vector2(0.65, 0.68),
    new THREE.Vector2(0.56, 1.24),
    new THREE.Vector2(0.51, 1.32),
    new THREE.Vector2(0.47, 1.32),
  ];
  const kettleBody = new THREE.Mesh(
    track(new THREE.LatheGeometry(kettlePoints, 40)),
    matteBlackMat
  );
  kettleBody.castShadow = true;
  kettleBody.receiveShadow = true;
  kettleGroup.add(kettleBody);

  const kettleBaseTrim = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.695, 0.024, 12, 36)),
    brushedBrassMat
  );
  kettleBaseTrim.rotation.x = Math.PI / 2;
  kettleBaseTrim.position.y = 0.06;
  kettleGroup.add(kettleBaseTrim);

  const kettleLid = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.46, 0.49, 0.08, 32)),
    matteBlackMat
  );
  kettleLid.position.y = 1.34;
  kettleLid.castShadow = true;
  kettleGroup.add(kettleLid);

  const knobStem = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.055, 0.07, 0.1, 18)),
    brushedBrassMat
  );
  knobStem.position.y = 1.42;
  kettleGroup.add(knobStem);

  const lidKnob = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.14, 0.11, 0.14, 24)),
    walnutWoodMat
  );
  lidKnob.position.y = 1.52;
  lidKnob.castShadow = true;
  kettleGroup.add(lidKnob);

  const kHandleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.54, 1.15, 0),
    new THREE.Vector3(0.98, 1.12, 0),
    new THREE.Vector3(1.12, 0.72, 0),
    new THREE.Vector3(1.06, 0.28, 0),
    new THREE.Vector3(0.84, 0.22, 0),
  ]);
  const kettleHandle = new THREE.Mesh(
    track(new THREE.TubeGeometry(kHandleCurve, 28, 0.062, 12, false)),
    rubberMat
  );
  kettleHandle.castShadow = true;
  kettleGroup.add(kettleHandle);

  const spoutCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.62, 0.24, 0),
    new THREE.Vector3(-0.98, 0.34, 0),
    new THREE.Vector3(-1.14, 0.85, 0),
    new THREE.Vector3(-1.26, 1.34, 0),
    new THREE.Vector3(-1.52, 1.44, 0),
  ]);
  const kettleSpout = new THREE.Mesh(
    track(new THREE.TubeGeometry(spoutCurve, 36, 0.052, 12, false)),
    matteBlackMat
  );
  kettleSpout.castShadow = true;
  kettleGroup.add(kettleSpout);

  const spoutNozzle = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.036, 0.054, 0.11, 16)),
    brushedBrassMat
  );
  spoutNozzle.position.set(-1.54, 1.445, 0);
  spoutNozzle.rotation.z = Math.PI / 2 - 0.32;
  kettleGroup.add(spoutNozzle);

  const spoutTipMarker = new THREE.Object3D();
  spoutTipMarker.position.set(-1.59, 1.43, 0);
  kettleGroup.add(spoutTipMarker);

  root.add(kettleGroup);

  // ------------------------------------------------------------------
  // 5. Composite Barista Coffee Dosing Cup (pours coffee grounds into brewer!)
  // ------------------------------------------------------------------
  const dosingCupGroup = new THREE.Group();
  dosingCupGroup.position.set(-2.3, 0.05, 1.05);
  dosingCupGroup.visible = false;

  const cupPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.24, 0.0),
    new THREE.Vector2(0.32, 0.28),
    new THREE.Vector2(0.36, 0.56),
    new THREE.Vector2(0.32, 0.56),
    new THREE.Vector2(0.27, 0.28),
    new THREE.Vector2(0.2, 0.05),
    new THREE.Vector2(0.0, 0.05),
  ];
  const dosingCupBody = new THREE.Mesh(
    track(new THREE.LatheGeometry(cupPts, 32)),
    dosingCupMat
  );
  dosingCupBody.castShadow = true;
  dosingCupGroup.add(dosingCupBody);

  const dosingCupBrassRim = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.34, 0.016, 10, 32)),
    brushedBrassMat
  );
  dosingCupBrassRim.rotation.x = Math.PI / 2;
  dosingCupBrassRim.position.y = 0.56;
  dosingCupGroup.add(dosingCupBrassRim);

  // Fresh ground coffee inside the dosing cup
  const dosingCupFill = new THREE.Mesh(
    track(new THREE.CircleGeometry(0.3, 24)),
    groundsMat
  );
  dosingCupFill.rotation.x = -Math.PI / 2;
  dosingCupFill.position.y = 0.44;
  dosingCupGroup.add(dosingCupFill);

  const dosingLipMarker = new THREE.Object3D();
  dosingLipMarker.position.set(0.35, 0.54, 0);
  dosingCupGroup.add(dosingLipMarker);

  root.add(dosingCupGroup);

  // ------------------------------------------------------------------
  // 6. Parabolic Pouring Water Stream
  // ------------------------------------------------------------------
  function makeStream(material: THREE.MeshPhysicalMaterial) {
    const geometry = track(new THREE.CylinderGeometry(1, 1, 1, STREAM_RADIAL_SEGMENTS, STREAM_HEIGHT_SEGMENTS, true));
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.visible = false;
    root.add(mesh);
    return mesh;
  }
  const waterStreamMesh = makeStream(waterStreamMat);
  const coffeeStreamMesh = makeStream(brewedCoffeeMat);

  // Extend the upper edge of each beaker and its rim into a small +X pouring lip.
  function addSpout(group: THREE.Group, glass: THREE.Mesh, rim: THREE.Mesh, radius: number, height: number, lipDepth: number) {
    for (const mesh of [glass, rim]) {
      const pos = mesh.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        // The torus lies in local XY before it is rotated onto the glass.
        const z = mesh === rim ? pos.getY(i) : pos.getZ(i);
        const radial = Math.hypot(x, z);
        const cosAngle = radial > 1e-4 ? Math.max(0, x / radial) : 0;
        const rimWeight = mesh === rim ? 1 :
          THREE.MathUtils.smoothstep(pos.getY(i) + mesh.position.y, height - lipDepth, height);
        pos.setX(i, x + 0.12 * Math.pow(cosAngle, 18) * rimWeight);
      }
      pos.needsUpdate = true;
      mesh.geometry.computeVertexNormals();
    }
    const marker = new THREE.Object3D();
    marker.position.set(radius + 0.12, height, 0);
    group.add(marker);
    return marker;
  }
  const carafeSpoutMarker = addSpout(carafeGroup, carafeGlass, carafeTopRim, 0.53, 1.4, 0.03);
  const fpSpoutMarker = addSpout(frenchPressGroup, fpGlass, fpTopGlassRim, 0.645, 1.99, 0.16);

  const iceGeo = track(new RoundedBoxGeometry(0.185, 0.17, 0.185, 1, 0.03));
  const cupIceGeo = track(new RoundedBoxGeometry(0.165, 0.165, 0.165, 1, 0.026));
  const iceMat = track(new THREE.MeshPhysicalMaterial({
    color: 0xdff2fc,
    emissive: 0x5ba8d4,
    emissiveIntensity: 0.16,
    roughness: 0.14,
    metalness: 0.06,
    ior: 1.31,
    reflectivity: 0.9,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    flatShading: true,
  }));
  function addIceGroup(parent: THREE.Group, geo: THREE.BufferGeometry = iceGeo) {
    const group = new THREE.Group();
    for (let i = 0; i < MAX_ICE_CUBES; i++) {
      const cube = new THREE.Mesh(geo, iceMat);
      cube.rotation.set(0.14 * Math.sin(i), i * 2.4, 0.18 * Math.cos(i));
      group.add(cube);
    }
    group.visible = false;
    parent.add(group);
    return group;
  }

  // Compact beveled mini digital scale + 350 ml glass tumbler rig
  const miniScaleW = 1.12;
  const miniScaleD = 1.22;
  const miniScaleR = 0.13;
  const miniScaleShape = new THREE.Shape();
  miniScaleShape.moveTo(-miniScaleW / 2 + miniScaleR, -miniScaleD / 2);
  miniScaleShape.lineTo(miniScaleW / 2 - miniScaleR, -miniScaleD / 2);
  miniScaleShape.quadraticCurveTo(miniScaleW / 2, -miniScaleD / 2, miniScaleW / 2, -miniScaleD / 2 + miniScaleR);
  miniScaleShape.lineTo(miniScaleW / 2, miniScaleD / 2 - miniScaleR);
  miniScaleShape.quadraticCurveTo(miniScaleW / 2, miniScaleD / 2, miniScaleW / 2 - miniScaleR, miniScaleD / 2);
  miniScaleShape.lineTo(-miniScaleW / 2 + miniScaleR, miniScaleD / 2);
  miniScaleShape.quadraticCurveTo(-miniScaleW / 2, miniScaleD / 2, -miniScaleW / 2, miniScaleD / 2 - miniScaleR);
  miniScaleShape.lineTo(-miniScaleW / 2, -miniScaleD / 2 + miniScaleR);
  miniScaleShape.quadraticCurveTo(-miniScaleW / 2, -miniScaleD / 2, -miniScaleW / 2 + miniScaleR, -miniScaleD / 2);
  const miniScaleBodyGeo = track(
    new THREE.ExtrudeGeometry(miniScaleShape, {
      depth: 0.11,
      bevelEnabled: true,
      bevelThickness: 0.022,
      bevelSize: 0.022,
      bevelSegments: 2,
    })
  );
  miniScaleBodyGeo.rotateX(Math.PI / 2);

  const miniFootGeo = track(new THREE.CylinderGeometry(0.05, 0.055, 0.02, 10));
  const miniWeighPlateGeo = track(new THREE.CylinderGeometry(0.44, 0.45, 0.02, 32));
  const miniWeighPadGeo = track(new THREE.CylinderGeometry(0.41, 0.41, 0.015, 32));
  const miniDisplayGeo = track(new THREE.PlaneGeometry(0.78, 0.24));
  const cupShadowGeo = track(new THREE.CircleGeometry(0.78, 32));
  const cupGlassGeo = track(new THREE.LatheGeometry([
    new THREE.Vector2(0.01, 0.215),
    new THREE.Vector2(0.36, 0.215),
    new THREE.Vector2(0.4, 0.275),
    new THREE.Vector2(0.43, 1.18),
    new THREE.Vector2(0.405, 1.18),
    new THREE.Vector2(0.38, 0.28),
  ], 40));
  const cupRimGeo = track(new THREE.TorusGeometry(0.418, 0.014, 8, 40));
  const cupLiquidGeo = track(
    new THREE.CylinderGeometry(0.39, 0.36, CUP_LIQUID_HEIGHT, 40).translate(0, CUP_LIQUID_HEIGHT / 2, 0)
  );
  const cupMeniscusGeo = track(new THREE.CircleGeometry(0.385, 40));

  function buildServingCupRig(scaleTexture: THREE.CanvasTexture): ServingCupRig {
    const group = new THREE.Group();
    group.scale.setScalar(0.001);
    group.visible = false;
    root.add(group);

    const cupShadow = new THREE.Mesh(cupShadowGeo, shadowMat);
    cupShadow.rotation.x = -Math.PI / 2;
    cupShadow.position.y = 0.012;

    const scaleBody = new THREE.Mesh(miniScaleBodyGeo, matteBlackMat);
    scaleBody.position.y = 0.145;
    scaleBody.castShadow = true;
    scaleBody.receiveShadow = true;
    group.add(cupShadow, scaleBody);

    [
      [-0.4, -0.44],
      [0.4, -0.44],
      [-0.4, 0.44],
      [0.4, 0.44],
    ].forEach(([fx, fz]) => {
      const foot = new THREE.Mesh(miniFootGeo, rubberMat);
      foot.position.set(fx, 0.01, fz);
      group.add(foot);
    });

    const weighPlate = new THREE.Mesh(miniWeighPlateGeo, brushedSteelMat);
    weighPlate.position.set(0, 0.175, -0.07);
    weighPlate.receiveShadow = true;
    const weighPad = new THREE.Mesh(miniWeighPadGeo, rubberMat);
    weighPad.position.set(0, 0.195, -0.07);
    weighPad.receiveShadow = true;

    const miniDisplayMat = track(new THREE.MeshBasicMaterial({ map: scaleTexture }));
    const miniDisplay = new THREE.Mesh(miniDisplayGeo, miniDisplayMat);
    miniDisplay.rotation.x = -Math.PI / 2 + 0.16;
    miniDisplay.position.set(0, 0.178, 0.47);
    group.add(weighPlate, weighPad, miniDisplay);

    const tumblerPivot = new THREE.Group();
    tumblerPivot.position.set(0, 0, -0.07);
    group.add(tumblerPivot);

    const cupGlass = new THREE.Mesh(cupGlassGeo, borosilicateGlassMat);
    cupGlass.renderOrder = 6;
    const cupRim = new THREE.Mesh(cupRimGeo, glassRimMat);
    cupRim.rotation.x = Math.PI / 2;
    cupRim.position.y = 1.18;
    const liquidMat = track(clearHotWaterMat.clone());
    const liquidMesh = new THREE.Mesh(cupLiquidGeo, liquidMat);
    liquidMesh.position.y = CUP_LIQUID_BASE;
    liquidMesh.renderOrder = 2;
    const meniscus = new THREE.Mesh(cupMeniscusGeo, liquidMat);
    meniscus.renderOrder = 3;
    meniscus.rotation.x = -Math.PI / 2;
    const ripple = carafeRippleRing.clone();
    ripple.material = track(rippleMat.clone());
    tumblerPivot.add(cupGlass, cupRim, liquidMesh, meniscus, ripple);
    const iceGroup = addIceGroup(tumblerPivot, cupIceGeo);

    return { group, liquidMesh, meniscus, ripple, iceGroup };
  }

  const cup0 = buildServingCupRig(textures.cupScaleDisplay1);
  cup0.group.position.set(CUP_SINGLE_POS.x, 0, CUP_SINGLE_POS.z);
  const cup1 = buildServingCupRig(textures.cupScaleDisplay2);
  cup1.group.position.set(CUP_PAIR_POS[1].x, 0, CUP_PAIR_POS[1].z);
  const servingCups: [ServingCupRig, ServingCupRig] = [cup0, cup1];

  const fpRipple = carafeRippleRing.clone();
  fpRipple.material = track(rippleMat.clone());
  frenchPressGroup.add(fpRipple);

  const carafeIceGroup = addIceGroup(carafeGroup, iceGeo);
  const fpIceGroup = addIceGroup(frenchPressGroup, iceGeo);
  const fallingIceInstanced = track(new THREE.InstancedMesh(iceGeo, iceMat, MAX_ICE_CUBES));
  fallingIceInstanced.visible = false;
  fallingIceInstanced.frustumCulled = false;
  root.add(fallingIceInstanced);

  // ------------------------------------------------------------------
  // 7. Instanced Falling Coffee Droplets (V60 & Clever valve release)
  // ------------------------------------------------------------------
  const dropGeo = track(new THREE.SphereGeometry(0.025, 10, 10));
  dropGeo.scale(0.85, 1.45, 0.85);
  const dropMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x3b1808,
      roughness: 0.08,
      metalness: 0.04,
      clearcoat: 1.0,
    })
  );
  const dripInstanced = new THREE.InstancedMesh(dropGeo, dropMat, DROPLET_COUNT);
  dripInstanced.frustumCulled = false;
  dripInstanced.renderOrder = 4;
  root.add(dripInstanced);

  // ------------------------------------------------------------------
  // 8. Instanced Falling Coffee Grounds Particles (for Dosing Animation!)
  // ------------------------------------------------------------------
  const grainGeo = track(new THREE.DodecahedronGeometry(0.028, 0));
  const grainMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x4b2a16,
      roughness: 0.85,
      metalness: 0.02,
    })
  );
  const groundsInstanced = new THREE.InstancedMesh(
    grainGeo,
    grainMat,
    GROUNDS_PARTICLE_COUNT
  );
  groundsInstanced.frustumCulled = false;
  groundsInstanced.renderOrder = 8;
  root.add(groundsInstanced);

  // ------------------------------------------------------------------
  // 9. Instanced Rising Steam Wisps
  // ------------------------------------------------------------------
  const steamGeo = track(new THREE.PlaneGeometry(0.56, 0.56));
  const steamMat = track(
    new THREE.MeshBasicMaterial({
      map: textures.steamPuff,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const steamInstanced = new THREE.InstancedMesh(steamGeo, steamMat, STEAM_COUNT);
  steamInstanced.frustumCulled = false;
  steamInstanced.renderOrder = 9;
  root.add(steamInstanced);

  // ------------------------------------------------------------------
  // 10. Vinyl turntable behind the brewer and Clever lid
  // ------------------------------------------------------------------
  const vinylGroup = new THREE.Group();
  const vinylScale = 1.55;
  vinylGroup.position.set(0, 0, -3.4);
  vinylGroup.scale.setScalar(vinylScale);

  const vinylShadow = new THREE.Mesh(track(new THREE.CircleGeometry(0.95, 24)), shadowMat);
  vinylShadow.rotation.x = -Math.PI / 2;
  vinylShadow.position.y = 0.015 / vinylScale;
  vinylGroup.add(vinylShadow);

  const vinylDeckMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e1b18,
      roughness: 0.48,
      metalness: 0.14,
    })
  );
  const vinylRecordMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x111010,
      roughness: 0.16,
      metalness: 0.18,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
    })
  );
  const vinylLabelMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xb85d3b,
      roughness: 0.65,
      metalness: 0.04,
    })
  );
  const vinylStripeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf4ece0,
      roughness: 0.6,
      metalness: 0.02,
    })
  );
  const vinylLedMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x5c3416,
      emissive: 0xff9a3c,
      emissiveIntensity: 0.08,
      roughness: 0.25,
      metalness: 0.1,
    })
  );

  // 4 isolation feet
  const vinylFootGeo = track(new THREE.CylinderGeometry(0.045, 0.05, 0.024, 12));
  const footCoords: ReadonlyArray<readonly [number, number]> = [
    [-0.48, -0.36],
    [0.48, -0.36],
    [-0.48, 0.36],
    [0.48, 0.36],
  ];
  for (const [fx, fz] of footCoords) {
    const foot = new THREE.Mesh(vinylFootGeo, vinylDeckMat);
    foot.position.set(fx, 0.012, fz);
    vinylGroup.add(foot);
  }

  // Walnut plinth & dark top deck
  const plinthMesh = new THREE.Mesh(
    track(new RoundedBoxGeometry(1.18, 0.16, 0.94, 3, 0.025)),
    walnutWoodMat
  );
  plinthMesh.position.set(0, 0.102, 0);
  plinthMesh.castShadow = true;
  plinthMesh.receiveShadow = true;
  vinylGroup.add(plinthMesh);

  const deckMesh = new THREE.Mesh(
    track(new RoundedBoxGeometry(1.08, 0.016, 0.84, 2, 0.01)),
    vinylDeckMat
  );
  deckMesh.position.set(0, 0.184, 0);
  deckMesh.receiveShadow = true;
  vinylGroup.add(deckMesh);

  // Spinning platter + vinyl record + label + visible rotation stripe
  const platterGroup = new THREE.Group();
  platterGroup.position.set(-0.09, 0.195, 0.01);

  const platterBase = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.39, 0.39, 0.016, 32)),
    brushedBrassMat
  );
  platterBase.position.y = 0.008;
  platterBase.castShadow = true;
  platterGroup.add(platterBase);

  const recordDisc = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.375, 0.375, 0.012, 32)),
    vinylRecordMat
  );
  recordDisc.position.y = 0.022;
  platterGroup.add(recordDisc);

  const recordLabel = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.13, 0.13, 0.015, 24)),
    vinylLabelMat
  );
  recordLabel.position.y = 0.023;
  platterGroup.add(recordLabel);

  const labelStripe = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.095, 0.004, 0.024)),
    vinylStripeMat
  );
  labelStripe.position.set(0.045, 0.031, 0);
  platterGroup.add(labelStripe);

  const spindle = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.013, 0.013, 0.042, 12)),
    brushedBrassMat
  );
  spindle.position.y = 0.036;
  platterGroup.add(spindle);
  vinylGroup.add(platterGroup);

  // Tonearm assembly
  const tonearmGimbal = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.055, 0.062, 0.04, 16)),
    brushedBrassMat
  );
  tonearmGimbal.position.set(0.41, 0.21, -0.25);
  vinylGroup.add(tonearmGimbal);

  const tonearmPivot = new THREE.Group();
  tonearmPivot.position.set(0.41, 0.24, -0.25);
  tonearmPivot.rotation.set(-0.07, 0.02, 0);

  const counterweight = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.032, 0.032, 0.055, 14)),
    vinylDeckMat
  );
  counterweight.rotation.x = Math.PI / 2;
  counterweight.position.set(0, 0, -0.075);
  tonearmPivot.add(counterweight);

  const armTube = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.009, 0.009, 0.56, 10)),
    brushedBrassMat
  );
  armTube.rotation.x = Math.PI / 2;
  armTube.position.set(0, 0, 0.2);
  tonearmPivot.add(armTube);

  const headshell = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.038, 0.022, 0.075)),
    vinylDeckMat
  );
  headshell.position.set(-0.015, -0.006, 0.49);
  headshell.rotation.y = 0.22;
  tonearmPivot.add(headshell);
  vinylGroup.add(tonearmPivot);

  // Rotary knob & status LED
  const volumeKnob = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.036, 0.038, 0.028, 18)),
    brushedBrassMat
  );
  volumeKnob.position.set(0.44, 0.202, 0.33);
  vinylGroup.add(volumeKnob);

  const statusLed = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.018, 10, 10)),
    vinylLedMat
  );
  statusLed.position.set(-0.46, 0.195, 0.35);
  vinylGroup.add(statusLed);

  // Invisible raycast hit-box so users can tap/click the turntable to pause/play
  const hitBoxMat = track(
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    })
  );
  const vinylHitBox = new THREE.Mesh(
    track(new THREE.BoxGeometry(1.18, 0.30, 0.94)),
    hitBoxMat
  );
  vinylHitBox.position.y = 0.15;
  vinylGroup.add(vinylHitBox);

  root.add(vinylGroup);

  return {
    root,
    equipment,
    scaleGroup,
    carafeGroup,
    coffeeLiquidMesh,
    coffeeMeniscusMesh,
    carafeRippleRing,
    dripperGroup,
    groundsBedMesh,
    bloomFoamRing,
    bloomBubblesInstanced,
    cleverGroup,
    cleverLidGroup,
    cleverSlurryMesh,
    cleverSlurrySurface,
    cleverGroundsCrust,
    frenchPressGroup,
    fpLidGroup,
    fpPlungerGroup,
    fpLiquidMesh,
    fpMeniscusMesh,
    fpCrustMesh,
    fpBottomGrounds,
    kettleGroup,
    spoutTipMarker,
    dosingCupGroup,
    dosingLipMarker,
    waterStreamMesh, coffeeStreamMesh,
    servingCups, fpRipple,
    carafeSpoutMarker, fpSpoutMarker, carafeIceGroup, fpIceGroup, fallingIceInstanced,
    dripInstanced,
    groundsInstanced,
    steamInstanced,
    vinyl: {
      group: vinylGroup,
      platterGroup,
      tonearmPivot,
      ledMat: vinylLedMat,
      hitBox: vinylHitBox,
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
