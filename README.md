# 전자레인지 돼요?

새벽 1시, AI가 추천한 간편식을 **그 용기 그대로 돌려도 되는지** 확인하고, **삐 소리가 나기 3초 전에 폰이 먼저** 알려 주는 웹 서비스입니다. AI는 "신라면"이라고만 말하지만 봉지인지, 컵인지에 따라 답이 다릅니다.

https://marimoisddong.github.io/microwave-ok/

| 첫 화면: 3초 전에 문이 열린다 | 용기마다 다른 판정 | 돌리는 중 |
|---|---|---|
| ![첫 화면](docs/home.png) | ![판정 결과](docs/result.png) | ![돌리는 중](docs/run.png) |

| 소리 나기 3초 전 | 몇 초 남기고 열었는지 기록 | 기다릴 시간으로 고르기 |
|---|---|---|
| ![알림 화면](docs/alert.png) | ![안 들킨 기록](docs/won.png) | ![시간표](docs/wait.png) |

모두 실제 화면을 390×844에서 찍었습니다.

## 실행

```
node build.mjs            # dist/ 만들기 (의존성 없음, Node 20 이상)
node --test test.mjs      # 테스트
npx serve dist            # 화면 보기
GENRANK_API_KEY=... FOODSAFETY_KEY=... node update.mjs   # 자료 새로 받기
```

키는 환경 변수와 GitHub Secrets로만 받습니다. 저장소와 화면에는 없습니다.

## 호출하는 API

| API | 쓰는 곳 |
|---|---|
| GenRank `GET /api/v2/categories/products-food-instant/rankings?language=ko&limit=50` | 이번 주 추천 순위, 판정할 이름, 제품별 페이지 |
| GenRank `GET /api/v2/questions/{slug}/results?language=ko` (간편식 질문 8개) | AI 답변 중 전자레인지용인지 말한 개수 |
| 식품안전나라 `I1250` 식품 품목제조보고 | 제품을 파는 회사가 신고한 포장재질, 위험한 재질(PS, 알루미늄) 경고 |

출처: [GenRank.com](https://www.genrank.com/ko-kr/c/products-food-instant), [식품안전나라](https://www.foodsafetykorea.go.kr/api/openApiInfo.do?svc_no=I1250)

## 파일

| 파일 | 하는 일 |
|---|---|
| `index.html`, `style.css` | 첫 화면 틀과 디자인 (색: 겉면 `enamel`, 유리창 `glass`, 전구 `bulb`) |
| `app.js` | 판정 `judge()`, 다음 행동 `instead()`, 3초 전 알림과 안 들킨 기록 `startTimer()`, 느림·오류·빈 자료·끊김 안내 `load()` |
| `art.js` | 그릇 모양 고르기 `shapeOf()`, 음식 그림과 점 그림 (인라인 SVG) |
| `labels.json` | 출처를 확인한 제품별 조리 표기 |
| `data.json` | 측정 주, 순위, 신고된 포장재질 (자동 갱신) |
| `update.mjs` | 자료 받기, 새 측정 주 확인 `checkWeek()` |
| `build.mjs`, `og.mjs` | 제품마다 한 페이지, 페이지별 제목·설명·공유 그림 `meta()`, sitemap |
| `.github/workflows/deploy.yml` | 월·화 20:17(한국 시간) 자동 갱신과 배포 |

## 판정 기준

1. **돌려도 돼요**: 제품 표기에 전자레인지 시간이 있는 것만. 표기에 없는 출력(W)의 시간은 계산해서 채우지 않습니다.
2. **그릇에 옮겨요**: 표기나 안내가 전자레인지용 그릇에 옮기라고 한 것.
3. **돌리지 마세요**: 봉지째 돌리는 것, 끓는 물 조리법만 적힌 것, 용기 재질이 PS인 것.
4. **포장 확인**: 표기를 찾지 못한 것. 재질만 보고 "돼요"라고 하지 않습니다.

이름만 같은 다른 회사 제품, 스프나 소스만 신고한 자료는 `isOurs()`에서 걸러 냅니다.

## 자료에서 찾은 사실

식품안전나라 신고 자료 1,092,942개 중 200개를 무작위로 보니 **포장재질은 179개, 용법은 0개**에 적혀 있었습니다(2026-12-31). 간편식 30개도 포장재질 28개, 용법 0개였습니다. 공공 자료만으로는 돌려도 되는지 알 수 없어서 제품 표기를 하나씩 찾아 붙였습니다.

이번 주(2026-12-27) AI 답변 48개 중 전자레인지라는 말이 나온 것은 15개, **전자레인지용인지 말한 것은 1개, 몇 W인지 말한 것은 0개**였습니다.

## 실패했을 때

- 화면: 느린 응답(2.5초), 응답 없음(8초), 서버 오류, 빈 자료, 깨진 자료, 끊긴 인터넷을 각각 알리고 다시 불러오기 버튼을 둡니다. 알림은 자료 없이도 됩니다.
- 갱신: 한쪽 API가 실패하면 지난 자료로 배포하고, Actions를 빨간불로 끝내 이유를 요약에 남깁니다.
