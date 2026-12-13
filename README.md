# 🎣 낚시의 섬 (Fishing-)

아이패드·스마트폰·데스크톱 브라우저에서 바로 즐기는 **3D 웹 낚시 게임**입니다.
빌드 도구 없이 순수 HTML/CSS/JS + Three.js(저장소에 벤더링, CDN 의존 없음)로 동작합니다.

**플레이:** https://coconawe-dev.github.io/Fishing-/

## 게임 내용

- **낚시터 4곳** — 잔잔한 호수(부두) · 산호초 바다(낚싯배) · 심해 밤바다(등불 배) · 심연의 해구(유령 나룻배)
  - 물결 셰이더, 하늘 그라데이션, 별·달·등대·산호·뼈 아치 등 낚시터별 3D 배경
- **낚시 4단계** — ① 길게 눌러 파워 게이지 캐스팅 → ② 찌가 잠기는 `❗` 순간 탭 챔질 → ③ 장력(빨간 구간) 관리하며 릴링 → ④ 3D 물고기가 물 밖으로 튀어 오르는 포획 연출
- **물고기 25종** — 일반·희귀·영웅·전설·신화 5등급, 종마다 다른 3D 모델(가오리·장어·상어·아귀·문어·리바이어던·용왕 등 8가지 체형 + 무늬 텍스처)
- **도감** — 종별 포획 수·최대 크기·최대 무게를 `localStorage`에 저장
- **상점·업그레이드** — 물고기 판매, 낚싯대(대어 확률)·릴(감기 속도·장력 제어)·낚싯줄(한계 장력) 5단계, 미끼 4종, 낚시터 해금

## 조작

| 상황 | 조작 |
| --- | --- |
| 캐스팅 | 큰 버튼을 **길게 눌러** 파워를 채우고 놓기 |
| 챔질 | 찌가 쑥 잠기고 `❗`가 뜨면 **탭** |
| 릴링 | 버튼을 **꾹 눌러** 감기, 장력이 빨간 구간에 닿기 전에 손 놓기 |
| 회수 | ↩ 버튼 |
| 메뉴 | 🎒 상점/가방 · 📖 도감 · 🗺️ 낚시터 · 🔊 소리 |

데스크톱에서는 `Space` 키로도 캐스팅/릴링할 수 있습니다.

## 구조

```
index.html        화면 골격 (HUD·모달·독)
styles.css        모바일 우선 반응형 스타일 (safe-area, touch-action)
src/config.js     물고기 25종·낚시터 4곳·장비·미끼·확률 데이터
src/sim.js        순수 게임 로직 (상태 전이·장력·도감·상점·세이브)
src/models.js     물고기/소품 3D 모델 (기본 도형 + 캔버스 텍스처)
src/scene.js      물 셰이더·하늘·낚싯대·찌·연출
src/ui.js         DOM UI (THREE 비의존)
src/audio.js      WebAudio 합성 효과음
src/main.js       앱 진입점·입력·게임 루프
tests/smoke.mjs   로직·데이터·모델 스모크 테스트
tests/ui.mjs      jsdom UI 배선 테스트
vendor/three.module.js  Three.js r169
```

## 테스트

```bash
PATH=/workspace/.node/bin:$PATH node tests/smoke.mjs   # 557 checks
PATH=/workspace/.node/bin:$PATH node tests/ui.mjs      # 90 checks (npm i --no-save jsdom)
```

## 세이브 초기화

도움말(?) → **처음부터 다시 시작** 을 두 번 누르면 `localStorage`가 초기화됩니다.
