import * as THREE from "three";

export const VOXEL_VERTEX_SHADER = /* glsl */ `
attribute vec2 aBakeUv;
attribute float aMcAo;
attribute float aFaceShade;
attribute float aEmission;
attribute vec3 aVoxelCenter;
attribute float aPopWeight;

uniform float uTransition;

varying vec2 vUv;
varying vec2 vBakeUv;
varying vec3 vNormal;
varying vec3 vWorldPos;
varying float vMcAo;
varying float vFaceShade;
varying float vEmission;

void main() {
  vUv = uv;
  vBakeUv = aBakeUv;
  vNormal = normal;
  vMcAo = aMcAo;
  vFaceShade = aFaceShade;
  vEmission = aEmission;

  vec3 pos = position;
  if (aPopWeight > 0.5 && uTransition < 0.999) {
    float ease = clamp(uTransition, 0.0, 1.0);
    float smoothT = 1.0 - pow(1.0 - ease, 3.0);
    float overshoot = sin(ease * 3.14159265) * 0.14 * (1.0 - ease);
    float scale = mix(0.18, 1.0, smoothT + overshoot);
    pos = aVoxelCenter + (position - aVoxelCenter) * scale;
  }

  vec4 worldPos = modelMatrix * vec4(pos, 1.0);
  vWorldPos = worldPos.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

export const VOXEL_FRAGMENT_SHADER = /* glsl */ `
uniform sampler2D uAlbedo;
uniform sampler2D uPresentationLight;
uniform float uBakeMix;
uniform float uWinterSnow;
uniform vec3 uSeasonTint;
uniform vec3 uFogColor;

varying vec2 vUv;
varying vec2 vBakeUv;
varying vec3 vNormal;
varying vec3 vWorldPos;
varying float vMcAo;
varying float vFaceShade;
varying float vEmission;

// Lottes filmic tone mapping (matches VoxelDreamer warm sunlit look)
vec3 lottesToneMap(vec3 x) {
  const float a = 1.35;
  const float d = 0.97;
  const float hdrMax = 8.0;
  const float midIn = 0.18;
  const float midOut = 0.267;
  float b = (-pow(midIn, a) + pow(hdrMax, a) * midOut) /
    ((pow(hdrMax, a * d) - pow(midIn, a * d)) * midOut);
  float c = (pow(hdrMax, a * d) * pow(midIn, a) - pow(hdrMax, a) * pow(midIn, a * d) * midOut) /
    ((pow(hdrMax, a * d) - pow(midIn, a * d)) * midOut);
  vec3 z = max(x, vec3(0.0));
  return pow(z, vec3(a)) / (pow(z, vec3(a * d)) * b + c);
}

void main() {
  vec4 tex = texture2D(uAlbedo, vUv);
  if (tex.a < 0.35) discard;

  vec3 albedo = pow(tex.rgb, vec3(2.2)) * uSeasonTint;

  // Optional subtle winter snow cap on upward faces
  if (uWinterSnow > 0.5 && vNormal.y > 0.7) {
    float snowFactor = smoothstep(0.7, 0.95, vNormal.y);
    albedo = mix(albedo, vec3(0.92, 0.95, 0.99), snowFactor * 0.78);
  }

  // Instant directional + AO lighting fallback while baker refines
  vec3 sunDir = normalize(vec3(0.646, 0.574, 0.503));
  float ndotl = max(dot(normalize(vNormal), sunDir), 0.0);
  vec3 sunCol = vec3(1.0, 0.84, 0.64) * 1.45;
  vec3 skyCol = vec3(0.77, 0.86, 1.0) * 0.62;
  vec3 instantLight = (sunCol * ndotl + skyCol * vFaceShade) * vMcAo;

  // Raytraced presentation-light sample (R = sun vis, G = sky vis, B = contact/cavity AO)
  vec3 bakedSample = texture2D(uPresentationLight, vBakeUv).rgb;
  float contactAo = mix(0.45, 1.0, bakedSample.b);
  vec3 bakedLight =
    (sunCol * bakedSample.r * 1.28 + skyCol * bakedSample.g * 1.18) *
    mix(1.0, vMcAo, 0.45) *
    contactAo;

  vec3 lighting = mix(instantLight, bakedLight, clamp(uBakeMix, 0.0, 1.0));
  vec3 warmGlow = vec3(1.0, 0.74, 0.36) * vEmission * 2.2;
  vec3 color = albedo * lighting + warmGlow;

  // Distance fog fade into soft pastoral sky
  float dist = length(cameraPosition - vWorldPos);
  float fog = smoothstep(90.0, 230.0, dist);

  vec3 mapped = lottesToneMap(color * 1.12);
  vec3 srgb = pow(clamp(mapped, 0.0, 1.0), vec3(1.0 / 2.2));
  srgb = mix(srgb, uFogColor, fog * 0.85);

  gl_FragColor = vec4(srgb, 1.0);
}
`;

export function createVoxelMaterial(
  albedoTex: THREE.DataTexture,
  lightmapTex: THREE.DataTexture
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: VOXEL_VERTEX_SHADER,
    fragmentShader: VOXEL_FRAGMENT_SHADER,
    uniforms: {
      uAlbedo: { value: albedoTex },
      uPresentationLight: { value: lightmapTex },
      uBakeMix: { value: 0.0 },
      uWinterSnow: { value: 0.0 },
      uSeasonTint: { value: new THREE.Vector3(1, 1, 1) },
      uTransition: { value: 1.0 },
      uFogColor: { value: new THREE.Color("#d8dde0") },
    },
    side: THREE.FrontSide,
  });
}
