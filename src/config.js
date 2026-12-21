// 🏝️ 낚시의 섬 — 오픈월드 데이터/밸런스 기준 파일
// THREE·DOM 에 의존하지 않는다. tests/smoke.mjs 가 그대로 불러 검증한다.

export const VERSION = '2.0.0';
export const SAVE_KEY = 'fishing-island-v2';

/* ────────────────────────────── 기본 수치 ────────────────────────────── */
export const TUNING = {
  // 캐스팅 파워 게이지
  POWER_RATE: 0.95,
  POWER_MIN: 0.1,
  CAST_TIME: 0.62,

  // 입질 대기
  WAIT_MIN: 1.0,
  WAIT_MAX: 7.2,
  NIBBLE_MIN: 0.7,
  NIBBLE_MAX: 1.8,
  NIBBLE_CHANCE: 0.75,

  // 챔질
  HOOK_WINDOW: 0.85,
  HOOK_WINDOW_BIG: 0.68,

  // 파이팅(릴링)
  TENSION_MAX: 1,
  TENSION_SNAP_TIME: 0.32,
  SLACK_TENSION: 0.1,
  SLACK_LIMIT: 5.5,
  REEL_GAIN: 0.78,
  RELEASE_DRAIN: 0.62,
  SURGE_TENSION: 0.5,
  PROGRESS_RATE: 31.0,
  PROGRESS_BACK: 2.2,
  STAMINA_RATE: 0.055,
  FIGHT_TIMEOUT: 75,

  // 기본 장비
  LINE_BASE: 0.9,
  BAG_SIZE: 30,
  START_GOLD: 260,
  BEST_TIME: 12,

  // 이동·운전
  WALK_SPEED: 4.6,
  RUN_SPEED: 8.2,
  SWIM_DEPTH: 1.25,       // 이보다 깊으면 걸어 들어갈 수 없다
  JUMP_V: 6.2,
  GRAVITY: 18.5,
  WORLD_SIZE: 1600,
};

/* ────────────────────────────── 등급 ────────────────────────────── */
export const RARITIES = {
  common: { id: 'common', name: '일반', color: '#a9bfd0', light: '#dceaf5', idx: 0, spark: 0 },
  rare: { id: 'rare', name: '희귀', color: '#46a8ff', light: '#9fd0ff', idx: 1, spark: 0 },
  epic: { id: 'epic', name: '영웅', color: '#b06bff', light: '#dcc2ff', idx: 2, spark: 12 },
  legendary: { id: 'legendary', name: '전설', color: '#ffb340', light: '#ffe0a3', idx: 3, spark: 26 },
  mythic: { id: 'mythic', name: '신화', color: '#ff5670', light: '#ffc2cb', idx: 4, spark: 46 },
};
export const RARITY_ORDER = ['common', 'rare', 'epic', 'legendary', 'mythic'];

/* ────────────────────────────── 지역(바이옴) ────────────────────────────── */
// affinity: 그 지역에 잘 맞는 부품이 붙는 이름. wait: 평균 입질 대기(s)
export const BIOMES = {
  lake: {
    id: 'lake', name: '잔잔한 호수', short: '호수', icon: '🌅',
    desc: '해 질 녘 잔잔한 호수. 피라미부터 호수 청룡까지.',
    wait: 2.4, water: '#2f7d78',
    weights: { common: 55, rare: 30, epic: 12, legendary: 2.2, mythic: 0.1 },
    tip: '호수·강에 맞는 부품이 잘 맞아요',
  },
  river: {
    id: 'river', name: '흐르는 강', short: '강', icon: '🏞️',
    desc: '물살이 빠른 강. 쏘가리·연어·철갑상어가 오른다.',
    wait: 2.0, water: '#2f7fa0',
    weights: { common: 52, rare: 30, epic: 13, legendary: 3.5, mythic: 0.15 },
    tip: '호수·강에 맞는 부품이 잘 맞아요',
  },
  swamp: {
    id: 'swamp', name: '안개 늪', short: '늪', icon: '🌫️',
    desc: '물안개가 낀 늪. 미꾸라지부터 늪의 용왕까지.',
    wait: 2.7, water: '#3d5a3a',
    weights: { common: 48, rare: 32, epic: 14, legendary: 4, mythic: 0.3 },
    tip: '늪·호수에 맞는 부품이 잘 맞아요',
  },
  coral: {
    id: 'coral', name: '산호초 바다', short: '산호초', icon: '🐠',
    desc: '에메랄드빛 산호초. 흰동가리부터 산호룡까지.',
    wait: 2.1, water: '#2fb9b0',
    weights: { common: 44, rare: 32, epic: 16, legendary: 4.5, mythic: 0.4 },
    tip: '산호초에 맞는 부품이 잘 맞아요',
  },
  offshore: {
    id: 'offshore', name: '먼바다', short: '먼바다', icon: '🌊',
    desc: '육지가 보이지 않는 원양. 참치·청새치·고래가 지나간다.',
    wait: 2.5, water: '#145f8a',
    weights: { common: 30, rare: 32, epic: 24, legendary: 10, mythic: 3 },
    tip: '먼바다·심해에 맞는 부품이 잘 맞아요',
  },
  deep: {
    id: 'deep', name: '심해', short: '심해', icon: '🌙',
    desc: '빛이 닿지 않는 깊은 바다. 대왕오징어·블롭피쉬·크라켄의 영역.',
    wait: 3.0, water: '#08233f',
    weights: { common: 18, rare: 30, epic: 28, legendary: 16, mythic: 8 },
    tip: '먼바다·심해에 맞는 부품이 잘 맞아요',
  },
  /* ── 2세계 (포탈 너머) ── */
  magma: {
    id: 'magma', name: '용암 지대', short: '용암', icon: '🌋', realm: 'realm2',
    desc: '끓어오르는 용암 웅덩이. 마그마장어부터 인페르노 리바이어던까지.',
    wait: 3.4, water: '#c8360a',
    weights: { common: 8, rare: 20, epic: 30, legendary: 26, mythic: 16 },
    tip: '용암 특화 낚싯대(용암심장 내열대)가 잘 맞아요',
  },
  blood: {
    id: 'blood', name: '핏물호수', short: '핏물', icon: '🩸', realm: 'realm2',
    desc: '붉게 고인 핏빛 호수. 블러드피라냐부터 크림슨상어까지.',
    wait: 3.2, water: '#4a0710',
    weights: { common: 10, rare: 22, epic: 28, legendary: 24, mythic: 16 },
    tip: '핏물 특화 낚싯대(핏물 혈홍 작살대)가 잘 맞아요',
  },
  legendriver: {
    id: 'legendriver', name: '전설의강', short: '전설의강', icon: '✨', realm: 'realm2',
    desc: '별빛이 흐르는 강. 황금용잉어부터 전설의 용왕어까지.',
    wait: 2.8, water: '#4fc8ff',
    weights: { common: 6, rare: 20, epic: 28, legendary: 28, mythic: 18 },
    tip: '전설의강 특화 낚싯대(전설강 성운대)가 잘 맞아요',
  },
  cherry: {
    id: 'cherry', name: '벚꽃 연못', short: '벚꽃', icon: '🌸', realm: 'realm2',
    desc: '꽃잎이 떠다니는 분홍빛 연못. 벚꽃비단잉어부터 꽃바람룡까지.',
    wait: 2.6, water: '#f08ab4',
    weights: { common: 10, rare: 28, epic: 30, legendary: 24, mythic: 8 },
    tip: '환상의 오로라대가 벚꽃·수정·폭포에 잘 맞아요',
  },
  crystal: {
    id: 'crystal', name: '수정 호수', short: '수정', icon: '💎', realm: 'realm2',
    desc: '수정이 빛을 굴절시키는 에메랄드빛 호수. 수정송어부터 수정호수룡까지.',
    wait: 2.7, water: '#6fd8f0',
    weights: { common: 10, rare: 26, epic: 30, legendary: 24, mythic: 10 },
    tip: '환상의 오로라대가 벚꽃·수정·폭포에 잘 맞아요',
  },
  waterfall: {
    id: 'waterfall', name: '고대 폭포 계곡', short: '폭포', icon: '🏞️', realm: 'realm2',
    desc: '거대한 폭포가 떨어지는 초록 계곡. 무지개송어부터 폭포의 수호룡까지.',
    wait: 2.5, water: '#3fb8c8',
    weights: { common: 12, rare: 28, epic: 28, legendary: 24, mythic: 8 },
    tip: '환상의 오로라대가 벚꽃·수정·폭포에 잘 맞아요',
  },
  /* ── 3세계 (선사시대) ── */
  primordial: {
    id: 'primordial', name: '태고의 호수', short: '태고', icon: '🦕', realm: 'realm3',
    desc: '공룡들이 물을 마시는 원시 호수. 고대폐어부터 태고의 수장룡까지.',
    wait: 2.4, water: '#2f9a8a',
    weights: { common: 12, rare: 30, epic: 30, legendary: 22, mythic: 6 },
    tip: '선사시대 태고대가 태고의 호수·붉은 협곡에 잘 맞아요',
  },
  canyon: {
    id: 'canyon', name: '붉은 협곡', short: '협곡', icon: '🏜️', realm: 'realm3',
    desc: '붉은 절벽 사이로 흐르는 협곡의 강. 협곡철갑상어부터 붉은바위 용까지.',
    wait: 2.2, water: '#b85a2a',
    weights: { common: 12, rare: 28, epic: 30, legendary: 24, mythic: 6 },
    tip: '선사시대 태고대가 태고의 호수·붉은 협곡에 잘 맞아요',
  },
  /* ── 새 3세계 (천공의 성운) ── */
  nebula: {
    id: 'nebula', name: '성운 호수', short: '성운', icon: '🌌', realm: 'realm4',
    desc: '보랏빛 성운이 잔잔히 번지는 하늘빛 호수. 별가루잉어부터 은하 고래까지.',
    wait: 2.4, water: '#6a5ce0',
    weights: { common: 8, rare: 22, epic: 32, legendary: 28, mythic: 10 },
    tip: '성운의 초월대(18등급)처럼 모든 지역 상성인 로드가 잘 맞아요',
  },
  aurora: {
    id: 'aurora', name: '오로라 강', short: '오로라', icon: '🌈', realm: 'realm4',
    desc: '초록과 보랏빛 오로라가 흐르는 강. 오로라연어부터 오로라 용왕어까지.',
    wait: 2.2, water: '#3fe0c8',
    weights: { common: 8, rare: 20, epic: 32, legendary: 28, mythic: 12 },
    tip: '성운의 초월대(18등급)처럼 모든 지역 상성인 로드가 잘 맞아요',
  },
  skyreef: {
    id: 'skyreef', name: '천공 산호초', short: '천공초', icon: '🪼', realm: 'realm4',
    desc: '구름 위에 핀 하늘빛 산호초 바다. 구름 흰동가리부터 천공고래까지.',
    wait: 2.3, water: '#7fd8ff',
    weights: { common: 9, rare: 22, epic: 32, legendary: 27, mythic: 10 },
    tip: '성운의 초월대(18등급)처럼 모든 지역 상성인 로드가 잘 맞아요',
  },
  starfall: {
    id: 'starfall', name: '별똥별 연못', short: '별똥', icon: '🌠', realm: 'realm4',
    desc: '별똥별이 떨어져 반짝이는 보랏빛 연못. 별똥잉어부터 은하 리바이어던까지.',
    wait: 2.5, water: '#b87ae8',
    weights: { common: 8, rare: 22, epic: 30, legendary: 28, mythic: 12 },
    tip: '성운의 초월대(18등급)처럼 모든 지역 상성인 로드가 잘 맞아요',
  },
};
export const BIOME_IDS = ['lake', 'river', 'swamp', 'coral', 'offshore', 'deep', 'magma', 'blood', 'legendriver', 'cherry', 'crystal', 'waterfall', 'primordial', 'canyon', 'nebula', 'aurora', 'skyreef', 'starfall'];
export const ISLAND_BIOME_IDS = BIOME_IDS.filter((id) => !BIOMES[id].realm);
export const REALM2_BIOME_IDS = BIOME_IDS.filter((id) => BIOMES[id].realm === 'realm2');
export const REALM3_BIOME_IDS = BIOME_IDS.filter((id) => BIOMES[id].realm === 'realm3');
export const REALM4_BIOME_IDS = BIOME_IDS.filter((id) => BIOMES[id].realm === 'realm4');
export const BIOME_BY_ID = BIOMES;
export const biomeOf = (id) => BIOMES[id] || BIOMES.lake;

/* ────────────────────────────── 물고기 48종 ────────────────────────────── */
// model 은 buildFish 가 쓰는 3D 묘사. 색/체형만 바꿔도 종이 확실히 달라 보인다.
const MODEL = (kind, color, belly, fin, extra = {}) => ({
  kind, len: 0.95, height: 0.42, width: 0.28, tail: 'fan', color, belly, fin,
  pattern: 'none', ...extra,
});
const F = (id, name, biome, rarity, minCm, maxCm, minKg, maxKg, price, strength, desc, model, extra = {}) => ({
  id, name, biome, rarity, minCm, maxCm, minKg, maxKg, price, strength, desc, model, ...extra,
});

export const FISH = [
  /* ── 잔잔한 호수 (민물) ── */
  F('pira', '피라미', 'lake', 'common', 5, 14, 0.008, 0.055, 16, 0.18, '호숫가 얕은 물에서 기웃거리는 작고 발 빠른 물고기.',
    MODEL('fish', '#9fc4d9', '#eef8ff', '#b6d3e4', { len: 0.62, height: 0.3, width: 0.2, tailSize: 0.9, dorsal: 'small', pattern: 'stripes', patternColor: '#5c7f95' })),
  F('bungeo', '붕어', 'lake', 'common', 12, 34, 0.09, 0.8, 28, 0.3, '둥글고 느긋한 호수 단골손님. 튀김의 주인공.',
    MODEL('fish', '#b08a4f', '#ecd9b4', '#8f6c3c', { len: 1.0, height: 0.48, dorsal: 'large', pattern: 'scales', patternColor: '#8a6a3a', extras: ['whiskers'] })),
  F('eun', '은어', 'lake', 'common', 10, 26, 0.03, 0.24, 34, 0.32, '은빛으로 반짝이며 물 위를 뛰어오르는 청정수 물고기.',
    MODEL('fish', '#cfd9de', '#f4fbfd', '#a9bac4', { len: 1.0, height: 0.24, width: 0.18, tail: 'fork', pattern: 'grad', patternColor: '#7f939f' }), { biomes: ['lake', 'river'] }),
  F('smelt', '빙어', 'lake', 'rare', 8, 22, 0.01, 0.09, 120, 0.25, '얼음 아래에서 은빛 떼를 짓는 작은 겨울 손님.',
    MODEL('fish', '#d8e6ef', '#ffffff', '#b8ccd8', { len: 0.7, height: 0.2, width: 0.14, tail: 'fork', pattern: 'grad', patternColor: '#9db4c4' })),
  F('goldfish', '금붕어', 'lake', 'common', 8, 25, 0.03, 0.3, 45, 0.26, '둥근 몸에 부채처럼 큰 꼬리를 흔드는 관상어의 원조.',
    MODEL('fish', '#ff8a3c', '#ffd9a8', '#ffb347', { len: 0.7, height: 0.52, width: 0.28, tail: 'fan', tailSize: 2.0, dorsal: 'large', glow: 0.2, extras: ['sparkle'] })),
  F('trout', '송어', 'lake', 'common', 20, 55, 0.2, 1.8, 60, 0.4, '차가운 물을 좋아하는 점박이 사냥꾼.',
    MODEL('fish', '#8fa08a', '#f0f2e2', '#6f8068', { len: 1.05, height: 0.3, tail: 'fork', pattern: 'spots', patternColor: '#c65f6a' }), { biomes: ['lake', 'river'] }),
  F('carp', '잉어', 'lake', 'rare', 35, 88, 1.2, 9.5, 145, 0.55, '수염을 늘어뜨린 호수의 대장. 힘이 세다.',
    MODEL('fish', '#c47f31', '#f0cf95', '#a25f22', { len: 1.25, height: 0.44, width: 0.3, tailSize: 1.1, dorsal: 'large', pattern: 'scales', patternColor: '#8a5219', extras: ['whiskers'] }), { biomes: ['lake', 'river'] }),
  F('catfish', '메기', 'lake', 'rare', 40, 110, 1.0, 8.2, 165, 0.6, '진흙 속에서 더듬이로 냄새를 맡는 야행성 사냥꾼.',
    MODEL('fish', '#6b6152', '#a99e8b', '#514a3e', { len: 1.35, height: 0.3, width: 0.34, tail: 'round', pattern: 'spots', patternColor: '#433d33', extras: ['whiskers', 'bighead'] }), { biomes: ['lake', 'river'] }),
  F('eel', '장어', 'lake', 'rare', 50, 120, 0.4, 2.6, 200, 0.62, '몸을 꿈틀대며 미끄러지는 긴 물고기. 놓으면 사라진다.',
    MODEL('eel', '#6f7f52', '#c3cfa2', '#4c5a36', { len: 1.9, height: 0.14, width: 0.14, pattern: 'bands', patternColor: '#3f4a2b' }), { biomes: ['lake', 'river'] }),
  F('goldcarp', '황금잉어', 'lake', 'legendary', 60, 140, 4, 22, 1700, 0.78, '해 질 녘 호수에서만 모습을 드러내는 빛나는 잉어.',
    MODEL('fish', '#ffd34d', '#fff6c8', '#ffb300', { len: 1.35, height: 0.46, width: 0.3, tailSize: 1.35, dorsal: 'large', pattern: 'scales', patternColor: '#d99a00', glow: 0.55, extras: ['whiskers', 'sparkle'] })),
  F('lakerdragon', '호수 청룡', 'lake', 'mythic', 400, 900, 60, 300, 6500, 0.95, '호수 밑바닥에 잠들었다는 비늘 달린 전설의 용.',
    MODEL('whale', '#2f7f8f', '#8fe0d8', '#1d5a66', { len: 2.6, height: 0.55, width: 0.55, tail: 'sail', tailSize: 1.5, dorsal: 'sail', pattern: 'scales', patternColor: '#5fd0c8', glow: 0.4, extras: ['horns', 'whiskers', 'sparkle'] })),

  /* ── 흐르는 강 (민물) ── */
  F('kkogji', '꺽지', 'river', 'common', 8, 20, 0.02, 0.15, 22, 0.24, '돌 틈에 숨어 있다가 순간적으로 튀어나오는 강의 사냥꾼.',
    MODEL('fish', '#8a7a4f', '#e2d9ae', '#6a5c38', { len: 0.75, height: 0.3, width: 0.22, pattern: 'bands', patternColor: '#4f4527', dorsal: 'large' })),
  F('garyeoni', '갈겨니', 'river', 'common', 8, 18, 0.01, 0.08, 18, 0.2, '물살을 거슬러 무리 지어 헤엄치는 은빛 줄무늬.',
    MODEL('fish', '#a9b8c4', '#f2f7fa', '#8fa2b0', { len: 0.68, height: 0.22, width: 0.16, tail: 'fork', pattern: 'stripes', patternColor: '#5b6b78' })),
  F('ssoe', '쏘가리', 'river', 'rare', 20, 45, 0.15, 1.2, 135, 0.5, '노란 몸에 검은 무늬, 강의 제왕이라 불리는 육식어.',
    MODEL('fish', '#e0b14a', '#f6e7b4', '#b98a26', { len: 1.0, height: 0.34, width: 0.24, pattern: 'spots', patternColor: '#33291a', dorsal: 'large' })),
  F('pike', '강꼬치', 'river', 'rare', 40, 120, 0.5, 7, 190, 0.6, '긴 주둥이와 날카로운 이빨로 매복하는 강의 창.',
    MODEL('long', '#5d7a4f', '#d8e0b8', '#3f5a35', { len: 1.5, height: 0.24, width: 0.2, tail: 'fork', pattern: 'spots', patternColor: '#c8d890', extras: ['teeth'] })),
  F('salmon', '연어', 'river', 'rare', 50, 100, 1.5, 8, 210, 0.62, '폭포를 거슬러 오르는 은빛 근육. 강과 바다를 오간다.',
    MODEL('fish', '#c8ccd2', '#f6c9c0', '#9aa4b0', { len: 1.2, height: 0.3, tail: 'fork', pattern: 'spots', patternColor: '#7f8a96' }), { biomes: ['river', 'coral'] }),
  F('arowana', '아로와나', 'river', 'rare', 40, 90, 1, 5, 260, 0.55, '은빛 큰 비늘과 긴 수염을 가진 물의 용. 행운을 부른다.',
    MODEL('long', '#b8b09a', '#e8e0cc', '#8a8272', { len: 1.4, height: 0.28, width: 0.2, tail: 'fan', tailSize: 1.2, dorsal: 'sail', pattern: 'scales', patternColor: '#d8d0b8', extras: ['whiskers', 'sparkle'] }), { biomes: ['river', 'swamp'] }),
  F('piranha', '피라냐', 'river', 'rare', 15, 35, 0.3, 2, 180, 0.62, '날카로운 이빨로 떼 지어 공격하는 아마존의 포식자.',
    MODEL('fish', '#6b7a80', '#c84a4a', '#4a5a60', { len: 0.7, height: 0.55, width: 0.22, tail: 'fork', pattern: 'spots', patternColor: '#3a2a2a', extras: ['teeth'] }), { biomes: ['river', 'swamp'] }),
  F('betta', '베타', 'river', 'common', 3, 7, 0.002, 0.01, 40, 0.2, '수컷의 큰 지느러미가 꽃처럼 펼쳐지는 논밭의 투사.',
    MODEL('fish', '#7a2fbf', '#d8a8ff', '#ff4f8f', { len: 0.6, height: 0.45, width: 0.18, tail: 'fan', tailSize: 2.2, dorsal: 'sail', pattern: 'grad', patternColor: '#3f1f7f', glow: 0.25 }), { biomes: ['river', 'swamp'] }),
  F('sturgeon', '철갑상어', 'river', 'epic', 100, 300, 5, 80, 700, 0.75, '갑옷 같은 골판을 두른 살아있는 화석. 강의 거인.',
    MODEL('long', '#6b7684', '#d8dde3', '#4c5560', { len: 1.7, height: 0.32, width: 0.3, tail: 'crescent', extras: ['bill', 'gill'] })),
  F('riverray', '민물가오리', 'river', 'epic', 60, 180, 3, 30, 620, 0.7, '모래 바닥에 납작 엎드려 숨는 민물 가오리.',
    MODEL('ray', '#7a6a55', '#efe6d8', '#584c3c', { len: 1.4, height: 0.16, width: 2.0, pattern: 'spots', patternColor: '#3f3527', extras: ['tailwhip'] })),
  F('kingcat', '강의 대왕메기', 'river', 'legendary', 120, 280, 15, 90, 2600, 0.85, '수백 년을 살았다는 거대 메기. 강바닥을 지배한다.',
    MODEL('fish', '#4f4a3e', '#8a8272', '#332f27', { len: 1.8, height: 0.4, width: 0.46, tail: 'round', pattern: 'spots', patternColor: '#2a2620', extras: ['whiskers', 'bighead'] })),
  F('waterfalldragon', '폭포룡', 'river', 'mythic', 500, 1200, 100, 500, 9000, 1.05, '폭포 안쪽 동굴에 산다는 푸른 비늘의 강룡.',
    MODEL('whale', '#2f6fa0', '#9fe0ff', '#1d4a6f', { len: 2.8, height: 0.58, width: 0.58, tail: 'sail', tailSize: 1.5, dorsal: 'sail', pattern: 'scales', patternColor: '#8fe0ff', glow: 0.5, extras: ['horns', 'whiskers', 'sparkle'] })),

  /* ── 안개 늪 (습지) ── */
  F('loach', '미꾸라지', 'swamp', 'common', 8, 20, 0.005, 0.05, 14, 0.16, '진흙 속을 미끄러지는 작은 늪 주민.',
    MODEL('eel', '#6a5f3f', '#c4b88a', '#4a4129', { len: 1.1, height: 0.1, width: 0.1, pattern: 'spots', patternColor: '#3f3722' })),
  F('bitter', '버들붕어', 'swamp', 'common', 5, 12, 0.004, 0.03, 15, 0.15, '수초 사이를 떠도는 작고 동그란 늪 물고기.',
    MODEL('fish', '#7f8a6a', '#d8dfc0', '#5a6648', { len: 0.55, height: 0.4, width: 0.2, pattern: 'stripes', patternColor: '#3f4732' })),
  F('snakehead', '가물치', 'swamp', 'rare', 30, 80, 0.5, 6, 190, 0.64, '공기 호흡을 하며 진흙 속에서도 사는 늪의 사냥꾼.',
    MODEL('fish', '#3f4a33', '#c8cfa8', '#2a3322', { len: 1.5, height: 0.3, width: 0.26, tail: 'round', pattern: 'spots', patternColor: '#5f6b45', extras: ['bighead', 'teeth'] })),
  F('silk', '늪비단잉어', 'swamp', 'rare', 30, 70, 0.8, 6, 150, 0.55, '안개 속에서 비단처럼 번뜩이는 잉어.',
    MODEL('fish', '#b06a8a', '#f0d0dc', '#8a4a68', { len: 1.15, height: 0.44, width: 0.3, tailSize: 1.2, dorsal: 'large', pattern: 'scales', patternColor: '#7a3a58', extras: ['whiskers'] })),
  F('swampray', '늪가오리', 'swamp', 'rare', 50, 140, 2, 20, 240, 0.62, '녹색 물속에 완벽히 숨어드는 납작한 사냥꾼.',
    MODEL('ray', '#4f5a3a', '#b8c4a0', '#333f26', { len: 1.25, height: 0.15, width: 1.8, pattern: 'spots', patternColor: '#8a9a6a', extras: ['tailwhip'] })),
  F('swampeel', '늪뱀장어', 'swamp', 'epic', 80, 220, 2, 18, 580, 0.7, '안개 낀 수면 아래를 가로지르는 긴 그림자.',
    MODEL('eel', '#3f4a33', '#8a9a72', '#2a3322', { len: 2.2, height: 0.16, width: 0.16, pattern: 'bands', patternColor: '#9ad06a', glow: 0.15 })),
  F('croc', '악어', 'swamp', 'epic', 150, 400, 40, 350, 900, 0.82, '수면 위로 두 눈만 내놓고 기다리는 늪의 포식자. 고기 미끼를 쓰면 확률이 크게 오르고, 일반 미끼로도 아주 낮은 확률로 올라온다.',
    MODEL('croc', '#3f5033', '#c8cfa8', '#2a3a22', { len: 2.2, height: 0.35, width: 0.42, tail: 'round', pattern: 'scales', patternColor: '#2a3a22', extras: ['teeth'] }),
    { requires: { bait: 'meat', rodPower: 0.2 }, note: '고기 미끼 시 악어 확률 32% · 일반 미끼로도 3.5%' }),
  F('swampking', '늪의 용왕', 'swamp', 'legendary', 300, 800, 80, 600, 3800, 0.9, '안개가 가장 짙은 밤에만 모습을 보이는 늪의 주인.',
    MODEL('whale', '#2f4a33', '#7fbf7a', '#1d3322', { len: 2.6, height: 0.55, width: 0.5, tail: 'sail', dorsal: 'sail', pattern: 'scales', patternColor: '#7fbf7a', glow: 0.35, extras: ['horns', 'sparkle'] })),
  F('mist', '안개 망령어', 'swamp', 'mythic', 200, 600, 30, 260, 7200, 1.0, '안개 자체가 살아 움직이는 듯한 반투명한 망령.',
    MODEL('fish', '#c8e0d8', '#ffffff', '#9fc4b8', { len: 1.9, height: 0.5, width: 0.3, tail: 'sail', tailSize: 1.5, glow: 0.9, extras: ['sparkle'] })),

  /* ── 산호초 바다 (연안) ── */
  F('clown', '흰동가리', 'coral', 'common', 4, 9, 0.004, 0.03, 20, 0.2, '말미잘과 함께 사는 주황색 줄무늬 인기인.',
    MODEL('fish', '#ff7a2f', '#ffb37a', '#ff8f45', { len: 0.45, height: 0.4, width: 0.24, pattern: 'bands', patternColor: '#fff7f0' })),
  F('butterfly', '나비고기', 'coral', 'common', 8, 20, 0.02, 0.13, 30, 0.24, '산호 사이를 나풀나풀 헤엄치는 노란 나비.',
    MODEL('fish', '#ffe066', '#fff3b8', '#ffd23f', { len: 0.5, height: 0.62, width: 0.16, pattern: 'stripes', patternColor: '#2b2b2b', extras: ['snout'] })),
  F('tropical', '열대어', 'coral', 'common', 6, 18, 0.01, 0.1, 26, 0.22, '형형색색으로 산호초를 채우는 작은 열대어.',
    MODEL('fish', '#ff7a4a', '#ffe0a8', '#ffd34d', { len: 0.55, height: 0.45, width: 0.2, pattern: 'stripes', patternColor: '#3fd8ff', glow: 0.15 })),
  F('seahorse', '해마', 'coral', 'rare', 6, 22, 0.005, 0.04, 130, 0.22, '꼬리를 말고 산호에 매달려 사는 신비한 물고기.',
    MODEL('horse', '#ffb347', '#ffe0a8', '#ffcf6b', { len: 0.55, height: 0.55, pattern: 'spots', patternColor: '#c97d1e' })),
  F('bluetang', '블루탱', 'coral', 'rare', 10, 25, 0.05, 0.35, 140, 0.4, '꼬리 옆 노란 칼날 같은 가시를 가진 새파란 물고기.',
    MODEL('fish', '#2f6bff', '#7fa8ff', '#ffd34d', { len: 0.7, height: 0.5, width: 0.2, tail: 'crescent', extras: ['spike'] })),
  F('bluedom', '파랑돔', 'coral', 'rare', 18, 45, 0.2, 1.5, 155, 0.44, '전기처럼 파란 몸으로 산호초를 지키는 영역형 물고기.',
    MODEL('fish', '#2f6bff', '#7fa8ff', '#1a4bd6', { len: 0.75, height: 0.55, width: 0.22, pattern: 'grad', patternColor: '#0e2a86', extras: ['spike'] })),
  F('dom', '돔', 'coral', 'rare', 20, 60, 0.3, 3, 170, 0.5, '붉은 몸에 큰 눈, 연안 바위를 드나드는 참돔.',
    MODEL('fish', '#e05a4a', '#ffd9c8', '#c84a3a', { len: 0.8, height: 0.55, width: 0.24, tail: 'fork', pattern: 'scales', patternColor: '#b03a2a' })),
  F('parrot', '앵무고기', 'coral', 'rare', 24, 70, 0.3, 3.2, 185, 0.48, '부리로 산호를 갉아 먹는 청록색 산호초 청소부.',
    MODEL('fish', '#22c7a8', '#9df0de', '#ff7fa8', { len: 0.95, height: 0.44, width: 0.3, tail: 'crescent', pattern: 'scales', patternColor: '#12907a', extras: ['beak'] })),
  F('lionfish', '라이언피쉬', 'coral', 'rare', 15, 40, 0.2, 1.2, 200, 0.5, '독가시를 부채처럼 세운 줄무늬 사자 물고기.',
    MODEL('fish', '#c85a3a', '#ffd9b8', '#ff8f5a', { len: 0.8, height: 0.5, width: 0.24, pattern: 'bands', patternColor: '#f2e0c8', extras: ['spines'] })),
  F('crab', '꽃게', 'coral', 'common', 10, 30, 0.1, 0.8, 70, 0.3, '집게발을 치켜세우고 옆으로 걷는 모래사장의 주인.',
    MODEL('crab', '#e05a3a', '#ffd9b8', '#c84a2a', { len: 1.0, height: 0.5, width: 0.9 })),
  F('shrimp', '새우', 'coral', 'common', 4, 12, 0.005, 0.05, 25, 0.18, '긴 더듬이로 물속을 더듬는 투명한 갑각류.',
    MODEL('shrimp', '#ff9f6a', '#ffd9c8', '#ff7a4a', { len: 0.7, height: 0.25, width: 0.2, glow: 0.15 })),
  F('octopus', '문어', 'coral', 'epic', 40, 120, 1, 15, 520, 0.65, '여덟 다리로 바위틈을 드나드는 영리한 두족류.',
    MODEL('kraken', '#b05a6b', '#e8a0b8', '#7a3a4a', { len: 1.0, height: 0.65, width: 0.55, pattern: 'spots', patternColor: '#ffb8cc', legs: 8, legScale: 0.6, glow: 0.1 })),
  F('squid', '오징어', 'coral', 'rare', 20, 60, 0.2, 2, 180, 0.5, '긴 몸통에 두 개의 긴 다리를 뻗는 연안 오징어.',
    MODEL('squid', '#e8d8c8', '#fff4e8', '#d8b8a8', { len: 1.1, height: 0.4, width: 0.3 })),
  F('flounder', '가자미', 'coral', 'common', 15, 45, 0.2, 2, 80, 0.34, '두 눈이 한쪽으로 몰린 납작한 모래바닥 위장꾼.',
    MODEL('ray', '#a8906a', '#e8dcc0', '#8a7452', { len: 1.0, height: 0.12, width: 1.4, pattern: 'spots', patternColor: '#6a5a3a' })),
  F('skate', '홍어', 'coral', 'rare', 40, 100, 1, 8, 210, 0.55, '긴 꼬리에 날개 같은 몸, 바닥을 미끄러지는 홍어.',
    MODEL('ray', '#7a6a55', '#d8ccb0', '#5a4c3a', { len: 1.3, height: 0.14, width: 1.8, pattern: 'spots', patternColor: '#4a3c2a', extras: ['tailwhip'] })),
  F('ray', '가오리', 'coral', 'rare', 30, 90, 0.8, 6, 160, 0.5, '바닥에 엎드렸다가 날개를 펄럭이며 떠오르는 가오리.',
    MODEL('ray', '#4f5a6b', '#c8d0d8', '#3a4450', { len: 1.2, height: 0.14, width: 1.7, pattern: 'spots', patternColor: '#7a8aa0', extras: ['tailwhip'] })),
  F('coralshark', '산호상어', 'coral', 'epic', 100, 250, 20, 90, 800, 0.72, '산호초 사이를 순찰하는 회갈색 상어. 산호상어.',
    MODEL('shark', '#8a7a5a', '#e8e0cc', '#6a5a3a', { len: 1.6, height: 0.3, width: 0.36, tail: 'crescent', dorsal: 'shark', pattern: 'spots', patternColor: '#5a4a2a', extras: ['gill'] })),
  F('manta', '만타가오리', 'coral', 'epic', 120, 420, 25, 180, 950, 0.72, '날개 같은 지느러미로 바다를 나는 거대한 가오리.',
    MODEL('ray', '#1d2b45', '#e8eef5', '#141f33', { len: 1.6, height: 0.18, width: 2.4, pattern: 'spots', patternColor: '#43587a', extras: ['horns', 'tailwhip'] }), { biomes: ['coral', 'offshore'] }),
  F('turtle', '산호 거북', 'coral', 'epic', 60, 160, 20, 120, 780, 0.66, '등딱지에 산호를 기른 늙은 바다거북.',
    MODEL('fish', '#4f7a5a', '#d8e0b8', '#2f5a3a', { len: 1.3, height: 0.55, width: 0.7, tail: 'round', pattern: 'scales', patternColor: '#8fbf7a', extras: ['bighead'] })),
  F('rainbow', '무지개 산호어', 'coral', 'epic', 30, 80, 0.5, 4, 700, 0.6, '빛을 받으면 일곱 색으로 번지는 산호초의 보석.',
    MODEL('fish', '#ff5f9e', '#9fe0ff', '#ffd34d', { len: 0.9, height: 0.5, width: 0.26, tail: 'crescent', pattern: 'grad', patternColor: '#5f8fff', glow: 0.35, extras: ['sparkle'] })),
  F('napoleon', '황금 나폴레옹', 'coral', 'legendary', 90, 200, 20, 90, 2300, 0.8, '이마가 혹처럼 솟은 산호초의 왕. 황금빛 비늘이 빛난다.',
    MODEL('fish', '#f0b429', '#fff0b8', '#d69200', { len: 1.7, height: 0.58, width: 0.4, tailSize: 1.2, dorsal: 'large', pattern: 'scales', patternColor: '#b57900', glow: 0.3, extras: ['bighead', 'sparkle'] })),
  F('coraldragon', '산호룡', 'coral', 'mythic', 600, 1500, 200, 900, 14000, 1.05, '산호초 아래 잠든 용. 비늘 하나하나가 산호로 자란다.',
    MODEL('whale', '#ff7f6a', '#ffe0c8', '#c85a4a', { len: 2.9, height: 0.6, width: 0.6, tail: 'sail', tailSize: 1.6, dorsal: 'sail', pattern: 'scales', patternColor: '#ffd0a8', glow: 0.6, extras: ['horns', 'sparkle', 'mane'] })),

  /* ── 먼바다 (원양) ── */
  F('mackerel', '고등어', 'offshore', 'common', 20, 45, 0.3, 1.5, 55, 0.35, '등에 파란 물결무늬, 떼로 몰려다니는 등푸른 생선.',
    MODEL('fish', '#2f6b8f', '#e8f4ff', '#1f4a6b', { len: 0.8, height: 0.28, width: 0.18, tail: 'fork', pattern: 'stripes', patternColor: '#8fd0e8' })),
  F('atka', '임연수어', 'offshore', 'common', 25, 55, 0.4, 2, 60, 0.36, '이면수라고도 부르는 차가운 바다의 무리 어종.',
    MODEL('fish', '#5a6b7a', '#d8e0e8', '#3a4a5a', { len: 0.85, height: 0.3, width: 0.2, tail: 'fork', pattern: 'bands', patternColor: '#2f3a4a' })),
  F('flyingfish', '날치', 'offshore', 'common', 20, 45, 0.2, 1, 70, 0.4, '가슴지느러미를 날개처럼 펴고 수면을 나는 물고기.',
    MODEL('fish', '#4f6b9f', '#e8f4ff', '#8fb8e8', { len: 0.9, height: 0.26, width: 0.18, tail: 'fork', pattern: 'grad', patternColor: '#2f4a7f', extras: ['wingfins'] })),
  F('spanish', '삼치', 'offshore', 'rare', 40, 100, 1, 6, 180, 0.58, '날렵한 몸으로 빠르게 달리는 등푸른 대형 어.',
    MODEL('fish', '#3f5a6b', '#d8e8f0', '#2f4a5a', { len: 1.1, height: 0.3, width: 0.22, tail: 'crescent', pattern: 'stripes', patternColor: '#8fb8c8' })),
  F('yellowtail', '방어', 'offshore', 'rare', 40, 120, 1.5, 12, 260, 0.62, '노란 꼬리에 힘센 몸, 겨울 바다의 대표 대어.',
    MODEL('fish', '#3f6b8f', '#ffe08a', '#2f4a6b', { len: 1.1, height: 0.38, width: 0.24, tail: 'crescent', pattern: 'grad', patternColor: '#c8a03a' })),
  F('cod', '대구', 'offshore', 'rare', 50, 130, 2, 20, 300, 0.6, '턱에 더듬이를 단 차가운 바다의 흰살 생선.',
    MODEL('fish', '#7a8a6a', '#e8e8d8', '#5a6a4a', { len: 1.2, height: 0.4, width: 0.3, tail: 'round', pattern: 'spots', patternColor: '#4a5a3a', extras: ['whiskers'] })),
  F('sailfish', '백새치', 'offshore', 'epic', 150, 300, 30, 90, 1300, 0.82, '거대한 돛 같은 등지느러미를 세우는 바다의 질주자.',
    MODEL('long', '#2f6bbf', '#cfe0f2', '#1f4a8f', { len: 1.9, height: 0.3, width: 0.22, tail: 'crescent', dorsal: 'sail', pattern: 'stripes', patternColor: '#8fd0ff', extras: ['bill'] })),
  F('marlin', '청새치', 'offshore', 'epic', 180, 420, 60, 380, 1150, 0.78, '창처럼 긴 주둥이와 돛 같은 지느러미를 가진 최고 속도어.',
    MODEL('long', '#1f4c8f', '#cfe0f2', '#0f2d5c', { len: 1.9, height: 0.3, width: 0.22, tail: 'crescent', tailSize: 1.3, dorsal: 'sail', pattern: 'stripes', patternColor: '#7fb2e8', extras: ['bill'] })),
  F('tuna', '참치', 'offshore', 'epic', 120, 300, 40, 260, 980, 0.74, '시속 70km로 바다를 가르는 근육 덩어리. 낚시꾼의 꿈.',
    MODEL('fish', '#1b3b6f', '#d9e6f2', '#ffe14d', { len: 1.45, height: 0.42, width: 0.36, tail: 'crescent', tailSize: 1.2, dorsal: 'small', pattern: 'grad', patternColor: '#0c1e3c', extras: ['finlets'] })),
  F('hammer', '망치상어', 'offshore', 'epic', 250, 500, 100, 450, 1600, 0.85, '망치 모양으로 넓게 퍼진 머리로 냄새를 추적하는 상어.',
    MODEL('hammer', '#6b7a8a', '#eef3f7', '#4a5a6b', { len: 1.8, height: 0.32, width: 0.4, tail: 'crescent', dorsal: 'shark', extras: ['gill'] })),
  F('saw', '톱상어', 'offshore', 'epic', 200, 500, 80, 350, 1500, 0.84, '톱니가 달린 긴 주둥이로 물고기를 후려치는 톱상어.',
    MODEL('saw', '#8a8272', '#e8e0d0', '#5a5242', { len: 1.9, height: 0.24, width: 0.4, tail: 'crescent', dorsal: 'shark', extras: ['gill'] })),
  F('greatwhite', '백상아리', 'offshore', 'legendary', 380, 620, 500, 1300, 4300, 0.95, '바다의 제왕. 이빨 한 줄에 배가 반으로 갈린다.',
    MODEL('shark', '#4d5b6b', '#ffffff', '#33404d', { len: 2.3, height: 0.44, width: 0.5, tail: 'crescent', tailSize: 1.35, dorsal: 'shark', glow: 0.12, extras: ['gill', 'teeth', 'scar'] })),
  F('narwhal', '일각고래', 'offshore', 'legendary', 300, 500, 800, 1600, 5200, 0.9, '이마에서 나선 뿔이 길게 뻗은 북극의 외뿔고래.',
    MODEL('whale', '#5a6b7a', '#e8f0f4', '#3a4a5a', { len: 2.2, height: 0.5, width: 0.5, tail: 'sail', dorsal: 'small', pattern: 'spots', patternColor: '#c8d8e0', extras: ['tusk'] })),
  F('orca', '범고래', 'offshore', 'legendary', 400, 700, 1500, 3500, 8000, 1.0, '흰 반점과 높은 등지느러미, 바다 최상위 포식자.',
    MODEL('orca', '#1a2028', '#ffffff', '#101418', { len: 2.4, height: 0.55, width: 0.55, tail: 'sail', dorsal: 'shark' })),
  F('humpback', '혹등고래', 'offshore', 'mythic', 900, 1600, 8000, 20000, 16000, 1.1, '긴 가슴지느러미와 노래로 유명한 거대 고래.',
    MODEL('whale', '#2f4a5a', '#c8d8e0', '#1f3a4a', { len: 2.8, height: 0.6, width: 0.6, tail: 'sail', tailSize: 1.6, dorsal: 'small', pattern: 'spots', patternColor: '#8fb0c0', extras: ['longfins'] })),
  F('bluewhale', '대왕고래', 'offshore', 'mythic', 1500, 2800, 20000, 80000, 30000, 1.2, '지구에서 가장 큰 동물. 심장만 자동차 크기다.',
    MODEL('whale', '#3f5a7a', '#c8d8e8', '#2f4a6a', { len: 3.2, height: 0.7, width: 0.7, tail: 'sail', tailSize: 1.8, dorsal: 'small', extras: ['longfins'] })),

  /* ── 심해 ── */
  F('angler', '아귀', 'deep', 'rare', 25, 110, 0.4, 12, 220, 0.5, '머리 위 발광 돌기로 먹이를 유인하는 심해의 사냥꾼.',
    MODEL('angler', '#3a2f4a', '#57496b', '#241d30', { len: 0.9, height: 0.55, width: 0.45, pattern: 'spots', patternColor: '#1a1424', glow: 0.2, extras: ['lure', 'teeth'] })),
  F('coelacanth', '실러캔스', 'deep', 'rare', 80, 190, 20, 85, 275, 0.56, '3억 년을 살아남은 살아있는 화석. 지느러미가 다리처럼 움직인다.',
    MODEL('fish', '#33404f', '#8fa3b5', '#1e2833', { len: 1.25, height: 0.42, width: 0.32, tail: 'round', dorsal: 'sail', pattern: 'spots', patternColor: '#c9d8e4', extras: ['lobefin'] })),
  F('dumbo', '덤보문어', 'deep', 'rare', 20, 60, 1, 6, 480, 0.6, '큰 귀 같은 지느러미로 물속을 팔랑이는 심해 문어.',
    MODEL('kraken', '#c87a9a', '#ffd9e8', '#8a4a6a', { len: 0.8, height: 0.7, width: 0.6, pattern: 'spots', patternColor: '#ffb8cc', legs: 8, legScale: 0.5, glow: 0.2, extras: ['ears'] })),
  F('blobfish', '블롭피쉬', 'deep', 'rare', 30, 70, 2, 9, 520, 0.55, '높은 수압 밖으로 나오면 푹 녹아내리는 젤리 같은 심해어.',
    MODEL('blob', '#e8b8b0', '#ffd9d0', '#c88a80', { len: 1.0, height: 0.7, width: 0.6 })),
  F('giantsquid', '대왕오징어', 'deep', 'epic', 300, 1200, 50, 450, 2200, 0.9, '눈알이 사람 머리만 한 심해의 거대 오징어.',
    MODEL('squid', '#c87a6a', '#ffd9c8', '#8a4a3a', { len: 2.6, height: 0.8, width: 0.8, glow: 0.2 })),
  F('phantom', '심연 유령고기', 'deep', 'legendary', 150, 450, 30, 260, 3200, 0.86, '빛을 삼킨 몸으로 해구를 떠도는 반투명한 물고기.',
    MODEL('fish', '#9fd8ff', '#e8fbff', '#6fb4e8', { len: 1.6, height: 0.44, width: 0.3, tail: 'sail', tailSize: 1.4, dorsal: 'sail', glow: 0.85, extras: ['sparkle'] })),
  F('kraken', '크라켄', 'deep', 'mythic', 700, 1600, 800, 5000, 12000, 1.0, '배를 통째로 끌어내린다는 심연의 거대 두족류.',
    MODEL('kraken', '#5b2a7a', '#b87bd8', '#3a1652', { len: 2.2, height: 1.1, pattern: 'spots', patternColor: '#ff6bd6', glow: 0.5, legs: 8, legScale: 1.6, extras: ['eyes'] })),
  F('leviathan', '리바이어던', 'deep', 'mythic', 900, 2200, 2000, 12000, 15000, 1.1, '뱀처럼 긴 몸으로 심연을 감아 도는 고대의 바다 괴수.',
    MODEL('whale', '#123a44', '#2f6f7c', '#0b242b', { len: 2.8, height: 0.62, width: 0.6, tail: 'sail', tailSize: 1.5, dorsal: 'sail', pattern: 'spots', patternColor: '#5ff2e0', glow: 0.55, extras: ['horns', 'sparkle'] })),
  F('dragonking', '황금 용왕', 'deep', 'mythic', 1200, 3000, 3000, 20000, 20000, 1.2, '심연의 바닥에서 빛나는 용의 왕. 만 년을 살았다고 전해진다.',
    MODEL('whale', '#f2b91c', '#fff0a8', '#c98a00', { len: 3.0, height: 0.66, width: 0.6, tail: 'fan', tailSize: 1.7, dorsal: 'sail', pattern: 'scales', patternColor: '#a86e00', glow: 0.95, extras: ['horns', 'whiskers', 'sparkle', 'mane'] })),

  /* ══════════ 2세계 · 용암 지대 ══════════ */
  F('firepiranha', '불꽃피라냐', 'magma', 'rare', 40, 120, 3, 24, 1300, 0.62, '끓는 용암 가장자리에서 불티를 튀기며 무리를 짓는 사나운 입.',
    MODEL('fish', '#e8442a', '#ffd08a', '#ff7a35', { len: 0.9, height: 0.42, width: 0.26, tail: 'fork', pattern: 'stripes', patternColor: '#7a1408', glow: 0.5, extras: ['teeth'] })),
  F('magmaeel', '마그마장어', 'magma', 'epic', 280, 700, 80, 520, 3000, 0.86, '용암 속을 헤엄쳐도 타지 않는 몸. 손을 대면 지글지글 끓는다.',
    MODEL('eel', '#ff6a1a', '#ffe0a0', '#c22a00', { len: 2.4, height: 0.18, width: 0.18, pattern: 'bands', patternColor: '#8a1a00', glow: 0.75, extras: ['sparkle'] })),
  F('lavasalamander', '화산도롱뇽', 'magma', 'epic', 180, 460, 120, 900, 3500, 0.9, '화산재를 뒤집어쓴 네 발 달린 도롱뇽. 등에서 연기가 피어오른다.',
    MODEL('croc', '#a83212', '#ffb060', '#6b1a06', { len: 2.0, height: 0.3, width: 0.34, pattern: 'spots', patternColor: '#ff8a2a', glow: 0.45, extras: ['spines', 'spike'] })),
  F('obsidianshark', '흑요석상어', 'magma', 'legendary', 400, 980, 4000, 26000, 15000, 1.0, '검은 유리 같은 비늘로 용암빛을 반사하는 상어. 이빨이 흑요석이다.',
    MODEL('shark', '#1a1a22', '#5a5a6a', '#0a0a10', { len: 2.6, height: 0.42, width: 0.46, pattern: 'grad', patternColor: '#a8340e', glow: 0.35, extras: ['teeth', 'scar'] })),
  F('infernoleviathan', '인페르노 리바이어던', 'magma', 'mythic', 1400, 3200, 90000, 420000, 45000, 1.15, '용암 바다의 밑바닥을 기어다니는 불의 고대수. 지나가면 물이 끓는다.',
    MODEL('whale', '#c22a08', '#ffb040', '#5a0a00', { len: 3.2, height: 0.72, width: 0.66, tail: 'sail', tailSize: 1.6, dorsal: 'sail', pattern: 'scales', patternColor: '#ff7a1a', glow: 0.95, extras: ['horns', 'spikes', 'sparkle', 'mane'] }), { requires: { rodPower: 0.45 } }),

  /* ══════════ 2세계 · 핏물호수 ══════════ */
  F('bloodpiranha', '블러드피라냐', 'blood', 'rare', 60, 150, 8, 60, 1400, 0.7, '핏물에 잠긴 이빨. 떼로 몰려들면 배를 반나절 만에 발라낸다.',
    MODEL('fish', '#a80a1a', '#ff8a8a', '#6b0008', { len: 0.95, height: 0.46, width: 0.26, tail: 'fork', pattern: 'stripes', patternColor: '#4a0006', glow: 0.25, extras: ['teeth'] })),
  F('scarletangler', '심홍아귀', 'blood', 'epic', 150, 380, 90, 700, 3300, 0.88, '진홍빛 덩굴미끼를 달고 호수 밑바닥에서 기다리는 아귀.',
    MODEL('angler', '#7a0612', '#ff6a6a', '#3a0008', { len: 1.8, height: 0.62, width: 0.44, glow: 0.6, extras: ['teeth', 'spines'] })),
  F('vampireray', '뱀파이어가오리', 'blood', 'legendary', 380, 860, 2200, 14000, 15000, 0.98, '홍조를 두른 날개를 펼쳐 핏물을 미끄러지는 거대한 가오리.',
    MODEL('ray', '#5a0410', '#e04a5a', '#2a0006', { len: 2.6, height: 0.2, width: 1.5, pattern: 'spots', patternColor: '#ff2a4a', glow: 0.5, extras: ['tailwhip', 'sparkle'] })),
  F('crimsonoctopus', '핏빛문어', 'blood', 'epic', 260, 520, 300, 1800, 3700, 0.92, '붉은 먹물을 뿜어 호수를 통째로 물들인다는 여덟 팔의 사냥꾼.',
    MODEL('squid', '#8a0616', '#ff7a86', '#3a0008', { len: 2.0, height: 0.6, width: 0.6, glow: 0.4 })),
  F('crimsonshark', '크림슨상어', 'blood', 'mythic', 1200, 2600, 60000, 260000, 42000, 1.12, '핏물호수의 지배자. 등지느러미가 수면을 가르면 호수가 조용해진다.',
    MODEL('shark', '#8a0010', '#ff5a6a', '#3a0006', { len: 2.8, height: 0.46, width: 0.5, pattern: 'grad', patternColor: '#ff8a96', glow: 0.5, extras: ['teeth', 'megatooth', 'scar'] }), { requires: { rodPower: 0.38 } }),

  /* ══════════ 2세계 · 전설의강 ══════════ */
  F('galaxysalmon', '은하연어', 'legendriver', 'rare', 70, 180, 12, 90, 1500, 0.68, '별가루를 비늘에 머금고 강을 거스르 오르는 은하빛 연어.',
    MODEL('fish', '#8fd8ff', '#ffffff', '#5aa8e0', { len: 1.0, height: 0.3, width: 0.2, tail: 'fork', pattern: 'scales', patternColor: '#d8f0ff', glow: 0.55, extras: ['sparkle', 'finlets'] })),
  F('goldendragoncarp', '황금용잉어', 'legendriver', 'epic', 220, 520, 260, 1600, 3600, 0.9, '용으로 승천하기 전의 모습이라는 황금 잉어. 수염이 은빛이다.',
    MODEL('fish', '#ffcc33', '#fff6c0', '#e09a00', { len: 1.7, height: 0.5, width: 0.34, tail: 'fan', tailSize: 1.4, dorsal: 'large', pattern: 'scales', patternColor: '#b87808', glow: 0.6, extras: ['whiskers', 'sparkle'] })),
  F('steelsturgeon', '신수철갑상어', 'legendriver', 'legendary', 420, 900, 3000, 18000, 16000, 1.0, '쇠비늘로 온몸을 감은 강의 수호자. 화살도 튕겨 낸다.',
    MODEL('long', '#6f8f9a', '#cfe8f0', '#3a5560', { len: 2.6, height: 0.34, width: 0.36, pattern: 'scales', patternColor: '#a8c8d8', glow: 0.3, extras: ['armor', 'spines', 'whiskers'] })),
  F('galaxyarowana', '성광아로와나', 'legendriver', 'legendary', 300, 700, 1500, 9000, 15000, 0.96, '별자리처럼 빛나는 비늘을 흘리며 강 위를 나는 아로와나.',
    MODEL('fish', '#5ac8ff', '#e8f8ff', '#2a7ac0', { len: 2.2, height: 0.32, width: 0.24, tail: 'fan', tailSize: 1.5, dorsal: 'sail', pattern: 'grad', patternColor: '#c8f0ff', glow: 0.8, extras: ['sparkle', 'finlets', 'scale_sheen'] })),
  F('legenddragonfish', '전설의 용왕어', 'legendriver', 'mythic', 1600, 3600, 120000, 520000, 55000, 1.18, '전설의강이 태어날 때부터 강바닥을 지켜 온 용의 왕. 눈길에 강물이 빛난다.',
    MODEL('whale', '#3aa8d8', '#f0f8ff', '#1a5a8a', { len: 3.4, height: 0.7, width: 0.62, tail: 'fan', tailSize: 1.8, dorsal: 'sail', pattern: 'scales', patternColor: '#ffd34d', glow: 1.0, extras: ['horns', 'whiskers', 'sparkle', 'mane'] }), { requires: { rodPower: 0.54 } }),

  /* ══════════ 2세계 · 벚꽃 연못 ══════════ */
  F('cherrykoi', '벚꽃비단잉어', 'cherry', 'rare', 35, 95, 0.6, 5.5, 1600, 0.62, '분홍 비단을 두른 잉어. 헤엄칠 때마다 꽃잎이 따라 떠오른다.',
    MODEL('fish', '#ff9ec4', '#fff0f6', '#ff6fa8', { len: 1.2, height: 0.42, width: 0.28, tail: 'fan', tailSize: 1.6, dorsal: 'large', pattern: 'spots', patternColor: '#ff5c9a', glow: 0.45, extras: ['whiskers', 'sparkle'] })),
  F('petalray', '꽃잎가오리', 'cherry', 'epic', 90, 220, 4, 28, 3200, 0.82, '넓은 날개가 흩날리는 꽃잎처럼 보이는 연못의 우아한 사냥꾼.',
    MODEL('ray', '#ffb3d1', '#fff5fa', '#ff7fb0', { len: 1.6, height: 0.18, width: 1.7, pattern: 'spots', patternColor: '#ff5c9a', glow: 0.5, extras: ['tailwhip', 'sparkle'] })),
  F('blossomdragon', '꽃바람룡', 'cherry', 'legendary', 260, 560, 40, 220, 15000, 0.96, '봄바람과 함께 연못 위를 나는 분홍 비늘의 용. 지나간 자리에 꽃잎이 흩날린다.',
    MODEL('whale', '#ff9cc8', '#fff0f8', '#ff6aa8', { len: 2.4, height: 0.5, width: 0.46, tail: 'fan', tailSize: 1.6, dorsal: 'sail', pattern: 'scales', patternColor: '#ffe0ee', glow: 0.7, extras: ['whiskers', 'sparkle', 'mane'] }), { requires: { rodPower: 0.3 } }),

  /* ══════════ 2세계 · 수정 호수 ══════════ */
  F('crystaltrout', '수정송어', 'crystal', 'rare', 40, 100, 1, 8, 1700, 0.6, '유리처럼 맑은 비늘에 수정빛이 흐르는 송어.',
    MODEL('fish', '#9fe8ff', '#ffffff', '#6ac8e8', { len: 1.1, height: 0.32, tail: 'fork', pattern: 'scales', patternColor: '#e8fbff', glow: 0.65, extras: ['sparkle'] })),
  F('gemray', '보석가오리', 'crystal', 'epic', 120, 280, 10, 70, 3400, 0.86, '보랏빛 날개에 수정 가루가 박힌 가오리. 호수 밑바닥을 유영한다.',
    MODEL('ray', '#b088ff', '#f0e8ff', '#7a5ae0', { len: 1.8, height: 0.2, width: 1.9, pattern: 'spots', patternColor: '#8fe8ff', glow: 0.62, extras: ['tailwhip', 'sparkle'] })),
  F('crystaldragon', '수정 호수룡', 'crystal', 'legendary', 300, 640, 60, 280, 16000, 1.0, '수정 호수 깊은 곳에 잠든 용. 비늘 하나하나가 영롱한 수정이다.',
    MODEL('whale', '#7ad8f0', '#eafcff', '#4aa8d0', { len: 2.6, height: 0.56, width: 0.52, tail: 'sail', tailSize: 1.6, dorsal: 'sail', pattern: 'scales', patternColor: '#d8f8ff', glow: 0.85, extras: ['horns', 'sparkle', 'mane'] }), { requires: { rodPower: 0.32 } }),

  /* ══════════ 2세계 · 고대 폭포 계곡 ══════════ */
  F('rainbowtrout', '무지개송어', 'waterfall', 'rare', 30, 90, 0.8, 7, 1500, 0.62, '폭포 물보라 속에서 무지개빛 옆줄을 번뜩이는 송어.',
    MODEL('fish', '#7fd8ff', '#fff6e0', '#ff9ab8', { len: 1.05, height: 0.3, tail: 'fork', pattern: 'stripes', patternColor: '#ff8aa8', glow: 0.4, extras: ['sparkle'] })),
  F('valleycarp', '계곡 붉은잉어', 'waterfall', 'epic', 110, 260, 8, 55, 3300, 0.84, '거센 물살을 거슬러 오르는 붉은 비늘의 잉어. 수염이 길다.',
    MODEL('fish', '#e8654a', '#ffe0c8', '#b8402a', { len: 1.7, height: 0.44, width: 0.3, tail: 'fan', tailSize: 1.4, dorsal: 'large', pattern: 'scales', patternColor: '#ffb090', glow: 0.35, extras: ['whiskers'] })),
  F('waterfallserpent', '폭포의 수호룡', 'waterfall', 'legendary', 320, 700, 80, 320, 17000, 1.02, '고대 폭포 뒤에 둥지를 튼 청록빛 수호룡. 폭포가 우렁차게 울리면 모습을 드러낸다.',
    MODEL('whale', '#3ab8a8', '#e0fff8', '#1a8a80', { len: 2.8, height: 0.58, width: 0.54, tail: 'sail', tailSize: 1.6, dorsal: 'sail', pattern: 'scales', patternColor: '#b8fff0', glow: 0.75, extras: ['horns', 'whiskers', 'sparkle', 'mane'] }), { requires: { rodPower: 0.34 } }),

  /* ══════════ 3세계 · 태고의 호수 ══════════ */
  F('ancientlungfish', '고대폐어', 'primordial', 'rare', 60, 160, 3, 20, 4200, 0.62, '공기로 숨 쉬는 원시 물고기. 태고의 호수 바닥에 느긋하게 산다.',
    MODEL('long', '#6a8a5a', '#d8e8b8', '#4a6a3a', { len: 1.5, height: 0.3, width: 0.24, tail: 'fan', pattern: 'spots', patternColor: '#3f5a2f', glow: 0.2, extras: ['whiskers'] })),
  F('sabertoothsalmon', '검치연어', 'primordial', 'epic', 120, 260, 10, 60, 8200, 0.86, '날카로운 이빨이 송곳처럼 솟은 사나운 연어.',
    MODEL('fish', '#c86a4a', '#ffe0c8', '#8a3a2a', { len: 1.4, height: 0.36, width: 0.26, tail: 'fork', pattern: 'stripes', patternColor: '#5a2a1a', extras: ['teeth'] })),
  F('primordialsauro', '태고의 수장룡', 'primordial', 'legendary', 420, 900, 300, 1400, 36000, 1.02, '긴 목을 뽐내며 호수를 유영하는 수장룡. 공룡 시대부터 살아 있었다.',
    MODEL('plesio', '#3f8a7a', '#d8f0e8', '#2a5a50', { len: 2.6, height: 0.4, width: 0.4, tail: 'fan', tailSize: 0.8, pattern: 'spots', patternColor: '#8fe0d4', extras: ['teeth'] }), { requires: { rodPower: 0.32 } }),

  /* ══════════ 3세계 · 붉은 협곡 ══════════ */
  F('canyonsturgeon', '협곡철갑상어', 'canyon', 'rare', 70, 160, 2, 15, 4000, 0.6, '붉은 모래에 몸을 숨기는 철갑상어. 등 골판이 절벽처럼 단단하다.',
    MODEL('long', '#a05a3a', '#f0c8b0', '#703a20', { len: 1.5, height: 0.3, width: 0.3, tail: 'crescent', pattern: 'spots', patternColor: '#5a2a14', extras: ['armor'] })),
  F('canyoncroc', '협곡악어', 'canyon', 'epic', 140, 320, 20, 120, 8000, 0.88, '붉은 협곡의 모래톱에 엎드려 먹잇감을 기다리는 사나운 악어.',
    MODEL('croc', '#b86a3a', '#ffd8b8', '#7a3f1f', { len: 1.8, height: 0.3, width: 0.34, pattern: 'spots', patternColor: '#6a3018', extras: ['spines', 'teeth'] })),
  F('canyonwyrm', '붉은바위 용', 'canyon', 'legendary', 400, 900, 250, 1200, 34000, 1.0, '협곡 절벽에 몸을 녹인 듯 붉은 비늘이 반짝이는 용.',
    MODEL('whale', '#c8552a', '#ffd0a0', '#8a2f12', { len: 2.6, height: 0.56, width: 0.5, tail: 'sail', tailSize: 1.5, dorsal: 'sail', pattern: 'scales', patternColor: '#ffb070', glow: 0.6, extras: ['horns', 'spines', 'sparkle'] }), { requires: { rodPower: 0.3 } }),

  /* ══════════ 3세계 · 성운 호수 ══════════ */
  F('stardustcarp', '별가루잉어', 'nebula', 'rare', 100, 260, 12, 70, 7000, 0.68, '별가루를 비늘에 묻힌 성운 호수의 잉어. 헤엄치면 보랏빛 가루가 흩날린다.',
    MODEL('fish', '#7a6ce8', '#e8e0ff', '#4a3ab8', { len: 1.25, height: 0.44, width: 0.3, tail: 'fan', tailSize: 1.4, dorsal: 'large', pattern: 'scales', patternColor: '#c8b8ff', glow: 0.5, extras: ['whiskers', 'sparkle'] })),
  F('nebularay', '성운가오리', 'nebula', 'epic', 300, 650, 120, 650, 16000, 0.88, '보랏빛 날개에 별빛 점이 박힌 거대한 가오리. 호수 위를 미끄러지듯 난다.',
    MODEL('ray', '#8a6cff', '#e8e0ff', '#5a3ad8', { len: 1.9, height: 0.2, width: 2.0, pattern: 'spots', patternColor: '#7fe8ff', glow: 0.7, extras: ['tailwhip', 'sparkle'] })),
  F('nebulaserpent', '성운 수호룡', 'nebula', 'legendary', 700, 1500, 900, 5200, 42000, 1.02, '성운 호수 깊은 곳에서 별자리를 감고 잠든 수호룡. 비늘이 은하수처럼 빛난다.',
    MODEL('whale', '#6a5ad8', '#ece8ff', '#3a2a9a', { len: 2.7, height: 0.56, width: 0.5, tail: 'sail', tailSize: 1.6, dorsal: 'sail', pattern: 'scales', patternColor: '#bfe8ff', glow: 0.8, extras: ['horns', 'whiskers', 'sparkle', 'mane'] }), { requires: { rodPower: 0.34 } }),
  F('cosmoswhale', '은하 고래', 'nebula', 'mythic', 2200, 4600, 200000, 520000, 72000, 1.15, '성운 호수 자체가 고래의 꿈이라는 전설. 지나간 자리에 별가루가 쏟아진다.',
    MODEL('whale', '#3a3a9a', '#cfe0ff', '#1a1a5a', { len: 3.3, height: 0.72, width: 0.68, tail: 'sail', tailSize: 1.8, dorsal: 'sail', pattern: 'spots', patternColor: '#9fd8ff', glow: 0.9, extras: ['longfins', 'sparkle', 'mane'] }), { requires: { rodPower: 0.5 } }),

  /* ══════════ 3세계 · 오로라 강 ══════════ */
  F('aurorasalmon', '오로라연어', 'aurora', 'rare', 110, 280, 18, 95, 7200, 0.7, '몸을 따라 초록·보랏빛 오로라가 흐르는 연어. 강을 거슬러 오를 때 가장 눈부시다.',
    MODEL('fish', '#5fe8c8', '#e8fff8', '#3ab8a0', { len: 1.1, height: 0.3, width: 0.22, tail: 'fork', pattern: 'grad', patternColor: '#c88aff', glow: 0.55, extras: ['sparkle'] })),
  F('aurorasturgeon', '오로라철갑상어', 'aurora', 'epic', 320, 720, 260, 1500, 17000, 0.9, '오로라 빛을 머금은 골판이 무지개처럼 반짝이는 철갑상어.',
    MODEL('long', '#4ac8b8', '#d8fff4', '#2a8a80', { len: 1.9, height: 0.32, width: 0.32, tail: 'crescent', pattern: 'scales', patternColor: '#d8a8ff', glow: 0.6, extras: ['armor', 'whiskers', 'sparkle'] })),
  F('auroraserpent', '오로라 수호룡', 'aurora', 'legendary', 750, 1600, 1100, 6200, 44000, 1.04, '오로라 강 하늘을 가로질러 흐르는 빛의 수호룡. 몸길이만 16m에 이른다.',
    MODEL('whale', '#3ad8b8', '#e8fff8', '#1a8a78', { len: 2.8, height: 0.56, width: 0.5, tail: 'sail', tailSize: 1.6, dorsal: 'sail', pattern: 'grad', patternColor: '#c88aff', glow: 0.85, extras: ['horns', 'whiskers', 'sparkle', 'mane'] }), { requires: { rodPower: 0.36 } }),
  F('auroradragon', '오로라 용왕어', 'aurora', 'mythic', 2400, 5000, 260000, 560000, 78000, 1.16, '오로라 강이 태어나면서부터 강물을 지켜 온 용왕. 한 번 지나가면 밤하늘이 환해진다.',
    MODEL('whale', '#3ac8e0', '#f0ffff', '#1a6a9a', { len: 3.4, height: 0.7, width: 0.64, tail: 'fan', tailSize: 1.8, dorsal: 'sail', pattern: 'scales', patternColor: '#a8ffd8', glow: 1.0, extras: ['horns', 'whiskers', 'sparkle', 'mane'] }), { requires: { rodPower: 0.52 } }),

  /* ══════════ 3세계 · 천공 산호초 ══════════ */
  F('cloudclown', '구름 흰동가리', 'skyreef', 'rare', 60, 140, 6, 30, 6800, 0.66, '구름처럼 하얀 줄무늬가 있는 천공 산호초의 커다란 인기인.',
    MODEL('fish', '#a8d8ff', '#ffffff', '#7ab8f0', { len: 0.6, height: 0.44, width: 0.24, pattern: 'bands', patternColor: '#ffffff', glow: 0.45, extras: ['sparkle'] })),
  F('skyray', '천공가오리', 'skyreef', 'epic', 280, 620, 100, 560, 16500, 0.87, '하늘빛 날개를 펼쳐 구름 물결을 나는 가오리. 날개 끝이 구름처럼 하얗다.',
    MODEL('ray', '#8fd0ff', '#f0faff', '#5aa8e8', { len: 1.8, height: 0.2, width: 1.9, pattern: 'spots', patternColor: '#ffffff', glow: 0.65, extras: ['tailwhip', 'sparkle'] })),
  F('skyreefdragon', '천공 산호룡', 'skyreef', 'legendary', 700, 1500, 800, 4600, 41000, 1.0, '천공 산호초 위를 유영하는 하늘빛 용. 비늘 틈마다 구름빛 산호가 자란다.',
    MODEL('whale', '#5ab8f0', '#e8f8ff', '#2a78b8', { len: 2.6, height: 0.54, width: 0.5, tail: 'sail', tailSize: 1.5, dorsal: 'sail', pattern: 'scales', patternColor: '#ffe0f0', glow: 0.75, extras: ['horns', 'sparkle', 'mane'] }), { requires: { rodPower: 0.33 } }),
  F('skywhale', '천공고래', 'skyreef', 'mythic', 2100, 4400, 180000, 480000, 70000, 1.13, '구름 바다를 떠다니는 하늘빛 고래. 울음소리가 천둥처럼 산호초에 울린다.',
    MODEL('whale', '#7ab8e8', '#f0faff', '#3a78a8', { len: 3.2, height: 0.68, width: 0.66, tail: 'sail', tailSize: 1.8, dorsal: 'sail', pattern: 'spots', patternColor: '#ffffff', glow: 0.85, extras: ['longfins', 'sparkle'] }), { requires: { rodPower: 0.48 } }),

  /* ══════════ 3세계 · 별똥별 연못 ══════════ */
  F('starfallkoi', '별똥잉어', 'starfall', 'rare', 90, 230, 10, 58, 7000, 0.67, '별똥별이 떨어진 연못에 사는 보랏빛 잉어. 비늘에 노란 별이 반짝인다.',
    MODEL('fish', '#b08aff', '#f4e8ff', '#7a5ad8', { len: 1.15, height: 0.42, width: 0.28, tail: 'fan', tailSize: 1.5, dorsal: 'large', pattern: 'spots', patternColor: '#ffe88a', glow: 0.55, extras: ['whiskers', 'sparkle'] })),
  F('meteorfish', '유성어', 'starfall', 'epic', 300, 680, 140, 720, 17000, 0.89, '별똥별처럼 꼬리를 길게 끌며 연못 위를 가로지르는 불꽃빛 물고기.',
    MODEL('fish', '#ff9a5a', '#fff0d0', '#d85a2a', { len: 1.5, height: 0.38, width: 0.26, tail: 'sail', tailSize: 1.6, dorsal: 'sail', pattern: 'grad', patternColor: '#ffe88a', glow: 0.8, extras: ['sparkle', 'finlets'] })),
  F('starfallserpent', '별똥별 뱀장어', 'starfall', 'legendary', 800, 1700, 1200, 6800, 43000, 1.03, '별똥별이 떨어진 자리에 둥지를 튼 긴 뱀장어. 몸을 따라 별빛 고리가 흐른다.',
    MODEL('eel', '#6a4ad8', '#d8c8ff', '#3a2a8a', { len: 2.8, height: 0.2, width: 0.2, pattern: 'bands', patternColor: '#ffe88a', glow: 0.8, extras: ['sparkle'] }), { requires: { rodPower: 0.35 } }),
  F('galacticleviathan', '은하 리바이어던', 'starfall', 'mythic', 2500, 5200, 300000, 600000, 82000, 1.18, '별똥별 연못 밑바닥에 누운 은하의 고대수. 몸집에 별자리 하나가 통째로 담겨 있다.',
    MODEL('whale', '#2a2a7a', '#8a8ae8', '#10104a', { len: 3.4, height: 0.74, width: 0.68, tail: 'sail', tailSize: 1.6, dorsal: 'sail', pattern: 'spots', patternColor: '#ffe88a', glow: 0.95, extras: ['horns', 'spines', 'sparkle', 'mane'] }), { requires: { rodPower: 0.54 } }),
];

export const FISH_BY_ID = Object.fromEntries(FISH.map((f) => [f.id, f]));
export const FISH_IDS = FISH.map((f) => f.id);
// 악어처럼 '특별 조건'이 있는 어종의 출현 확률 — 해당 미끼가 아니어도 낮은 확률로 올라온다
export const SPECIAL_CHANCE = {
  // baitId: 확률 / 그 밖의 미끼: 확률
  meat: 0.32,
  other: 0.035,
};
export const fishOf = (id) => FISH_BY_ID[id] || (typeof DINOSAUR_BY_ID !== 'undefined' ? DINOSAUR_BY_ID[id] : null) || null;
export const fishOfBiome = (biome) => FISH.filter((f) => f.biome === biome || (Array.isArray(f.biomes) && f.biomes.includes(biome)));
export const rarityOf = (id) => RARITIES[id] || RARITIES.common;

/* ────────────────────────────── 낚싯대 부품 4부위 × 최대 10등급 ────────────────────────────── */
export const PART_SLOTS = [
  { id: 'rod', name: '로드(대)', icon: '🎣', desc: '캐스팅 거리와 대어 확률' },
  { id: 'reel', name: '릴', icon: '⚙️', desc: '감기 속도와 장력 제어' },
  { id: 'line', name: '낚싯줄', icon: '🧵', desc: '버틸 수 있는 장력 한도' },
  { id: 'float', name: '찌', icon: '🎈', desc: '입질 대기와 챔질 여유' },
];
export const PART_SLOT_BY_ID = Object.fromEntries(PART_SLOTS.map((s) => [s.id, s]));

// affinity: 이 부품이 잘 맞는 지역 배열 ('all' = 모든 지역 무난)
export const PARTS = [
  // 로드
  { id: 'rod1', slot: 'rod', tier: 1, name: '기본 낚싯대', cost: 0, affinity: 'all', power: 0.0, big: 0.0, maxKg: 30, desc: '어디서나 무난한 입문용 대 · 30kg까지' },
  { id: 'rod2', slot: 'rod', tier: 2, name: '호수꾼 로드', cost: 240, affinity: ['lake', 'river'], power: 0.06, big: 0.14, maxKg: 120, desc: '호수·강 특화 · 120kg까지 버틴다' },
  { id: 'rod3', slot: 'rod', tier: 3, name: '늪지 사냥대', cost: 900, affinity: ['swamp', 'lake'], power: 0.1, big: 0.2, maxKg: 500, desc: '늪·호수 특화 · 500kg까지' },
  { id: 'rod4', slot: 'rod', tier: 4, name: '산호 원투대', cost: 3200, affinity: ['coral'], power: 0.14, big: 0.26, maxKg: 2500, desc: '산호초 특화 · 2.5톤까지' },
  { id: 'rod5', slot: 'rod', tier: 5, name: '심해 강화대', cost: 12000, affinity: ['deep', 'offshore'], power: 0.2, big: 0.36, maxKg: 12000, desc: '먼바다·심해 특화 · 12톤까지' },
  { id: 'rod6', slot: 'rod', tier: 6, name: '전설의 만능대', cost: 45000, affinity: 'all', power: 0.26, big: 0.5, maxKg: 120000, desc: '어느 바다에서도 · 120톤까지 버티는 전설의 대' },
  { id: 'rod7', slot: 'rod', tier: 7, name: '폭풍의 티타늄대', cost: 120000, affinity: 'all', power: 0.32, big: 0.58, maxKg: 180000, desc: '폭풍을 맞아도 휘지 않는 티타늄 블랭크 · 180톤까지' },
  { id: 'rod8', slot: 'rod', tier: 8, name: '심해 제왕대', cost: 280000, affinity: 'all', power: 0.38, big: 0.66, maxKg: 260000, desc: '심연의 압력을 견디는 제왕의 대 · 260톤까지' },
  { id: 'rod9', slot: 'rod', tier: 9, name: '용왕의 황금대', cost: 600000, affinity: 'all', power: 0.45, big: 0.76, maxKg: 380000, desc: '황금 용왕의 비늘을 감은 대 · 380톤까지' },
  { id: 'rod10', slot: 'rod', tier: 10, name: '태초의 신화대', cost: 1200000, affinity: 'all', power: 0.54, big: 0.9, maxKg: 550000, desc: '태초의 바다를 잠재운 신화의 대 · 550톤까지' },
  // 화석 전용 — 다른 성능은 중급 수준이고, 장착하면 화석이 훨씬 자주 올라온다
  { id: 'rod11', slot: 'rod', tier: 11, name: '고대 화석 발굴대', cost: 12000, affinity: 'all', power: 0.17, big: 0.31, maxKg: 36000, fossilBoost: 4.0, desc: '화석 전용 · 화석 발견 ×4.0 · 36톤까지 · 중급 성능' },
  // ── 확장 낚싯대(12~21등급) ──
  // 예전 세이브의 rod12(구 화석 탐사대)는 rod11로 호환되므로 새 로드는 rod13부터 쓴다.
  // 12~17등급: 화석 상위 라인 + 2·3세계 지역 특화 로드(affinity), 18~21등급: 초월 엔드게임·최상급 발굴함
  { id: 'rod13', slot: 'rod', tier: 12, name: '왕실 화석 탐사대', icon: '🦴', cost: 160000, affinity: 'all', power: 0.38, big: 0.68, maxKg: 280000, fossilBoost: 6.5, portalBoost: 1.5, desc: '상위 화석 발굴대 · 화석 ×6.5 · 포탈 부품 ×1.5 · 280톤까지' },
  { id: 'rod14', slot: 'rod', tier: 13, name: '선사시대 태고대', icon: '🦕', cost: 240000, affinity: ['primordial', 'canyon'], power: 0.40, big: 0.72, maxKg: 320000, desc: '선사시대 특화(태고의 호수·붉은 협곡) · 320톤까지' },
  { id: 'rod15', slot: 'rod', tier: 14, name: '환상의 오로라대', icon: '💎', cost: 420000, affinity: ['cherry', 'crystal', 'waterfall'], power: 0.44, big: 0.78, maxKg: 360000, desc: '2세계 환상 지역 특화(벚꽃·수정·폭포) · 360톤까지' },
  { id: 'rod16', slot: 'rod', tier: 15, name: '핏물 혈홍 작살대', icon: '🩸', cost: 560000, affinity: ['blood'], power: 0.47, big: 0.82, maxKg: 430000, desc: '핏물호수 특화 · 크림슨상어급 대어용 · 430톤까지' },
  { id: 'rod17', slot: 'rod', tier: 16, name: '용암심장 내열대', icon: '🌋', cost: 680000, affinity: ['magma'], power: 0.50, big: 0.86, maxKg: 480000, desc: '용암 지대 특화 내열 로드 · 480톤까지' },
  { id: 'rod18', slot: 'rod', tier: 17, name: '전설강 성운대', icon: '✨', cost: 960000, affinity: ['legendriver'], power: 0.58, big: 0.94, maxKg: 640000, desc: '전설의강 특화 · 전설의 용왕어(520톤)를 버틴다' },
  { id: 'rod19', slot: 'rod', tier: 18, name: '성운의 초월대', icon: '🌌', cost: 2500000, affinity: 'all', power: 0.63, big: 1.00, maxKg: 720000, desc: '태초의 신화대를 넘어선 초월 로드 · 3세계 성운 바다 특화 · 720톤까지' },
  { id: 'rod20', slot: 'rod', tier: 19, name: '차원의 지배자대', icon: '🏆', cost: 4800000, affinity: 'all', power: 0.73, big: 1.12, maxKg: 920000, desc: '차원을 가르는 지배자의 로드 · 920톤까지' },
  { id: 'rod21', slot: 'rod', tier: 20, name: '시공 화석 발굴함', icon: '🦴', cost: 7500000, affinity: 'all', power: 0.82, big: 1.22, maxKg: 1250000, fossilBoost: 12.0, portalBoost: 3.0, desc: '최상급 화석·보물 전용 · 화석 ×12.0 · 포탈 부품 ×3.0 · 1,250톤까지' },
  { id: 'rod22', slot: 'rod', tier: 21, name: '창세의 궁극대', icon: '👑', cost: 10000000, affinity: 'all', power: 0.95, big: 1.40, maxKg: 2000000, rareBoost: 0.35, desc: '모든 것을 넘어선 궁극의 로드 · 희귀 확률 +35% · 2,000톤까지' },
  // 릴
  { id: 'reel1', slot: 'reel', tier: 1, name: '기본 릴', cost: 0, affinity: 'all', speed: 1.0, control: 0.0, desc: '손맛 그대로의 기본 릴' },
  { id: 'reel2', slot: 'reel', tier: 2, name: '호수 스피닝릴', cost: 160, affinity: ['lake', 'river'], speed: 1.1, control: 0.06, desc: '호수·강에서 부드럽게 감긴다' },
  { id: 'reel3', slot: 'reel', tier: 3, name: '늪지 드럼릴', cost: 420, affinity: ['swamp', 'lake'], speed: 1.2, control: 0.1, desc: '끈적한 늪에서도 힘 있게' },
  { id: 'reel4', slot: 'reel', tier: 4, name: '산호 원투릴', cost: 820, affinity: ['coral'], speed: 1.3, control: 0.14, desc: '빠른 산호초 물고기를 따라간다' },
  { id: 'reel5', slot: 'reel', tier: 5, name: '심해 전동릴', cost: 2000, affinity: ['deep', 'offshore'], speed: 1.42, control: 0.2, desc: '깊은 곳의 대어를 끌어올린다' },
  { id: 'reel6', slot: 'reel', tier: 6, name: '황금 만능릴', cost: 5400, affinity: 'all', speed: 1.55, control: 0.24, desc: '모든 지역에서 최고 성능' },
  { id: 'reel7', slot: 'reel', tier: 7, name: '천공 은빛릴', cost: 24000, affinity: 'all', speed: 1.66, control: 0.27, desc: '폭풍 속에서도 미끄러지듯 감기는 은빛 기어' },
  { id: 'reel8', slot: 'reel', tier: 8, name: '신화의 성운릴', cost: 90000, affinity: 'all', speed: 1.78, control: 0.31, desc: '성운을 감아 올리는 신화 등급의 전동릴' },
  // 낚싯줄
  { id: 'line1', slot: 'line', tier: 1, name: '가는 줄', cost: 0, affinity: 'all', limit: 0.9, desc: '기본 줄. 빨간 구간을 피하자' },
  { id: 'line2', slot: 'line', tier: 2, name: '호수 나일론줄', cost: 140, affinity: ['lake', 'river'], limit: 0.93, desc: '호수·강에서 한 번 더 버틴다' },
  { id: 'line3', slot: 'line', tier: 3, name: '늪지 브레이드줄', cost: 380, affinity: ['swamp', 'lake'], limit: 0.945, desc: '수초에 강한 꼬임 줄' },
  { id: 'line4', slot: 'line', tier: 4, name: '산호 카본줄', cost: 760, affinity: ['coral'], limit: 0.96, desc: '산호에 긁혀도 끊기지 않는다' },
  { id: 'line5', slot: 'line', tier: 5, name: '심해 와이어줄', cost: 1900, affinity: ['deep', 'offshore'], limit: 0.972, desc: '심해 대어의 이빨을 견딘다' },
  { id: 'line6', slot: 'line', tier: 6, name: '전설의 은사줄', cost: 5000, affinity: 'all', limit: 0.985, desc: '어디서나 거의 끊기지 않는 줄' },
  { id: 'line7', slot: 'line', tier: 7, name: '폭풍 합사줄', cost: 20000, affinity: 'all', limit: 0.991, desc: '태풍의 장력도 견디는 굵은 합사줄' },
  { id: 'line8', slot: 'line', tier: 8, name: '신화의 성운줄', cost: 75000, affinity: 'all', limit: 0.994, desc: '별빛을 꼬아 만든, 끊김을 모르는 줄' },
  // 찌
  { id: 'float1', slot: 'float', tier: 1, name: '나무 찌', cost: 0, affinity: 'all', wait: 0, window: 0, rare: 0, desc: '단순하지만 쓸 만한 찌' },
  { id: 'float2', slot: 'float', tier: 2, name: '호수 LED찌', cost: 120, affinity: ['lake', 'river'], wait: 0.08, window: 0.06, rare: 0.03, desc: '호수·강에서 입질을 빨리 알려준다' },
  { id: 'float3', slot: 'float', tier: 3, name: '늪지 수중찌', cost: 320, affinity: ['swamp', 'lake'], wait: 0.1, window: 0.05, rare: 0.04, desc: '안개 속에서도 예민하게' },
  { id: 'float4', slot: 'float', tier: 4, name: '산호 형광찌', cost: 680, affinity: ['coral'], wait: 0.12, window: 0.08, rare: 0.05, desc: '산호초에서 입질이 또렷하다' },
  { id: 'float5', slot: 'float', tier: 5, name: '심해 야광찌', cost: 1700, affinity: ['deep', 'offshore'], wait: 0.16, window: 0.1, rare: 0.07, desc: '캄캄한 심해에서도 반짝인다' },
  { id: 'float6', slot: 'float', tier: 6, name: '전설의 별빛찌', cost: 4600, affinity: 'all', wait: 0.2, window: 0.14, rare: 0.1, desc: '별빛을 머금은 최고의 찌' },
  { id: 'float7', slot: 'float', tier: 7, name: '폭풍 예지찌', cost: 18000, affinity: 'all', wait: 0.24, window: 0.16, rare: 0.12, desc: '거친 파도 위에서도 입질을 먼저 알아챈다' },
  { id: 'float8', slot: 'float', tier: 8, name: '신화의 천상찌', cost: 70000, affinity: 'all', wait: 0.28, window: 0.19, rare: 0.16, desc: '하늘의 별자리처럼 빛나는 최상위 찌' },
];
export const PART_BY_ID = Object.fromEntries(PARTS.map((p) => [p.id, p]));
export const partOf = (id) => PART_BY_ID[id] || null;
export const partsOfSlot = (slot) => PARTS.filter((p) => p.slot === slot);
export const DEFAULT_PARTS = { rod: 'rod1', reel: 'reel1', line: 'line1', float: 'float1' };

export function partAffinity(part, biome) {
  if (!part) return 'neutral';
  if (part.affinity === 'all') return 'neutral';
  return part.affinity.includes(biome) ? 'good' : 'bad';
}

// 장착 부품 4개의 상성 합계 (-4 ~ +4)
// 낚싯대(로드)가 버틸 수 있는 무게(kg). 줄이 좋으면 조금 더 버틴다.
export function rodCapacity(rod, line) {
  const base = (rod && rod.maxKg) || 30;
  const bonus = line ? Math.max(0, (line.limit || 0.9) - 0.9) * 12 : 0;
  return base * (1 + bonus);
}

// 물고기 무게를 감당할 수 있는가
export function canHandle(rod, line, kg) {
  return (kg || 0) <= rodCapacity(rod, line);
}

export function affinityScore(equipped, biome) {
  let s = 0;
  for (const slot of PART_SLOTS) {
    const part = partOf(equipped[slot.id]);
    const a = partAffinity(part, biome);
    s += a === 'good' ? 1 : a === 'bad' ? -1 : 0;
  }
  return s;
}

// 상성 → 실제 체감 수치
export function affinityEffects(score) {
  const s = Math.max(-4, Math.min(4, score | 0));
  return {
    score: s,
    wait: 1 - s * 0.05,              // 좋으면 입질이 빨라진다
    window: 1 + s * 0.055,           // 챔질 여유
    tension: 1 - s * 0.035,          // 장력 상승 완화
    wobble: Math.max(0, -s) * 0.09,  // 나쁘면 장력이 흔들린다
    reelSpeed: 1 + s * 0.045,        // 감기 효율
    rare: 1 + s * 0.07,              // 좋은 지역 조합은 희귀어도 잘 걸린다
  };
}

export function equippedParts(save) {
  const eq = (save && save.equipped) || DEFAULT_PARTS;
  return {
    rod: partOf(eq.rod) || partOf(DEFAULT_PARTS.rod),
    reel: partOf(eq.reel) || partOf(DEFAULT_PARTS.reel),
    line: partOf(eq.line) || partOf(DEFAULT_PARTS.line),
    float: partOf(eq.float) || partOf(DEFAULT_PARTS.float),
  };
}

/* ────────────────────────────── 미끼 6등급 ────────────────────────────── */
export const BAITS = [
  { id: 'worm', name: '지렁이', icon: '🪱', cost: 0, free: true, wait: 0, rare: 1, big: 0, diff: 0, desc: '무료 · 언제나 쓸 수 있는 기본 미끼' },
  { id: 'shrimp', name: '새우 미끼', icon: '🦐', cost: 40, wait: 0.2, rare: 1.4, big: 0.06, diff: 0.02, desc: '입질이 빨라지고 희귀어 확률이 오른다' },
  { id: 'lure', name: '반짝 루어', icon: '✨', cost: 120, wait: 0.3, rare: 1.8, big: 0.14, diff: 0.05, desc: '영웅어 확률 상승, 큰 물고기가 잘 물린다' },
  { id: 'glow', name: '발광 미끼', icon: '💠', cost: 360, wait: 0.4, rare: 2.3, big: 0.26, diff: 0.1, desc: '전설어 확률까지 올려 주는 심해 필수 미끼' },
  { id: 'flesh', name: '미끼고기', icon: '🐟', cost: 900, wait: 0.45, rare: 3.0, big: 0.38, diff: 0.18, desc: '포식자를 부르는 살덩이. 신화어 확률 급상승' },
  { id: 'golden', name: '황금 미끼', icon: '🌟', cost: 2400, wait: 0.5, rare: 3.8, big: 0.5, diff: 0.28, desc: '전설·신화어를 노리는 최고급 미끼 (잡기는 더 어렵다)' },
  { id: 'meat', name: '고기 미끼', icon: '🥩', cost: 300, wait: 0.1, rare: 2.0, big: 0.22, diff: 0.15, desc: '생고기. 악어 확률이 32%로 크게 오른다 (일반 미끼로도 3.5%)' },
  { id: 'dino_lure', name: '공룡 유인 미끼', icon: '🍖', cost: 600, wait: 0.15, rare: 2.4, big: 0.3, diff: 0.16, desc: '선사시대 냄새가 진하게 나는 미끼. 공룡을 덫으로 더 잘 유인한다' },
];
export const BAIT_BY_ID = Object.fromEntries(BAITS.map((b) => [b.id, b]));
export const baitOf = (id) => BAIT_BY_ID[id] || BAITS[0];

/* ────────────────────────────── 사료 ────────────────────────────── */
export const FEEDS = [
  { id: 'normal', name: '물고기 사료', icon: '🌾', cost: 25, fullness: 28, grow: 0.012, desc: '포만감 +28 · 아쿠아리움 수입이 늘어난다' },
  { id: 'special', name: '특별 영양 먹이', icon: '🍤', cost: 120, fullness: 75, grow: 0.04, desc: '포만감 +75 · 물고기가 눈에 띄게 자란다' },
];
export const FEED_BY_ID = Object.fromEntries(FEEDS.map((f) => [f.id, f]));

export const AQUARIUM = {
  capacity: 14,             // Lv.1 수용 한도 (levels[0].cap 과 같다)
  maxCollectHours: 8,
  incomePerMinute: 0.006,   // 물고기 가격 × 이 값 × 포만감% 만큼 분당 골드
  decayPerHour: 12,         // 포만감 시간당 감소
  // 아쿠아리움 레벨 — 골드로 올리면 수용 한도와 수입 보너스가 커진다
  levels: [
    { level: 1, cap: 14, cost: 0, income: 1.0, name: 'Lv.1 작은 수조', desc: '기본 전시 수조 · 14마리' },
    { level: 2, cap: 22, cost: 6000, income: 1.15, name: 'Lv.2 넓은 수조', desc: '수조 확장 · 22마리 · 수입 +15%' },
    { level: 3, cap: 32, cost: 22000, income: 1.32, name: 'Lv.3 대형 수조', desc: '대형 전시관 · 32마리 · 수입 +32%' },
    { level: 4, cap: 44, cost: 70000, income: 1.52, name: 'Lv.4 특별 전시관', desc: '특별 전시관 · 44마리 · 수입 +52%' },
    { level: 5, cap: 60, cost: 200000, income: 1.8, name: 'Lv.5 최고급 수조', desc: '최고급 수조 · 60마리 · 수입 +80%' },
  ],
};
export const MAX_AQUARIUM_LEVEL = AQUARIUM.levels.length;
export const aquariumLevelDef = (lv) => AQUARIUM.levels[Math.max(0, Math.min(MAX_AQUARIUM_LEVEL - 1, (lv | 0) - 1))] || AQUARIUM.levels[0];
export const aquariumCap = (lv) => aquariumLevelDef(lv).cap;

/* ────────────────────────────── 화석 ────────────────────────────── */
// 낚시 중 아주 드물게 잡히는 화석. 같은 화석 10개를 모으면 교환소에서 선사시대 동물을 부활시킨다.
export const FOSSILS = [
  {
    id: 'megalodon', name: '메갈로돈 화석', short: '메갈로돈', icon: '🦈', animal: 'megalodon',
    bone: '#e8dfc8', rock: '#6f6a5c', need: 10, weight: 1.0,
    desc: '손바닥만 한 이빨 화석. 1,600만 년 전 바다를 지배한 거대 상어의 흔적.',
  },
  {
    id: 'mosasaurus', name: '모사사우루스 화석', short: '모사사우루스', icon: '🦎', animal: 'mosasaurus',
    bone: '#e2ddc4', rock: '#5f6a5e', need: 10, weight: 0.9,
    desc: '납작한 두개골 조각. 백악기 바다를 헤엄친 거대 해양 파충류.',
  },
  {
    id: 'dunkleosteus', name: '둔클레오스테우스 화석', short: '둔클레오스테우스', icon: '🛡️', animal: 'dunkleosteus',
    bone: '#ded2b2', rock: '#5a5a52', need: 10, weight: 1.1,
    desc: '단단한 갑옷 판 조각. 이빨 대신 뼈 칼날로 먹이를 베던 데본기 어류.',
  },
  {
    id: 'plesiosaurus', name: '플레시오사우루스 화석', short: '네시', icon: '🐉', animal: 'plesiosaurus',
    bone: '#e6e4d0', rock: '#5c6a6a', need: 10, weight: 0.8,
    desc: '길게 뻗은 목뼈 조각. 네시의 전설과 닮은 긴 목의 바다 파충류.',
  },
  {
    id: 'helicoprion', name: '헬리코프리온 화석', short: '헬리코프리온', icon: '🌀', animal: 'helicoprion',
    bone: '#e9e0c6', rock: '#63605a', need: 10, weight: 1.2,
    desc: '나선형으로 감긴 톱니 화석. 하악에 톱니바퀴 같은 이빨을 두른 고대 상어.',
  },
  {
    id: 'livyatan', name: '레비아탄 멜비레이 화석', short: '레비아탄 멜비레이', icon: '🐋', animal: 'livyatan',
    bone: '#ebe0c4', rock: '#575c66', need: 10, weight: 0.62,
    desc: '어른 팔만 한 거대 이빨 화석. 1,300만 년 전 바다를 지배한 거대 선사시대 향유고래의 흔적.',
  },
  {
    id: 'basilosaurus', name: '바실로사우르스 화석', short: '바실로사우르스', icon: '🐍', animal: 'basilosaurus',
    bone: '#e4dcc2', rock: '#5c665c', need: 10, weight: 0.86,
    desc: '길게 이어진 척추뼈 조각. 뱀처럼 긴 몸을 가진 고대 고래의 흔적.',
  },
  {
    id: 'kronosaurus', name: '크로노사우르스 화석', short: '크로노사우르스', icon: '🦎', animal: 'kronosaurus',
    bone: '#e6e0c8', rock: '#5e6a66', need: 10, weight: 0.78,
    desc: '크고 두꺼운 두개골 조각. 짧은 목과 거대한 턱을 가진 플리오사우루스의 흔적.',
  },
  {
    id: 'perucetus', name: '페투세투스 화석', short: '페투세투스', icon: '🐳', animal: 'perucetus',
    bone: '#e2d8bc', rock: '#585a54', need: 10, weight: 0.66,
    desc: '무겁고 두툼한 갈비뼈 조각. 지구 역사상 가장 무거웠던 고대 고래의 흔적.',
  },
  {
    id: 'cymbospondylus', name: '킴보스폰딜로스 화석', short: '킴보스폰딜로스', icon: '🐬', animal: 'cymbospondylus',
    bone: '#e8e0c8', rock: '#606a6e', need: 10, weight: 0.9,
    desc: '길고 뾰족한 주둥이와 척추뼈 조각. 트라이아스기 바다를 누빈 거대 어룡의 흔적.',
  },
  {
    id: 'orthoceras', name: '오르토세라스 화석', short: '오르토세라스', icon: '🐚', animal: 'orthoceras',
    bone: '#e6dcc0', rock: '#66605a', need: 10, weight: 1.05,
    desc: '곧은 원뿔 껍데기의 마디 조각. 고대 바다를 헤엄친 직각 앵무조개류의 흔적.',
  },
];
export const FOSSIL_BY_ID = Object.fromEntries(FOSSILS.map((f) => [f.id, f]));
export const fossilOf = (id) => FOSSIL_BY_ID[id] || null;
// 한 번 던질 때 화석이 걸릴 확률 (기본 5%). 깊은 바다일수록 조금 더 잘 나온다.
export const FOSSIL_CHANCE = 0.05;
export const FOSSIL_CHANCE_BY_BIOME = { lake: 1, river: 1.05, swamp: 1.1, coral: 0.95, offshore: 1.25, deep: 1.6, magma: 1.15, blood: 1.2, legendriver: 1.1, cherry: 1.1, crystal: 1.15, waterfall: 1.1, primordial: 1.3, canyon: 1.25 };

/* ────────────────────────────── 선사시대 동물 ────────────────────────────── */
// 화석 10개로 부활 → 큰 골드로 구매 → 거대한 선사시대 수조에 전시
const P = (id, name, fossilId, minCm, maxCm, minKg, maxKg, reviveGold, price, strength, desc, model, extra = {}) => ({
  id, name, biome: 'deep', rarity: 'mythic', prehistoric: true, fossilId,
  minCm, maxCm, minKg, maxKg, reviveGold, price, strength, desc, model,
  requires: { fossils: FOSSIL_BY_ID[fossilId] ? FOSSIL_BY_ID[fossilId].need : 10 },
  ...extra,
});

export const PREHISTORIC = [
  P('megalodon', '메갈로돈', 'megalodon', 900, 1800, 15000, 60000, 140000, 42000, 1.35,
    '신생대 바다의 제왕. 18m에 이르는 몸과 손바닥보다 큰 이빨로 고래를 사냥했다.',
    MODEL('shark', '#5d6f7d', '#eef4f8', '#3f4f5c', {
      len: 3.1, height: 0.52, width: 0.56, tail: 'crescent', tailSize: 1.35, dorsal: 'shark',
      pattern: 'grad', patternColor: '#2f3d48', extras: ['gill', 'megatooth', 'scar'], sail: 0.2, eyes: 0.9,
    })),
  P('mosasaurus', '모사사우루스', 'mosasaurus', 700, 1500, 5000, 20000, 120000, 34000, 1.3,
    '백악기 바다의 거대 파충류. 악어 같은 긴 주둥이와 노 같은 지느러미로 헤엄쳤다.',
    MODEL('mosasaur', '#3f5f5a', '#cfe4d4', '#2a443f', {
      len: 2.9, height: 0.42, width: 0.36, tail: 'crescent', tailSize: 1.0,
      pattern: 'bands', patternColor: '#27403b', extras: ['teeth', 'gill'], eyes: 0.8,
    })),
  P('dunkleosteus', '둔클레오스테우스', 'dunkleosteus', 500, 900, 2000, 8000, 70000, 18000, 1.2,
    '데본기의 갑옷 어류. 이빨 대신 단단한 뼈 칼날로 무엇이든 잘라 냈다.',
    MODEL('dunkle', '#5a6560', '#cfd8c8', '#3a423d', {
      len: 2.4, height: 0.5, width: 0.44, tail: 'crescent', tailSize: 1.0,
      pattern: 'spots', patternColor: '#3f4a44', extras: ['armor'], eyes: 0.7,
    })),
  P('plesiosaurus', '플레시오사우루스', 'plesiosaurus', 700, 1200, 6000, 18000, 110000, 30000, 1.25,
    '긴 목을 뱀처럼 늘어뜨린 바다 파충류. 네 개의 큰 지느러미로 물속을 날았다.',
    MODEL('plesio', '#3f6f74', '#d8eef0', '#2a4c50', {
      len: 2.7, height: 0.4, width: 0.4, tail: 'fan', tailSize: 0.8,
      pattern: 'spots', patternColor: '#8fd0d4', extras: ['teeth'], eyes: 0.75,
    })),
  P('helicoprion', '헬리코프리온', 'helicoprion', 300, 700, 300, 900, 50000, 12000, 1.15,
    '하악에 나선형 톱니를 두른 고대 상어. 소용돌이 이빨로 먹이를 잘라 냈다.',
    MODEL('helico', '#4f5a6a', '#d8e0e8', '#333c47', {
      len: 2.2, height: 0.44, width: 0.4, tail: 'crescent', tailSize: 1.05, dorsal: 'shark',
      pattern: 'spots', patternColor: '#8fa0b0', extras: ['whorl', 'gill'], eyes: 0.6,
    })),
  P('livyatan', '레비아탄 멜비레이', 'livyatan', 1400, 2000, 30000, 65000, 180000, 56000, 1.42,
    '거대 선사시대 향유고래. 거대한 둥근 머리와 어른 팔만 한 이빨로 다른 고래를 사냥했다.',
    MODEL('livyatan', '#5b6470', '#e8eef2', '#39414b', {
      len: 3.1, height: 0.68, width: 0.74, tail: 'crescent', tailSize: 1.3,
      pattern: 'grad', patternColor: '#434b56', extras: ['teeth', 'bighead', 'scar'], eyes: 0.65,
    })),
  P('basilosaurus', '바실로사우르스', 'basilosaurus', 1200, 2100, 8000, 25000, 150000, 48000, 1.38,
    '길고 뱀 같은 고대 고래. 몸길이 20m에 이르는 가느다란 몸으로 고대 바다를 누볐다.',
    MODEL('basilo', '#3f5a66', '#d8e4e4', '#2a3f48', {
      len: 3.3, height: 0.34, width: 0.36, tail: 'crescent', tailSize: 1.0,
      pattern: 'bands', patternColor: '#2f4a54', extras: ['teeth'], eyes: 0.55,
    })),
  P('kronosaurus', '크로노사우르스', 'kronosaurus', 900, 1400, 10000, 32000, 160000, 52000, 1.4,
    '거대한 짧은 목 플리오사우루스. 2m가 넘는 거대한 두개골과 긴 이빨로 바다의 포식자였다.',
    MODEL('krono', '#3d6668', '#dceeee', '#2a484a', {
      len: 2.9, height: 0.5, width: 0.54, tail: 'fan', tailSize: 0.8,
      pattern: 'spots', patternColor: '#8fd0d4', extras: ['teeth'], eyes: 0.85,
    })),
  P('perucetus', '페투세투스', 'perucetus', 1700, 2300, 80000, 340000, 200000, 64000, 1.48,
    '초거대 중량급 고대 고래. 뼈가 유난히 무겁고 몸이 두툼해 지구 역사상 가장 무거운 동물로 꼽힌다.',
    MODEL('perucetus', '#6a6f66', '#e8eadc', '#444840', {
      len: 3.2, height: 0.92, width: 0.88, tail: 'crescent', tailSize: 1.2,
      pattern: 'scales', patternColor: '#55594e', dorsal: 'none', extras: [], eyes: 0.45,
    })),
  P('cymbospondylus', '킴보스폰딜로스', 'cymbospondylus', 800, 1300, 4000, 15000, 130000, 40000, 1.32,
    '거대 트라이아스기 어룡. 돌고래처럼 유선형 몸에 긴 주둥이와 큰 눈을 가졌다.',
    MODEL('ichthyo', '#3a5b78', '#dceaf2', '#263f56', {
      len: 3.0, height: 0.44, width: 0.42, tail: 'crescent', tailSize: 1.3, dorsal: 'shark',
      pattern: 'spots', patternColor: '#7fa8c8', extras: ['teeth'], eyes: 0.95,
    })),
  P('orthoceras', '오르토세라스', 'orthoceras', 300, 550, 200, 900, 60000, 15000, 1.18,
    '곧은 원뿔 껍데기를 단 고대 오징어류. 물을 뿜어 원뿔 모양 그대로 재빠르게 헤엄쳤다.',
    MODEL('ortho', '#7a6a55', '#e8dcc0', '#4a3f33', {
      len: 2.4, height: 0.5, width: 0.5, tail: 'none',
      pattern: 'bands', patternColor: '#5f5240', extras: [], eyes: 0.7,
    })),
];
export const PREHISTORIC_BY_ID = Object.fromEntries(PREHISTORIC.map((f) => [f.id, f]));
export const prehistoricOf = (id) => PREHISTORIC_BY_ID[id] || null;

// 도감·모델 점검에 쓰는 전체 종 목록 (79종 + 선사시대 5종 = 84종)
export const SPECIES_PLACEHOLDER = null;

// 선사시대 수조 — 일반 아쿠아리움보다 훨씬 거대한 전용 전시관
export const PREHISTORIC_TANK = {
  capacity: 6,
  maxCollectHours: 10,
  incomePerMinute: 0.004,
  decayPerHour: 8,
  width: 44, height: 18, depth: 30,
};

// 수조 안 표시 크기 (모델 단위). 선사시대 동물은 압도적으로 크게.
export const PREHISTORIC_TANK_SCALE = 6.2;

/* ────────────────────────────── 차량·보트 ────────────────────────────── */
export const CARS = [
  { id: 'pickup', name: '낡은 픽업트럭', cost: 0, speed: 21, accel: 9, color: '#c1502e', desc: '섬 마을에서 굴러다니는 첫 차' },
];
export const CAR_BY_ID = Object.fromEntries(CARS.map((c) => [c.id, c]));

export const BOATS = [
  { id: 'rowboat', name: '나룻배', cost: 280, speed: 9, accel: 4.5, cast: 0, color: '#b98a5c', desc: '노를 젓는 작은 배. 연안 낚시용' },
  { id: 'fisher', name: '낚싯배', cost: 2400, speed: 15, accel: 6.5, cast: 0.12, color: '#2f6d86', desc: '빠르고 안정적인 낚싯배. 먼바다까지' },
  { id: 'yacht', name: '호화 요트', cost: 12000, speed: 21, accel: 8.5, cast: 0.25, color: '#f2f6f8', desc: '심해까지 거뜬한 최고급 요트' },
];
export const BOAT_BY_ID = Object.fromEntries(BOATS.map((b) => [b.id, b]));

/* ────────────────────────────── 섬 시설 ────────────────────────────── */
// pos 는 world 좌표(x,z). rot 은 건물이 바라보는 방향(라디안, 0 = +Z 쪽)
export const SHOPS = [
  { id: 'market', name: '물고기 판매대', icon: '🐟', kind: 'market', x: 12, z: 22, rot: 0.94, desc: '잡은 물고기를 팔아 골드로' },
  { id: 'rodshop', name: '낚싯대 상점', icon: '🎣', kind: 'parts', x: 66, z: 26, rot: -0.93, desc: '로드·릴·줄·찌를 부품별로' },
  { id: 'baitshop', name: '미끼 상점', icon: '🪱', kind: 'bait', x: 24, z: 76, rot: 2.63, desc: '등급별 미끼와 장착' },
  { id: 'feedshop', name: '사료 상점', icon: '🌾', kind: 'feed', x: -16, z: 50, rot: 1.67, desc: '아쿠아리움 물고기 먹이' },
  { id: 'boatshop', name: '보트 상점', icon: '⛵', kind: 'boat', x: 150, z: 344, rot: 1.57, desc: '바다로 나갈 배를 구매' },
  { id: 'aquarium', name: '아쿠아리움', icon: '🐠', kind: 'aquarium', x: 112, z: 58, rot: -1.77, desc: '잡은 물고기를 수조에 들인다' },
  { id: 'fossil', name: '화석 교환소', icon: '🦴', kind: 'fossil', x: 92, z: 96, rot: -2.35, desc: '화석 10개로 선사시대 동물을 부활시킨다' },
  { id: 'prehistoric', name: '선사시대 수조', icon: '🦕', kind: 'prehistoric', x: 148, z: 104, rot: -2.4, desc: '부활시킨 거대 동물을 전시하는 초대형 수조' },
];
export const SHOP_BY_ID = Object.fromEntries(SHOPS.map((s) => [s.id, s]));

// 1세계 선사시대 공룡 농장 — 아쿠아리움·선사시대 수조·상점·도로·호수/강/늪과 겹치지 않는 동쪽 평탄 빈터
// (3세계 농장과 같은 save.dinoFarm 목록을 공유한다)·입구는 동쪽(+x) 순환도로 쪽
export const ISLAND_FARM = { x: 270, z: 10, fenceR: 44, capacity: 34, decayPerHour: 6, growthPerHour: 1.5 };

// 빠른 이동 지점 (지도에서 선택)
export const POIS = [
  { id: 'village', name: '섬 마을', icon: '🏘️', x: 30, z: 46, yaw: Math.PI },
  { id: 'lake', name: '호수 부두', icon: '🌅', x: -28, z: -14, yaw: 1.40 },
  { id: 'river', name: '강나루', icon: '🏞️', x: -62, z: 147, yaw: 0.17 },
  { id: 'swamp', name: '늪지 부두', icon: '🌫️', x: -228, z: 231, yaw: -2.44 },
  { id: 'coral', name: '산호초 부두', icon: '🐠', x: 408, z: 143, yaw: -2.09 },
  { id: 'harbor', name: '보트 선착장', icon: '⛵', x: 166, z: 330, yaw: Math.PI },
  { id: 'fossil', name: '화석 교환소', icon: '🦴', x: 84, z: 104, yaw: 0.8 },
  { id: 'prehistoric', name: '선사시대 수조', icon: '🦕', x: 122, z: 84, yaw: 0.75 },
  // 1세계 선사시대 공룡 농장 — 동쪽 해안 순환도로 안쪽 넓고 평탄한 빈터, 입구 동쪽 앞
  { id: 'islandfarm', name: '공룡 농장', icon: '🦖', x: ISLAND_FARM.x + ISLAND_FARM.fenceR + 5, z: ISLAND_FARM.z, yaw: Math.PI / 2 },
];
export const POI_BY_ID = Object.fromEntries(POIS.map((p) => [p.id, p]));
export const SPAWN = { x: 30, z: 52, yaw: Math.PI };

/* ────────────────────────────── 2세계 · 차원 포탈 ────────────────────────────── */
// 1세계 섬 마을 동쪽 언덕의 포탈 → 포탈 부품 3종을 모으면 2세계로 넘어간다.
export const REALM2 = {
  id: 'realm2',
  name: '2세계',
  fullName: '2세계 · 이계의 바다',
  desc: '용암·핏물·전설·벚꽃·수정·폭포가 어우러진 초록빛 또 다른 세계',
  islandPortal: { x: 86, z: 6, yaw: 2.55, r: 9 },
  returnPortal: { x: 110, z: -170, yaw: -2.1, r: 9 },
  spawn: { x: 110, z: -146, yaw: 0 },
  village: { x: 108, z: -112, r: 34 },
  realm3Portal: { x: 138, z: -152, yaw: -0.9, r: 9 },
  // 새로운 3세계(천공의 성운)로 가는 포탈 — 2세계 서쪽 언덕, 이계 마을에서 서북쪽
  realm4Portal: { x: 48, z: -138, yaw: 0.6, r: 9 },
  places: {
    land: '이계의 들판',
    magma: '용암 지대',
    blood: '핏물호수',
    legendriver: '전설의강',
    cherry: '벚꽃 연못',
    crystal: '수정 호수',
    waterfall: '고대 폭포 계곡',
    village: '화목한 이계 마을',
  },
};
export const REALM2_POIS = [
  { id: 'r2portal', name: '귀환 포탈', icon: '🌀', x: 110, z: -158, yaw: 0, realm: 'realm2' },
  { id: 'r2village', name: '이계 마을', icon: '🏘️', x: 108, z: -104, yaw: Math.PI, realm: 'realm2' },
  { id: 'r2magma', name: '용암 지대', icon: '🌋', x: -140, z: -112, yaw: Math.PI, realm: 'realm2' },
  { id: 'r2blood', name: '핏물호수', icon: '🩸', x: 158, z: -58, yaw: Math.PI, realm: 'realm2' },
  { id: 'r2river', name: '전설의강', icon: '✨', x: 66, z: -10, yaw: 2.4, realm: 'realm2' },
  { id: 'r2cherry', name: '벚꽃 연못', icon: '🌸', x: 185, z: -72, yaw: 0, realm: 'realm2' },
  { id: 'r2crystal', name: '수정 호수', icon: '💎', x: -135, z: -122, yaw: 0, realm: 'realm2' },
  { id: 'r2waterfall', name: '고대 폭포 계곡', icon: '🏞️', x: 70, z: 182, yaw: Math.PI, realm: 'realm2' },
  { id: 'r2realm3', name: '선사시대 포탈', icon: '🦕', x: 138, z: -140, yaw: 0, realm: 'realm2' },
  { id: 'r2realm4', name: '3세계 포탈', icon: '🌌', x: 48, z: -124, yaw: 0, realm: 'realm2' },
];

/* ────────────────────────────── 선사시대 세계 (기존 realm3 유지) ────────────────────────────── */
// 넓어진 선사시대 대륙(땅 반지름 600 · 지형 1440) — 남북 대로를 따라 베이스캠프(포탈 → 광장 → 판매대),
// 광장 좌우에 덫·미끼 상점, 서쪽 대로 끝에 공룡 농장이 놓인다.
export const REALM3 = {
  id: 'realm3',
  name: '선사시대 세계',
  fullName: '선사시대 세계 · 공룡의 땅',
  desc: '공룡과 태고의 호수, 붉은 협곡이 살아 숨 쉬는 세계',
  returnPortal: { x: 0, z: 86, yaw: Math.PI, r: 9 },   // 3세계 → 2세계 귀환 포탈 (베이스캠프 남쪽 대로 끝)
  spawn: { x: 0, z: 104, yaw: 0 },                      // 포탈 앞 ⊕ 캠프 쪽을 바라보고 도착
  camp: { x: 0, z: 30, r: 80, h: 3.2 },
  // 선사시대 공룡 농장 — 울타리로 둘러친 방목장 (전시·사육)·입구는 동쪽(+x) 캠프 방향 · 울타리 반지름 44
  dinoFarm: { x: -160, z: 30, r: 46, capacity: 34, decayPerHour: 6, growthPerHour: 1.5 },
  places: {
    land: '선사시대 들판',
    primordial: '태고의 호수',
    canyon: '붉은 협곡',
    camp: '선사시대 베이스캠프',
    farm: '공룡 농장',
  },
};
export const DINO_FARM = REALM3.dinoFarm;
export const REALM3_POIS = [
  { id: 'r3portal', name: '2세계 귀환 포탈', icon: '🌀', x: 0, z: 94, yaw: 0, realm: 'realm3' },
  { id: 'r3camp', name: '베이스캠프', icon: '🏕️', x: 0, z: 44, yaw: 0, realm: 'realm3' },
  { id: 'r3lake', name: '태고의 호수', icon: '🦕', x: -364, z: -140, yaw: -Math.PI / 2, realm: 'realm3' },
  { id: 'r3canyon', name: '붉은 협곡', icon: '🏜️', x: 237, z: 322, yaw: -Math.PI / 2, realm: 'realm3' },
  { id: 'r3farm', name: '공룡 농장', icon: '🦖', x: -111, z: 30, yaw: Math.PI / 2, realm: 'realm3' },
];
export const POIS_OF_REALM = (realm) => (realm === 'realm2' ? REALM2_POIS : realm === 'realm3' ? REALM3_POIS : realm === 'realm4' ? REALM4_POIS : POIS);

/* ────────────────────────────── 3세계 · 천공의 성운 (새 낚시 세계) ────────────────────────────── */
// 2세계 서쪽 언덕의 '3세계 포탈' → 별빛 부품 10종을 모두 모으면 열리는 낚시 중심 세계.
// 베이스캠프(천공 마을)를 중심으로 성운 호수 · 오로라 강 · 천공 산호초 · 별똥별 연못 네 바다가 둘러 있다.
export const REALM4 = {
  id: 'realm4',
  name: '3세계',
  fullName: '3세계 · 천공의 성운',
  desc: '성운 호수·오로라 강·천공 산호초·별똥별 연못이 빛나는 하늘빛 낚시 세계',
  portal: { x: 48, z: -138, yaw: 0.6, r: 9 },          // 2세계 안의 3세계 포탈
  returnPortal: { x: 0, z: 96, yaw: Math.PI, r: 9 },    // 3세계 → 2세계 귀환 포탈
  spawn: { x: 0, z: 118, yaw: 0 },
  camp: { x: 0, z: 10, r: 46, h: 3.0 },
  car: { x: -12, z: 46, yaw: 0.7 },                     // 천공 마을에 세워 둔 성운 탐사차
  places: {
    land: '천공의 들판',
    nebula: '성운 호수',
    aurora: '오로라 강',
    skyreef: '천공 산호초',
    starfall: '별똥별 연못',
    camp: '천공 마을',
  },
};
export const REALM4_SHOPS = [
  { id: 'r4market', kind: 'market', name: '천공 판매대', icon: '🌌', x: 0, z: -22, rot: 0, desc: '3세계에서 잡은 물고기를 판다' },
  { id: 'r4bait', kind: 'bait', name: '천공 미끼 상점', icon: '🪱', x: -28, z: 8, rot: 1.5, desc: '3세계 바다에 맞는 미끼와 장착' },
  { id: 'r4rodshop', kind: 'parts', name: '천공 낚싯대 상점', icon: '🎣', x: 28, z: 8, rot: -1.5, desc: '3세계 대어를 버틸 로드·릴·줄·찌' },
];
export const SHOP4_BY_ID = Object.fromEntries(REALM4_SHOPS.map((s) => [s.id, s]));
export const REALM4_POIS = [
  { id: 'r4portal', name: '2세계 귀환 포탈', icon: '🌀', x: 0, z: 112, yaw: 0, realm: 'realm4' },
  { id: 'r4camp', name: '천공 마을', icon: '🏘️', x: 0, z: 26, yaw: 0, realm: 'realm4' },
  { id: 'r4nebula', name: '성운 호수', icon: '🌌', x: -69, z: 35, yaw: Math.PI / 2, realm: 'realm4' },
  { id: 'r4aurora', name: '오로라 강', icon: '🌈', x: 126, z: 46, yaw: Math.PI / 2, realm: 'realm4' },
  { id: 'r4skyreef', name: '천공 산호초', icon: '🪼', x: 85, z: -120, yaw: -Math.PI / 2, realm: 'realm4' },
  { id: 'r4starfall', name: '별똥별 연못', icon: '🌠', x: 178, z: 74, yaw: Math.PI, realm: 'realm4' },
];
export const ALL_POIS = [...POIS, ...REALM2_POIS, ...REALM3_POIS, ...REALM4_POIS];

// 포탈 부품 3종 — 낚시로 하나씩 건진다
export const PORTAL_PARTS = [
  { id: 'core', name: '차원핵', icon: '🔮', color: '#7fe8ff', desc: '포탈의 심장. 공간을 접어 여는 힘이 담겨 있다.' },
  { id: 'frame', name: '차원 뼈대', icon: '🔗', color: '#ffd45e', desc: '포탈의 골격. 두 세계를 이어 주는 금속 고리.' },
  { id: 'rune', name: '차원 룬', icon: '🔯', color: '#ff8ae0', desc: '포탈의 좌표를 정하는 룬 조각.' },
];
export const PORTAL_PART_BY_ID = Object.fromEntries(PORTAL_PARTS.map((p) => [p.id, p]));
export const PORTAL_NEED = PORTAL_PARTS.length;
export const PORTAL_DROP = {
  base: 0.03,        // 낚싯대 1회당 기본 확률 (3%)
  pityStep: 0.002,   // 못 건질수록 조금씩만 확률 상승
  max: 0.08,
  realm2Bonus: 1.3,  // 2세계에서는 조금 더 잘 나온다
};

/* ── 3세계 포탈 부품 10종 — 10종을 모으는 체감이 좋도록 기본 5.5% · 피티 +0.5%p · 상한 18% ── */
export const PORTAL4_PARTS = [
  { id: 'stardust', name: '별가루', icon: '✨', color: '#ffe88a', desc: '성운 호수 바닥에서 낚여 올라온 반짝이는 별의 가루.' },
  { id: 'comet', name: '혜성 조각', icon: '☄️', color: '#ff9a5a', desc: '혜성의 꼬리에서 떨어져 나온 붉은 돌조각.' },
  { id: 'prism', name: '무지개 프리즘', icon: '🔷', color: '#7fe8ff', desc: '오로라의 빛을 일곱 갈래로 나누는 수정.' },
  { id: 'feather', name: '천공 깃털', icon: '🪶', color: '#a8d8ff', desc: '하늘을 나는 새가 떨어뜨린 구름빛 깃털.' },
  { id: 'bell', name: '성운 종', icon: '🔔', color: '#c8a4ff', desc: '흔들면 우주가 울린다는 작은 종.' },
  { id: 'key', name: '별자리 열쇠', icon: '🗝️', color: '#ffd45e', desc: '별을 이어 만든 열쇠. 차원의 문을 연다.' },
  { id: 'lens', name: '천체 렌즈', icon: '🔭', color: '#7fffd8', desc: '멀리 떨어진 세계를 비추는 렌즈.' },
  { id: 'petal', name: '은하 꽃잎', icon: '🌸', color: '#ff9ad8', desc: '은하수 가운데 피어나는 꽃의 꽃잎.' },
  { id: 'crown', name: '별의 왕관', icon: '👑', color: '#ffcf6a', desc: '별들이 스스로 내려 주었다는 작은 왕관.' },
  { id: 'galaxy', name: '은하핵', icon: '🌌', color: '#9f8aff', desc: '은하의 중심에서 빛나는 마지막 조각.' },
];
export const PORTAL4_PART_BY_ID = Object.fromEntries(PORTAL4_PARTS.map((p) => [p.id, p]));
export const PORTAL4_NEED = PORTAL4_PARTS.length;
export const PORTAL4_DROP = {
  base: 0.055,       // 낚싯대 1회당 기본 확률 (5.5%) — 10종을 모으기 좋은 수준
  pityStep: 0.005,   // 못 건질수록 회당 +0.5%p (25회 연속 실패 시 상한 도달)
  max: 0.18,         // 피티 상한 18%
  realm2Bonus: 1.1,  // 2세계에서는 아주 조금 더 잘 나온다
};

/* ── 2세계 전용 아쿠아리움은 없앴다 — 2세계 물고기도 섬의 일반 아쿠아리움에 넣는다 ── */
// (예전 세이브 호환을 위해 이름만 남겨 둔다)
export const REALM_TANKS = [];
export const REALM_TANK_BY_ID = {};
export function realmTankForBiome() { return null; }

/* ────────────────────────────── 선사시대 베이스캠프 상점 ────────────────────────────── */
export const REALM3_SHOPS = [
  { id: 'trapshop', kind: 'trapshop', name: '덫 상점', icon: '🪤', x: -32, z: 12, rot: 1.058, desc: '공룡을 잡는 등급별 덫' },
  { id: 'r3bait', kind: 'bait', name: '선사시대 미끼 상점', icon: '🪱', x: 32, z: 12, rot: -1.058, desc: '태고의 호수 미끼와 공룡 유인 미끼' },
  { id: 'r3market', kind: 'market', name: '선사시대 판매대', icon: '🦖', x: 0, z: -4, rot: 0, desc: '잡은 공룡과 물고기를 판다' },
];
export const SHOP3_BY_ID = Object.fromEntries(REALM3_SHOPS.map((s) => [s.id, s]));

/* ────────────────────────────── 덫 · 공룡 ────────────────────────────── */
export const TRAPS = [
  { id: 'trap1', tier: 1, name: '나무 덫', icon: '🪵', cost: 280, power: 1, desc: '기본 나무 덫 · 벨로시랩터까지' },
  { id: 'trap2', tier: 2, name: '강철 덫', icon: '⛓️', cost: 1400, power: 2, desc: '강철 덫 · 트리케라톱스·프테라노돈까지' },
  { id: 'trap3', tier: 3, name: '티타늄 덫', icon: '💠', cost: 6000, power: 3, desc: '티타늄 덫 · 브라키오사우루스까지' },
  { id: 'trap4', tier: 4, name: '고대 마력 덫', icon: '🔮', cost: 24000, power: 4, desc: '최고급 마력 덫 · 티라노사우루스·스피노사우루스도 포획' },
];
export const TRAP_BY_ID = Object.fromEntries(TRAPS.map((t) => [t.id, t]));
export const trapOf = (id) => TRAP_BY_ID[id] || null;

export const DINOSAURS = [
  { id: 'velociraptor', name: '벨로시랩터', icon: '🦎', rarity: 'rare', biome: 'dino', dinoKind: 'raptor', scale: 1.25,
    minCm: 160, maxCm: 240, minKg: 15, maxKg: 45, price: 9000, strength: 0.7, requiredTrap: 1, spawnWeight: 30,
    desc: '무리 지어 사냥하는 날랜 발톱의 포식자. 나무 덫에도 걸린다.',
    model: MODEL('croc', '#7a9a5a', '#e0f0c0', '#4a6a3a', { len: 1.6, height: 0.34, width: 0.32, tail: 'long', pattern: 'stripes', patternColor: '#3f5a2a', extras: ['teeth', 'spines'] }) },
  { id: 'triceratops', name: '트리케라톱스', icon: '🦏', rarity: 'epic', biome: 'dino', dinoKind: 'trike', scale: 1.7,
    minCm: 350, maxCm: 600, minKg: 1200, maxKg: 3500, price: 22000, strength: 0.85, requiredTrap: 2, spawnWeight: 20,
    desc: '세 개의 뿔과 거대한 프릴로 초원을 지키는 초식 거인. 강철 덫 이상 필요.',
    model: MODEL('croc', '#8a7a5a', '#e8dcc0', '#5a4a34', { len: 2.0, height: 0.44, width: 0.5, tail: 'round', pattern: 'spots', patternColor: '#6a5a3a', extras: ['horns', 'armor'] }) },
  { id: 'pteranodon', name: '프테라노돈', icon: '🦅', rarity: 'epic', biome: 'dino', dinoKind: 'ptero', scale: 1.5,
    minCm: 500, maxCm: 800, minKg: 20, maxKg: 60, price: 26000, strength: 0.8, requiredTrap: 2, spawnWeight: 16,
    desc: '하늘을 나는 날개폭 7m의 익룡. 강철 덫 이상 필요.',
    model: MODEL('ray', '#a86a4a', '#ffe0c8', '#6a3a24', { len: 2.0, height: 0.2, width: 2.2, pattern: 'grad', patternColor: '#d8a070', extras: ['sparkle'] }) },
  { id: 'brachiosaurus', name: '브라키오사우루스', icon: '🦕', rarity: 'legendary', biome: 'dino', dinoKind: 'brachio', scale: 2.2,
    minCm: 1500, maxCm: 2400, minKg: 20000, maxKg: 45000, price: 60000, strength: 0.95, requiredTrap: 3, spawnWeight: 10,
    desc: '긴 목을 들어 높은 나뭇잎을 먹는 온순한 거인. 티타늄 덫 이상 필요.',
    model: MODEL('plesio', '#6f9a6a', '#d8f0c8', '#446a40', { len: 2.8, height: 0.5, width: 0.46, tail: 'long', pattern: 'spots', patternColor: '#8ab880', extras: ['whiskers'] }) },
  { id: 'tyrannosaurus', name: '티라노사우루스', icon: '🦖', rarity: 'mythic', biome: 'dino', dinoKind: 'trex', scale: 2.1,
    minCm: 1000, maxCm: 1400, minKg: 6000, maxKg: 9000, price: 180000, strength: 1.2, requiredTrap: 4, spawnWeight: 1.5,
    desc: '백악기 최강의 육식 공룡. 매우 드물게 나타나며 고대 마력 덫으로만 잡힌다.',
    model: MODEL('croc', '#5a6a4a', '#c8d8a8', '#2f3a24', { len: 2.6, height: 0.56, width: 0.56, tail: 'long', pattern: 'stripes', patternColor: '#2a3320', extras: ['teeth', 'bighead', 'spines'] }) },
  { id: 'spinosaurus', name: '스피노사우루스', icon: '🐊', rarity: 'mythic', biome: 'dino', dinoKind: 'spino', scale: 2.2,
    minCm: 1200, maxCm: 1600, minKg: 7000, maxKg: 11000, price: 220000, strength: 1.25, requiredTrap: 4, spawnWeight: 1.5,
    desc: '등에 거대한 돛을 세운 반수성 포식자. 매우 드물며 고대 마력 덫으로만 잡힌다.',
    model: MODEL('croc', '#4a7a6a', '#c8f0e0', '#2a4a40', { len: 2.8, height: 0.58, width: 0.56, tail: 'long', dorsal: 'sail', pattern: 'spines', patternColor: '#e07040', extras: ['teeth', 'bighead'] }) },
  { id: 'stegosaurus', name: '스테고사우루스', icon: '🦕', rarity: 'epic', biome: 'dino', dinoKind: 'stego', scale: 1.9,
    minCm: 600, maxCm: 900, minKg: 2500, maxKg: 5500, price: 24000, strength: 0.82, requiredTrap: 2, spawnWeight: 14,
    desc: '등을 따라 두 줄로 선 다이아몬드 골판과 꼬리 끝 네 개의 가시를 가진 초식 공룡. 강철 덫 이상 필요.',
    model: MODEL('croc', '#6e8a5a', '#e6e8c0', '#8a5a3a', { len: 2.4, height: 0.56, width: 0.56, tail: 'long', pattern: 'spots', patternColor: '#c47a3e', extras: ['spines', 'armor'] }) },
  { id: 'ankylosaurus', name: '안킬로사우루스', icon: '🐢', rarity: 'epic', biome: 'dino', dinoKind: 'anky', scale: 1.7,
    minCm: 500, maxCm: 800, minKg: 3000, maxKg: 6500, price: 23000, strength: 0.8, requiredTrap: 2, spawnWeight: 14,
    desc: '등 전체를 덮은 뼈 갑옷과 옆가시, 묵직한 꼬리 곤봉을 가진 갑옷 초식 공룡. 강철 덫 이상 필요.',
    model: MODEL('croc', '#8a7450', '#efe0bc', '#5a4a32', { len: 2.2, height: 0.5, width: 0.62, tail: 'round', pattern: 'armor', patternColor: '#c9a25a', extras: ['armor', 'horns'] }) },
  { id: 'parasaurolophus', name: '파라사우롤로푸스', icon: '🦎', rarity: 'rare', biome: 'dino', dinoKind: 'para', scale: 1.8,
    minCm: 600, maxCm: 1000, minKg: 1800, maxKg: 3500, price: 13000, strength: 0.72, requiredTrap: 2, spawnWeight: 17,
    desc: '뒤로 길게 뻗은 관형 볏으로 무리와 소통하는 초식 공룡. 강철 덫 이상 필요.',
    model: MODEL('croc', '#5f8f86', '#e8ecbc', '#d0783c', { len: 2.4, height: 0.52, width: 0.5, tail: 'long', pattern: 'stripes', patternColor: '#3c5a48', extras: ['spines'] }) },
  { id: 'carnotaurus', name: '카르노타우루스', icon: '🦖', rarity: 'legendary', biome: 'dino', dinoKind: 'carno', scale: 1.75,
    minCm: 700, maxCm: 950, minKg: 1300, maxKg: 2200, price: 42000, strength: 0.9, requiredTrap: 3, spawnWeight: 8,
    desc: '눈 위 짧은 뿔 한 쌍과 뭉툭한 주둥이, 작은 앞발을 가진 날랜 육식 공룡. 티타늄 덫 이상 필요.',
    model: MODEL('croc', '#9a4a34', '#efcfae', '#5a2618', { len: 2.2, height: 0.54, width: 0.48, tail: 'long', pattern: 'stripes', patternColor: '#3a1810', extras: ['teeth', 'horns'] }) },
  { id: 'quetzalcoatlus', name: '케찰코아틀루스', icon: '🦅', rarity: 'legendary', biome: 'dino', dinoKind: 'quetzal', scale: 1.6,
    minCm: 700, maxCm: 1100, minKg: 200, maxKg: 260, price: 48000, strength: 0.88, requiredTrap: 3, spawnWeight: 7,
    desc: '긴 목과 창 같은 부리, 넓은 가죽 날개를 가진 초거대 익룡. 티타늄 덫 이상 필요.',
    model: MODEL('ray', '#7a6a9a', '#f0e0d0', '#c9854a', { len: 2.6, height: 0.2, width: 3.0, pattern: 'grad', patternColor: '#e0a070', extras: ['sparkle'] }) },
  { id: 'giganotosaurus', name: '기가노토사우루스', icon: '🐉', rarity: 'mythic', biome: 'dino', dinoKind: 'giga', scale: 2.2,
    minCm: 1200, maxCm: 1500, minKg: 7000, maxKg: 10000, price: 240000, strength: 1.28, requiredTrap: 4, spawnWeight: 1,
    desc: '티라노와 쌍벽을 이루는 초대형 육식 공룡. 매우 드물게 나타나며 고대 마력 덫으로만 잡힌다.',
    model: MODEL('croc', '#4f5c3c', '#c6c8a0', '#2e3524', { len: 2.9, height: 0.58, width: 0.54, tail: 'long', pattern: 'stripes', patternColor: '#20261a', extras: ['teeth', 'bighead', 'spines'] }) },
  { id: 'compsognathus', name: '콤프소그나투스', icon: '🦎', rarity: 'rare', biome: 'dino', dinoKind: 'compy', scale: 0.7,
    minCm: 80, maxCm: 140, minKg: 2, maxKg: 6, price: 5000, strength: 0.6, requiredTrap: 1, spawnWeight: 24,
    desc: '무리 지어 작은 먹이를 쫓는 날렵한 소형 수각류. 긴 꼬리로 균형을 잡는다. 나무 덫에도 걸린다.',
    model: MODEL('croc', '#c9903a', '#f0e0b0', '#8a5a28', { len: 1.4, height: 0.34, width: 0.28, tail: 'long', pattern: 'stripes', patternColor: '#8a5a28', extras: ['teeth'] }) },
  { id: 'apatosaurus', name: '아파토사우루스', icon: '🦕', rarity: 'legendary', biome: 'dino', dinoKind: 'apato', scale: 2.3,
    minCm: 1800, maxCm: 2700, minKg: 20000, maxKg: 35000, price: 64000, strength: 0.98, requiredTrap: 3, spawnWeight: 9,
    desc: '굵은 목과 묵직한 몸집, 채찍 같은 꼬리를 가진 거대한 용각류. 티타늄 덫 이상 필요.',
    model: MODEL('plesio', '#6a8a6a', '#dcecc8', '#466a46', { len: 2.8, height: 0.52, width: 0.48, tail: 'long', pattern: 'spots', patternColor: '#86ac80', extras: ['whiskers'] }) },
  { id: 'diplodocus', name: '디플로도쿠스', icon: '🦕', rarity: 'legendary', biome: 'dino', dinoKind: 'diplo', scale: 2.3,
    minCm: 2000, maxCm: 3000, minKg: 12000, maxKg: 25000, price: 68000, strength: 0.96, requiredTrap: 3, spawnWeight: 8,
    desc: '아주 긴 목과 채찍처럼 가는 긴 꼬리를 가진 용각류. 티타늄 덫 이상 필요.',
    model: MODEL('plesio', '#8a905a', '#e8e8c0', '#5a6034', { len: 3.0, height: 0.46, width: 0.44, tail: 'long', pattern: 'stripes', patternColor: '#5a6034', extras: ['whiskers'] }) },
  { id: 'pachycephalosaurus', name: '파키케팔로사우루스', icon: '🐏', rarity: 'epic', biome: 'dino', dinoKind: 'pachy', scale: 1.5,
    minCm: 400, maxCm: 600, minKg: 400, maxKg: 700, price: 25000, strength: 0.84, requiredTrap: 2, spawnWeight: 13,
    desc: '두꺼운 돔형 두개골과 머리 둘레 돌기로 박치기를 하는 이족보행 초식 공룡. 강철 덫 이상 필요.',
    model: MODEL('croc', '#b08a5a', '#f0e0c0', '#7a5a34', { len: 1.8, height: 0.48, width: 0.42, tail: 'long', pattern: 'spots', patternColor: '#8a6238', extras: ['horns'] }) },
  { id: 'dilophosaurus', name: '딜로포사우루스', icon: '🦖', rarity: 'epic', biome: 'dino', dinoKind: 'dilo', scale: 1.55,
    minCm: 550, maxCm: 750, minKg: 300, maxKg: 500, price: 27000, strength: 0.84, requiredTrap: 2, spawnWeight: 12,
    desc: '머리 위 두 개의 둥근 볏이 선명한 육식 공룡. 강철 덫 이상 필요.',
    model: MODEL('croc', '#a85a3a', '#f0d0b0', '#d8a040', { len: 2.0, height: 0.5, width: 0.42, tail: 'long', pattern: 'stripes', patternColor: '#7a3a22', extras: ['teeth'] }) },
  { id: 'allosaurus', name: '알로사우루스', icon: '🦖', rarity: 'legendary', biome: 'dino', dinoKind: 'allo', scale: 1.9,
    minCm: 800, maxCm: 1100, minKg: 1500, maxKg: 2500, price: 46000, strength: 0.94, requiredTrap: 3, spawnWeight: 8,
    desc: '눈 위 볏과 세 개의 발톱 손으로 사냥하는 쥐라기 최강의 포식자. 티타늄 덫 이상 필요.',
    model: MODEL('croc', '#6a7a5a', '#d8e0b8', '#4a5638', { len: 2.4, height: 0.54, width: 0.48, tail: 'long', pattern: 'stripes', patternColor: '#3c4630', extras: ['teeth', 'spines'] }) },
  { id: 'baryonyx', name: '바리오닉스', icon: '🐊', rarity: 'epic', biome: 'dino', dinoKind: 'baryo', scale: 1.7,
    minCm: 700, maxCm: 950, minKg: 800, maxKg: 1500, price: 30000, strength: 0.86, requiredTrap: 2, spawnWeight: 12,
    desc: '악어처럼 긴 주둥이와 거대한 엄지 발톱으로 물고기를 낚아채는 반수성 포식자. 강철 덫 이상 필요.',
    model: MODEL('croc', '#5a7a6a', '#d0e8d8', '#3a5a4a', { len: 2.4, height: 0.52, width: 0.46, tail: 'long', pattern: 'spots', patternColor: '#2f4a3c', extras: ['teeth'] }) },
  { id: 'deinonychus', name: '데이노니쿠스', icon: '🦎', rarity: 'rare', biome: 'dino', dinoKind: 'deino', scale: 1.05,
    minCm: 250, maxCm: 350, minKg: 60, maxKg: 100, price: 11000, strength: 0.76, requiredTrap: 1, spawnWeight: 20,
    desc: '무리 지어 사냥하며 낫 발톱을 들어 올리는 날랜 포식자. 나무 덫에도 걸린다.',
    model: MODEL('croc', '#7a8a5a', '#e0e8c0', '#5a6a3a', { len: 1.7, height: 0.36, width: 0.32, tail: 'long', pattern: 'stripes', patternColor: '#4a5a2a', extras: ['teeth'] }) },
  { id: 'utahraptor', name: '유타랩터', icon: '🦖', rarity: 'epic', biome: 'dino', dinoKind: 'utah', scale: 1.45,
    minCm: 500, maxCm: 700, minKg: 300, maxKg: 500, price: 26000, strength: 0.86, requiredTrap: 2, spawnWeight: 14,
    desc: '큰 낫 발톱을 가진 대형 랩터. 깃털이 난 팔과 꼬리로 균형을 잡는다. 강철 덫 이상 필요.',
    model: MODEL('croc', '#9a6a4a', '#f0dcc0', '#5a3a24', { len: 2.1, height: 0.46, width: 0.4, tail: 'long', pattern: 'stripes', patternColor: '#5a3a24', extras: ['teeth'] }) },
  { id: 'oviraptor', name: '오비랍토르', icon: '🦎', rarity: 'rare', biome: 'dino', dinoKind: 'oviraptor', scale: 1.05,
    minCm: 150, maxCm: 220, minKg: 25, maxKg: 40, price: 10000, strength: 0.7, requiredTrap: 1, spawnWeight: 18,
    desc: '이 없는 단단한 부리와 높은 볏을 가진 깃털 공룡. 나무 덫에도 걸린다.',
    model: MODEL('croc', '#c07a5a', '#f0e0c8', '#d8483a', { len: 1.5, height: 0.4, width: 0.34, tail: 'long', pattern: 'stripes', patternColor: '#8a4a34', extras: [] }) },
  { id: 'therizinosaurus', name: '테리지노사우루스', icon: '🦕', rarity: 'legendary', biome: 'dino', dinoKind: 'therizino', scale: 1.9,
    minCm: 800, maxCm: 1000, minKg: 3000, maxKg: 5000, price: 50000, strength: 0.92, requiredTrap: 3, spawnWeight: 7,
    desc: '어마어마하게 긴 세 발톱과 깃털을 가진 초식성 수각류. 티타늄 덫 이상 필요.',
    model: MODEL('croc', '#8a7a5a', '#e8e0b8', '#b86a3a', { len: 2.4, height: 0.56, width: 0.5, tail: 'long', pattern: 'spines', patternColor: '#6a5a3a', extras: ['teeth'] }) },
  { id: 'gallimimus', name: '갈리미무스', icon: '🦕', rarity: 'rare', biome: 'dino', dinoKind: 'galli', scale: 1.35,
    minCm: 400, maxCm: 600, minKg: 150, maxKg: 300, price: 14000, strength: 0.72, requiredTrap: 1, spawnWeight: 16,
    desc: '타조처럼 긴 목과 다리로 무리 지어 달리는 날랜 초식 공룡. 나무 덫에도 걸린다.',
    model: MODEL('croc', '#b8a070', '#f0e8c8', '#8a7248', { len: 2.0, height: 0.46, width: 0.38, tail: 'long', pattern: 'stripes', patternColor: '#8a7248', extras: [] }) },
  { id: 'edmontosaurus', name: '에드몬토사우루스', icon: '🦕', rarity: 'epic', biome: 'dino', dinoKind: 'edmonto', scale: 1.85,
    minCm: 900, maxCm: 1200, minKg: 3000, maxKg: 5000, price: 28000, strength: 0.8, requiredTrap: 2, spawnWeight: 12,
    desc: '오리 부리와 머리 위 낮은 볏 능선을 가진 대형 초식 공룡. 강철 덫 이상 필요.',
    model: MODEL('croc', '#6a7a8a', '#e0e4e8', '#c86a4a', { len: 2.4, height: 0.52, width: 0.5, tail: 'long', pattern: 'stripes', patternColor: '#4a5a68', extras: ['spines'] }) },
  { id: 'iguanodon', name: '이구아노돈', icon: '🦕', rarity: 'epic', biome: 'dino', dinoKind: 'iguanodon', scale: 1.8,
    minCm: 700, maxCm: 1000, minKg: 2500, maxKg: 4500, price: 27000, strength: 0.82, requiredTrap: 2, spawnWeight: 13,
    desc: '엄지의 뾰족한 발톱과 단단한 부리를 가진 초식 공룡. 강철 덫 이상 필요.',
    model: MODEL('croc', '#6a8a7a', '#e4ecd8', '#3a5a4a', { len: 2.3, height: 0.5, width: 0.48, tail: 'long', pattern: 'stripes', patternColor: '#3a5a4a', extras: [] }) },
  { id: 'styracosaurus', name: '스티라코사우루스', icon: '🦏', rarity: 'legendary', biome: 'dino', dinoKind: 'styraco', scale: 1.85,
    minCm: 500, maxCm: 700, minKg: 2000, maxKg: 3500, price: 44000, strength: 0.9, requiredTrap: 3, spawnWeight: 8,
    desc: '프릴 가장자리를 따라 뻗은 긴 가시들과 코뿔이 무서운 각룡. 티타늄 덫 이상 필요.',
    model: MODEL('croc', '#9a6a5a', '#f0dcc8', '#6a4030', { len: 2.1, height: 0.48, width: 0.52, tail: 'round', pattern: 'spots', patternColor: '#6a4030', extras: ['horns'] }) },
  { id: 'pachyrhinosaurus', name: '파키리노사우루스', icon: '🦏', rarity: 'epic', biome: 'dino', dinoKind: 'pachyrhino', scale: 1.8,
    minCm: 550, maxCm: 750, minKg: 1500, maxKg: 3000, price: 29000, strength: 0.85, requiredTrap: 2, spawnWeight: 12,
    desc: '뿔 대신 두개골 위에 두툼한 뼈 융기가 있는 각룡. 강철 덫 이상 필요.',
    model: MODEL('croc', '#8a7a6a', '#ece0cc', '#5a4a3a', { len: 2.0, height: 0.46, width: 0.5, tail: 'round', pattern: 'spots', patternColor: '#5a4a3a', extras: ['horns', 'armor'] }) },
  { id: 'kentrosaurus', name: '켄트로사우루스', icon: '🦕', rarity: 'rare', biome: 'dino', dinoKind: 'kentro', scale: 1.3,
    minCm: 300, maxCm: 450, minKg: 400, maxKg: 800, price: 14000, strength: 0.74, requiredTrap: 1, spawnWeight: 18,
    desc: '어깨와 꼬리에 길고 날카로운 가시가 솟은 소형 검룡. 나무 덫에도 걸린다.',
    model: MODEL('croc', '#7a8a4a', '#e6e8b8', '#5a4a2a', { len: 1.9, height: 0.46, width: 0.44, tail: 'long', pattern: 'spots', patternColor: '#c08a3a', extras: ['spines'] }) },
  { id: 'euoplocephalus', name: '유오플로케팔루스', icon: '🐢', rarity: 'epic', biome: 'dino', dinoKind: 'euoplo', scale: 1.7,
    minCm: 500, maxCm: 700, minKg: 1500, maxKg: 3000, price: 25000, strength: 0.82, requiredTrap: 2, spawnWeight: 14,
    desc: '등을 덮은 단단한 뼈 갑옷과 꼬리 곤봉, 눈꺼풀까지 덮은 갑옷이 특징인 곡룡. 강철 덫 이상 필요.',
    model: MODEL('croc', '#8a6a4a', '#efe0b8', '#5a4028', { len: 2.1, height: 0.48, width: 0.58, tail: 'round', pattern: 'armor', patternColor: '#c09a52', extras: ['armor', 'horns'] }) },
  { id: 'argentinosaurus', name: '아르젠티노사우루스', icon: '🦕', rarity: 'mythic', biome: 'dino', dinoKind: 'argentino', scale: 2.4,
    minCm: 2500, maxCm: 3500, minKg: 40000, maxKg: 70000, price: 260000, strength: 1.3, requiredTrap: 4, spawnWeight: 0.8,
    desc: '지구 역사상 가장 무거운 육상 동물로 꼽히는 초대형 용각류. 매우 드물며 고대 마력 덫으로만 잡힌다.',
    model: MODEL('plesio', '#7a8a6a', '#dce8c8', '#4a5a3a', { len: 3.0, height: 0.54, width: 0.5, tail: 'long', pattern: 'spots', patternColor: '#5a6a4a', extras: ['whiskers'] }) },
  { id: 'dimorphodon', name: '디모르포돈', icon: '🦅', rarity: 'rare', biome: 'dino', dinoKind: 'dimorpho', scale: 1.1,
    minCm: 100, maxCm: 160, minKg: 2, maxKg: 5, price: 12000, strength: 0.7, requiredTrap: 1, spawnWeight: 16,
    desc: '긴 꼬리와 육식성 주둥이를 가진 작은 익룡. 나무 덫에도 걸린다.',
    model: MODEL('ray', '#9a7a5a', '#ffe8d0', '#6a4a2a', { len: 1.2, height: 0.2, width: 1.4, pattern: 'grad', patternColor: '#c89a70', extras: ['sparkle'] }) },
  { id: 'd_rex', name: '디-렉스', icon: '🦖', rarity: 'mythic', biome: 'dino', dinoKind: 'd_rex', scale: 2.3,
    minCm: 1300, maxCm: 1700, minKg: 8000, maxKg: 12000, price: 320000, strength: 1.35, requiredTrap: 4, spawnWeight: 0.45,
    desc: '뒤틀려 부풀어 오른 기형 두개골과 거대한 상체·앞발을 가진 초희귀 변이 육식 공룡. 극히 드물게 고대 마력 덫에만 걸린다.',
    model: MODEL('croc', '#4a4640', '#a8a090', '#1e1c1a', { len: 2.9, height: 0.6, width: 0.58, tail: 'long', pattern: 'stripes', patternColor: '#141210', extras: ['teeth', 'bighead', 'spines'] }) },
  { id: 'indominus_rex', name: '인도미누스 렉스', icon: '🐉', rarity: 'mythic', biome: 'dino', dinoKind: 'indominus', scale: 2.25,
    minCm: 1200, maxCm: 1600, minKg: 7000, maxKg: 10000, price: 300000, strength: 1.32, requiredTrap: 4, spawnWeight: 0.45,
    desc: '창백한 백색 피부와 붉은 눈, 목과 등을 따라 솟은 깃털 돌기, 길고 날카로운 네 발가락 앞발톱을 가진 하이브리드 최상위 포식자. 극히 드물게 고대 마력 덫에만 걸린다.',
    model: MODEL('croc', '#dcdcd8', '#f6f4ec', '#9aa2aa', { len: 2.9, height: 0.58, width: 0.56, tail: 'long', pattern: 'spines', patternColor: '#b8bcc2', extras: ['teeth', 'bighead', 'spines'] }) },
];
export const DINOSAUR_BY_ID = Object.fromEntries(DINOSAURS.map((d) => [d.id, d]));
export const dinosaurOf = (id) => DINOSAUR_BY_ID[id] || null;
// 하늘을 나는 익룡(프테라노돈·케찰코아틀루스) — 야생 스폰·농장·들기는 날개를 펼친 자세로 처리한다
export const DINO_FLYERS = ['ptero', 'quetzal', 'dimorpho'];
export const isFlyerDino = (def) => !!def && DINO_FLYERS.includes(def.dinoKind);


/* ────────────────────────────── 확률·가격 헬퍼 ────────────────────────────── */
// 지역 + 장비 + 미끼가 반영된 등급 가중치.
// 좋은 미끼·상성 좋은 부품일수록 높은 등급의 가중치가 크게 오른다.
export function rarityWeights(biomeId, { parts = null, baitId = 'worm', score = 0 } = {}) {
  const biome = biomeOf(biomeId);
  const bait = baitOf(baitId);
  const fl = (parts && parts.float) || partOf(DEFAULT_PARTS.float);
  const rd = (parts && parts.rod) || null;
  // 낚싯대 자체의 희귀 확률 보너스(창세의 궁극대 등)
  const rareBonus = (bait.rare - 1) + (fl ? fl.rare || 0 : 0) + Math.max(0, score) * 0.07 + (rd && rd.rareBoost ? rd.rareBoost : 0);
  const out = {};
  for (const r of RARITY_ORDER) {
    let w = biome.weights[r] || 0;
    if (w <= 0) { out[r] = 0; continue; }
    const idx = RARITIES[r].idx;
    if (idx > 0) w *= Math.max(0.15, 1 + rareBonus * (0.42 + 0.3 * idx));
    out[r] = w;
  }
  return out;
}

export function catchValue(def, sizeT) {
  const t = Math.max(0, Math.min(1, sizeT));
  return Math.max(1, Math.round(def.price * (0.6 + 1.15 * t)));
}

export function fightDifficulty(baitId, rarity, sizeT, score = 0) {
  const bait = baitOf(baitId);
  const idx = (RARITIES[rarity] || RARITIES.common).idx;
  return Math.max(0.7, (1 + bait.diff * (0.35 + 0.32 * idx) + Math.max(0, sizeT) * 0.25) * (1 - Math.max(0, score) * 0.015));
}

export function formatGold(g) {
  return Math.floor(g).toLocaleString('ko-KR');
}

/* ────────────────────────────── 전체 종 목록 (물고기 + 선사시대 동물 + 공룡) ────────────────────────────── */
export const SPECIES = [...FISH, ...PREHISTORIC, ...DINOSAURS];
export const SPECIES_BY_ID = Object.fromEntries(SPECIES.map((f) => [f.id, f]));
export const speciesOf = (id) => SPECIES_BY_ID[id] || null;
