// Pictures for the scene, painted here so that nothing has to be loaded.

import * as THREE from "three";

function painted(width, height, paint, isColor = true) {
  const canvas = window.document.createElement("canvas");
  Object.assign(canvas, { width, height });
  paint(canvas.getContext("2d"), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  if (isColor) texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Tiles, `times` over. One corner is marked, so that nothing can be upside down unnoticed. */
export function tiles(times) {
  const texture = painted(256, 256, (pen) => {
    for (const [x, y, color] of [[0, 0, "#b8a888"], [1, 0, "#8c7a60"], [0, 1, "#8c7a60"], [1, 1, "#b8a888"]]) {
      pen.fillStyle = color;
      pen.fillRect(x * 128, y * 128, 128, 128);
    }
    pen.fillStyle = "#a03020";
    pen.fillRect(8, 8, 48, 24);
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(times, times);
  return texture;
}

/** Boards with gaps between them. */
export const fence = () =>
  painted(512, 256, (pen) => {
    pen.fillStyle = "#80603c";
    for (let x = 0; x < 512; x += 64) pen.fillRect(x + 8, 0, 40, 256);
    pen.fillRect(0, 60, 512, 24);
  });

export const leaf = () =>
  painted(128, 128, (pen) => {
    pen.fillStyle = "#a0d070";
    pen.beginPath();
    pen.ellipse(64, 64, 24, 60, 0, 0, 7);
    pen.ellipse(64, 84, 56, 14, 0.4, 0, 7);
    pen.fill();
  });

/** Normals of a field of round bumps, as numbers. */
export function relief() {
  const side = 128;
  const data = new Uint8Array(side * side * 4);
  for (let y = 0; y < side; y += 1) {
    for (let x = 0; x < side; x += 1) {
      const [across, up] = [Math.sin((x / side) * Math.PI * 8), Math.sin((y / side) * Math.PI * 8)];
      const way = new THREE.Vector3(across * 0.5, up * 0.5, 1).normalize();
      data.set([way.x, way.y, way.z, 1].map((part) => Math.round(part * 127.5 + 127.5)), (y * side + x) * 4);
    }
  }
  const texture = new THREE.DataTexture(data, side, side);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  Object.assign(texture, { generateMipmaps: true, needsUpdate: true });
  Object.assign(texture, { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  return texture;
}
