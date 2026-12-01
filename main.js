import * as THREE from 'three';
import gsap from 'gsap';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

const canvas = document.querySelector('#bg-3d');
const isMobile = matchMedia('(pointer: coarse)').matches || innerWidth < 768;

// ---------- Scene / camera / renderer ----------
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x000005, 0.0025);

const camera = new THREE.PerspectiveCamera(
  62, innerWidth / innerHeight, 0.1, 800
);
camera.position.set(0, 18, 48);

const renderer = new THREE.WebGLRenderer({
  canvas, antialias: !isMobile, alpha: true,
  powerPreference: 'high-performance',
});
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, isMobile ? 1.5 : 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.5;

// ---------- Lighting ----------
scene.add(new THREE.AmbientLight(0xffffff, 0.6));

const sunLight = new THREE.PointLight(0xffee88, 5.5, 500, 1.1);
sunLight.position.set(0, 0, 0);
scene.add(sunLight);

const fillLight = new THREE.DirectionalLight(0x8899cc, 1.2);
fillLight.position.set(-30, 20, -30);
scene.add(fillLight);

// ============================================================
//  BACKGROUND SHADER — deep black space, not green
// ============================================================
const bgGeo = new THREE.PlaneGeometry(2, 2);
const bgMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, depthTest: false,
  uniforms: {
    u_time: { value: 0 },
    u_mouse: { value: new THREE.Vector2(0.5, 0.5) },
    u_scroll: { value: 0 },
    u_velocity: { value: 0 },
    u_click: { value: 0 },
    u_colorA: { value: new THREE.Color(0x000000) },
    u_colorB: { value: new THREE.Color(0xc8f169) },
    u_colorC: { value: new THREE.Color(0x0a0a1a) },
  },
  vertexShader: `
    varying vec2 vUv;
    void main(){ vUv = uv; gl_Position = vec4(position, 1.0); }
  `,
  fragmentShader: `
    precision highp float;
    varying vec2 vUv;
    uniform float u_time, u_scroll, u_velocity, u_click;
    uniform vec2  u_mouse;
    uniform vec3  u_colorA, u_colorB, u_colorC;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
    float noise(vec2 p){
      vec2 i = floor(p), f = fract(p);
      vec2 u = f*f*(3.0-2.0*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),
                 mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x),u.y);
    }
    void main(){
      vec2 uv = vUv;
      vec2 d = uv - u_mouse; d.x *= 1.6;
      float dist = length(d);
      float pull = smoothstep(0.7, 0.0, dist);
      uv += normalize(d + 0.0001) * pull * 0.06;
      float n  = noise(uv * 3.0 + vec2(u_time*0.03, u_time*0.02));
      n += 0.5 * noise(uv * 6.0 - u_time*0.02);
      n *= 0.4;
      float halo = smoothstep(0.55, 0.0, dist) * (0.35 + u_velocity * 0.6);
      float ripple = u_click * smoothstep(1.2, 0.0, dist) * 0.5;
      float depth = 1.0 - u_scroll * 0.3;
      vec3 col = mix(u_colorA, u_colorC, n);
      col = mix(col, u_colorB, halo * 0.35 + ripple);
      col *= depth;
      gl_FragColor = vec4(col, 0.92);
    }
  `,
});
const bgPlane = new THREE.Mesh(bgGeo, bgMat);
bgPlane.frustumCulled = false;
bgPlane.renderOrder = -10;
scene.add(bgPlane);

// ============================================================
//  STARFIELD
// ============================================================
const starCount = isMobile ? 140 : 220;
const starPositions = new Float32Array(starCount * 3);
const starSizes = new Float32Array(starCount);

for (let i = 0; i < starCount; i++) {
  const r = 80 + Math.random() * 100;
  const theta = Math.random() * Math.PI * 2;
  const phi = Math.acos(2 * Math.random() - 1);
  starPositions[i * 3]     = r * Math.sin(phi) * Math.cos(theta);
  starPositions[i * 3 + 1] = r * Math.cos(phi) * 0.6;
  starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  starSizes[i] = 0.5 + Math.random() * 1.4;
}

const starGeo = new THREE.BufferGeometry();
starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSizes, 1));

const starMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  uniforms: { u_time: { value: 0 } },
  vertexShader: `
    attribute float aSize;
    varying float vSize;
    uniform float u_time;
    void main(){
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * mv;
      float tw = 0.75 + 0.25 * sin(u_time * 1.5 + position.x * 0.3 + position.z * 0.2);
      vSize = aSize * tw;
      gl_PointSize = vSize * (300.0 / -mv.z);
    }
  `,
  fragmentShader: `
    varying float vSize;
    void main(){
      vec2 c = gl_PointCoord - 0.5;
      float d = length(c);
      if (d > 0.5) discard;
      float a = smoothstep(0.5, 0.0, d);
      gl_FragColor = vec4(vec3(0.9, 0.95, 1.0), a);
    }
  `,
});
const stars = new THREE.Points(starGeo, starMat);
stars.renderOrder = -9;
scene.add(stars);

// ============================================================
//  THE SUN
// ============================================================
const sunGeo = new THREE.SphereGeometry(2.8, 48, 48);
const sunMat = new THREE.MeshStandardMaterial({
  color: 0xffcc44,
  emissive: 0xffaa22,
  emissiveIntensity: 2.8,
  roughness: 0.35,
  metalness: 0.1,
});
const sun = new THREE.Mesh(sunGeo, sunMat);
scene.add(sun);

const coronaMat = new THREE.MeshBasicMaterial({
  color: 0xffdd66, transparent: true, opacity: 0.25,
  side: THREE.BackSide,
});
const corona = new THREE.Mesh(new THREE.SphereGeometry(3.8, 32, 32), coronaMat);
scene.add(corona);

// ============================================================
//  PLANETS — atlas colors, strengthened
// ============================================================
const PLANETS = [
  // Mercury — warm grey-tan (stronger)
  { n: 'mercury', r:  8.0, s: 0.75, c: 0xc4b4a0, e: 0x8a7a60, sp: 0.62, tilt: 0.05 },
  // Venus — rich golden yellow (stronger)
  { n: 'venus',   r: 11.5, s: 1.05, c: 0xffe08a, e: 0xd4b050, sp: 0.48, tilt: 0.15 },
  // Earth — bold ocean blue (stronger)
  { n: 'earth',   r: 15.0, s: 1.15, c: 0x2f7bff, e: 0x1a5ac4, sp: 0.36, tilt: 0.40 },
  // Mars — vivid rust red (stronger)
  { n: 'mars',    r: 18.5, s: 0.95, c: 0xe04a18, e: 0xa03010, sp: 0.29, tilt: 0.18 },
  // Jupiter — rich tan-orange (stronger)
  { n: 'jupiter', r: 25.0, s: 3.80, c: 0xf0b878, e: 0xc08850, sp: 0.16, tilt: 0.25 },
  // Saturn — warm pale gold (stronger)
  { n: 'saturn',  r: 33.0, s: 3.20, c: 0xffd48a, e: 0xd0a850, sp: 0.12, tilt: 0.35 },
  // Uranus — clear ice cyan (stronger)
  { n: 'uranus',  r: 40.0, s: 2.10, c: 0x7cd4e8, e: 0x40a0b8, sp: 0.09, tilt: 0.50 },
  // Neptune — bold royal blue (stronger)
  { n: 'neptune', r: 47.5, s: 2.05, c: 0x2c4fd4, e: 0x2038a0, sp: 0.07, tilt: 0.42 },
  // Pluto — warm grey-pink (stronger)
  { n: 'pluto',   r: 56.0, s: 0.70, c: 0xd0b8a8, e: 0x9a8070, sp: 0.05, tilt: 0.20 },
];

const planets = [];
const orbitRings = [];

PLANETS.forEach((p, i) => {
  const geo = new THREE.SphereGeometry(p.s, 32, 32);
  const mat = new THREE.MeshStandardMaterial({
    color: p.c,
    emissive: p.e,
    emissiveIntensity: 0.9,
    roughness: 0.7,
    metalness: 0.15,
  });
  const planet = new THREE.Mesh(geo, mat);

  const angle = (i / PLANETS.length) * Math.PI * 2;
  planet.position.set(Math.cos(angle) * p.r, 0, Math.sin(angle) * p.r);
  planet.rotation.z = p.tilt;
  scene.add(planet);

  planet.userData = {
    orbitRadius: p.r,
    angle,
    speed: p.sp,
    name: p.n,
    scatter: new THREE.Vector3(),
  };

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(p.r - 0.03, p.r + 0.03, 180),
    new THREE.MeshBasicMaterial({
      color: 0x88aacc,
      transparent: true,
      opacity: 0.25,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  ring.rotation.x = Math.PI / 2;
  scene.add(ring);
  orbitRings.push(ring);

  // Earth → Moon
  if (p.n === 'earth') {
    const moonGeo = new THREE.SphereGeometry(0.35, 20, 20);
    const moonMat = new THREE.MeshStandardMaterial({
      color: 0xdddddd, emissive: 0x777777,
      emissiveIntensity: 0.7, roughness: 0.8,
    });
    const moon = new THREE.Mesh(moonGeo, moonMat);
    moon.position.set(2.5, 0, 0);
    planet.add(moon);
    moon.userData = { phase: 0, speed: 1.8 };
  }

  // Saturn → Ring
  if (p.n === 'saturn') {
    const ringGeo = new THREE.RingGeometry(p.s * 1.4, p.s * 2.2, 96);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xd4c8a0,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const satRing = new THREE.Mesh(ringGeo, ringMat);
    satRing.rotation.x = Math.PI / 2.15;
    planet.add(satRing);
  }

  planets.push(planet);
});

// ============================================================
//  CLICK RIPPLES
// ============================================================
const ripples = [];
const rippleGeo = new THREE.RingGeometry(0.1, 0.16, 48);
const rippleMatBase = new THREE.MeshBasicMaterial({
  color: 0xc8f169, transparent: true, opacity: 0.9, side: THREE.DoubleSide,
});
function spawnRipple(worldPos) {
  const mat = rippleMatBase.clone();
  const ring = new THREE.Mesh(rippleGeo, mat);
  ring.position.copy(worldPos);
  ring.lookAt(camera.position);
  ring.scale.setScalar(0.3);
  scene.add(ring);
  ripples.push({ mesh: ring, life: 0 });
}

// ============================================================
//  INTERACTION
// ============================================================
const pointer = { x: 0.5, y: 0.5, nx: 0, ny: 0, tx: 0.5, ty: 0.5 };
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();

function setPointer(cx, cy) {
  pointer.tx = cx / innerWidth;
  pointer.ty = 1.0 - cy / innerHeight;
}
addEventListener('pointermove', (e) => setPointer(e.clientX, e.clientY), { passive: true });
addEventListener('touchmove', (e) => {
  if (e.touches[0]) setPointer(e.touches[0].clientX, e.touches[0].clientY);
}, { passive: true });

function handlePointerDown(cx, cy) {
  gsap.fromTo(bgMat.uniforms.u_click,
    { value: 1 }, { value: 0, duration: 1.3, ease: 'power2.out' });

  ndc.x = (cx / innerWidth) * 2 - 1;
  ndc.y = -(cy / innerHeight) * 2 + 1;
  raycaster.setFromCamera(ndc, camera);
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const hit = new THREE.Vector3();
  if (raycaster.ray.intersectPlane(plane, hit)) spawnRipple(hit);

  gsap.fromTo(sun.scale,
    { x: 1, y: 1, z: 1 },
    { x: 1.6, y: 1.6, z: 1.6, duration: 0.6, ease: 'power2.out', yoyo: true, repeat: 1 });
  gsap.fromTo(sunMat,
    { emissiveIntensity: 2.8 },
    { emissiveIntensity: 6, duration: 0.4, yoyo: true, repeat: 1, ease: 'power2.out' });

  planets.forEach((p, i) => {
    const dir = p.position.clone().normalize();
    gsap.fromTo(p.userData.scatter,
      { x: dir.x * 4, y: dir.y * 4, z: dir.z * 4 },
      { x: 0, y: 0, z: 0, duration: 1.4, delay: i * 0.05, ease: 'elastic.out(1, 0.5)' });
  });
}
addEventListener('pointerdown', (e) => handlePointerDown(e.clientX, e.clientY));

// ============================================================
//  SCROLL
// ============================================================
let scrollProgress = 0, targetProgress = 0, scrollVelocity = 0, prevProgress = 0;
function updateScroll() {
  const max = document.documentElement.scrollHeight - innerHeight;
  targetProgress = max > 0 ? window.scrollY / max : 0;
}
addEventListener('scroll', updateScroll, { passive: true });
updateScroll();

// ============================================================
//  RESIZE
// ============================================================
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer?.setSize(innerWidth, innerHeight);
  updateScroll();
});

// ============================================================
//  BLOOM (desktop)
// ============================================================
let composer = null, bloomEnabled = false;
if (!isMobile) {
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(
    new THREE.Vector2(innerWidth, innerHeight),
    0.8, 0.9, 0.15
  );
  composer.addPass(bloom);
  bloomEnabled = true;

  let frames = 0; const t0 = performance.now();
  const fpsCheck = () => {
    frames++;
    const elapsed = (performance.now() - t0) / 1000;
    if (elapsed > 2) {
      if (frames / elapsed < 45) { bloomEnabled = false; composer = null; }
      return;
    }
    requestAnimationFrame(fpsCheck);
  };
  requestAnimationFrame(fpsCheck);
}

// ============================================================
//  ENTRY
// ============================================================
gsap.from(camera.position, {
  x: 0, y: 50, z: 100, duration: 2.6, ease: 'power3.out',
});
gsap.from(sun.scale, {
  x: 0, y: 0, z: 0, duration: 1.4, ease: 'elastic.out(1, 0.5)', delay: 0.3,
});
planets.forEach((p, i) => {
  gsap.from(p.scale, {
    x: 0, y: 0, z: 0, duration: 1.1,
    ease: 'elastic.out(1, 0.6)', delay: 0.5 + i * 0.06,
  });
});

// ============================================================
//  RENDER LOOP
// ============================================================
const clock = new THREE.Clock();
const cursorWorld = new THREE.Vector3();

renderer.setAnimationLoop(() => {
  const t = clock.getElapsedTime();
  const dt = Math.min(clock.getDelta(), 0.05);

  scrollProgress += (targetProgress - scrollProgress) * 0.08;
  scrollVelocity = (scrollProgress - prevProgress) / Math.max(dt, 0.001);
  prevProgress = scrollProgress;
  const velNorm = Math.min(Math.abs(scrollVelocity) * 0.5, 1.5);

  pointer.x += (pointer.tx - pointer.x) * 0.08;
  pointer.y += (pointer.ty - pointer.y) * 0.08;
  pointer.nx = pointer.x * 2 - 1;
  pointer.ny = pointer.y * 2 - 1;

  // ---------- camera orbits, closer ----------
  const camAngle = scrollProgress * Math.PI * 1.4 + pointer.nx * 0.4;
  const camRadius = 48 - scrollProgress * 15;
  const camHeight = 18 + scrollProgress * 20 - pointer.ny * 4;

  camera.position.x = Math.cos(camAngle) * camRadius;
  camera.position.z = Math.sin(camAngle) * camRadius;
  camera.position.y = camHeight;
  camera.lookAt(0, 0, 0);

  // cursor → world
  ndc.set(pointer.nx, pointer.ny);
  raycaster.setFromCamera(ndc, camera);
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  raycaster.ray.intersectPlane(plane, cursorWorld);

  // ---------- sun ----------
  sun.rotation.y = t * 0.04;
  sun.scale.setScalar(1 + Math.sin(t * 2.0) * 0.03);
  sunMat.emissiveIntensity = 2.8 + Math.sin(t * 3.0) * 0.4;
  corona.scale.setScalar(1 + Math.sin(t * 1.5) * 0.05);
  coronaMat.opacity = 0.25 + Math.sin(t * 1.2) * 0.05;

  // ---------- planets orbit continuously ----------
  planets.forEach((p) => {
    const u = p.userData;

    u.angle += u.speed * dt;
    const baseX = Math.cos(u.angle) * u.orbitRadius;
    const baseZ = Math.sin(u.angle) * u.orbitRadius;

    const dToCursor = Math.hypot(cursorWorld.x - baseX, cursorWorld.z - baseZ);
    const grav = Math.max(0, 1 - dToCursor / 15) * 0.35;
    const bx = baseX + (cursorWorld.x - baseX) * grav * 0.12;
    const bz = baseZ + (cursorWorld.z - baseZ) * grav * 0.12;

    p.position.x = bx + u.scatter.x;
    p.position.y = u.scatter.y + Math.sin(t * 0.4 + u.angle) * 0.2;
    p.position.z = bz + u.scatter.z;

    p.rotation.y += 0.01 + u.speed * 0.03;

    if (u.name === 'earth') {
      const moon = p.children[0];
      if (moon) {
        moon.userData.phase += moon.userData.speed * dt;
        moon.position.set(
          Math.cos(moon.userData.phase) * 2.5,
          0,
          Math.sin(moon.userData.phase) * 2.5
        );
      }
    }
  });

  starMat.uniforms.u_time.value = t;
  stars.rotation.y = t * 0.004;

  for (let i = ripples.length - 1; i >= 0; i--) {
    const r = ripples[i];
    r.life += dt;
    const pp = r.life / 1.3;
    r.mesh.scale.setScalar(0.3 + pp * 18);
    r.mesh.material.opacity = Math.max(0, 0.9 - pp);
    if (pp >= 1) {
      scene.remove(r.mesh);
      r.mesh.material.dispose();
      ripples.splice(i, 1);
    }
  }

  bgMat.uniforms.u_time.value = t;
  bgMat.uniforms.u_mouse.value.set(pointer.x, pointer.y);
  bgMat.uniforms.u_scroll.value = scrollProgress;
  bgMat.uniforms.u_velocity.value = velNorm;

  if (bloomEnabled && composer) composer.render();
  else renderer.render(scene, camera);
});