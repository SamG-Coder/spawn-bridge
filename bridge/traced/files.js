// All files of the traced renderer that have shaders, buffers or passes, in the order in which their passes run. The
// plain card draws them on an ordinary page: `npx spawn-bridge card bridge/traced/files.js --check` looks through them.

import * as around from "./around.js";
import * as eyes from "./eyes.js";
import * as follow from "./follow.js";
import * as gather from "./gather.js";
import * as known from "./known.js";
import * as lamps from "./lamps.js";
import * as light from "./light.js";
import * as mirror from "./mirror.js";
import * as pictures from "./pictures.js";
import * as rays from "./rays.js";
import * as seen from "./seen.js";
import * as show from "./show.js";
import * as surface from "./surface.js";
import * as view from "./view.js";
import * as whole from "./whole.js";

export const files = {
  ...{ "view.js": view, "rays.js": rays, "pictures.js": pictures, "surface.js": surface, "lamps.js": lamps },
  ...{ "around.js": around, "known.js": known, "follow.js": follow },
  ...{ "gather.js": gather, "seen.js": seen, "light.js": light, "mirror.js": mirror },
  ...{ "whole.js": whole, "eyes.js": eyes, "show.js": show },
};
