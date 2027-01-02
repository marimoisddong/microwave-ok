// 자료 받기: GenRank 순위와 AI 답변, 식품안전나라 신고 자료(포장재질)를 받아 data.json에 저장한다.
// 한쪽이 실패해도 다른 쪽은 저장한다. 실패가 있으면 종료 코드 1로 끝나 GitHub Actions에 빨간 표시가 남는다.
//   GENRANK_API_KEY=... FOODSAFETY_KEY=... node update.mjs
import { readFile, writeFile, appendFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { norm, summary } from './app.js';
import { countAnswers, aiSays, linesOf } from './facts.js';

const { GENRANK_API_KEY: GENRANK, FOODSAFETY_KEY: FOOD } = process.env;
const GENRANK_BASE = process.env.GENRANK_BASE_URL || 'https://www.genrank.com/api/v2';
const FOOD_BASES = process.env.FOODSAFETY_BASE ? [process.env.FOODSAFETY_BASE] : ['https://openapi.foodsafetykorea.go.kr', 'http://openapi.foodsafetykorea.go.kr'];
const FAST = Boolean(process.env.GENRANK_BASE_URL);
const CATEGORY = 'products-food-instant';
// GenRank 질문 페이지의 제목 (2026-12-27 측정 주 페이지에서 확인). API 응답에 제목이 오면 그쪽을 쓴다.
export const QUESTION_TITLES = {
  'food-instant-best-convenience-store-food': '편의점 도시락 맛있는 거 추천해 줘',
  'food-instant-best-spicy-ramen': '요즘 제일 인기 많은 매운 라면 추천해 줘',
  'food-instant-best-diet-meal': '다이어트할 때 먹기 좋은 저칼로리 라면 추천해 줘',
  'instant-meals-offer-value-money-ko': '가성비 좋은 간편식은?',
  'instant-noodles-ready-meals-ko': '가장 맛있는 라면과 간편식은?',
  'food-instant-transactional-solo-meal': '자취생이 쟁여두기 좋은 가성비 간편식 추천해 줘',
  'food-instant-best-instant-rice': '즉석밥 브랜드 중에 어디가 제일 맛있어?',
  'food-instant-best-frozen-meal-3': '에어프라이어에 돌려 먹기 좋은 냉동식품 브랜드 추천해 줘',
};
const DEFAULT_QUESTIONS = ['food-instant-best-convenience-store-food', 'food-instant-best-spicy-ramen', 'food-instant-best-diet-meal', 'instant-meals-offer-value-money-ko', 'instant-noodles-ready-meals-ko', 'food-instant-transactional-solo-meal', 'food-instant-best-instant-rice', 'food-instant-best-frozen-meal-3'];
// 질문을 늘릴 때는 questions.json에 [{ "slug": "...", "title": "..." }]로 적는다. 없거나 잘못되면 위 8개를 쓴다.
const SLUG = /^[a-z0-9][a-z0-9-]{2,119}$/, MAX_QUESTIONS = 200;
export function questionsFrom(list, fallback = DEFAULT_QUESTIONS) {
  const seen = new Set(), out = [], titles = {}, heat = [];
  for (const q of Array.isArray(list) ? list : []) {
    const slug = typeof q === 'string' ? q : q?.slug; if (typeof slug !== 'string' || !SLUG.test(slug) || seen.has(slug)) continue;
    seen.add(slug); out.push(slug); if (typeof q?.title === 'string' && q.title.trim()) titles[slug] = q.title.trim().slice(0, 120);
    if (q?.heat === true) heat.push(slug);
    if (out.length >= MAX_QUESTIONS) break;
  }
  // heat: 전자레인지로 데워 먹는 음식을 묻는 질문. 용기·위험 비율과 AI별 비교는 이 질문들의 답변으로만 센다(버터·쌀 질문이 비율을 흐리지 않게).
  // 표시가 하나도 없으면 모든 질문을 heat로 본다.
  return out.length ? { questions: out, titles, heat: heat.length ? heat : [...out] } : { questions: [...fallback], titles: {}, heat: [...fallback] };
}
const readQuestions = () => { try { return JSON.parse(readFileSync(new URL('./questions.json', import.meta.url), 'utf8')); } catch { return null; } };
const loaded = questionsFrom(readQuestions());
export const QUESTIONS = loaded.questions;
export const HEAT = new Set(loaded.heat);
Object.assign(QUESTION_TITLES, loaded.titles);

const sleep = (ms) => new Promise((done) => setTimeout(done, FAST ? 0 : ms));
const read = async (file) => JSON.parse(await readFile(file, 'utf8'));
const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); // 한국 날짜
export const hide = (text) => [GENRANK, FOOD].filter(Boolean).reduce((s, k) => s.replaceAll(k, '***').replaceAll(encodeURIComponent(k), '***'), String(text));

// 새 측정 주가 저장된 주보다 오래됐으면 받지 않는다.
export function checkWeek(received, saved) {
  if (!received) throw new Error('응답에 측정 주가 없어요');
  if (received < saved) throw new Error(`받은 주(${received})가 저장된 주(${saved})보다 오래됐어요`);
  return received > saved ? `새 측정 주 ${received} (저장된 주 ${saved})` : `측정 주 그대로 (${received})`;
}

// ---------- 1. GenRank ----------
async function genrank(path) {
  for (let n = 1; ; n++) {
    const res = await fetch(GENRANK_BASE + path, { headers: { Authorization: `Bearer ${GENRANK}` }, signal: AbortSignal.timeout(20000) });
    if (res.ok) return res.json();
    if (n >= 3 || (res.status !== 429 && res.status < 500)) throw new Error(`GenRank ${path.split('?')[0]} 응답 ${res.status}`);
    await sleep(n * 10000);
  }
}

// AI 답변 원문은 저장하지 않고, 용기를 말해 준 답변이 몇 개인지만 센다. 기준은 facts.js의 saysOf() 하나다.
export { countAnswers };

// 답변에 나온 제품 이름을 긴 것부터 지워 가며 찾는다. "신라면 더 레드"는 "신라면"으로 세지 않는다.
export function namesIn(text, known) {
  let left = norm(text); const found = new Set();
  for (const name of known) if (name && left.includes(name)) { found.add(short(name)); left = left.replaceAll(name, ' '); }
  return found;
}
const short = (name) => norm(queryOf(name));

// 순위에 오른 이름마다 나온 답변 수(n)와 그중 용기를 말한 답변 수(cup). warn은 용기째 돌리면 안 되는 제품이 하나라도 나온 답변.
export function countNames(texts, data) {
  const names = data.ranks.filter((r) => !r.company).map((r) => r.name);
  const known = [...new Set([...names, ...names.map(queryOf), ...Object.entries(data.families).flat(2), ...data.products.flatMap((p) => [p.name, ...(p.alias || [])])].map(norm))].sort((a, b) => b.length - a.length);
  const found = texts.map((t) => namesIn(t, known)), count = (test) => { const hit = texts.filter((_, i) => test(found[i])); return { n: hit.length, cup: countAnswers(hit).cup }; };
  // "까르보불닭볶음면"은 까르보불닭으로, "너구리컵"은 너구리로 센다. 순위에 따로 오른 이름은 섞지 않는다.
  const ranked = new Set(names.map(short));
  const keysOf = (name) => {
    const [family, others] = Object.entries(data.families).find(([, list]) => list.includes(name)) || [], same = [...(others || [])];
    if (family && short(family) === short(name)) same.push(...data.products.filter((p) => p.family === family).flatMap((p) => [p.name, ...(p.alias || [])]));
    return [short(name), ...same.map(short).filter((k) => !ranked.has(k))];
  };
  const said = (name) => { const keys = keysOf(name); return (f) => keys.some((k) => f.has(k)); }, bad = names.filter((n) => summary(n, data) === 'no').map(said);
  // 이름이 나온 문장에서 AI가 전자레인지에 대해 한 말. 답변 하나는 한 번만 센다.
  const lines = texts.map((t) => linesOf(t).map((l) => ({ keys: namesIn(l, known), v: aiSays(l), wave: /전자\s*레인지|전자\s*렌지/.test(l) })));
  const aiOf = (name) => { const keys = keysOf(name), out = { wave: 0, ok: 0, move: 0, no: 0 }; for (const ls of lines) { const mine = ls.filter((l) => keys.some((k) => l.keys.has(k))); if (mine.some((l) => l.wave)) out.wave++; for (const v of ['ok', 'move', 'no']) if (mine.some((l) => l.v === v)) out[v]++; } return out; };
  return { said: Object.fromEntries(names.map((n) => [n, aiOf(n)])), names: Object.fromEntries(names.map((n) => [n, count(said(n))])), warn: { ...count((f) => bad.some((test) => test(f))), names: names.filter((n) => summary(n, data) === 'no') } };
}

// 답변마다 어느 AI가 했는지 적힌 칸을 찾는다. 칸 이름은 API가 정하므로 흔한 이름을 차례로 본다.
export const MODEL_FIELDS = ['model_id', 'model', 'model_name', 'modelName', 'ai_model', 'llm', 'engine', 'provider', 'platform', 'source', 'ai'];
const nameOf = (v) => (typeof v === 'string' ? v.trim() || null : typeof v === 'number' ? String(v) : v && typeof v === 'object' ? v.name || v.display_name || v.slug || v.id || null : null);
// model_id는 'gpt-4o-2024-08-06' 같은 기계용 이름일 수 있어, 알려진 계열은 사람이 읽는 이름으로 바꾸고 나머지는 그대로 둔다.
const MODEL_LABELS = [[/chatgpt|gpt|openai|\bo[134]\b/i, 'ChatGPT'], [/gemini|bard|google/i, 'Gemini'], [/claude|anthropic/i, 'Claude'], [/perplexity|sonar/i, 'Perplexity'], [/grok|xai/i, 'Grok'], [/copilot|bing/i, 'Copilot'], [/clova|hyperclova|naver|cue/i, '네이버 CLOVA X'], [/deepseek/i, 'DeepSeek'], [/llama|meta/i, 'Meta AI'], [/mistral/i, 'Mistral'], [/wrtn|뤼튼/i, '뤼튼']];
export const modelLabel = (id) => { const s = String(id); const hit = MODEL_LABELS.find(([re]) => re.test(s)); return hit ? hit[1] : s; };
// AI 모델마다 답변 수, 전자레인지를 말한 답변, 용기를 말한 답변, 용기째 안 되는 제품을 추천한 답변
export function countModels(responses, data) {
  const field = MODEL_FIELDS.find((f) => responses.some((r) => nameOf(r[f]))); if (!field) return null;
  const groups = {};
  for (const r of responses) { const id = nameOf(r[field]); const m = (id ? modelLabel(id) : '알 수 없음').slice(0, 40); (groups[m] ||= []).push(r.response_text); }
  const byModel = Object.fromEntries(Object.entries(groups).map(([m, t]) => [m, { ...countAnswers(t), risky: countNames(t, data).warn.n }]));
  return Object.keys(byModel).length > 1 ? { field, byModel } : null;
}
// GenRank가 실패하면 빨간불, 식품안전나라만 실패하면 지난 포장재질을 쓰고 노란불(경고)로 끝낸다.
export const exitFor = (failed) => (failed.some((n) => n.startsWith('GenRank')) ? 1 : 0);

// 질문 하나의 답변 수와, 그 답변에 많이 나온 순위 이름 다섯 개
export function countQuestion(texts, data, title = null) {
  const { names } = countNames(texts, data), top = Object.entries(names).filter(([, c]) => c.n).sort((a, b) => b[1].n - a[1].n).slice(0, 5);
  return { title, ...countAnswers(texts), names: Object.fromEntries(top.map(([n, c]) => [n, c.n])) };
}

async function updateRanks(data) {
  const d = await genrank(`/categories/${CATEGORY}/rankings?language=ko&limit=50`);
  if (!d.rankings?.length) throw new Error('GenRank 순위가 비어 있어요');
  const message = checkWeek(d.week_start, data.week);
  data.week = d.week_start;
  data.ranks = d.rankings.map((r) => ({ rank: r.rank, name: r.name, slug: r.slug, prev: r.previous_rank ?? null }));
  return message;
}

// 여러 질문의 결과를 한 번에 받는 주소(/questions/results?slugs=, 한 번에 50개까지)의 응답에서 질문마다 결과를 꺼낸다.
// 응답 모양이 조금 달라도 읽고, 못 찾은 질문은 따로 한 번씩 부른다.
export const BULK = 50;
export function bulkOf(d, slugs) {
  const list = Array.isArray(d) ? d : Array.isArray(d?.results) ? d.results : Array.isArray(d?.questions) ? d.questions : Array.isArray(d?.data) ? d.data : null;
  const bySlug = {};
  if (list) for (const x of list) { const slug = x?.slug || x?.question?.slug || x?.question_slug; if (slug) bySlug[slug] = x; }
  else if (d?.results && typeof d.results === 'object') Object.assign(bySlug, d.results);
  const missing = new Set(Array.isArray(d?.missing) ? d.missing : []);
  return { found: Object.fromEntries(slugs.filter((q) => bySlug[q]).map((q) => [q, bySlug[q]])), retry: slugs.filter((q) => !bySlug[q] && !missing.has(q)), missing: slugs.filter((q) => missing.has(q)) };
}
async function resultsOf(slugs) {
  const out = {}, single = [], gone = [];
  for (let i = 0; i < slugs.length; i += BULK) {
    const chunk = slugs.slice(i, i + BULK);
    try {
      const got = bulkOf(await genrank(`/questions/results?slugs=${chunk.map(encodeURIComponent).join(',')}&language=ko`), chunk);
      Object.assign(out, got.found); single.push(...got.retry); gone.push(...got.missing);
    } catch { single.push(...chunk); }
    await sleep(6500);
  }
  for (const q of single) { out[q] = await genrank(`/questions/${q}/results?language=ko`); await sleep(6500); } // 1분에 10번까지
  return { out, gone };
}

async function updateAnswers(data, labels) {
  const texts = [], responses = [], wide = [], keys = [], byQuestion = {}, skipped = [], all = { ...data, ...labels, ranks: data.ranks.map((r) => ({ ...r, company: labels.companies.includes(r.name) })) };
  const { out, gone } = await resultsOf(QUESTIONS);
  for (const q of QUESTIONS) {
    const d = out[q]; if (!d) continue;
    // 새로 넣은 질문이 이번 주 측정에서 빠졌으면 그 질문만 건너뛴다. 기본 질문이 다르면 예전처럼 멈춘다.
    if (d.week_start && d.week_start !== data.week) { if (HEAT.has(q) && QUESTIONS.indexOf(q) < 8) throw new Error(`${q}: 측정 주가 달라요`); skipped.push(q); continue; }
    const mine = (d.responses || []).map((r) => r.response_text).filter(Boolean);
    wide.push(...mine);
    if (HEAT.has(q)) { texts.push(...mine); responses.push(...(d.responses || []).filter((r) => r.response_text)); }
    if (!keys.length && d.responses?.[0]) keys.push(...Object.keys(d.responses[0]));
    byQuestion[q] = countQuestion(mine, all, [d.title, d.question?.title, d.question?.text, d.text, d.question].find((x) => typeof x === 'string') || QUESTION_TITLES[q] || null);
  }
  if (!texts.length) throw new Error('AI 답변이 비어 있어요');
  const models = countModels(responses, all), used = Object.keys(byQuestion), heat = used.filter((q) => HEAT.has(q));
  data.answers = { week: data.week, questions: heat.length, ...countAnswers(texts), ...countNames(texts, all), byQuestion, ...(models ? { byModel: models.byModel, modelField: models.field } : {}), ...(used.length > heat.length ? { wide: { questions: used.length, ...countAnswers(wide) } } : {}) };
  const more = [gone.length ? `결과 없는 질문 ${gone.length}개` : '', skipped.length ? `측정 주가 달라 뺀 질문 ${skipped.length}개` : ''].filter(Boolean).join(', ');
  return `질문 ${used.length}개(데우는 음식 ${heat.length}개)에서 AI 답변 ${wide.length}개, 그중 비율에 쓴 답변 ${texts.length}개를 셌어요.${more ? ` ${more}.` : ''} 답변 칸: ${keys.join(', ') || '없음'}. ${models ? `AI 모델 칸 ${models.field}, 모델 ${Object.keys(models.byModel).length}개` : 'AI 모델 이름 칸을 찾지 못했어요'}`;
}

// ---------- 2. 식품안전나라 I1250 (식품 품목제조보고) ----------
const filled = (v) => { const s = String(v ?? '').trim(); return /^(-|\.|없음|해당\s*없음|null)?$/i.test(s) ? '' : s.replace(/\s+/g, ' '); };

// 이름이 꼭 맞는 것, 아직 생산하는 것, 최근에 고친 것 순서로 두고 같은 재질은 하나만 남긴다.
// 분말스프나 후레이크처럼 완제품이 아닌 신고와, 이름만 비슷한 다른 식품은 뺀다.
const PART = /스프|후레이크|후레이|분말|소스|시즈닝|조미유|향미유|건더기|팝콘|볶이|김치$|어묵|칼국수|다이스|pack$|혼합분|전용분|씨즈닝|별첨|양념장/i;
// 이름이 같아도 다른 회사가 만든 음식일 수 있다. 제품을 파는 회사가 신고한 것만 쓰고, 회사를 모르면 쓰지 않는다.
const MAKERS = [[/신라면|짜파게티|육개장|너구리|누들핏/, /농심/], [/라면볶이|오뚜기|컵누들|열라면|진라면|3분카레|순후추/, /오뚜기/], [/햇반|스팸|비비고|미역국밥|황태국밥/, /씨제이|CJ/i], [/불닭/, /삼양/], [/틈새라면/, /팔도/], [/혜자로운집밥/, /./]];
export const isOurs = (name, maker, query) => !(PART.test(name) && !PART.test(query)) && Boolean(MAKERS.find(([q]) => q.test(query))?.[1].test(maker || ''));
export const closeTo = (name, query) => (norm(name) === norm(query) ? 0 : norm(name).startsWith(norm(query)) ? 1 : 2);
export function pickRows(rows, query) {
  const hit = rows.filter((r) => norm(r.PRDLST_NM || '').includes(norm(query)) && isOurs(r.PRDLST_NM, r.BSSH_NM, query));
  const score = (r) => closeTo(r.PRDLST_NM, query) * 2 + (/^(예|Y)$/i.test(r.PRODUCTION || '') ? 1 : 0);
  hit.sort((a, b) => score(a) - score(b) || String(b.LAST_UPDT_DTM).localeCompare(String(a.LAST_UPDT_DTM)));
  const withPack = hit.filter((r) => filled(r.FRMLC_MTRQLT));
  const unique = withPack.filter((r, i) => withPack.findIndex((x) => filled(x.FRMLC_MTRQLT) === filled(r.FRMLC_MTRQLT)) === i);
  return { count: hit.length, use: hit.filter((r) => filled(r.USAGE) || filled(r.PRPOS)).length, rows: unique.slice(0, 5).map((r) => ({ name: r.PRDLST_NM.trim(), maker: filled(r.BSSH_NM), pack: filled(r.FRMLC_MTRQLT).slice(0, 120) })) };
}

export const queryOf = (name) => name.replace(/^(농심|오뚜기|CJ|팔도|오프라이스)\s+/, '').replace(/\(.*?\)|\d+봉|\d+종.*$|시리즈|세트/g, '').replace(/\s/g, '');

let base;
// 식품안전나라는 새벽에 연결이 자주 끊긴다. 45초까지 기다리고, 연결이 안 되면 3초, 6초 쉬었다가 두 번 더 시도한다.
export const FOOD_TIMEOUT = 45000, FOOD_RETRIES = 2;
export const retryable = (e) => ['TimeoutError', 'AbortError'].includes(e?.name) || /UND_ERR_CONNECT|ECONNRESET|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|fetch failed/.test(`${e?.message} ${e?.cause?.code ?? ''}`);
export async function withRetry(job, { times = FOOD_RETRIES, wait = (n) => sleep(n * 3000) } = {}) {
  for (let n = 0; ; n++) { try { return await job(); } catch (e) { if (n >= times || !retryable(e)) throw e; await wait(n + 1); } }
}
async function foodsafety(query) {
  let last;
  for (const b of base ? [base] : FOOD_BASES) {
    try {
      const res = await withRetry(() => fetch(`${b}/api/${encodeURIComponent(FOOD)}/I1250/json/1/50/PRDLST_NM=${encodeURIComponent(query)}`, { signal: AbortSignal.timeout(FOOD_TIMEOUT) }));
      const text = await res.text();
      let body; try { body = JSON.parse(text); } catch { throw new Error(`식품안전나라 응답이 JSON이 아니에요 (HTTP ${res.status})`); }
      base = b;
      const box = body.I1250 ?? body, code = box.RESULT?.CODE;
      if (code === 'INFO-200') return [];
      if (code !== 'INFO-000') throw new Error(`식품안전나라 ${code ?? ''} ${box.RESULT?.MSG ?? '알 수 없는 응답'}`);
      return box.row ?? [];
    } catch (e) { last = e; if (base) break; }
  }
  throw last;
}

async function updatePacks(data, labels) {
  const names = data.ranks.filter((r) => !labels.companies.includes(r.name)).map((r) => queryOf(r.name));
  const queries = [...new Set([...labels.products.map((p) => p.query).filter(Boolean), ...names])], packs = {};
  let failed = 0, error;
  for (const q of queries) {
    try { packs[q] = pickRows(await foodsafety(q), q); } catch (e) { error = e; if (++failed >= 3) throw e; if (data.packs[q]) packs[q] = data.packs[q]; }
    await sleep(300);
  }
  const all = Object.values(packs);
  data.packs = packs; data.packsAt = today();
  data.report = { date: today(), tested: queries.length, found: all.filter((p) => p.count).length, pack: all.filter((p) => p.rows.length).length, use: all.filter((p) => p.use).length };
  return `신고 자료 ${queries.length}개를 찾아 포장재질 ${data.report.pack}개를 받았어요${failed ? ` (${failed}개는 지난 자료 유지: ${error.message})` : ''}`;
}

// ---------- 실행 ----------
async function main() {
  const data = await read('data.json'), labels = await read('labels.json'), lines = [], failed = [];
  const step = async (name, key, job) => {
    try { if (!key) throw new Error('키가 없어요. Settings > Secrets and variables > Actions를 보세요'); lines.push(`- ${name}: ${await job()}`); } catch (e) { failed.push(name); const why = hide(e.cause?.code ? `${e.message} (${e.cause.code})` : e.message); lines.push(`- ${name}: 실패, 지난 자료를 그대로 써요. ${why}`); if (process.env.GITHUB_ACTIONS) console.log(`::warning title=${name}::${why}`); }
  };
  await step('GenRank 순위', GENRANK, () => updateRanks(data));
  await step('GenRank AI 답변', GENRANK, () => updateAnswers(data, labels));
  await step('식품안전나라 포장재질', FOOD, () => updatePacks(data, labels));
  const list = (v) => `[\n${v.map((x) => `  ${JSON.stringify(x)}`).join(',\n')}\n ]`, map = (v) => `{\n${Object.entries(v).map(([k, x]) => `  ${JSON.stringify(k)}: ${JSON.stringify(x)}`).join(',\n')}\n }`;
  await writeFile('data.json', `{\n${Object.entries(data).map(([k, v]) => ` ${JSON.stringify(k)}: ${k === 'ranks' ? list(v) : k === 'packs' && Object.keys(v).length ? map(v) : JSON.stringify(v)}`).join(',\n')}\n}\n`);
  const text = `## 자료 갱신: 측정 주 ${data.week}\n${lines.join('\n')}\n`; console.log(text);
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, text);
  process.exitCode = exitFor(failed);
  if (failed.length && !process.exitCode && process.env.GITHUB_ACTIONS) console.log(`::warning title=지난 자료 사용::${failed.join(', ')}는 지난 자료로 배포했어요. 09~18시에 다시 돌리면 돼요.`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
