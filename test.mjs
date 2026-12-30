// 실행: node --test test.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { judge, timeFor, stage, familyLine, clock, say, resultView, rankView, led } from './app.js';
const data = JSON.parse(readFileSync('data.json', 'utf8')), names = (t) => judge(t, data).map((p) => p.name);

test('신라면이라고만 하면 봉지, 블랙 큰컵, 컵을 나눠 보여 준다', () => { assert.deepEqual(judge('신라면', data).map((p) => p.verdict), ['no', 'ok', 'check']); assert.equal(familyLine('농심 신라면', data).verdict, 'mix'); });
test('긴 이름을 짧은 이름으로 잘못 읽지 않는다', () => { assert.deepEqual(names('신라면 더 레드'), ['신라면 더 레드']); assert.equal(judge('신라면 툼바', data)[0].verdict, 'check'); assert.deepEqual(names('신라면 블랙'), ['신라면블랙 큰컵 101g']); assert.deepEqual(names('햇반 컵반'), ['햇반 컵반 황태국밥 170g']); });
test('AI 답변을 통째로 붙여 넣어도 추천 항목만 읽는다', () => { const got = names('자취생에게 좋은 간편식이에요!\n1. **햇반**: 기본이죠\n2. 불닭볶음면 - 매워요\n3. 처음 보는 볶음밥 (냉동)\n맛있게 드세요.'); assert.ok(got.includes('햇반 백미밥 210g')); assert.ok(got.includes('불닭볶음면 큰컵 105g')); assert.ok(got.includes('처음 보는 볶음밥')); assert.equal(got.some((n) => /맛있게|자취생/.test(n)), false); });
test('모르는 제품은 된다고 하지 않는다', () => assert.equal(judge('아무거나 도시락', data)[0].verdict, 'check'));
test('표기에 없는 출력의 시간은 만들지 않는다', () => { const p = data.products.find((x) => x.id === 'hetbahn'); assert.equal(timeFor(p, '700'), 120); assert.equal(timeFor(p, '1000'), null); assert.match(resultView([p], '1000', data), /1000W 시간은 표기에 없어요/); });
test('된다는 판정에는 시간과 출처가 모두 있다', () => { for (const p of data.products) { if (p.verdict === 'ok') assert.ok(Object.values(p.time).every((t) => t >= 60 && t <= 360) && p.prep, p.id); if (p.verdict !== 'check') assert.match(p.src.url, /^https:/); } });
test('3초 전에 문 열라고 알린다', () => { assert.deepEqual([4, 3, 1, 0].map(stage), ['run', 'open', 'open', 'done']); assert.equal(clock(90), '1:30'); assert.equal(say(150), '2분 30초'); });
test('순위에는 측정 주와 GenRank 링크가 있고 회사 이름이 없다', () => { const h = rankView(data); assert.match(h, /2026-12-27/); assert.match(h, /genrank\.com/); assert.doesNotMatch(h, />CU<|>GS25</); assert.doesNotMatch(h + led(0), /undefined|NaN/); });
test('입력한 글은 태그로 실행되지 않는다', () => assert.doesNotMatch(resultView(judge('<img src=x onerror=1>', data), '700', data), /<img/));
