// 🎣 낚시 게임 — 3D 씬 (하늘·물·낚싯대·찌·연출)
import * as THREE from '../vendor/three.module.js';
import {
  buildFish, buildPier, buildBoat, buildLakeScenery, buildReefScenery,
  buildNightSeascape, buildAbyssScenery, buildSkyDome, buildSun, buildStars,
  buildClouds, buildBirds, fishDisplayScale, fishShowcaseScale, mat, basicMat,
} from './models.js';
import { fishOf, spotOf } from './config.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

/* ────────────────────────────── 물 셰이더 ────────────────────────────── */
function makeWater(theme) {
  const geo = new THREE.PlaneGeometry(600, 600, 110, 110);
  geo.rotateX(-Math.PI / 2);
  const uniforms = {
    uTime: { value: 0 },
    uShallow: { value: new THREE.Color(theme.waterShallow) },
    uDeep: { value: new THREE.Color(theme.waterDeep) },
    uFoam: { value: new THREE.Color(theme.waterFoam) },
    uSun: { value: new THREE.Color(theme.sun) },
    uFog: { value: new THREE.Color(theme.fog) },
    uNight: { value: theme.night ? 1 : 0 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorld;
      varying vec3 vNormal;
      varying float vWave;
      void main() {
        vec3 p = position;
        float t = uTime;
        float w1 = sin(p.x * 0.12 + t * 0.9) * 0.16;
        float w2 = sin(p.z * 0.17 - t * 1.15) * 0.12;
        float w3 = sin((p.x + p.z) * 0.062 + t * 0.6) * 0.24;
        float w4 = sin((p.x - p.z) * 0.31 - t * 1.9) * 0.085;
        float h = w1 + w2 + w3 + w4;
        p.y += h;
        float dx = cos(p.x * 0.12 + t * 0.9) * 0.12 * 0.16
                 + cos((p.x + p.z) * 0.062 + t * 0.6) * 0.062 * 0.24
                 + cos((p.x - p.z) * 0.31 - t * 1.9) * 0.31 * 0.045;
        float dz = cos(p.z * 0.17 - t * 1.15) * (-0.17) * 0.12
                 + cos((p.x + p.z) * 0.062 + t * 0.6) * 0.062 * 0.24
                 - cos((p.x - p.z) * 0.31 - t * 1.9) * 0.31 * 0.045;
        vNormal = normalize(vec3(-dx, 1.0, -dz));
        vWorld = (modelMatrix * vec4(p, 1.0)).xyz;
        vWave = h;
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uShallow;
      uniform vec3 uDeep;
      uniform vec3 uFoam;
      uniform vec3 uSun;
      uniform vec3 uFog;
      uniform float uTime;
      uniform float uNight;
      varying vec3 vWorld;
      varying vec3 vNormal;
      varying float vWave;
      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorld);
        vec3 nrm = normalize(vNormal);
        float fres = pow(1.0 - max(dot(viewDir, nrm), 0.0), 2.4);
        float dist = length(vWorld.xz - vec2(0.0, 6.0));
        vec3 col = mix(uShallow, uDeep, clamp(dist / 150.0, 0.0, 1.0));
        col = mix(col, uFog, 0.3);
        vec3 sunDir = normalize(vec3(-0.35, 0.55, -0.75));
        vec3 halfV = normalize(viewDir + sunDir);
        float spec = pow(max(dot(nrm, halfV), 0.0), 220.0);
        float glint = pow(max(dot(nrm, sunDir), 0.0), 5.0);
        col += uSun * spec * 0.55;
        col += uSun * glint * (0.05 + uNight * 0.04);
        float foam = smoothstep(0.62, 0.98, vWave) * 0.18;
        col = mix(col, uFoam, foam);
        col = mix(col, uFog, fres * 0.42);
        float far = smoothstep(140.0, 330.0, dist);
        col = mix(col, uFog, far);
        gl_FragColor = vec4(col, 0.84);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.renderOrder = 1;
  return mesh;
}

/* ────────────────────────────── 물결/물보라 ────────────────────────────── */
class Ripples {
  constructor(scene) {
    this.pool = [];
    this.group = new THREE.Group();
    scene.add(this.group);
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(
        new THREE.RingGeometry(0.32, 0.42, 28),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }),
      );
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      this.group.add(m);
      this.pool.push({ mesh: m, life: 0, max: 1, scale: 1 });
    }
    this.i = 0;
  }
  spawn(x, z, { color = 0xffffff, size = 1, life = 1.4 } = {}) {
    const r = this.pool[this.i = (this.i + 1) % this.pool.length];
    r.mesh.position.set(x, 0.04, z);
    r.mesh.material.color.setHex(color);
    r.mesh.visible = true;
    r.life = 0;
    r.max = life;
    r.scale = size;
  }
  update(dt) {
    for (const r of this.pool) {
      if (!r.mesh.visible) continue;
      r.life += dt;
      const t = r.life / r.max;
      if (t >= 1) { r.mesh.visible = false; continue; }
      const s = r.scale * (0.6 + t * 3.2);
      r.mesh.scale.set(s, s, s);
      r.mesh.material.opacity = (1 - t) * 0.55;
    }
  }
}

class Burst {
  constructor(scene, { count = 40, color = 0xd8f6ff, size = 0.14, gravity = -3.2, life = 1.1, spread = 1 } = {}) {
    const geo = new THREE.BufferGeometry();
    this.n = count;
    this.data = new Float32Array(count * 3);
    this.vel = new Float32Array(count * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(this.data, 3));
    const matP = new THREE.PointsMaterial({
      color, size, transparent: true, opacity: 0.9, depthWrite: false,
      blending: THREE.AdditiveBlending, sizeAttenuation: true,
    });
    this.points = new THREE.Points(geo, matP);
    this.points.visible = false;
    this.points.frustumCulled = false;
    this.mat = matP;
    this.geo = geo;
    this.life = 0;
    this.maxLife = life;
    this.gravity = gravity;
    this.spread = spread;
    scene.add(this.points);
  }
  fire(x, y, z, { color = null, power = 1 } = {}) {
    if (color) this.mat.color.setHex(color);
    this.life = 0;
    this.points.visible = true;
    this.mat.opacity = 0.95;
    for (let i = 0; i < this.n; i++) {
      this.data[i * 3] = x + (Math.random() - 0.5) * 0.2;
      this.data[i * 3 + 1] = y;
      this.data[i * 3 + 2] = z + (Math.random() - 0.5) * 0.2;
      const a = Math.random() * TAU;
      const sp = (0.5 + Math.random() * 1.6) * power * this.spread;
      this.vel[i * 3] = Math.cos(a) * sp;
      this.vel[i * 3 + 1] = (1.2 + Math.random() * 2.4) * power;
      this.vel[i * 3 + 2] = Math.sin(a) * sp;
    }
    this.geo.attributes.position.needsUpdate = true;
  }
  update(dt) {
    if (!this.points.visible) return;
    this.life += dt;
    if (this.life > this.maxLife) { this.points.visible = false; return; }
    for (let i = 0; i < this.n; i++) {
      this.vel[i * 3 + 1] += this.gravity * dt;
      this.data[i * 3] += this.vel[i * 3] * dt;
      this.data[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.data[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
    }
    this.mat.opacity = 0.95 * (1 - this.life / this.maxLife);
    this.geo.attributes.position.needsUpdate = true;
  }
}

class Drift {
  // 안개/불티/플랑크톤
  constructor(scene, { count = 160, color = 0xffffff, size = 0.09, range = 40, height = 6, speed = 0.25, opacity = 0.5 } = {}) {
    const pts = new Float32Array(count * 3);
    this.data = pts;
    this.n = count;
    this.speed = speed;
    this.range = range;
    this.height = height;
    for (let i = 0; i < count; i++) {
      pts[i * 3] = (Math.random() - 0.5) * range;
      pts[i * 3 + 1] = Math.random() * height;
      pts[i * 3 + 2] = 6 - Math.random() * range;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    this.mat = new THREE.PointsMaterial({
      color, size, transparent: true, opacity, depthWrite: false,
      blending: THREE.AdditiveBlending, sizeAttenuation: true,
    });
    this.points = new THREE.Points(g, this.mat);
    this.geo = g;
    this.points.frustumCulled = false;
    scene.add(this.points);
  }
  update(dt, t) {
    for (let i = 0; i < this.n; i++) {
      this.data[i * 3 + 1] += Math.sin(t * 0.5 + i) * 0.06 * dt + this.speed * dt;
      this.data[i * 3] += Math.cos(t * 0.3 + i * 0.7) * 0.12 * dt;
      if (this.data[i * 3 + 1] > this.height) this.data[i * 3 + 1] = 0;
    }
    this.geo.attributes.position.needsUpdate = true;
  }
}

/* ────────────────────────────── 낚싯대 리그 ────────────────────────────── */
function buildRodRig() {
  const g = new THREE.Group();
  const blank = new THREE.Mesh(
    new THREE.CylinderGeometry(0.009, 0.026, 3.6, 8),
    mat('#2a2d38', { roughness: 0.32, metalness: 0.4 }),
  );
  blank.rotation.x = Math.PI / 2;
  blank.position.set(0, 0, -1.8);
  g.add(blank);
  // 손잡이
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.72, 10), mat('#8a5a3a', { roughness: 0.9 }));
  grip.rotation.x = Math.PI / 2;
  grip.position.set(0, 0, 0.1);
  g.add(grip);
  // 릴
  const reelBody = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.07, 16), mat('#c9d4dd', { metalness: 0.7, roughness: 0.25 }));
  reelBody.rotation.z = Math.PI / 2;
  reelBody.position.set(0.03, -0.1, -0.32);
  g.add(reelBody);
  const spool = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.09, 14), mat('#3f4a58', { metalness: 0.6, roughness: 0.3 }));
  spool.rotation.z = Math.PI / 2;
  spool.position.set(-0.01, -0.1, -0.32);
  g.add(spool);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.011, 6, 12), mat('#d8dee6', { metalness: 0.8 }));
  handle.position.set(0.09, -0.1, -0.32);
  handle.rotation.y = Math.PI / 2;
  g.add(handle);
  // 가이드 링
  const tip = new THREE.Vector3();
  for (let i = 0; i < 5; i++) {
    const t = i / 4;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.032 - t * 0.017, 0.005, 6, 10), mat('#e8eef5', { metalness: 0.7, roughness: 0.3 }));
    ring.position.set(0, -0.02 - t * 0.015, -0.7 - t * 2.9);
    g.add(ring);
    if (i === 4) ring.getWorldPosition(tip);
  }
  g.userData.tipLocal = new THREE.Vector3(0, 0.0, -3.62);
  g.userData.spool = spool;
  return g;
}

/* ────────────────────────────── 찌 ────────────────────────────── */
function buildBobber() {
  const g = new THREE.Group();
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10, 0, TAU, 0, Math.PI / 2), basicMat(0xff4d4d));
  g.add(top);
  const bottom = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10, 0, TAU, Math.PI / 2, Math.PI / 2), basicMat(0xfdfdff));
  g.add(bottom);
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.28, 6), basicMat(0xffe066));
  stick.position.y = 0.2;
  g.add(stick);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), basicMat(0xffe066));
  tip.position.y = 0.34;
  g.add(tip);
  g.userData.tip = tip;
  return g;
}

/* ────────────────────────────── 메인 씬 ────────────────────────────── */
export class FishingScene {
  constructor(canvas, { quality = 'auto' } = {}) {
    this.canvas = canvas;
    this.quality = quality;
    this.clock = 0;
    this.spotId = null;
    this.envGroup = null;
    this.school = [];
    this.tmpV = new THREE.Vector3();
    this.bobberPos = new THREE.Vector3(0, 0, -14);
    this.bobberState = 'idle';   // idle | fly | water | bite | fight | gone
    this.flyT = 0;
    this.flyDur = 0.62;
    this.flyFrom = new THREE.Vector3();
    this.flyTo = new THREE.Vector3();
    this.tension = 0;
    this.biteTimer = 0;
    this.shakeAmt = 0;
    this.catchModel = null;
    this.catchT = 0;
    this.lookTarget = new THREE.Vector3(0, 0.4, -16);
    this.camBase = new THREE.Vector3(0, 2.05, 3.2);
    this.camFight = new THREE.Vector3(0, 1.55, 0.6);
    this.camT = 0;
    this.fovBase = this.isPhone() ? 62 : this.isTablet() ? 56 : 50;
    this.fovNow = this.fovBase;
    this.reduced = false;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x0a1826, 1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.maxDpr = this.isPhone() ? 2 : 2;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.maxDpr));

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(this.fovBase, 1, 0.1, 900);
    this.camera.position.copy(this.camBase);
    this.scene.add(this.camera);

    this.hemi = new THREE.HemisphereLight(0xcfe3f2, 0x2a3b46, 1.0);
    this.scene.add(this.hemi);
    this.dir = new THREE.DirectionalLight(0xffe3b0, 1.3);
    this.dir.position.set(-40, 70, -50);
    this.scene.add(this.dir);
    this.ambient = new THREE.AmbientLight(0xffffff, 0.25);
    this.scene.add(this.ambient);

    this.water = null;
    this.sky = null;
    this.sun = null;
    this.stars = null;
    this.clouds = null;
    this.birds = null;
    this.ripples = new Ripples(this.scene);
    this.splash = new Burst(this.scene, { count: 46, color: 0xd6f4ff, size: 0.13, life: 1.1, power: 1 });
    this.spark = new Burst(this.scene, { count: 90, color: 0xffe680, size: 0.16, life: 2.1, gravity: -0.6, spread: 1.5 });
    this.drifts = [];

    // 낚싯대 + 찌 + 줄
    this.rod = buildRodRig();
    this.rod.position.set(0.5, -0.5, -0.4);
    this.rod.rotation.set(0.1, -0.2, -0.1);
    this.rod.scale.setScalar(0.6);
    this.rodTip = new THREE.Object3D();
    this.rodTip.position.set(0, 0, -3.62);
    this.rod.add(this.rodTip);
    this.camera.add(this.rod);

    this.bobber = buildBobber();
    this.bobber.visible = false;
    this.scene.add(this.bobber);

    this.lineGeo = new THREE.BufferGeometry();
    this.linePositions = new Float32Array(24 * 3);
    this.lineGeo.setAttribute('position', new THREE.BufferAttribute(this.linePositions, 3));
    this.line = new THREE.Line(this.lineGeo, new THREE.LineBasicMaterial({
      color: 0xf2f8ff, transparent: true, opacity: 0.55,
    }));
    this.line.frustumCulled = false;
    this.line.visible = false;
    this.scene.add(this.line);

    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.onVisibility = null;
  }

  isPhone() { return Math.min(window.innerWidth, window.innerHeight) < 560; }
  isTablet() { return window.innerWidth >= 700 && Math.min(window.innerWidth, window.innerHeight) >= 560; }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.fovBase = this.isPhone() ? 66 : this.isTablet() ? 58 : 52;
    this.camera.updateProjectionMatrix();
  }

  /* ── 낚시터 구성 ── */
  setSpot(spotId) {
    const spot = spotOf(spotId);
    if (this.spotId === spotId) return;
    this.spotId = spotId;
    const theme = spot.theme;

    if (this.envGroup) {
      this.scene.remove(this.envGroup);
      this.disposeGroup(this.envGroup);
      this.envGroup = null;
    }
    if (this.water) { this.scene.remove(this.water); this.water.geometry.dispose(); this.water.material.dispose(); }
    if (this.sky) { this.scene.remove(this.sky); this.sky.geometry.dispose(); this.sky.material.dispose(); }
    if (this.sun) { this.scene.remove(this.sun); }
    if (this.stars) { this.scene.remove(this.stars); }
    if (this.clouds) { this.scene.remove(this.clouds); }
    if (this.birds) { this.scene.remove(this.birds); }
    for (const d of this.drifts) this.scene.remove(d.points);
    this.drifts = [];
    for (const s of this.school) { this.scene.remove(s.group); }
    this.school = [];

    const env = new THREE.Group();
    if (spotId === 'lake') env.add(buildLakeScenery());
    else if (spotId === 'reef') env.add(buildReefScenery());
    else if (spotId === 'deep') env.add(buildNightSeascape());
    else env.add(buildAbyssScenery());
    if (theme.platform === 'pier') {
      env.add(buildPier());
      this.camBase.set(0, 2.05, 3.2);
    } else {
      const boat = buildBoat(theme.night, spotId === 'abyss');
      boat.scale.setScalar(0.55);
      boat.position.set(0, 0, 1.95);
      env.add(boat);
      this.camBase.set(0, 2.1, 3.2);
    }
    this.envGroup = env;
    this.scene.add(env);

    this.water = makeWater(theme);
    this.scene.add(this.water);

    this.sky = buildSkyDome(theme);
    this.scene.add(this.sky);
    this.sun = buildSun(theme);
    this.scene.add(this.sun);
    if (theme.night) { this.stars = buildStars(spotId === 'abyss' ? 900 : 700); this.scene.add(this.stars); }
    this.clouds = buildClouds(theme.night);
    this.scene.add(this.clouds);
    if (theme.birdCount > 0) { this.birds = buildBirds(theme.birdCount); this.scene.add(this.birds); }

    // 빛/안개
    this.scene.fog = new THREE.FogExp2(new THREE.Color(theme.fog), theme.fogDensity);
    this.renderer.setClearColor(new THREE.Color(theme.fog), 1);
    this.hemi.color.set(theme.ambient);
    this.hemi.groundColor.set(new THREE.Color(theme.night ? '#0a1220' : '#4a5b44'));
    this.hemi.intensity = theme.ambientI;
    this.dir.color.set(theme.dir);
    this.dir.intensity = theme.dirI;
    this.dir.position.set(...theme.dirPos);
    this.ambient.color.set(theme.ambient);
    this.ambient.intensity = theme.night ? 0.12 : 0.28;

    // 파티클
    if (theme.particles === 'mist') {
      this.drifts.push(new Drift(this.scene, { count: 90, color: 0xffffff, size: 0.55, range: 50, height: 4, speed: 0.06, opacity: 0.13 }));
    } else if (theme.particles === 'spray') {
      this.drifts.push(new Drift(this.scene, { count: 70, color: 0xd9fbff, size: 0.13, range: 34, height: 5, speed: 0.05, opacity: 0.5 }));
    } else if (theme.particles === 'embers') {
      this.drifts.push(new Drift(this.scene, { count: 90, color: 0xffc478, size: 0.16, range: 36, height: 7, speed: 0.35, opacity: 0.7 }));
    } else if (theme.particles === 'plankton') {
      this.drifts.push(new Drift(this.scene, { count: 170, color: 0xa77bff, size: 0.2, range: 46, height: 9, speed: 0.3, opacity: 0.75 }));
    }

    this.buildSchool(spot);
    this.bobber.visible = false;
    this.line.visible = false;
    this.bobberState = 'idle';
    this.hideCatch();
  }

  buildSchool(spot) {
    const ids = spot.fish;
    const n = spot.id === 'abyss' ? 3 : 7;
    for (let i = 0; i < n; i++) {
      const def = fishOf(ids[i % ids.length]);
      if (!def) continue;
      const model = buildFish(def, { silhouette: true });
      const s = spot.id === 'reef' ? 0.16 + (i % 3) * 0.03 : 0.14 + (i % 3) * 0.04;
      model.scale.setScalar(s);
      this.scene.add(model);
      this.school.push({
        group: model,
        def,
        r: 4 + (i * 3.1) % 14,
        y: -0.9 - (i % 4) * 0.5,
        speed: 0.13 + (i % 3) * 0.05,
        phase: i * 1.7,
        dir: i % 2 ? 1 : -1,
        zOff: -6 - (i * 5.3) % 18,
      });
    }
  }

  disposeGroup(g) {
    g.traverse((o) => {
      if (o.geometry && o.geometry.dispose) {
        if (o.geometry.userData && o.geometry.userData.shared) return;
        o.geometry.dispose();
      }
      if (o.material) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if (m.map && m.map.isCanvasTexture && !(m.map.userData && m.map.userData.shared)) m.map.dispose();
          m.dispose();
        }
      }
    });
  }

  /* ── 카메라 ── */
  setFightView(on) {
    this.fightView = on;
  }

  applyCamera(dt) {
    const bob = Math.sin(this.clock * 0.8) * 0.035;
    let camPos;
    if (this.fightView) {
      camPos = this.tmpV.copy(this.camFight);
      camPos.y += Math.sin(this.clock * 1.3) * 0.03;
    } else {
      camPos = this.tmpV.copy(this.camBase);
      camPos.y += bob;
      camPos.x += Math.sin(this.clock * 0.5) * 0.06;
    }
    this.camera.position.lerp(camPos, Math.min(1, dt * 2.2));
    // 챔질/입질 시 살짝 흔들림
    if (this.shakeAmt > 0.001) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeAmt;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeAmt;
      this.shakeAmt *= Math.pow(0.001, dt);
    }
    const look = this.bobber.visible ? this.bobberPos : this.lookTarget;
    const lx = look.x * 0.55;
    const ly = look.y * 0.6 + 0.55;
    const lz = Math.min(look.z, -2);
    this.camera.lookAt(lx, ly, lz);
    const fovTarget = this.fightView ? this.fovBase + 4 : this.fovBase;
    this.fovNow = lerp(this.fovNow, fovTarget, Math.min(1, dt * 2));
    if (Math.abs(this.camera.fov - this.fovNow) > 0.01) {
      this.camera.fov = this.fovNow;
      this.camera.updateProjectionMatrix();
    }
  }

  /* ── 찌 ── */
  cast(distance) {
    this.camera.updateMatrixWorld(true);
    const from = new THREE.Vector3();
    this.rodTip.getWorldPosition(from);
    const to = new THREE.Vector3((Math.random() - 0.5) * 1.6, 0.0, -distance);
    this.flyFrom.copy(from);
    this.flyTo.copy(to);
    this.flyT = 0;
    this.bobberState = 'fly';
    this.bobber.visible = true;
    this.line.visible = true;
    this.bobberPos.copy(from);
  }

  resetBobber() {
    this.bobberState = 'idle';
    this.bobber.visible = false;
    this.line.visible = false;
    this.tension = 0;
  }

  setPhase(phase) {
    this.phase = phase;
    if (phase === 'bite') {
      this.biteTimer = 0;
    }
  }

  getBobberPos() { return this.bobberPos; }

  /* ── 포획 연출 ── */
  showCatch(def, cm, rarity) {
    this.hideCatch();
    const model = buildFish(def);
    const s = fishShowcaseScale(def, cm);
    model.scale.setScalar(s);
    const dist = this.bobberPos.z ? Math.abs(this.bobberPos.z) * 0.26 + 2.8 : 6;
    model.position.set(0, 1.0, -dist);
    this.catchBaseY = 1.0;
    this.catchTopY = 2.2 + s * 0.28;
    this.scene.add(model);
    this.catchModel = model;
    this.catchT = 0;
    this.catchRise = 0;
    if (rarity) {
      const colors = { common: 0xdfeaff, rare: 0x7fc4ff, epic: 0xc79bff, legendary: 0xffd166, mythic: 0xff7b96 };
      this.spark.fire(model.position.x, model.position.y + 1.5, model.position.z, { color: colors[rarity] || 0xffe680, power: 1.4 });
      this.splash.fire(model.position.x, 0.1, model.position.z, { color: colors[rarity] || 0xd6f4ff, power: 1.5 });
    }
  }

  hideCatch() {
    if (this.catchModel) {
      this.scene.remove(this.catchModel);
      this.disposeGroup(this.catchModel);
      this.catchModel = null;
    }
  }

  /* ── 매 프레임 ── */
  update(dt, snap = {}) {
    this.clock += dt;
    const t = this.clock;
    if (this.water) this.water.material.uniforms.uTime.value = t;

    if (this.school) {
      for (const s of this.school) {
        s.phase += dt * s.speed * s.dir;
        const x = Math.cos(s.phase) * s.r;
        const z = s.zOff + Math.sin(s.phase) * s.r * 0.5;
        s.group.position.set(x, s.y + Math.sin(t * 0.7 + s.phase) * 0.15, z);
        s.group.rotation.y = Math.atan2(-Math.sin(s.phase) * s.dir, Math.cos(s.phase) * s.dir * 2) + Math.PI;
        s.group.rotation.z = Math.sin(t * 1.3 + s.phase) * 0.1;
        if (s.group.userData.update) s.group.userData.update(t * 1.6);
      }
    }
    if (this.clouds) {
      for (const c of this.clouds.children) {
        c.position.x += dt * (c.userData.drift || 0.3) * 0.6;
        if (c.position.x > 120) c.position.x = -120;
      }
    }
    if (this.birds && this.birds.userData.update) this.birds.userData.update(t);
    for (const d of this.drifts) d.update(dt, t);
    this.ripples.update(dt);
    this.splash.update(dt);
    this.spark.update(dt);
    if (this.stars) this.stars.rotation.y = t * 0.004;

    // 찌 움직임
    const phase = snap.phase || this.phase;
    if (this.bobberState === 'fly') {
      this.flyT += dt;
      const k = clamp(this.flyT / this.flyDur, 0, 1);
      const e = k * k * (3 - 2 * k);
      this.bobberPos.lerpVectors(this.flyFrom, this.flyTo, e);
      this.bobberPos.y = lerp(this.flyFrom.y, 0, e) + Math.sin(Math.PI * k) * 3.4;
      if (k >= 1) {
        this.bobberState = 'water';
        this.ripples.spawn(this.flyTo.x, this.flyTo.z, { size: 1.3 });
        this.splash.fire(this.flyTo.x, 0.05, this.flyTo.z, { power: 0.6 });
      }
    } else if (this.bobberState === 'water') {
      const bite = phase === 'bite';
      const fight = phase === 'fight';
      const tension = this.tension || 0;
      let y = 0.02 + Math.sin(t * 2.1) * 0.035;
      if (bite) y = -0.16 + Math.sin(t * 26) * 0.05;
      else if (fight) y = 0.02 + Math.sin(t * 9) * 0.05 - tension * 0.06;
      if (phase === 'wait' && Math.random() < dt * 0.55) this.ripples.spawn(this.bobberPos.x, this.bobberPos.z, { size: 0.35, life: 1.8 });
      this.bobberPos.set(this.flyTo.x + Math.sin(t * 0.4) * 0.06, y, this.flyTo.z + Math.cos(t * 0.33) * 0.06);
      if (bite) this.ripples.spawn(this.bobberPos.x, this.bobberPos.z, { size: 0.7, life: 1.0 });
      if (fight) {
        this.bobberPos.x += Math.sin(t * 14) * tension * 0.12;
        this.bobberPos.z += Math.cos(t * 11) * tension * 0.1;
      }
    }
    this.bobber.position.copy(this.bobberPos);
    if (this.bobber.visible) {
      const bob = this.bobberState === 'water' ? Math.sin(t * 3) * 0.06 : 0;
      this.bobber.rotation.z = bob;
    }

    // 낚싯대 각도
    if (this.rod) {
      const fighting = phase === 'fight';
      const targetRotX = fighting ? 0.05 + this.tension * 0.12 : phase === 'charge' ? -0.15 : 0.12;
      this.rod.rotation.x = lerp(this.rod.rotation.x, targetRotX, Math.min(1, dt * 4));
      if (this.rod.userData.spool && phase === 'fight') this.rod.userData.spool.rotation.x += dt * 8;
      if (phase === 'bite') this.rod.rotation.x = lerp(this.rod.rotation.x, -0.3, Math.min(1, dt * 9));
    }

    // 낚싯줄
    if (this.line.visible) {
      this.updateLine(phase);
    }

    // 포획 물고기 연출
    if (this.catchModel) {
      this.catchT += dt;
      const k = Math.min(1, this.catchT / 0.8);
      const ease = 1 - Math.pow(1 - k, 3);
      this.catchModel.position.y = lerp(0.3, this.catchTopY, ease) + Math.sin(this.catchT * 2.4) * 0.16;
      this.catchModel.rotation.y = this.catchT * 0.9;
      this.catchModel.rotation.z = Math.sin(this.catchT * 1.6) * 0.14;
      if (this.catchModel.userData.update) this.catchModel.userData.update(this.catchT * 2.2);
    }

    this.applyCamera(dt);
  }

  updateLine(phase) {
    const start = new THREE.Vector3();
    if (this.rodTip) this.rodTip.getWorldPosition(start);
    const end = this.bobberPos;
    const sagBase = phase === 'fight' ? 0.5 - this.tension * 0.42 : 1.1;
    const n = 24;
    for (let i = 0; i < n; i++) {
      const k = i / (n - 1);
      const x = lerp(start.x, end.x, k);
      const z = lerp(start.z, end.z, k);
      const sag = Math.sin(Math.PI * k) * sagBase;
      const jitter = phase === 'fight' ? Math.sin(this.clock * 30 + i) * this.tension * 0.06 : 0;
      const y = lerp(start.y, end.y, k) - sag + jitter;
      this.linePositions[i * 3] = x;
      this.linePositions[i * 3 + 1] = y;
      this.linePositions[i * 3 + 2] = z;
    }
    this.lineGeo.attributes.position.needsUpdate = true;
  }

  setTension(t) { this.tension = t; }

  splashAt(x, z, power = 1) {
    this.splash.fire(x, 0.1, z, { power });
    this.ripples.spawn(x, z, { size: 1.1, life: 1.3 });
  }

  shake(v) { this.shakeAmt = Math.max(this.shakeAmt, v); }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
