// What spawn-bridge has to know about this example.
export default {
  name: "Lamplit",
  description: "A small room in lamplight: walk around, and switch the lamps and the sun.",
  page: "index.html",
  out: "../../../lamplit-on-spawn",
  // The renderer that follows rays, in bridge/traced.
  traced: true,
};
