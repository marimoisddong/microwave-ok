// 그림: 전자레인지 안 회전판과 그 위의 용기. 모두 SVG 선과 면으로 직접 그린다.
const INK = '#14110b', PAPER = '#fff6e3', CHILI = '#e2580c';

export function shapeOf(name) {
  if (/봉지|만두|왕교자/.test(name)) return 'bag';
  if (/주먹밥/.test(name)) return 'rice';
  if (/카레|설렁탕|소스/.test(name)) return 'pouch';
  if (/햇반(?! 컵반)|오뚜기밥|도시락|온더고/.test(name)) return 'tray';
  return 'cup';
}

// 옆면 무늬를 옆으로 흘려서 용기가 돌아가는 것처럼 보이게 한다.
const band = (y, h) => `<path d="M0 ${y}h200v${h}H0z" fill="${INK}"/><g class="spin">${[0, 1, 2, 3, 4, 5].map((i) => `<g transform="translate(${i * 60 - 60} ${y})"><path d="M6 ${h - 8} 18 8l12 ${h - 16} 12-${h - 16} 12 ${h - 16}" fill="none" stroke="${PAPER}" stroke-width="5" stroke-linejoin="round"/></g>`).join('')}</g>`;

const BODY = {
  cup: { d: 'M46 58h108l-14 92q-40 13-80 0z', art: `${band(84, 38)}<path d="M40 130h120v7H40z" fill="${CHILI}"/>`, top: `<ellipse cx="100" cy="58" rx="56" ry="11" fill="${PAPER}" stroke="${INK}" stroke-width="4"/><ellipse cx="100" cy="59" rx="45" ry="7" fill="${CHILI}"/><path d="M72 58q10-6 20 0t20 0 18 0" fill="none" stroke="${PAPER}" stroke-width="3.5" stroke-linecap="round"/><path d="M146 52q22-26 8-42-22 4-34 34z" fill="${PAPER}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>` },
  tray: { d: 'M32 100h136l-16 48q-52 14-104 0z', art: band(114, 24), top: `<ellipse cx="100" cy="100" rx="72" ry="16" fill="${PAPER}" stroke="${INK}" stroke-width="4"/><path d="M44 98q12-8 24-3t22-4 22 2 24-1 20 7q-56 15-112-1z" fill="#fff"/><path d="M118 86q30-26 52-14-2 16-14 26z" fill="${CHILI}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>` },
  bag: { d: 'M46 34h108q-7 58 4 118H42q11-60 4-118z', art: `<path d="M36 70h128v46H36z" fill="${CHILI}"/><path d="M60 104q10-24 20 0t20 0 20 0 20-12" fill="none" stroke="${PAPER}" stroke-width="6" stroke-linecap="round"/><path d="M40 44h120M40 142h120" stroke="${INK}" stroke-width="3" stroke-dasharray="3 5"/>`, top: '' },
  pouch: { d: 'M54 24h92l10 122q-56 16-112 0z', art: `<path d="M40 62h122v52H40z" fill="${INK}"/><circle cx="100" cy="88" r="17" fill="${CHILI}"/><path d="M48 38h104" stroke="${INK}" stroke-width="3" stroke-dasharray="3 5"/>`, top: `<path d="M58 40l-10 2 9 6z" fill="${INK}"/>` },
  rice: { d: 'M100 40q15 0 24 17l38 66q12 27-18 29H56q-30-2-18-29l38-66q9-17 24-17z', art: `<path d="M74 108h52v50H74z" fill="${INK}"/><path d="M60 92l12-9M130 88l10 8M94 66l12-6" stroke="${CHILI}" stroke-width="5" stroke-linecap="round"/>`, top: '' },
};

let uid = 0;
export function food(shape, table = true) {
  const { d, art, top } = BODY[shape], id = `body${++uid}`;
  const plate = `<ellipse cx="100" cy="158" rx="94" ry="21" class="plate"/><ellipse cx="100" cy="158" rx="80" ry="16" class="ticks" pathLength="120"/>`;
  const steam = '<g class="steam"><path d="M76 40q-9-10 0-20t0-20"/><path d="M100 34q-9-10 0-20t0-20"/><path d="M122 40q-9-10 0-20t0-20"/></g>';
  return `<svg class="food ${shape}" viewBox="${table ? '0 -14 200 196' : '24 -2 152 164'}" aria-hidden="true">${table ? plate : ''}<clipPath id="${id}"><path d="${d}"/></clipPath><g class="item"><path d="${d}" fill="${PAPER}"/><g clip-path="url(#${id})">${art}</g><path d="${d}" fill="none" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>${top}</g>${table ? steam : ''}</svg>`;
}

// AI 답변 하나를 점 하나로 그린다. 앞에서부터 lit개를 켠다(순서에는 뜻이 없다).
export const dots = (n, lit) => `<div class="dots" role="img" aria-label="${n}개 중 ${lit}개">${Array.from({ length: n }, (_, i) => `<i${i < lit ? ' class="lit"' : ''} style="--i:${i}"></i>`).join('')}</div>`;
