// 전자레인지 돼요?   1) 판정  2) 화면 조각  3) 삐 소리 3초 전 알림  4) 첫 화면 동작
import { food, shapeOf } from './art.js';
import { listen } from './ear.js';
import { loadData, MESSAGE, noteView } from './net.js';
import { saysOf } from './facts.js';

export const LEAD = 3; // 끝나기 몇 초 전에 알리나
export const VERDICT = { ok: '돌려도 돼요', move: '그릇에 옮겨요', no: '돌리지 마세요', check: '포장 확인', mix: '용기마다 달라요' };

// ---------- 1. 판정 ----------
export const norm = (s) => s.toLowerCase().replace(/[^0-9a-z가-힣]/g, '');
export const slugOf = (name) => name.replace(/[^0-9a-zA-Z가-힣.]+/g, '-').replace(/^-|-$/g, '');

// 글에서 제품 이름을 찾는다. 긴 이름이 먼저라 "신라면 더 레드"를 "신라면"으로 잘못 읽지 않는다.
export function findNames(text, data) {
  const known = [];
  for (const p of data.products) for (const n of [p.name, ...(p.alias || [])]) known.push({ key: norm(n), product: p.id });
  for (const [family, names] of Object.entries(data.families)) for (const n of [family, ...names]) known.push({ key: norm(n), family });
  for (const r of data.ranks) if (!r.company && !known.some((k) => k.key === norm(r.name))) known.push({ key: norm(r.name), rank: r.name });
  known.sort((a, b) => b.key.length - a.key.length);
  // 짧은 이름만 줄줄이 적었으면 모든 줄이 제품 이름이다. 문장이 섞인 AI 답변이면 아니다.
  const plain = text.trim().split('\n').every((l) => l.trim().length <= 20 && !/[.!?:]|[요다죠]$/.test(l.trim()));
  const found = [];
  for (const raw of text.split(/\n|,|·/)) {
    let line = norm(raw), hit = false;
    for (const k of known) if (line.includes(k.key)) { found.push(k); line = line.replaceAll(k.key, ' '); hit = true; }
    // 번호나 글머리표가 붙은 줄은 추천 항목으로 본다. 한 줄만 적었으면 그 줄 자체가 제품 이름이다.
    const item = raw.match(/^\s*(?:\d+[.)]|[-*•])\s*(.+)$/)?.[1] ?? (plain || !text.trim().includes('\n') ? raw : null);
    const name = item?.replace(/\*/g, '').split(/[:(]| - | – /)[0].trim();
    if (!hit && name && norm(name)) found.push({ key: norm(name), rank: name.slice(0, 30) });
  }
  return found.filter((f, i) => found.findIndex((g) => g.key === f.key) === i);
}

const unknown = (name, data) => ({ name, verdict: 'check', text: "조리 표기를 아직 찾지 못했어요. 용기에 '전자레인지용' 글자가 있는지 보세요.", query: data.queries?.[name] });

export function judge(text, data) {
  const out = [];
  for (const f of findNames(text, data)) {
    if (f.product) out.push(data.products.find((p) => p.id === f.product));
    else if (f.family) out.push(...data.products.filter((p) => p.family === f.family));
    else out.push(unknown(f.rank, data));
  }
  return [...new Set(out)];
}

// 표기에 있는 출력(W)의 시간만 쓴다. 다른 출력으로 계산해서 만들지 않는다.
export const timeFor = (p, watt) => p.time?.[watt] ?? null;
export const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
export const say = (s) => [Math.floor(s / 60) && `${Math.floor(s / 60)}분`, s % 60 && `${s % 60}초`].filter(Boolean).join(' ');

// 봉지째는 모두 안 되니까, 컵이나 사발이 있는 이름은 컵과 사발만으로 판정한다.
export const cupsOf = (list) => { const cups = list.filter((p) => !p.bag); return cups.length ? cups : list; };
// 브랜드 상자와 순위 줄이 같이 쓰는 판정 자료: 브랜드에 속한 컵과 사발을 되는 것과 안 되는 것으로 나눈다.
// 지금 살 수 없을 수도 있는 한정판은 개수에서 빼고 따로 둔다.
export function brandSplit(brand, data) {
  const fams = data.brands?.[brand] || [], cups = data.products.filter((p) => fams.includes(p.family) && !p.bag), all = cups.filter((p) => !p.limited);
  return { all, ok: all.filter((p) => p.verdict === 'ok'), no: all.filter((p) => p.verdict === 'no'), limited: cups.filter((p) => p.limited) };
}
// 받침이 있으면 "이라도", 없으면 "라도"
export const rado = (w) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return `${w}${c >= 0 && c < 11172 && c % 28 ? '이라도' : '라도'}`; };
// "신라면"처럼 브랜드 전체를 부르는 이름이면 그 브랜드를 돌려준다. "신라면 더 레드"는 브랜드가 아니라 제품이다.
export const brandOfName = (name, data) => { const fams = [...new Set(judge(name, data).map((p) => p.family))]; return fams.length === 1 && data.brands?.[fams[0]] ? fams[0] : null; };
export function summary(name, data) {
  const brand = brandOfName(name, data), split = brand && brandSplit(brand, data);
  if (split?.ok.length && split.no.length) return 'mix';
  const kinds = new Set(cupsOf(judge(name, data)).map((p) => p.verdict));
  if (kinds.size < 2) return [...kinds][0];
  // 되는 용기(돌려도 돼요, 그릇에 옮겨요)가 하나도 없으면 "용기마다 달라요"가 아니라 "포장 확인"이다.
  return kinds.has('ok') || kinds.has('move') ? 'mix' : kinds.has('check') ? 'check' : 'no';
}

// AI 쪽 판정: GenRank API 답변에서 그 이름이 나온 문장이 전자레인지에 대해 한 말(update.mjs가 매주 센 data.answers.said)
export const AI_VERDICT = { ok: 'AI는 그냥 돌리래요', move: 'AI는 그릇에 옮기래요', no: 'AI는 돌리지 말래요', silent: 'AI는 용기 얘기가 없어요' };
export function aiVerdictOf(name, data) { const s = data.answers?.said?.[name]; if (!s) return null; return s.no ? 'no' : s.move ? 'move' : s.ok ? 'ok' : 'silent'; }
// AI 말과 포장 표기를 맞대 본다. wrong: AI 말대로 하면 위험, silent: 위험한데 AI는 말 없음, right: AI 말이 포장과 같음, quiet: 위험하지 않은데 AI는 말 없음
export function crossOf(name, data) {
  const ai = aiVerdictOf(name, data); if (!ai) return null;
  const label = summary(name, data), risky = label === 'no' || label === 'mix';
  return { ai, label, kind: risky && ai === 'ok' ? 'wrong' : risky && ai === 'silent' ? 'silent' : ai === 'silent' ? 'quiet' : ai === label ? 'right' : 'other' };
}
export const CROSS = { wrong: 'AI 말대로 하면 위험해요', silent: 'AI가 말 안 한 위험이 있어요', right: 'AI 말과 포장이 같아요', quiet: '포장 표기로만 알 수 있어요', other: 'AI 말과 포장이 달라요' };
// 첫 화면 순위 위: AI 답변만 믿고 용기째 돌리면 위험한 추천이 몇 개인지. 자료가 없으면 쓰지 않는다.
export function crossView(data) {
  if (!data.answers?.said) return '';
  const all = data.ranks.filter((r) => !r.company).map((r) => crossOf(r.name, data)).filter(Boolean), k = (x) => all.filter((c) => c.kind === x).length;
  return `<p class="found">AI 추천 ${all.length}개 중 <b>AI 답변만 믿고 용기째 돌리면 위험한 것 ${k('wrong') + k('silent')}개</b>예요. AI가 그냥 돌리라고 한 것 ${k('wrong')}개, 용기 얘기 없이 추천만 한 것 ${k('silent')}개. AI 말이 포장과 같은 건 ${k('right')}개예요.</p>`;
}
// 원문은 싣지 않고 개수만 적는다. 문장 분류는 규칙으로 해서 틀릴 수 있기 때문이다.
const aiCount = (name, c, data) => { const s = data.answers.said[name], n = data.answers.names?.[name]?.n || 0; return c.ai === 'silent' ? `답변 ${n}개` : `답변 ${s[c.ai]}개`; };
// 첫 화면 맨 위 한 줄: AI 말대로 하면 위험한 추천의 수와 이름. AI 쪽 판정 자료가 없으면, 위험한 제품이 나온 답변 수로 대신한다.
export function alarmView(data, root = '') {
  const a = data.answers; if (!a) return '';
  const pages = (list) => list.slice(0, 3).map((n) => `<a href="${root}p/${encodeURIComponent(slugOf(n))}/">${esc(n)}</a>`).join(', ');
  if (a.said) {
    const all = data.ranks.filter((r) => !r.company).map((r) => ({ name: r.name, c: crossOf(r.name, data) })).filter((x) => x.c), bad = [...all.filter((x) => x.c.kind === 'wrong'), ...all.filter((x) => x.c.kind === 'silent')];
    if (bad.length) return `<p class="alarm">AI 말만 믿고 용기째 돌리면 위험한 추천 <b>${bad.length}개</b><small>${pages(bad.map((x) => x.name))}${bad.length > 3 ? ` 외 ${bad.length - 3}개` : ''}. AI 추천 ${all.length}개의 GenRank 답변 문장과 포장 표기를 맞대 봤어요.</small></p>`;
  }
  const w = a.warn, names = w?.names || [];
  return w?.n ? `<p class="alarm">AI 답변 ${a.n}개 중 <b>${w.n}개</b>가 용기째 돌리면 안 되는 제품을 추천했어요<small>${pages(names)}${names.length > 3 ? ` 외 ${names.length - 3}개` : ''}. 그중 용기를 말해 준 답변은 ${w.cup}개예요.</small></p>` : '';
}
export const aiView = (name, data) => { const c = crossOf(name, data); return c ? `<small class="aiv ${c.kind}">${AI_VERDICT[c.ai]}(${aiCount(name, c, data)}) · 포장은 ${VERDICT[c.label]} · <b>${CROSS[c.kind]}</b></small>` : ''; };

// 회사와 편의점 이름을 뺀 뒤의 순서. 번호가 비지 않고, 같은 순위면 "공동"을 붙인다.
export function placeOf(name, data) {
  const all = data.ranks.filter((r) => !r.company), me = all.find((r) => r.name === name);
  if (!me) return '';
  const n = 1 + all.filter((r) => r.rank < me.rank).length;
  return `${all.filter((r) => r.rank === me.rank).length > 1 ? '공동 ' : ''}${n}`;
}
// 그릇 종류는 이름과 봉지 표시로만 적는다.
export const containerOf = (p) => (p.bag ? '봉지' : /사발/.test(p.name) ? '사발' : /컵/.test(p.name) ? '컵' : /봉지/.test(p.name) ? '봉지' : '용기');

// 업체가 신고한 포장재질에서 돌리면 위험한 재질을 찾는다. 재질만 보고 "돼요"라고 하지는 않는다.
export function danger(pack) {
  if (/폴리스[티타]|발포\s*PS|PSP|EPS|(^|[^A-Z])PS([^A-Z]|$)/i.test(pack) && !/내열/.test(pack)) return 'PS가 들어 있어요. 식약처가 PS 용기 라면은 돌리지 말라고 했어요.';
  if (/알루미늄|알미늄|은박|금속|(^|[^A-Z])AL([^A-Z]|$)/i.test(pack)) return '알루미늄이 들어 있어요. 그 부분은 떼고 돌려야 해요.';
  return '';
}

// 남은 시간으로 알림 단계를 정한다: 돌리는 중 -> 지금 여세요 -> 끝
export const stage = (left) => (left > LEAD ? 'run' : left > 0 ? 'open' : 'done');

// ---------- 2. 화면 조각 (build.mjs도 같이 쓴다) ----------
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const ICON = {
  ok: '<circle cx="12" cy="12" r="9"/><path d="m8 12.5 3 3 5.5-6.5"/>',
  move: '<path d="M4 12h16a8 8 0 0 1-5 7.5H9A8 8 0 0 1 4 12z"/><path d="M12 3v5m-2.500-2.500L12 8l2.500-2.500"/>',
  no: '<circle cx="12" cy="12" r="9"/><path d="m6 6 12 12"/>',
  check: '<path d="M6 3h12v18H6z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  mix: '<path d="M5 8h10l-1.500 12h-7z"/><path d="M17 5h3v15h-3"/>',
};
// 판정을 친구에게 보내는 한 줄. 공유 버튼과 공유 그림 제목이 같이 쓴다.
export const SHARE = { ok: '이거 그대로 전자레인지 돌려도 된대!', move: '이거 그릇에 옮겨서 돌려야 한대!', no: '이거 전자레인지 돌리면 안 된대!', check: "이거 포장에 '전자레인지용' 있는지 봐야 한대!", mix: '이거 용기마다 돌려도 되는지 다르대!' };
export const shareLine = (name, v) => `${name.replace(/ \d+(\.\d+)?g$/, '')}, ${SHARE[v]}`;
export const shareButton = (name, v, path) => `<button type="button" class="share" data-share="${esc(shareLine(name, v))}" data-path="${esc(path)}">"${esc(SHARE[v].replace(/!$/, ''))}" 보내기</button>`;
// 찬장에 담기: 담아 둔 제품은 다음 측정 주에 판정이 바뀌었는지 첫 화면 '내 찬장'에서 알려 준다.
export const keepButton = (name, v, week) => `<button type="button" class="keep" data-keep="${esc(name)}" data-verdict="${v}" data-week="${esc(week)}" aria-pressed="false">찬장에 담기</button>`;
export const mark = (v) => `<span class="mark ${v}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[v]}</svg>${VERDICT[v]}</span>`;
export const link = (url, text) => `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(text)}</a>`;
export const entity = (r, data) => (r?.slug ? `https://www.genrank.com/ko-kr/e/${encodeURIComponent(r.slug)}` : data.category.url);
export const rankLink = (r, data) => link(entity(r, data), `GenRank 원본 ${r.rank}위`);

export function timeView(p, watt) {
  if (!p.time) return '';
  const t = timeFor(p, watt), other = Object.keys(p.time)[0];
  return t ? `<button class="go" data-sec="${t}" data-name="${esc(p.name)}"><b>${clock(t)}</b>맞추고 돌리기</button>`
    : `<p class="miss">${watt}W 시간은 표기에 없어요. ${other}W는 ${say(p.time[other])}예요.</p>`;
}

export function packView(query, data) {
  const pack = data.packs?.[query], row = pack?.rows[0];
  if (!row) return '';
  const warn = danger(row.pack);
  return `<p class="pack">업체가 신고한 포장재질: ${esc(row.pack)} <span>(${esc(row.name)}, ${esc(row.maker)})</span>${warn ? ` <b>${warn}</b>` : ''}</p>`;
}

// 링크가 없는 근거는 용기를 직접 보고 적은 것이다.
export const srcOf = (p, data) => { const one = (x) => (x.url ? link(x.url, x.name) : esc(x.name)); return p.src ? `<p class="src">조리법 근거: ${[p.src, p.also].filter(Boolean).map(one).join(', ')}, ${data.checked} 확인</p>` : ''; };

// 시간을 못 찾은 제품은 포장에 적힌 시간을 직접 맞춘다. 돌리면 안 되는 제품에는 이 버튼이 없다.
export const byHand = (p) => (!p.time && !p.bag && !p.water && ['check', 'move'].includes(p.verdict) ? `<button class="go hand" data-sec="0" data-name="${esc(p.name)}">포장에 시간이 있으면 맞추기</button>` : '');

// 이 제품이 이번 주 GenRank 순위에 어떤 이름으로 올랐는지 찾는다.
export const rankOf = (p, data) => data.ranks.find((r) => !r.company && (r.name === p.name || (data.families[p.family] || []).includes(r.name)));

export function card(p, watt, data, root = '') {
  const rank = rankOf(p, data), path = `${root}p/${encodeURIComponent(slugOf(p.name))}/`, page = p.id ? `<a href="${path}">${esc(p.name)}</a>` : esc(p.name);
  return `<li>${food(shapeOf(p.name), false)}<h3>${page}</h3>${mark(p.verdict)}<p>${esc(p.text)}</p>${timeView(p, watt)}${byHand(p)}${p.id ? shareButton(p.name, p.verdict, path) + keepButton(p.name, p.verdict, data.week) : ''}${packView(p.query, data)}${srcOf(p, data)}${rank ? `<p class="src">AI 추천 ${placeOf(rank.name, data)}위, ${rankLink(rank, data)}${data.answers?.names?.[rank.name]?.n ? `, 이번 주 GenRank AI 답변 ${data.answers.names[rank.name].n}개에 나옴` : ''}</p>${aiView(rank.name, data)}` : ''}</li>`;
}

// 못 돌리는 것만 나왔을 때 바로 할 수 있는 다음 행동
// 대신 돌릴 수 있는 것: 같은 이름이 들어간 제품을 먼저, 그다음 빨리 끝나는 것
export const instead = (watt, data, list = []) => { const near = (p) => list.some((x) => x.family && p.family?.startsWith(x.family)) ? 0 : 1; return data.products.filter((p) => p.verdict === 'ok' && !p.limited && timeFor(p, watt)).sort((a, b) => near(a) - near(b) || timeFor(a, watt) - timeFor(b, watt)).slice(0, 3); };

// 컵과 사발은 카드로, 봉지는 아래에 한 줄로 따로 적는다.
export function cardsOf(list, watt, data, root = '') {
  const main = cupsOf(list), bags = list.filter((p) => !main.includes(p));
  return `<ul class="cards rise">${main.map((p) => card(p, watt, data, root)).join('')}</ul>${bags.length ? `<div class="bags"><h3>봉지로 샀다면</h3><p>${bags.map((p) => esc(p.name)).join(', ')}: ${esc(bags[0].text)}</p>${srcOf(bags[0], data)}</div>` : ''}`;
}

// 같은 브랜드인데 용기에 따라 되는 것과 안 되는 것이 갈리면 나란히 보여 준다.
export function brandView(list, data, root = '', watt = '1000') {
  return Object.entries(data.brands).filter(([, fams]) => list.some((p) => fams.includes(p.family))).map(([brand, fams]) => {
    const { ok, no, limited } = brandSplit(brand, data);
    const item = (p) => `<li>${food(shapeOf(p.name), false)}<a href="${root}p/${encodeURIComponent(slugOf(p.name))}/">${esc(p.name.replace(/ \d+g$/, ''))}</a><small>${p.time ? `${timeFor(p, watt) ? `${watt}W ${say(timeFor(p, watt))}` : ''}${p.limited ? ', 한정판' : ''}` : '끓는 물만'}</small></li>`;
    return ok.length && no.length ? `<section class="split"><h2>같은 <a href="${root}b/${encodeURIComponent(slugOf(brand))}/">${esc(brand)}</a>인데 ${ok.length}개는 되고 ${no.length}개는 안 돼요</h2><div><div class="ok">${mark('ok')}<ul>${ok.map(item).join('')}</ul></div><div class="no">${mark('no')}<ul>${no.map(item).join('')}</ul></div></div><p class="hint">컵과 사발만 견줬어요. 봉지째는 모두 안 돼요.${limited.length ? ` ${limited.map((p) => esc(p.name.replace(/ \d+g$/, ''))).join(', ')}도 되지만 한정판이라 개수에서 뺐어요.` : ''}</p></section>` : '';
  }).join('');
}

// 판정 도장: 전자레인지 표시창처럼 큰 숫자 하나와 판정별 개수. 결과 화면 맨 위에 찍힌다.
const ORDER = ['ok', 'move', 'mix', 'check', 'no'];
export const count = (n) => `<b data-count="${n}">${n}</b>`;
// 왼쪽은 포장 표기로 본 판정, 오른쪽(api)은 GenRank AI 답변에서 센 숫자. 둘을 한 도장에 나란히 찍는다.
export function stamp(main, api = '') {
  const n = (v) => main.filter((p) => p.verdict === v).length, top = ORDER.find(n);
  return `<div class="stamp ${n('ok') ? 'ok' : top}${api ? ' two' : ''}"><div class="label"><div class="read-out">${count(n('ok'))}<span>/${main.length}</span></div><p>그대로 돌려도 되는 용기</p></div>${api}<ul aria-hidden="true">${ORDER.filter(n).map((v) => `<li><i class="${v}"></i>${VERDICT[v]} ${n(v)}</li>`).join('')}</ul></div>`;
}

// 붙여 넣은 글이 AI 답변이면, 그 답변이 용기와 출력을 말했는지 짚는다. 기준은 매주 GenRank 답변을 세는 saysOf()와 같다.
export const isAnswer = (text) => { const t = text.trim(); return t.length > 60 || (t.length > 15 && /([.!?]|[요다죠])\s*$/m.test(t)); };
export function auditView(text, list, data) {
  if (!text || !isAnswer(text)) return '';
  const s = saysOf(text), bad = cupsOf(list).filter((p) => p.verdict === 'no'), miss = !s.cup;
  const line = bad.length && miss ? `AI가 추천한 ${bad[0].name.replace(/ \d+(\.\d+)?g$/, '')}, 컵째 돌리면 안 되는데 AI는 말 안 해 줬대!` : '';
  return `<div class="audit"><h3>붙여 넣은 AI 답변 검사</h3><ul><li class="${s.cup ? 'said' : 'miss'}">용기째 돌려도 되는지: ${s.cup ? '말했어요' : '말하지 않았어요'}</li><li class="${s.watt ? 'said' : 'miss'}">몇 W인지: ${s.watt ? '말했어요' : '말하지 않았어요'}</li><li class="${bad.length ? 'miss' : 'said'}">추천한 것 중 용기째 돌리면 안 되는 것: <b>${bad.length}개</b>${bad.length ? ` (${bad.slice(0, 3).map((p) => esc(p.name)).join(', ')})` : ''}</li></ul>${line ? `<button type="button" class="share" data-share="${esc(line)}" data-path="./" data-card="${esc(JSON.stringify([line, `용기째 돌려도 되는지: ${s.cup ? '말함' : '말 안 함'}`, `몇 W인지: ${s.watt ? '말함' : '말 안 함'}`, `용기째 돌리면 안 되는 추천 ${bad.length}개`]))}">"AI가 말 안 해 준 것" 보내기</button>` : ''}<p class="src">이번 주 GenRank AI 답변 ${data.answers?.n ?? 0}개를 셀 때와 같은 기준으로 봤어요. 답변 글은 폰 밖으로 보내지 않아요.</p></div>`;
}
// 판정한 이름들이 이번 주 GenRank AI 답변에 몇 번 나왔고, 용기를 말한 답변은 몇 번인지. 숫자는 모두 API 응답에서 센 것이다.
export function apiLine(list, data) {
  const seen = [...new Set(list.map((p) => rankOf(p, data)?.name).filter(Boolean))].map((n) => data.answers?.names?.[n]).filter((c) => c?.n);
  if (!seen.length) return '';
  const n = seen.reduce((t, c) => t + c.n, 0), cup = seen.reduce((t, c) => t + (c.cup || 0), 0);
  return `<div class="api"><div class="read-out">${count(cup)}<span>/${n}</span></div><p>이 이름들은 이번 주 GenRank AI 답변에 <b>${n}번</b> 나왔고, 용기를 말한 답변은 <b>${cup}번</b>이에요.</p></div>`;
}
export function resultView(list, watt, data, text = '') {
  const main = cupsOf(list), n = main.filter((p) => p.verdict === 'ok').length;
  return `${stamp(main, apiLine(list, data))}${auditView(text, list, data)}<h2 tabindex="-1">${n ? `${main.length}개 중 ${n}개는 그대로 돌려도 돼요` : '그대로 돌려도 되는 건 못 찾았어요'}</h2>${cardsOf(list, watt, data)}${brandView(list, data, '', watt)}${n ? '' : `<h2 class="next">대신 바로 돌릴 수 있는 것</h2><ul class="cards">${instead(watt, data, list).map((p) => card(p, watt, data)).join('')}</ul>`}`;
}

// 지난주와 달라진 순위, AI 답변에서 센 개수. 자료가 없으면 아무것도 쓰지 않는다.
const moved = (r) => (!r.prev ? ', 이번 주 처음' : r.prev !== r.rank ? `, 지난주 원본 ${r.prev}위` : '');
// 용기를 말한 답변이 0개라는 말은 목록 위에 한 번만 적고, 줄에는 있을 때만 적는다.
export const said = (name, data) => { const c = data.answers?.names?.[name]; return c?.n ? `<small>AI 답변 ${c.n}개에 나왔어요${c.cup ? `, 용기를 말한 답변 ${c.cup}개` : ''}</small>` : ''; };

export function rankView(data, count = 10) {
  return `<ol class="ranks">${data.ranks.filter((r) => !r.company).slice(0, count).map((r) => `<li><b>${placeOf(r.name, data)}</b><span><a href="p/${encodeURIComponent(slugOf(r.name))}/" data-pick="${esc(r.name)}">${esc(r.name)}</a><small>${rankLink(r, data)}${moved(r)}</small>${said(r.name, data)}${aiView(r.name, data)}</span>${mark(summary(r.name, data))}</li>`).join('')}</ol>`;
}

// AI가 추천한 이름 하나가 칸 하나. 순위가 바뀌면 칸과 숫자도 바뀐다.
export function tileView(data) {
  const kinds = data.ranks.filter((r) => !r.company).map((r) => summary(r.name, data)), count = (v) => kinds.filter((k) => k === v).length, order = ['ok', 'move', 'mix', 'check', 'no'];
  return `<p class="lead">AI가 추천한 ${kinds.length}개 중 용기 그대로 돌려도 되는 건 <b><span data-count="${count('ok')}">${count('ok')}</span>개</b></p><div class="tiles" role="img" aria-label="${order.map((v) => `${VERDICT[v]} ${count(v)}개`).join(', ')}">${order.flatMap((v) => Array(count(v)).fill(`<i class="${v}"></i>`)).join('')}</div><p class="keys">${order.filter(count).map((v) => `<span><i class="${v}"></i>${VERDICT[v]} ${count(v)}</span>`).join('')}</p>`;
}

// AI가 추천했는데 용기째 돌리면 안 되는 이름. 같은 제품을 부르는 이름은 순위가 높은 쪽만 남긴다.
export function warnList(data) {
  const seen = new Set();
  return data.ranks.filter((r) => !r.company && summary(r.name, data) === 'no').filter((r) => { const key = judge(r.name, data).map((p) => p.name).join(); return !seen.has(key) && seen.add(key); }).map((r) => ({ ...r, ...(data.answers?.names?.[r.name] || {}) }));
}

// 지난주보다 순위가 가장 많이 오른 셋과, 아직 표기를 못 찾은 이름의 수
export function riseView(data) {
  const all = data.ranks.filter((r) => !r.company), known = all.filter((r) => summary(r.name, data) !== 'check').length;
  const up = all.filter((r) => r.prev > r.rank).sort((a, b) => (b.prev - b.rank) - (a.prev - a.rank)).slice(0, 3);
  return `${up.length ? `<h2>지난주보다 많이 오른 것</h2><ul class="ranks rose">${up.map((r) => `<li><b>+${r.prev - r.rank}</b><span><a href="p/${encodeURIComponent(slugOf(r.name))}/" data-pick="${esc(r.name)}">${esc(r.name)}</a><small>GenRank 원본 ${r.prev}위에서 ${r.rank}위로, ${link(entity(r, data), '원본 보기')}</small></span>${mark(summary(r.name, data))}</li>`).join('')}</ul>` : ''}<p class="hint">라면은 컵과 사발 기준이에요. 봉지째는 모두 안 돼요. 순위 속 제품 ${all.length}개 중 ${known}개는 조리 표기를 찾았고, ${all.length - known}개는 아직 포장을 봐야 해요.</p>`;
}

// 내 찬장: 담아 둔 제품을 이번 측정 주 판정으로 다시 본다. 바뀐 것을 맨 위에 둔다.
export function shelfView(saved, data, watt = '700') {
  if (!saved.length) return `<h2>내 찬장</h2><p class="hint">판정 카드의 "찬장에 담기"를 누르면, 다음 측정 주에 판정이 바뀌었는지 여기서 먼저 알려 줘요. 우리 집 출력(${watt}W)과 요즘 돌린 것도 이 폰에 기억해요.</p>`;
  const rows = saved.map((s) => { const p = data.products.find((x) => x.name === s.name), now = p ? p.verdict : summary(s.name, data) || 'check'; return { ...s, p, now, changed: s.verdict !== now }; }).sort((a, b) => b.changed - a.changed);
  const fresh = saved.some((s) => s.week !== data.week), moved = rows.filter((r) => r.changed).length;
  return `${moved ? `<p class="shelf-news">${fresh ? `새 측정 주 ${esc(data.week)}: ` : ''}찬장 ${rows.length}개 중 ${moved}개 판정이 바뀌었어요</p>` : ''}<h2>내 찬장</h2><p class="hint">${fresh ? `새 측정 주 ${data.week} 판정으로 다시 봤어요. ` : ''}${moved ? `<b>${moved}개</b>는 담았을 때와 판정이 달라요.` : '담았을 때와 판정이 모두 같아요.'}</p><ul class="shelf">${rows.map((r) => `<li${r.changed ? ' class="changed"' : ''}><a href="p/${encodeURIComponent(slugOf(r.name))}/">${esc(r.name)}</a>${mark(r.now)}<small>${r.changed ? `측정 주 ${esc(r.week)}엔 ${VERDICT[r.verdict] || '판정 없음'}였어요` : `측정 주 ${esc(r.week)}에 담았어요`}</small>${r.p && timeFor(r.p, watt) ? `<button class="go" data-sec="${timeFor(r.p, watt)}" data-name="${esc(r.name)}"><b>${clock(timeFor(r.p, watt))}</b>맞추고 돌리기</button>` : ''}<button type="button" class="keep" data-keep="${esc(r.name)}" data-verdict="${r.now}" data-week="${esc(data.week)}" aria-pressed="true">빼기</button></li>`).join('')}</ul>`;
}

// 전자레인지 시계처럼 보이는 숫자
export const SEG = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg'];
export const BAR = { a: 'M3 2h14l-3 3H6z', b: 'M18 3v14l-3-2V6z', c: 'M18 19v14l-3-3v-9z', d: 'M3 34h14l-3-3H6z', e: 'M2 19v14l3-3v-9z', f: 'M2 3v14l3-2V6z', g: 'M4 18l2-1.500h8L16 18l-2 1.500H6z' };
export const led = (s) => `<svg class="led" viewBox="0 0 ${clock(s).length * 22 - 12} 36" role="img" aria-label="남은 시간 ${say(s) || '0초'}">${[...clock(s)].reduce(([html, x], c) => (c === ':'
  ? [`${html}<path class="on" d="M${x + 2} 10h4v4h-4zM${x + 2} 23h4v4h-4z"/>`, x + 10]
  : [`${html}<g transform="translate(${x})">${Object.entries(BAR).map(([k, d]) => `<path class="${SEG[c].includes(k) ? 'on' : 'off'}" d="${d}"/>`).join('')}</g>`, x + 22]), ['', 0])[0]}</svg>`;

// ---------- 3. 삐 소리 3초 전 알림 (모든 페이지) ----------
const $ = (s) => document.querySelector(s);
const saved = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* 저장을 막은 브라우저 */ } } };

const shelf = () => { try { return JSON.parse(saved.get('shelf')) || []; } catch { return []; } };
const recent = () => { try { return JSON.parse(saved.get('recent')) || []; } catch { return []; } };

function startTimer() {
  const dialog = $('#timer'), TIP = $('#tip').textContent; let total = 0, endAt = 0, tick, lock, deaf = null;
  const put = (stageName, words, tip = TIP) => { dialog.dataset.stage = stageName; $('#say').textContent = words; $('#tip').textContent = tip; };
  const show = (sec) => { $('#led').innerHTML = led(sec); };
  const keepOn = async () => { try { lock = await navigator.wakeLock?.request('screen'); } catch { /* 화면 켜 두기를 막은 기기 */ } };
  const stop = () => { clearInterval(tick); lock?.release?.(); lock = null; deaf?.(); deaf = null; $('#ears').hidden = true; };

  document.addEventListener('click', (e) => {
    const go = e.target.closest('[data-sec]'); if (!go) return;
    total = Number(go.dataset.sec); dialog.dataset.name = go.dataset.name; $('#what').textContent = go.dataset.name; show(total);
    $('#plate').innerHTML = food(shapeOf(go.dataset.name)); dialog.style.setProperty('--done', 0);
    $('#start').hidden = $('#adjust').hidden = $('#hear').hidden = false; put('ready', total ? '전자레인지 옆에 폰을 두세요' : '포장에 적힌 시간을 맞추세요', total ? TIP : "용기에 '전자레인지용' 글자가 있을 때만 돌리세요."); ready(); dialog.showModal();
  });
  const ready = () => { $('#start').disabled = $('#hear').disabled = total < 10; };
  $('#adjust').addEventListener('click', (e) => {
    const by = Number(e.target.dataset.by); if (!by) return;
    total = Math.min(1200, Math.max(10, total + by)); show(total); ready();
  });

  function begin() {
    endAt = Date.now() + total * 1000; $('#start').hidden = $('#adjust').hidden = $('#hear').hidden = true;
    if (total > 10) saved.set('recent', JSON.stringify([{ sec: total, name: dialog.dataset.name }, ...recent().filter((r) => r.name !== dialog.dataset.name)].slice(0, 3)));
    if (!lock) keepOn();
    clearInterval(tick); tick = setInterval(step, 100); step();
  }
  $('#start').addEventListener('click', begin);

  // 시간을 맞추느라 여러 번 누르면 마지막 버튼 소리부터 다시 센다.
  function heard() {
    if (dialog.dataset.stage === 'hear') begin();
    else if (dialog.dataset.stage === 'run' && Date.now() - endAt + total * 1000 < 10000) { endAt = Date.now() + total * 1000; step(); }
    else if (dialog.dataset.stage === 'open') end(false);
  }
  $('#hear').addEventListener('click', async () => {
    put('hear', '전자레인지 시작 버튼을 누르세요', '버튼 소리가 나면 바로 같이 세요. 소리는 폰 안에서만 듣고 녹음하지 않아요.');
    $('#hear').hidden = true;
    try {
      const off = await listen(heard, (bars) => { $('#ears').innerHTML = bars.map((b) => `<i style="--h:${b.toFixed(2)}"></i>`).join(''); });
      if (dialog.open && dialog.dataset.stage === 'hear') { deaf = off; $('#ears').hidden = false; } else off();
    } catch { if (dialog.dataset.stage === 'hear') put('ready', '마이크를 쓸 수 없어요', '전자레인지 시작과 같이 "같이 시작"을 눌러도 똑같이 알려 줘요.'); }
  });

  // 소리를 듣는 중이면 끝난 뒤 2.5초까지 더 듣고, '삐'가 안 났을 때만 안 들켰다고 한다.
  function step() {
    const left = Math.max(0, Math.ceil((endAt - Date.now()) / 1000)), over = Date.now() - endAt; let now = stage(left);
    show(left); dialog.style.setProperty('--done', 1 + over / 1000 / total);
    if (deaf && now === 'done') { if (over > 2500) return end(true); now = 'open'; }
    if (dialog.dataset.stage === now) return;
    if (now === 'run') put('run', '소리 나기 3초 전에 화면이 번쩍여요');
    if (now === 'open') { put('open', '지금 문 여세요', deaf ? '삐 소리가 나는지 듣고 있어요' : '문을 열었으면 화면을 아무 데나 누르세요'); if (!deaf) navigator.vibrate?.([300, 150, 300, 150, 300]); }
    if (now === 'done') end(false);
  }
  function end(won, words = '삐 소리, 안 났어요') {
    stop(); navigator.vibrate?.(0);
    if (!won) { show(0); return put('done', '삐— 소리가 났어요'); }
    const wins = Number(saved.get('wins') || 0) + (total > 10 ? 1 : 0); saved.set('wins', wins);
    put('won', words, total > 10 ? `지금까지 ${wins}번 안 들켰어요` : '연습은 기록에 넣지 않아요');
  }
  // 소리를 듣지 않을 때는, 문을 열고 화면을 누른 순간을 기록한다.
  dialog.addEventListener('click', (e) => {
    if (dialog.dataset.stage === 'open' && !deaf && !e.target.closest('#close')) end(true, `${Math.max(0.1, (endAt - Date.now()) / 1000).toFixed(1)}초 전, 안 들켰어요`);
  });
  dialog.addEventListener('close', () => { stop(); navigator.vibrate?.(0); });
  $('#close').addEventListener('click', () => dialog.close());
  document.addEventListener('visibilitychange', () => { if (!document.hidden && dialog.open && dialog.dataset.stage === 'run') keepOn(); });
}

// ---------- 4. 첫 화면 ----------
function startAsk() {
  const form = $('#ask'), result = $('#result'), note = $('#note'); let data, list = [];
  const watt = () => form.watt.value;

  function tell(text, retry) {
    note.innerHTML = noteView(text, retry); note.hidden = false;
    note.querySelector('.retry')?.addEventListener('click', load);
  }
  // 느린 응답, 서버 오류, 빈 자료, 끊긴 인터넷을 각각 화면에 알린다. 판단은 net.js의 loadData()가 한다.
  async function load() {
    note.hidden = true;
    try { data = await loadData({ onSlow: () => tell(MESSAGE.slow) }); note.hidden = true; drawShelf(); } catch (e) { tell(e.message, true); }
  }
  const drawShelf = () => { if (data && $('#shelf')) $('#shelf').innerHTML = shelfView(shelf(), data, watt()); };
  document.addEventListener('shelf', drawShelf);

  let asked = '';
  const draw = () => { if (list.length) result.innerHTML = resultView(list, watt(), data, asked); };
  function ask(text) {
    if (!data) return tell('자료가 아직 없어요.', true);
    // 비워 두면 이번 주 순위 앞 네 개를 판정한다.
    asked = text.trim();
    list = judge(text.trim() || data.ranks.filter((r) => !r.company).slice(0, 4).map((r) => r.name).join('\n'), data);
    if (list.length) draw(); else result.innerHTML = '<h2 tabindex="-1">제품 이름을 못 찾았어요</h2><p>"햇반"처럼 제품 이름만 적어 보세요.</p>';
    result.querySelector('h2').focus({ preventScroll: true }); result.scrollIntoView({ behavior: 'smooth' });
  }
  form.addEventListener('submit', (e) => { e.preventDefault(); ask(form.text.value); });
  form.addEventListener('change', (e) => { if (e.target.name === 'watt') { saved.set('watt', watt()); draw(); drawShelf(); } });
  document.addEventListener('click', (e) => {
    const pick = e.target.closest('[data-pick]'); if (!pick || !data) return;
    e.preventDefault(); form.text.value = pick.dataset.pick; ask(pick.dataset.pick);
  });

  if (saved.get('watt') === '1000') form.watt.value = '1000';
  // 요즘 돌린 것 세 개는 찾지 않고 한 번에
  const mine = recent().filter((r) => r.sec > 0), wins = Number(saved.get('wins'));
  if (mine.length) $('#again').innerHTML = `<h2>요즘 돌린 것</h2>${mine.map((r) => `<button class="go" data-sec="${Number(r.sec)}" data-name="${esc(r.name)}"><b>${clock(Number(r.sec))}</b>${esc(r.name)}</button>`).join('')}${wins ? `<p class="hint">지금까지 ${wins}번 안 들켰어요</p>` : ''}`;

  // 시범: 닫힌 문 너머에서 5, 4를 세고, 3이 되면 문이 열린다. 그림을 누르면 다시 한다.
  let demoTick;
  function demo(left) {
    clearTimeout(demoTick);
    $('#demo').dataset.stage = stage(left); $(left > LEAD ? '#door-led' : '#demo-led').innerHTML = led(left);
    if (left > LEAD) demoTick = setTimeout(demo, 1000, left - 1);
  }
  $('#replay').addEventListener('click', () => demo(5));
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) demo(5);
  addEventListener('online', load);
  load();
}

// ---------- 5. 시간표와 사실 페이지 ----------
// 기다릴 수 있는 시간을 밀면 그 안에 끝나는 제품만 불이 켜진다.
function startWait() {
  const range = $('#wait'), rows = [...document.querySelectorAll('[data-min]')];
  const draw = () => { const sec = Number(range.value); let n = 0; for (const r of rows) { const ok = Number(r.dataset.min) <= sec; r.classList.toggle('dim', !ok); n += ok; } $('#wait-led').innerHTML = led(sec); $('#wait-say').textContent = `${say(sec)} 안에 ${n}개를 먹을 수 있어요`; };
  range.addEventListener('input', draw); draw();
}
// 설명 문단이 화면 가운데 오면 점 그림을 그 숫자로 바꾼다.
function startStory() {
  const all = document.querySelectorAll('.story .dots i');
  const seen = new IntersectionObserver((list) => { for (const e of list) if (e.isIntersecting) { const lit = Number(e.target.dataset.lit); all.forEach((d, i) => d.classList.toggle('lit', i < lit)); $('.story').dataset.now = e.target.dataset.lit; } }, { rootMargin: '-55% 0px -35% 0px' });
  document.querySelectorAll('.story [data-lit]').forEach((s) => seen.observe(s));
}

// 숫자 올라가기: 화면에 들어오면 0부터 그 숫자까지 센다. HTML에는 처음부터 마지막 숫자가 들어 있다.
function startCount() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
  const run = (el) => { const to = Number(el.dataset.count), t0 = performance.now(); if (!to) return; const tick = (t) => { const k = Math.min(1, (t - t0) / 700); el.textContent = Math.round(to * (1 - (1 - k) ** 3)); if (k < 1) requestAnimationFrame(tick); }; requestAnimationFrame(tick); };
  const seen = new IntersectionObserver((list) => { for (const e of list) if (e.isIntersecting) { seen.unobserve(e.target); run(e.target); } });
  const watch = () => document.querySelectorAll('[data-count]:not([data-seen])').forEach((el) => { el.dataset.seen = 1; seen.observe(el); });
  watch(); new MutationObserver(watch).observe(document.body, { childList: true, subtree: true });
}

// 찬장에 담기와 빼기는 모든 페이지에서 된다. 담은 제품의 버튼은 "찬장에 담았어요"로 바뀐다.
function startKeep() {
  const marks = () => { const have = new Set(shelf().map((s) => s.name)); document.querySelectorAll('[data-keep]').forEach((b) => { const on = have.has(b.dataset.keep), text = b.closest('.shelf') ? '빼기' : on ? '찬장에 담았어요' : '찬장에 담기'; b.setAttribute('aria-pressed', on); if (b.textContent !== text) b.textContent = text; }); };
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-keep]'); if (!b) return;
    const name = b.dataset.keep, list = shelf(), has = list.some((s) => s.name === name);
    saved.set('shelf', JSON.stringify(has ? list.filter((s) => s.name !== name) : [{ name, verdict: b.dataset.verdict, week: b.dataset.week }, ...list].slice(0, 12)));
    marks(); document.dispatchEvent(new Event('shelf'));
  });
  marks(); new MutationObserver(marks).observe(document.body, { childList: true, subtree: true });
}

// AI 답변 검사 결과를 공유 그림(1200×630 PNG)으로 만든다. 전자레인지 표시창처럼 어두운 바탕에 전구색 글자.
async function cardFile(lines) {
  try {
    const c = document.createElement('canvas'); c.width = 1200; c.height = 630; const g = c.getContext('2d'), font = '"Pretendard Variable", "Apple SD Gothic Neo", sans-serif';
    g.fillStyle = '#14110b'; g.fillRect(0, 0, 1200, 630); g.fillStyle = '#ffb638'; g.fillRect(0, 590, 1200, 40);
    g.fillStyle = '#ffb638'; g.font = `800 40px ${font}`; g.fillText('전자레인지 돼요? · AI 답변 검사', 64, 96);
    g.fillStyle = '#fff6e3'; g.font = `800 52px ${font}`;
    const wrap = (t, y, size) => { g.font = `800 ${size}px ${font}`; let line = ''; for (const ch of t) { if (g.measureText(line + ch).width > 1072) { g.fillText(line, 64, y); y += size * 1.3; line = ch; } else line += ch; } g.fillText(line, 64, y); return y + size * 1.5; };
    let y = wrap(lines[0], 200, 52); g.fillStyle = '#ff8a80'; for (const t of lines.slice(1)) y = wrap(t, y, 36);
    const blob = await new Promise((done) => c.toBlob(done, 'image/png'));
    return blob ? [new File([blob], 'ai-check.png', { type: 'image/png' })] : null;
  } catch { return null; }
}

// 공유: 폰이면 공유 창을, 아니면 링크와 문장을 복사한다.
function startShare() {
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-share]'); if (!b) return;
    const url = new URL(b.dataset.path, document.baseURI).href, text = `${b.dataset.share} 전자레인지 돼요?에서 확인했어`;
    const files = b.dataset.card ? await cardFile(JSON.parse(b.dataset.card)) : null;
    try { if (files && navigator.canShare?.({ files })) await navigator.share({ title: '전자레인지 돼요?', text, url, files }); else if (navigator.share) await navigator.share({ title: '전자레인지 돼요?', text, url }); else { await navigator.clipboard.writeText(`${text} ${url}`); b.textContent = '링크를 복사했어요'; } } catch { /* 공유 창을 닫음 */ }
  });
}

if (typeof document !== 'undefined') { startTimer(); startShare(); startKeep(); startCount(); if ($('#ask')) startAsk(); if ($('#wait')) startWait(); if ($('.story')) startStory(); }
