# 전자레인지 돼요?

새벽 1시에 AI가 추천한 간편식을 그 용기 그대로 돌려도 되는지 확인하고, 삐 소리가 나기 3초 전에 폰이 먼저 알려 주는 웹 서비스입니다.

## 실행

```
npx serve .              # 화면 보기
node --test test.mjs     # 테스트
FOODSAFETY_KEY=... node check.mjs   # 포장재질 시험
```

## 파일

| 파일 | 하는 일 |
|---|---|
| `index.html` | 화면과 CSS 전체 |
| `app.js` | 판정, 결과 화면, 3초 전 알림, 오류 안내 |
| `data.json` | GenRank 순위(측정 주 2026-12-27)와 출처를 확인한 조리 표기 |
| `check.mjs` | 식품안전나라 I1250에서 포장재질이 얼마나 나오는지 세는 시험 |

조리 시간은 제품 표기에 적힌 출력(700W, 1000W)의 값만 씁니다. 표기를 못 찾은 제품은 "포장 확인"으로 보여 줍니다. 순위 출처는 [GenRank.com](https://www.genrank.com/ko-kr/c/products-food-instant)입니다.
