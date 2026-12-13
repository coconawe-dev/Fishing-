// 🎣 낚시 게임 — 데이터/밸런스 기준 파일
// 이 파일은 THREE·DOM 에 의존하지 않는다. tests/smoke.mjs 가 그대로 불러 검증한다.

export const VERSION = '1.0.0';
export const SAVE_KEY = 'fishing-save-v1';

/* ────────────────────────────── 기본 수치 ────────────────────────────── */
export const TUNING = {
  // 캐스팅 파워 게이지
  POWER_RATE: 0.95,        // 게이지 충전 속도 (/s)
  POWER_MIN: 0.1,          // 이보다 약하면 캐스팅 실패(발밑에 떨어짐)
  CAST_TIME: 0.62,         // 찌가 날아가는 시간(s)

  // 입질 대기
  WAIT_MIN: 1.1,
  WAIT_MAX: 6.6,
  NIBBLE_MIN: 0.7,         // 예비 입질(찌 흔들림) 간격
  NIBBLE_MAX: 1.8,
  NIBBLE_CHANCE: 0.75,     // 한 번의 대기에서 예비 입질이 나올 확률

  // 챔질
  HOOK_WINDOW: 0.85,       // 입질 후 챔질 가능 시간(s)
  HOOK_WINDOW_BIG: 0.68,   // 영웅 등급 이상은 조금 짧다

  // 파이팅(릴링)
  TENSION_MAX: 1,
  TENSION_SNAP_TIME: 0.32, // 빨간 구간에 머문 시간이 이보다 길면 줄이 끊긴다
  SLACK_TENSION: 0.1,      // 이 아래로 처지면
  SLACK_LIMIT: 5.5,        // 이 시간만큼 계속 처지면 바늘이 빠진다
  REEL_GAIN: 0.78,         // 릴을 감을 때 장력 상승 (/s)
  RELEASE_DRAIN: 0.62,     // 손을 놓았을 때 장력 하강 (/s)
  SURGE_TENSION: 0.5,     // 물고기가 달아날 때 추가 장력 (/s)
  PROGRESS_RATE: 31.0,     // 기본 진행 속도 (%/s)
  PROGRESS_BACK: 2.2,      // 손을 놓으면 조금씩 풀린다 (%/s)
  STAMINA_RATE: 0.055,     // 파이팅 중 물고기 체력 감소 (/s)
  FIGHT_TIMEOUT: 75,       // 이 시간을 넘기면 물고기가 도망간다(s)

  // 낚싯줄
  LINE_BASE: 0.9,          // 기본 줄이 끊기는 장력(1 = 최대)
  BAG_SIZE: 24,            // 가방 칸 수
  START_GOLD: 150,
  BEST_TIME: 12,           // 도감 '최근 포획' 표시용
};

/* ────────────────────────────── 등급 ────────────────────────────── */
// 일반 · 희귀 · 영웅 · 전설 · 신화
export const RARITIES = {
  common: { id: 'common', name: '일반', color: '#a9bfd0', light: '#dceaf5', idx: 0, spark: 0 },
  rare: { id: 'rare', name: '희귀', color: '#46a8ff', light: '#9fd0ff', idx: 1, spark: 0 },
  epic: { id: 'epic', name: '영웅', color: '#b06bff', light: '#dcc2ff', idx: 2, spark: 12 },
  legendary: { id: 'legendary', name: '전설', color: '#ffb340', light: '#ffe0a3', idx: 3, spark: 26 },
  mythic: { id: 'mythic', name: '신화', color: '#ff5670', light: '#ffc2cb', idx: 4, spark: 46 },
};
export const RARITY_ORDER = ['common', 'rare', 'epic', 'legendary', 'mythic'];
export const RARITY_BY_ID = RARITIES;

/* ────────────────────────────── 낚시터 ────────────────────────────── */
export const SPOTS = [
  {
    id: 'lake',
    name: '잔잔한 호수',
    sub: '낡은 부두',
    icon: '🌅',
    unlockCost: 0,
    desc: '해 질 녘 잔잔한 호수. 피라미부터 황금잉어까지, 입문용 낚시터.',
    fish: ['pira', 'bungeo', 'eun', 'carp', 'catfish', 'eel', 'goldcarp'],
    weights: { common: 62, rare: 16, epic: 0, legendary: 1.6, mythic: 0 },
    wait: 2.4,          // 평균 입질 대기(s)
    theme: {
      skyTop: '#3f7cc4', skyBottom: '#ffd9a8', sun: '#fff3c9', sunPos: [-70, 26, -150],
      fog: '#c9dcec', fogDensity: 0.0032, ambient: '#cfe3f2', ambientI: 1.05,
      dir: '#ffe3b0', dirI: 1.35, dirPos: [-60, 80, -70],
      waterShallow: '#3f8f86', waterDeep: '#123a46', waterFoam: '#eaf7f4',
      night: false, platform: 'pier', particles: 'mist', birdCount: 4,
    },
  },
  {
    id: 'reef',
    name: '산호초 바다',
    sub: '작은 낚싯배',
    icon: '🐠',
    unlockCost: 700,
    desc: '에메랄드빛 산호초. 흰동가리·쥐가오리, 그리고 전설의 황금 나폴레옹.',
    fish: ['clown', 'butterfly', 'seahorse', 'bluedom', 'parrot', 'manta', 'napoleon'],
    weights: { common: 56, rare: 25, epic: 6, legendary: 1.2, mythic: 0 },
    wait: 2.1,
    theme: {
      skyTop: '#1f8fe0', skyBottom: '#c8f4ff', sun: '#ffffff', sunPos: [80, 60, -120],
      fog: '#bfeaf5', fogDensity: 0.0024, ambient: '#d8f6ff', ambientI: 1.15,
      dir: '#ffffff', dirI: 1.5, dirPos: [70, 90, -50],
      waterShallow: '#35d6cd', waterDeep: '#0b6a8f', waterFoam: '#f2ffff',
      night: false, platform: 'boat', particles: 'spray', birdCount: 6,
    },
  },
  {
    id: 'deep',
    name: '심해 밤바다',
    sub: '등불 배',
    icon: '🌙',
    unlockCost: 4500,
    desc: '달빛만 비치는 먼바다. 참치·청새치·백상아리가 노리는 심해.',
    fish: ['angler', 'coelacanth', 'octopus', 'tuna', 'marlin', 'shark', 'greatwhite'],
    weights: { common: 44, rare: 32, epic: 16, legendary: 4.5, mythic: 0.2 },
    wait: 2.8,
    theme: {
      skyTop: '#050a1e', skyBottom: '#1b3358', sun: '#dce8ff', sunPos: [-40, 55, -180],
      fog: '#0a1526', fogDensity: 0.0045, ambient: '#4a6a9c', ambientI: 0.65,
      dir: '#9fc2ff', dirI: 0.75, dirPos: [-30, 70, -60],
      waterShallow: '#123a58', waterDeep: '#02060f', waterFoam: '#b8d8ee',
      night: true, platform: 'boat-night', particles: 'embers', birdCount: 0,
    },
  },
  {
    id: 'abyss',
    name: '심연의 해구',
    sub: '유령 나룻배',
    icon: '🕳️',
    unlockCost: 30000,
    desc: '빛이 닿지 않는 해구. 크라켄과 리바이어던, 황금 용왕이 잠든 곳.',
    fish: ['phantom', 'kraken', 'leviathan', 'dragonking'],
    weights: { common: 0, rare: 18, epic: 34, legendary: 26, mythic: 22 },
    wait: 3.3,
    theme: {
      skyTop: '#060310', skyBottom: '#251040', sun: '#b28cff', sunPos: [30, 40, -170],
      fog: '#0a0618', fogDensity: 0.006, ambient: '#5a3f8c', ambientI: 0.55,
      dir: '#b58cff', dirI: 0.6, dirPos: [40, 60, -70],
      waterShallow: '#241043', waterDeep: '#010104', waterFoam: '#d8c6ff',
      night: true, platform: 'boat-abyss', particles: 'plankton', birdCount: 0,
    },
  },
];
export const SPOT_BY_ID = Object.fromEntries(SPOTS.map((s) => [s.id, s]));
export const SPOT_IDS = SPOTS.map((s) => s.id);

/* ────────────────────────────── 장비 ────────────────────────────── */
// 낚싯대 — 힘(대어 확률·캐스팅 거리·장력 여유)
export const RODS = [
  { lv: 1, name: '낡은 낚싯대', cost: 0, big: 0.0, power: 0.0, maxTension: 0.0 },
  { lv: 2, name: '튼튼한 낚싯대', cost: 260, big: 0.14, power: 0.06, maxTension: 0.01 },
  { lv: 3, name: '카본 낚싯대', cost: 950, big: 0.3, power: 0.12, maxTension: 0.02 },
  { lv: 4, name: '심해용 강화대', cost: 3600, big: 0.46, power: 0.18, maxTension: 0.03 },
  { lv: 5, name: '전설의 낚싯대', cost: 12000, big: 0.64, power: 0.25, maxTension: 0.04 },
];
// 릴 — 감기 속도·장력 제어
export const REELS = [
  { lv: 1, name: '기본 릴', cost: 0, speed: 1.0, control: 0.0 },
  { lv: 2, name: '낚은 릴', cost: 220, speed: 1.12, control: 0.06 },
  { lv: 3, name: '스피닝 릴', cost: 880, speed: 1.26, control: 0.12 },
  { lv: 4, name: '카본 릴', cost: 3200, speed: 1.42, control: 0.18 },
  { lv: 5, name: '전동 릴', cost: 10500, speed: 1.6, control: 0.24 },
];
// 낚싯줄 — 끊기는 장력 한도
export const LINES = [
  { lv: 1, name: '가는 줄', cost: 0, limit: 0.9 },
  { lv: 2, name: '나일론 3호', cost: 180, limit: 0.93 },
  { lv: 3, name: '카본 5호', cost: 720, limit: 0.955 },
  { lv: 4, name: '강화 PE 8호', cost: 2600, limit: 0.972 },
  { lv: 5, name: '심해용 와이어', cost: 9000, limit: 0.985 },
];

/* ────────────────────────────── 미끼 ────────────────────────────── */
export const BAITS = [
  { id: 'worm', name: '지렁이', icon: '🪱', cost: 0, free: true, wait: 0, rare: 1, big: 0, desc: '무료 · 언제나 쓸 수 있는 기본 미끼' },
  { id: 'shrimp', name: '새우 미끼', icon: '🦐', cost: 45, wait: 0.22, rare: 1.45, big: 0.06, desc: '입질이 조금 빨라지고 희귀어 확률이 오른다' },
  { id: 'lure', name: '반짝 루어', icon: '✨', cost: 130, wait: 0.32, rare: 1.85, big: 0.16, desc: '희귀어·영웅어 확률 상승, 큰 물고기가 잘 물린다' },
  { id: 'glow', name: '발광 미끼', icon: '💠', cost: 380, wait: 0.42, rare: 2.3, big: 0.28, desc: '전설어 확률까지 올려 주는 심해 필수 미끼' },
];
export const BAIT_BY_ID = Object.fromEntries(BAITS.map((b) => [b.id, b]));

/* ────────────────────────────── 물고기 25종 ────────────────────────────── */
// price: 기본 판매가(크기에 따라 0.6~1.75배), cm/kg 범위
export const FISH = [
  /* ── 잔잔한 호수 ── */
  {
    id: 'pira', name: '피라미', spot: 'lake', rarity: 'common',
    minCm: 5, maxCm: 14, minKg: 0.008, maxKg: 0.055, price: 16, strength: 0.18,
    desc: '호숫가 얕은 물에서 기웃거리는 작고 발 빠른 물고기.',
    model: { kind: 'fish', len: 0.62, height: 0.3, width: 0.2, tail: 'fan', tailSize: 0.9, dorsal: 'small', color: '#9fc4d9', belly: '#eef8ff', fin: '#b6d3e4', pattern: 'stripes', patternColor: '#5c7f95' },
  },
  {
    id: 'bungeo', name: '붕어', spot: 'lake', rarity: 'common',
    minCm: 12, maxCm: 34, minKg: 0.09, maxKg: 0.8, price: 28, strength: 0.3,
    desc: '둥글고 느긋한 호수 단골손님. 튀김의 주인공.',
    model: { kind: 'fish', len: 1.0, height: 0.48, width: 0.28, tail: 'fan', tailSize: 1.0, dorsal: 'large', color: '#b08a4f', belly: '#ecd9b4', fin: '#8f6c3c', pattern: 'none', extras: ['whiskers'] },
  },
  {
    id: 'eun', name: '은어', spot: 'lake', rarity: 'common',
    minCm: 10, maxCm: 26, minKg: 0.03, maxKg: 0.24, price: 34, strength: 0.32,
    desc: '은빛으로 반짝이며 물 위를 뛰어오르는 청정수 물고기.',
    model: { kind: 'fish', len: 1.0, height: 0.24, width: 0.18, tail: 'fork', color: '#cfd9de', belly: '#f4fbfd', fin: '#a9bac4', pattern: 'grad', patternColor: '#7f939f' },
  },
  {
    id: 'carp', name: '잉어', spot: 'lake', rarity: 'rare',
    minCm: 35, maxCm: 88, minKg: 1.2, maxKg: 9.5, price: 145, strength: 0.55,
    desc: '수염을 늘어뜨린 호수의 대장. 힘이 세다.',
    model: { kind: 'fish', len: 1.25, height: 0.44, width: 0.3, tail: 'fan', tailSize: 1.1, dorsal: 'large', color: '#c47f31', belly: '#f0cf95', fin: '#a25f22', pattern: 'scales', patternColor: '#8a5219', extras: ['whiskers'] },
  },
  {
    id: 'catfish', name: '메기', spot: 'lake', rarity: 'rare',
    minCm: 40, maxCm: 110, minKg: 1.0, maxKg: 8.2, price: 165, strength: 0.6,
    desc: '진흙 속에서 더듬이로 냄새를 맡는 야행성 사냥꾼.',
    model: { kind: 'fish', len: 1.35, height: 0.3, width: 0.34, tail: 'round', color: '#6b6152', belly: '#a99e8b', fin: '#514a3e', pattern: 'spots', patternColor: '#433d33', extras: ['whiskers', 'bighead'] },
  },
  {
    id: 'eel', name: '장어', spot: 'lake', rarity: 'rare',
    minCm: 50, maxCm: 120, minKg: 0.4, maxKg: 2.6, price: 200, strength: 0.62,
    desc: '몸을 꿈틀대며 미끄러지는 긴 물고기. 놓으면 사라진다.',
    model: { kind: 'eel', len: 1.9, height: 0.14, width: 0.14, color: '#6f7f52', belly: '#c3cfa2', fin: '#4c5a36', pattern: 'bands', patternColor: '#3f4a2b' },
  },
  {
    id: 'goldcarp', name: '황금잉어', spot: 'lake', rarity: 'legendary',
    minCm: 60, maxCm: 140, minKg: 4, maxKg: 22, price: 1700, strength: 0.78,
    desc: '해 질 녘 호수에서만 모습을 드러내는 빛나는 잉어.',
    model: { kind: 'fish', len: 1.35, height: 0.46, width: 0.3, tail: 'fan', tailSize: 1.35, dorsal: 'large', color: '#ffd34d', belly: '#fff6c8', fin: '#ffb300', pattern: 'scales', patternColor: '#d99a00', glow: 0.55, extras: ['whiskers', 'sparkle'] },
  },

  /* ── 산호초 바다 ── */
  {
    id: 'clown', name: '흰동가리', spot: 'reef', rarity: 'common',
    minCm: 4, maxCm: 9, minKg: 0.004, maxKg: 0.03, price: 20, strength: 0.2,
    desc: '말미잘과 함께 사는 주황색 줄무늬 인기인.',
    model: { kind: 'fish', len: 0.45, height: 0.4, width: 0.24, tail: 'fan', color: '#ff7a2f', belly: '#ffb37a', fin: '#ff8f45', pattern: 'bands', patternColor: '#fff7f0' },
  },
  {
    id: 'butterfly', name: '나비고기', spot: 'reef', rarity: 'common',
    minCm: 8, maxCm: 20, minKg: 0.02, maxKg: 0.13, price: 30, strength: 0.24,
    desc: '산호 사이를 나풀나풀 헤엄치는 노란 나비.',
    model: { kind: 'fish', len: 0.5, height: 0.62, width: 0.16, tail: 'fan', color: '#ffe066', belly: '#fff3b8', fin: '#ffd23f', pattern: 'stripes', patternColor: '#2b2b2b', extras: ['snout'] },
  },
  {
    id: 'seahorse', name: '해마', spot: 'reef', rarity: 'rare',
    minCm: 6, maxCm: 22, minKg: 0.005, maxKg: 0.04, price: 130, strength: 0.22,
    desc: '꼬리를 말고 산호에 매달려 사는 신비한 물고기.',
    model: { kind: 'horse', len: 0.55, height: 0.55, color: '#ffb347', belly: '#ffe0a8', fin: '#ffcf6b', pattern: 'spots', patternColor: '#c97d1e' },
  },
  {
    id: 'bluedom', name: '파랑돔', spot: 'reef', rarity: 'rare',
    minCm: 18, maxCm: 45, minKg: 0.2, maxKg: 1.5, price: 155, strength: 0.44,
    desc: '전기처럼 파란 몸으로 산호초를 지키는 영역형 물고기.',
    model: { kind: 'fish', len: 0.75, height: 0.55, width: 0.22, tail: 'fan', color: '#2f6bff', belly: '#7fa8ff', fin: '#1a4bd6', pattern: 'grad', patternColor: '#0e2a86', extras: ['spike'] },
  },
  {
    id: 'parrot', name: '앵무고기', spot: 'reef', rarity: 'rare',
    minCm: 24, maxCm: 70, minKg: 0.3, maxKg: 3.2, price: 185, strength: 0.48,
    desc: '부리로 산호를 갉아 먹는 청록색 산호초 청소부.',
    model: { kind: 'fish', len: 0.95, height: 0.44, width: 0.3, tail: 'crescent', color: '#22c7a8', belly: '#9df0de', fin: '#ff7fa8', pattern: 'scales', patternColor: '#12907a', extras: ['beak'] },
  },
  {
    id: 'manta', name: '쥐가오리', spot: 'reef', rarity: 'epic',
    minCm: 120, maxCm: 420, minKg: 25, maxKg: 180, price: 950, strength: 0.72,
    desc: '날개 같은 지느러미로 바다를 나는 거대한 가오리.',
    model: { kind: 'ray', len: 1.6, height: 0.18, width: 2.4, color: '#1d2b45', belly: '#e8eef5', fin: '#141f33', pattern: 'spots', patternColor: '#43587a', extras: ['horns', 'tailwhip'] },
  },
  {
    id: 'napoleon', name: '황금 나폴레옹', spot: 'reef', rarity: 'legendary',
    minCm: 90, maxCm: 200, minKg: 20, maxKg: 90, price: 2300, strength: 0.8,
    desc: '이마가 혹처럼 솟은 산호초의 왕. 황금빛 비늘이 빛난다.',
    model: { kind: 'fish', len: 1.7, height: 0.58, width: 0.4, tail: 'fan', tailSize: 1.2, dorsal: 'large', color: '#f0b429', belly: '#fff0b8', fin: '#d69200', pattern: 'scales', patternColor: '#b57900', glow: 0.3, extras: ['bighead', 'sparkle'] },
  },

  /* ── 심해 밤바다 ── */
  {
    id: 'angler', name: '심해 아귀', spot: 'deep', rarity: 'rare',
    minCm: 25, maxCm: 110, minKg: 0.4, maxKg: 12, price: 220, strength: 0.5,
    desc: '머리 위 발광 돌기로 먹이를 유인하는 심해의 사냥꾼.',
    model: { kind: 'angler', len: 0.9, height: 0.55, width: 0.45, color: '#3a2f4a', belly: '#57496b', fin: '#241d30', pattern: 'spots', patternColor: '#1a1424', glow: 0.2, extras: ['lure', 'teeth'] },
  },
  {
    id: 'coelacanth', name: '실러캔스', spot: 'deep', rarity: 'rare',
    minCm: 80, maxCm: 190, minKg: 20, maxKg: 85, price: 275, strength: 0.56,
    desc: '3억 년을 살아남은 살아있는 화석. 지느러미가 다리처럼 움직인다.',
    model: { kind: 'fish', len: 1.25, height: 0.42, width: 0.32, tail: 'round', dorsal: 'sail', color: '#33404f', belly: '#8fa3b5', fin: '#1e2833', pattern: 'spots', patternColor: '#c9d8e4', extras: ['lobefin'] },
  },
  {
    id: 'octopus', name: '심해 문어', spot: 'deep', rarity: 'epic',
    minCm: 100, maxCm: 320, minKg: 8, maxKg: 60, price: 800, strength: 0.66,
    desc: '여덟 다리로 배를 휘감는 영리한 심해의 두족류.',
    model: { kind: 'kraken', len: 1.1, height: 0.7, color: '#8a3f6b', belly: '#c77ba5', fin: '#5e2848', pattern: 'spots', patternColor: '#ff9ecb', glow: 0.18, legs: 8, legScale: 0.8 },
  },
  {
    id: 'tuna', name: '참치', spot: 'deep', rarity: 'epic',
    minCm: 120, maxCm: 300, minKg: 40, maxKg: 260, price: 980, strength: 0.74,
    desc: '시속 70km로 바다를 가르는 근육 덩어리. 낚시꾼의 꿈.',
    model: { kind: 'fish', len: 1.45, height: 0.42, width: 0.36, tail: 'crescent', tailSize: 1.2, dorsal: 'small', color: '#1b3b6f', belly: '#d9e6f2', fin: '#ffe14d', pattern: 'grad', patternColor: '#0c1e3c', extras: ['finlets'] },
  },
  {
    id: 'marlin', name: '청새치', spot: 'deep', rarity: 'epic',
    minCm: 180, maxCm: 420, minKg: 60, maxKg: 380, price: 1150, strength: 0.78,
    desc: '창처럼 긴 주둥이와 돛 같은 지느러미를 가진 최고 속도어.',
    model: { kind: 'long', len: 1.9, height: 0.3, width: 0.22, tail: 'crescent', tailSize: 1.3, dorsal: 'sail', color: '#1f4c8f', belly: '#cfe0f2', fin: '#0f2d5c', pattern: 'stripes', patternColor: '#7fb2e8', extras: ['bill'] },
  },
  {
    id: 'shark', name: '상어', spot: 'deep', rarity: 'epic',
    minCm: 200, maxCm: 480, minKg: 90, maxKg: 700, price: 1350, strength: 0.82,
    desc: '찬 바다의 포식자. 등지느러미가 수면을 가른다.',
    model: { kind: 'shark', len: 2.0, height: 0.34, width: 0.4, tail: 'crescent', tailSize: 1.2, dorsal: 'shark', color: '#5d6c7c', belly: '#eef3f7', fin: '#3f4c5b', pattern: 'none', extras: ['gill'] },
  },
  {
    id: 'greatwhite', name: '백상아리', spot: 'deep', rarity: 'legendary',
    minCm: 380, maxCm: 620, minKg: 500, maxKg: 1300, price: 4300, strength: 0.95,
    desc: '바다의 제왕. 이빨 한 줄에 배가 반으로 갈린다.',
    model: { kind: 'shark', len: 2.3, height: 0.44, width: 0.5, tail: 'crescent', tailSize: 1.35, dorsal: 'shark', color: '#4d5b6b', belly: '#ffffff', fin: '#33404d', pattern: 'none', glow: 0.12, extras: ['gill', 'teeth', 'scar'] },
  },

  /* ── 심연의 해구 ── */
  {
    id: 'phantom', name: '심연 유령고기', spot: 'abyss', rarity: 'legendary',
    minCm: 150, maxCm: 450, minKg: 30, maxKg: 260, price: 3200, strength: 0.86,
    desc: '빛을 삼킨 몸으로 해구를 떠도는 반투명한 물고기.',
    model: { kind: 'fish', len: 1.6, height: 0.44, width: 0.3, tail: 'sail', tailSize: 1.4, dorsal: 'sail', color: '#9fd8ff', belly: '#e8fbff', fin: '#6fb4e8', pattern: 'none', glow: 0.85, extras: ['sparkle'] },
  },
  {
    id: 'kraken', name: '크라켄', spot: 'abyss', rarity: 'mythic',
    minCm: 700, maxCm: 1600, minKg: 800, maxKg: 5000, price: 12000, strength: 1.0,
    desc: '배를 통째로 끌어내린다는 심연의 거대 두족류.',
    model: { kind: 'kraken', len: 2.2, height: 1.1, color: '#5b2a7a', belly: '#b87bd8', fin: '#3a1652', pattern: 'spots', patternColor: '#ff6bd6', glow: 0.5, legs: 8, legScale: 1.6, extras: ['eyes'] },
  },
  {
    id: 'leviathan', name: '리바이어던', spot: 'abyss', rarity: 'mythic',
    minCm: 900, maxCm: 2200, minKg: 2000, maxKg: 12000, price: 15000, strength: 1.1,
    desc: '뱀처럼 긴 몸으로 심연을 감아 도는 고대의 바다 괴수.',
    model: { kind: 'whale', len: 2.8, height: 0.62, width: 0.6, tail: 'sail', tailSize: 1.5, dorsal: 'sail', color: '#123a44', belly: '#2f6f7c', fin: '#0b242b', pattern: 'spots', patternColor: '#5ff2e0', glow: 0.55, extras: ['horns', 'sparkle'] },
  },
  {
    id: 'dragonking', name: '황금 용왕', spot: 'abyss', rarity: 'mythic',
    minCm: 1200, maxCm: 3000, minKg: 3000, maxKg: 20000, price: 20000, strength: 1.2,
    desc: '심연의 바닥에서 빛나는 용의 왕. 만 년을 살았다고 전해진다.',
    model: { kind: 'whale', len: 3.0, height: 0.66, width: 0.6, tail: 'fan', tailSize: 1.7, dorsal: 'sail', color: '#f2b91c', belly: '#fff0a8', fin: '#c98a00', pattern: 'scales', patternColor: '#a86e00', glow: 0.95, extras: ['horns', 'whiskers', 'sparkle', 'mane'] },
  },
];

export const FISH_BY_ID = Object.fromEntries(FISH.map((f) => [f.id, f]));
export const FISH_IDS = FISH.map((f) => f.id);

/* ────────────────────────────── 헬퍼 ────────────────────────────── */
export function rodOf(level) {
  return RODS[Math.max(0, Math.min(RODS.length - 1, (level | 0) - 1))];
}
export function reelOf(level) {
  return REELS[Math.max(0, Math.min(REELS.length - 1, (level | 0) - 1))];
}
export function lineOf(level) {
  return LINES[Math.max(0, Math.min(LINES.length - 1, (level | 0) - 1))];
}
export function baitOf(id) {
  return BAIT_BY_ID[id] || BAITS[0];
}
export function spotOf(id) {
  return SPOT_BY_ID[id] || SPOTS[0];
}
export function fishOf(id) {
  return FISH_BY_ID[id] || null;
}
export function fishOfSpot(spotId) {
  return FISH.filter((f) => f.spot === spotId);
}
export function rarityOf(id) {
  return RARITIES[id] || RARITIES.common;
}
export function nextRod(level) {
  return RODS[(level | 0)] || null;
}
export function nextReel(level) {
  return REELS[(level | 0)] || null;
}
export function nextLine(level) {
  return LINES[(level | 0)] || null;
}

// 낚시터별 등급 가중치 (미끼·낚싯대 보너스 반영)
export function rarityWeights(spotId, { rodLevel = 1, baitId = 'worm' } = {}) {
  const spot = spotOf(spotId);
  const bait = baitOf(baitId);
  const rod = rodOf(rodLevel);
  const out = {};
  for (const r of RARITY_ORDER) {
    let w = spot.weights[r] || 0;
    if (w <= 0) { out[r] = 0; continue; }
    if (r === 'rare') w *= (1 + (bait.rare - 1) * 0.45) * (1 + rod.big * 0.5);
    else if (r === 'epic') w *= (1 + (bait.rare - 1) * 0.34) * (1 + rod.big * 0.8);
    else if (r === 'legendary') w *= (1 + (bait.rare - 1) * 0.26) * (1 + rod.big * 1.1);
    else if (r === 'mythic') w *= (1 + (bait.rare - 1) * 0.2) * (1 + rod.big * 1.4);
    out[r] = w;
  }
  return out;
}

// 물고기를 잡았을 때의 판매가
export function catchValue(def, sizeT) {
  const t = Math.max(0, Math.min(1, sizeT));
  return Math.max(1, Math.round(def.price * (0.6 + 1.15 * t)));
}
