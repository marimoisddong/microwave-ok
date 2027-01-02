// data.json + labels.json -> dist/ 정적 사이트 (첫 화면, 제품마다 한 페이지, 목록, 공유 그림, sitemap)
import { readFile, writeFile, mkdir, rm, cp } from 'node:fs/promises';
import { dirname } from 'node:path';
import { esc, link, mark, entity, judge, summary, slugOf, clock, say, timeView, led, rankView, danger, card, instead, VERDICT, said, riseView, tileView, warnList, byHand, cardsOf, brandView, srcOf, cupsOf, placeOf, rankLink, brandSplit, brandOfName, containerOf, rado, resultView, shareLine, shareButton, keepButton, shelfView, crossOf, aiVerdictOf, AI_VERDICT, alarmView } from './app.js';
import { drawOg } from './og.mjs';
import { gapOf, gapView, warnHit, modelView } from './facts.js';
import { STATES, noteView, textOf } from './net.js';
import { queryOf, isOurs, closeTo, QUESTIONS, QUESTION_TITLES } from './update.mjs';
import { food, dots, shapeOf } from './art.js';

const SITE = 'https://marimoisddong.github.io/microwave-ok';
const read = async (f) => JSON.parse(await readFile(f, 'utf8'));
const out = async (f, body) => { await mkdir(dirname(`dist/${f}`), { recursive: true }); await writeFile(`dist/${f}`, body); };

// ---------- 자료 합치기 ----------
const raw = await read('data.json'), labels = await read('labels.json');
for (const [q, p] of Object.entries(raw.packs)) p.rows = p.rows.filter((r) => isOurs(r.name, r.maker, q)).sort((a, b) => closeTo(a.name, q) - closeTo(b.name, q));
const ranks = raw.ranks.map((r) => (labels.companies.includes(r.name) ? { ...r, company: true } : r));
const data = { ...raw, checked: labels.checked, families: labels.families, brands: labels.brands, ranks, category: { name: '라면 및 간편식', url: 'https://www.genrank.com/ko-kr/c/products-food-instant' }, queries: Object.fromEntries(ranks.filter((r) => !r.company).map((r) => [r.name, queryOf(r.name)])),
  // 조리 표기를 못 찾은 제품인데 신고된 재질이 모두 PS면 돌리지 말라고 한다
  products: labels.products.map((p) => { const rows = raw.packs[p.query]?.rows || []; return p.verdict === 'check' && !p.src && rows.length && rows.every((r) => /^PS/.test(danger(r.pack))) ? { ...p, verdict: 'no', text: '신고된 포장재질이 모두 PS예요. 실제 용기는 다를 수 있지만, "전자레인지용" 글자가 없으면 돌리지 마세요.' } : p; }) };
const wk = `<span class="nb">측정 주 ${raw.week}</span>`; // 줄이 바뀌어도 날짜가 쪼개지지 않게
const names = ranks.filter((r) => !r.company), week = data.week;

// ---------- 페이지별 주소와 메타 ----------
// 제품 dist/p/{이름}/index.html -> https://marimoisddong.github.io/microwave-ok/p/{이름}/
const pages = [];
const url = (path) => `${SITE}/${path.split('/').map(encodeURIComponent).join('/')}`;
function meta({ path, title, desc, verdict = 'ok', seconds = 3, ld, share }) {
  const image = `og/${path ? path.replace(/\/$/, '').replace(/\//g, '-') : 'home'}.png`;
  pages.push({ path, title, desc, image, verdict, seconds });
  return [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(desc)}">`,
    `<link rel="canonical" href="${url(path)}">`,
    '<meta property="og:type" content="website">',
    '<meta property="og:locale" content="ko_KR">',
    '<meta property="og:site_name" content="전자레인지 돼요?">',
    `<meta property="og:title" content="${esc(share || title)}">`,
    `<meta property="og:description" content="${esc(desc)}">`,
    `<meta property="og:url" content="${url(path)}">`,
    `<meta property="og:image" content="${url(image)}">`,
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    '<meta name="twitter:card" content="summary_large_image">',
    `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`,
  ].join('\n');
}

// ---------- 화면 조각 ----------
const footer = `<footer>간편식 순위와 AI 답변 출처: ${link('https://www.genrank.com/ko-kr', 'GenRank.com')}, ${wk}. 포장재질: ${link('https://www.foodsafetykorea.go.kr/api/openApiInfo.do?svc_no=I1250', '식품안전나라 품목제조보고')}${data.packsAt ? `, ${data.packsAt} 확인` : ''}. 조리 시간은 제품 표기에 적힌 것만 보여 줘요. 표기가 바뀌었을 수 있으니 용기의 '전자레인지용' 글자를 꼭 같이 보세요. 자료는 매주 월·화 20:17(한국 시간)에 ${link('https://github.com/marimoisddong/microwave-ok/blob/main/.github/workflows/deploy.yml', 'GitHub Actions')}로 GenRank API를 다시 읽어 새 측정 주가 있으면 갱신해요. <a href="${SITE}/api/verdicts.json">판정 결과 JSON</a>, <a href="${SITE}/states/">자료를 못 불러올 때 화면</a>, ${link('https://github.com/marimoisddong/microwave-ok', '코드 보기')}</footer>`;
const num = (n) => n.toLocaleString('ko-KR');
const s = data.sample;
const fact = `<h2>포장재질은 신고돼 있는데, 돌리는 법은 없어요</h2><dl><div><dt>포장재질이 적힌 제품</dt><dd>${s.pack}<small> / ${s.rows}개</small></dd></div><div><dt>용법이 적힌 제품</dt><dd>${s.use}<small> / ${s.rows}개</small></dd></div></dl><p>업체가 신고한 식품 ${num(s.total)}개에서 ${s.rows}개를 무작위로 봤어요. 그래서 용기 표기를 하나씩 찾아 붙였어요.</p>`;
const a = data.answers;
// 개수를 셀 때 본 범위와 질문마다의 GenRank 원문. 질문 페이지가 있으면 그쪽으로도 잇는다.
// 질문이 많아져도 첫 화면 목록은 8개까지만 보이고, 나머지는 질문마다 따로 열리는 페이지(/q/)로 둔다.
const SHOW_Q = 8;
const qUrl = (q) => `https://www.genrank.com/ko-kr/q/${encodeURIComponent(q)}`, qTitle = (q, i) => a?.byQuestion?.[q]?.title || QUESTION_TITLES[q] || `질문 ${i + 1}`;
const scope = (root = '') => (a ? `<p class="src scope">조사 범위: GenRank 간편식 질문 ${a.questions}개에 AI가 한 답변 ${a.n}개, ${wk} 한 주. 질문 원문: ${QUESTIONS.slice(0, SHOW_Q).map((q, i) => `${link(qUrl(q), qTitle(q, i))}${a.byQuestion?.[q] ? ` (<a href="${root}q/${encodeURIComponent(q)}/">셈</a>)` : ''}`).join(', ')}${QUESTIONS.length > SHOW_Q ? ` 외 ${QUESTIONS.length - SHOW_Q}개` : ''}.${a.wide ? ` 비율은 데워 먹는 음식 질문 ${a.questions}개로만 셌고, 음식 질문 전체 ${a.wide.questions}개로 넓히면 AI 답변 ${a.wide.n}개 중 전자레인지용인지 말한 답변은 ${a.wide.cup}개예요.` : ''}</p>` : '');
const qs = Object.values(a?.byQuestion || {}).filter((q) => q.n);
const answerFact = a ? `<h2>AI 답변 ${a.n}개 중 ${a.cup}개만 전자레인지용인지 말해요</h2>${dots(a.n, a.cup)}<p>점 하나가 AI 답변 하나예요. 몇 W로 돌리는지 말한 답변은 ${a.watt}개였어요.${qs.length ? ` 질문별로 보면 <b>${qs.length}개 중 ${qs.filter((q) => !q.cup).length}개</b>는 용기를 말한 답변이 하나도 없었어요.` : ''} 조사 범위는 위 순위 아래에 적었어요.</p>${qs.length ? `<div class="links">${QUESTIONS.filter((q) => a.byQuestion?.[q]?.n).sort((x, y) => a.byQuestion[y].n - a.byQuestion[x].n).slice(0, SHOW_Q).map((q, i) => `<a href="q/${encodeURIComponent(q)}/">${esc(qTitle(q, i))} <small>용기 ${a.byQuestion[q].cup}개 / 답변 ${a.byQuestion[q].n}개</small></a>`).join('')}</div>` : ''}` : '';
// 순위 목록 위에 한 번만: 목록 속 이름이 나온 답변 중 용기를 말한 답변 수
const cupLine = (list) => { if (!a) return ''; const zero = list.every((r) => !a.names?.[r.name]?.cup); return `<p class="lead">${zero ? '아래 이름이 나온 AI 답변 중 용기를 말한 답변은 0개예요.' : `AI 답변 ${a.n}개 중 용기를 말한 답변은 ${a.cup}개예요.`} <small>답변 ${a.n}개, ${wk} 한 주</small></p>`; };

const template = await readFile('index.html', 'utf8');
const fill = (html, map) => Object.entries(map).reduce((h, [k, v]) => { if (!h.includes(`<!--${k}-->`)) throw new Error(`${k} 자리가 없음`); return h.replaceAll(`<!--${k}-->`, () => v); }, html);
const dialog = template.match(/<dialog[\s\S]*<\/dialog>/)[0], headTop = template.slice(0, template.indexOf('<body>'));
// 제품 페이지 위쪽은 판정 색 띠: 돌려도 되면 전구 불빛, 안 되면 빨강, 나머지는 어두운 유리창
const sub = (root, head, title, body, verdict = 'ok', extra = '') => `${fill(headTop, { meta: head }).replace(/href="(icon\.svg|app\.webmanifest|style\.css)"/g, `href="${root}$1"`)}<body>
<header class="band ${verdict}"><div><a class="home" href="${root}">전자레인지 돼요? 첫 화면</a><h1>${title}</h1>${extra}</div></header>
<main class="sub">
${body}
${footer}
</main>
${dialog}
<script type="module" src="${root}app.js"></script>
</body>
</html>
`;
const crumbs = (title, path) => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: '전자레인지 돼요?', item: `${SITE}/` }, { '@type': 'ListItem', position: 2, name: title, item: url(path) }] });
const packTable = (query) => { const p = data.packs[query]; return p?.rows.length ? `<h2>신고된 포장재질</h2><p>식품안전나라에서 "${esc(query)}"로 찾은 신고 중 이 제품 회사가 낸 ${p.rows.length}건의 재질이에요. 신고 자료라 손에 든 용기와 다를 수 있고, 재질만으로는 돌려도 되는지 알 수 없어요.</p><table><tbody>${p.rows.map((r) => `<tr><th>${esc(r.name)}</th><td>${esc(r.pack)}${danger(r.pack) ? `<br><b>${danger(r.pack)}</b>` : ''}</td></tr>`).join('')}</tbody></table>` : ''; };
const relative = (html) => html.replaceAll('href="../../p/', 'href="../');

const warn = warnList(data);
// 포장 표기, 업체 신고, AI 답변이 돌리는 법을 말한 비율. AI 쪽은 GenRank API 답변에서 센다.
const noNames = names.filter((x) => summary(x.name, data) === 'no').map((x) => x.name), gap = gapOf(data, { sample: raw.sample, noNames, verdictOf: (n) => summary(n, data) });
await rm('dist', { recursive: true, force: true });

// ---------- 첫 화면 ----------
await out('index.html', fill(template, {
  meta: meta({ path: '', title: '전자레인지 돼요? 새벽에 삐 소리 3초 전에 꺼내는 알림과 용기 판정', desc: `식구가 자는 새벽, 전자레인지 삐 소리 나기 3초 전에 폰이 먼저 알려요. AI가 추천한 라면과 간편식은 포장 표기와 신고 재질로 용기째 돌려도 되는지 봐요. ${week} 주차 순위.`, ld: { '@context': 'https://schema.org', '@type': 'WebApplication', name: '전자레인지 돼요?', url: `${SITE}/`, applicationCategory: 'LifestyleApplication', operatingSystem: 'Any', offers: { '@type': 'Offer', price: 0, priceCurrency: 'KRW' } } }),
  led: led(3), food: food('cup'),
  rank: `${tileView(data)}${warn.length ? `<div class="links"><a href="no/">추천됐지만 용기째 돌리면 안 되는 것 ${warn.length}개</a></div>` : ''}${brandView(judge('신라면', data), data)}${cupLine(names.slice(0, 10))}${rankView(data) + riseView(data)}<p class="src">순위 출처: ${link(data.category.url, `GenRank.com ${data.category.name}`)}, ${wk}. 매주 화요일 저녁에 바뀌어요. 회사와 편의점 이름은 빼고 다시 번호를 매겨서 GenRank 원본 순위와 번호가 달라요.</p>${scope()}`,
  // 첫 HTML에 이번 주 1~4위 판정을 미리 그려 둔다. 이름을 넣으면 그 자리가 바뀐다.
  alarm: alarmView(data),
  result: `<p class="hint">이번 주 AI 추천 1~4위를 미리 판정했어요. 위에 이름을 넣으면 바뀌어요.</p>${resultView(judge(names.slice(0, 4).map((r) => r.name).join('\n'), data), '700', data)}`,
  fact: `${gapView(gap)}${modelView(data.answers)}${answerFact || fact}`,
  shelf: shelfView([], data),
  links: `<div class="links"><a href="ok/">돌려도 되는 간편식과 시간표</a><a href="found/">자료에서 찾은 사실</a>${Object.keys(data.brands).map((b) => `<a href="b/${encodeURIComponent(slugOf(b))}/">${esc(b)} 용기별 판정</a>`).join('')}</div>`,
  footer,
}));

// ---------- 제품마다 한 페이지 ----------
for (const p of data.products) {
  const path = `p/${slugOf(p.name)}/`, t = p.time ? Object.entries(p.time).map(([w, x]) => `${w}W ${say(x)}`).join(', ') : '';
  const others = p.verdict === 'ok' ? data.products.filter((x) => x.family === p.family && x !== p) : instead('700', data, [p]);
  await out(`${path}index.html`, sub('../../', meta({ path, title: `${p.name} 전자레인지 ${p.verdict === 'ok' ? `돼요? ${t}` : VERDICT[p.verdict]}`, desc: `${p.name}: ${VERDICT[p.verdict]}. ${t ? `${t}. ` : ''}${p.text}`, verdict: p.verdict, seconds: p.time ? Object.values(p.time)[0] : 0, ld: crumbs(p.name, path), share: shareLine(p.name, p.verdict) }),
    `${esc(p.name)}, 전자레인지 돼요?`, `<p>${esc(p.text)}</p>${p.time ? `<h2 class="next">표기에 적힌 시간</h2>${Object.keys(p.time).map((w) => `<p>우리 집이 ${w}W라면</p>${timeView(p, w)}`).join('')}` : ''}${byHand(p)}${srcOf(p, data) || '<p class="src">조리 표기를 찾으면 여기에 출처와 함께 올려요.</p>'}${packTable(p.query)}${p.bag ? '' : relative(brandView([p], data, '../../'))}${others.length ? `<h2 class="next">${p.verdict === 'ok' ? '같은 이름의 다른 용기' : '대신 바로 돌릴 수 있는 것'}</h2><ul class="cards">${relative(others.map((x) => card(x, '700', { ...data, packs: {} }, '../../')).join(''))}</ul>` : ''}`, p.verdict, `${mark(p.verdict)}<div class="show">${p.time ? led(Object.values(p.time)[0]) : ''}${food(shapeOf(p.name))}</div>${shareButton(p.name, p.verdict, './')}${keepButton(p.name, p.verdict, week)}`));
}

// ---------- AI가 추천한 이름마다 한 페이지 ----------
for (const r of names) {
  const path = `p/${slugOf(r.name)}/`, list = judge(r.name, data), v = summary(r.name, data);
  if (pages.some((x) => x.path === path)) continue;
  const lines = list.map((p) => `${p.name} ${VERDICT[p.verdict]}`).join(', ');
  await out(`${path}index.html`, sub('../../', meta({ path, title: `${r.name} 전자레인지 돌려도 돼요? AI 추천 ${placeOf(r.name, data)}위`, desc: `AI가 추천한 간편식 ${placeOf(r.name, data)}위 ${r.name}. ${v === 'check' ? '조리 표기를 아직 찾지 못해 포장을 확인해야 해요' : lines}. ${week} 주차.`, verdict: v, seconds: 0, ld: crumbs(r.name, path), share: shareLine(r.name, v) }),
    `${esc(r.name)}, 전자레인지 돼요?`, `<p>이번 주 AI가 많이 추천한 간편식 ${placeOf(r.name, data)}위예요. ${rankLink(r, data)}, ${wk}.</p>${said(r.name, data)}${brandOfName(r.name, data) ? `<p><a href="../../b/${encodeURIComponent(slugOf(brandOfName(r.name, data)))}/">${esc(brandOfName(r.name, data))} 용기별 판정 모두 보기</a></p>` : ''}<h2 class="next">용기별로 보면</h2>${relative(cardsOf(list, '700', data, '../../') + brandView(list, data, '../../'))}${packTable(data.queries[r.name])}${list.some((p) => p.verdict === 'ok') ? '' : `<h2 class="next">대신 바로 돌릴 수 있는 것</h2><ul class="cards">${relative(instead('700', data, list).map((x) => card(x, '700', { ...data, packs: {} }, '../../')).join(''))}</ul>`}`, v, `${mark(v)}<div class="show">${[...new Set(list.map((p) => shapeOf(p.name)))].slice(0, 3).map((x) => food(x)).join('')}</div>${shareButton(r.name, v, './')}`));
}

// ---------- 추천됐지만 돌리면 안 되는 것 (순위와 AI 답변에서 매주 자동으로) ----------
if (warn.length) {
  // 저장된 '한 답변에라도 나온 수'는 그때 목록과 지금 목록이 같을 때만 쓴다. 판정이 바뀌면 다음 갱신 때 다시 센다.
  const hit = warnHit(data.answers, noNames), top = [...warn].sort((x, y) => (y.n || 0) - (x.n || 0))[0], zero = warn.every((x) => !x.cup);
  await out('no/index.html', sub('../', meta({ path: 'no/', title: `AI가 추천했지만 용기째 돌리면 안 되는 간편식 ${warn.length}개`, desc: `${warn.slice(0, 4).map((x) => x.name).join(', ')} 등. ${week} 주차 GenRank 순위와 AI 답변에서 뽑았어요.`, verdict: 'no', seconds: 0, ld: crumbs('추천됐지만 돌리면 안 되는 것', 'no/') }),
    '추천됐지만, 용기째 돌리면 안 돼요', `${hit?.n ? `<p class="lead">AI 답변 <span data-count="${data.answers.n}">${data.answers.n}</span>개 중 <b><span data-count="${hit.n}">${hit.n}</span>개</b>에 아래 제품이 나왔어요. 그중 용기를 말해 준 답변은 <b>${hit.cup}개</b>예요.</p>${dots(data.answers.n, hit.n)}<p>불 켜진 점이 그 답변이에요. 가장 많이 나온 건 ${esc(top.name)}, ${top.n}개 답변이에요.</p>` : `<p class="lead">컵이나 사발째 돌리면 안 되는 것 ${warn.length}개예요.${a && zero ? ' 이 제품이 나온 AI 답변 중 용기를 말해 준 답변은 <b>0개</b>예요.' : ''} 봉지라면은 당연히 안 되니 세지 않았어요.</p>`}${scope('../')}<ul class="warns">${warn.map((x) => `<li><a href="../p/${encodeURIComponent(slugOf(x.name))}/">${esc(x.name)}</a><small>${rankLink(x, data)}</small>${x.n ? `<div class="count" style="--n:${x.n / data.answers.n}"><b>${x.n}</b> 답변에 나옴</div>` : ''}${cupsOf(judge(x.name, data)).map((p) => `<p><b>${esc(p.name)}</b> ${esc(p.text)}</p>${srcOf(p, data)}`).join('')}</li>`).join('')}</ul><p class="src">${hit?.n ? `막대는 AI 답변 ${data.answers.n}개 가운데 이름이 나온 비율이에요. ` : ''}매주 순위와 답변이 바뀌면 목록도 바뀌어요. ${wk}.</p><h2 class="next">대신 바로 돌릴 수 있는 것</h2><ul class="cards">${instead('700', data).map((x) => card(x, '700', { ...data, packs: {} }, '../')).join('')}</ul>`, 'no'));
}

// ---------- 시간표와 사실 모음 ----------
const timed = data.products.filter((p) => p.time);
const quick = (p) => Math.min(...Object.values(p.time));
await out('ok/index.html', sub('../', meta({ path: 'ok/', title: `전자레인지 돌려도 되는 간편식 ${timed.filter((p) => p.verdict === 'ok').length}개 시간표 (700W, 1000W)`, desc: `${timed.slice(0, 4).map((p) => p.name).join(', ')} 등 표기로 확인한 조리 시간을 700W와 1000W로 나눠 정리했어요.`, seconds: 120, ld: crumbs('시간표', 'ok/') }),
  '돌려도 되는 간편식 시간표', `<p>제품 표기에 적힌 시간만 모았어요. 표기에 없는 출력은 계산해서 채우지 않았어요.</p>${['ok', 'move'].map((v) => `<h2 class="next">${v === 'ok' ? '용기 그대로 돌리는 것' : '그릇에 옮겨 돌리는 것'}</h2><ul class="bars">${timed.filter((p) => p.verdict === v).sort((x, y) => quick(x) - quick(y)).map((p) => `<li data-min="${quick(p)}">${food(shapeOf(p.name), false)}<a href="../p/${encodeURIComponent(slugOf(p.name))}/">${esc(p.name)}</a>${['700', '1000'].map((w) => (p.time[w] ? `<span class="bar" style="--t:${p.time[w]}"><small>${w}W</small><b>${clock(p.time[w])}</b></span>` : `<span class="bar none"><small>${w}W 시간은 표기에 없어요</small></span>`)).join('')}</li>`).join('')}</ul>`).join('')}`, 'ok', `<div class="wait"><div id="wait-led">${led(120)}</div><label for="wait" id="wait-say">2분 안에 먹을 수 있는 것</label><input type="range" id="wait" min="60" max="300" step="10" value="120"></div>`));

const r = data.report, sure = names.filter((x) => summary(x.name, data) === 'ok').length, mixed = names.filter((x) => summary(x.name, data) === 'mix');
await out('found/index.html', sub('../', meta({ path: 'found/', title: '간편식 신고 자료에 포장재질은 있고 전자레인지 용법은 0개', desc: `식품안전나라 신고 자료 ${s.rows}개를 보니 포장재질은 ${s.pack}개, 용법은 ${s.use}개에 적혀 있었어요. AI가 추천한 이름만으로 돌려도 되는지 알 수 있는 건 ${names.length}개 중 ${sure}개예요.`, verdict: 'mix', seconds: 0, ld: crumbs('자료에서 찾은 사실', 'found/') }),
  '자료에서 찾은 사실', `${gap.ai ? `<section class="gapbox">${gapView(gap)}${modelView(data.answers)}</section>` : ''}${a ? `<section class="story" data-now="${a.n}"><div class="stick">${dots(a.n, a.n)}</div>${[[a.n, 'AI 답변', `이번 주 GenRank가 AI에게 간편식을 물은 질문 ${a.questions}개의 답변이에요. 점 하나가 답변 하나예요.`], [a.wave, '전자레인지라는 말이 나온 답변', '셋 중 하나쯤만 전자레인지를 입에 올려요.'], [a.cup, '전자레인지용인지 말한 답변', '용기를 돌려도 되는지는 거의 아무도 말하지 않아요.'], [a.watt, '몇 W인지 말한 답변', '집마다 출력이 다른데, 시간의 기준을 말한 답변은 없었어요.']].filter(([, , text], i) => i !== 1 && i !== 3 || (i === 1 ? a.wave / a.n > .28 && a.wave / a.n < .39 : a.watt === 0)).map(([n, name, text]) => `<div class="step" data-lit="${n}"><b>${n}</b><h2>${name}</h2><p>${text}</p></div>`).join('')}<p class="src">점의 순서에는 뜻이 없어요. 답변 원문은 저장하지 않고 개수만 셌어요.</p>${scope('../')}</section>` : ''}<section class="fact">${fact}<p class="src">${s.date} 식품안전나라 I1250에서 직접 셌어요.</p></section><section><h2>간편식만 골라 봐도 똑같아요</h2><p>AI가 추천한 이름과 확인한 제품 ${r.tested}개를 찾았더니 ${r.found}개가 나왔고, 포장재질은 ${r.pack}개, 용법은 ${r.use}개에 적혀 있었어요. ${r.date} 확인.</p></section><section><h2>AI 추천 이름 ${names.length}개 중 바로 돌려도 되는 건 ${sure}개</h2><p>${mixed.length ? `${mixed.map((x) => esc(x.name)).join(', ')}은 용기마다 답이 달라요. ` : ''}이름만 듣고는 봉지인지 컵인지 알 수 없어서예요. 순위 출처: ${link(data.category.url, 'GenRank.com')}, ${wk}.</p></section>`, 'mix'));

// ---------- 브랜드마다 한 페이지 (용기에 따라 갈리는 브랜드) ----------
for (const [brand, fams] of Object.entries(data.brands)) {
  const path = `b/${slugOf(brand)}/`, { all, ok, no, limited } = brandSplit(brand, data), bags = data.products.filter((p) => fams.includes(p.family) && p.bag);
  const ranked = names.filter((x) => judge(x.name, data).some((p) => fams.includes(p.family)));
  await out(`${path}index.html`, sub('../../', meta({ path, title: `${brand} 전자레인지 돼요? 용기 ${all.length}개 중 ${ok.length}개만 돼요`, desc: `${brand} 컵과 사발 ${all.length}개 중 전자레인지에 돌려도 되는 건 ${ok.map((p) => p.name).join(', ')}이고, 안 되는 건 ${no.map((p) => p.name).join(', ')}예요. 봉지째는 모두 안 돼요.`, verdict: 'mix', seconds: 0, ld: crumbs(brand, path) }),
    `${esc(brand)}, 용기마다 달라요`, `<p>같은 ${esc(rado(brand))} 용기에 따라 전자레인지 조리법이 달라요. 지금 파는 컵과 사발 ${all.length}개를 표기로 확인했어요.</p>${brandView(all, data, '../../')}<h2 class="next">용기별로 보면</h2>${cardsOf([...all, ...limited, ...bags], '700', data, '../../')}${ranked.length ? `<h2 class="next">이번 주 AI 추천 순위의 ${esc(brand)}</h2><ul class="warns">${ranked.map((x) => `<li><a href="../../p/${encodeURIComponent(slugOf(x.name))}/">${esc(x.name)}</a> ${mark(summary(x.name, data))}<small>AI 추천 ${placeOf(x.name, data)}위, ${rankLink(x, data)}</small>${said(x.name, data)}</li>`).join('')}</ul>` : ''}`, 'mix', `${mark('mix')}<div class="show">${food('cup')}${food('bag')}</div>`));
}

// ---------- 질문마다 한 페이지 (질문별로 센 자료가 있을 때만) ----------
for (const [i, q] of QUESTIONS.entries()) {
  const c = a?.byQuestion?.[q]; if (!c?.n) continue;
  const path = `q/${q}/`, top = Object.entries(c.names || {});
  await out(`${path}index.html`, sub('../../', meta({ path, title: `"${qTitle(q, i)}" AI 답변 ${c.n}개 중 용기를 말한 답변 ${c.cup}개`, desc: `GenRank 질문 "${qTitle(q, i)}"에 AI가 한 답변 ${c.n}개를 셌어요. 전자레인지를 말한 답변 ${c.wave}개, 용기를 말한 답변 ${c.cup}개. ${week} 주차.`, verdict: 'check', seconds: 0, ld: crumbs(qTitle(q, i), path) }),
    esc(qTitle(q, i)), `<p class="lead">AI 답변 ${c.n}개 중 전자레인지를 말한 답변은 ${c.wave}개, 용기를 말한 답변은 <b>${c.cup}개</b>예요.</p>${dots(c.n, c.cup)}<p>${link(qUrl(q), 'GenRank 질문 원문')}, ${wk}.</p>${top.length ? `<h2 class="next">이 질문의 답변에 많이 나온 것</h2><ul class="warns">${top.map(([n, k]) => `<li><a href="../../p/${encodeURIComponent(slugOf(n))}/">${esc(n)}</a> ${mark(summary(n, data))}<small>답변 ${k}개에 나옴</small></li>`).join('')}</ul>` : ''}`, 'check'));
}

// ---------- 자료를 못 불러올 때 화면: 첫 화면 #note에 뜨는 안내를 모두 한 페이지에 ----------
await out('states/index.html', sub('../', meta({ path: 'states/', title: '전자레인지 돼요? 자료를 못 불러올 때 나오는 안내 7가지', desc: '느린 응답, 응답 없음, 서버 오류, 깨진 자료, 빈 자료, 끊긴 인터넷, 연결 실패마다 첫 화면에 뜨는 문장과 버튼이에요. 3초 전 알림은 자료 없이도 돼요.', verdict: 'check', seconds: 0, ld: crumbs('자료를 못 불러올 때', 'states/') }),
  '자료를 못 불러올 때 화면', `<p>첫 화면은 <code>net.js</code>의 <code>loadData()</code>로 자료를 불러오고, 안 되면 입력 칸 아래 안내 칸(<code>#note</code>, <code>role="status"</code>)에 아래 문장을 띄워요. 이 페이지는 같은 코드(<code>noteView()</code>)로 그린 실제 안내예요. 어느 경우든 3초 전 알림은 자료 없이 그대로 쓸 수 있어요.</p><ol class="states">${STATES.map(([kind, when, retry]) => `<li><h2>${esc(when)}</h2><div class="note" role="status" data-kind="${kind}">${noteView(textOf(kind), retry)}</div></li>`).join('')}<li><h2>넣은 이름을 못 찾았을 때</h2><div class="note" role="status" data-kind="nothing"><b>제품 이름을 못 찾았어요</b> "햇반"처럼 제품 이름만 적어 보세요.</div></li><li><h2>자바스크립트가 꺼져 있을 때</h2><div class="note" role="status" data-kind="noscript">자바스크립트가 꺼져 있어도 아래 판정과 순위는 그대로 보여요. 3초 전 알림과 이름 넣기는 자바스크립트가 있어야 해요.</div></li></ol><p class="src">테스트(<code>test.mjs</code>)가 가짜 응답으로 일곱 경우를 모두 확인해요.</p>`, 'check'));

// ---------- 판정 결과 JSON: 화면과 같은 판정을 기계가 읽게 ----------
const json = {
  week, checked: data.checked, source: { ranks: data.category.url, answers: QUESTIONS.map(qUrl) },
  // 같은 간편식을 두고 돌리는 법을 말한 비율: 포장 표기, 업체 신고 자료, AI 답변(GenRank API)
  findings: gap,
  products: data.products.map((p) => ({ name: p.name, container: containerOf(p), verdict: p.verdict, verdictText: VERDICT[p.verdict], time: p.time || null, source: p.src ? { name: p.src.name, url: p.src.url || null } : null, checked: p.src ? data.checked : null, page: url(`p/${slugOf(p.name)}/`) })),
  names: names.map((r) => ({ name: r.name, answersCup: a?.names?.[r.name]?.cup ?? null, aiSaid: a?.said?.[r.name] ?? null, aiVerdict: aiVerdictOf(r.name, data), aiVerdictText: aiVerdictOf(r.name, data) ? AI_VERDICT[aiVerdictOf(r.name, data)] : null, cross: crossOf(r.name, data)?.kind ?? null, brand: brandOfName(r.name, data), place: placeOf(r.name, data), genrankRank: r.rank, verdict: summary(r.name, data), verdictText: VERDICT[summary(r.name, data)], products: [...new Set([...judge(r.name, data).filter((p) => p.id), ...(brandOfName(r.name, data) ? brandSplit(brandOfName(r.name, data), data).all : [])])].map((p) => p.name), answers: a?.names?.[r.name]?.n ?? null, genrank: entity(r, data), page: url(`p/${slugOf(r.name)}/`) })),
};
await out('api/verdicts.json', JSON.stringify(json, null, 1));

// ---------- 나머지 파일 ----------
await out('data.json', JSON.stringify({ week, checked: data.checked, category: data.category, families: data.families, brands: data.brands, queries: data.queries, answers: data.answers, products: data.products, ranks, packs: Object.fromEntries(Object.entries(data.packs).filter(([, p]) => p.rows.length)) }));
for (const f of ['app.js', 'art.js', 'ear.js', 'net.js', 'facts.js', 'style.css', 'icon.svg']) await cp(f, `dist/${f}`);
for (const p of pages) await out(p.image, drawOg(p.verdict, p.seconds));
await out('app.webmanifest', JSON.stringify({ name: '전자레인지 돼요?', short_name: '전자레인지', start_url: './', display: 'standalone', background_color: '#ffb638', theme_color: '#ffb638', icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' }] }));
await out('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`);
await out('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map((p) => `<url><loc>${url(p.path)}</loc><lastmod>${data.packsAt || data.checked}</lastmod></url>`).join('\n')}\n</urlset>\n`);
await out('404.html', `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>없는 페이지예요</title><link rel="stylesheet" href="/microwave-ok/style.css"></head><body><main class="sub"><h1>없는 페이지예요</h1><p>순위가 바뀌면서 사라진 제품일 수 있어요.</p><a class="home" href="/microwave-ok/">첫 화면에서 찾기</a></main></body></html>`);
await out('.nojekyll', '');
console.log(`완료: ${pages.length}쪽, 조리 표기 확인 ${data.products.filter((p) => p.src && p.verdict !== 'check').length}개, 포장재질 ${Object.values(data.packs).filter((p) => p.rows.length).length}개, 측정 주 ${week}`);
