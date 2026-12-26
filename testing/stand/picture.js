// What lies behind the boxes: the picture that `bridge/page/picture.js` puts together.
//
// Spawn draws it with a shader. All that shader does is fill the display with a texture, so the stand copies it.
// Shaders that do more, such as those of a game with a renderer of its own, need Spawn.

import { having } from "./things.js";

const NAME = "bridge/page/picture";

/** Copies the picture of the page onto a canvas that fills the display. */
export async function openPicture(canvas) {
  const pen = canvas.getContext("2d");
  const { textures } = await import(`/${NAME}.js`);
  const source = Object.values(textures ?? {})[0]?.source;
  return () => {
    const isShown = having(NAME).some((thing) => thing[NAME].count > 0);
    canvas.hidden = !isShown || !source;
    if (canvas.hidden) return;
    if (canvas.width !== source.width) canvas.width = source.width;
    if (canvas.height !== source.height) canvas.height = source.height;
    pen.drawImage(source, 0, 0);
  };
}
