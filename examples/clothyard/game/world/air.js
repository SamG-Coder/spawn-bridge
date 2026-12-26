// The wind and the haze, as the graphics card works them out. Three.js has neither, so its shaders get a few more
// lines.
//
// On Spawn the same formulas are in `spawn/bridge/three/look.js`. Whoever changes one has to change the other.

import { Vector4 } from "three";

/**
 * `sway`: where the wind blows to over x and z, its strength, and the time.
 * `sun`: where it stands, and how thick the haze is.
 */
export const air = { sway: { value: new Vector4() }, sun: { value: new Vector4(0, 1, 0, 0) } };

const MOVE = /* glsl */ `
  uniform vec4 airSway;
  attribute vec4 wind;
  varying float vLeaf;
  vec3 airMove(vec3 at, vec3 base) {
    float own = dot(base.xz, vec2(0.21, 0.33));
    float gust = sin(airSway.w * 1.3 + own + dot(at.xz, vec2(0.09, 0.07)));
    float bend = wind.x * airSway.z * (0.10 + 0.09 * gust + 0.03 * sin(airSway.w * 2.45 + at.y + own));
    float beat = airSway.w * (7.0 + 4.0 * fract(own)) + wind.y * 6.283 + own;
    vec3 flutter = vec3(sin(beat), 0.6 * cos(beat * 1.3), sin(beat * 0.8 + 1.0)) * wind.z * 0.2 * airSway.z;
    return at + vec3(airSway.x, -0.12, airSway.y) * bend + flutter;
  }`;

const PLACE = /* glsl */ `
  vLeaf = wind.w;
  #ifdef USE_INSTANCING
    mat4 airMatrix = modelMatrix * instanceMatrix;
  #else
    mat4 airMatrix = modelMatrix;
  #endif
  vec4 worldPosition = vec4(airMove((airMatrix * vec4(transformed, 1.0)).xyz, airMatrix[3].xyz), 1.0);
  vec4 mvPosition = viewMatrix * worldPosition;
  gl_Position = projectionMatrix * mvPosition;`;

const SEEN = /* glsl */ `
  varying vec3 vAirAt;
  varying float vLeaf;
  uniform vec4 airSunAt;`;

/** The haze is bright where the sun is behind it, and thicker near the ground. */
const HAZE = /* glsl */ `
  // Three.js hands over the colour of the fog as a screen shows it. Here it has to be light.
  vec3 airFog = pow((fogColor + 0.055) / 1.055, vec3(2.4));
  vec3 airWay = vAirAt - cameraPosition;
  float airFar = length(airWay);
  float airSun = pow(max(dot(airWay / airFar, airSunAt.xyz), 0.0), 6.0);
  float airThick = 1.0 - exp(-airFar * fogDensity * (1.0 + 1.2 * exp(-max(vAirAt.y, 0.0) * 0.16)));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, airFog + vec3(1.0, 0.56, 0.22) * airSun * 0.85, airThick);`;

/** The sun shines through leaves when it is behind them. */
const GLOW = /* glsl */ `
  #include <lights_fragment_end>
  #if NUM_DIR_LIGHTS > 0
    vec3 airToSun = directionalLights[0].direction;
    float airBehind = pow(max(dot(-airToSun, geometryViewDir), 0.0), 3.0);
    airBehind += 0.28 * max(dot(-geometryNormal, airToSun), 0.0);
    reflectedLight.directDiffuse += directLight.color * diffuseColor.rgb * vLeaf * airBehind * 0.3;
  #endif`;

/** Gives a material the wind, the haze and the light in its leaves. */
export function airy(material) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { airSway: air.sway, airSunAt: air.sun });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${MOVE}\nvarying vec3 vAirAt;`)
      .replace("#include <project_vertex>", PLACE)
      .replace("#include <worldpos_vertex>", "vAirAt = worldPosition.xyz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${SEEN}`)
      .replace("#include <lights_fragment_end>", GLOW)
      // The haze is light, so it comes before the picture is made ready for the display.
      .replace("#include <tonemapping_fragment>", `${HAZE}\n#include <tonemapping_fragment>`)
      .replace("#include <fog_fragment>", "");
  };
  material.customProgramCacheKey = () => "airy";
  return material;
}

/** Shadows have to move with what casts them. */
export function airyShadow(mesh, depth) {
  depth.onBeforeCompile = (shader) => {
    shader.uniforms.airSway = air.sway;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${MOVE}`)
      .replace("#include <project_vertex>", PLACE)
      .replace("#include <worldpos_vertex>", "");
  };
  mesh.customDepthMaterial = depth;
}
