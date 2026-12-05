import * as THREE from "three";
import { MeshSurfaceSampler } from "three/examples/jsm/math/MeshSurfaceSampler.js";

export interface BustSampleResult {
  positions: Float32Array;
  normals: Float32Array;
  ringPositions: Float32Array;
  colors: Float32Array;
  sizes: Float32Array;
  randoms: Float32Array;
  partIds: Float32Array;
  count: number;
}

function mulberry32(seed: number) {
  let a = seed;
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gauss(x: number, mu: number, sigma: number): number {
  const d = (x - mu) / sigma;
  return Math.exp(-0.5 * d * d);
}

function buildParametricGeometry(
  uSegs: number,
  vSegs: number,
  evalFn: (u: number, v: number, target: THREE.Vector3) => void
): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const tmp = new THREE.Vector3();

  for (let iv = 0; iv <= vSegs; iv++) {
    const v = iv / vSegs;
    for (let iu = 0; iu <= uSegs; iu++) {
      const u = iu / uSegs;
      evalFn(u, v, tmp);
      positions.push(tmp.x, tmp.y, tmp.z);
    }
  }

  const stride = uSegs + 1;
  for (let iv = 0; iv < vSegs; iv++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = (iv + 1) * stride + iu;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3)
  );
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/** Sculpted young adult male head & face mesh */
function createHeadMesh(): THREE.Mesh {
  const geom = buildParametricGeometry(104, 88, (u, v, out) => {
    const theta = u * Math.PI * 2; // 0 = +z front? Let's make sin(theta)=x, cos(theta)=z so theta=0 is front (+z)
    const phi = v * Math.PI; // 0 = top crown, PI = bottom chin/neck base

    const sx = Math.sin(theta);
    const cz = Math.cos(theta);
    const sp = Math.sin(phi);
    const cp = Math.cos(phi);

    // Base cranial proportions (male: taller, narrower temples, deeper occiput)
    let rx = 0.345;
    let ry = 0.455;
    let rz = 0.405;

    let x = sx * sp * rx;
    let y = cp * ry + 0.08;
    let z = cz * sp * rz;

    // Back of cranium (occiput) extends slightly further back
    if (cz < 0) {
      z *= 1.08;
    }

    // Flatten temples slightly
    const templeBand = gauss(y, 0.17, 0.14) * gauss(Math.abs(x), 0.31, 0.09);
    x *= 1 - 0.08 * templeBand;

    // Taper lower face into masculine jawline & chin
    if (y < 0.05) {
      const t = Math.min(1, (0.05 - y) / 0.43);
      const jawWidth = 1 - Math.pow(t, 1.35) * 0.46;
      x *= jawWidth;
      z *= 1 - Math.pow(t, 1.5) * 0.28;

      // Squared gonial angle (jaw corners at sides)
      const gonial = gauss(y, -0.18, 0.09) * gauss(Math.abs(sx), 0.72, 0.25);
      x += Math.sign(x) * 0.032 * gonial;
    }

    // Chin prominence (forward & squared)
    if (cz > 0.2) {
      const chin =
        gauss(y, -0.30, 0.065) * gauss(x, 0, 0.10) * Math.max(0, cz);
      z += 0.055 * chin;
      y -= 0.018 * chin;
    }

    // Facial anatomical features (only on front hemisphere cz > 0)
    if (cz > 0.1) {
      const frontMask = Math.pow(Math.max(0, cz), 1.4);

      // Supraorbital brow ridge
      const brow =
        gauss(y, 0.175, 0.042) * gauss(Math.abs(x), 0.11, 0.13) * frontMask;
      z += 0.038 * brow;

      // Eye socket hollows (orbital depression)
      const eyeSocket =
        gauss(y, 0.115, 0.042) * gauss(Math.abs(x), 0.125, 0.052) * frontMask;
      z -= 0.034 * eyeSocket;

      // Zygomatic cheekbones
      const cheek =
        gauss(y, 0.025, 0.058) * gauss(Math.abs(x), 0.185, 0.065) * frontMask;
      z += 0.03 * cheek;
      x += Math.sign(x) * 0.015 * cheek;

      // Sculpted nose bridge & tip
      const noseLength = gauss(y, 0.045, 0.095);
      const noseBridge =
        gauss(x, 0, 0.034) *
        noseLength *
        (y > -0.055 && y < 0.18 ? 1 : 0) *
        frontMask;
      const noseTip =
        gauss(y, -0.028, 0.028) * gauss(x, 0, 0.036) * frontMask;
      const alarWings =
        gauss(y, -0.038, 0.024) * gauss(Math.abs(x), 0.048, 0.022) * frontMask;
      z += 0.062 * noseBridge + 0.045 * noseTip + 0.022 * alarWings;

      // Restrained lip plane (no expression, just sculptural form)
      const upperLip =
        gauss(y, -0.128, 0.022) * gauss(x, 0, 0.078) * frontMask;
      const lowerLip =
        gauss(y, -0.168, 0.024) * gauss(x, 0, 0.068) * frontMask;
      const lipPart =
        gauss(y, -0.148, 0.009) * gauss(x, 0, 0.072) * frontMask;
      z += 0.022 * upperLip + 0.02 * lowerLip - 0.012 * lipPart;
    }

    // Neck transition at very bottom of head mesh
    if (y < -0.34) {
      z -= (-0.34 - y) * 0.25;
    }

    out.set(x, y, z);
  });

  return new THREE.Mesh(geom);
}

/** Sculpted ear shell (mirrored for left/right) */
function createEarMesh(side: -1 | 1): THREE.Mesh {
  const geom = buildParametricGeometry(20, 24, (u, v, out) => {
    const a = u * Math.PI * 1.45 - 0.35; // C-curve
    const r = 0.045 + v * 0.032;
    const localX = Math.sin(v * Math.PI) * 0.028 * side;
    const localY = Math.cos(a) * r * 1.55;
    const localZ = -Math.sin(a) * r * 0.85;
    // Slight outward flare
    const flare = (1 - Math.cos(a)) * 0.022 * side;
    out.set(side * 0.338 + localX + flare, 0.03 + localY, -0.035 + localZ);
  });
  return new THREE.Mesh(geom);
}

/** Short textured, slightly wavy male hair cap */
function createHairMesh(): THREE.Mesh {
  const geom = buildParametricGeometry(88, 56, (u, v, out) => {
    const theta = u * Math.PI * 2;
    const phi = v * Math.PI * 0.62; // Crown down to temples/nape

    const sx = Math.sin(theta);
    const cz = Math.cos(theta);
    const sp = Math.sin(phi);
    const cp = Math.cos(phi);

    // Base slightly offset outward from cranium
    let rScale = 1.055;
    let x = sx * sp * 0.36 * rScale;
    let y = cp * 0.465 * rScale + 0.105;
    let z = cz * sp * 0.42 * rScale;

    if (cz < 0) z *= 1.07;

    // Swept male hairline on forehead (higher in front, tapering down at sideburns)
    if (cz > 0.22 && y < 0.31) {
      const lift = (0.31 - y) * Math.max(0, cz - 0.22) * 1.1;
      y += lift;
      z -= lift * 0.35;
    }

    // Layered wavy hair volume
    const wave =
      0.018 * Math.sin(theta * 9 + phi * 12) +
      0.011 * Math.cos(theta * 15 - phi * 8) +
      0.008 * Math.sin(theta * 5 + y * 24);

    // Thicker crown/top hair, tapered sides hugging temples
    const topWeight = Math.max(0.12, cp);
    x += sx * wave * topWeight * 0.85;
    y += Math.max(0, cp) * Math.abs(wave) * 1.1;
    z += cz * wave * topWeight * 0.85;

    out.set(x, y, z);
  });
  return new THREE.Mesh(geom);
}

/** Natural anatomical male neck & throat */
function createNeckMesh(): THREE.Mesh {
  const geom = buildParametricGeometry(56, 32, (u, v, out) => {
    const theta = u * Math.PI * 2;
    const y = -0.26 - v * 0.44; // -0.26 to -0.70
    const sx = Math.sin(theta);
    const cz = Math.cos(theta);

    const taper = 1 + v * 0.18;
    const rx = 0.162 * taper;
    const rz = 0.175 * taper;

    // Natural slight forward neck posture
    const zOffset = -0.02 + v * 0.04;
    // Subtle sternocleidomastoid V-ridge
    const scm =
      gauss(Math.abs(sx), 0.55, 0.22) * (cz > 0 ? 1 : 0) * (1 - v * 0.3);

    const x = sx * rx + Math.sign(sx) * 0.01 * scm;
    const z = cz * rz + zOffset + 0.012 * scm;
    out.set(x, y, z);
  });
  return new THREE.Mesh(geom);
}

/** Sculpted futuristic high-collar jacket & defined broad male shoulders */
function createJacketMesh(): THREE.Mesh {
  const geom = buildParametricGeometry(104, 52, (u, v, out) => {
    const theta = u * Math.PI * 2;
    const sx = Math.sin(theta);
    const cz = Math.cos(theta);

    // v: 0..0.24 = structured high collar, 0.24..1.0 = broad shoulders & upper chest
    let x: number;
    let y: number;
    let z: number;

    if (v < 0.24) {
      const ct = v / 0.24; // 0 (collar top) -> 1 (collar base)
      y = -0.52 - ct * 0.19;
      const rCollar = 0.215 + ct * 0.045;
      x = sx * rCollar;
      // Front slight V-notch opening at collar top
      const frontNotch = cz > 0.7 ? (1 - ct) * 0.035 * Math.pow(cz, 3) : 0;
      y -= frontNotch;
      z = cz * (rCollar * 0.94) + 0.02;
    } else {
      const bt = (v - 0.24) / 0.76; // 0 -> 1
      y = -0.71 - bt * 0.72; // -0.71 down to -1.43

      // Anatomically sloped trapezius -> rounded deltoid shoulder cap -> torso
      const shoulderProfile =
        bt < 0.35
          ? 0.26 + Math.pow(bt / 0.35, 0.65) * 0.66
          : 0.92 - Math.pow((bt - 0.35) / 0.65, 1.3) * 0.16;

      const chestDepth =
        0.22 +
        Math.sin(Math.min(1, bt * 1.4) * Math.PI * 0.5) * 0.13 -
        bt * 0.03;

      // Subtle shoulder seam & chest contour
      const seam = gauss(Math.abs(sx), 0.45, 0.04) * 0.012;
      x = sx * shoulderProfile;
      z = cz * chestDepth + 0.02 + (cz > 0 ? seam : 0);

      // Slight deltoid drop on outer edges
      const outerDrop = Math.pow(Math.abs(sx), 2.2) * (1 - bt) * 0.09;
      y -= outerDrop;
    }

    out.set(x, y, z);
  });
  return new THREE.Mesh(geom);
}

/** Fitted wraparound visor frame & lens */
function createVisorMeshes(): { frame: THREE.Mesh; lens: THREE.Mesh } {
  const evalVisor = (
    u: number,
    v: number,
    thicknessScale: number,
    out: THREE.Vector3
  ) => {
    const t = (u - 0.5) * 2; // -1 .. +1 wraparound angle
    const angle = t * 1.18; // wraps cleanly around temples
    const rx = 0.358;
    const rz = 0.395;

    const x = Math.sin(angle) * rx;
    // Slight nose-bridge arch in center
    const bridgeArch = gauss(t, 0, 0.18) * 0.014;
    const y = 0.118 + (v - 0.5) * 0.072 * thicknessScale + bridgeArch;
    const z = Math.cos(angle) * rz + 0.045;
    out.set(x, y, z);
  };

  const lensGeom = buildParametricGeometry(56, 10, (u, v, out) =>
    evalVisor(u, v, 0.85, out)
  );
  const frameGeom = buildParametricGeometry(64, 10, (u, v, out) => {
    evalVisor(u, v, 1.12, out);
    // Push frame slightly outward from lens along x/z
    out.x *= 1.015;
    out.z += 0.008;
  });

  return { frame: new THREE.Mesh(frameGeom), lens: new THREE.Mesh(lensGeom) };
}

export function generateSculptedMaleBustPoints(
  targetCount: number
): BustSampleResult {
  const rand = mulberry32(20261205);

  const head = createHeadMesh();
  const earL = createEarMesh(-1);
  const earR = createEarMesh(1);
  const hair = createHairMesh();
  const neck = createNeckMesh();
  const jacket = createJacketMesh();
  const visor = createVisorMeshes();

  const parts: Array<{
    mesh: THREE.Mesh;
    fraction: number;
    partId: number;
    baseColor: THREE.Color;
    accentColor: THREE.Color;
    sizeRange: [number, number];
  }> = [
    {
      mesh: head,
      fraction: 0.34,
      partId: 0,
      baseColor: new THREE.Color("#C9D4B8"),
      accentColor: new THREE.Color("#F0E5C8"),
      sizeRange: [0.85, 1.25],
    },
    {
      mesh: earL,
      fraction: 0.025,
      partId: 0,
      baseColor: new THREE.Color("#B8C4A6"),
      accentColor: new THREE.Color("#E5DAC0"),
      sizeRange: [0.8, 1.1],
    },
    {
      mesh: earR,
      fraction: 0.025,
      partId: 0,
      baseColor: new THREE.Color("#B8C4A6"),
      accentColor: new THREE.Color("#E5DAC0"),
      sizeRange: [0.8, 1.1],
    },
    {
      mesh: hair,
      fraction: 0.19,
      partId: 1,
      baseColor: new THREE.Color("#A8B899"),
      accentColor: new THREE.Color("#F0E5C8"),
      sizeRange: [0.9, 1.35],
    },
    {
      mesh: neck,
      fraction: 0.08,
      partId: 0,
      baseColor: new THREE.Color("#B7C3A8"),
      accentColor: new THREE.Color("#E5DAC0"),
      sizeRange: [0.85, 1.15],
    },
    {
      mesh: jacket,
      fraction: 0.27,
      partId: 2,
      baseColor: new THREE.Color("#93A48E"),
      accentColor: new THREE.Color("#C9D4B8"),
      sizeRange: [0.85, 1.25],
    },
    {
      mesh: visor.frame,
      fraction: 0.03,
      partId: 3,
      baseColor: new THREE.Color("#7FA8A3"),
      accentColor: new THREE.Color("#F0E5C8"),
      sizeRange: [0.95, 1.3],
    },
    {
      mesh: visor.lens,
      fraction: 0.04,
      partId: 4,
      baseColor: new THREE.Color("#7FA8A3"),
      accentColor: new THREE.Color("#A7D3CD"),
      sizeRange: [0.8, 1.15],
    },
  ];

  const positions = new Float32Array(targetCount * 3);
  const normals = new Float32Array(targetCount * 3);
  const ringPositions = new Float32Array(targetCount * 3);
  const colors = new Float32Array(targetCount * 3);
  const sizes = new Float32Array(targetCount);
  const randoms = new Float32Array(targetCount);
  const partIds = new Float32Array(targetCount);

  const tmpPos = new THREE.Vector3();
  const tmpNorm = new THREE.Vector3();
  const tmpColor = new THREE.Color();

  let writeIdx = 0;

  for (let p = 0; p < parts.length; p++) {
    const part = parts[p]!;
    const partCount =
      p === parts.length - 1
        ? targetCount - writeIdx
        : Math.round(targetCount * part.fraction);

    const sampler = new MeshSurfaceSampler(part.mesh).build();

    for (let i = 0; i < partCount && writeIdx < targetCount; i++) {
      sampler.sample(tmpPos, tmpNorm);
      const i3 = writeIdx * 3;

      positions[i3] = tmpPos.x;
      positions[i3 + 1] = tmpPos.y;
      positions[i3 + 2] = tmpPos.z;

      normals[i3] = tmpNorm.x;
      normals[i3 + 1] = tmpNorm.y;
      normals[i3 + 2] = tmpNorm.z;

      // Ring-to-character assembly start positions (luminous orbital halo)
      const ringAngle = rand() * Math.PI * 2;
      const ringR = 1.05 + (rand() - 0.5) * 0.22;
      ringPositions[i3] = Math.cos(ringAngle) * ringR;
      ringPositions[i3 + 1] = (rand() - 0.5) * 0.26 - 0.15;
      ringPositions[i3 + 2] = Math.sin(ringAngle) * ringR * 0.55;

      tmpColor.copy(part.baseColor).lerp(part.accentColor, rand() * 0.45);
      colors[i3] = tmpColor.r;
      colors[i3 + 1] = tmpColor.g;
      colors[i3 + 2] = tmpColor.b;

      sizes[writeIdx] =
        part.sizeRange[0] + rand() * (part.sizeRange[1] - part.sizeRange[0]);
      randoms[writeIdx] = rand();
      partIds[writeIdx] = part.partId;
      writeIdx++;
    }

    part.mesh.geometry.dispose();
  }

  return {
    positions,
    normals,
    ringPositions,
    colors,
    sizes,
    randoms,
    partIds,
    count: writeIdx,
  };
}
