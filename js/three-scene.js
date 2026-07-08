/* ============================================================
   3D background scene — Three.js
   Particle galaxy + floating wireframe geometry with
   mouse parallax and scroll-linked rotation.
   ============================================================ */

(function () {
  const canvas = document.getElementById('bg-canvas');
  if (!canvas || typeof THREE === 'undefined') return;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x060614, 0.035);

  const camera = new THREE.PerspectiveCamera(
    60,
    window.innerWidth / window.innerHeight,
    0.1,
    100
  );
  camera.position.z = 8;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false, // points + wireframes don't benefit; big perf win
    alpha: true,
    powerPreference: 'high-performance',
  });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));

  /* ---------- Particle field ---------- */
  const PARTICLE_COUNT = window.innerWidth < 768 ? 1200 : 2200;
  const positions = new Float32Array(PARTICLE_COUNT * 3);
  const colors = new Float32Array(PARTICLE_COUNT * 3);

  const palette = [
    new THREE.Color(0x7c3aed), // violet
    new THREE.Color(0x06b6d4), // cyan
    new THREE.Color(0xf472b6), // pink
    new THREE.Color(0xffffff),
  ];

  for (let i = 0; i < PARTICLE_COUNT; i++) {
    // Spherical shell distribution for depth
    const radius = 4 + Math.random() * 14;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);

    positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = radius * Math.sin(phi) * Math.sin(theta);
    positions[i * 3 + 2] = radius * Math.cos(phi) - 6;

    const c = palette[Math.floor(Math.random() * palette.length)];
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }

  const particleGeo = new THREE.BufferGeometry();
  particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  particleGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const particleMat = new THREE.PointsMaterial({
    size: 0.045,
    vertexColors: true,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const particles = new THREE.Points(particleGeo, particleMat);
  scene.add(particles);

  /* ---------- Ambient floating wireframes (pushed back, quiet) ---------- */
  const shapes = new THREE.Group();

  function makeWire(geometry, color, x, y, z, scale) {
    const mat = new THREE.MeshBasicMaterial({
      color,
      wireframe: true,
      transparent: true,
      opacity: 0.16, // dimmer — they support the centerpiece, not compete with it
    });
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(scale);
    mesh.userData.spin = {
      x: (Math.random() - 0.5) * 0.004,
      y: (Math.random() - 0.5) * 0.004,
      floatPhase: Math.random() * Math.PI * 2,
      floatAmp: 0.25 + Math.random() * 0.3,
      baseY: y,
    };
    shapes.add(mesh);
    return mesh;
  }

  makeWire(new THREE.TorusKnotGeometry(0.9, 0.26, 90, 12), 0x06b6d4, -5, -1.5, -4, 1);
  makeWire(new THREE.OctahedronGeometry(1, 0), 0xf472b6, -3.6, 2.8, -3.5, 0.85);
  makeWire(new THREE.DodecahedronGeometry(0.8, 0), 0x7c3aed, -4.4, -0.2, -5, 0.9);
  scene.add(shapes);

  /* ---------- Hero centerpiece: a lit, faceted crystal ----------
     The one focal object. Real lighting + metallic facets catching
     orbiting colored point-lights = depth the flat wireframes lacked. */
  const isNarrow = window.innerWidth < 820;
  const core = new THREE.Group();
  core.position.set(isNarrow ? 0 : 3.1, isNarrow ? 0.4 : 0.2, 0);

  const crystalGeo = new THREE.IcosahedronGeometry(1.5, 0); // 0 detail = big flat facets
  const crystal = new THREE.Mesh(
    crystalGeo,
    new THREE.MeshStandardMaterial({
      color: 0x12123a,
      emissive: 0x3a1568,
      emissiveIntensity: 0.7, // guarantees the crystal reads even between light passes
      metalness: 0.6,         // no envMap here, so keep off full-metal (renders near-black)
      roughness: 0.25,
      flatShading: true,
    })
  );
  core.add(crystal);

  // Wire shell — slightly larger, counter-rotating, for the "data" read
  const shell = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.78, 1),
    new THREE.MeshBasicMaterial({
      color: 0x06b6d4,
      wireframe: true,
      transparent: true,
      opacity: 0.22,
    })
  );
  core.add(shell);
  scene.add(core);

  /* ---------- Lights (only affect the crystal; points are unlit) ---------- */
  scene.add(new THREE.AmbientLight(0x404066, 0.6));
  const keyLight = new THREE.PointLight(0xffffff, 0.5, 30);
  keyLight.position.set(0, 3, 8);
  scene.add(keyLight);

  const orbitLights = [
    new THREE.PointLight(0x7c3aed, 3.2, 12), // violet
    new THREE.PointLight(0x06b6d4, 3.0, 12), // cyan
    new THREE.PointLight(0xf472b6, 2.4, 12), // pink
  ];
  orbitLights.forEach((l) => core.add(l));

  /* ---------- Interaction state ---------- */
  let mouseX = 0;
  let mouseY = 0;
  let targetX = 0;
  let targetY = 0;
  let scrollRatio = 0;

  document.addEventListener('mousemove', (e) => {
    mouseX = (e.clientX / window.innerWidth) * 2 - 1;
    mouseY = (e.clientY / window.innerHeight) * 2 - 1;
  }, { passive: true });

  window.addEventListener('scroll', () => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    scrollRatio = max > 0 ? window.scrollY / max : 0;
  }, { passive: true });

  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    }, 150);
  });

  /* ---------- Render loop (paused when tab is hidden) ---------- */
  const clock = new THREE.Clock();
  let rafId = null;

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
      clock.stop();
    } else if (rafId === null) {
      clock.start();
      animate();
    }
  });

  function animate() {
    rafId = requestAnimationFrame(animate);
    const t = clock.getElapsedTime();

    // Smooth mouse parallax
    targetX += (mouseX - targetX) * 0.03;
    targetY += (mouseY - targetY) * 0.03;

    particles.rotation.y = t * 0.02 + targetX * 0.25 + scrollRatio * 1.5;
    particles.rotation.x = targetY * 0.15 + scrollRatio * 0.5;

    shapes.children.forEach((mesh) => {
      const s = mesh.userData.spin;
      mesh.rotation.x += s.x + 0.0015;
      mesh.rotation.y += s.y + 0.002;
      mesh.position.y = s.baseY + Math.sin(t * 0.6 + s.floatPhase) * s.floatAmp;
    });

    shapes.rotation.y = targetX * 0.12;
    shapes.rotation.x = targetY * 0.08;

    // Centerpiece: slow auto-spin, counter-rotating shell, mouse tilt, gentle float
    crystal.rotation.y = t * 0.18 + targetX * 0.4;
    crystal.rotation.x = t * 0.08 + targetY * 0.3;
    shell.rotation.y = -t * 0.12 - targetX * 0.4;
    shell.rotation.x = -t * 0.06;
    core.position.y = (isNarrow ? 0.4 : 0.2) + Math.sin(t * 0.7) * 0.14;
    core.scale.setScalar(1 - scrollRatio * 0.35); // shrinks away as you scroll in

    // Orbit the colored lights around the crystal so facets shimmer
    orbitLights.forEach((l, i) => {
      const a = t * 0.6 + (i / orbitLights.length) * Math.PI * 2;
      l.position.set(Math.cos(a) * 3, Math.sin(a * 1.3) * 2.2, Math.sin(a) * 3);
    });

    camera.position.z = 8 - scrollRatio * 1.5;

    renderer.render(scene, camera);
  }

  animate();
})();
