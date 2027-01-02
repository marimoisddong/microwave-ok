// 실행: node build.mjs && node --test test.mjs
import test from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { esc, judge, timeFor, stage, summary, brandSplit, brandOfName, placeOf, clock, say, resultView, danger, slugOf, instead, led, card, riseView, tileView, warnList, byHand, rankOf, brandView, cardsOf } from './app.js';
import { checkWeek, countAnswers, countNames, countQuestion, isOurs, pickRows, queryOf, countModels, modelLabel, exitFor, withRetry, retryable } from './update.mjs';
import { modelView, modelsOf } from './facts.js';
import { beepCounter, toneOf } from './ear.js';
import { loadData, MESSAGE, STATES, textOf } from './net.js';
import { gapOf } from './facts.js';
import { shelfView, apiLine, crossOf, aiView, alarmView } from './app.js';
import { aiSays, linesOf } from './facts.js';
import { QUESTIONS, QUESTION_TITLES, questionsFrom, HEAT, bulkOf } from './update.mjs';

const data = JSON.parse(readFileSync('dist/data.json', 'utf8')), names = (t) => judge(t, data).map((p) => p.name);
const html = readdirSync('dist', { recursive: true }).filter((f) => f.endsWith('index.html')).map((f) => [f, readFileSync(`dist/${f}`, 'utf8')]);
const home = html.find(([f]) => f === 'index.html')[1];

test('신라면이라고만 하면 봉지, 컵, 큰사발을 나누고 블랙은 대신 돌릴 것으로만 권한다', () => { const got = judge('신라면', data); assert.ok(got.length >= 3); assert.ok(!got.some((p) => /블랙/.test(p.name))); assert.match(instead('1000', data, got)[0].name, /신라면/); assert.equal(rankOf(judge('신라면블랙', data)[0], data), undefined); assert.equal(summary('농심 신라면', data), 'mix'); });
test('긴 이름을 짧은 이름으로 잘못 읽지 않는다', () => {
  assert.deepEqual(names('신라면 더 레드'), ['신라면 더 레드 큰사발 117g', '신라면 더 레드 봉지']); assert.deepEqual(names('까르보불닭'), ['까르보 불닭볶음면 큰컵 105g', '까르보불닭 봉지']); assert.deepEqual(names('신라면 블랙'), ['신라면블랙 사발 101g']);
  assert.deepEqual(names('신라면 툼바'), ['신라면 툼바 큰사발 113g', '신라면 툼바 봉지']); assert.ok(names('햇반 컵반').every((n) => n.startsWith('햇반 컵반')));
});
test('AI 답변을 통째로 붙여 넣어도 추천 항목만 읽는다', () => { const got = names('자취생에게 좋은 간편식이에요!\n1. **햇반**: 기본이죠\n2. 불닭볶음면 - 매워요\n3. 처음 보는 볶음밥 (냉동)\n맛있게 드세요.'); for (const n of ['햇반 백미밥 210g', '불닭볶음면 큰컵 105g', '처음 보는 볶음밥']) assert.ok(got.includes(n), n); assert.equal(got.some((n) => /맛있게|자취생/.test(n)), false); });
test('모르는 제품은 된다고 하지 않고, 대신 돌릴 수 있는 것을 보여 준다', () => { assert.equal(judge('아무거나 도시락', data)[0].verdict, 'check'); assert.match(resultView(judge('아무거나 도시락', data), '700', data), /대신 바로 돌릴 수 있는 것/); assert.equal(instead('1000', data).length, 3); });
test('표기에 없는 출력의 시간은 만들지 않는다', () => { const p = data.products.find((x) => x.id === 'hetbahn'); assert.equal(timeFor(p, '700'), 120); assert.equal(timeFor(p, '1000'), null); assert.match(resultView([p], '1000', data), /1000W 시간은 표기에 없어요/); });
test('된다는 판정에는 시간과 출처가 있고, 20개가 넘는 제품에 근거가 있다', () => { for (const p of data.products) { if (p.verdict === 'ok') assert.ok(Object.values(p.time).every((t) => t >= 60 && t <= 360) && p.src, p.id); if (p.src) { assert.ok(p.src.name, p.id); if (p.src.url) assert.match(p.src.url, /^https:/); else assert.match(p.src.name, /직접 확인|상세표/); } if (p.time?.[700] && p.time?.[1000]) assert.ok(p.time[700] > p.time[1000], p.id); } assert.ok(data.products.filter((p) => p.src).length >= 20); assert.equal(new Set(data.products.map((p) => p.id)).size, data.products.length); });
test('3초 전에 문 열라고 알린다', () => { assert.deepEqual([4, 3, 1, 0].map(stage), ['run', 'open', 'open', 'done']); assert.equal(clock(90), '1:30'); assert.equal(say(150), '2분 30초'); assert.match(led(0), /0초/); });
test('위험한 재질만 경고한다', () => { for (const s of ['용기 PS', '폴리스티렌', '발포폴리스틸렌(EPS)', 'PSP']) assert.match(danger(s), /^PS/, s); for (const s of ['리드:알루미늄/PE', 'PET/AL/CPP']) assert.match(danger(s), /^알루미늄/, s); for (const s of ['용기 PP/EvOH/PP', '내면(PE또는PP)', '합성수지제', '폴리프로필렌', '내열PS']) assert.equal(danger(s), '', s); });
test('새 측정 주는 받고 오래된 주는 거절한다', () => { assert.match(checkWeek('2027-01-03', '2026-12-27'), /새 측정 주/); assert.match(checkWeek('2026-12-27', '2026-12-27'), /그대로/); assert.throws(() => checkWeek('2026-12-20', '2026-12-27')); assert.throws(() => checkWeek(null, '2026-12-27')); });
test('신고 자료는 꼭 맞는 이름을 앞에 두고 같은 재질은 합친다', () => { const row = (n, m, e = '아니오') => ({ PRDLST_NM: n, BSSH_NM: '(주)농심', FRMLC_MTRQLT: m, PRODUCTION: e, LAST_UPDT_DTM: '2026' }); const p = pickRows([row('신라면 큰사발', '종이'), row('신라면', 'PE'), row('신라면컵', '종이'), row('된장', 'PET'), row('신라면A', ' - ')], '신라면'); assert.equal(p.count, 4); assert.deepEqual(p.rows.map((r) => r.pack), ['PE', '종이']); assert.equal(queryOf('오뚜기 컵밥 10종 세트'), '컵밥'); assert.equal(queryOf('농심 신라면'), '신라면'); });
test('AI 답변에서 전자레인지용이라고 말한 것만 센다', () => assert.deepEqual(countAnswers(['햇반이 좋아요', '전자레인지 2분이면 돼요', '전자레인지용 용기라 700W로 돌려요']), { n: 3, wave: 2, watt: 1, cup: 1 }));
test('모든 페이지의 제목, 설명, 공유 그림이 서로 다르다', () => {
  assert.ok(html.length > 60); const uniq = (re) => new Set(html.map(([f, h]) => h.match(re)?.[1] ?? assert.fail(f))).size;
  for (const re of [/<title>(.*?)<\/title>/, /name="description" content="(.*?)"/, /rel="canonical" href="(.*?)"/, /og:image" content="(.*?)"/]) assert.equal(uniq(re), html.length, String(re));
  for (const [f, h] of html) { const img = decodeURIComponent(h.match(/og:image" content="https:\/\/marimoisddong\.github\.io\/microwave-ok\/(.*?)"/)[1]); assert.ok(existsSync(`dist/${img}`), `${f} ${img}`); }
});
test('제품과 추천 이름마다 페이지가 있고 안쪽 링크가 모두 열린다', () => {
  for (const n of [...data.products, ...data.ranks.filter((r) => !r.company)].map((x) => x.name)) assert.ok(existsSync(`dist/p/${slugOf(n)}/index.html`), n);
  for (const [f, h] of html) for (const [, u] of h.matchAll(/(?:href|src)="(?!https?:|#)([^"]+)"/g)) { const at = new URL(u, `http://x/${f}`).pathname; assert.ok(existsSync(`dist${decodeURIComponent(at)}${at.endsWith('/') ? 'index.html' : ''}`), `${f} -> ${u}`); }
});
test('출처, 측정 주, GenRank 링크가 있고 빈 값이나 키가 새지 않는다', () => {
  assert.match(home, new RegExp(`측정 주 ${data.week}`)); assert.ok((home.match(/genrank\.com\/ko-kr\/e\//g) || []).length >= 10); assert.doesNotMatch(home, />CU<|>GS25</);
  for (const [f, h] of html) { assert.match(h, /GenRank\.com/, f); assert.doesNotMatch(h, /undefined|NaN|\[object|<!--|샘플 데이터|>\s*-\s*</, f); assert.doesNotMatch(h, /\p{Extended_Pictographic}/u, f); }
  for (const f of ['app.js', 'data.json']) assert.doesNotMatch(readFileSync(`dist/${f}`, 'utf8'), /Bearer|serviceKey|openapi\.foodsafety/);
});
test('입력한 글은 태그로 실행되지 않는다', () => assert.doesNotMatch(resultView(judge('<img src=x onerror=1>', data), '700', data), /<img/));
test('AI가 추천한 이름은 표기를 찾은 제품으로 이어진다', () => { for (const [n, v] of [['신라면 더 레드', 'ok'], ['농심 신라면 건면', 'no'], ['팔도 틈새라면 빨계떡', 'move'], ['까르보불닭', 'no'], ['오뚜기 컵누들', 'check']]) assert.equal(summary(n, data), v, n); });
test('다른 회사 제품이나 스프만 신고한 자료는 쓰지 않는다', () => { assert.equal(isOurs('007펭너구리', '팔레트 브루어리', '너구리'), false); assert.equal(isOurs('라면볶이건더기스프', '상미식품', '라면볶이'), false); assert.equal(isOurs('신라면큰사발면', '(주)농심', '신라면큰사발'), true); for (const [q, p] of Object.entries(data.packs)) for (const r of p.rows) assert.ok(isOurs(r.name, r.maker, q), r.name); });
test('AI 답변 점 그림의 개수가 자료와 같다', () => { const d = JSON.parse(readFileSync('data.json', 'utf8')).answers; if (!d) return; const h = html.find(([f]) => f.startsWith('found'))[1]; assert.equal((h.match(/<i[ >]/g) || []).length, d.n); assert.match(h, new RegExp(`data-lit="${d.cup}"`)); });
test('삐 소리는 한 번으로 세고, 웅 소리와 말소리는 넘긴다', () => {
  const hz = 23.4, sound = (peaks, floor = -90) => Float32Array.from({ length: 1024 }, (_, i) => floor + (i * 7 % 5) + peaks.reduce((s, [f, up]) => Math.max(s, up - Math.abs(i * hz - f) / 3), 0));
  assert.ok(Math.abs(toneOf(sound([[2000, 50]]), hz) - 2000) < 40);
  assert.equal(toneOf(sound([[120, 60]]), hz), 0); assert.equal(toneOf(sound([]), hz), 0);
  assert.equal(toneOf(sound([[1000, 46], [1200, 50], [1400, 47], [1600, 44]]), hz), 0, '목소리');
  let n = 0; const hear = beepCounter(() => { n++; });
  for (const t of [2000, 2000, 2000, 2000, 2000, 2000, 0, 0]) hear(t); assert.equal(n, 1);
  for (const t of [1500, 1620, 1740, 1860, 1980, 2100, 0]) hear(t); assert.equal(n, 1);
});
test('이름마다 AI 답변 수를 세고, 더 레드나 까르보를 다른 제품으로 세지 않는다', () => {
  const r = (rank, name) => ({ rank, name, slug: name }), got = countNames(['신라면 더 레드가 매워요. 신라면 더 레드 추천', '까르보불닭볶음면은 전자레인지용 용기', '신라면과 햇반', '불닭볶음면'], { ...data, ranks: [r(1, '농심 신라면'), r(2, '불닭볶음면'), r(3, '신라면 더 레드'), r(4, '까르보불닭'), r(5, '햇반')] });
  assert.deepEqual(got.names, { '농심 신라면': { n: 1, cup: 0 }, 불닭볶음면: { n: 1, cup: 0 }, '신라면 더 레드': { n: 1, cup: 0 }, 까르보불닭: { n: 1, cup: 1 }, 햇반: { n: 1, cup: 0 } });
  assert.deepEqual(got.warn, { n: 2, cup: 1, names: ['불닭볶음면', '까르보불닭'] });
});
test('판정 카드마다 근거와 GenRank 원본이 붙고, 빈 재질 자료는 싣지 않는다', () => { const html = card(judge('까르보불닭', data)[0], '700', data); assert.match(html, /costco/); assert.match(html, /AI 추천 \d+위.*genrank\.com/); assert.ok(Object.values(data.packs).every((p) => p.rows.length)); });
test('지난주보다 많이 오른 순서로 셋까지만 보여 준다', () => { const r = (rank, name, prev, company) => ({ rank, name, prev, company, slug: name }); const html = riseView({ ...data, ranks: [r(1, '햇반', 2), r(2, '신라면', 30), r(3, '짜파게티', 1), r(4, 'CU', 90, true), r(5, '오뚜기밥', 11), r(6, '진라면', 9)] }); assert.deepEqual([...html.matchAll(/<b>\+(\d+)<\/b>/g)].map((m) => m[1]), ['28', '6', '3']); assert.equal(riseView({ ...data, ranks: [r(1, '햇반', 1)] }).includes('<h2>'), false); });
test('추천됐지만 돌리면 안 되는 목록은 순위 자료에서 나오고 같은 제품은 한 번만 나온다', () => { const r = (rank, name, company) => ({ rank, name, company, slug: name }); const got = warnList({ ...data, ranks: [r(1, '햇반'), r(2, '열라면'), r(3, '오뚜기 열라면'), r(4, '불닭볶음면'), r(5, 'CU', true)] }); assert.deepEqual(got.map((x) => x.name), ['열라면', '불닭볶음면']); const n = data.ranks.filter((x) => !x.company).length; assert.equal((tileView(data).split('class="keys"')[0].match(/<i /g)).length, n); });
test('직접 맞추기 버튼은 표기를 못 찾은 제품에만 있고, 돌리면 안 되는 제품에는 없다', () => { assert.match(card(judge('왕뚜껑', data)[0], '700', data), /data-sec="0"/); for (const p of data.products.filter((x) => x.verdict === 'no')) assert.equal(byHand(p), ''); });
test('모르는 이름을 여러 줄로 적어도 빠뜨리지 않는다', () => { const got = names('왕뚜껑\n신라면 블랙\n참깨라면'); assert.deepEqual(got, ['왕뚜껑', '신라면블랙 사발 101g', '참깨라면']); });
test('같은 신라면도 용기에 따라 갈리고, 봉지는 컵 판정에 섞이지 않는다', () => {
  const v = (n) => judge(n, data).map((p) => p.verdict); assert.deepEqual([v('신라면 큰사발'), v('신라면 건면사발'), v('신라면 컵'), v('신라면 블랙'), v('신라면 제페토 큰사발'), v('진라면 매운맛 소컵')], [['no'], ['no'], ['no'], ['ok'], ['ok'], ['no']]);
  const [ok, no] = brandView(judge('신라면', data), data).split('class="no"'); for (const n of ['블랙', '더 레드', '툼바']) assert.ok(ok.includes(n), n); assert.ok(!ok.includes('제페토')); assert.match(no, /제페토[^<]*한정판이라 개수에서 뺐어요/); for (const n of ['큰사발면', '건면사발', '신라면 컵']) assert.ok(no.includes(n), n); assert.ok(!/봉지<\/a>/.test(ok + no));
  const html = cardsOf(judge('신라면', data), '700', data); assert.ok(!html.split('봉지로 샀다면')[0].includes('신라면 봉지')); assert.ok(html.includes('봉지로 샀다면'));
  assert.ok(!instead('1000', data, judge('신라면', data)).some((p) => p.limited));
});

// ---------- v4 ----------
const mark = (h) => h.match(/class="mark (\w+)"/)?.[1];
test('브랜드 상자와 순위 줄이 같은 판정을 쓴다: 1위 신라면은 용기마다 달라요', () => {
  assert.match(home, /class="split"><h2>같은 <a [^>]+>신라면<\/a>인데 \d+개는 되고 \d+개는 안 돼요/);
  for (const r of data.ranks.filter((x) => !x.company)) { const b = brandOfName(r.name, data), s = b && brandSplit(b, data); if (s?.ok.length && s.no.length) assert.equal(summary(r.name, data), 'mix', r.name); }
  const row = home.split('<ol class="ranks">')[1].split('</li>')[0]; assert.match(row, /농심 신라면/); assert.equal(mark(row), 'mix');
  assert.equal(summary('신라면 더 레드', data), 'ok'); assert.ok(!warnList(data).some((x) => x.name === '농심 신라면'));
});
test('판정 결과 JSON이 화면 판정과 같다', () => {
  const j = JSON.parse(readFileSync('dist/api/verdicts.json', 'utf8'));
  assert.equal(j.products.length, data.products.length); assert.equal(j.week, data.week);
  for (const p of j.products) { assert.equal(mark(readFileSync(`dist/p/${slugOf(p.name)}/index.html`, 'utf8').split('<header')[1]), p.verdict, p.name); for (const k of ['name', 'container', 'verdict', 'time', 'source', 'checked', 'page']) assert.ok(k in p, k); if (p.source?.url) assert.match(p.source.url, /^https:/); }
  for (const n of j.names) { assert.equal(mark(readFileSync(`dist/p/${slugOf(n.name)}/index.html`, 'utf8').split('<header')[1]), n.verdict, n.name); const row = home.split(`data-pick="${n.name}"`)[1]; if (row) assert.equal(mark(row.split('</li>')[0]), n.verdict, n.name); }
});
test('순위 번호는 건너뛰지 않고, 용기 0개 문구는 위에 한 번만 나온다', () => {
  const nums = [...home.split('<ol class="ranks">')[1].split('</ol>')[0].matchAll(/<li><b>(.*?)<\/b>/g)].map((m) => m[1]);
  assert.deepEqual(nums, nums.map((_, i) => String(i + 1)));
  assert.equal(placeOf('x', { ranks: [{ rank: 1, name: 'a' }, { rank: 2, name: 'b', company: true }, { rank: 3, name: 'x' }] }), '2');
  assert.equal(placeOf('b', { ranks: [{ rank: 1, name: 'a' }, { rank: 1, name: 'b' }] }), '공동 1');
  assert.ok((home.match(/용기를 말한 답변은 0개/g) || []).length <= 1);
  for (const [f, h] of html) if (/(^|\/)no\//.test(f) || f === 'index.html') { assert.match(h, /조사 범위: GenRank 간편식 질문 8개에 AI가 한 답변 \d+개/, f); assert.equal((h.match(/genrank\.com\/ko-kr\/q\//g) || []).length >= 8, true, f); }
});
test('브랜드마다 페이지가 있고 sitemap에 들어간다', () => {
  const map = readFileSync('dist/sitemap.xml', 'utf8');
  for (const b of Object.keys(data.brands)) { assert.ok(existsSync(`dist/b/${slugOf(b)}/index.html`), b); assert.ok(map.includes(`/b/${encodeURIComponent(slugOf(b))}/`), b); }
  for (const f of readdirSync('dist', { recursive: true }).filter((x) => /^q\//.test(x) && x.endsWith('index.html'))) assert.ok(map.includes(f.replace(/index\.html$/, '').split('/').map(encodeURIComponent).join('/')), f);
});
test('질문마다 답변 수와 많이 나온 이름을 센다', () => {
  const r = (rank, name) => ({ rank, name, slug: name }), got = countQuestion(['햇반 전자레인지 2분', '불닭볶음면 맛있어요', '햇반과 불닭볶음면'], { ...data, ranks: [r(1, '햇반'), r(2, '불닭볶음면'), r(3, '짜파게티')] }, '질문');
  assert.deepEqual(got, { title: '질문', n: 3, wave: 1, watt: 0, cup: 0, names: { 햇반: 2, 불닭볶음면: 2 } });
});
test('JSON의 브랜드 이름은 판정에 쓴 제품을 모두 담고, 받침과 한정판을 맞게 적는다', () => {
  const j = JSON.parse(readFileSync('dist/api/verdicts.json', 'utf8')), v = Object.fromEntries(j.products.map((p) => [p.name, p.verdict]));
  for (const n of j.names.filter((x) => x.verdict === 'mix' && x.brand)) { const got = n.products.map((p) => v[p]); assert.ok(got.includes('ok') && got.includes('no'), n.name); }
  assert.ok(readFileSync('dist/b/신라면/index.html', 'utf8').includes('같은 신라면이라도')); assert.ok(readFileSync('dist/b/짜파게티/index.html', 'utf8').includes('같은 짜파게티라도'));
  assert.match(home, /같은 <a [^>]+>신라면<\/a>인데 3개는 되고 3개는 안 돼요/); assert.equal((home.match(/조사 범위:/g) || []).length, 1);
});

// ---------- v5 ----------
test('느린 응답, 응답 없음, 서버 오류, 깨진 자료, 빈 자료, 끊긴 인터넷을 각각 다른 문장으로 알린다', async () => {
  const ok = { products: [{}], ranks: [{}] }, res = (body, status = 200) => ({ ok: status < 400, status, json: async () => { if (body === 'bad') throw new SyntaxError('x'); return body; } });
  const kind = async (opts) => { try { await loadData(opts); return 'ok'; } catch (e) { return [e.kind, e.message]; } };
  let slow = 0; assert.equal(await kind({ fetch: () => new Promise((done) => setTimeout(() => done(res(ok)), 30)), slowMs: 5, onSlow: () => slow++ }), 'ok'); assert.equal(slow, 1);
  assert.deepEqual(await kind({ fetch: async () => { throw Object.assign(new Error('t'), { name: 'TimeoutError' }); } }), ['timeout', MESSAGE.timeout]);
  assert.deepEqual(await kind({ fetch: async () => res(ok, 500) }), ['server', MESSAGE.server(500)]);
  assert.deepEqual(await kind({ fetch: async () => res('bad') }), ['broken', MESSAGE.broken]);
  assert.deepEqual(await kind({ fetch: async () => res({ products: [], ranks: [] }) }), ['empty', MESSAGE.empty]);
  assert.deepEqual(await kind({ fetch: async () => { throw new TypeError('f'); }, online: () => false }), ['offline', MESSAGE.offline]);
  assert.deepEqual(await kind({ fetch: async () => { throw new TypeError('f'); }, online: () => true }), ['failed', MESSAGE.failed]);
  for (const m of Object.values(MESSAGE)) assert.match(typeof m === 'function' ? m(500) : m, /요\.$/);
  assert.match(home, /id="note" role="status"/); assert.ok(existsSync('dist/net.js'));
});
test('질문 원문 링크에 실제 질문 제목을 쓰고, 정기 갱신 일정을 적는다', () => {
  for (const q of QUESTIONS) assert.ok(QUESTION_TITLES[q], q);
  for (const q of QUESTIONS.slice(0, 8)) assert.ok(home.includes(`>${QUESTION_TITLES[q]}</a>`), q);
  if (QUESTIONS.length > 8) assert.match(home, new RegExp(` 외 ${QUESTIONS.length - 8}개`));
  assert.doesNotMatch(home, />질문 \d<\/a>/);
  for (const [f, h] of html) assert.match(h, /매주 월·화 20:17/, f);
});
test('되는 용기를 못 찾은 이름은 용기마다 달라요가 아니라 포장 확인이다', () => {
  for (const n of ['진라면 매운맛', '오뚜기 진라면']) assert.equal(summary(n, data), 'check', n);
  assert.equal(summary('농심 신라면', data), 'mix'); assert.equal(summary('팔도 틈새라면 빨계떡', data), 'move');
});
test('판정 카드에 그 이름이 나온 GenRank AI 답변 수가 붙는다', () => { assert.match(card(judge('까르보불닭', data)[0], '700', data), /GenRank AI 답변 \d+개에 나옴/); });

// ---------- v6 ----------
test('같은 제품을 합친 목록이어도 /no/에 "답변 몇 개 중 몇 개" 문장이 나온다', () => {
  const h = html.find(([f]) => /^no\//.test(f))[1], w = JSON.parse(readFileSync('data.json', 'utf8')).answers?.warn;
  if (w?.names) assert.match(h.replace(/<\/?(b|span)[^>]*>/g, ''), new RegExp(`AI 답변 \\d+개 중 ${w.n}개에 아래 제품이 나왔어요`));
});
test('첫 HTML에 이번 주 1~4위 판정이 미리 들어 있고, 판정마다 보내기 버튼이 있다', () => {
  const r = home.split('id="result"')[1].split('</section>')[0];
  assert.match(r, /이번 주 AI 추천 1~4위를 미리 판정했어요/); assert.ok((r.match(/class="mark /g) || []).length >= 4);
  assert.match(r, /data-share="[^"]+, 이거 전자레인지 돌리면 안 된대!"/);
  for (const [f, h] of html.filter(([f]) => /^p\//.test(f))) { assert.match(h, /class="share"/, f); assert.match(h, /og:title" content="[^"]+, 이거 [^"]+[다대]!"/, f); }
});
test('질문별로 용기를 말한 답변이 없었던 질문 수를 첫 화면에 보여 준다', () => {
  const q = Object.values(JSON.parse(readFileSync('data.json', 'utf8')).answers?.byQuestion || {}); if (!q.length) return;
  assert.ok(home.includes(`<b>${q.length}개 중 ${q.filter((x) => !x.cup).length}개</b>는 용기를 말한 답변이 하나도 없었어요`));
});
test('결과 맨 위에 판정 도장이 찍히고, 숫자는 첫 HTML에 마지막 값으로 들어 있다', () => {
  const r = home.split('id="result"')[1].split('</section>')[0], m = r.match(/class="stamp [a-z ]+"[^>]*><div class="label"><div class="read-out"><b data-count="(\d+)">(\d+)<\/b><span>\/(\d+)<\/span>/);
  assert.ok(m); assert.equal(m[1], m[2]); assert.ok(Number(m[2]) <= Number(m[3]));
  for (const [f, h] of html) for (const [, a, b] of h.matchAll(/data-count="(\d+)">(\d+)</g)) assert.equal(a, b, f);
  const css = readFileSync('style.css', 'utf8').split('}\n').slice(1).join(''); assert.doesNotMatch(css, /(margin|padding|gap)[^;{}]*\b(4|8|12|16|24|32)px/); assert.doesNotMatch(css, /font-size: (17|15|14)px/);
});

// ---------- v7 ----------
test('포장 표기, 업체 신고, AI 답변이 돌리는 법을 말한 비율을 한 표로 견주고, JSON에도 같은 숫자를 싣는다', () => {
  const a = JSON.parse(readFileSync('data.json', 'utf8')).answers, j = JSON.parse(readFileSync('dist/api/verdicts.json', 'utf8')).findings; if (!a) return;
  const t = home.split('class="gap"')[1].split('</table>')[0];
  assert.equal((t.match(/<tr/g) || []).length, 4); assert.ok(t.includes(`<small>${a.cup} / ${a.n}</small>`)); assert.ok(t.includes(`<b>${Math.round(a.cup / a.n * 100)}%</b>`));
  assert.equal(j.ai.said, a.cup); assert.equal(j.ai.of, a.n); assert.equal(j.label.of, data.products.length); assert.ok(j.label.pct > j.ai.pct);
  if (a.warn?.names) { assert.equal(j.ai.risky, a.warn.n); assert.match(home.replace(/<\/?(b|span)[^>]*>/g, ''), new RegExp(`${a.warn.n}개\\(${j.ai.riskyPct}%\\)는 용기째 돌리면 안 되는 제품을 추천했어요`)); }
  assert.ok(html.find(([f]) => f.startsWith('found'))[1].includes('class="gap"'));
  assert.deepEqual(gapOf({ ...data, answers: undefined }).ai, null);
});
test('판정 결과마다 그 이름들이 나온 GenRank AI 답변 수와 용기를 말한 답변 수가 붙는다', () => {
  const list = judge('까르보불닭\n햇반', data), c = data.answers?.names || {}; if (!Object.keys(c).length) return;
  const n = ['까르보불닭', '햇반'].reduce((t, k) => t + (c[k]?.n || 0), 0);
  assert.match(apiLine(list, data), new RegExp(`답변에 <b>${n}번</b>`)); assert.match(resultView(list, '700', data), /class="api"/);
  assert.equal(apiLine(judge('아무거나 도시락', data), data), '');
});
test('내 찬장은 담아 둔 제품을 이번 측정 주 판정으로 다시 보고, 바뀐 것을 맨 위에 둔다', () => {
  assert.match(shelfView([], data), /찬장에 담기/);
  const ok = data.products.find((p) => p.verdict === 'ok'), no = data.products.find((p) => p.verdict === 'no');
  const h = shelfView([{ name: ok.name, verdict: 'ok', week: data.week }, { name: no.name, verdict: 'ok', week: '2026-12-20' }], data, '700');
  assert.ok(h.indexOf(esc(no.name)) < h.indexOf(esc(ok.name))); assert.match(h, /class="changed"/); assert.match(h, /측정 주 2026-12-20엔 돌려도 돼요였어요/); assert.match(h, new RegExp(`새 측정 주 ${data.week}`)); assert.match(h, /<b>1개<\/b>는 담았을 때와 판정이 달라요/);
  assert.doesNotMatch(shelfView([{ name: ok.name, verdict: 'ok', week: data.week }], data), /changed|새 측정 주/);
  assert.match(home, /id="shelf"><h2>내 찬장<\/h2>/);
  for (const [f, h2] of html.filter(([f]) => /^p\//.test(f))) if (data.products.some((p) => `p/${slugOf(p.name)}/index.html` === f)) assert.match(h2, new RegExp(`class="keep" data-keep="[^"]+" data-verdict="[a-z]+" data-week="${data.week}"`), f);
});
test('자료를 못 불러올 때 나오는 안내를 /states/ 한 페이지에 같은 코드로 모두 그린다', () => {
  const h = readFileSync('dist/states/index.html', 'utf8');
  for (const [kind, , retry] of STATES) { const box = h.split(`data-kind="${kind}"`)[1].split('</div>')[0]; assert.ok(box.includes(textOf(kind)), kind); assert.equal(box.includes('class="retry"'), retry, kind); }
  assert.equal(STATES.length, Object.keys(MESSAGE).length);
  const app = readFileSync('app.js', 'utf8'); assert.match(app, /noteView\(text, retry\)/); assert.doesNotMatch(app, /id="retry"/);
  assert.match(home, /<noscript>/); assert.match(home, /states\/">자료를 못 불러올 때 화면/);
});
test('첫 화면은 새벽에 삐 소리 3초 전 알림과 용기 재질을 먼저 말한다', () => {
  assert.match(home, /<title>[^<]*새벽[^<]*3초 전[^<]*<\/title>/); assert.match(home, /삐&nbsp;소리 나기 3초 전에 폰이 먼저 알려요/); assert.match(home, /포장 표기와 신고 재질/);
});

// ---------- v8 ----------
test('판정 도장 오른쪽 숫자는 GenRank AI 답변에서 센 용기 언급 수다', () => {
  const r = home.split('id="result"')[1].split('</section>')[0], c = data.answers?.names || {}; if (!Object.keys(c).length) return;
  const top = data.ranks.filter((x) => !x.company).slice(0, 4).map((x) => x.name), names4 = [...new Set(judge(top.join('\n'), data).map((p) => rankOf(p, data)?.name).filter(Boolean))];
  const n = names4.reduce((t, k) => t + (c[k]?.n || 0), 0), cup = names4.reduce((t, k) => t + (c[k]?.cup || 0), 0);
  assert.match(r, new RegExp(`class="stamp [a-z]+ two"`)); assert.match(r, new RegExp(`<div class="api"><div class="read-out"><b data-count="${cup}">${cup}</b><span>/${n}</span>`));
});
test('AI 답변을 붙여 넣으면 용기와 출력을 말했는지 매주 세는 기준과 같게 짚는다', async () => {
  const { auditView, isAnswer } = await import('./app.js'); const { countAnswers: c2, saysOf } = await import('./facts.js');
  const t = '자취생에게 추천해요!\n1. 불닭볶음면: 맵고 맛있어요\n2. 햇반: 전자레인지에 2분이면 돼요.';
  assert.ok(isAnswer(t)); assert.equal(isAnswer('햇반\n신라면'), false);
  const h = auditView(t, judge(t, data), data); assert.match(h, /용기째 돌려도 되는지: 말하지 않았어요/); assert.match(h, /몇 W인지: 말하지 않았어요/); assert.match(h, /돌리면 안 되는 것: <b>[1-9]/); assert.match(h, /data-share="AI가 추천한 불닭볶음면[^"]*, 컵째 돌리면 안 되는데 AI는 말 안 해 줬대!"/);
  assert.match(auditView('전자레인지용 용기라 700W로 2분 돌려요. 햇반 추천해요.', judge('햇반', data), data), /용기째 돌려도 되는지: 말했어요.*몇 W인지: 말했어요/);
  assert.equal(auditView('햇반', judge('햇반', data), data), '');
  assert.deepEqual(countAnswers(['전자레인지용 700W']), c2(['전자레인지용 700W'])); assert.deepEqual(saysOf('전자레인지 2분'), { wave: true, watt: false, cup: false });
});
test('전자레인지를 말한 AI 답변 중 용기를 말하지 않은 비율과, 가장 많이 나온 두 이름의 경고 수를 보여 준다', () => {
  const a = JSON.parse(readFileSync('data.json', 'utf8')).answers, j = JSON.parse(readFileSync('dist/api/verdicts.json', 'utf8')).findings; if (!a) return;
  assert.equal(j.ai.waveSilent, a.wave - a.cup); assert.match(home.replace(/<\/?(b|span)[^>]*>/g, ''), new RegExp(`"전자레인지"라고 말한 답변 ${a.wave}개 중 ${a.wave - a.cup}개\\(${j.ai.waveSilentPct}%\\)는 그 용기째 돌려도 되는지 말하지 않았어요`));
  assert.equal(j.loud.length, 2); for (const x of j.loud) { assert.ok(['no', 'mix'].includes(x.verdict)); assert.equal(x.n, a.names[x.name].n); }
});

// ---------- v9 ----------
test('AI 답변 한 문장이 전자레인지에 대해 한 말을 돌리래요, 옮기래요, 돌리지 말래요, 말 없음으로 나눈다', () => {
  assert.equal(aiSays('불닭볶음면은 전자레인지에 2분 돌리면 돼요'), 'ok'); assert.equal(aiSays('햇반은 전자레인지 700W 2분'), 'ok');
  assert.equal(aiSays('컵라면은 전자레인지용 그릇에 옮겨 데우세요'), 'move'); assert.equal(aiSays('컵째 전자레인지에 돌리면 안 돼요'), 'no'); assert.equal(aiSays('전자레인지 사용 불가 용기예요'), 'no');
  assert.equal(aiSays('불닭볶음면이 제일 매워요'), null); assert.equal(aiSays('전자레인지가 있으면 좋아요'), null);
  assert.deepEqual(linesOf('햇반 추천해요. 불닭은 매워요!\n2. 신라면'), ['햇반 추천해요.', '불닭은 매워요!', '2. 신라면']);
});
test('이름이 나온 문장에서만 AI가 한 말을 세고, 답변 하나는 한 번만 센다', () => {
  const r = (rank, name) => ({ rank, name, slug: name }), got = countNames(['불닭볶음면은 전자레인지에 2분 돌리세요. 햇반도 좋아요.', '햇반은 전자레인지 2분이면 돼요. 햇반 최고, 햇반은 전자레인지 2분', '불닭볶음면 맛있어요'], { ...data, ranks: [r(1, '불닭볶음면'), r(2, '햇반')] });
  assert.deepEqual(got.said['불닭볶음면'], { wave: 1, ok: 1, move: 0, no: 0 }); assert.deepEqual(got.said['햇반'], { wave: 1, ok: 1, move: 0, no: 0 });
});
test('AI 말과 포장 표기를 맞대 AI 말대로 하면 위험한 추천을 가린다', () => {
  const d = { ...data, answers: { ...data.answers, said: { 불닭볶음면: { wave: 3, ok: 2, move: 0, no: 0 }, 햇반: { wave: 2, ok: 2, move: 0, no: 0 }, '농심 신라면': { wave: 0, ok: 0, move: 0, no: 0 } } } };
  assert.equal(crossOf('불닭볶음면', d).kind, 'wrong'); assert.equal(crossOf('햇반', d).kind, 'right'); assert.equal(crossOf('농심 신라면', d).kind, 'silent'); assert.equal(crossOf('오뚜기밥', d), null); assert.equal(crossOf('오뚜기밥', { ...d, answers: { ...d.answers, said: { 오뚜기밥: { wave: 0, ok: 0, move: 0, no: 0 } } } }).kind, 'quiet');
  assert.match(aiView('불닭볶음면', d), /AI는 그냥 돌리래요\(답변 2개\) · 포장은 돌리지 마세요 · <b>AI 말대로 하면 위험해요<\/b>/);
  assert.match(alarmView(d), /위험한 추천 <b>2개<\/b>/);
  const j = JSON.parse(readFileSync('dist/api/verdicts.json', 'utf8')); assert.ok(j.names.every((n) => 'aiVerdict' in n && 'cross' in n));
});

// ---------- v10 ----------
test('첫 화면 맨 위에 AI 말만 믿으면 위험한 추천 수와 제품 이름이 나온다', () => {
  const r = home.split('id="result"')[1].split('</section>')[0], a = JSON.parse(readFileSync('data.json', 'utf8')).answers; if (!a) return;
  const al = home.split('id="alarm"')[1].split('</div>')[0]; assert.match(al, /class="alarm"[^]*?<a href="p\//); assert.ok(home.indexOf('id="alarm"') > home.indexOf('id="ask"') && home.indexOf('id="alarm"') < home.indexOf('id="shelf"') && home.indexOf('id="alarm"') < home.indexOf('id="result"')); assert.doesNotMatch(r, /class="alarm"/);
  const d = { ...data, answers: { ...data.answers, said: { 불닭볶음면: { wave: 3, ok: 2, move: 0, no: 0 }, 햇반: { wave: 2, ok: 2, move: 0, no: 0 }, '농심 신라면': { wave: 0, ok: 0, move: 0, no: 0 } } } };
  const h = alarmView(d); assert.match(h, /위험한 추천 <b>2개<\/b>/); assert.ok(h.indexOf('불닭볶음면') < h.indexOf('농심 신라면'));
  if (!a.said && a.warn?.n) assert.match(al, new RegExp(`<b>${a.warn.n}개</b>가</span> 용기째 돌리면 안 되는 제품을 추천했어요`));
});
test('찬장 판정이 바뀌면 찬장 맨 위에 새 측정 주와 바뀐 수를 크게 적는다', () => {
  const no = data.products.find((p) => p.verdict === 'no'), h = shelfView([{ name: no.name, verdict: 'ok', week: '2026-12-20' }], data);
  assert.ok(h.startsWith(`<p class="shelf-news">새 측정 주 ${data.week}: 찬장 1개 중 1개 판정이 바뀌었어요</p>`));
  assert.ok(home.indexOf('id="shelf"') < home.indexOf('id="result"'));
});
test('첫 화면 순서: 판정 결과, 비교표, 순위, 소리 설명. 판정 도장에 빛 번짐이 없다', () => {
  const at = (k) => home.indexOf(k); assert.ok(at('id="result"') < at('class="fact"') && at('class="fact"') < at('id="rank"') && at('id="rank"') < at('class="hears"'));
  const css = readFileSync('style.css', 'utf8'), stampRules = css.split('\n').filter((l) => l.startsWith('.stamp'));
  assert.ok(stampRules.every((l) => !/text-shadow|box-shadow: inset 0 -/.test(l)));
  assert.match(readFileSync('app.js', 'utf8'), /data-card=/);
  assert.ok(readFileSync('README.md', 'utf8').split('## 최신 화면')[0].includes('/states/'));
});

// ---------- v11 ----------
test('답변에 AI 모델 칸이 있으면 모델마다 위험한 추천 비율을 세고, 없으면 만들지 않는다', () => {
  const r = (rank, name) => ({ rank, name, slug: name }), d = { ...data, ranks: [r(1, '불닭볶음면'), r(2, '햇반')] };
  const got = countModels([{ model: 'GPT', response_text: '불닭볶음면 추천' }, { model: 'GPT', response_text: '햇반 추천' }, { model: { name: 'Gemini' }, response_text: '햇반은 전자레인지용 용기' }], d);
  assert.equal(got.field, 'model'); assert.deepEqual(got.byModel.ChatGPT, { n: 2, wave: 0, watt: 0, cup: 0, risky: 1 }); assert.equal(got.byModel.Gemini.cup, 1);
  const byId = countModels([{ model_id: 'gpt-4o-2024-08-06', response_text: '불닭볶음면 추천' }, { model_id: 'gemini-2.5-flash', response_text: '햇반은 전자레인지용 용기' }, { model_id: 'gpt-4o-mini', response_text: '햇반 추천' }, { model_id: 7, response_text: '햇반' }], d);
  assert.equal(byId.field, 'model_id'); assert.deepEqual(Object.keys(byId.byModel).sort(), ['7', 'ChatGPT', 'Gemini']); assert.equal(byId.byModel.ChatGPT.n, 2);
  assert.equal(modelLabel('claude-sonnet-4'), 'Claude'); assert.equal(modelLabel('hyperclova-x'), '네이버 CLOVA X'); assert.equal(modelLabel('unknown-x1'), 'unknown-x1');
  assert.equal(countModels([{ response_text: '햇반' }], d), null); assert.equal(countModels([{ model: 'GPT', response_text: '햇반' }], d), null);
  const a = { week: '2026-12-27', modelField: 'model', byModel: { GPT: { n: 8, risky: 4, cup: 0 }, '<Gemini>': { n: 8, risky: 1, cup: 1 } } };
  assert.equal(modelsOf(a)[0].name, 'GPT'); const h = modelView(a); assert.match(h, /이번 주 측정에서 <b>GPT<\/b> 답변 8개 중 <b>4개\(50%\)<\/b>/); assert.doesNotMatch(h, /<Gemini>/);
  assert.equal(modelView({ byModel: { GPT: { n: 1 } } }), ''); assert.equal(modelView(undefined), '');
  const small = { week: '2026-12-27', modelField: 'model_id', byModel: { ChatGPT: { n: 30, risky: 3, cup: 1 }, Gemini: { n: 14, risky: 2, cup: 0 }, Grok: { n: 4, risky: 4, cup: 0 } } };
  assert.equal(modelsOf(small)[0].name, 'Gemini', '답변 4개뿐인 Grok은 100%여도 가장 위험한 AI로 뽑지 않는다'); assert.equal(modelsOf(small).at(-1).name, 'Grok');
  const hs = modelView(small); assert.match(hs, /Grok<small>답변 4개, 용기 언급 0개, 표본 적음/); assert.match(hs, /<b>Gemini<\/b> 답변 14개 중 <b>2개\(14%\)/);
  const thin = modelView({ week: '2026-12-27', modelField: 'model_id', byModel: { ChatGPT: { n: 44, risky: 3, cup: 1 }, Gemini: { n: 4, risky: 2, cup: 0 } } });
  assert.match(thin, /답변이 5개 이상인 AI가 1개뿐이라 .*표본이 적어요/); assert.doesNotMatch(thin, /이번 주 측정에서 <b>/);
});
test('식품안전나라는 연결이 끊기면 다시 시도하고, 그것만 실패하면 빨간불이 아니라 노란불이다', async () => {
  let n = 0; assert.equal(await withRetry(async () => { if (++n < 3) throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'UND_ERR_CONNECT_TIMEOUT' } }); return 'ok'; }, { wait: async () => {} }), 'ok'); assert.equal(n, 3);
  let m = 0; await assert.rejects(withRetry(async () => { m++; throw new Error('식품안전나라 INFO-300 인증키'); }, { wait: async () => {} })); assert.equal(m, 1);
  assert.ok(retryable(Object.assign(new Error('x'), { name: 'TimeoutError' }))); assert.equal(retryable(new Error('INFO-300')), false);
  assert.equal(exitFor(['식품안전나라 포장재질']), 0); assert.equal(exitFor(['GenRank AI 답변']), 1); assert.equal(exitFor([]), 0);
});
test('README 위쪽 15줄 안에 390px 화면 이미지가 나란히 있다', () => {
  const top = readFileSync('README.md', 'utf8').split('\n').slice(0, 15).join('\n'); assert.ok((top.match(/<img src="docs\/mobile-[^"]+\.png"/g) || []).length >= 3);
  for (const [, f] of top.matchAll(/<img src="(docs\/[^"]+)"/g)) assert.ok(existsSync(f), f);
});

// ---------- v12 ----------
test('390px 점검: 찬장 버튼이 좁은 칸에 갇히지 않고, 검사 상자 아래와 도장 문장 자리가 있다', () => {
  const css = readFileSync('style.css', 'utf8');
  assert.doesNotMatch(css, /\.cards \.share \+ \.keep \{ grid-column: auto/); assert.match(css, /\.keep \{[^}]*white-space: nowrap/); assert.match(css, /#result \.audit \+ h2 \{ margin-top/);
  assert.match(css, /\.alarm a \{[^}]*padding-block: 14px/); assert.match(css, /\.stamp \.api-note \{ grid-column: 1 \/ -1/);
  const r = home.split('id="result"')[1].split('</section>')[0]; assert.match(r, /<div class="api">[^]*?<\/div><p class="api-note">/);
  assert.doesNotMatch(readFileSync('app.js', 'utf8'), /crossView/); assert.doesNotMatch(readFileSync('build.mjs', 'utf8'), /crossView/);
});

test('질문 목록은 questions.json에서 늘릴 수 있고, 잘못된 항목은 버리며, 비면 기본 8개를 쓴다', () => {
  const got = questionsFrom([{ slug: 'food-a', title: ' 도시락 추천 ' }, 'food-b', { slug: 'food-a' }, { slug: 'Bad Slug' }, { slug: '../x' }, 7, null]);
  assert.deepEqual(got.questions, ['food-a', 'food-b']); assert.deepEqual(got.titles, { 'food-a': '도시락 추천' });
  assert.equal(questionsFrom([]).questions.length, 8); assert.equal(questionsFrom(null).questions.length, 8);
  assert.equal(questionsFrom(Array.from({ length: 250 }, (_, i) => `food-q-${i}`)).questions.length, 200);
  assert.equal(QUESTIONS.length, 63, 'questions.json의 질문 63개'); assert.deepEqual(QUESTIONS.slice(0, 8), questionsFrom(null).questions, '기본 8개가 맨 앞');
  assert.equal(HEAT.size, 16); for (const q of questionsFrom(null).questions) assert.ok(HEAT.has(q), `기본 질문 ${q}는 데우는 음식 질문`);
  assert.deepEqual(questionsFrom([{ slug: 'food-a' }, { slug: 'food-b', heat: true }]).heat, ['food-b']); assert.deepEqual(questionsFrom(['food-a', 'food-b']).heat, ['food-a', 'food-b']);
});

test('여러 질문 결과를 한 번에 받은 응답에서 질문마다 꺼내고, 빠진 질문은 따로 부를 목록에 넣는다', () => {
  const slugs = ['food-a', 'food-b', 'food-c', 'food-d'];
  const got = bulkOf({ results: [{ slug: 'food-a', responses: [1] }, { question: { slug: 'food-b' }, responses: [2] }], missing: ['food-c'] }, slugs);
  assert.deepEqual(Object.keys(got.found), ['food-a', 'food-b']); assert.deepEqual(got.missing, ['food-c']); assert.deepEqual(got.retry, ['food-d']);
  assert.deepEqual(Object.keys(bulkOf({ results: { 'food-a': { responses: [] } } }, slugs).found), ['food-a']);
  assert.deepEqual(bulkOf({ nothing: true }, slugs).retry, slugs);
});
