// The camera and the renderer. This is the only place that knows whether the game runs in a browser or on Spawn.

import * as THREE from "three";

export class View {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(58, 1, 0.05, 900);

  constructor(canvas, ease) {
    // Spawn has no WebGL. The bridge brings a renderer that takes the same scene.
    const bridge = window.host?.three;
    this.renderer = bridge
      ? bridge.renderer({ canvas, THREE })
      : new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.8;
    this.renderer.shadowMap.enabled = true;
    this.ease = ease;
    this.scene.add(this.camera);
    this.resize();
    window.addEventListener("resize", () => this.resize());
  }

  resize() {
    const { innerWidth, innerHeight, devicePixelRatio } = window;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.ease < 1 ? 1.25 : 1.75));
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
  }

  /** Puts the camera somewhere. `turn` and `tilt` are those of the archer. */
  look([x, y, z], turn, tilt, angle, roll = 0) {
    const { camera } = this;
    camera.position.set(x, y, z);
    camera.rotation.set(tilt, -turn, roll, "YXZ");
    // Upright phones would see very little to the sides.
    const wide = camera.aspect < 1 ? angle * (1.32 - 0.32 * camera.aspect) : angle;
    if (Math.abs(camera.fov - wide) > 0.01) {
      camera.fov = wide;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
  }

  draw(time) {
    // The bridge hands these to its shaders. See `air.js`.
    if ("time" in this.renderer) this.renderer.time = time;
    this.renderer.render(this.scene, this.camera);
  }
}
