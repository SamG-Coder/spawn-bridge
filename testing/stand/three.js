// Stands in for what `bridge/three/` draws with Spawn's engine: Three.js draws the scene by itself, onto a real canvas
// behind the page. So a game can be seen and tested, but what `look.js` does with shaders is missing.

/** What a real canvas knows how to draw, in place of an element of the page. */
const sourceOf = (picture) => picture?.surface ?? picture?.bitmap ?? picture;

/** Makes a `WebGLRenderer` for a canvas of the page. */
export function standThree({ canvas, THREE, antialias = true, ...options }) {
  const scene = document.querySelector("#scene");
  scene.hidden = false;
  const context = scene.getContext("webgl2", { alpha: false, antialias });
  for (const name of ["texImage2D", "texSubImage2D", "texSubImage3D"]) {
    const original = context[name];
    context[name] = (...details) => original.apply(context, [...details.slice(0, -1), sourceOf(details.at(-1))]);
  }
  const renderer = new THREE.WebGLRenderer({ ...options, canvas: scene, context });
  renderer.uniforms = Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, 0));
  // The page has to know it, so that it does not lay its ground over the picture. And it is what hears the mouse.
  canvas?.claim(renderer);
  if (canvas) renderer.domElement = canvas;
  return renderer;
}
