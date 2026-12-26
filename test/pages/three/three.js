// A bit of everything that `bridge/three/` can draw. `?many` in the address measures instead.

import * as THREE from "three";
import { many } from "./many.js";
import { fence, leaf, relief, tiles } from "./pictures.js";

const { document, innerWidth, innerHeight } = window;
const canvas = document.querySelector("#view");
const renderer = window.host?.three
  ? window.host.three.renderer({ canvas, THREE })
  : new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.setSize(innerWidth, innerHeight, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.9;

const scene = new THREE.Scene();
scene.background = new THREE.Color("#9fc0dd");
scene.fog = new THREE.FogExp2("#9fc0dd", 0.02);
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 400);
camera.position.set(6, 4.5, 12);
camera.lookAt(0, 1.2, 0);

scene.add(new THREE.HemisphereLight("#bcd8ff", "#6a5a3a", 1.1), new THREE.AmbientLight("#ffffff", 0.15));
const sun = new THREE.DirectionalLight("#ffe6c0", 3.2);
sun.position.set(9, 14, 6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.03;
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 50 });
scene.add(sun);

/** Adds something that throws a shadow and lies in others. */
function add(geometry, material, ...place) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...place);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

const ground = add(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ map: tiles(40) }), 0, 0, 0);
ground.rotation.x = -Math.PI / 2;

const box = new THREE.BoxGeometry(1.8, 1.8, 1.8);
const bumpy = new THREE.MeshStandardMaterial({ map: tiles(1), normalMap: relief(), roughness: 0.6 });
add(box, bumpy, -4, 0.9, 0).rotation.y = 0.5;
const mirrored = add(box, bumpy, -6.6, 0.9, -2);
mirrored.scale.x = -1;

const ball = new THREE.SphereGeometry(1, 48, 32);
for (const [index, [roughness, metalness]] of [[0.15, 0], [0.7, 0], [0.25, 1], [0.6, 1]].entries()) {
  add(ball, new THREE.MeshStandardMaterial({ color: "#c8502e", roughness, metalness }), index * 2.3 - 1.4, 1, 2);
}
add(ball, new THREE.MeshLambertMaterial({ color: "#4a8a50", emissive: "#101040" }), 7.6, 1, -1);
add(new THREE.TorusKnotGeometry(0.7, 0.25, 128, 24), new THREE.MeshPhysicalMaterial({ color: "#d8b050" }), 0, 3.6, -2);

const colored = new THREE.ConeGeometry(1, 2.4, 6).toNonIndexed();
const hues = Array.from({ length: colored.attributes.position.count }, (_, index) => {
  return new THREE.Color().setHSL(Math.floor(index / 3) / 8, 0.7, 0.5).toArray();
});
colored.setAttribute("color", new THREE.Float32BufferAttribute(hues.flat(), 3));
add(colored, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true }), 3.2, 1.2, -3);

const wall = add(
  new THREE.PlaneGeometry(6, 2),
  new THREE.MeshStandardMaterial({ map: fence(), alphaTest: 0.5, side: THREE.DoubleSide }),
  ...[-3, 1, 5.4],
);
wall.rotation.y = 0.3;

const cards = new THREE.InstancedMesh(
  new THREE.PlaneGeometry(0.9, 0.9).translate(0, 0.45, 0),
  new THREE.MeshStandardMaterial({ map: leaf(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.8 }),
  ...[600],
);
cards.castShadow = true;
cards.receiveShadow = true;
const seat = new THREE.Object3D();
for (let index = 0; index < cards.count; index += 1) {
  const way = index * 2.399963;
  const far = 6 + Math.sqrt(index) * 1.2;
  seat.position.set(Math.cos(way) * far, 0, Math.sin(way) * far - 8);
  seat.rotation.y = index * 1.7;
  seat.scale.setScalar(0.7 + ((index * 37) % 10) / 10);
  seat.updateMatrix();
  cards.setMatrixAt(index, seat.matrix);
  cards.setColorAt(index, new THREE.Color().setHSL(0.2 + ((index * 7) % 10) / 60, 0.5, 0.6));
}
scene.add(cards);

for (const [index, color] of ["#40a0ff", "#ff5060"].entries()) {
  const glass = new THREE.MeshStandardMaterial({ color, transparent: true, opacity: 0.45, side: THREE.DoubleSide });
  const pane = add(new THREE.PlaneGeometry(2.4, 2.4), glass, 4 + index * 0.9, 1.3, 4.6 - index);
  pane.castShadow = false;
}

const pen = document.querySelector("#chart").getContext("2d");
pen.fillStyle = "rgba(255, 255, 255, 0.5)";
pen.fillRect(0, 0, 160, 80);
pen.fillStyle = "#203040";
pen.fillRect(20, 20, 40, 60);
pen.fillRect(80, 40, 40, 40);

document.querySelector("#sun").addEventListener("click", () => {
  sun.position.x = -sun.position.x;
  document.querySelector("#label").textContent = "Moved";
});

const [, things] = /many=?(\d*)/.exec(window.location.search) ?? [];
if (things !== undefined) {
  const say = (words) => (document.querySelector("#label").textContent = words);
  many({ THREE, scene, renderer, camera, things: Number(things || 300), say });
} else {
  renderer.setAnimationLoop(() => renderer.render(scene, camera));
}
