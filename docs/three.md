# Three.js

Spawn has no WebGL, so a `WebGLRenderer` cannot run there. The bridge brings a renderer that takes the same scene and
the same camera and draws them with Spawn's engine. Your game, its scene and all the maths of Three.js stay as they are.

- [Turning it on](#turning-it-on)
- [What it can draw](#what-it-can-draw)
- [Your own wind, light and fog](#your-own-wind-light-and-fog)
- [What costs how much](#what-costs-how-much)
- [Testing](#testing)
- [How it works](#how-it-works)

## Turning it on

In `spawn-bridge.config.js`:

```js
export default {
  three: true,
};
```

In your game, take the bridge's renderer where there is one:

```js
import * as THREE from "three";

const canvas = document.querySelector("canvas");
const renderer = window.host?.three
  ? window.host.three.renderer({ canvas, THREE })
  : new THREE.WebGLRenderer({ canvas, antialias: true });
```

Go on as always: `setSize`, `setPixelRatio`, `shadowMap.enabled`, `toneMapping`, `toneMappingExposure`,
`setAnimationLoop`, `render(scene, camera)`, `info`, `dispose`. Text and buttons in HTML lie on top.

`import "three"` needs a file behind the name. Either bundle your game, or put a copy of Three.js beside the page and
say so in an import map, which works in browsers as well:

```html
<script type="importmap">
  { "imports": { "three": "./vendor/three.module.js" } }
</script>
```

Copy both files, `three.module.js` and `three.core.js`: the first one imports the second. The bridge was made and tested
with r187.

Instead of `true`, the setting can name sizes, in texels along each side:

| `three: { … }` | Default | |
| --- | --- | --- |
| `texture` | `512` | 128, 256, 512, 1024 or 2048. Every picture is brought to this size |
| `shadow` | `2048` | The picture of the shadows. **`light.shadow.mapSize` is not used**: the engine makes the picture before your game has said anything |

## What it can draw

| | |
| --- | --- |
| Things | `Mesh`, `InstancedMesh` with colours, `Group`, `LOD`, layers, several materials on one mesh |
| Geometry | `position`, `normal`, `uv`, `color`, and `wind` with up to four numbers for [your own shader](#your-own-wind-light-and-fog). `needsUpdate` works |
| Materials | `MeshStandardMaterial`, `MeshLambertMaterial` and `MeshBasicMaterial`. `MeshPhysicalMaterial` is drawn like the standard one, `MeshPhongMaterial` and `MeshToonMaterial` like Lambert |
| In materials | `color`, `map`, `normalMap`, `roughness`, `metalness` and their maps, `aoMap`, `emissive`, `opacity`, `transparent`, `alphaTest`, `vertexColors`, `side`, `shadowSide`, `flatShading`, `fog`, `toneMapped`, additive blending |
| Pictures | Images, canvases, bitmaps and `DataTexture`, with `repeat`, `offset`, `rotation`, `flipY` and `colorSpace` |
| Lights | Up to three `DirectionalLight`, of which one throws shadows, `HemisphereLight`, `AmbientLight` |
| Scene | A colour as `background`, `Fog`, `FogExp2` |
| Tone mapping | None, linear, Reinhard, Cineon, ACES, AgX, neutral |

What differs from a browser:

- Transparent surfaces are mixed as light, not as the screen holds colours. They look a little brighter.
- Edges are smoothed in the finished picture. In a browser it is done while drawing.
- All maps of a material lie the way `map` says. Pictures repeat or end at the edge, but are never mirrored.
- The canvas always fills the display, behind the page, and the engine decides how many pixels it has.
- `render()` can be called once in a frame. A second scene on top is not possible.

What is left out, most of it with a warning in the console: point and spot lights, environment maps, `emissiveMap`,
`alphaMap`, pictures as background, bones, morph targets, lines, points, sprites, `ShaderMaterial`, and render targets,
so there is no post-processing. `onBeforeCompile` and `customDepthMaterial` do nothing: they are written in GLSL. This is
what to do instead.

## Your own wind, light and fog

Set `overrides: "spawn"` in the settings and copy [`bridge/three/look.js`](../bridge/three/look.js) to
`spawn/bridge/three/look.js`. It holds three functions in WGSL, and all of them have to stay:

| Function | |
| --- | --- |
| `threeMove(at, wind, base, time)` | Where a corner of a mesh goes. `at` is its place in the world, `wind` the attribute of that name, `base` the middle of its object. Shadows move along |
| `threeGlow(color, normal, toSun, toEye, sun, wind)` | Light to add where the sun reaches a surface, on either side of it. `sun` is what arrives after shadows. Good for leaves |
| `threeFog(color, at, eye, fogColor, amount)` | The colour in the air. `amount` is what `scene.fog` makes of the distance. Only called if the scene has fog |

```js
export const shader = `
  fn threeMove(at: vec3f, wind: vec4f, base: vec3f, time: f32) -> vec3f {
      return at + vec3f(sin(time + base.x) * threeGame[0].x * wind.x, 0.0, 0.0);
  }
  …
`;
```

Your game can hand over sixteen numbers of its own, and the time:

```js
if (window.host?.three) {
  renderer.uniforms[0].set(strength, 0, 0, 0); // threeGame[0] in the shader, up to threeGame[3]
  renderer.time = seconds; // otherwise the time of the page
}
```

Three.js lays fog over the finished colours, after tone mapping, and so does the original file: it says
`isFogLast = true`. Without that line, `threeFog` gets plain light, and tone mapping comes after it. If you compare that
with a shader of your own in the browser, mind that `fogColor` there already is what the screen holds. The function
`threeShown(light)` turns light into that.

## What costs how much

- **Triangles.** With 300 objects of 10,000 triangles, 2.7 million in view, a desktop computer kept the 4.8 ms a frame
  that its display allows. 24 million took 14 ms, where WebGL still kept 4.8 ms: here, corners that triangles share are
  worked out once for each of them. Use `LOD`, and few triangles for what is small. No phone has been measured.
- **Shadows** draw everything with `castShadow` once more. If nothing moves, set `renderer.shadowMap.autoUpdate = false`
  and `needsUpdate = true` when something has.
- **Memory of geometry.** Each corner takes 40 bytes, and each corner of a triangle 4 more. Many phones reach only
  128 MB of a kind: 3.3 million corners, and 11 million triangles.
- **Memory of pictures.** Each takes 1.4 MB at 512 texels and 5.6 MB at 1024. Room is made for half as many again.
- **Things that move.** An object whose matrix changes sends 64 bytes. An `InstancedMesh` with `needsUpdate` is worked
  out anew as a whole, so split up large ones of which only a part changes.
- **Geometry that changes** is packed anew as a whole. That is fine for a bowstring, not for a landscape.

## Testing

The stand-in for Spawn (`spawn-bridge stand` and `try`) cannot run the engine's shaders. There,
`window.host.three.renderer()` gives you a real `WebGLRenderer` on a canvas behind the page. Your scenes can be seen and
compared, but `look.js` is not used, and mistakes in it do not show. For that, use `spawn preview` in the folder of your
Spawn game, and look at the picture.

## How it works

Three.js works out where everything is. [`renderer.js`](../bridge/three/renderer.js) goes through the scene and leaves
out what the camera cannot see. All corners, triangles, places and materials lie in a few large buffers. Triangles are
cut into pieces of 64, so that everything of a kind is drawn with one call, in which each copy is a piece of something.

| File | |
| --- | --- |
| [`shapes.js`](../bridge/three/shapes.js) | Packs corners and cuts triangles into pieces |
| [`store.js`](../bridge/three/store.js) | Remembers what is on the graphics card, and sends what is new |
| [`cull.js`](../bridge/three/cull.js), [`list.js`](../bridge/three/list.js) | What can be seen, and in which order |
| [`pictures.js`](../bridge/three/pictures.js), [`texels.js`](../bridge/three/texels.js) | Pictures as layers of one size |
| [`scene.js`](../bridge/three/scene.js), [`light.js`](../bridge/three/light.js), [`tone.js`](../bridge/three/tone.js) | The shaders: corners, light, tone mapping |
| [`solid.js`](../bridge/three/solid.js), [`leafy.js`](../bridge/three/leafy.js), [`glass.js`](../bridge/three/glass.js) | What is drawn: solid things, those with holes, those one can see through |
| [`cast.js`](../bridge/three/cast.js), [`shade.js`](../bridge/three/shade.js) | The shadows |
