import * as THREE from "three";
import { SeasonMode } from "@/engine/core/types";

const GROUND_VERTEX_SHADER = /* glsl */ `
varying vec3 vWorldPos;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const GROUND_FRAGMENT_SHADER = /* glsl */ `
uniform sampler2D uGroundLight;
uniform vec4 uGroundBounds; // minX, minZ, maxX, maxZ
uniform float uHasGroundLight;
uniform float uWinter;
uniform vec3 uSeasonColorA;
uniform vec3 uSeasonColorB;
uniform vec3 uSeasonSunlit;
uniform vec3 uFogColor;
uniform vec2 uCenterXZ;

varying vec3 vWorldPos;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

void main() {
  vec2 xz = vWorldPos.xz;
  float n1 = valueNoise(xz * 0.08);
  float n2 = valueNoise(xz * 0.24 + 17.3);
  float dirtNoise = valueNoise(xz * 0.12 + 43.1);

  vec3 meadowBase = mix(uSeasonColorA, uSeasonColorB, n1 * 0.7 + n2 * 0.3);
  meadowBase = mix(meadowBase, uSeasonSunlit, smoothstep(0.62, 0.85, n1) * 0.45);

  float dirtMask = smoothstep(0.74, 0.86, dirtNoise) * smoothstep(2.0, 12.0, length(xz - vec2(4.0, 4.0)));
  vec3 dirtColor = vec3(0.55, 0.44, 0.31);
  vec3 col = mix(meadowBase, dirtColor, dirtMask * 0.75);

  if (uWinter > 0.5) {
    col = mix(vec3(0.84, 0.89, 0.94), vec3(0.93, 0.96, 0.99), n1 * 0.6 + 0.2);
  }

  if (uHasGroundLight > 0.5) {
    vec2 uv = (xz - uGroundBounds.xy) / max(vec2(1.0), uGroundBounds.zw - uGroundBounds.xy);
    if (uv.x >= 0.0 && uv.x <= 1.0 && uv.y >= 0.0 && uv.y <= 1.0) {
      vec3 gl = texture2D(uGroundLight, uv).rgb;
      float edgeFade = smoothstep(0.0, 0.08, uv.x) * smoothstep(1.0, 0.92, uv.x) *
                       smoothstep(0.0, 0.08, uv.y) * smoothstep(1.0, 0.92, uv.y);
      float shadowShade = mix(0.54, 1.0, gl.r * 0.72 + gl.g * 0.28);
      float aoShade = mix(0.62, 1.0, gl.b);
      col *= mix(1.0, shadowShade * aoShade, edgeFade);
    }
  }

  float dist = length(xz - uCenterXZ);
  float horizonFog = smoothstep(220.0, 900.0, dist);
  col = mix(col, uFogColor, horizonFog);

  gl_FragColor = vec4(col, 1.0);
}
`;

const GRASS_VERTEX_SHADER = /* glsl */ `
attribute vec4 aBladeData; // x, z, scale, phase

uniform float uTime;
uniform float uSpan;
uniform float uHalfSpan;
uniform vec2 uCenterXZ;
uniform sampler2D uFoundationTex;
uniform vec4 uFoundationBounds;
uniform float uHasFoundation;

varying float vHeightT;
varying float vDist;

void main() {
  // Toroidal wrap around camera/focus center for infinite grass coverage
  vec2 rel = mod(aBladeData.xy - uCenterXZ + uHalfSpan, uSpan) - uHalfSpan;
  vec2 worldXZ = uCenterXZ + rel;

  float scale = aBladeData.z;
  float dist = length(rel);
  scale *= 1.0 - smoothstep(uHalfSpan * 0.72, uHalfSpan * 0.98, dist);

  if (uHasFoundation > 0.5) {
    vec2 fuv = (worldXZ - uFoundationBounds.xy) / max(vec2(1.0), uFoundationBounds.zw - uFoundationBounds.xy);
    if (fuv.x >= 0.0 && fuv.x <= 1.0 && fuv.y >= 0.0 && fuv.y <= 1.0) {
      if (texture2D(uFoundationTex, fuv).r > 0.5) {
        scale = 0.0;
      }
    }
  }

  float hNorm = clamp(position.y / 0.42, 0.0, 1.0);
  float sway = sin(uTime * 1.7 + aBladeData.w + worldXZ.x * 0.25 + worldXZ.y * 0.17) * 0.14 * hNorm;

  vec3 localPos = position * scale;
  localPos.x += sway * scale;
  localPos.z += sway * 0.6 * scale;

  vec3 worldPos = vec3(worldXZ.x + localPos.x, localPos.y - 0.01, worldXZ.y + localPos.z);
  vHeightT = hNorm;
  vDist = dist;

  gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
}
`;

const GRASS_FRAGMENT_SHADER = /* glsl */ `
uniform vec3 uGrassColor;
uniform vec3 uFogColor;
uniform float uHalfSpan;

varying float vHeightT;
varying float vDist;

void main() {
  vec3 col = mix(uGrassColor * 0.72, uGrassColor * 1.15, vHeightT);
  float fog = smoothstep(uHalfSpan * 0.65, uHalfSpan * 0.98, vDist);
  col = mix(col, uFogColor, fog * 0.85);
  gl_FragColor = vec4(col, 1.0);
}
`;

const BLADE_COUNT = 18000;
const MEADOW_SPAN = 220;
const HALF_SPAN = MEADOW_SPAN * 0.5;
const FOUNDATION_TEX_SIZE = 256;

export class MeadowGroundSystem {
  public readonly group = new THREE.Group();
  private groundMesh: THREE.Mesh;
  private groundMat: THREE.ShaderMaterial;
  private grassMesh: THREE.InstancedMesh;
  private grassMat: THREE.ShaderMaterial;
  private groundLightTex: THREE.DataTexture;
  private foundationTex: THREE.DataTexture;

  constructor() {
    this.groundLightTex = new THREE.DataTexture(
      new Uint8Array([255, 255, 255, 255]),
      1,
      1,
      THREE.RGBAFormat
    );
    this.groundLightTex.needsUpdate = true;

    this.foundationTex = new THREE.DataTexture(
      new Uint8Array(FOUNDATION_TEX_SIZE * FOUNDATION_TEX_SIZE * 4),
      FOUNDATION_TEX_SIZE,
      FOUNDATION_TEX_SIZE,
      THREE.RGBAFormat
    );
    this.foundationTex.magFilter = THREE.NearestFilter;
    this.foundationTex.minFilter = THREE.NearestFilter;
    this.foundationTex.needsUpdate = true;

    this.groundMat = new THREE.ShaderMaterial({
      vertexShader: GROUND_VERTEX_SHADER,
      fragmentShader: GROUND_FRAGMENT_SHADER,
      uniforms: {
        uGroundLight: { value: this.groundLightTex },
        uGroundBounds: { value: new THREE.Vector4(-10, -10, 20, 20) },
        uHasGroundLight: { value: 0.0 },
        uWinter: { value: 0.0 },
        uSeasonColorA: { value: new THREE.Color(0.39, 0.58, 0.21) },
        uSeasonColorB: { value: new THREE.Color(0.49, 0.68, 0.27) },
        uSeasonSunlit: { value: new THREE.Color(0.56, 0.74, 0.30) },
        uFogColor: { value: new THREE.Color("#d8dde0") },
        uCenterXZ: { value: new THREE.Vector2(0, 0) },
      },
    });

    const groundGeo = new THREE.CircleGeometry(1400, 96);
    groundGeo.rotateX(-Math.PI / 2);
    this.groundMesh = new THREE.Mesh(groundGeo, this.groundMat);
    this.groundMesh.position.y = -0.015;
    this.groundMesh.receiveShadow = true;
    this.group.add(this.groundMesh);

    const bladeGeo = new THREE.ConeGeometry(0.085, 0.42, 3);
    bladeGeo.translate(0, 0.21, 0);

    const bladeData = new Float32Array(BLADE_COUNT * 4);
    let seed = 1337;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let i = 0; i < BLADE_COUNT; i++) {
      bladeData[i * 4 + 0] = rand() * MEADOW_SPAN;
      bladeData[i * 4 + 1] = rand() * MEADOW_SPAN;
      bladeData[i * 4 + 2] = 0.65 + rand() * 0.85;
      bladeData[i * 4 + 3] = rand() * Math.PI * 2;
    }

    const instGeo = new THREE.InstancedBufferGeometry();
    instGeo.index = bladeGeo.index;
    instGeo.attributes.position = bladeGeo.attributes.position;
    instGeo.attributes.aBladeData = new THREE.InstancedBufferAttribute(bladeData, 4);
    instGeo.instanceCount = BLADE_COUNT;

    this.grassMat = new THREE.ShaderMaterial({
      vertexShader: GRASS_VERTEX_SHADER,
      fragmentShader: GRASS_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0.0 },
        uSpan: { value: MEADOW_SPAN },
        uHalfSpan: { value: HALF_SPAN },
        uCenterXZ: { value: new THREE.Vector2(0, 0) },
        uFoundationTex: { value: this.foundationTex },
        uFoundationBounds: { value: new THREE.Vector4(0, 0, 1, 1) },
        uHasFoundation: { value: 0.0 },
        uGrassColor: { value: new THREE.Color(0x6ea238) },
        uFogColor: { value: new THREE.Color("#d8dde0") },
      },
    });

    this.grassMesh = new THREE.InstancedMesh(instGeo, this.grassMat, BLADE_COUNT);
    this.grassMesh.frustumCulled = false;
    this.group.add(this.grassMesh);
  }

  applyFoundationMask(foundationCells: Array<[number, number]>): void {
    if (foundationCells.length === 0) {
      this.grassMat.uniforms.uHasFoundation.value = 0.0;
      return;
    }

    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const [fx, fz] of foundationCells) {
      if (fx - 1 < minX) minX = fx - 1;
      if (fx + 2 > maxX) maxX = fx + 2;
      if (fz - 1 < minZ) minZ = fz - 1;
      if (fz + 2 > maxZ) maxZ = fz + 2;
    }

    const spanX = Math.max(1, maxX - minX);
    const spanZ = Math.max(1, maxZ - minZ);
    const buf = this.foundationTex.image.data as Uint8Array;
    buf.fill(0);

    for (const [fx, fz] of foundationCells) {
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          const wx = fx + dx + 0.5;
          const wz = fz + dz + 0.5;
          const px = Math.floor(((wx - minX) / spanX) * (FOUNDATION_TEX_SIZE - 1));
          const pz = Math.floor(((wz - minZ) / spanZ) * (FOUNDATION_TEX_SIZE - 1));
          if (px >= 0 && px < FOUNDATION_TEX_SIZE && pz >= 0 && pz < FOUNDATION_TEX_SIZE) {
            const idx = (pz * FOUNDATION_TEX_SIZE + px) * 4;
            buf[idx] = 255;
            buf[idx + 3] = 255;
          }
        }
      }
    }

    this.foundationTex.needsUpdate = true;
    (this.grassMat.uniforms.uFoundationBounds.value as THREE.Vector4).set(
      minX,
      minZ,
      maxX,
      maxZ
    );
    this.grassMat.uniforms.uHasFoundation.value = 1.0;
  }

  updateGrassMatrices(timeSec: number): void {
    this.grassMat.uniforms.uTime.value = timeSec;
  }

  setGroundLightmap(
    rgba: Uint8ClampedArray,
    width: number,
    height: number,
    bounds: [number, number, number, number]
  ): void {
    const tex = new THREE.DataTexture(rgba, width, height, THREE.RGBAFormat);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.flipY = false;
    tex.needsUpdate = true;
    this.groundLightTex.dispose();
    this.groundLightTex = tex;
    this.groundMat.uniforms.uGroundLight.value = tex;
    this.groundMat.uniforms.uGroundBounds.value.set(
      bounds[0],
      bounds[1],
      bounds[2],
      bounds[3]
    );
    this.groundMat.uniforms.uHasGroundLight.value = 1.0;
  }

  clearGroundLightmap(): void {
    this.groundMat.uniforms.uHasGroundLight.value = 0.0;
  }

  setCenter(cx: number, cz: number): void {
    this.groundMesh.position.x = cx;
    this.groundMesh.position.z = cz;
    (this.groundMat.uniforms.uCenterXZ.value as THREE.Vector2).set(cx, cz);
    (this.grassMat.uniforms.uCenterXZ.value as THREE.Vector2).set(cx, cz);
  }

  setSeason(season: SeasonMode): void {
    const isWinter = season === "winter";
    this.groundMat.uniforms.uWinter.value = isWinter ? 1.0 : 0.0;
    const grassCol = this.grassMat.uniforms.uGrassColor.value as THREE.Color;
    if (season === "spring") {
      (this.groundMat.uniforms.uSeasonColorA.value as THREE.Color).setRGB(0.42, 0.66, 0.26);
      (this.groundMat.uniforms.uSeasonColorB.value as THREE.Color).setRGB(0.54, 0.76, 0.34);
      (this.groundMat.uniforms.uSeasonSunlit.value as THREE.Color).setRGB(0.66, 0.84, 0.40);
      grassCol.setHex(0x82b846);
    } else if (season === "autumn") {
      (this.groundMat.uniforms.uSeasonColorA.value as THREE.Color).setRGB(0.58, 0.44, 0.16);
      (this.groundMat.uniforms.uSeasonColorB.value as THREE.Color).setRGB(0.72, 0.52, 0.19);
      (this.groundMat.uniforms.uSeasonSunlit.value as THREE.Color).setRGB(0.84, 0.62, 0.24);
      grassCol.setHex(0xc48b2d);
    } else if (season === "winter") {
      grassCol.setHex(0xcfdbe6);
    } else {
      (this.groundMat.uniforms.uSeasonColorA.value as THREE.Color).setRGB(0.39, 0.58, 0.21);
      (this.groundMat.uniforms.uSeasonColorB.value as THREE.Color).setRGB(0.49, 0.68, 0.27);
      (this.groundMat.uniforms.uSeasonSunlit.value as THREE.Color).setRGB(0.56, 0.74, 0.30);
      grassCol.setHex(0x6ea238);
    }
  }

  dispose(): void {
    this.groundMesh.geometry.dispose();
    this.groundMat.dispose();
    this.grassMesh.geometry.dispose();
    this.grassMat.dispose();
    this.groundLightTex.dispose();
    this.foundationTex.dispose();
  }
}
