// Measures how long a frame takes with 300 things of 10,000 triangles each, or with as many as `?many=1200` says.

const FRAMES = 240;

export function many({ THREE, scene, renderer, camera, things, say }) {
  const mesh = new THREE.InstancedMesh(
    new THREE.TorusKnotGeometry(0.5, 0.18, 200, 25),
    new THREE.MeshStandardMaterial({ color: "#b0b8c0" }),
    ...[things],
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const place = new THREE.Matrix4();
  for (let index = 0; index < things; index += 1) {
    const layer = index % 300;
    const [across, up] = [(layer % 20) * 1.4 - 14, 1 + Math.floor(layer / 100) * 1.5];
    mesh.setMatrixAt(index, place.setPosition(across, up, -Math.floor((layer % 100) / 20) * 2 - 3 - index / 30));
  }
  scene.add(mesh);
  const [frames, works] = [[], []];
  let last = 0;
  renderer.setAnimationLoop((now) => {
    // The camera moves, so that nothing can be left as it was.
    camera.position.x = 6 + Math.sin(now / 1000) * 2;
    const start = performance.now();
    renderer.render(scene, camera);
    works.push(performance.now() - start);
    frames.push(now - last);
    last = now;
    if (frames.length < FRAMES) return;
    const [frame, work] = [frames, works].map((list) => list.splice(0).sort((a, b) => a - b)[FRAMES / 2].toFixed(1));
    say(`${frame} ms a frame, ${work} ms of it in render(), ${renderer.info.render.triangles} triangles`);
  });
}
