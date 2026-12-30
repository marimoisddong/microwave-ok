// 전자레인지 돼요?  1) 판정  2) 화면  3) 삐 소리 3초 전 알림
export const LEAD = 3; // 끝나기 몇 초 전에 알리나
const VERDICT = { ok: '돌려도 돼요', no: '돌리지 마세요', check: '포장 확인' };

// ---------- 1. 판정 ----------
export const norm = (s) => s.toLowerCase().replace(/[^0-9a-z가-힣]/g, '');

// 글에서 제품 이름을 찾는다. 긴 이름이 먼저라 "신라면 더 레드"를 "신라면"으로 잘못 읽지 않는다.
export function findNames(text, data) {
  const known = [];
  for (const p of data.products) for (const n of [p.name, ...(p.alias || [])]) known.push({ key: norm(n), product: p.id });
  for (const [family, names] of Object.entries(data.families)) for (const n of names) known.push({ key: norm(n), family });
  for (const r of data.ranks) if (!r.company && !known.some((k) => k.key === norm(r.name))) known.push({ key: norm(r.name), unknown: r.name });
  known.sort((a, b) => b.key.length - a.key.length);
  const found = [];
  for (const raw of text.split(/\n|,|·/)) {
    let line = norm(raw), hit = false;
    for (const k of known) if (line.includes(k.key)) { found.push(k); line = line.replace(k.key, ' '); hit = true; }
    // 번호나 글머리표가 붙은 줄은 추천 항목으로 본다. 한 줄만 적었으면 그 줄 자체가 제품 이름이다.
    const item = raw.match(/^\s*(?:\d+[.)]|[-*•])\s*(.+)$/)?.[1] ?? (text.trim().includes('\n') ? null : raw);
    const name = item?.replace(/\*/g, '').split(/[:(]| - | – /)[0].trim();
    if (!hit && name && norm(name)) found.push({ key: norm(name), unknown: name.slice(0, 30) });
  }
  return found.filter((f, i) => found.findIndex((g) => g.key === f.key) === i);
}

const notFound = (name) => ({ name, verdict: 'check', why: "아직 확인한 자료가 없어요. 용기에 '전자레인지용' 글자가 있는지 보세요." });

export function judge(text, data) {
  const out = [];
  for (const f of findNames(text, data)) {
    if (f.product) out.push(data.products.find((p) => p.id === f.product));
    else if (f.family) out.push(...data.products.filter((p) => p.family === f.family));
    else out.push(notFound(f.unknown));
  }
  return [...new Set(out)];
}

// 표기에 있는 출력의 시간만 쓴다. 다른 출력으로 계산해서 만들지 않는다.
export const timeFor = (p, watt) => (p.verdict === 'ok' ? p.time?.[watt] ?? null : null);
export const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
export const say = (s) => [Math.floor(s / 60) && `${Math.floor(s / 60)}분`, s % 60 && `${s % 60}초`].filter(Boolean).join(' ');

export function familyLine(name, data) {
  const list = judge(name, data), kinds = new Set(list.map((p) => p.verdict));
  return kinds.size > 1 ? { verdict: 'mix', label: '용기마다 달라요' } : { verdict: list[0].verdict, label: VERDICT[list[0].verdict] };
}

// 남은 시간으로 알림 단계를 정한다: 돌리는 중 -> 지금 여세요 -> 끝
export const stage = (left) => (left > LEAD ? 'run' : left > 0 ? 'open' : 'done');

// ---------- 2. 화면 ----------
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const ICON = {
  ok: '<circle cx="12" cy="12" r="9"/><path d="m8 12.5 3 3 5.5-6.5"/>',
  no: '<circle cx="12" cy="12" r="9"/><path d="m6 6 12 12"/>',
  check: '<path d="M6 3h12v18H6z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  mix: '<path d="M5 8h10l-1.5 12h-7z"/><path d="M17 5h3v15h-3"/>',
};
const mark = (v) => `<span class="mark ${v}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[v]}</svg>`;
const out = (url, text) => `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(text)}</a>`;

export function resultView(list, watt, data) {
  const n = list.filter((p) => p.verdict === 'ok').length;
  const rows = list.map((p) => {
    const t = timeFor(p, watt), other = Object.keys(p.time || {})[0];
    const time = p.verdict !== 'ok' ? '' : t
      ? `<button class="go" data-sec="${t}" data-name="${esc(p.name)}"><b>${clock(t)}</b>맞추고 돌리기</button>`
      : `<p class="miss">${watt}W 시간은 표기에 없어요. ${other}W는 ${say(p.time[other])}예요.</p>`;
    return `<li class="${p.verdict}"><h3>${esc(p.name)}</h3>${mark(p.verdict)}${VERDICT[p.verdict]}</span><p>${esc(p.prep || p.why)}</p>${time}${p.src ? `<p class="src">근거: ${out(p.src.url, p.src.name)}, ${data.checked} 확인</p>` : ''}</li>`;
  }).join('');
  return `<h2 tabindex="-1">${list.length}개 중 ${n}개는 돌려도 돼요</h2><ul class="cards">${rows}</ul>`;
}

export function rankView(data) {
  const items = data.ranks.filter((r) => !r.company).slice(0, 10);
  return `<h2>이번 주 AI가 많이 추천한 간편식</h2><ol>${items.map((r) => {
    const f = familyLine(r.name, data);
    return `<li><b>${r.rank}</b><button data-pick="${esc(r.name)}">${esc(r.name)}</button>${mark(f.verdict)}${f.label}</span></li>`;
  }).join('')}</ol><p class="src">순위 출처: ${out(data.category.url, `GenRank.com ${data.category.name}`)}, 측정 주 ${data.week}. 회사와 편의점 이름은 뺐어요.</p>`;
}

// 전자레인지 시계처럼 보이는 숫자
const SEG = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg'];
const BAR = { a: 'M3 2h14l-3 3H6z', b: 'M18 3v14l-3-2V6z', c: 'M18 19v14l-3-3v-9z', d: 'M3 34h14l-3-3H6z', e: 'M2 19v14l3-3v-9z', f: 'M2 3v14l3-2V6z', g: 'M4 18l2-1.5h8L16 18l-2 1.5H6z' };
export const led = (s) => `<svg class="led" viewBox="0 0 ${clock(s).length * 22 - 12} 36" role="img" aria-label="남은 시간 ${say(s) || '0초'}">${[...clock(s)].reduce(([html, x], c) => (c === ':'
  ? [`${html}<path class="on" d="M${x + 2} 10h4v4h-4zM${x + 2} 23h4v4h-4z"/>`, x + 10]
  : [`${html}<g transform="translate(${x})">${Object.entries(BAR).map(([k, d]) => `<path class="${SEG[c].includes(k) ? 'on' : 'off'}" d="${d}"/>`).join('')}</g>`, x + 22]), ['', 0])[0]}</svg>`;

// ---------- 3. 브라우저 ----------
if (typeof document !== 'undefined') start();

async function start() {
  const $ = (s) => document.querySelector(s), form = $('#ask'), result = $('#result'), note = $('#note'), dialog = $('#timer');
  let data, list = [], total = 0, endAt = 0, tick, lock;
  const watt = () => form.watt.value;

  async function load() {
    note.hidden = true;
    const slow = setTimeout(() => tell('자료를 불러오는 중이에요. 조금 느리네요.'), 2500);
    try {
      const res = await fetch('data.json', { signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error(`서버 응답 ${res.status}`);
      data = await res.json();
      if (!data.products?.length) throw new Error('자료가 비어 있음');
      note.hidden = true; $('#rank').innerHTML = rankView(data);
    } catch (e) {
      tell(navigator.onLine ? `자료를 불러오지 못했어요 (${e.name === 'TimeoutError' ? '응답 없음' : e.message}). 알림은 그대로 쓸 수 있어요.` : '인터넷이 끊겼어요. 알림은 그대로 쓸 수 있어요.', true);
    } finally { clearTimeout(slow); }
  }
  function tell(text, retry) {
    note.innerHTML = `${esc(text)}${retry ? ' <button type="button" id="retry">다시 불러오기</button>' : ''}`; note.hidden = false;
    $('#retry')?.addEventListener('click', load);
  }
  const draw = () => { if (list.length) result.innerHTML = resultView(list, watt(), data); };
  function ask(text) {
    if (!data) return tell('자료가 아직 없어요.', true);
    // 비워 두면 이번 주 순위에서 확인된 제품을 판정한다.
    list = judge(text.trim() || data.ranks.filter((r) => !r.company).slice(0, 4).map((r) => r.name).join('\n'), data);
    if (!list.length) { result.innerHTML = '<h2 tabindex="-1">제품 이름을 못 찾았어요</h2><p>"햇반"처럼 제품 이름만 적어 보세요.</p>'; } else draw();
    result.querySelector('h2').focus({ preventScroll: true }); result.scrollIntoView({ behavior: 'smooth' });
  }

  form.addEventListener('submit', (e) => { e.preventDefault(); ask(form.text.value); });
  form.addEventListener('change', (e) => { if (e.target.name === 'watt') draw(); });
  document.addEventListener('click', (e) => {
    const go = e.target.closest('[data-sec]'), pick = e.target.closest('[data-pick]');
    if (pick) { form.text.value = pick.dataset.pick; ask(pick.dataset.pick); }
    if (go) openTimer(Number(go.dataset.sec), go.dataset.name);
  });

  function openTimer(sec, name) {
    total = sec; dialog.dataset.stage = 'ready';
    $('#what').textContent = name; $('#say').textContent = '전자레인지 시작과 같이 눌러요'; $('#led').innerHTML = led(sec);
    $('#start').hidden = $('#adjust').hidden = false; dialog.showModal();
  }
  $('#adjust').addEventListener('click', (e) => {
    const by = Number(e.target.dataset.by); if (!by) return;
    total = Math.min(1200, Math.max(10, total + by)); $('#led').innerHTML = led(total);
  });
  const keepOn = async () => { try { lock = await navigator.wakeLock?.request('screen'); } catch { /* 화면 켜 두기를 막은 기기 */ } };
  $('#start').addEventListener('click', () => {
    endAt = Date.now() + total * 1000; $('#start').hidden = $('#adjust').hidden = true; keepOn(); clearInterval(tick); tick = setInterval(step, 100); step();
  });
  function step() {
    const left = Math.max(0, Math.ceil((endAt - Date.now()) / 1000)), now = stage(left);
    $('#led').innerHTML = led(left);
    if (dialog.dataset.stage === now) return;
    dialog.dataset.stage = now;
    $('#say').textContent = { run: '소리 나기 3초 전에 화면이 번쩍여요', open: '지금 문 여세요', done: '끝났어요' }[now];
    if (now === 'open') navigator.vibrate?.([300, 150, 300, 150, 300]);
    if (now === 'done') stop();
  }
  const stop = () => { clearInterval(tick); lock?.release?.(); lock = null; };
  dialog.addEventListener('close', () => { stop(); navigator.vibrate?.(0); });
  $('#close').addEventListener('click', () => dialog.close());
  document.addEventListener('visibilitychange', () => { if (!document.hidden && dialog.dataset.stage === 'run' && dialog.open) keepOn(); });
  addEventListener('online', load);
  // 첫 화면 시범: 5, 4, 3에서 불이 켜진다. 한 번만 하고, 움직임을 줄인 기기에서는 켜진 채로 둔다.
  function demo(left = 5) {
    $('#demo').dataset.stage = stage(left); $('#demo-led').innerHTML = led(left);
    $('#demo-say').textContent = stage(left) === 'run' ? '돌리는 중' : '지금 문 여세요';
    if (left > LEAD) setTimeout(demo, 1000, left - 1);
  }
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) demo();
  load();
}
