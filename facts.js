// 자료에서 찾은 사실: 같은 간편식을 두고 포장 표기, 업체 신고 자료, AI 답변이 각각 돌리는 법을 얼마나 말하나.
//   gapOf(): 비교 숫자를 모은다. AI 쪽 숫자는 모두 GenRank API 응답(data.answers)에서 센 것이다.
//   gapView(): 첫 화면과 /found/의 비교표. 판정 결과 JSON의 findings도 같은 숫자를 쓴다.
const pct = (x, of) => (of ? Math.round((x / of) * 100) : 0);

// 용기째 돌리면 안 되는 제품이 하나라도 나온 답변 수. 센 때의 목록과 지금 목록이 같을 때만 쓴다.
export function warnHit(answers, noNames) {
  const w = answers?.warn;
  return w?.names && w.names.join() === noNames.join() ? w : null;
}

export function gapOf(data, { sample, noNames = [] } = {}) {
  const a = data.answers, said = data.products.filter((p) => p.src && p.verdict !== 'check').length;
  const qs = Object.values(a?.byQuestion || {}).filter((q) => q.n), hit = a ? warnHit(a, noNames) : null;
  return {
    week: data.week,
    label: { said, of: data.products.length, pct: pct(said, data.products.length) },
    report: sample ? { said: sample.use, of: sample.rows, pct: pct(sample.use, sample.rows), date: sample.date } : null,
    ai: a ? { said: a.cup, of: a.n, pct: pct(a.cup, a.n), watt: a.watt, questions: qs.length, silent: qs.filter((q) => !q.cup).length, risky: hit?.n ?? null, riskyPct: hit ? pct(hit.n, a.n) : null, riskyCup: hit?.cup ?? null } : null,
  };
}

const row = (cls, name, note, x) => `<tr${cls ? ` class="${cls}"` : ''}><th>${name}<small>${note}</small></th><td><b>${x.pct}%</b><small>${x.said} / ${x.of}</small><span class="meter" style="--p:${x.pct / 100}"></span></td></tr>`;
export function gapView(g) {
  if (!g.ai) return '';
  return `<h2>같은 간편식인데, 돌리는 법을 말해 준 곳은 포장뿐이에요</h2><table class="gap"><thead><tr><th>어디서 봤나</th><td>돌리는 법을 말한 비율</td></tr></thead><tbody>${row('', '제품 포장 표기', `제조사, 직접 찾은 제품 ${g.label.of}개`, g.label)}${g.report ? row('', '업체 신고 자료', `식품안전나라, 무작위 ${g.report.of}개`, g.report) : ''}${row('ai', 'AI 답변', `GenRank 질문 ${g.ai.questions}개, 측정 주 ${g.week}`, g.ai)}</tbody></table>${g.ai.risky ? `<p class="lead">AI 답변 <span data-count="${g.ai.of}">${g.ai.of}</span>개 중 <b><span data-count="${g.ai.risky}">${g.ai.risky}</span>개(${g.ai.riskyPct}%)</b>는 용기째 돌리면 안 되는 제품을 추천했어요. 그중 용기를 말해 준 답변은 <b>${g.ai.riskyCup}개</b>예요.</p>` : ''}<p class="src">AI 쪽 숫자는 GenRank API 답변에서, 포장 쪽은 제조사 표기에서, 신고 쪽은 식품안전나라 I1250에서 셌어요. 몇 W인지 말한 AI 답변은 ${g.ai.watt}개예요.</p>`;
}
