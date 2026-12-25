// 🏝️ 낚시의 섬 — 앱 진입점: 오픈월드·1인칭·차·보트·낚시·상점·아쿠아리움·같이하기
import * as THREE from '../vendor/three.module.js';
import {
  SHOPS, SHOP_BY_ID, POIS, POI_BY_ID, BIOMES, CARS, BOATS, BOAT_BY_ID, FEEDS, BAITS,
  AQUARIUM, TUNING, PART_SLOTS, partOf, affinityScore, fishOf, formatGold,
  FOSSILS, PREHISTORIC, PREHISTORIC_TANK, FOSSIL_BY_ID, prehistoricOf, aquariumLevelDef,
  REALM2, REALM2_POIS, PORTAL_PARTS, PORTAL_PART_BY_ID, PORTAL_NEED, POIS_OF_REALM,
  REALM3, REALM3_POIS, REALM3_SHOPS, SHOP3_BY_ID,
  REALM4, REALM4_POIS, REALM4_SHOPS, SHOP4_BY_ID, PORTAL4_PARTS, PORTAL4_PART_BY_ID, PORTAL4_NEED,
  TRAPS, TRAP_BY_ID, trapOf, DINOSAURS, DINOSAUR_BY_ID, dinosaurOf, DINO_FARM, isFlyerDino, ISLAND_FARM,
} from './config.js';
import {
  loadSave, writeSave, clearSave, defaultSave, PHASE, FishingSession,
  updateAquarium, collectAquarium, feedAquarium, addToAquarium, removeFromAquarium,
  buyPart, equipPart, buyBait, selectBait, buyFeed, buyBoat, ownsBoat, baitCount,
  sellFromBag, sellAll, addCatch, travelToPOI, visitPOI, aquariumRate, codexProgress,
  aquariumLevel, aquariumMaxSlots, aquariumNextLevel, upgradeAquarium,
  reviveFossil, buyPrehistoric, addToPrehistoricTank, removeFromPrehistoricTank,
  updatePrehistoricTank, collectPrehistoricTank, feedPrehistoricTank, prehistoricTankRate,
  fossilCount, totalFossils, portalProgress, portalUnlocked, travelToRealm,
  portal4Progress, portal4Unlocked, portal4OwnedCount,
  buyTrap, equipTrap, consumeTrap, trapCount, ownedTrapCount,
  DINO_RIDE_MIN_CM, isDinoRideable, dinoRideable, rideableDinos,
  resolveDinoTrap, addDinoToFarm, removeDinoFromFarm, feedDinoFarm, updateDinoFarm, dinoFarmFull,
} from './sim.js';
import {
  buildWorld, heightAt, groundHeightAt, fishingBiomeAt, placeNameAt,
  createTankFishManager, createPrehistoricFishManager, isWater, waterDepth, WORLD_SIZE,
  defaultBiomeForRealm,
} from './world.js';
import { Player } from './player.js';
import { Vehicle } from './vehicles.js';
import { Net, MemoryHub } from './net.js';
import { UI } from './ui.js';
import { Sfx } from './audio.js';
import { buildFossil, buildHeldCreature, isDinoDef, buildDino } from './models.js';
import { buildAvatar, buildNameTag, buildCar, buildBoatModel, buildRodProp, poseAvatar, buildFirstPersonBody, buildPortalPart } from './props.js';
import { RodView, makeLine, updateLine, buildBobberView, rodColorOf, rodStyleOf } from './rod.js';
import { FishHoldView } from './hold.js';
import { VFX } from './vfx.js';
import { skyEnvironmentTexture, setMaxAnisotropy } from './textures.js';
import { realm2IsLava, R2_HALF } from './realm2.js';
import { R3_HALF, R3_FARM, R3_FENCE_R, realm3CanSpawnAt, R3_WILD_MAX, R3_WILD_MIN_GAP, R3_WILD_SPAWN_MIN, R3_WILD_SPAWN_MAX, R3_WILD_DESPAWN } from './realm3.js';
import { R4_HALF } from './realm4.js';

const nowMs = () => Date.now();
const logger = console;
const bootErrors = [];
if (typeof window !== 'undefined') {
  window.addEventListener('error', (e) => bootErrors.push(String((e && e.message) || 'error')));
  window.addEventListener('unhandledrejection', (e) => bootErrors.push('rejection: ' + String((e && e.reason && e.reason.message) || (e && e.reason) || 'unknown')));
}
const HALF = WORLD_SIZE / 2;
const isTouch = typeof window !== 'undefined' && ('ontouchstart' in window || (navigator.maxTouchPoints || 0) > 0);

/* ────────────────────────────── 상태 ────────────────────────────── */
let save = loadSave(typeof localStorage !== 'undefined' ? localStorage : null, nowMs());
save.lastSeenAt = nowMs();
if (!save.startedAt) save.startedAt = nowMs();
updateAquarium(save, nowMs());
// QA: ?quality=medium|high 로 이번 실행의 화질만 바꿔 볼 수 있다 (저장값은 그대로)
if (typeof location !== 'undefined') {
  const qParam = new URLSearchParams(location.search).get('quality');
  if (qParam === 'medium' || qParam === 'high') save.settings.quality = qParam;
}

const ui = new UI(handlers());
const sfx = new Sfx();
let scene = null, camera = null, renderer = null, world = null;
let player = null;
let mode = 'foot';
let session = null;
let lastPhase = null;
let catchOpen = false;
let audioReady = false;
let resetArm = 0;
let saveTimer = 0;
let statusTimer = 0;
let minimapTimer = 0;
let aquaTimer = 0;
let near = null;
let paused = false;
let lastTs = 0;
let frameCount = 0;

let car = null;
let realm4Car = null;       // 새 3세계(천공 마을)에 세워 둔 성운 탐사차
let mount = null;           // 탄 공룡 { def, cm, source, index, model, seatY, seatZ, yaw, radius, walk, run, speed }
const boats = new Map();
let riding = null;          // Vehicle | null
let rideAlong = null;       // 친구 보트 동승 — { pid, nick, vehicle } | null (riding === vehicle, vehicle.remote === true)
const DECK_SEAT = { x: 0, y: 0.52, z: 1.15 };   // 보트 모델 기준 동승석 자리 (운전석 뒤·콘솔 앞)
let rideDeckStep = 0;       // 동승자 좌석 미세 흔들림
let cameraOrbit = 0;
let bobber = null;
let bobberState = 'off';    // off | cast | wait | bite | fight | land
let bobberFrom = new THREE.Vector3();
let bobberTarget = new THREE.Vector3();
let fishShow = null;
let fossilShow = null;
let portalShow = null;
let ripple = null;
let tankMgr = null;
let tankLastSig = '';
let preTankMgr = null;
let preTankSig = '';
let viewMode = 'fp';        // fp = 1인칭 · tp = 3인칭
let avatar = null;          // 3인칭·탑승·1인칭 몸통에 쓰는 내 캐릭터
let avatarRod = null;
let avatarFish = null;
let fpsBody = null;         // 1인칭 시점에서 내려다볼 때 보이는 몸
let net = null;
let netFactory = null;
let partyStatus = '';
let rod = null;
let vfx = null;
let hold = null;
let heldFish = null;
let dbgFish = null;
// 체력(용암 피해) · 덫 · 3세계 공룡 스폰 상태
const MAX_HP = 100;
let hp = MAX_HP;
let lavaTick = 0;
let lavaSafeTimer = 0;
let dinoSpawnTimer = 0;
let dinoLastPos = null;   // 직전 프레임 플레이어 자리 — 순간이동(빠른 이동)을 알아채 야생 공룡을 새 자리 둘레에 다시 채운다
let trapHintTimer = 0;
// 운영자 모드('샘플보기') — 비행·이벤트·낚시 금지
const OP_CODE = '샘플보기 피클 낚시';
const OP_CODE_KEY = '샘플보기피클낚시';
// 문구 비교용 정규화 — 따옴표·괄호·모든 공백(줄바꿈·탭·전각 공백·보이지 않는 문자)을 지운다.
// '샘플보기 피클 낚시' / '샘플보기피클낚시' / '"샘플보기 피클 낚시"' 를 모두 같은 문구로 본다.
function normalizeSampleCode(raw) {
  return String(raw == null ? '' : raw)
    .normalize('NFKC')
    .replace(/[\s\u00a0\u2000-\u200d\u2028\u2029\u202f\u205f\u3000\ufeff]/g, '')
    .replace(/["'`^´‘’‚‛“”„‟«»「」『』【】\[\](){}<>〈〉《》]/g, '')
    .toLowerCase();
}
const OP_EVENTS = [
  { id: 'luck', name: '🌟 전설/신화 확률 UP', dur: 120000, toast: '🌟 전설/신화 확률 UP 이벤트 발동!' },
  { id: 'fossil', name: '🦴 화석 확률 UP', dur: 120000, toast: '🦴 화석 확률 UP 이벤트 발동!' },
  { id: 'gold', name: '💰 골드 2배 이벤트', dur: 180000, toast: '💰 골드 2배 이벤트 발동!' },
  { id: 'fever', name: '⛈️ 폭풍/황금 물고기 피버', dur: 90000, toast: '⛈️ 폭풍/황금 물고기 피버 발동!' },
  { id: 'rush', name: '⛏️ 화석 발굴 러시', dur: 120000, toast: '⛏️ 화석 발굴 러시 발동! 화석 확률이 6배로 치솟아요!' },
  { id: 'portal', name: '🌀 차원 포탈 광풍', dur: 150000, toast: '🌀 차원 포탈 광풍 발동! 포탈 부품 확률이 3배로 올라요!' },
  { id: 'giant', name: '🐋 거대화 대풍년', dur: 150000, toast: '🐋 거대화 대풍년 발동! 대어가 훨씬 크고 무겁게 올라와요!' },
  { id: 'legend', name: '🐉 전설 출몰', dur: 120000, toast: '🐉 전설 출몰 이벤트 발동! 전설·신화 어종이 몰려옵니다!' },
  { id: 'dino', name: '🦖 공룡 대이동', dur: 180000, toast: '🦖 공룡 대이동 발동! 희귀 공룡이 몰려오고 덫 성공률이 올라요!' },
  { id: 'fastbite', name: '⚡ 초고속 입질', dur: 120000, toast: '⚡ 초고속 입질 발동! 입질 대기가 확 줄어듭니다!' },
];
const op = { active: false, buffs: Object.fromEntries(OP_EVENTS.map((e) => [e.id, 0])) };
// 다른 플레이어(운영자)가 켠 이벤트 — pid별 { exp: { luck: 만료시각… }, nick, at }
// state.opEv 로 계속 동기화되고, op-event 로 켜고 끄는 순간을 즉시 알린다.
const remoteOps = new Map();
const OP_EV_MAX_MS = 30 * 60 * 1000;
let opTouchUp = false, opTouchDown = false, opSpaceHeld = false;
let sampleError = '';
let opUiTimer = 0;
const remotes = new Map();
// 매 프레임 쓰는 임시 벡터 (GC 부담을 줄인다)
const _tmpWake = new THREE.Vector3();
const _tmpBow = new THREE.Vector3();
const _tmpEx = new THREE.Vector3();
const _tmpCam = new THREE.Vector3();
let shadowFrame = 0;

const input = { moveX: 0, moveY: 0, lookX: 0, lookY: 0, jump: false, run: false, pedal: 0 };
const keys = new Set();
const joy = { active: false, id: null, x: 0, y: 0, cx: 0, cy: 0 };
let look = { active: false, id: null, x: 0, y: 0 };

const canvas = document.querySelector('#scene');

/* ────────────────────────────── 시작 ────────────────────────────── */
async function boot() {
  ui.setGold(save.gold);
  ui.setBagCount(save.bag.length);
  ui.setSound(save.settings.sound !== false);
  ui.setPhase(PHASE.IDLE);
  if (isTouch) document.body.classList.add('touch');

  ui.setLoading(8, '섬의 지형을 만드는 중…');
  await tick();
  try {
    // 화질 최우선: 터치 기기에서도 MSAA 안티앨리어싱을 켜서 계단 현상을 없앤다
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
    // 기기 최대 이방성 필터링(보통 8~16)을 모든 텍스처에 적용한다
    try { setMaxAnisotropy(renderer.capabilities.getMaxAnisotropy()); } catch (e) { /* noop */ }
    renderer.setPixelRatio(pixelRatioFor(save.settings.quality));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.enabled = save.settings.quality !== 'medium';
    renderer.shadowMap.type = shadowTypeFor();
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.1, 1100);
    scene.add(camera);   // 1인칭 낚싯대가 카메라 자식으로 렌더된다
  } catch (e) {
    logger.error('3D 초기화 실패', e);
    ui.setLoading(100, '3D를 시작할 수 없어요. 다른 브라우저로 열어 주세요.');
    return;
  }

  ui.setLoading(24, '바다와 숲을 심는 중…');
  await tick();
  world = buildWorld(scene, { quality: save.settings.quality });
  renderer.shadowMap.enabled = save.settings.quality !== 'medium';
  renderer.shadowMap.type = shadowTypeFor();
  // 하늘 환경 반사 (금속·유리·물빛이 훨씬 자연스러워진다)
  try {
    const envTex = skyEnvironmentTexture();
    if (envTex) {
      const pmrem = new THREE.PMREMGenerator(renderer);
      scene.environment = pmrem.fromEquirectangular(envTex).texture;
      scene.environmentIntensity = 0.55;
      pmrem.dispose();
    }
  } catch (e) { logger.warn('환경맵 생략', e); }
  vfx = new VFX(scene, { isMobile: isTouch });

  // 저장된 세계(1세계 / 2세계 / 선사시대 / 새 3세계)에 맞춰 지형을 먼저 갈아 둔다 — 플레이어를 세우기 전에
  if (save.realm === 'realm4' && save.realm4Seen && portal4Unlocked(save)) world.setRealm('realm4');
  else if (save.realm === 'realm3' && save.realm3Seen && portalUnlocked(save)) world.setRealm('realm3');
  else if (save.realm === 'realm2' && portalUnlocked(save)) world.setRealm('realm2');
  else { save.realm = 'island'; world.setRealm('island'); }
  if (world.setPortalActive) world.setPortalActive(portalUnlocked(save));
  if (world.realm3 && world.realm3.onTrap === null) world.realm3.onTrap = handleTrapTrigger;

  ui.setLoading(52, '플레이어를 세우는 중…');
  player = new Player({ x: save.pos.x, z: save.pos.z, yaw: save.pos.yaw });
  cullSpawn();

  // 탱크 물고기
  tankMgr = createTankFishManager(world.tank);
  tankMgr.sync(save.aquarium.fish);
  world.tank.inner.userData.update = (t) => tankMgr.update(t, tankDt);
  if (world.setTankLevel) world.setTankLevel(save.aquarium.level || 1);

  // 선사시대 수조 (거대 전시관)
  if (world.preTank) {
    preTankMgr = createPrehistoricFishManager(world.preTank);
    preTankMgr.sync(save.prehistoricTank.fish);
    world.preTank.inner.userData.update = (t) => preTankMgr.update(t, tankDt);
  }

  // 내 캐릭터 (3인칭·탑승·1인칭 몸통)
  avatar = buildAvatar({ shirt: '#2f6d86', pants: '#37414d', hat: '#d8b56a' });
  avatar.visible = false;
  scene.add(avatar);
  avatarRod = buildRodProp({ color: rodColorOf(save.equipped.rod) });
  avatarRod.position.set(0.16, 0.02, 0.05);
  avatarRod.rotation.set(0.2, 0, 0.2);
  avatarRod.visible = false;
  if (avatar.userData.arms && avatar.userData.arms[1]) avatar.userData.arms[1].add(avatarRod);
  avatarFish = new THREE.Group();
  avatarFish.position.set(0, 1.12, 0.34);
  avatarFish.visible = false;
  avatar.add(avatarFish);
  // 1인칭 몸통 — 아래를 내려다볼 때 가슴·다리·발이 보인다
  fpsBody = buildFirstPersonBody({ shirt: '#2f6d86', pants: '#37414d' });
  fpsBody.position.set(0, 0, 0);
  fpsBody.visible = false;
  camera.add(fpsBody);

  // 차·보트
  const carDef = CARS[0];
  car = new Vehicle({ kind: 'car', id: carDef.id, def: carDef, model: world.carGroup, x: world.carGroup.position.x, z: world.carGroup.position.z, yaw: Math.PI });
  if (world.realm4 && world.realm4.car) {
    realm4Car = new Vehicle({ kind: 'car', id: 'realm4car', def: { id: 'realm4car', name: '성운 탐사차', speed: 27, accel: 11 }, model: world.realm4.car, x: REALM4.car.x, z: REALM4.car.z, yaw: REALM4.car.yaw });
  }
  for (const b of BOATS) {
    const model = world.boatGroups[b.id];
    if (!model) continue;
    const v = new Vehicle({ kind: 'boat', id: b.id, def: b, model, x: model.position.x, z: model.position.z, yaw: model.rotation.y });
    boats.set(b.id, v);
    model.visible = ownsBoat(save, b.id);
  }

  buildBobber();
  buildRipple();
  rod = new RodView(camera, { isMobile: isTouch });
  rod.setEquipped(save.equipped);
  hold = new FishHoldView(camera);  const putBtn = document.getElementById('btn-hold-put');
  if (putBtn) putBtn.addEventListener('click', () => putAwayHeldFish());
  const rideOffBtn = document.getElementById('btn-ride-off');
  if (rideOffBtn) rideOffBtn.addEventListener('click', () => dismountDino());
  drawMinimap();
  ui.setPlace(placeNameAt(player.pos.x, player.pos.z), null, null, 0);

  ui.setLoading(78, '낚시 도구를 챙기는 중…');
  await tick();
  applyQuality(save.settings.quality || 'auto');
  bindInputs();
  ui.setTrapVisible(realmOf() === 'realm3');
  updateTrapHud();
  if (realmOf() === 'realm3') { ensureDinos(true); }
  syncFarm();   // 3세계·1세계 농장 모두 save.dinoFarm 목록과 맞춘다 (1세계는 가까이 오면 생성)
  requestAnimationFrame((ts) => { lastTs = ts; frame(ts); });

  setTimeout(() => {
    ui.setLoading(100, '준비 완료!');
    ui.finishLoading();
    const hint = save.stats.casts === 0
      ? '왼쪽 조이스틱으로 걸어 보세요 · 물가에서 🎣'
      : `${placeNameAt(player.pos.x, player.pos.z)}에 도착했어요`;
    setTimeout(() => ui.toast(hint, 'good'), 600);
  }, 650);

  document.addEventListener('pointerdown', initAudio, { once: true });
  document.addEventListener('keydown', initAudio, { once: true });

  const room = new URLSearchParams(location.search).get('room');
  if (room) setTimeout(() => { ui.toast(`초대 링크로 들어왔어요 — 🤝 같이하기에서 ${room} 참가를 눌러 주세요`, 'good'); }, 1200);
}

const tick = () => new Promise((r) => setTimeout(r, 24));
let tankDt = 1 / 60;

function cullSpawn() {
  if (player.canStandAt(player.pos.x, player.pos.z, world.colliders)) return;
  if (save.realm === 'realm4') player.teleport(REALM4.spawn.x, REALM4.spawn.z, REALM4.spawn.yaw);
  else if (save.realm === 'realm3') player.teleport(REALM3.spawn.x, REALM3.spawn.z, REALM3.spawn.yaw);
  else if (save.realm === 'realm2') player.teleport(REALM2.spawn.x, REALM2.spawn.z, REALM2.spawn.yaw);
  else player.teleport(SPAWN_X, SPAWN_Z, Math.PI);
}
const SPAWN_X = 30, SPAWN_Z = 52;

// 빠른 이동·세계 전환 착지 가드: 지형 높이 위에 세우고 충돌체·용암 밖으로 밀어낸다
function spotBlocked(px, pz) {
  if (Math.abs(px) > (WORLD_SIZE / 2 - 24) || Math.abs(pz) > (WORLD_SIZE / 2 - 24)) {
    if (realmOf() !== 'realm2' && realmOf() !== 'realm3' && realmOf() !== 'realm4') return true;
  }
  const h = groundHeightAt(px, pz);
  if (!Number.isFinite(h) || h < -1.15) return true;
  if (realmOf() === 'realm2' && realm2IsLava(px, pz)) return true;
  for (const c of world.colliders || []) {
    if (c.hw != null && c.hd != null) {
      const dx = px - c.x, dz = pz - c.z;
      const co = Math.cos(c.rot || 0), si = Math.sin(c.rot || 0);
      const lx = dx * co - dz * si, lz = dx * si + dz * co;
      if (Math.abs(lx) < c.hw + 0.9 && Math.abs(lz) < c.hd + 0.9) return true;
    } else if (Math.hypot(px - c.x, pz - c.z) < (c.r || 1) + 0.95) return true;
  }
  return false;
}
function safeSpotNear(x, z, yaw = 0) {
  if (!spotBlocked(x, z)) return { x, z, yaw };
  for (let r = 2; r <= 44; r += 1.6) {
    for (let k = 0; k < 20; k++) {
      const a = (k / 20) * Math.PI * 2 + r * 0.3;
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      if (!spotBlocked(px, pz)) return { x: +px.toFixed(2), z: +pz.toFixed(2), yaw };
    }
  }
  return { x, z, yaw };
}
function landAt(x, z, yaw = 0) {
  const p = safeSpotNear(x, z, yaw);
  player.teleport(p.x, p.z, p.yaw);
  const gy = groundHeightAt(p.x, p.z);
  if (Number.isFinite(gy) && player.pos.y < gy) { player.pos.y = gy; player.camY = gy + player.eyeHeight; }
  return p;
}

function pixelRatioFor(q) {
  const dpr = window.devicePixelRatio || 1;
  const cssPx = Math.max(1, window.innerWidth * window.innerHeight);
  // 보통 화질: 기기 픽셀 비율을 1.5배로 제한하고 픽셀 예산도 낮춰 부담을 줄인다.
  if (q === 'medium') {
    const wantM = Math.min(1.5, Math.max(1, dpr));
    return Math.max(1, Math.min(wantM, Math.sqrt(2400000 / cssPx)));
  }
  // 고화질(기본): 기기 픽셀 비율을 그대로 살리되 최소 2배, 아이폰처럼 작은 화면은 2.5배까지 슈퍼샘플링한다.
  // 아이패드(dpr 2)·아이폰(dpr 3)에서도 뿌옇거나 계단지지 않게.
  const want = Math.min(2.5, Math.max(2, dpr));
  // 큰 화면에서 슈퍼샘플링 비용이 과해지지 않도록 화면 픽셀 수 상한을 둔다.
  // 약 5.6M 픽셀 — 12.9인치 아이패드(1024×1366 @2.0)까지도 2.0배를 유지한다.
  return Math.max(1, Math.min(want, Math.sqrt(5600000 / cssPx)));
}

function shadowTypeFor() {
  // 부드러운 그림자(PCFSoft)를 기기와 관계없이 유지한다
  return THREE.PCFSoftShadowMap;
}

// 프레임이 느려지면 해상도를 스스로 낮춘다 (동적 해상도)
// 화질·선명도가 최우선인 '고화질' 모드에서는 끄고, '보통' 모드에서만 완만하게 작동한다.
let perfAcc = 0, perfFrames = 0, perfScale = 1;
function applyPixelRatio() {
  if (!renderer) return;
  const base = pixelRatioFor(save.settings.quality) * perfScale;
  renderer.setPixelRatio(Math.max(0.8, Math.min(2.5, base)));
}
function adaptResolution() {
  if (!renderer || !save || save.settings.quality !== 'medium') return;
  const now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
  if (!perfAcc) { perfAcc = now; perfFrames = 0; return; }
  perfFrames += 1;
  const span = now - perfAcc;
  if (span < 2.5) return;
  // 탭 전환 등으로 프레임이 오래 멈췄던 구간은 측정에서 제외한다
  if (span > 10) { perfAcc = now; perfFrames = 0; return; }
  const fps = perfFrames / span;
  perfAcc = now; perfFrames = 0;
  if (fps < 45 && perfScale > 0.75) { perfScale = Math.max(0.75, perfScale - 0.08); applyPixelRatio(); }
  else if (fps > 57 && perfScale < 1) { perfScale = Math.min(1, perfScale + 0.06); applyPixelRatio(); }
}

function applyQuality(q) {
  if (!renderer) return;
  perfScale = 1;
  perfAcc = 0;
  perfFrames = 0;
  applyPixelRatio();
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  // 보통 화질은 그림자 패스를 끔다가, 고화질로 돌리면 바로 다시 켜진다.
  const wantShadows = q !== 'medium';
  if (renderer.shadowMap.enabled !== wantShadows) {
    renderer.shadowMap.enabled = wantShadows;
    renderer.shadowMap.needsUpdate = true;
  }
  if (camera) { camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix(); }
}

/* ────────────────────────────── 저장 ────────────────────────────── */
function saveNow() {
  save.lastSeenAt = nowMs();
  writeSave(typeof localStorage !== 'undefined' ? localStorage : null, save);
  ui.setGold(save.gold);
  ui.setBagCount(save.bag.length);
}
function rememberPos() {
  if (mode !== 'foot' || !player) return;
  save.pos = { x: +player.pos.x.toFixed(2), z: +player.pos.z.toFixed(2), yaw: +player.yaw.toFixed(3) };
}

/* ────────────────────────────── 오디오 ────────────────────────────── */
function initAudio() {
  if (audioReady) return;
  audioReady = true;
  sfx.init();
  sfx.setEnabled(save.settings.sound !== false);
}
function vibrate(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* noop */ } }
// 입력 중인 칸(텍스트 상자·검색창 등)인지 — 이때는 스페이스·WASD 같은 게임 키를 가로채지 않는다.
function isTypingTarget(t) {
  if (!t) return false;
  const el = t.nodeType === 3 ? t.parentElement : t;
  if (!el || !el.tagName) return false;
  const tag = el.tagName.toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable) return true;
  return !!(el.closest && el.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""]'));
}

/* ────────────────────────────── 입력 ────────────────────────────── */
function bindInputs() {
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove, { passive: false });
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  window.addEventListener('keydown', (e) => {
    if (isTypingTarget(e.target) || e.isComposing) return; // 입력칸에서 글자를 칠 때는 게임 단축키를 먹지 않는다
    const k = e.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) {
      keys.add(k); e.preventDefault();
    }
    if (e.code === 'Space') { input.jump = true; opSpaceHeld = true; e.preventDefault(); }
    if (k === 'e') interact();
    if (k === 'f') { if (mode === 'fishing') actionDown(); else actionDown(); }
    if (k === 'c') vehicleToggle();
    if (k === 'v') toggleView();
    if (k === 'm') openNamed('map');
    if (k === 'b') openNamed('bag');
    if (k === 'j') openNamed('party');
    if (k === 'escape') { if (ui.isSheetOpen()) ui.closeSheet(true); else if (mode === 'fishing') exitFishing(); }
  });
  window.addEventListener('keyup', (e) => {
    const k = e.key.toLowerCase();
    if (isTypingTarget(e.target) || e.isComposing) return;
    keys.delete(k);
    if (e.code === 'Space') opSpaceHeld = false;
    if (k === 'f' && mode === 'fishing') actionUp();
  });
  window.addEventListener('blur', () => { keys.clear(); input.moveX = 0; input.moveY = 0; opSpaceHeld = false; opTouchUp = false; opTouchDown = false; });
  window.addEventListener('resize', () => applyQuality(save.settings.quality || 'auto'));
  document.addEventListener('visibilitychange', () => {
    paused = document.hidden;
    if (document.hidden) { rememberPos(); saveNow(); sfx.setReelLoop(false); }
    else lastTs = 0;
  });
  window.addEventListener('pagehide', () => { rememberPos(); saveNow(); });

  // iOS/iPadOS Safari: 두 번 탭(더블 탭) 확대·축소와 핀치 확대를 막는다.
  // 버튼·입력창·시트 스크롤은 그대로 눌리도록, 게임 화면(캔버스·배경) 더블탭만 막는다.
  let lastTapAt = 0;
  let lastTapPos = null;
  const interactiveTap = (target) => !!(target && target.closest
    && target.closest('button, a, input, textarea, select, label, .btn, .icon-btn, [data-act], #joystick, #pedals, .sheet-body, #sheet-body'));
  document.addEventListener('touchend', (e) => {
    const target = e.target;
    const touch = (e.changedTouches && e.changedTouches[0]) || null;
    const now = Date.now();
    const near = !lastTapPos || !touch || (Math.abs(touch.clientX - lastTapPos.x) < 46 && Math.abs(touch.clientY - lastTapPos.y) < 46);
    const isDouble = now - lastTapAt < 330 && near;
    if (isDouble && !interactiveTap(target) && e.cancelable) e.preventDefault();
    lastTapAt = now;
    lastTapPos = touch ? { x: touch.clientX, y: touch.clientY } : null;
  }, { passive: false });
  // Safari 핀치(제스처) 확대·축소
  document.addEventListener('gesturestart', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
  document.addEventListener('gesturechange', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
  document.addEventListener('gestureend', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
  // 두 손가락 멀티터치 중 브라우저 페이지 자체의 핀치 줌 방지.
  // 조이스틱 + 시점 회전처럼 게임에서 쓰는 동시 터치는 pointer 이벤트로 처리되므로 영향받지 않는다.
  document.addEventListener('touchmove', (e) => {
    if (e.touches && e.touches.length > 1 && e.cancelable) e.preventDefault();
  }, { passive: false });
  document.addEventListener('dblclick', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
}

function onPointerDown(e) {
  if (ui.isSheetOpen() || catchOpen) return;
  initAudio();
  const w = window.innerWidth, h = window.innerHeight;
  const leftZone = e.pointerType === 'touch' && e.clientX < Math.min(w * 0.46, 260) && e.clientY > h * 0.38;
  if (leftZone && mode !== 'fishing') {
    joy.active = true; joy.id = e.pointerId;
    const rect = ui.el.joystick.getBoundingClientRect();
    joy.cx = rect.left + rect.width / 2;
    joy.cy = rect.top + rect.height / 2;
    updateJoystick(e.clientX, e.clientY);
  } else {
    look.active = true; look.id = e.pointerId;
    look.x = e.clientX; look.y = e.clientY;
  }
}
function onPointerMove(e) {
  if (joy.active && e.pointerId === joy.id) { updateJoystick(e.clientX, e.clientY); e.preventDefault(); return; }
  if (look.active && e.pointerId === look.id) {
    const dx = e.clientX - look.x, dy = e.clientY - look.y;
    look.x = e.clientX; look.y = e.clientY;
    if (mode === 'car' || mode === 'boat') {
      // 친구 보트 동승 중 1인칭이면 드래그로 둘러본다 (운전자가 아니면 조향 대신 시점 회전)
      if (!(riding && riding.remote && viewMode === 'fp')) cameraOrbit -= dx * 0.0032;
      else { input.lookX += dx; input.lookY += dy; }
    }
    else { input.lookX += dx; input.lookY += dy; }
    e.preventDefault();
  }
}
function onPointerUp(e) {
  if (joy.active && e.pointerId === joy.id) {
    joy.active = false; joy.id = null; joy.x = 0; joy.y = 0;
    ui.el.stick.style.transform = 'translate(0px, 0px)';
    return;
  }
  if (look.active && e.pointerId === look.id) { look.active = false; look.id = null; }
}
function updateJoystick(cx, cy) {
  const max = 46;
  let dx = cx - joy.cx, dy = cy - joy.cy;
  const d = Math.hypot(dx, dy);
  if (d > max) { dx = (dx / d) * max; dy = (dy / d) * max; }
  joy.x = dx / max; joy.y = -dy / max;
  ui.el.stick.style.transform = `translate(${dx}px, ${dy}px)`;
}

function axis() {
  let mx = joy.x, my = joy.y;
  if (keys.has('a') || keys.has('arrowleft')) mx -= 1;
  if (keys.has('d') || keys.has('arrowright')) mx += 1;
  if (keys.has('w') || keys.has('arrowup')) my += 1;
  if (keys.has('s') || keys.has('arrowdown')) my -= 1;
  return { mx: Math.max(-1, Math.min(1, mx)), my: Math.max(-1, Math.min(1, my)) };
}

/* ────────────────────────────── 핸들러 ────────────────────────────── */
function handlers() {
  return {
    onActionDown: actionDown,
    onActionUp: actionUp,
    onInteract: interact,
    onVehicle: vehicleToggle,
    onJump: () => { input.jump = true; },
    onPedal: (v) => { input.pedal = v; },
    onOpen: openNamed,
    onToggleSound: toggleSound,
    onCatch: handleCatchChoice,
    onPutAway: putAwayHeldFish,
    onView: toggleView,
    onSheetClosed: () => { saveNow(); },
    onAction: handleAction,
    onTrap: () => { placeTrap(); },
    onOperatorEvent: (id) => triggerOperatorEvent(id),
    onOperatorFly: (dir, pressed) => { if (dir > 0) opTouchUp = !!pressed; else opTouchDown = !!pressed; },
  };
}

function openNamed(name) {
  initAudio(); sfx.click();
  if (name === 'bag') { ui.renderBag(ctx()); return; }
  if (name === 'codex') { ui.renderCodex(ctx()); return; }
  if (name === 'map') { ui.renderMap(ctx()); return; }
  if (name === 'party') { ui.renderParty(partyCtx()); return; }
  if (name === 'menu') { ui.renderMenu(ctx()); return; }
}

function ctx() {
  const biome = currentBiome();
  const realm = realmOf();
  return {
    save, biome: biome ? biome.id : defaultBiomeForRealm(), world, player, ui,
    realm, portal: portalProgress(save), portal4: portal4Progress(save), pois: POIS_OF_REALM(realm),
    drawMap: drawFullMap,
    operator: operatorInfo(),
    sampleError,
  };
}
function partyCtx() {
  return {
    ...ctx(),
    net: {
      active: !!(net && net.active), code: net ? net.roomCode : '', role: net ? net.role : '',
      public: !!(net && net.public), link: net && net.active && !net.public ? inviteLinkFor(net.roomCode) : '',
      status: partyStatus, players: net ? [...net.peers.values()].map((p) => ({ nick: p.nick, pid: p.pid })) : [],
    },
  };
}

function toggleSound() {
  initAudio();
  save.settings.sound = !(save.settings.sound !== false);
  sfx.setEnabled(save.settings.sound);
  if (!save.settings.sound) sfx.stopAmbient();
  else if (mode === 'fishing' && session) sfx.ambient(session.biome.id);
  ui.setSound(save.settings.sound);
  ui.toast(save.settings.sound ? '소리 켬 🔊' : '소리 끔 🔇');
  saveNow();
  if (ui.sheetKind === 'menu') ui.renderMenu(ctx());
}

/* ────────────────────────────── 낚시 ────────────────────────────── */
function currentBiome() {
  if (mode === 'fishing' && session) return session.biome;
  if (mode === 'boat' && riding) {
    const fx = Math.sin(riding.yaw), fz = Math.cos(riding.yaw);
    for (let d = 2; d <= 40; d += 3) {
      const b = fishingBiomeAt(riding.pos.x + fx * d, riding.pos.z + fz * d);
      if (b) return BIOMES[b];
    }
    return null;
  }
  if (!player) return null;
  const p = player.pos;
  const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
  for (let d = 3; d <= 26; d += 3) {
    const b = fishingBiomeAt(p.x + fx * d, p.z + fz * d);
    if (b) return BIOMES[b];
  }
  // 주변 물 탐색
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    for (let d = 4; d <= 22; d += 3) {
      const b = fishingBiomeAt(p.x + Math.cos(a) * d, p.z + Math.sin(a) * d);
      if (b) return BIOMES[b];
    }
  }
  return null;
}

function canFishHere() {
  if (mode === 'boat') return true;
  if (!player) return false;
  return player.nearWater(16);
}

function actionDown() {
  if (ui.isSheetOpen() || catchOpen) return;
  initAudio();
  if (op.active) { ui.toast('운영자 모드에서는 낚시를 할 수 없습니다', 'warn'); return; }
  if (mode === 'dino') { ui.toast('공룡을 탄 채로는 낚시할 수 없어요 — 내리기 버튼으로 내린 뒤 낚시하세요', 'warn'); return; }
  if (hold && hold.holding) putAwayHeldFish();
  if (mode === 'foot' || mode === 'boat') {
    if (!canFishHere()) { ui.toast('물가에 가까이 가야 낚시할 수 있어요', 'warn'); sfx.click(); return; }
    enterFishing();
    session.startCharge();
    sfx.click();
    return;
  }
  if (mode !== 'fishing' || !session) return;
  const ph = session.phase;
  if (ph === PHASE.IDLE) { if (!canFishHere()) { ui.toast('여기에는 물이 없어요', 'warn'); return; } session.startCharge(); sfx.click(); }
  else if (ph === PHASE.BITE) {
    const r = session.hook();
    if (r && r.ok) { sfx.hook(); sceneShake(0.07); vibrate(25); sfx.setReelLoop(true); session.setReel(true); }
  } else if (ph === PHASE.FIGHT) { session.setReel(true); }
  else if (ph === PHASE.LAND || ph === PHASE.LOST) { session.resetToIdle(); ui.setPhase(PHASE.IDLE); }
}

function actionUp() {
  if (ui.isSheetOpen() || catchOpen) return;
  if (mode !== 'fishing' || !session) return;
  const ph = session.phase;
  if (ph === PHASE.CHARGE) releaseCast();
  else if (ph === PHASE.FIGHT) { session.setReel(false); sfx.setReelLoop(false); }
}

function enterFishing() {
  if (op.active) { ui.toast('운영자 모드에서는 낚시를 할 수 없습니다', 'warn'); return; }
  if (mode === 'dino' && mount) dismountDino(true);
  if (hold && hold.holding) putAwayHeldFish();
  const fromBoat = mode === 'boat' && riding && riding.kind === 'boat';
  if (!fromBoat) riding = null;
  else {
    player.pos.x = riding.pos.x; player.pos.z = riding.pos.z; player.pos.y = riding.pos.y + 0.2;
    player.camY = riding.pos.y + 1.6;
    player.yaw = riding.yaw + Math.PI;
    player.pitch = -0.05;
  }
  mode = 'fishing';
  session = new FishingSession({ save, biome: currentBiome() ? currentBiome().id : defaultBiomeForRealm(), now: nowMs, opLuck: opLuck(), opFossil: opFossil(), opGold: opGold(), opPortal: opPortal(), opGiant: opGiant(), opFast: opFast() });
  lastPhase = null;
  ui.setMode('fishing');
  ui.setPhase(PHASE.IDLE);
  ui.setPrompt(null);
  if (save.settings.sound !== false && audioReady) sfx.ambient(session.biome.id);
  input.moveX = 0; input.moveY = 0;
}

function exitFishing() {
  if (mode !== 'fishing') return;
  if (hold && hold.holding) putAwayHeldFish();
  if (session && (session.phase === PHASE.WAIT || session.phase === PHASE.BITE)) session.retrieve();
  session = null;
  const backToBoat = riding && riding.kind === 'boat';
  mode = backToBoat ? 'boat' : 'foot';
  if (!backToBoat) riding = null;
  ui.setMode(mode);
  ui.setPhase(PHASE.IDLE);
  resetBobber();
  sfx.setReelLoop(false);
  sfx.stopAmbient();
  rememberPos();
}

function castLanding(maxDist) {
  const isBoat = riding && riding.kind === 'boat';
  const ox = isBoat ? riding.pos.x : player.pos.x;
  const oz = isBoat ? riding.pos.z : player.pos.z;
  const fx = isBoat ? Math.sin(riding.yaw) : -Math.sin(player.yaw);
  const fz = isBoat ? Math.cos(riding.yaw) : -Math.cos(player.yaw);
  let best = null;
  for (let d = 5; d <= maxDist; d += 1.5) {
    const x = ox + fx * d, z = oz + fz * d;
    if (isWater(x, z) || waterDepth(x, z) > 0.2) {
      best = { x, z, d, biome: fishingBiomeAt(x, z) || defaultBiomeForRealm() };
    }
  }
  return best;
}

function releaseCast() {
  if (!session || session.phase !== PHASE.CHARGE) return;
  const rod = partOf(save.equipped.rod) || partOf('rod1');
  const bonus = riding && riding.kind === 'boat' ? (BOAT_BY_ID[riding.id]?.cast || 0) : 0;
  const power = Math.max(0.12, Math.min(1, session.power));
  const maxDist = 9 + power * (18 + rod.power * 14) * (1 + bonus);
  const land = castLanding(maxDist + 4);
  if (!land) {
    session.cancelCharge();
    ui.toast('던질 곳에 물이 없어요. 물 쪽을 바라보고 던져 주세요', 'warn');
    sfx.click();
    return;
  }
  session.setBiome(land.biome);
  const ev = session.releaseCast();
  if (!ev) return;
  startBobber(land);
  ui.setBait?.(save);
  if (audioReady && save.settings.sound !== false) sfx.ambient(land.biome);
  sfx.cast();
}

function buildBobber() {
  if (bobber) {
    scene.remove(bobber);
    if (bobber.userData.line) scene.remove(bobber.userData.line);
  }
  bobber = buildBobberView(save.equipped.float);
  bobber.visible = false;
  const line = makeLine(28);
  line.visible = false;
  bobber.userData.line = line;
  scene.add(bobber);
  scene.add(line);
}

function buildRipple() {
  // 물결 링은 VFX 파티클로 대체 (호환용)
  ripple = null;
}
function splashAt(x, z, power = 0.7) {
  if (vfx) vfx.splash(x, 0.05, z, { power });
}

function startBobber(land) {
  const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
  const isBoat = riding && riding.kind === 'boat';
  bobberFrom.set(
    isBoat ? riding.pos.x + fx * 1.4 : player.pos.x + fx * 1.6 + Math.cos(player.yaw) * 0.4,
    (isBoat ? 1.4 : player.pos.y + 1.5),
    isBoat ? riding.pos.z + fz * 1.4 : player.pos.z + fz * 1.6 - Math.sin(player.yaw) * 0.4,
  );
  bobberTarget.set(land.x, 0.06, land.z);
  bobberState = 'cast';
  bobber.visible = true;
  bobber.userData.line.visible = true;
  bobber.position.copy(bobberFrom);
}

function resetBobber() {
  bobberState = 'off';
  if (bobber) { bobber.visible = false; bobber.userData.line.visible = false; }
  if (ripple) ripple.visible = false;
}

function updateBobber(dt, snap) {
  if (bobberState === 'off' || !bobber) return;
  const t = performance.now() / 1000;
  const line = bobber.userData.line;
  if (bobberState === 'cast') {
    const k = Math.min(1, (session ? session.castT / TUNING.CAST_TIME : 1));
    bobber.position.lerpVectors(bobberFrom, bobberTarget, k);
    bobber.position.y = bobberFrom.y + (bobberTarget.y - bobberFrom.y) * k + Math.sin(Math.PI * k) * 3.2;
    if (k >= 1) { bobberState = 'wait'; splashAt(bobberTarget.x, bobberTarget.z); }
  } else if (bobberState === 'wait' || bobberState === 'bite') {
    const bite = bobberState === 'bite';
    bobber.position.set(bobberTarget.x, 0.14 + Math.sin(t * 2.4) * 0.03 - (bite ? 0.24 : 0), bobberTarget.z);
    if (bite && Math.floor(t * 6) % 2 === 0) splashAt(bobberTarget.x, bobberTarget.z, 0.45);
  } else if (bobberState === 'fight') {
    const p = (snap ? snap.progress : 0) / 100;
    const isBoat = riding && riding.kind === 'boat';
    const ex = isBoat ? riding.pos.x : player.pos.x;
    const ez = isBoat ? riding.pos.z : player.pos.z;
    const tx = bobberTarget.x + (ex - bobberTarget.x) * Math.min(1, p * 0.9);
    const tz = bobberTarget.z + (ez - bobberTarget.z) * Math.min(1, p * 0.9);
    bobber.position.set(tx + Math.sin(t * 5.3) * 0.3 * (1 - p), 0.02, tz + Math.cos(t * 4.1) * 0.3 * (1 - p));
    if (Math.random() < dt * 6) splashAt(bobber.position.x, bobber.position.z, 0.5 + (1 - p) * 0.6);
  }
  // 낚싯줄 — 낚싯대 끝에서 찌까지 처지는 곡선
  const tip = rod ? rod.tipWorld(new THREE.Vector3()) : camera.position.clone();
  updateLine(bobber.userData.line, tip, bobber.position, {
    sag: bobberState === 'fight' ? 0.8 : 1.3,
    wobble: bobberState === 'wait' || bobberState === 'bite' ? 1.0 : 0.35,
    tension: snap ? (snap.tension || 0) : 0,
  });
}

function sceneShake(v) {
  // 간단한 카메라 흔들림
  if (!camera) return;
  camera.userData.shake = Math.max(camera.userData.shake || 0, v);
}

function showFossilPop(fossilId) {
  const def = FOSSIL_BY_ID[fossilId];
  if (!def || !scene) return;
  if (fossilShow) { scene.remove(fossilShow.group); fossilShow = null; }
  const g = buildFossil(def, { scale: 0.55 });
  const base = bobber && bobber.visible ? bobber.position.clone() : (player ? new THREE.Vector3(player.pos.x, player.pos.y + 1.2, player.pos.z) : new THREE.Vector3());
  g.position.copy(base);
  g.rotation.set(0.3, 0, 0.12);
  scene.add(g);
  fossilShow = { group: g, t: 0, base };
  if (vfx) vfx.ring(base.x, 0.05, base.z, 1.4);
}

function updateFossilShow(dt) {
  if (!fossilShow) return;
  fossilShow.t += dt;
  const t = fossilShow.t;
  fossilShow.group.position.y = fossilShow.base.y + 0.4 + Math.min(1.4, t * 2.2) - Math.max(0, (t - 1.2)) * 0.8;
  fossilShow.group.rotation.y += dt * 1.6;
  fossilShow.group.rotation.z = 0.12 + Math.sin(t * 3) * 0.06;
  if (t > 2.2) { scene.remove(fossilShow.group); fossilShow = null; }
}

function showPortalPartPop(partId) {
  const def = PORTAL_PART_BY_ID[partId];
  if (!def || !scene) return;
  if (portalShow) { scene.remove(portalShow.group); portalShow = null; }
  const g = buildPortalPart(partId);
  const base = bobber && bobber.visible ? bobber.position.clone() : (player ? new THREE.Vector3(player.pos.x, player.pos.y + 1.3, player.pos.z) : new THREE.Vector3());
  g.position.copy(base);
  g.scale.setScalar(1.4);
  scene.add(g);
  portalShow = { group: g, t: 0, base };
  if (vfx) { vfx.ring(base.x, 0.06, base.z, 1.6); vfx.splash(base.x, 0.06, base.z, { power: 1.1 }); }
}
function updatePortalShow(dt) {
  if (!portalShow) return;
  portalShow.t += dt;
  const t = portalShow.t;
  portalShow.group.position.y = portalShow.base.y + 0.5 + Math.min(1.6, t * 2.4);
  portalShow.group.rotation.y += dt * 2.2;
  if (portalShow.group.children[0]) portalShow.group.children[0].rotation.y += dt * 1.4;
  if (t > 2.4) { scene.remove(portalShow.group); portalShow = null; }
}

/* ────────────────────────────── 2세계 이동 ────────────────────────────── */
function realmOf() { return (world && world.realm) || 'island'; }

function goRealm(realm, { silent = false, at = null } = {}) {
  if (!world || !player) return false;
  if (realm === realmOf() && !at) return false;
  if ((realm === 'realm2' || realm === 'realm3') && !portalUnlocked(save)) {
    ui.toast('포탈이 잠겨 있어요 — 차원 부품 3개가 필요합니다', 'warn');
    return false;
  }
  if (realm === 'realm4' && !portal4Unlocked(save)) {
    ui.toast('3세계 포탈이 잠겨 있어요 — 별빛 부품 10개가 필요합니다', 'warn');
    return false;
  }
  if (mount) dismountDino(true);
  if (realm === 'realm3') save.realm3Seen = true;
  if (realm === 'realm4') save.realm4Seen = true;
  save.realm = realm;
  world.setRealm(realm);
  if (realm4Car) realm4Car.model.visible = realm === 'realm4';
  for (const r of remotes.values()) r.group.visible = (r.realm || 'island') === realm;
  if (world.setPortalActive) world.setPortalActive(portalUnlocked(save));
  if (mode === 'fishing') exitFishing();
  if (riding) riding = null;
  rideAlong = null;
  mode = 'foot';
  ui.setMode('foot');
  const dest = at || (realm === 'realm4'
    ? REALM4.spawn
    : realm === 'realm3'
    ? REALM3.spawn
    : realm === 'realm2'
      ? REALM2.spawn
      : { x: REALM2.islandPortal.x - 2, z: REALM2.islandPortal.z + 10, yaw: 2.55 });
  landAt(dest.x, dest.z, dest.yaw);
  resetHp();
  if (realm === 'realm3') { ensureDinos(true); syncFarm(); }
  save.pos = { x: +player.pos.x.toFixed(2), z: +player.pos.z.toFixed(2), yaw: +player.yaw.toFixed(3) };
  saveNow();
  drawMinimap();
  ui.setPlace(placeNameAt(player.pos.x, player.pos.z), currentBiome() ? currentBiome().id : null, null, 0);
  if (vfx) vfx.setAmbient(world.atmo ? world.atmo.key : 'land', player.pos, camera.position);
  ui.setTrapVisible(realm === 'realm3');
  updateTrapHud();
  if (!silent) {
    ui.toast(realm === 'realm4' ? '🌌 3세계 천공의 성운에 도착했어요 — 성운 호수 · 오로라 강 · 천공 산호초 · 별똥별 연못!'
      : realm === 'realm3' ? '🦕 선사시대 세계에 도착했어요 — 덫을 설치해 공룡을 잡아 보세요!'
        : realm === 'realm2' ? '🌀 2세계에 도착했어요 — 초록 대지와 용암 · 핏물 · 전설 · 벚꽃 · 수정 · 폭포'
          : '🏝️ 1세계 섬 마을로 돌아왔어요', 'good');
    sfx.upgrade();
    vibrate([20, 40, 20]);
  }
  if (ui.isSheetOpen()) ui.closeSheet(true);
  return true;
}

function resetHp() { hp = MAX_HP; lavaTick = 0; lavaSafeTimer = 0; }
function updateTrapHud() {
  const tid = save.equipTrap;
  const cnt = tid ? trapCount(save, tid) : 0;
  ui.setTrapLabel(cnt > 0 ? `🪤${cnt}` : '🪤');
}

function openPortalSheet() {
  initAudio();
  sfx.click();
  ui.renderPortal(ctx());
}

function showFishJump(def, cm) {
  if (fishShow) { scene.remove(fishShow.group); fishShow = null; }
  const g = buildHeldCreature(def);
  const bigRealm = !!(def.biome && BIOMES[def.biome] && BIOMES[def.biome].realm === 'realm4');
  const s = (Math.min(bigRealm ? 2.9 : 2.4, Math.max(0.7, cm / Math.max(20, def.maxCm) * (bigRealm ? 2.2 : 1.8)))) * (isDinoDef(def) ? 1.6 : 1);
  g.scale.setScalar(s);
  g.position.copy(bobber.position);
  g.rotation.y = player ? player.yaw + Math.PI : 0;
  scene.add(g);
  const crab = (def.model && def.model.kind) === 'crab';
  fishShow = { group: g, t: 0, vy: 4 + s, base: bobber.position.clone(), crab };
  if (crab) g.rotation.y += 0.35;
  if (vfx) {
    vfx.splash(bobber.position.x, 0.06, bobber.position.z, { power: 1.8 });
    vfx.ring(bobber.position.x, 0.05, bobber.position.z, 1.6);
  }
}
function updateFishShow(dt) {
  if (!fishShow) return;
  fishShow.t += dt;
  const t = fishShow.t;
  fishShow.group.position.y = fishShow.base.y + Math.max(0, fishShow.vy * t - 9 * t * t);
  // 꽃게는 팔딱이며 도는 대신 몸을 살짝 흔들며 집게를 들어 보인다
  fishShow.group.rotation.z = Math.sin(t * 10) * (fishShow.crab ? 0.22 : 0.5);
  fishShow.group.rotation.y += dt * (fishShow.crab ? 0.6 : 3.5);
  // 물고기 지느러미·몸통 유영 애니메이션
  if (fishShow.group.userData.update) fishShow.group.userData.update(performance.now() / 1000);
  if (t > 1.8) { scene.remove(fishShow.group); fishShow = null; }
}

/* ────────────────────────────── 이벤트 ────────────────────────────── */
function handleEvents(events) {
  for (const ev of events) {
    switch (ev.type) {
      case 'cast': break;
      case 'baitEmpty': ui.toast('미끼를 다 써서 지렁이로 바꿨어요', 'warn'); break;
      case 'nibble': sfx.nibble(); if (bobber) splashAt(bobber.position.x, bobber.position.z); break;
      case 'bite':
        bobberState = 'bite';
        sfx.bite(); vibrate(40); sceneShake(0.05);
        ui.toast('❗ 지금 챔질!', 'good');
        if (vfx) vfx.splash(bobberTarget.x, 0.05, bobberTarget.z, { power: 0.7 });
        break;
      case 'waitStart': break;
      case 'hook':
        bobberState = 'fight';
        sfx.hook(); sceneShake(0.06);
        if (vfx) vfx.splash(bobberTarget.x, 0.05, bobberTarget.z, { power: 1.2 });
        break;
      case 'surge': sfx.surge(); sceneShake(0.02 + (ev.strength || 0) * 0.02); break;
      case 'stronger':
        ui.toast(ev.message || '더 강한 낚싯대가 필요합니다!', 'bad');
        vibrate([20, 40, 20]);
        sceneShake(0.08);
        break;
      case 'reelStart': sfx.setReelLoop(true); break;
      case 'reelStop': sfx.setReelLoop(false); break;
      case 'land': onLand(ev); break;
      case 'fossil':
        ui.toast(`🦴 ${ev.name} 발견! (${ev.count}/${ev.need})`, 'good');
        showFossilPop(ev.id);
        sfx.upgrade();
        break;
      case 'portalPart':
        ui.toast(`🌀 ${ev.icon} ${ev.name} 획득! (${ev.count}/${ev.need})`, 'good');
        showPortalPartPop(ev.id);
        sfx.upgrade();
        vibrate([25, 60, 25]);
        if (ev.unlocked) {
          if (world && world.setPortalActive) world.setPortalActive(true);
          setTimeout(() => ui.toast('🌀 차원 부품 3개 완성 — 2세계 포탈이 열렸습니다!', 'good'), 1400);
          sceneShake(0.1);
        }
        break;
      case 'portal4Part':
        ui.toast(`🌌 ${ev.icon} ${ev.name} 획득! (${ev.count}/${ev.need})`, 'good');
        showPortalPartPop(ev.id);
        sfx.upgrade();
        vibrate([25, 60, 25]);
        if (ev.unlocked) {
          setTimeout(() => ui.toast('🌌 별빛 부품 10개 완성 — 3세계 포탈이 열렸습니다! 이제 2세계의 3세계 포탈이나 포탈 화면에서 바로 들어갈 수 있어요', 'good'), 1400);
          sceneShake(0.12);
        }
        break;
      case 'autoSold': ui.toast(`가방이 가득 차 자동 판매 +${formatGold(ev.value)} G`, 'warn'); sfx.coin(); break;
      case 'lost': onLost(ev); break;
      case 'retrieve': resetBobber(); break;
      default: break;
    }
  }
}

function onLand(res) {
  const def = fishOf(res.id);
  catchOpen = true;
  sfx.setReelLoop(false);
  showFishJump(def, res.cm);
  showHeldFish(def, res.cm);
  // 두 손에 든 모습을 잠깐 보여 준 뒤 포획 카드를 띄운다
  setTimeout(() => {
    if (catchOpen) ui.showCatch(res, def, save);
  }, 950);
  if (res.needStronger) ui.toast('힘든 싸움이었어요! 더 강한 낚싯대가 있으면 쉽게 잡아요', 'warn');
  sfx.land(res.rarity);
  if (res.rarity === 'legendary' || res.rarity === 'mythic') { vibrate([30, 60, 80]); sceneShake(0.12); }
  else vibrate(20);
  ui.setBagCount(save.bag.length);
  ui.setGold(save.gold, !!res.autoSold);
  saveNow();
}

function onLost(res) {
  sfx.setReelLoop(false);
  if (res.reason === 'snap') { sfx.snap(); sceneShake(0.1); vibrate([25, 40, 25]); }
  else sfx.lost();
  resetBobber();
  bobberState = 'off';
  ui.toast(res.message || '아쉽게 놓쳤어요', 'bad');
  ui.setPhase(PHASE.LOST, session ? session.snapshot() : {});
  saveNow();
  setTimeout(() => {
    if (session && session.phase === PHASE.LOST && !catchOpen) {
      session.resetToIdle();
      ui.setPhase(PHASE.IDLE);
      bobberState = 'off';
    }
  }, 1600);
}

function handleCatchChoice(kind) {
  const res = session ? session.result : null;
  if (kind === 'sell' && res && !res.autoSold) {
    const idx = save.bag.length - 1;
    const it = save.bag[idx];
    if (it && it.id === res.id && it.value === res.value) {
      const sold = sellFromBag(save, idx, opGold());
      sfx.coin();
      ui.setGold(save.gold, true);
      ui.toast(`+${formatGold(sold && sold.paid != null ? sold.paid : it.value)} G · ${fishOf(it.id).name} 판매`, 'good');
    }
  } else if (kind === 'tank' && res && !res.autoSold) {
    const idx = save.bag.length - 1;
    const it = save.bag[idx];
    if (it && it.id === res.id && it.value === res.value) {
      const def = fishOf(it.id);
      let r;
      let where = '수조';
      if (def && def.biome === 'dino') {
        r = addDinoToFarm(save, idx, nowMs());
        where = '공룡 농장';
        if (r.ok) syncFarm();
      } else {
        r = addToAquarium(save, idx, nowMs());
        if (r.ok) syncTank(true);
      }
      if (r.ok) {
        if (where === '수조') syncTank(true);
        sfx.upgrade();
        ui.toast(`${fishOf(it.id).name}을(를) ${where}에 넣었어요!`, 'good');
        sfx.coin();
      } else {
        const msg = r.reason === 'full' ? '수조가 가득 찼어요'
          : r.reason === 'dino' ? '공룡은 3세계 공룡 농장에 넣어 주세요'
            : '수조에 넣지 못했어요';
        ui.toast(msg, 'warn');
      }
    }
  }
  closeCatch();
}

function refreshTackle() {
  if (rod) rod.setEquipped(save.equipped);
  if (avatarRod && avatarRod.children[0] && avatarRod.children[0].material) {
    const st = rodStyleOf(save.equipped.rod);
    avatarRod.children[0].material.color.set(st.color);
    avatarRod.children[0].material.metalness = st.metalness >= 0.8 ? 0.7 : st.metalness >= 0.5 ? 0.5 : 0.2;
    avatarRod.children[0].material.roughness = st.roughness <= 0.2 ? 0.22 : 0.5;
  }
  if (bobberState !== 'off') resetBobber();
  buildBobber();
  ui.setBagCount(save.bag.length);
}

function closeCatch() {
  catchOpen = false;
  ui.hideCatch();
  putAwayHeldFish();
  if (fishShow) { scene.remove(fishShow.group); fishShow = null; }
  if (session) { session.resetToIdle(); ui.setPhase(PHASE.IDLE); }
  resetBobber();
  bobberState = 'off';
  ui.setBagCount(save.bag.length);
  ui.setGold(save.gold);
  syncTank();
  saveNow();
}

/* ────────────────────────────── 물고기 들기 ────────────────────────────── */
// 다른 사람·3인칭·디버그에 보여 주는 '손에 든 모델' — 공룡이면 그 공룡 모델을 알맞은 크기·방향으로
function heldCreatureModel(def, factor = 1) {
  const g = buildHeldCreature(def);
  const dino = isDinoDef(def);
  g.scale.setScalar((dino ? 0.6 : 0.42) * factor);
  g.rotation.y = isFlyerDino(def) ? 0.65 : Math.PI / 2;
  return g;
}

function showHeldFish(def, cm, { bar = false } = {}) {
  if (!hold || !def) return;
  hold.show(def, cm);
  heldFish = { id: def.id, name: def.name, cm };
  if (bar) ui.showHoldBar(def.name, cm);
  else ui.hideHoldBar();
}

function putAwayHeldFish() {
  if (!hold || !hold.holding) { ui.hideHoldBar(); return; }
  hold.hide();
  heldFish = null;
  ui.hideHoldBar();
  sfx.click();
}

// 가방에서 물고기를 골라 두 손으로 들기
function holdBagFish(i) {
  const it = save.bag[i];
  if (!it) return;
  const def = fishOf(it.id);
  if (!def) return;
  if (ui.isSheetOpen()) ui.closeSheet();
  showHeldFish(def, it.cm, { bar: true });
  sfx.click();
}

/* ────────────────────────────── 상호작용 ────────────────────────────── */
function interactables() {
  const list = [];
  if (realmOf() === 'realm4') {
    list.push({ kind: 'portal4back', id: 'return4', name: '2세계 귀환 포탈', icon: '🌀', x: REALM4.returnPortal.x, z: REALM4.returnPortal.z, r: 9 });
    for (const s of REALM4_SHOPS) list.push({ kind: 'shop4', id: s.id, name: s.name, icon: s.icon, x: s.x, z: s.z, r: 9 });
    if (realm4Car) list.push({ kind: 'car', id: 'realm4car', name: '성운 탐사차', icon: '🚗', x: realm4Car.pos.x, z: realm4Car.pos.z, r: 5.5 });
    return list;
  }
  if (realmOf() === 'realm3') {
    list.push({ kind: 'portal3back', id: 'return3', name: '2세계 귀환 포탈', icon: '🌀', x: REALM3.returnPortal.x, z: REALM3.returnPortal.z, r: 9 });
    for (const s of REALM3_SHOPS) list.push({ kind: 'shop3', id: s.id, name: s.name, icon: s.icon, x: s.x, z: s.z, r: 9 });
    list.push({ kind: 'dinoFarm', id: 'dinoFarm', name: '공룡 농장', icon: '🦖', x: R3_FARM.x + R3_FENCE_R + 5, z: R3_FARM.z, r: 13 });
    return list;
  }
  if (realmOf() === 'realm2') {
    list.push({ kind: 'portal', id: 'return', name: '1세계 귀환 포탈', icon: '🌀', x: REALM2.returnPortal.x, z: REALM2.returnPortal.z, r: 9 });
    list.push({ kind: 'portal3', id: 'realm3', name: '선사시대 포탈', icon: '🦕', x: REALM2.realm3Portal.x, z: REALM2.realm3Portal.z, r: 10 });
    list.push({ kind: 'portal4', id: 'realm4', name: '3세계 포탈', icon: '🌌', x: REALM2.realm4Portal.x, z: REALM2.realm4Portal.z, r: 10 });
    list.push({ kind: 'shop2', id: 'r2market', name: '이계 마을 판매대', icon: '🐟', x: REALM2.village.x, z: REALM2.village.z + 22, r: 8 });
    return list;
  }
  for (const s of SHOPS) list.push({ kind: 'shop', id: s.id, name: s.name, icon: s.icon, x: s.x, z: s.z, r: s.id === 'prehistoric' ? 30 : s.id === 'fossil' ? 10 : 9 });
  list.push({ kind: 'portal', id: 'portal', name: '2세계 포탈', icon: '🌀', x: REALM2.islandPortal.x, z: REALM2.islandPortal.z, r: 9 });
  list.push({ kind: 'tank', id: 'aquarium', name: '아쿠아리움 수조', icon: '🐠', x: 112, z: 40, r: 9.5 });
  if (world && world.prePos) list.push({ kind: 'pre', id: 'prehistoric', name: '선사시대 수조', icon: '🦕', x: world.prePos.x, z: world.prePos.z, r: 30 });
  list.push({ kind: 'dinoFarm', id: 'islandFarm', name: '공룡 농장', icon: '🦖', x: ISLAND_FARM.x + ISLAND_FARM.fenceR + 5, z: ISLAND_FARM.z, r: 13 });
  list.push({ kind: 'boats', id: 'dock', name: '보트 선착장', icon: '⛵', x: 166, z: 356, r: 34 });
  if (car) list.push({ kind: 'car', id: 'pickup', name: '낡은 픽업트럭', icon: '🚗', x: car.pos.x, z: car.pos.z, r: 5 });
  for (const [id, b] of boats) {
    if (!ownsBoat(save, id)) continue;
    list.push({ kind: 'boat', id, name: BOAT_BY_ID[id].name, icon: '⛵', x: b.pos.x, z: b.pos.z, r: 8 });
  }
  // 같이하기 — 다른 플레이어가 타고 있는 보트에 동승
  for (const [pid, r] of remotes) {
    if (!r.hasState || !r.onBoat || r.deck) continue;
    if ((r.realm || 'island') !== realmOf()) continue;
    list.push({ kind: 'deck', id: pid, name: `${r.nick || '친구'}의 보트`, icon: '🚤', x: r.group.position.x, z: r.group.position.z, r: 13 });
  }
  return list;
}

function findNear() {
  if (!player || mode === 'car' || mode === 'boat' || mode === 'fishing') return null;
  let best = null, bd = Infinity;
  for (const it of interactables()) {
    const d = Math.hypot(player.pos.x - it.x, player.pos.z - it.z);
    if (d < it.r && d < bd) { bd = d; best = it; }
  }
  return best;
}

function interact() {
  if (ui.isSheetOpen() || catchOpen) return;
  if (mode === 'fishing') { exitFishing(); return; }
  const it = findNear() || near;
  if (!it) { ui.toast('가까이에 상호작용할 것이 없어요', 'warn'); return; }
  sfx.click();
  if (it.kind === 'shop') openShop(it.id);
  else if (it.kind === 'shop3' || it.kind === 'shop2' || it.kind === 'shop4') openShop(it.id);
  else if (it.kind === 'tank') openAquarium();
  else if (it.kind === 'pre') openPrehistoric();
  else if (it.kind === 'boats') openBoatDock();
  else if (it.kind === 'car') boardVehicle(carOf(it.id));
  else if (it.kind === 'boat') boardVehicle(boats.get(it.id));
  else if (it.kind === 'deck') boardDeck(it.id);
  else if (it.kind === 'portal3') { goRealm('realm3'); }
  else if (it.kind === 'portal3back') { goRealm('realm2'); }
  else if (it.kind === 'portal4') {
    if (portal4Unlocked(save)) goRealm('realm4');
    else openPortalSheet();
  }
  else if (it.kind === 'portal4back') { goRealm('realm2'); }
  else if (it.kind === 'dinoFarm') { openDinoFarm(); }
  else if (it.kind === 'portal') {
    if (realmOf() === 'realm2') goRealm('island');
    else openPortalSheet();
  }
}

function carOf(id) {
  if (id === 'realm4car' && realm4Car) return realm4Car;
  return realmOf() === 'realm4' && realm4Car ? realm4Car : car;
}

function openShop(id) {
  const shop = SHOP_BY_ID[id] || SHOP3_BY_ID[id] || SHOP4_BY_ID[id];
  if (id === 'r2market') {
    initAudio();
    ui.renderMarket(ctx());
    return;
  }
  if (!shop) return;
  initAudio();
  if (shop.kind === 'parts') ui.renderParts(ctx());
  else if (shop.kind === 'bait') ui.renderBait(ctx());
  else if (shop.kind === 'feed') ui.renderFeed(ctx());
  else if (shop.kind === 'boat') ui.renderBoat(ctx());
  else if (shop.kind === 'market') ui.renderMarket(ctx());
  else if (shop.kind === 'aquarium') openAquarium();
  else if (shop.kind === 'fossil') ui.renderFossil(ctx());
  else if (shop.kind === 'prehistoric') openPrehistoric();
  else if (shop.kind === 'trapshop') ui.renderTrapShop(ctx());
}

function openDinoFarm() {
  initAudio();
  updateDinoFarm(save, nowMs());
  syncFarm();
  ui.renderDinoFarm(ctx());
}

function openAquarium() {
  updateAquarium(save, nowMs());
  syncTank();
  ui.renderAquarium(ctx());
}

function openBoatDock() {
  const owned = BOATS.filter((b) => ownsBoat(save, b.id));
  const rows = owned.map((b) => {
    const v = boats.get(b.id);
    const d = v ? Math.round(Math.hypot(player.pos.x - v.pos.x, player.pos.z - v.pos.z)) : 0;
    return `<div class="card">
      <div class="card-head"><div class="card-icon">⛵</div>
        <div class="card-title"><b>${b.name}</b><small>${Math.round(b.speed)} m/s · ${d}m 거리</small></div>
        <button class="btn primary" data-act="board-boat" data-id="${b.id}">타기</button>
      </div>
    </div>`;
  }).join('');
  ui.openSheet('boats', '⛵ 보트 선착장', `
    <div class="note">탈 보트를 고르세요. 바다로 나가 배 위에서 낚시할 수 있어요.</div>
    <div class="grid">${rows || '<div class="empty">보트가 없어요. 보트 상점에서 구매하세요.</div>'}</div>
    <div class="note">나룻배는 무료로 이용할 수 있습니다.</div>
  `);
}

/* ────────────────────────────── 탑승 ────────────────────────────── */
function boardVehicle(v) {
  if (!v) return;
  if (mode === 'dino') dismountDino(true);
  if (hold && hold.holding) putAwayHeldFish();
  if (v.kind === 'boat' && !ownsBoat(save, v.id)) { ui.toast('아직 보유하지 않은 보트예요', 'warn'); return; }
  riding = v;
  mode = v.kind;
  cameraOrbit = 0;
  input.moveX = 0; input.moveY = 0;
  ui.setMode(mode);
  ui.setVehicle(v.def.name, 0);
  ui.setPrompt(null);
  sfx.upgrade();
  ui.toast(`${v.def.name}에 탔어요`, 'good');
  rememberPos();
}

function vehicleToggle() {
  if (ui.isSheetOpen() || catchOpen) return;
  if (op.active) { ui.toast('운영자 모드에서는 탈 것을 탈 수 없어요', 'warn'); return; }
  if (mode === 'dino') { dismountDino(); return; }
  if (mode === 'fishing') { exitFishing(); return; }
  if (mode === 'car' || mode === 'boat') { exitVehicle(); return; }
  const it = findNear() || near;
  if (it && it.kind === 'car') boardVehicle(carOf(it.id));
  else if (it && it.kind === 'boat') boardVehicle(boats.get(it.id));
  else if (it && it.kind === 'deck') boardDeck(it.id);
  else {
    // 친구 보트 동승석이 가까이 있으면 먼저 태운다
    const deckHost = nearestDeck(12);
    if (deckHost) { boardDeck(deckHost.pid); return; }
    // 가까운 차/보트 자동 탐색
    const cands = [car, ...(realmOf() === 'realm4' && realm4Car ? [realm4Car] : []), ...boats.values()].filter((v) => v && (v.kind === 'car' || ownsBoat(save, v.id)));
    let best = null, bd = 9;
    for (const v of cands) {
      const d = Math.hypot(player.pos.x - v.pos.x, player.pos.z - v.pos.z);
      if (d < bd) { bd = d; best = v; }
    }
    if (best) boardVehicle(best);
    else ui.toast('가까이에 탈 것이 없어요', 'warn');
  }
}

function exitVehicle() {
  if (!riding) return;
  if (riding.remote) { leaveDeck({ reason: 'self' }); return; }
  const v = riding;
  const p = v.exitPoint(world.colliders);
  if (v.kind === 'boat' && groundHeightAt(p.x, p.z) < -1.0) {
    ui.toast('물 위에서는 내릴 수 없어요. 얕은 곳이나 선착장으로 붙여 주세요', 'warn');
    return;
  }
  v.speed = 0;
  player.teleport(p.x, p.z, v.yaw + Math.PI);
  mode = 'foot';
  riding = null;
  ui.setMode('foot');
  ui.setVehicle('', 0);
  sfx.click();
  rememberPos();
}

/* ────────────────────────────── 친구 보트 동승 ────────────────────────────── */
// 다른 플레이어가 타고 있는 보트(운전자) 중 가장 가까운 사람
function nearestDeck(maxD = 12) {
  if (!player) return null;
  let best = null, bd = maxD;
  for (const r of remotes.values()) {
    if (!r.hasState || !r.onBoat || r.deck) continue;
    if ((r.realm || 'island') !== realmOf()) continue;
    const d = Math.hypot(player.pos.x - r.group.position.x, player.pos.z - r.group.position.z);
    if (d < bd) { bd = d; best = r; }
  }
  return best;
}

// 보트에서 내릴 수 있는 가장 가까운 육지·물가 — 물 위 한가운데서 내려도 빠지지 않는다
function nearestShoreSpot(x, z, maxR = 460) {
  const ok = (px, pz) => player.canStandAt(px, pz, world.colliders) && !spotBlocked(px, pz);
  if (ok(x, z)) return { x, z };
  for (let r = 4; r <= maxR; r += 4) {
    const n = Math.max(10, Math.round(r * 0.55));
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + r * 0.017;
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      if (ok(px, pz)) return { x: +px.toFixed(2), z: +pz.toFixed(2) };
    }
  }
  const fb = realmOf() === 'realm4' ? REALM4.spawn : realmOf() === 'realm2' ? REALM2.spawn : realmOf() === 'realm3' ? REALM3.spawn : { x: SPAWN_X, z: SPAWN_Z };
  return { x: fb.x, z: fb.z };
}

// 친구 보트에 같이 타기 — 보트 모델을 그대로 빌려 쓰는 따라가는 탈것
function boardDeck(pid) {
  const r = remotes.get(pid);
  if (!r || !r.hasState || !r.onBoat || r.deck) return false;
  if (mode === 'fishing') exitFishing();
  if (mode === 'car' || mode === 'boat') return false;
  if (op.active) { ui.toast('운영자 모드에서는 탈 것을 탈 수 없어요', 'warn'); return false; }
  if (hold && hold.holding) putAwayHeldFish();
  const name = r.nick || '친구';
  const boatId = r.ridingId || 'rowboat';
  const v = {
    remote: true, kind: 'boat', id: boatId, def: BOAT_BY_ID[boatId] || { name: '보트', speed: 15 },
    pos: new THREE.Vector3(r.group.position.x, r.group.position.y, r.group.position.z), yaw: r.group.rotation.y,
    speed: r.speed || 0, model: r.boatModel,
    speedKmh() { return Math.abs(this.speed) * 3.6; },
  };
  rideAlong = { pid, nick: name, vehicle: v };
  riding = v;
  mode = 'boat';
  cameraOrbit = 0;
  rideDeckStep = 0;
  input.moveX = 0; input.moveY = 0;
  syncDeckRide(0);
  player.yaw = v.yaw + Math.PI;      // 보트 앞쪽을 바라본다
  player.pitch = -0.05;
  ui.setMode('boat');
  ui.setVehicle(`${name}의 보트 · 동승`, v.speedKmh());
  ui.setPrompt(null);
  sfx.upgrade();
  vibrate([15, 25]);
  ui.toast(`🚤 ${name}의 보트에 같이 탔어요 — 운전은 ${name}, 낚시는 🎣 · 내리기는 ⚓`, 'good');
  rememberPos();
  return true;
}

// 친구 보트 자리(화면에서 부드럽게 움직이는 r.group)를 그대로 따라가 좌석에 앉는다
function syncDeckRide(dt) {
  const ra = rideAlong;
  if (!ra || !riding) return true;
  const r = remotes.get(ra.pid);
  if (!r || !r.hasState || !r.onBoat || r.deck) return false;        // 운전자가 보트를 내렸거나 연결이 끊김
  if ((r.realm || 'island') !== realmOf()) return false;             // 운전자가 다른 세계로 떠남
  const v = riding;
  v.pos.set(r.group.position.x, r.group.position.y, r.group.position.z);
  v.yaw = r.group.rotation.y;
  v.speed = r.speed || 0;
  if (r.ridingId && r.ridingId !== v.id) { v.id = r.ridingId; v.def = BOAT_BY_ID[r.ridingId] || v.def; }
  v.model = r.boatModel;
  rideDeckStep += dt;
  // 좌석(동승석)의 월드 좌표 — 보트 회전(yaw)을 반영
  const sy = Math.sin(v.yaw), cy = Math.cos(v.yaw);
  const bob = Math.sin(rideDeckStep * 1.6) * 0.03;
  const seatX = v.pos.x + DECK_SEAT.x * cy + DECK_SEAT.z * sy;
  const seatZ = v.pos.z - DECK_SEAT.x * sy + DECK_SEAT.z * cy;
  player.pos.set(seatX, v.pos.y + DECK_SEAT.y + bob, seatZ);
  player.vy = 0;
  player.onGround = true;
  player.camY = player.pos.y + player.eyeHeight;
  if (mode === 'fishing') { player.yaw = v.yaw + Math.PI; }
  return true;
}

// 보트에서 내리기 — 운전자가 내리거나 연결이 끊겨도 안전한 물가에 내려 준다
function leaveDeck({ reason = 'self', silent = false } = {}) {
  if (!rideAlong) return;
  const ra = rideAlong;
  const v = riding;
  const bx = v ? v.pos.x : player.pos.x, bz = v ? v.pos.z : player.pos.z;
  if (mode === 'fishing') exitFishing();
  riding = null;
  rideAlong = null;
  mode = 'foot';
  const spot = nearestShoreSpot(bx, bz);
  landAt(spot.x, spot.z, player.yaw);
  input.moveX = 0; input.moveY = 0;
  ui.setMode('foot');
  ui.setVehicle('', 0);
  updateAvatar(0, (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000);
  sfx.click();
  rememberPos();
  if (!silent) {
    const msg = reason === 'host-left'
      ? `🚤 ${ra.nick}의 보트에서 내렸어요 — 가장 가까운 물가로 안전하게 나왔어요`
      : '⚓ 보트에서 내렸어요 — 가장 가까운 물가에 섰어요';
    ui.toast(msg, 'good');
  }
}

/* ────────────────────────────── 액션 ────────────────────────────── */
function handleAction(act, data) {
  initAudio();
  const ref = () => {
    if (ui.sheetKind === 'parts') ui.renderParts(ctx());
    else if (ui.sheetKind === 'bait') ui.renderBait(ctx());
    else if (ui.sheetKind === 'feed') ui.renderFeed(ctx());
    else if (ui.sheetKind === 'boat') ui.renderBoat(ctx());
    else if (ui.sheetKind === 'market') ui.renderMarket(ctx());
    else if (ui.sheetKind === 'aquarium') ui.renderAquarium(ctx());
    else if (ui.sheetKind === 'fossil') ui.renderFossil(ctx());
    else if (ui.sheetKind === 'prehistoric') ui.renderPrehistoric(ctx());
    else if (ui.sheetKind === 'bag') ui.renderBag(ctx());
    else if (ui.sheetKind === 'party') ui.renderParty(partyCtx());
    else if (ui.sheetKind === 'menu') ui.renderMenu(ctx());
    else if (ui.sheetKind === 'boats') openBoatDock();
    else if (ui.sheetKind === 'map') ui.renderMap(ctx());
    else if (ui.sheetKind === 'portal') ui.renderPortal(ctx());
    else if (ui.sheetKind === 'codex') ui.renderCodex(ctx());
    else if (ui.sheetKind === 'trapshop') ui.renderTrapShop(ctx());
    else if (ui.sheetKind === 'dinoFarm') ui.renderDinoFarm(ctx());
    else if (ui.sheetKind === 'sampleView') ui.renderSampleView({ ...ctx(), sampleError });
  };

  switch (act) {
    case 'buy-part': {
      const r = buyPart(save, data.id);
      if (r.ok) { sfx.upgrade(); ui.setGold(save.gold, true); ui.toast(`${r.part.name} 구매·장착!`, 'good'); saveNow(); refreshTackle(); ref(); }
      else if (r.reason === 'gold') { ui.toast(`골드가 ${formatGold(r.need)} G 부족해요`, 'bad'); }
      else ui.toast('이미 보유한 부품이에요', 'warn');
      break;
    }
    case 'equip-part': {
      const r = equipPart(save, data.id);
      if (r.ok) { sfx.click(); ui.toast(`${r.part.name} 장착`, 'good'); saveNow(); refreshTackle(); ref(); }
      break;
    }
    case 'buy-bait': {
      const qty = Number(data.qty || 1);
      const r = buyBait(save, data.id, qty);
      if (r.ok) { sfx.coin(); ui.setGold(save.gold, true); ui.toast(`${BAITS.find((b) => b.id === data.id)?.name || '미끼'} ${qty}개 구입`, 'good'); saveNow(); ref(); }
      else if (r.reason === 'gold') ui.toast(`골드가 ${formatGold(r.need)} G 부족해요`, 'bad');
      break;
    }
    case 'select-bait': {
      if (selectBait(save, data.id)) { sfx.click(); ui.toast(`${BAITS.find((b) => b.id === data.id)?.name} 장착`, 'good'); saveNow(); ref(); }
      else ui.toast('그 미끼가 없어요', 'warn');
      break;
    }
    case 'buy-feed': {
      const qty = Number(data.qty || 1);
      const r = buyFeed(save, data.id, qty);
      if (r.ok) { sfx.coin(); ui.setGold(save.gold, true); ui.toast(`${FEEDS.find((f) => f.id === data.id)?.name} ${qty}개 구입`, 'good'); saveNow(); ref(); }
      else if (r.reason === 'gold') ui.toast(`골드가 ${formatGold(r.need)} G 부족해요`, 'bad');
      break;
    }
    case 'buy-boat': {
      const r = buyBoat(save, data.id);
      if (r.ok) {
        const v = boats.get(data.id);
        if (v && v.model) v.model.visible = true;
        sfx.upgrade(); ui.setGold(save.gold, true); ui.toast(`${r.boat.name} 구매! 선착장에서 타세요`, 'good'); saveNow(); ref();
      } else if (r.reason === 'gold') ui.toast(`골드가 ${formatGold(r.need)} G 부족해요`, 'bad');
      else ui.toast('이미 보유한 보트예요', 'warn');
      break;
    }
    case 'sell-bag': {
      const it = sellFromBag(save, Number(data.i), opGold());
      if (it) { sfx.coin(); ui.setGold(save.gold, true); ui.toast(`+${formatGold(it.paid != null ? it.paid : it.value)} G${opGold() > 1 ? ' (골드 이벤트!)' : ''} · ${fishOf(it.id)?.name} 판매`, 'good'); saveNow(); ref(); }
      break;
    }
    case 'sell-all': {
      const mult = opGold();
      const r = sellAll(save, mult);
      if (!r.n) { ui.toast('가방이 비어 있어요', 'warn'); break; }
      sfx.coin(); ui.setGold(save.gold, true);
      ui.toast(`${r.n}마리 판매 · +${formatGold(r.total)} G${mult > 1 ? ' (골드 이벤트!)' : ''}`, 'good');
      saveNow(); ref();
      break;
    }
    case 'sample-view': {
      openSampleView();
      break;
    }
    case 'sample-submit': {
      const inp = document.getElementById('sample-input');
      submitSampleCode(data && data.value != null ? data.value : (inp ? inp.value : ''));
      break;
    }
    case 'op-event': {
      triggerOperatorEvent(data && data.id);
      break;
    }
    case 'farm-add':
    case 'pre-dino-add': {
      const r = addDinoToFarm(save, Number(data.i), nowMs());
      if (r.ok) { syncFarm(); sfx.upgrade(); ui.toast(`${r.animal.name}을(를) 공룡 농장에 넣었어요!`, 'good'); saveNow(); ref(); }
      else ui.toast(r.reason === 'full' ? '공룡 농장이 가득 찼어요' : '농장에 넣지 못했어요', 'warn');
      break;
    }
    case 'farm-remove': {
      const r = removeDinoFromFarm(save, Number(data.i));
      if (r.ok) { syncFarm(); sfx.click(); ui.toast(`${r.animal.name}을(를) 가방으로 꺼냈어요`, 'good'); saveNow(); ref(); }
      else ui.toast(r.reason === 'bagFull' ? '가방이 가득 찼어요' : '농장에서 꺼내지 못했어요', 'warn');
      break;
    }
    case 'feed-farm': {
      const r = feedDinoFarm(save, data.id || 'normal', nowMs());
      if (r.ok) {
        if (world && world.realm3) world.realm3.triggerFarmFeed();
        if (world && world.islandFarm) world.islandFarm.triggerFarmFeed();
        sfx.upgrade();
        ui.toast(`🌾 공룡 농장에 ${r.feed.name}를 줬어요! 공룡들이 여물통으로 몰려와요` + (r.grew ? ` (${r.grew}마리 성장)` : ''), 'good');
        saveNow(); ref();
      } else if (r.reason === 'empty') ui.toast('농장에 공룡이 없어요', 'warn');
      else if (r.reason === 'none') ui.toast('먹이가 없어요 — 상점에서 사료를 구매하세요', 'warn');
      break;
    }
    case 'tank-add': {
      const r = addToAquarium(save, Number(data.i), nowMs());
      if (r.ok) { syncTank(true); sfx.upgrade(); ui.toast(`${fishOf(r.item.id)?.name}을(를) 수조에 넣었어요`, 'good'); saveNow(); ref(); }
      else if (r.reason === 'dino') ui.toast('공룡은 3세계 공룡 농장에 넣어 주세요', 'warn');
      else ui.toast(r.reason === 'full' ? '수조가 가득 찼어요' : '넣지 못했어요', 'warn');
      break;
    }
    case 'buy-trap': {
      const r = buyTrap(save, data.id, Number(data.qty) || 1);
      if (r.ok) { sfx.upgrade(); ui.setGold(save.gold, true); ui.toast(`🪤 ${r.trap.name} 구매! (보유 ${r.count}개)`, 'good'); saveNow(); updateTrapHud(); ref(); }
      else if (r.reason === 'gold') ui.toast(`골드가 ${formatGold(r.need)} G 부족해요`, 'bad');
      break;
    }
    case 'equip-trap': {
      const r = equipTrap(save, data.id);
      if (r.ok) { sfx.click(); ui.toast(`🪤 ${r.trap.name} 장착`, 'good'); saveNow(); updateTrapHud(); ref(); }
      else ui.toast('보유한 덫만 장착할 수 있어요', 'warn');
      break;
    }
    case 'place-trap': {
      placeTrap();
      break;
    }
    case 'pre-dino-add': {
      const r = addDinoToPrehistoricTank(save, Number(data.i), nowMs());
      if (r.ok) { syncPreTank(true); sfx.upgrade(); ui.toast(`${r.animal.name}을(를) 선사시대 수조에 넣었어요`, 'good'); saveNow(); ref(); }
      else ui.toast(r.reason === 'full' ? '수조가 가득 찼어요' : '넣지 못했어요', 'warn');
      break;
    }
    case 'tank-remove': {
      const r = removeFromAquarium(save, Number(data.i));
      if (r.ok) { syncTank(true); sfx.click(); ui.toast('가방으로 꺼냈어요', 'good'); saveNow(); ref(); }
      else ui.toast(r.reason === 'bagFull' ? '가방이 가득 찼어요' : '꺼내지 못했어요', 'warn');
      break;
    }
    case 'collect-aq': {
      const r = collectAquarium(save, nowMs());
      if (r.ok) { sfx.coin(); ui.setGold(save.gold, true); ui.toast(`수조 수입 +${formatGold(r.gold)} G`, 'good'); saveNow(); ref(); }
      else ui.toast('받을 수입이 아직 없어요', 'warn');
      break;
    }
    case 'feed-aq':
    case 'sprinkle-aq': {
      sprinkleTank(data.id || 'normal');
      break;
    }
    case 'sprinkle-pre': {
      sprinklePreTank(data.id || 'normal');
      break;
    }
    case 'upgrade-aquarium': {
      const r = upgradeAquarium(save);
      if (r.ok) {
        sfx.upgrade(); ui.setGold(save.gold, true);
        ui.toast(`${r.def.name}! 이제 ${r.def.cap}마리까지 전시할 수 있어요`, 'good');
        syncTank(true); saveNow(); ref();
      } else if (r.reason === 'gold') ui.toast(`골드가 ${formatGold(r.need)} G 부족해요`, 'bad');
      else ui.toast('이미 최고 레벨이에요', 'warn');
      break;
    }
    case 'revive-fossil': {
      const r = reviveFossil(save, data.id);
      if (r.ok) {
        sfx.upgrade();
        ui.toast(`🦴 ${r.animal ? r.animal.name : r.fossil.short} 부활! 교환소에서 골드로 구매할 수 있어요`, 'good');
        saveNow(); ref();
      } else if (r.reason === 'fossils') ui.toast(`화석이 ${r.need - r.have}개 더 필요해요`, 'warn');
      else if (r.reason === 'already') ui.toast('이미 부활시킨 화석이에요', 'warn');
      break;
    }
    case 'buy-prehistoric': {
      const r = buyPrehistoric(save, data.id, nowMs());
      if (r.ok) {
        sfx.upgrade(); ui.setGold(save.gold, true);
        ui.toast(`🦕 ${r.animal.name} 구매 완료! 보관함에 넣었어요 — 선사시대 수조에서 '수조에 넣기'로 바로 전시할 수 있어요`, 'good');
        saveNow(); ref();
      } else if (r.reason === 'gold') ui.toast(`골드가 ${formatGold(r.need)} G 부족해요`, 'bad');
      else if (r.reason === 'locked') ui.toast('먼저 화석 10개로 부활시켜야 해요', 'warn');
      else ui.toast('이미 보유한 동물이에요 — 선사시대 수조에서 확인해 보세요', 'warn');
      break;
    }
    case 'prehistoric-add': {
      const r = addToPrehistoricTank(save, data.id, nowMs());
      if (r.ok) {
        syncPreTank(true); sfx.upgrade();
        ui.toast(`🦕 ${r.animal.name}을(를) 선사시대 수조에 넣었어요`, 'good');
        saveNow(); openPrehistoric();
      } else ui.toast(r.reason === 'full' ? '수조가 가득 찼어요 — 전시 중인 동물을 보관함으로 옮겨 보세요' : '보관 중인 동물을 찾지 못했어요', 'warn');
      break;
    }
    case 'prehistoric-remove': {
      const r = removeFromPrehistoricTank(save, Number(data.i));
      if (r.ok) { syncPreTank(true); ui.toast('보관함으로 옮겼어요', 'good'); saveNow(); openPrehistoric(); }
      break;
    }
    case 'collect-pre': {
      const r = collectPrehistoricTank(save, nowMs());
      if (r.ok) { sfx.coin(); ui.setGold(save.gold, true); ui.toast(`전시관 수입 +${formatGold(r.gold)} G`, 'good'); saveNow(); ref(); }
      else ui.toast('받을 수입이 아직 없어요', 'warn');
      break;
    }
    case 'view-toggle': setViewMode(viewMode === 'fp' ? 'tp' : 'fp'); break;
    case 'travel': {
      const r = travelToPOI(save, data.id, nowMs());
      if (r.ok) {
        const realmChanged = (r.realm || 'island') !== realmOf();
        if (mount) dismountDino(true);
        if (realmChanged) {
          world.setRealm(r.realm);
          if (realm4Car) realm4Car.model.visible = r.realm === 'realm4';
          if (world.setPortalActive) world.setPortalActive(portalUnlocked(save));
          for (const rm of remotes.values()) rm.group.visible = (rm.realm || 'island') === r.realm;
          resetHp();
        }
        if (mode === 'fishing') exitFishing();
        if (riding) { riding.speed = 0; riding = null; }
        rideAlong = null;
        mode = 'foot';
        ui.setMode('foot');
        landAt(r.poi.x, r.poi.z, r.poi.yaw);
        visitPOI(save, data.id);
        ui.closeSheet();
        sfx.upgrade();
        ui.toast(`${r.poi.name}에 도착!`, 'good');
        drawMinimap();
        ui.setTrapVisible(realmOf() === 'realm3');
        if (realmChanged && realmOf() === 'realm3') { ensureDinos(true); syncFarm(); }
        rememberPos(); saveNow();
      } else if (r.reason === 'locked') {
        ui.toast('포탈이 잠겨 있어요 — 차단 부품과 포탈을 먼저 확인해 주세요', 'warn');
      }
      break;
    }
    case 'enter-realm2': {
      if (!portalUnlocked(save)) {
        const pr = portalProgress(save);
        ui.toast(`차원 부품이 ${pr.need - pr.owned}개 더 필요해요 (${pr.owned}/${pr.need})`, 'warn');
        break;
      }
      if (goRealm('realm2')) ui.closeSheet(true);
      break;
    }
    case 'enter-realm4': {
      if (!portal4Unlocked(save)) {
        const pr4 = portal4Progress(save);
        ui.toast(`별빛 부품이 ${pr4.need - pr4.owned}개 더 필요해요 (${pr4.owned}/${pr4.need})`, 'warn');
        break;
      }
      if (goRealm('realm4')) ui.closeSheet(true);
      break;
    }
    case 'return-realm2': {
      if (goRealm('realm2')) ui.closeSheet(true);
      break;
    }
    case 'ride-bag': {
      if (mountDino({ source: 'bag', index: Number(data.i) })) ui.closeSheet(true);
      break;
    }
    case 'ride-farm': {
      if (mountDino({ source: 'farm', index: Number(data.i) })) ui.closeSheet(true);
      break;
    }
    case 'ride-off': dismountDino(); break;
    case 'return-island': {
      if (goRealm('island')) ui.closeSheet(true);
      break;
    }
    case 'board-boat': {
      const v = boats.get(data.id);
      if (v) { ui.closeSheet(); boardVehicle(v); }
      break;
    }
    case 'hold-bag': holdBagFish(Number(data.i)); break;
    case 'put-away': putAwayHeldFish(); break;
    case 'party-host': startPartyHost(); break;
    case 'party-public': startPartyPublic(); break;
    case 'party-join': startPartyJoin(); break;
    case 'party-copy': copyInvite(); break;
    case 'party-leave': leaveParty(); break;
    case 'sound-on': if (!save.settings.sound) toggleSound(); break;
    case 'sound-off': if (save.settings.sound) toggleSound(); break;
    case 'quality': {
      save.settings.quality = data.q === 'medium' ? 'medium' : 'high';
      applyQuality(save.settings.quality);
      saveNow();
      ui.toast(save.settings.quality === 'medium' ? '화질 보통' : '화질 고화질', 'good');
      ref();
      break;
    }
    case 'reset': {
      const t = nowMs();
      if (t - resetArm > 3500) { resetArm = t; ui.toast('한 번 더 누르면 모든 기록이 사라져요!', 'warn'); return; }
      resetArm = 0;
      clearSave(typeof localStorage !== 'undefined' ? localStorage : null);
      const old = save;
      save = defaultSave();
      save.startedAt = nowMs();
      save.lastSeenAt = nowMs();
      save.pos = { x: 30, z: 52, yaw: Math.PI };
      Object.assign(old, save);          // 참조 유지
      save = old;
      player.teleport(30, 52, Math.PI);
      ui.closeSheet();
      ui.setGold(save.gold); ui.setBagCount(0); ui.setSound(true);
      syncTank(true);
      syncPreTank(true);
      for (const [id, v] of boats) v.model.visible = ownsBoat(save, id);
      ui.toast('새로운 낚시를 시작합니다 🏝️', 'good');
      saveNow();
      break;
    }
    default: break;
  }
}

function syncTank(force = false) {
  if (!tankMgr) return;
  const sig = save.aquarium.fish.map((f) => f.id + f.cm.toFixed(1)).join('|') + '|L' + (save.aquarium.level || 1);
  if (!force && sig === tankLastSig) return;
  tankLastSig = sig;
  tankMgr.sync(save.aquarium.fish);
  if (world && world.setTankLevel) world.setTankLevel(save.aquarium.level || 1);
}

// 3세계 공룡 농장 — 세이브의 공룡 목록을 3D 울타리 목장의 공룡들과 맞춘다
function syncFarm() {
  if (!world || !save.dinoFarm) return;
  if (world.realm3) world.realm3.syncFarm(save.dinoFarm.dinos);
  // 1세계 농장은 같은 목록을 공유하되, 가까이 왔을 때만 공룡 모델을 만든다
  if (world.islandFarm) world.islandFarm.syncFarm(save.dinoFarm.dinos, { lazy: true });
}

function syncPreTank(force = false) {
  if (!preTankMgr) return;
  const sig = save.prehistoricTank.fish.map((f) => f.id + f.cm.toFixed(0)).join('|');
  if (!force && sig === preTankSig) return;
  preTankSig = sig;
  preTankMgr.sync(save.prehistoricTank.fish);
}

// 사료를 뿌리고 물고기들이 와서 받아먹는 연출
function sprinkleTank(feedId = 'normal') {
  const r = feedAquarium(save, feedId, nowMs());
  if (!r.ok) {
    ui.toast(r.reason === 'empty' ? '수조에 물고기가 없어요' : '먹이가 없어요. 사료 상점에서 사세요', 'warn');
    return false;
  }
  if (tankMgr) tankMgr.sprinkle(feedId);
  syncTank(true);
  ui.closeSheet();
  sfx.coin();
  ui.toast(`🌾 사료를 뿌렸어요 · 포만감 ${Math.round(r.fullness)}% · ${r.grew}마리 성장`, 'good');
  saveNow();
  return true;
}

function sprinklePreTank(feedId = 'normal') {
  const r = feedPrehistoricTank(save, feedId, nowMs());
  if (!r.ok) {
    ui.toast(r.reason === 'empty' ? '수조에 동물이 없어요' : '먹이가 없어요', 'warn');
    return false;
  }
  if (preTankMgr) preTankMgr.sprinkle(feedId);
  syncPreTank(true);
  ui.closeSheet();
  sfx.coin();
  ui.toast(`🦴 거대한 사료를 뿌렸어요 · 포만감 ${Math.round(r.fullness)}%`, 'good');
  saveNow();
  return true;
}

function openPrehistoric() {
  updatePrehistoricTank(save, nowMs());
  syncPreTank();
  ui.renderPrehistoric(ctx());
}

// 1인칭 ↔ 3인칭
function setViewMode(next) {
  viewMode = next || (viewMode === 'fp' ? 'tp' : 'fp');
  if (ui.setView) ui.setView(viewMode);
  if (avatar) avatar.visible = viewMode === 'tp';
  if (fpsBody) fpsBody.visible = viewMode === 'fp';
  ui.toast(viewMode === 'tp' ? '3인칭 시점 — 내 캐릭터가 보여요' : '1인칭 시점', 'good');
  sfx.click();
}

function toggleView() {
  if (ui.isSheetOpen() || catchOpen) return;
  setViewMode(viewMode === 'fp' ? 'tp' : 'fp');
}

/* ────────────────────────────── 같이하기 ────────────────────────────── */
function makeNet() {
  return new Net({
    transportFactory: netFactory || undefined,
    onStatus: (s) => {
      partyStatus = s;
      if (ui.sheetKind === 'party') ui.renderParty(partyCtx());
      ui.setPlace(placeNameAt(player.pos.x, player.pos.z), currentBiome()?.id || null,
        currentBiome() ? affinityScore(save.equipped, currentBiome().id) : null, remotes.size);
    },
    onPeers: (peers) => syncRemotePeers(peers),
    onOpEvent: (p) => handleRemoteOpEvent(p),
    onError: (e) => { partyStatus = e.message || String(e); ui.toast(partyStatus, 'bad'); },
  });
}
function clearRemoteOps() { if (remoteOps.size) { remoteOps.clear(); updateOperatorUi(true); } }

async function startPartyHost() {
  const nick = readNick();
  save.nick = nick; saveNow();
  if (net && net.active) net.stop();
  clearRemoteOps();
  net = makeNet();
  partyStatus = '방을 여는 중…';
  ui.renderParty(partyCtx());
  try {
    const code = await net.host(nick);
    partyStatus = '방이 열렸어요. 코드를 친구에게 알려 주세요!';
    ui.toast(`같이하기 방 ${code}`, 'good');
    ui.renderParty(partyCtx());
    saveNow();
  } catch (e) {
    partyStatus = e.message;
    ui.toast(e.message, 'bad');
    ui.renderParty(partyCtx());
  }
}

async function startPartyJoin() {
  const nick = readNick();
  save.nick = nick; saveNow();
  const inputEl = document.querySelector('#code-input');
  const code = inputEl ? inputEl.value : '';
  if (net && net.active) net.stop();
  clearRemoteOps();
  net = makeNet();
  partyStatus = '방을 찾는 중…';
  ui.renderParty(partyCtx());
  try {
    await net.join(code, nick);
    partyStatus = '방에 들어왔어요!';
    ui.toast('같이하기 방에 들어왔어요', 'good');
    ui.renderParty(partyCtx());
    saveNow();
  } catch (e) {
    partyStatus = e.message;
    ui.toast(e.message, 'bad');
    ui.renderParty(partyCtx());
  }
}

async function startPartyPublic() {
  const nick = readNick();
  save.nick = nick; saveNow();
  if (net && net.active) net.stop();
  clearRemoteOps();
  net = makeNet();
  partyStatus = '공용 광장에 들어가는 중…';
  ui.renderParty(partyCtx());
  try {
    await net.joinPublic(nick);
    partyStatus = '공용 광장에 들어왔어요!';
    ui.toast('공용 광장에 들어왔어요 — 같은 섬의 사람들이 보여요', 'good');
    ui.renderParty(partyCtx());
    saveNow();
  } catch (e) {
    partyStatus = e.message;
    ui.toast(e.message, 'bad');
    ui.renderParty(partyCtx());
  }
}

function inviteLinkFor(code) {
  try { return `${location.origin}${location.pathname}?room=${encodeURIComponent(code)}`; } catch (e) { return code || ''; }
}

function readNick() {
  const el = document.querySelector('#nick-input');
  const v = el && el.value ? el.value.trim().slice(0, 10) : save.nick;
  return v || '낚시꾼';
}

function copyInvite() {
  if (!net || !net.active) return;
  let link = '';
  try { link = `${location.origin}${location.pathname}?room=${encodeURIComponent(net.roomCode)}`; } catch (e) { link = net.roomCode; }
  const done = () => ui.toast(`초대 링크 복사됨: ${net.roomCode}`, 'good');
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link).then(done).catch(() => ui.toast(`방 코드 ${net.roomCode}`, 'good'));
  else ui.toast(`방 코드 ${net.roomCode}`, 'good');
}

function leaveParty() {
  if (net) net.stop();
  net = null;
  partyStatus = '';
  clearRemoteOps();
  syncRemotePeers([]);
  ui.toast('같이하기에서 나왔어요', 'good');
  ui.renderParty(partyCtx());
}

function attachNet(external) {
  net = external;
  partyStatus = '연결됨';
  ui.renderParty(partyCtx());
}

function syncRemotePeers(peers) {
  const seen = new Set();
  for (const p of peers) {
    if (!p || !p.pid) continue;
    seen.add(p.pid);
    let r = remotes.get(p.pid);
    if (!r) { r = createRemote(p.pid, p.nick); remotes.set(p.pid, r); }
    if (p.nick && r.nick !== p.nick) { r.nick = p.nick; r.tag.material.map = makeTagTexture(p.nick); r.tag.material.needsUpdate = true; }
    if (p.state) {
      r.target.set(p.state.x || 0, p.state.y || 0, p.state.z || 0);
      r.yawTarget = p.state.yaw || 0;
      r.mode = p.state.mode || 'foot';
      r.realm = ['realm2', 'realm3', 'realm4'].includes(p.state.realm) ? p.state.realm : 'island';
      r.group.visible = r.realm === realmOf();
      r.rideDino = p.state.rideDino || null;
      r.fishing = !!p.state.fish;
      r.holdId = p.state.hold || null;
      r.running = !!p.state.run;
      // 보트·동승 상태 — 운전자(rideKind 'boat')는 onBoat, 동승자는 deck(운전자 pid)로 보트 주인을 가리킨다
      r.ridingId = p.state.riding || null;
      r.rideKind = p.state.rideKind || null;
      r.deck = p.state.deck || null;
      r.speed = Number(p.state.speed) || 0;
      r.onBoat = p.state.rideKind === 'boat' && !!p.state.riding && p.state.mode !== 'foot';
      r.hasState = true;
      // 상대가 운영자 이벤트를 켜고 있으면 함께 적용된다 (상태 map에서 빠지면 꺼진 것)
      ingestRemoteOp(p.pid, p.nick, p.state.opEv);
    }
  }
  for (const [pid, r] of remotes) {
    if (!seen.has(pid)) { scene.remove(r.group); remotes.delete(pid); remoteOps.delete(pid); }
  }
  if (ui.sheetKind === 'party') ui.renderParty(partyCtx());
}

function makeTagTexture(text) {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 72;
  const c = cv.getContext('2d');
  c.fillStyle = 'rgba(10,20,26,0.72)';
  c.beginPath(); c.roundRect ? c.roundRect(4, 8, 248, 56, 16) : c.rect(4, 8, 248, 56); c.fill();
  c.fillStyle = '#ffffff';
  c.font = '700 34px system-ui, -apple-system, "Apple SD Gothic Neo", sans-serif';
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(String(text).slice(0, 10), 128, 37);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRemote(pid, nick) {
  const group = new THREE.Group();
  const hue = parseInt(pid.slice(0, 4), 36) % 360 || 200;
  const shirt = `hsl(${hue}, 55%, 45%)`;
  const avatar = buildAvatar({ shirt, pants: '#3a3f4a', hat: null });
  avatar.rotation.y = Math.PI;
  group.add(avatar);
  const rodProp = buildRodProp({ color: shirt });
  rodProp.visible = false;
  if (avatar.userData.arms && avatar.userData.arms[1]) avatar.userData.arms[1].add(rodProp);
  const tag = buildNameTag(nick || '낚시꾼');
  group.add(tag);
  const carModel = buildCar('pickup');
  carModel.visible = false;
  group.add(carModel);
  const boatModel = buildBoatModel('fisher');
  boatModel.visible = false;
  group.add(boatModel);
  // 친구가 들고 있는 물고기 (가슴 앞에 살짝 보이게)
  const heldGroup = new THREE.Group();
  heldGroup.position.set(0, 1.12, 0.34);
  heldGroup.visible = false;
  avatar.add(heldGroup);
  group.position.set(0, 0, 0);
  scene.add(group);
  return {
    pid, nick, group, avatar, tag, carModel, boatModel, heldGroup, rodProp,
    holdId: null, holdShown: null, target: new THREE.Vector3(), lastPos: new THREE.Vector3(),
    yawTarget: 0, mode: 'foot', fishing: false, hasState: false, walking: 0, running: false, realm: 'island',
    ridingId: null, rideKind: null, deck: null, onBoat: false, speed: 0,
    rideDino: null, dinoModel: null, dinoId: null, dinoSeat: null,
  };
}

function updateRemotes(dt) {
  for (const r of remotes.values()) {
    if (!r.hasState) continue;
    const k = Math.min(1, dt * 8);
    r.lastPos.copy(r.group.position);
    r.group.position.lerp(r.target, k);
    const moved = r.lastPos.distanceTo(r.group.position);
    const dy = ((r.yawTarget - r.group.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    r.group.rotation.y += dy * k;
    const myPid = net ? net.pid : '';
    // 동승자 — 친구 보트(내 보트일 수도, 다른 친구 보트일 수도)의 동승석에 앉힌다
    if (r.deck) {
      let hostModel = null;
      if (r.deck === myPid) {
        hostModel = (riding && riding.kind === 'boat' && !riding.remote) ? riding.model : null;
      } else {
        const hr = remotes.get(r.deck);
        hostModel = hr && hr.boatModel.visible ? hr.boatModel : null;
      }
      r.carModel.visible = false;
      r.boatModel.visible = false;
      if (hostModel) {
        if (r.avatar.parent !== hostModel) { hostModel.add(r.avatar); r.avatar.rotation.set(0, 0, 0); }
        r.avatar.position.set(DECK_SEAT.x, DECK_SEAT.y, DECK_SEAT.z);
        r.avatar.visible = true;
        r.tag.position.y = 3.25;
        poseAvatar(r.avatar, performance.now() / 1000, { seated: r.mode !== 'fishing', fishing: r.mode === 'fishing', casting: r.mode === 'fishing' && r.fishing === 'charge' });
        r.rodProp.visible = r.mode === 'fishing';
        r.heldGroup.visible = false;
        continue;
      }
    }
    const inCar = r.mode === 'car' && !r.deck;
    const inBoat = r.onBoat && !r.deck;
    const onDino = r.mode === 'dino' && !!r.rideDino;
    if (onDino) {
      // 친구가 탄 공룡 — 같은 종 모델을 만들어 등에 태운다
      if (r.dinoId !== r.rideDino) {
        if (r.dinoModel) r.group.remove(r.dinoModel);
        const ddef = DINOSAUR_BY_ID[r.rideDino];
        if (ddef) {
          const dm = buildDino(ddef);
          const sc = (ddef.scale || 1) * 1.15;
          dm.scale.setScalar(sc);
          const mt = measureDinoBack(ddef);
          r.dinoSeat = { y: mt.backY * sc / sc, z: mt.centerZ * sc / sc };
          r.group.add(dm);
          r.dinoModel = dm;
        } else r.dinoModel = null;
        r.dinoId = r.rideDino;
      }
    }
    if (r.dinoModel) r.dinoModel.visible = onDino;
    r.carModel.visible = inCar && !onDino;
    r.boatModel.visible = inBoat && !onDino;
    if (onDino && r.dinoModel) {
      if (r.avatar.parent !== r.dinoModel) { r.dinoModel.add(r.avatar); r.avatar.rotation.set(0, 0, 0); }
      r.avatar.position.set(0, (r.dinoSeat ? r.dinoSeat.y : 2.0) + 0.02, r.dinoSeat ? r.dinoSeat.z : 0);
      r.avatar.visible = true;
      r.tag.position.y = 4.2;
      poseAvatar(r.avatar, performance.now() / 1000, { seated: true });
      r.rodProp.visible = false;
      r.heldGroup.visible = false;
      if (r.dinoModel.userData.update) r.dinoModel.userData.update(performance.now() / 1000, moved > 0.01 ? 1.0 : 0.3);
      continue;
    }
    r.tag.position.y = inCar ? 2.9 : inBoat ? 3.2 : 2.15;
    const vehicle = inCar ? r.carModel : inBoat ? r.boatModel : null;
    if (vehicle) {
      // 차·보트 좌석에 앉힌 모습
      if (r.avatar.parent !== vehicle) {
        vehicle.add(r.avatar);
        r.avatar.position.set(0, inBoat ? 0.52 : 0.46, inBoat ? -0.9 : 0.15);
        r.avatar.rotation.set(0, 0, 0);
      }
      r.avatar.visible = true;
      poseAvatar(r.avatar, performance.now() / 1000, { seated: true });
      r.rodProp.visible = false;
      r.heldGroup.visible = false;
      continue;
    }
    if (r.avatar.parent !== r.group) {
      r.group.add(r.avatar);
      r.avatar.position.set(0, 0, 0);
      r.avatar.rotation.set(0, Math.PI, 0);
    }
    r.avatar.visible = true;
    const walkNow = moved > 0.004 ? Math.min(1, moved / Math.max(0.0001, dt) / 4.5) : 0;
    r.walking += (walkNow - r.walking) * Math.min(1, dt * 6);
    poseAvatar(r.avatar, performance.now() / 1000, {
      walk: r.walking,
      run: r.running,
      fishing: r.fishing,
      hold: !!r.holdId,
    });
    r.rodProp.visible = r.fishing;
    // 들고 있는 물고기 모델 교체·표시
    if (r.holdShown !== r.holdId) {
      r.holdShown = r.holdId;
      while (r.heldGroup.children.length) r.heldGroup.remove(r.heldGroup.children[0]);
      const def = r.holdId ? fishOf(r.holdId) : null;
      if (def) r.heldGroup.add(heldCreatureModel(def));
    }
    r.heldGroup.visible = !!r.holdId;
  }
}

/* ────────────────────────────── 미니맵 ────────────────────────────── */
// 현재 세계에 맞는 지도 그림·좌표 범위를 돌려준다
function mapView() {
  const realm = realmOf();
  const r2 = realm === 'realm2';
  const r3 = realm === 'realm3';
  const r4 = realm === 'realm4';
  const img = r4 ? (world && world.minimapRealm4) : r2 ? (world && world.minimapRealm2) : r3 ? (world && world.minimapRealm3) : (world && world.minimap);
  const span = r4 ? R4_HALF * 2 : r2 ? R2_HALF * 2 : r3 ? R3_HALF * 2 : WORLD_SIZE;
  return { img, span, half: span / 2, pts: r4 ? REALM4_POIS : r2 ? REALM2_POIS : r3 ? REALM3_POIS : POIS, r2, r3, r4, realm };
}

function drawMinimap() {
  const cv = ui.el.minimap;
  const g = cv.getContext('2d');
  const view = mapView();
  if (!g || !world || !view.img) return;
  const S = cv.width;
  g.clearRect(0, 0, S, S);
  g.save();
  g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 2, 0, Math.PI * 2); g.clip();
  g.drawImage(view.img, 0, 0, S, S);
  const toMap = (x, z) => [((x + view.half) / view.span) * S, ((z + view.half) / view.span) * S];
  // 상점은 세계별로
  if (!view.r2 && !view.r3 && !view.r4) {
    for (const s of SHOPS) {
      const [px, py] = toMap(s.x, s.z);
      g.fillStyle = 'rgba(255,207,90,0.9)';
      g.beginPath(); g.arc(px, py, 2.6, 0, Math.PI * 2); g.fill();
    }
    // 1세계 공룡 농장 — 울타리 위치와 입구 점
    {
      const [fx, fy] = toMap(ISLAND_FARM.x, ISLAND_FARM.z);
      const fr = Math.max(3, (ISLAND_FARM.fenceR / view.span) * S);
      g.strokeStyle = 'rgba(255,190,110,0.95)'; g.lineWidth = 1.4;
      g.beginPath(); g.arc(fx, fy, fr, 0, Math.PI * 2); g.stroke();
      g.fillStyle = 'rgba(255,170,90,0.95)';
      g.beginPath(); g.arc(fx, fy, 2.4, 0, Math.PI * 2); g.fill();
      const [gx, gy] = toMap(ISLAND_FARM.x + ISLAND_FARM.fenceR, ISLAND_FARM.z);
      g.fillStyle = '#ffd9a0';
      g.beginPath(); g.arc(gx, gy, 2.2, 0, Math.PI * 2); g.fill();
    }
  } else if (view.r3) {
    for (const s of REALM3_SHOPS) {
      const [px, py] = toMap(s.x, s.z);
      g.fillStyle = 'rgba(255,207,90,0.9)';
      g.beginPath(); g.arc(px, py, 2.8, 0, Math.PI * 2); g.fill();
    }
  } else if (view.r4) {
    for (const s of REALM4_SHOPS) {
      const [px, py] = toMap(s.x, s.z);
      g.fillStyle = 'rgba(255,232,138,0.95)';
      g.beginPath(); g.arc(px, py, 2.8, 0, Math.PI * 2); g.fill();
    }
  }
  // 포탈
  const portalPts = view.r4 ? [REALM4.returnPortal] : view.r3 ? [REALM3.returnPortal] : view.r2 ? [REALM2.returnPortal, REALM2.realm3Portal, REALM2.realm4Portal] : [REALM2.islandPortal];
  for (const portalPt of portalPts) {
    const [qx, qy] = toMap(portalPt.x, portalPt.z);
    g.fillStyle = portalUnlocked(save) ? '#c8a4ff' : 'rgba(200,164,255,0.45)';
    g.beginPath(); g.arc(qx, qy, 3.2, 0, Math.PI * 2); g.fill();
  }
  // 3세계 포탈이 열렸으면 반짝이는 표시
  if (view.r2 && portal4Unlocked(save)) {
    const [qx, qy] = toMap(REALM2.realm4Portal.x, REALM2.realm4Portal.z);
    g.strokeStyle = '#ffe88a'; g.lineWidth = 1.6;
    g.beginPath(); g.arc(qx, qy, 6, 0, Math.PI * 2); g.stroke();
  }
  // 친구 (같은 세계에 있는 사람만)
  for (const r of remotes.values()) {
    if ((r.realm || 'island') !== realmOf()) continue;
    const [px, py] = toMap(r.group.position.x, r.group.position.z);
    g.fillStyle = '#63b6ff';
    g.beginPath(); g.arc(px, py, 3, 0, Math.PI * 2); g.fill();
  }
  // 나
  const px = player ? player.pos.x : 0, pz = player ? player.pos.z : 0;
  const [mx, my] = toMap(px, pz);
  const yaw = mode === 'car' || mode === 'boat' ? (riding ? riding.yaw : 0) : (player ? player.yaw : 0);
  g.save();
  g.translate(mx, my);
  g.rotate(-yaw + Math.PI);
  g.fillStyle = '#fff';
  g.beginPath(); g.moveTo(0, -7); g.lineTo(5, 5); g.lineTo(0, 2.5); g.lineTo(-5, 5); g.closePath(); g.fill();
  g.restore();
  g.restore();
  // N
  g.fillStyle = 'rgba(255,255,255,0.75)';
  g.font = 'bold 10px system-ui';
  g.textAlign = 'center';
  g.fillText('N', S / 2, 12);
}

function drawFullMap(cv, c) {
  const g = cv.getContext('2d');
  const view = mapView();
  if (!g || !world || !view.img) return;
  const S = cv.width;
  g.clearRect(0, 0, S, S);
  g.drawImage(view.img, 0, 0, S, S);
  const toMap = (x, z) => [((x + view.half) / view.span) * S, ((z + view.half) / view.span) * S];
  for (const p of view.pts) {
    const [px, py] = toMap(p.x, p.z);
    g.fillStyle = 'rgba(8,20,28,0.82)';
    g.beginPath(); g.arc(px, py, 13, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 1.5; g.stroke();
    g.font = '16px system-ui, "Apple Color Emoji"';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(p.icon, px, py + 1);
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.font = 'bold 11px system-ui';
    g.fillText(p.name, px, py + 24);
  }
  const p = c && c.player ? c.player : player;
  if (p) {
    const [mx, my] = toMap(p.pos.x, p.pos.z);
    g.save();
    g.translate(mx, my);
    g.rotate(-p.yaw + Math.PI);
    g.fillStyle = '#fff';
    g.strokeStyle = '#0a1826'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, -11); g.lineTo(8, 8); g.lineTo(0, 4); g.lineTo(-8, 8); g.closePath(); g.fill(); g.stroke();
    g.restore();
  }
}

/* ────────────────────────────── 프레임 ────────────────────────────── */
function frame(ts) {
  requestAnimationFrame(frame);
  frameCount++;
  if (!lastTs) lastTs = ts;
  const dt = Math.min(0.1, Math.max(0, (ts - lastTs) / 1000));
  lastTs = ts;
  if (paused || !scene) return;
  const t = ts / 1000;
  tankDt = dt;

  const { mx, my } = axis();
  input.moveX = mx; input.moveY = my;
  input.run = keys.has('shift') || (Math.hypot(joy.x, joy.y) > 0.92);
  opUiTimer = Math.max(0, opUiTimer - dt);

  // 친구 보트 동승 — 운전은 친구가 한다: 내 좌석을 친구 보트에 맞춘다 (보트가 사라지면 안전하게 내려 준다)
  if (rideAlong && riding && riding.remote) {
    if (!syncDeckRide(dt)) leaveDeck({ reason: 'host-left' });
  }

  if (op.active && mode === 'foot' && player) {
    updateOperatorFlight(dt, mx, my);
    input.lookX = 0; input.lookY = 0;
    input.jump = false;
    applyCameraWithView();
    rememberPos();
  } else if (mode === 'foot' && player) {
    player.update(dt, input, world.colliders);
    input.lookX = 0; input.lookY = 0;
    input.jump = false;
    applyCameraWithView();
    if (player.moving) save.stats.distance += player.speedNow * dt;
    rememberPos();
  } else if ((mode === 'car' || mode === 'boat') && riding) {
    const steer = mx + (keys.has('a') ? -1 : 0) + (keys.has('d') ? 1 : 0);
    const throttle = input.pedal || (Math.abs(my) > 0.05 ? my : (keys.has('w') ? 1 : keys.has('s') ? -1 : 0));
    const isDeck = !!riding.remote;      // 친구 보트 동승자 — 운전은 친구가 한다
    if (!isDeck) riding.update(dt, { throttle, steer: Math.max(-1, Math.min(1, steer)) }, world.colliders);
    if (isDeck && viewMode === 'fp') {
      // 동승자 1인칭 — 좌석에서 보트 앞을 보고, 드래그로 둘러본다
      const lx = input.lookX || 0, ly = input.lookY || 0;
      player.yaw -= lx * 0.0026;
      player.pitch = Math.max(-1.15, Math.min(1.05, player.pitch - ly * 0.0024));
      input.lookX = 0; input.lookY = 0;
      player.applyCamera(camera);
    } else {
      input.lookX = 0; input.lookY = 0;
      // 추적 카메라
      const back = riding.kind === 'boat' ? 15 : 10.5;
      const up = riding.kind === 'boat' ? 7 : 4.6;
      const ang = riding.yaw + Math.PI + cameraOrbit;
      const cx = riding.pos.x + Math.sin(ang) * back;
      const cz = riding.pos.z + Math.cos(ang) * back;
      const cy = riding.pos.y + up;
      _tmpCam.set(cx, cy, cz);
      camera.position.lerp(_tmpCam, Math.min(1, dt * 6));
      camera.lookAt(riding.pos.x, riding.pos.y + (riding.kind === 'boat' ? 2.2 : 1.6), riding.pos.z);
    }
    ui.setVehicle(isDeck ? `${rideAlong.nick}의 보트 · 동승` : riding.def.name, riding.speedKmh());
    if (!isDeck) save.pos = { x: +riding.pos.x.toFixed(2), z: +riding.pos.z.toFixed(2), yaw: +riding.yaw.toFixed(3) };
  } else if (mode === 'dino' && mount) {
    player.yaw -= (input.lookX || 0) * 0.0026;
    player.pitch = Math.max(-1.0, Math.min(0.9, player.pitch - (input.lookY || 0) * 0.0024));
    input.lookX = 0; input.lookY = 0;
    updateMount(dt, mx, my, t);
  } else if (mode === 'fishing' && player) {
    if (riding && riding.kind === 'boat') {
      if (riding.remote) camera.position.set(player.pos.x, player.camY, player.pos.z);
      else camera.position.set(riding.pos.x, riding.pos.y + 1.65, riding.pos.z);
      camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ');
    } else {
      applyCameraWithView();
    }
    input.lookX = 0; input.lookY = 0;
  }

  // 낚시 업데이트
  if (mode === 'fishing' && session && !catchOpen && !ui.isSheetOpen()) {
    // 운영자 이벤트(내 것·같이하기로 전달받은 것)는 낚시 중에도 바로 반영된다
    session.opLuck = opLuck(); session.opFossil = opFossil(); session.opGold = opGold();
    session.opPortal = opPortal(); session.opGiant = opGiant(); session.opFast = opFast();
    session.update(dt);
    handleEvents(session.drain());
    const snap = session.snapshot();
    if (snap.phase !== lastPhase) {
      lastPhase = snap.phase;
      ui.setPhase(snap.phase, snap);
      if (snap.phase === 'fight') { session.setReel(true); }
    }
    if (snap.phase === PHASE.CHARGE) ui.setPower(snap.power);
    if (snap.phase === PHASE.FIGHT) { ui.setFight(snap); }
    updateBobber(dt, snap);
  } else if (mode === 'fishing' && session && ui.isSheetOpen()) {
    // 시트가 열리면 잠시 멈춤
  }

  // 세계·연출
  camera.userData.shake = Math.max(0, (camera.userData.shake || 0) - dt * 0.6);
  if (camera.userData.shake > 0) {
    camera.position.x += (Math.random() - 0.5) * camera.userData.shake;
    camera.position.y += (Math.random() - 0.5) * camera.userData.shake;
  }
  world.update(dt, t, riding ? riding.pos : (player ? player.pos : null), camera.position);
  updateLavaAndHp(dt);
  updateDinoSystem(dt);
  updateOperatorUi();
  updateFishShow(dt);
  updateFossilShow(dt);
  updatePortalShow(dt);
  updateAvatar(dt, t);
  if (hold) hold.update(dt, t);
  if (dbgFish) {
    if (dbgFish.userData.update) dbgFish.userData.update(t);
  }
  updateRemotes(dt);

  // 낚싯대 자세·낚싯줄
  if (rod) {
    rod.update(dt, t, {
      mode,
      phase: mode === 'fishing' && session ? session.phase : null,
      power: session ? session.power : 0,
      tension: session ? session.tension : 0,
      reelOn: session ? session.reelOn : false,
      moving: !!player && player.moving,
      holding: !!(hold && hold.holding) || viewMode === 'tp',
    });
  }

  // 파티클·항적·발광 입자
  if (vfx) {
    vfx.update(dt, t);
    vfx.setAmbient(world.atmo ? world.atmo.key : 'land', riding ? riding.pos : (player ? player.pos : null), camera.position);
    if (riding && riding.kind === 'boat' && riding.model) {
      (riding.model.userData.wake || riding.model).getWorldPosition(_tmpWake);
      (riding.model.userData.bow || riding.model).getWorldPosition(_tmpBow);
      vfx.boatWake(_tmpWake, _tmpBow, riding.speed, t);
    } else if (riding && riding.kind === 'car' && riding.model && riding.model.userData.exhaust) {
      riding.model.userData.exhaust.getWorldPosition(_tmpEx);
      vfx.carFx(_tmpEx, riding.speed, true, dt);
    }
  }

  // 낚시 중 화각 연출 (캐스팅·파이팅)
  if (camera) {
    const want = mode === 'fishing'
      ? (session && session.phase === PHASE.FIGHT ? 66 : (session && session.phase === PHASE.CAST ? 76 : 72))
      : 72;
    if (Math.abs(camera.fov - want) > 0.05) {
      camera.fov += (want - camera.fov) * Math.min(1, dt * 5);
      camera.updateProjectionMatrix();
    }
  }

  if (ripple && ripple.visible) {
    ripple.scale.multiplyScalar(1 + dt * 1.8);
    ripple.material.opacity = Math.max(0, ripple.material.opacity - dt * 1.5);
    if (ripple.material.opacity <= 0) ripple.visible = false;
  }

  // UI 갱신
  statusTimer += dt;
  if (statusTimer > 0.25) {
    statusTimer = 0;
    const b = currentBiome();
    const name = placeNameAt(player ? player.pos.x : 0, player ? player.pos.z : 0);
    ui.setPlace(name, b ? b.id : null, b ? affinityScore(save.equipped, b.id) : null, remotes.size);
    near = findNear();
    if (mode === 'foot' && near) {
      const key = isTouch ? '✋' : 'E';
      const verb = near.kind === 'shop' || near.kind === 'shop2' || near.kind === 'shop3' || near.kind === 'shop4' ? '열기' : near.kind === 'dinoFarm' ? '열기' : near.kind === 'car' || near.kind === 'boat' ? '타기' : near.kind === 'deck' ? '🚤 같이 타기' : near.kind === 'tank' ? '수조 보기' : near.kind === 'pre' ? '전시관 보기' : near.kind === 'portal' ? (realmOf() === 'realm2' ? '1세계로 귀환' : (portalUnlocked(save) ? '2세계로 들어가기' : `차원 부품 ${portalProgress(save).owned}/3 · 포탈 보기`)) : near.kind === 'portal3' ? '선사시대 포탈' : near.kind === 'portal3back' ? '2세계로 귀환' : near.kind === 'portal4' ? (portal4Unlocked(save) ? '🌌 3세계로 들어가기' : `별빛 부품 ${portal4Progress(save).owned}/10 · 포탈 보기`) : near.kind === 'portal4back' ? '2세계로 귀환' : '보트 고르기';
      ui.setPrompt(`${near.name} · ${verb}`, key);
    } else if (!ui.isSheetOpen()) ui.setPrompt(null);
  }
  minimapTimer += dt;
  if (minimapTimer > 0.35) { minimapTimer = 0; drawMinimap(); }
  aquaTimer += dt;
  if (aquaTimer > 2) { aquaTimer = 0; updateAquarium(save, nowMs()); updatePrehistoricTank(save, nowMs()); syncTank(); syncPreTank(); }

  // 네트워크
  if (net && net.active) {
    const pos = riding ? riding.pos : player.pos;
    net.setLocal({
      x: +pos.x.toFixed(2), z: +pos.z.toFixed(2), y: +(riding ? riding.pos.y : player.pos.y).toFixed(2),
      yaw: +(riding ? riding.yaw : player.yaw).toFixed(3), mode,
      fish: mode === 'fishing' && session ? session.phase : null,
      riding: riding ? riding.id : null,
      rideKind: riding ? riding.kind : null,
      rideDino: mount ? mount.def.id : null,
      deck: rideAlong ? rideAlong.pid : null,     // 친구 보트 동승 중이면 보트 주인의 pid
      speed: +(riding && riding.speed ? riding.speed : 0).toFixed(1),
      hold: heldFish ? heldFish.id : null,
      run: !!player && player.running && player.moving,
      view: viewMode,
      realm: realmOf(),
      opEv: opEvPayload(),      // 진행 중인 운영자 이벤트 — 새로 들어온 사람도 다음 상태로 받는다
    });
    net.tick(dt);
  }

  // 그림자 맵은 2048 PCFSoft 고화질 그대로 유지하되, 매 프레임 대신 한 프레임 건너 갱신한다
  // (그림자 패스 드로우 콜·삼각형을 절반으로 → CPU·발열 부담 감소, 1프레임 지연은 눈에 띄지 않는다)
  if (renderer.shadowMap.enabled) {
    shadowFrame ^= 1;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = shadowFrame === 0;
  }
  renderer.render(scene, camera);
  adaptResolution();

  saveTimer += dt;
  if (saveTimer > 15) { saveTimer = 0; rememberPos(); writeSave(typeof localStorage !== 'undefined' ? localStorage : null, save); }
}

// 내 캐릭터 — 3인칭·탑승석·낚시 자세
function updateAvatar(dt, t) {
  if (!avatar || !player) return;
  if (mode === 'dino' && mount) {
    if (avatar.parent !== mount.model) { mount.model.add(avatar); avatar.rotation.set(0, 0, 0); }
    avatar.position.set(0, mount.seatY / mount.scale + 0.02, mount.seatZ / mount.scale);
    avatar.rotation.set(0, 0, 0);
    avatar.visible = true;
    poseAvatar(avatar, t, { seated: true });
    if (avatarRod) avatarRod.visible = false;
    if (avatarFish) avatarFish.visible = false;
    if (fpsBody) fpsBody.visible = false;
    return;
  }
  const inVehicle = (mode === 'car' || mode === 'boat') && riding;
  const deckRide = !!(rideAlong && riding && riding.remote);
  if (deckRide) {
    // 친구 보트 동승 — 내 모습은 친구 보트의 동승석에 (3인칭일 때만)
    const host = remotes.get(rideAlong.pid);
    const model = host ? host.boatModel : null;
    if (model) {
      if (avatar.parent !== model) { model.add(avatar); avatar.rotation.set(0, 0, 0); }
      avatar.position.set(DECK_SEAT.x, DECK_SEAT.y, DECK_SEAT.z);
      avatar.visible = viewMode === 'tp';
      poseAvatar(avatar, t, { seated: mode !== 'fishing', fishing: mode === 'fishing', casting: !!(session && session.phase === PHASE.CHARGE) });
    } else avatar.visible = false;
  } else if (inVehicle) {
    const model = riding.model;
    if (model && avatar.parent !== model) {
      model.add(avatar);
      const boat = riding.kind === 'boat';
      avatar.position.set(0, boat ? 0.52 : 0.46, boat ? -0.9 : 0.15);
      avatar.rotation.set(0, 0, 0);
    }
    avatar.visible = true;
    poseAvatar(avatar, t, { seated: true });
  } else {
    if (avatar.parent !== scene) scene.add(avatar);
    avatar.visible = viewMode === 'tp';
    avatar.position.set(player.pos.x, player.pos.y, player.pos.z);
    avatar.rotation.y = player.yaw + Math.PI;
    poseAvatar(avatar, t, {
      walk: player.moving ? (player.running ? 1 : 0.6) : 0,
      run: player.running,
      fishing: mode === 'fishing',
      casting: !!(session && session.phase === PHASE.CHARGE),
      hold: !!(hold && hold.holding),
    });
  }
  if (avatarRod) avatarRod.visible = mode === 'fishing';
  // 들고 있는 물고기를 3인칭에서도 손에 쥐여 준다
  if (avatarFish) {
    const want = viewMode === 'tp' && heldFish ? heldFish.id : null;
    if (avatarFish.userData.id !== want) {
      avatarFish.userData.id = want;
      while (avatarFish.children.length) avatarFish.remove(avatarFish.children[0]);
      const def = want ? fishOf(want) : null;
      if (def) avatarFish.add(heldCreatureModel(def, 0.45 / 0.42));
    }
    avatarFish.visible = !!want;
  }
  if (fpsBody) {
    fpsBody.visible = viewMode === 'fp' && !(hold && hold.holding) && !inVehicle && !deckRide && player.pitch < -0.32;
    fpsBody.position.y = Math.sin(player.bobPhase) * 0.012 * player.bobAmp;
  }
}

function applyCameraWithView() {
  if (!player) return;
  if (viewMode !== 'tp') { player.applyCamera(camera); return; }
  const pitch = Math.max(-1.1, Math.min(0.9, player.pitch));
  const tx = player.pos.x, ty = player.camY - 0.1, tz = player.pos.z;
  const bx = Math.sin(player.yaw), bz = Math.cos(player.yaw);
  // 건물·나무에 파묻히지 않게 뒤쪽으로 물러설 거리를 줄여 간다
  let d = 4.6;
  const colliders = (world && world.colliders) || [];
  for (let s = 1.0; s <= 5.0; s += 0.35) {
    const px = tx + bx * s * Math.cos(pitch);
    const pz = tz + bz * s * Math.cos(pitch);
    let blocked = false;
    for (const c of colliders) {
      if (Math.hypot(px - c.x, pz - c.z) < (c.r || 1) + 0.5) { blocked = true; break; }
    }
    if (blocked) { d = Math.max(1.0, s - 0.35); break; }
    d = s;
  }
  const back = Math.cos(pitch) * d;
  const cx = tx + bx * back;
  const cz = tz + bz * back;
  const cy = ty + 0.35 - Math.sin(pitch) * d * 0.92;
  let groundY = 0;
  try { groundY = groundHeightAt(cx, cz); } catch (e) { groundY = -10; }
  camera.position.set(cx, Math.max(cy, groundY + 0.6), cz);
  camera.lookAt(tx, ty + 0.1, tz);
}

/* ────────────────────────────── 운영자 모드('샘플보기') ────────────────────────────── */
// 이벤트 만료 시각 = 내가 켠 것(로컬)과 같이하기로 전달받은 것(원격) 중 늦은 쪽
function opUntil(id, now = nowMs()) {
  let t = (op.buffs[id] || 0) > now ? op.buffs[id] : 0;
  for (const r of remoteOps.values()) { const e = r.exp ? (r.exp[id] || 0) : 0; if (e > t) t = e; }
  return t;
}
function opRemoteActive(now = nowMs()) {
  for (const r of remoteOps.values()) {
    if (!r.exp) continue;
    for (const e of OP_EVENTS) if ((r.exp[e.id] || 0) > now) return true;
  }
  return false;
}
function opLocalActive(now = nowMs()) { return OP_EVENTS.some((e) => (op.buffs[e.id] || 0) > now); }
function opLuck() {
  const now = nowMs();
  return (opUntil('luck', now) > now ? 1 : 0)
    + (opUntil('fever', now) > now ? 0.8 : 0)
    + (opUntil('legend', now) > now ? 2.6 : 0);
}
function opFossil() {
  const now = nowMs();
  let m = 1;
  if (opUntil('fossil', now) > now) m *= 3;
  if (opUntil('rush', now) > now) m *= 6;
  return m;
}
function opGold() {
  const now = nowMs();
  let m = 1;
  if (opUntil('gold', now) > now) m *= 2;
  if (opUntil('fever', now) > now) m *= 1.5;
  if (opUntil('giant', now) > now) m *= 1.25;
  return m;
}
function opPortal() { return opUntil('portal') > nowMs() ? 3 : 1; }
function opGiant() { return opUntil('giant') > nowMs() ? 1.9 : 1; }
function opFast() { return opUntil('fastbite') > nowMs() ? 0.28 : 1; }
function opDinoActive() { return opUntil('dino') > nowMs(); }
function operatorInfo() {
  const now = nowMs();
  const buffs = OP_EVENTS.map((e) => ({ id: e.id, name: e.name, remain: Math.max(0, opUntil(e.id, now) - now) })).filter((b) => b.remain > 0);
  return {
    active: op.active, buffs, luck: opLuck(), fossil: opFossil(), gold: opGold(),
    portal: opPortal(), giant: opGiant(), fast: opFast(), dino: opDinoActive(),
    remote: opRemoteActive(now), local: opLocalActive(now),
  };
}
// 지금 켜져 있는 내 이벤트를 state 패킷에 실을 형태로 { 이벤트id: 남은ms }
function opEvPayload() {
  const now = nowMs();
  const out = {};
  for (const e of OP_EVENTS) { const remain = (op.buffs[e.id] || 0) - now; if (remain > 0) out[e.id] = Math.round(remain); }
  return Object.keys(out).length ? out : null;
}
// 내가 이벤트를 켜거나 끄는 순간 방·공용 광장의 모든 사람에게 즉시 알린다
function broadcastOpEvent(id, remain) {
  if (!net || !net.active) return false;
  const ev = OP_EVENTS.find((e) => e.id === id);
  return net.send({ t: 'op-event', p: { pid: net.pid, nick: save.nick || '', id, remain: Math.max(0, Math.round(remain)), name: ev ? ev.name : id } });
}
// 상대(운영자)의 이벤트 상태를 받아들인다 — 상태 map에서 사라진 이벤트는 꺼진 것이다
function ingestRemoteOp(pid, nick, ev, { quiet = false } = {}) {
  if (!pid) return;
  const now = nowMs();
  const prev = remoteOps.get(pid);
  const exp = {};
  const fresh = [], ended = [];
  if (ev && typeof ev === 'object') {
    for (const e of OP_EVENTS) {
      const r = Number(ev[e.id]);
      if (!Number.isFinite(r) || r <= 0) continue;
      exp[e.id] = now + Math.min(r, OP_EV_MAX_MS);
      if (!(prev && (prev.exp && prev.exp[e.id] || 0) > now + 600)) fresh.push(e);
    }
  }
  if (prev && prev.exp) for (const e of OP_EVENTS) if ((prev.exp[e.id] || 0) > now + 600 && !exp[e.id]) ended.push(e);
  remoteOps.set(pid, { exp, nick: nick || (prev && prev.nick) || '', at: now });
  if (!quiet) {
    for (const e of fresh) { ui.toast(`🎉 운영자 이벤트: ${e.toast} (${Math.round((exp[e.id] - now) / 1000)}초)`, 'good'); }
    for (const e of ended) ui.toast(`운영자 이벤트 종료: ${e.name}`, 'warn');
    if (fresh.length || ended.length) { updateOperatorUi(true); if (fresh.length) sfx.upgrade(); }
  }
}
function handleRemoteOpEvent(p) {
  if (!p || !p.id) return;
  const ev = OP_EVENTS.find((e) => e.id === p.id);
  if (!ev) return;
  const remain = Math.max(0, Math.round(Number(p.remain) || 0));
  const prev = remoteOps.get(p.pid) || { exp: {}, nick: '' };
  const exp = { ...(prev.exp || {}) };
  if (remain > 0) exp[p.id] = nowMs() + Math.min(remain, OP_EV_MAX_MS); else delete exp[p.id];
  remoteOps.set(p.pid, { exp, nick: p.nick || prev.nick || '', at: nowMs() });
  if (remain > 0) {
    ui.toast(`🎉 운영자 이벤트: ${ev.toast} (${Math.round(remain / 1000)}초)`, 'good');
    sfx.upgrade();
  } else {
    ui.toast(`운영자 이벤트 종료: ${ev.name}`, 'warn');
  }
  updateOperatorUi(true);
}
function updateOperatorUi(force = false) {
  if (!force && opUiTimer > 0) return;
  opUiTimer = 0.3;
  ui.setOperatorUi(operatorInfo());
}
function openSampleView() {
  initAudio(); sfx.click();
  if (op.active) { deactivateOperator(); return; }
  sampleError = '';
  ui.renderSampleView({ ...ctx(), sampleError });
}
let sampleLastSubmit = { key: '', at: 0 };
function submitSampleCode(raw) {
  const code = normalizeSampleCode(raw);
  // 폼 제출과 Enter 키가 같은 순간에 두 번 들어와도 한 번만 처리한다
  const stamp = nowMs();
  if (code && code === sampleLastSubmit.key && stamp - sampleLastSubmit.at < 250) return op.active;
  sampleLastSubmit = { key: code, at: stamp };
  if (code === OP_CODE_KEY) { sampleError = ''; activateOperator(); return true; }
  sampleError = '문구가 일치하지 않아요. 다시 확인해 주세요';
  ui.toast(sampleError, 'warn');
  try { ui.renderSampleView({ ...ctx(), sampleError }); } catch (e) { /* noop */ }
  return false;
}
function activateOperator() {
  op.active = true;
  op.buffs = Object.fromEntries(OP_EVENTS.map((e) => [e.id, 0]));
  if (mount) dismountDino(true);
  if (mode === 'fishing') exitFishing();
  if (riding) { riding.speed = 0; riding = null; ui.setVehicle('', 0); }
  if (rideAlong) { rideAlong = null; const sh = nearestShoreSpot(player.pos.x, player.pos.z); landAt(sh.x, sh.z, player.yaw); }
  mode = 'foot';
  ui.setMode('foot');
  if (hold && hold.holding) putAwayHeldFish();
  const gh = groundHeightAt(player.pos.x, player.pos.z);
  const base = Number.isFinite(gh) ? Math.max(gh, 0) : 0;
  player.pos.y = Math.max(player.pos.y, base) + 7;
  player.camY = player.pos.y + player.eyeHeight;
  opTouchUp = opTouchDown = opSpaceHeld = false;
  ui.closeSheet(true);
  updateOperatorUi(true);
  ui.toast("✨ 운영자 모드 ON! 하늘을 날 수 있어요 — 다시 돌아가려면 설정에서 '샘플보기'를 다시 클릭하세요", 'good');
  sfx.upgrade();
  vibrate([20, 40, 20]);
  saveNow();
  return true;
}
function deactivateOperator() {
  op.active = false;
  opTouchUp = opTouchDown = opSpaceHeld = false;
  // 지형 위로 안전 착지 (물·용암·충돌체 위였다면 가까운 안전한 땅으로)
  const p = safeSpotNear(player.pos.x, player.pos.z, player.yaw);
  if (spotBlocked(p.x, p.z)) {
    const fb = realmOf() === 'realm4' ? REALM4.spawn : realmOf() === 'realm2' ? REALM2.spawn : realmOf() === 'realm3' ? REALM3.spawn : { x: SPAWN_X, z: SPAWN_Z, yaw: Math.PI };
    landAt(fb.x, fb.z, fb.yaw);
  } else {
    player.teleport(p.x, p.z, p.yaw);
  }
  const gy = groundHeightAt(player.pos.x, player.pos.z);
  if (Number.isFinite(gy) && player.pos.y < gy) { player.pos.y = gy; player.camY = gy + player.eyeHeight; }
  player.vy = 0;
  ui.closeSheet(true);
  updateOperatorUi(true);
  ui.toast('🏝️ 운영자 모드를 종료했어요 — 일반 플레이어로 돌아왔어요 (진행 중 이벤트는 계속돼요)', 'good');
  sfx.coin();
  saveNow();
  return true;
}
function triggerOperatorEvent(id) {
  const ev = OP_EVENTS.find((e) => e.id === id);
  if (!ev) return false;
  if (!op.active) { ui.toast('운영자 모드에서만 이벤트를 켤 수 있어요', 'warn'); return false; }
  const now = nowMs();
  // 이미 켜져 있는 이벤트를 다시 누르면 끈다 (같이하는 사람에게도 즉시 종료 전달)
  if ((op.buffs[id] || 0) > now) {
    op.buffs[id] = 0;
    ui.toast(`이벤트 종료: ${ev.name}`, 'warn');
    sfx.click();
    broadcastOpEvent(id, 0);
    updateOperatorUi(true);
    return true;
  }
  op.buffs[id] = now + ev.dur;
  ui.toast(`${ev.toast} (${Math.round(ev.dur / 1000)}초)${net && net.active ? ' · 같이하는 사람에게도 적용!' : ''}`, 'good');
  sfx.upgrade();
  vibrate([20, 30, 20]);
  broadcastOpEvent(id, ev.dur);
  updateOperatorUi(true);
  return true;
}
// 운영자 비행: 카메라 방향 기준의 빠른 수평 이동 + 상승/하강
function updateOperatorFlight(dt, mx, my) {
  const speed = 24, vSpeed = 14;
  const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
  const rx = Math.cos(player.yaw), rz = -Math.sin(player.yaw);
  player.pos.x += (fx * my + rx * mx) * speed * dt;
  player.pos.z += (fz * my + rz * mx) * speed * dt;
  const up = (opTouchUp || opSpaceHeld) ? 1 : 0, down = (keys.has('shift') || opTouchDown) ? 1 : 0;
  player.pos.y += (up - down) * vSpeed * dt;
  const realm = realmOf();
  const half = realm === 'realm2' ? R2_HALF : realm === 'realm3' ? R3_HALF : realm === 'realm4' ? R4_HALF : WORLD_SIZE / 2;
  const lim = half - 28;
  player.pos.x = Math.max(-lim, Math.min(lim, player.pos.x));
  player.pos.z = Math.max(-lim, Math.min(lim, player.pos.z));
  const gh = groundHeightAt(player.pos.x, player.pos.z);
  const minY = (Number.isFinite(gh) ? Math.max(gh, -1.2) : 0) + 0.3;
  if (player.pos.y < minY) player.pos.y = minY;
  if (player.pos.y > 110) player.pos.y = 110;
  player.vy = 0;
  player.onGround = false;
  player.moving = Math.hypot(mx, my) > 0.1;
  player.bobAmp = 0;
  player.camY = player.pos.y + player.eyeHeight;
  save.pos = { x: +player.pos.x.toFixed(2), z: +player.pos.z.toFixed(2), yaw: +player.yaw.toFixed(3) };
}

/* ────────────────────────────── 공룡 탑승 (2m 이상만) ────────────────────────────── */
const _dinoMetricsCache = new Map();
// 공룡 모델의 등 높이·몸통 중심을 잡는다 (등에 앉을 자리 계산)
function measureDinoBack(def) {
  if (_dinoMetricsCache.has(def.id)) return _dinoMetricsCache.get(def.id);
  const g = buildDino(def);
  if (g.userData.update) g.userData.update(0, 0.2);
  g.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(g);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  let backY = box.min.y + size.y * 0.62;
  let best = -Infinity;
  const v = new THREE.Vector3();
  const xr = Math.max(0.2, size.x * 0.28), zr = Math.max(0.25, size.z * 0.16);
  g.traverse((o) => {
    if (!o.isMesh || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return;
    const pa = o.geometry.attributes.position;
    const step = Math.max(1, Math.floor(pa.count / 300));
    for (let i = 0; i < pa.count; i += step) {
      v.fromBufferAttribute(pa, i).applyMatrix4(o.matrixWorld);
      if (Math.abs(v.x - center.x) <= xr && Math.abs(v.z - center.z) <= zr && v.y > best) best = v.y;
    }
  });
  if (Number.isFinite(best) && best > box.min.y) backY = best;
  const out = { backY, centerZ: center.z, len: size.z, height: size.y };
  _dinoMetricsCache.set(def.id, out);
  return out;
}

function mountBlockedAt(x, z) {
  const realm = realmOf();
  const lim = (realm === 'realm2' ? R2_HALF : realm === 'realm3' ? R3_HALF : realm === 'realm4' ? R4_HALF : WORLD_SIZE / 2) - 18;
  if (Math.abs(x) > lim || Math.abs(z) > lim) return true;
  const g = groundHeightAt(x, z);
  if (!Number.isFinite(g) || g < -0.95) return true;
  if (realm === 'realm2' && realm2IsLava(x, z)) return true;
  for (const c of (world && world.colliders) || []) {
    if (c.hw != null && c.hd != null) {
      const dx = x - c.x, dz = z - c.z;
      const co = Math.cos(c.rot || 0), si = Math.sin(c.rot || 0);
      const lx = dx * co - dz * si, lz = dx * si + dz * co;
      if (Math.abs(lx) < c.hw + 1.0 && Math.abs(lz) < c.hd + 1.0) return true;
    } else if (Math.hypot(x - c.x, z - c.z) < (c.r || 1) + 1.0) return true;
  }
  return false;
}

function mountDino({ source = 'bag', index = 0 } = {}) {
  if (op.active) { ui.toast('운영자 모드에서는 공룡을 탈 수 없어요', 'warn'); return false; }
  const list = source === 'farm' ? ((save.dinoFarm && save.dinoFarm.dinos) || []) : save.bag;
  const it = list[index];
  const def = it && DINOSAUR_BY_ID[it.id];
  if (!def) { ui.toast('탈 공룡을 찾지 못했어요', 'warn'); return false; }
  if (!isDinoRideable(it.cm)) {
    ui.toast(`🐾 ${def.name}(${(it.cm / 100).toFixed(1)}m)는 2m 미만이라 탈 수 없어요 — 2m 이상만 탑승 가능!`, 'warn');
    return false;
  }
  if (mode === 'fishing') exitFishing();
  if (riding) { riding.speed = 0; riding = null; ui.setVehicle('', 0); }
  rideAlong = null;
  if (mount) dismountDino(true);
  if (hold && hold.holding) putAwayHeldFish();
  const model = buildDino(def);
  const sizeT = Math.max(0, Math.min(1, (it.cm - def.minCm) / Math.max(1, def.maxCm - def.minCm)));
  const sc = (def.scale || 1) * 1.15 * (0.86 + sizeT * 0.28);
  model.scale.setScalar(sc);
  const mt = measureDinoBack(def);
  const seatY = mt.backY * sc;
  const seatZ = mt.centerZ * sc;
  const g0 = groundHeightAt(player.pos.x, player.pos.z);
  const startY = Number.isFinite(g0) ? g0 : 0;
  model.position.set(player.pos.x, Math.max(startY, 0) + 0.02, player.pos.z);
  model.rotation.y = player.yaw + Math.PI;
  scene.add(model);
  const sauropod = ['brachio', 'apato', 'diplo', 'argentino'].includes(def.dinoKind);
  const speedBase = sauropod ? 6.2 : (def.requiredTrap >= 4 ? 7.6 : 5.8);
  mount = {
    def, cm: it.cm, source, index, model, scale: sc, seatY, seatZ,
    x: player.pos.x, z: player.pos.z, yaw: model.rotation.y,
    walk: speedBase, run: speedBase * 1.75,
    radius: Math.max(1.3, Math.min(2.8, sc * 0.55)),
    moving: 0, speedNow: 0,
  };
  mode = 'dino';
  ui.setMode('dino');
  ui.setVehicle(`${def.name} · ${(it.cm / 100).toFixed(1)}m`, 0);
  ui.setRideBar(true, `${def.icon || '🦖'} ${def.name}(${(it.cm / 100).toFixed(1)}m) 탑승 중 — 조이스틱/WASD 이동 · 내려서 낚시`);
  setViewMode('tp');
  player.pos.set(mount.x, startY, mount.z);
  player.vy = 0; player.onGround = true;
  input.moveX = 0; input.moveY = 0;
  sfx.upgrade(); vibrate([20, 40, 20]);
  ui.toast(`🦖 ${def.name}(${(it.cm / 100).toFixed(1)}m) 등에 올랐어요! 조이스틱·WASD로 몰고 내리기 버튼으로 내려요`, 'good');
  rememberPos();
  return true;
}

function dismountDino(silent = false) {
  if (!mount) return false;
  const m = mount;
  const realm = realmOf();
  const ok = (x, z) => player.canStandAt(x, z, world.colliders) && groundHeightAt(x, z) > -1.05 && groundHeightAt(x, z) < 80 && !(realm === 'realm2' && realm2IsLava(x, z));
  const cy = Math.cos(m.yaw), sy = Math.sin(m.yaw);
  const cands = [
    [m.x + cy * 2.8, m.z - sy * 2.8], [m.x - cy * 2.8, m.z + sy * 2.8],
    [m.x - sy * 3.2, m.z - cy * 3.2], [m.x + sy * 3.2, m.z + cy * 3.2],
  ];
  let spot = null;
  for (const [x, z] of cands) { if (ok(x, z)) { spot = { x, z }; break; } }
  if (!spot) {
    for (let r = 3.5; r <= 26 && !spot; r += 2) {
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2 + r * 0.2;
        const x = m.x + Math.cos(a) * r, z = m.z + Math.sin(a) * r;
        if (ok(x, z)) { spot = { x, z }; break; }
      }
    }
  }
  if (!spot) spot = { x: m.x, z: m.z };
  if (avatar && avatar.parent === m.model) scene.add(avatar);
  scene.remove(m.model);
  mount = null;
  mode = 'foot';
  ui.setMode('foot');
  ui.setRideBar(false);
  ui.setVehicle('', 0);
  player.teleport(spot.x, spot.z, player.yaw);
  input.moveX = 0; input.moveY = 0;
  rememberPos(); saveNow();
  if (!silent) {
    ui.toast(`🦖 ${m.def.name}에서 내렸어요`, 'good');
    sfx.click();
  }
  return true;
}

function updateMount(dt, mx, my, t) {
  if (!mount) return;
  const m = mount;
  const run = keys.has('shift') || Math.hypot(mx, my) > 0.92;
  const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
  const rx = Math.cos(player.yaw), rz = -Math.sin(player.yaw);
  let dx = fx * my + rx * mx, dz = fz * my + rz * mx;
  const len = Math.hypot(dx, dz);
  if (len > 0.08) {
    dx /= len; dz /= len;
    const targetYaw = Math.atan2(dx, dz);
    const diff = ((targetYaw - m.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    m.yaw += diff * Math.min(1, dt * 7);
    const sp = (run ? m.run : m.walk) * Math.min(1, len);
    const nx = m.x + dx * sp * dt, nz = m.z + dz * sp * dt;
    if (!mountBlockedAt(nx, m.z)) m.x = nx;
    if (!mountBlockedAt(m.x, nz)) m.z = nz;
    m.speedNow = sp;
    m.moving = 1;
  } else {
    m.speedNow = 0;
    m.moving = 0;
  }
  const g = groundHeightAt(m.x, m.z);
  const gy = Number.isFinite(g) ? g : 0;
  const bob = m.moving ? Math.abs(Math.sin(t * (run ? 7.6 : 4.8))) * 0.07 : 0;
  m.model.position.set(m.x, gy + 0.02 + bob, m.z);
  m.model.rotation.y = m.yaw;
  if (m.model.userData.update) m.model.userData.update(t, m.moving ? (run ? 1.6 : 1.0) : 0.32);
  player.pos.set(m.x, gy, m.z);
  player.vy = 0; player.onGround = true;
  player.camY = m.model.position.y + m.seatY + 1.15;
  // 3인칭 추적 카메라 — 공룡 등 위의 기수를 뒤에서 내려다본다
  const dist = Math.max(6.5, Math.min(13, m.scale * 3.4));
  const pitch = Math.max(-0.5, Math.min(0.8, player.pitch));
  const tx = m.x, ty = m.model.position.y + m.seatY + 0.6, tz = m.z;
  const back = Math.cos(pitch) * dist;
  const cx = tx + Math.sin(player.yaw) * back, cz = tz + Math.cos(player.yaw) * back;
  let cy = ty + 1.5 - Math.sin(pitch) * dist * 0.85;
  const cg = groundHeightAt(cx, cz);
  const minCy = (Number.isFinite(cg) ? Math.max(cg, -1.2) : 0) + 0.8;
  if (cy < minCy) cy = minCy;
  camera.position.set(cx, cy, cz);
  camera.lookAt(tx, ty, tz);
  ui.setVehicle(`${m.def.name} · ${(m.cm / 100).toFixed(1)}m`, m.speedNow * 3.6);
  save.pos = { x: +m.x.toFixed(2), z: +m.z.toFixed(2), yaw: +player.yaw.toFixed(3) };
}

/* ────────────────────────────── 3세계 공룡 · 덫 · 용암 피해 ────────────────────────────── */
function pickWildDino(pool = DINOSAURS) {
  const boost = opDinoActive();
  const weightOf = (d) => (d.spawnWeight || 1) * (boost ? (d.requiredTrap >= 4 ? 3.2 : d.requiredTrap === 3 ? 2.6 : d.requiredTrap === 2 ? 1.5 : 1) : 1);
  const total = pool.reduce((a, d) => a + weightOf(d), 0);
  let roll = Math.random() * total;
  for (const d of pool) { roll -= weightOf(d); if (roll <= 0) return d; }
  return pool[0];
}
function spawnOneDino({ pool = DINOSAURS, minRad = R3_WILD_SPAWN_MIN, maxRad = R3_WILD_SPAWN_MAX } = {}) {
  const r3 = world && world.realm3;
  if (!r3 || realmOf() !== 'realm3' || !player) return null;
  const def = pickWildDino(pool);
  // 다른 야생 공룡과 너무 붙지 않게(R3_WILD_MIN_GAP = 18m 이상) 떨어진 곳에 낸다
  const farFromDinos = (x, z) => { for (const d of r3.dinos.values()) if (Math.hypot(d.hx - x, d.hz - z) < R3_WILD_MIN_GAP) return false; return true; };
  for (let tries = 0; tries < 70; tries++) {
    // 넓어진 선사시대 대륙 — 플레이어 둘레 30~160m 띠에 넓이 비례(√)로 고르게 흩어 등장
    const a = Math.random() * Math.PI * 2;
    const rad = Math.sqrt(minRad * minRad + Math.random() * (maxRad * maxRad - minRad * minRad));
    const x = player.pos.x + Math.cos(a) * rad, z = player.pos.z + Math.sin(a) * rad;
    if (!realm3CanSpawnAt(x, z) || !farFromDinos(x, z)) continue;
    return r3.spawnDino(def.id, x, z);
  }
  return null;
}
// 빈 자리를 채운다 — 처음 입장·빠른 이동 직후에는 한 번에 최대 수(20마리)까지 둘러 놓는다
function fillWildDinos(r3, { initial = false } = {}) {
  const pool = initial ? DINOSAURS.filter((d) => d.requiredTrap <= 2) : DINOSAURS;
  let guard = 0;
  while (r3.dinos.size < R3_WILD_MAX && guard++ < R3_WILD_MAX) {
    if (!spawnOneDino({ pool })) break;   // 자리가 없으면 그만 — 다음 틱에 다시 시도
  }
}
function ensureDinos(initial = false) {
  const r3 = world && world.realm3;
  if (!r3 || realmOf() !== 'realm3') return;
  r3.onTrap = handleTrapTrigger;
  if (initial) {
    r3.clearDinos();
    r3.clearTraps();
    dinoLastPos = null;
    // 처음부터 최대 수만큼 플레이어 둘레 30~160m에 흩어 풀어 둔다
    fillWildDinos(r3, { initial: true });
    dinoSpawnTimer = 0;
  }
}
function updateDinoSystem(dt) {
  if (realmOf() !== 'realm3' || !world || !world.realm3 || !player) return;
  const r3 = world.realm3;
  const px = player.pos.x, pz = player.pos.z;
  // 순간이동(빠른 이동 등)으로 자리를 크게 옮기면 예전 자리 공룡은 정리하고 새 자리 둘레에 바로 채운다
  const jumped = !dinoLastPos || Math.hypot(px - dinoLastPos.x, pz - dinoLastPos.z) > 30;
  dinoLastPos = { x: px, z: pz };
  // 너무 멀어진 공룡은 정리 (대륙 확장에 맞춰 240 → 320m)
  for (const [id, d] of [...r3.dinos]) {
    const dist = Math.hypot(d.group.position.x - px, d.group.position.z - pz);
    if (dist > (jumped ? R3_WILD_SPAWN_MAX + 40 : R3_WILD_DESPAWN)) r3.removeDino(id);
  }
  if (r3.dinos.size < R3_WILD_MAX) {
    if (jumped) {
      // 새 자리 둘레에 한 번에 채워 넓은 대륙을 옮겨 다녀도 빈 들판을 오래 기다리지 않는다
      fillWildDinos(r3);
      dinoSpawnTimer = 0;
      return;
    }
    dinoSpawnTimer += dt;
    const lure = save.bait === 'dino_lure' && baitCount(save, 'dino_lure') > 0;
    const interval = lure ? 1.1 : 2.4;
    if (dinoSpawnTimer >= interval) { dinoSpawnTimer = 0; spawnOneDino(); }
  }
}
function placeTrap() {
  if (op.active) { ui.toast('운영자 모드에서는 덫을 설치할 수 없어요', 'warn'); return false; }
  if (realmOf() !== 'realm3') { ui.toast('선사시대 세계에서만 덫을 설치할 수 있어요', 'warn'); return false; }
  if (!player || mode !== 'foot') { ui.toast('걸어 다닐 때만 덫을 설치할 수 있어요', 'warn'); return false; }
  let tid = save.equipTrap && trapCount(save, save.equipTrap) > 0 ? save.equipTrap : null;
  if (!tid) { const t = TRAPS.find((x) => trapCount(save, x.id) > 0); if (t) tid = t.id; }
  if (!tid) { ui.toast('덫이 없어요 — 베이스캠프 덫 상점에서 구매하세요', 'warn'); return false; }
  if (world.realm3.traps.size >= 4) { ui.toast('덫은 최대 4개까지 설치할 수 있어요', 'warn'); return false; }
  consumeTrap(save, tid);
  const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
  let x = player.pos.x + fx * 2.0, z = player.pos.z + fz * 2.0;
  if (groundHeightAt(x, z) < -1.0 || fishingBiomeAt(x, z)) { x = player.pos.x; z = player.pos.z; }
  const lure = save.bait === 'dino_lure' && baitCount(save, 'dino_lure') > 0;
  const id = world.realm3.placeTrap(x, z, trapOf(tid), { lure });
  sfx.click();
  ui.toast(`🪤 ${trapOf(tid).name} 설치! 공룡이 다가오면 발동해요`, 'good');
  saveNow(); updateTrapHud();
  return id;
}
function handleTrapTrigger(d, tr) {
  if (!world || !world.realm3) return null;
  // 🦖 공룡 대이동 이벤트 동안에는 덫 등급이 한 단계 높게 판정돼 희귀 공룡도 잡힌다
  const tier = opDinoActive() ? Math.min(4, tr.def.tier + 1) : tr.def.tier;
  const res = resolveDinoTrap(save, d.def.id, tier, Math.random, nowMs());
  world.realm3.removeTrap(tr.id);
  world.realm3.removeDino(d.id);
  if (res.ok) {
    sfx.upgrade(); vibrate([30, 50, 30]);
    ui.toast(`🪤 ${res.dino.name} 포획! ${res.caught.cm}cm · ${formatGold(res.caught.value)} G 가방에 넣었어요`, 'good');
    ui.setBagCount(save.bag.length);
    saveNow();
  } else if (res.reason === 'weak') {
    sfx.snap(); vibrate([40, 30, 40]);
    ui.toast(`💥 덫이 부서졌어요! ${res.name}은(는) ${res.need}등급 덫 이상이 필요해요`, 'bad');
    saveNow();
  } else {
    ui.toast('공룡을 덫에 담지 못했어요', 'warn');
  }
  return res;
}
function updateLavaAndHp(dt) {
  const inRealm2 = realmOf() === 'realm2';
  let inLava = false;
  if (inRealm2 && player && mode === 'foot' && !op.active) inLava = realm2IsLava(player.pos.x, player.pos.z, player.pos.y + 0.2);
  lavaTick = Math.max(0, lavaTick - dt);
  if (inLava) {
    hp -= 26 * dt;
    lavaSafeTimer = 0;
    if (lavaTick <= 0 && hp > 0) {
      if (hp >= MAX_HP - 1) ui.toast('🔥 뜨거워요! 용암에 빠졌어요 — 체력이 0이 되면 마을로 돌아가요', 'warn');
      lavaTick = 0.42;
      ui.hurtFlash();
      if (sfx.hurt) sfx.hurt(); else sfx.lost();
      vibrate([30, 40, 30]);
    } else if (lavaTick <= 0) {
      lavaTick = 0.42;
      ui.hurtFlash();
    }
    if (hp <= 0) {
      hp = MAX_HP;
      landAt(REALM2.village.x, REALM2.village.z + 6, Math.PI);
      ui.toast('🔥 용암에 빠져 이계 마을로 되돌아왔어요', 'bad');
      saveNow();
    }
  } else if (hp < MAX_HP) {
    lavaSafeTimer += dt;
    if (lavaSafeTimer > 1.5) hp = Math.min(MAX_HP, hp + 14 * dt);
  }
  ui.setHealth(hp, MAX_HP, inRealm2 || hp < MAX_HP);
}

/* ────────────────────────────── 디버그/테스트 ────────────────────────────── */
if (typeof window !== 'undefined') {
  window.fishing = {
    get save() { return save; },
    get ui() { return ui; },
    get scene() { return scene; },
    get camera() { return camera; },
    get renderer() { return renderer; },
    get world() { return world; },
    get player() { return player; },
    get paused() { return paused; },
    get frames() { return frameCount; },
    get hidden() { return typeof document !== 'undefined' ? document.hidden : null; },
    renderNow() {
      if (!renderer || !scene || !camera) return null;
      if (riding && (mode === 'car' || mode === 'boat')) {
        const back = riding.kind === 'boat' ? 15 : 10.5;
        const up = riding.kind === 'boat' ? 7 : 4.6;
        const ang = riding.yaw + Math.PI + cameraOrbit;
        camera.position.set(riding.pos.x + Math.sin(ang) * back, riding.pos.y + up, riding.pos.z + Math.cos(ang) * back);
        camera.lookAt(riding.pos.x, riding.pos.y + (riding.kind === 'boat' ? 2.2 : 1.6), riding.pos.z);
      } else if (player) player.applyCamera(camera);
      world.update(0.016, performance.now() / 1000, player ? player.pos : null, camera.position);
      renderer.render(scene, camera);
      return renderer.domElement.toDataURL('image/png');
    },
    get renderInfo() { return renderer ? { frame: renderer.info.render.frame, calls: renderer.info.render.calls, tris: renderer.info.render.triangles, lost: renderer.getContext().isContextLost() } : null; },
    get quality() {
      if (!renderer) return null;
      return {
        pixelRatio: renderer.getPixelRatio(),
        canvas: [renderer.domElement.width, renderer.domElement.height],
        css: [window.innerWidth, window.innerHeight],
        dpr: window.devicePixelRatio || 1,
        shadows: renderer.shadowMap.enabled,
        shadowType: renderer.shadowMap.type,
        maxAniso: renderer.capabilities.getMaxAnisotropy(),
        antialias: !!(renderer.getContext().getContextAttributes() || {}).antialias,
        adaptive: perfScale,
        setting: save.settings.quality,
      };
    },
    get errors() { return bootErrors.slice(); },
    get hp() { return hp; },
    get maxHp() { return MAX_HP; },
    spawnDino(id, x, z) { return world && world.realm3 && realmOf() === 'realm3' ? world.realm3.spawnDino(id, x, z) : null; },
    placeTrap,
    forceTrapTrigger() {
      const r3 = world && world.realm3;
      if (!r3 || !r3.dinos.size || !r3.traps.size) return null;
      const d = [...r3.dinos.values()][0];
      const t = [...r3.traps.values()][0];
      return handleTrapTrigger(d, t);
    },
    safeSpotNear: (x, z, yaw = 0) => safeSpotNear(x, z, yaw),
    landAt: (x, z, yaw = 0) => landAt(x, z, yaw),
    resetHp,
    goRealm,
    get operator() { return operatorInfo(); },
    activateOperator,
    deactivateOperator,
    openSampleView,
    submitSampleCode,
    normalizeSampleCode,
    triggerOperatorEvent,
    setOpFly(up, down) { opTouchUp = !!up; opTouchDown = !!down; },
    get tank() { return tankMgr; },
    get hold() { return hold; },
    get avatar() { return avatar; },
    get fpsBody() { return fpsBody; },
    get viewMode() { return viewMode; },
    holdBag(i) { holdBagFish(Number(i)); },
    putAway() { putAwayHeldFish(); },
    get mode() { return mode; },
    get session() { return session; },
    get net() { return net; },
    debugPeer(nick = '친구', x = 34, z = 48, mode = 'foot', extra = {}) {
      const pid = 'TESTPEER';
      let r = remotes.get(pid);
      if (!r) { r = createRemote(pid, nick); remotes.set(pid, r); }
      r.hasState = true;
      r.target.set(x, extra.y || groundHeightAt(x, z), z);
      r.yawTarget = extra.yaw || 0;
      r.mode = mode;
      r.fishing = !!extra.fishing;
      r.holdId = extra.hold || null;
      r.running = !!extra.run;
      r.group.position.copy(r.target);
      return true;
    },
    get remotes() { return remotes; },
    get rideAlong() { return rideAlong; },
    get riding() { return riding; },
    get near() { return near; },
    get mount() { return mount; },
    mountDino,
    dismountDino,
    get rideableDinos() { return rideableDinos(save); },
    boardDeck,
    leaveDeck,
    get car() { return car; },
    boats,
    teleport(x, z, yaw = 0) { if (mount) dismountDino(true); if (mode === 'fishing') exitFishing(); if (riding) riding = null; rideAlong = null; mode = 'foot'; ui.setMode('foot'); player.teleport(x, z, yaw); rememberPos(); },
    setGold(n) { save.gold = Math.max(0, Math.floor(n)); ui.setGold(save.gold); saveNow(); },
    openShop(id) { openShop(id); },
    openDinoFarm,
    openAquarium,
    enterFishing() { if (!canFishHere()) { enterFishing(); } },
    exitFishing,
    forceCatch(id, cm = null) {
      const def = fishOf(id);
      if (!def) return null;
      const sizeT = cm ? Math.min(1, Math.max(0, (cm - def.minCm) / (def.maxCm - def.minCm))) : 0.6;
      const c = cm || def.minCm + (def.maxCm - def.minCm) * sizeT;
      const item = { id, cm: c, kg: def.minKg + (def.maxKg - def.minKg) * sizeT, value: Math.round(def.price * (0.6 + 1.15 * sizeT)) };
      const r = addCatch(save, item, nowMs());
      return r;
    },
    startNetWithHub(hub) {
      netFactory = () => hub.create();
      return true;
    },
    attachNet,
    makeNet: () => makeNet(),
    Net, MemoryHub,
    get netFactory() { return netFactory; },
    castNow(power = 0.7) {
      if (mode !== 'fishing') enterFishing();
      if (!session) return false;
      session.setBiome((currentBiome() || { id: defaultBiomeForRealm() }).id);
      session.startCharge();
      session.power = Math.max(0.2, Math.min(1, power));
      releaseCast();
      return true;
    },
    forceBite() {
      if (!session) return false;
      if (session.phase === PHASE.CAST) { session.castT = TUNING.CAST_TIME; session.tick(0.016); }
      if (session.phase === PHASE.WAIT) { session.waitT = session.biteDelay + 0.001; session.tick(0.016); }
      return session.phase;
    },
    forceLand() {
      if (!session || session.phase !== PHASE.FIGHT) return false;
      session.progress = 100;
      session.land();
      return true;
    },
    forceFight(id, sizeT = 0.8) {
      const def = fishOf(id);
      if (!def || !session) return null;
      const t = Math.max(0, Math.min(1, sizeT));
      const cm = def.minCm + (def.maxCm - def.minCm) * Math.pow(t, 1.35);
      const kg = def.minKg + (def.maxKg - def.minKg) * Math.pow(t, 1.6);
      session.phase = PHASE.BITE;
      session.pendingDef = def;
      session.pendingT = t;
      session.pending = { def, sizeT: t, cm, kg, value: 1, rarity: def.rarity };
      const r = session.hook();
      return { ok: !!(r && r.ok), phase: session.phase, needStronger: !!session.needStronger, powerShort: !!session.powerShort, limit: session.limit, kg };
    },
    advanceFight(seconds = 5) {
      if (!session) return null;
      let left = seconds;
      while (left > 1e-6 && (session.phase === PHASE.FIGHT)) {
        const d = Math.min(0.05, left);
        session.update(d);
        left -= d;
      }
      return { phase: session.phase, result: session.result, needStronger: !!session.needStronger };
    },
    boardCar() { boardVehicle(car); },
    boardBoat(id = 'rowboat') { const v = boats.get(id); if (v) boardVehicle(v); return !!v; },
    travel(id) { handleAction('travel', { id }); },
    nearest() { return findNear(); },
    get riding() { return riding; },
    debugFish(id, cm = null) {
      const def = fishOf(id);
      if (!def) return null;
      if (dbgFish) { scene.remove(dbgFish); dbgFish = null; }
      const dino = isDinoDef(def);
      const g = buildHeldCreature(def);
      const s = dino ? 1.8 : (cm ? Math.min(3.0, Math.max(0.8, cm / Math.max(20, def.maxCm) * 2.0)) : 1.15);
      g.scale.setScalar(s);
      if (player) player.applyCamera(camera);
      const fwd = new THREE.Vector3(
        -Math.sin(player ? player.yaw : 0) * Math.cos(player ? player.pitch : 0),
        Math.sin(player ? player.pitch : 0),
        -Math.cos(player ? player.yaw : 0) * Math.cos(player ? player.pitch : 0),
      );
      g.position.copy(camera.position).addScaledVector(fwd, 5.2);
      g.position.y = camera.position.y + 0.15;
      g.rotation.y = isFlyerDino(def) ? 0.65 : (player ? player.yaw : 0) + Math.PI / 2;
      scene.add(g);
      dbgFish = g;
      return true;
    },
    saveNow,
    updateAquarium: () => updateAquarium(save, nowMs()),
    aquariumRate: () => aquariumRate(save),
    syncTank,
    syncPreTank,
    get preTank() { return preTankMgr; },
    sprinkleTank,
    sprinklePreTank,
    setViewMode,
    openFossil: () => ui.renderFossil(ctx()),
    openPrehistoric,
    get viewModeOf() { return viewMode; },
    version: '2.0.0',
  };
}

const startBoot = () => boot().catch((e) => {
  logger.error('시작 실패', e);
  bootErrors.push(String((e && e.message) || e));
  const el = document.getElementById('load-text');
  if (el) el.textContent = '불러오는 중 문제가 생겼어요. 새로고침해 주세요.';
});

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startBoot);
else startBoot();
