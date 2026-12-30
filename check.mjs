// 시험: GenRank 상위 간편식 30개를 식품안전나라 품목제조보고(I1250)에서 찾아 포장재질과 용법이 얼마나 채워져 있는지 센다.
// 실행: GitHub Actions의 "포장재질 시험" 또는  FOODSAFETY_KEY=... node check.mjs
import { appendFile, writeFile } from 'node:fs/promises';

const KEY = process.env.FOODSAFETY_KEY?.trim();
const BASES = process.env.FOODSAFETY_BASE ? [process.env.FOODSAFETY_BASE] : ['https://openapi.foodsafetykorea.go.kr', 'http://openapi.foodsafetykorea.go.kr'];
const NAMES = ['신라면', '신라면큰사발', '신라면컵', '신라면블랙', '신라면더레드', '신라면건면', '신라면툼바', '불닭볶음면', '까르보불닭볶음면', '햇반', '컵반', '오뚜기밥', '오뚜기컵밥', '틈새라면', '짜파게티', '짜파게티큰사발', '너구리', '너구리컵', '컵누들', '컵누들매콤한맛', '열라면', '진라면매운맛', '진라면순한맛', '비비고왕교자', '누들핏', '설렁탕', '구운주먹밥', '3분카레', '참깨라면', '육개장사발면'];
const hide = (s) => (KEY ? String(s).replaceAll(KEY, '***').replaceAll(encodeURIComponent(KEY), '***') : String(s));
const flat = (s) => String(s ?? '').replace(/\s/g, '');
const filled = (s) => { const v = String(s ?? '').trim(); return v && !/^(-|\.|없음|해당없음|null)$/i.test(v) ? v : ''; };

let base;
async function call(name) {
  let last;
  for (const b of base ? [base] : BASES) {
    try {
      const res = await fetch(`${b}/api/${encodeURIComponent(KEY)}/I1250/json/1/50/PRDLST_NM=${encodeURIComponent(name)}`, { signal: AbortSignal.timeout(20000) });
      const text = await res.text(); let body;
      try { body = JSON.parse(text); } catch { throw new Error(`JSON이 아닌 응답 (HTTP ${res.status}) ${text.replace(/<[^>]+>|\s+/g, ' ').trim().slice(0, 80)}`); }
      base = b; const box = body.I1250 ?? body, code = box.RESULT?.CODE ?? '';
      if (code === 'INFO-200') return [];
      if (code !== 'INFO-000') throw Object.assign(new Error(`${code} ${box.RESULT?.MSG ?? '알 수 없는 응답'}`), { stop: /INFO-(100|300|400)/.test(code) });
      return box.row ?? [];
    } catch (e) { last = e; if (base) break; }
  }
  throw last;
}

async function main() {
  if (!KEY) throw new Error('FOODSAFETY_KEY가 없어요. 저장소 Settings > Secrets and variables > Actions에 넣어 주세요.');
  const rows = [], sample = [];
  for (const name of NAMES) {
    try {
      const all = await call(name), hit = all.filter((r) => flat(r.PRDLST_NM).includes(flat(name)));
      const pack = hit.filter((r) => filled(r.FRMLC_MTRQLT)), use = hit.filter((r) => filled(r.USAGE)), wave = hit.filter((r) => /전자\s*레인지|전자렌지/.test(`${r.USAGE}${r.PRPOS}`));
      rows.push({ name, all: all.length, hit: hit.length, pack: pack.length, use: use.length, wave: wave.length, ex: filled(pack[0]?.FRMLC_MTRQLT) });
      sample.push(...hit.slice(0, 5).map((r) => ({ query: name, PRDLST_NM: r.PRDLST_NM, BSSH_NM: r.BSSH_NM, PRDLST_DCNM: r.PRDLST_DCNM, PRODUCTION: r.PRODUCTION, FRMLC_MTRQLT: r.FRMLC_MTRQLT, USAGE: r.USAGE, PRPOS: r.PRPOS, DISPOS: r.DISPOS, LAST_UPDT_DTM: r.LAST_UPDT_DTM })));
    } catch (e) { if (e.stop) throw e; rows.push({ name, error: hide(e.cause?.code ?? e.message) }); if (rows.length === 3 && rows.every((r) => r.error)) throw new Error(`처음 3개가 모두 실패했어요. ${rows[0].error}`); }
    await new Promise((r) => setTimeout(r, Number(process.env.GAP ?? 400)));
  }
  const got = rows.filter((r) => r.pack).length, failed = rows.filter((r) => r.error).length, ignored = rows.filter((r) => r.all && !r.hit).length;
  const cell = (s) => String(s ?? '').replace(/[|\n]/g, ' ').slice(0, 60);
  const lines = [`# 포장재질이 나온 제품: ${NAMES.length}개 중 ${got}개`, '', got >= 20 ? '**20개 이상이에요. 이 API로 만들 수 있어요.**' : '**20개가 안 돼요. 제조사와 판매처 표기로 채워야 해요.**', '',
    `찾은 제품 ${rows.filter((r) => r.hit).length}개, 용법 있음 ${rows.filter((r) => r.use).length}개, 용법에 전자레인지 언급 ${rows.filter((r) => r.wave).length}개, 호출 실패 ${failed}개`,
    ...(ignored > NAMES.length / 2 ? ['', '주의: 이름과 상관없는 제품이 많이 왔어요. 제품명 검색이 안 먹히는 API일 수 있어요.'] : []), '',
    '| 찾은 이름 | 검색됨 | 포장재질 | 용법 | 전자레인지 언급 | 포장재질 예 |', '|---|---|---|---|---|---|',
    ...rows.map((r) => (r.error ? `| ${r.name} | 실패: ${cell(r.error)} | | | | |` : `| ${r.name} | ${r.hit} | ${r.pack} | ${r.use} | ${r.wave} | ${cell(r.ex)} |`))];
  await report(lines.join('\n')); await writeFile('packaging-sample.json', hide(JSON.stringify(sample, null, 1)));
}
async function report(text) { console.log(hide(text)); if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, `${hide(text)}\n`); }
main().catch(async (e) => { await report(`# 시험이 멈췄어요\n\n${e.message}`); process.exitCode = 1; });
