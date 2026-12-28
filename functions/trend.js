// PSR이 그 회사의 평소보다 낮은지 높은지: 주마다 한 점씩, 주가 × 주식 수 ÷ 최근 네 분기 매출
import {days} from './yahoo.js';

const LATE = 45, WEEKS = 52;                                         // 실적은 분기 말 45일쯤 뒤에 알려진다. 한 해가 안 되면 평소라 할 것이 없다
const has = (v) => typeof v === 'number' && Number.isFinite(v), part = (a, b) => has(a) && b > 0 ? a / b * 100 : null;
export const trend = (q, chart) => {
  if (!chart) return null;
  // i번째 분기까지 네 분기의 합. 하나라도 없거나 날짜가 이어지지 않으면 비운다
  const sum = (i, k) => { const g = q.slice(i, i + 4); return g.length === 4 && g.every((c) => has(c[k])) && Math.abs(days(g[0].date, g[3].date) - 274) <= 25 ? g.reduce((s, c) => s + c[k], 0) : null; };
  const base = q.map((c, i) => ({date: c.date, sh: c.sh, rev: sum(i, 'rev')})), d = [], v = [], last = chart.days.length - 1;
  for (let i = last; i >= 0; i -= 5) {
    const day = chart.days[i], p = chart.close[i] ?? chart.close[i - 1], c = i === last ? base[0] : base.find((x) => x.date < day && days(x.date, day) >= LATE);
    if (has(p) && c?.sh && c.rev > 0 && days(c.date, day) <= 200) { d.unshift(day); v.unshift(Number((p * c.sh / c.rev).toPrecision(4))); }
  }
  if (v.length < WEEKS || d.at(-1) !== chart.days[last]) return null;
  const line = [...v].sort((a, b) => a - b), at = (f) => line[Math.round(f * (line.length - 1))], now = v.at(-1);
  const rev = [0, 4].map((i) => sum(i, 'rev')), op = [0, 4].map((i) => part(sum(i, 'opinc'), rev[i / 4])), net = [0, 4].map((i) => part(sum(i, 'ni'), rev[i / 4])), up = (a, b) => has(a) && b > 0 ? (a / b - 1) * 100 : null;
  // 순이익은 투자 평가이익이나 세금에 흔들려서 본업은 영업이익률로 본다. 1년 전과 견줄 수 없는 곳(은행 등)만 순이익률로 본다
  const by = op.every(has) ? 'op' : 'ni', [margin, marginOld] = by === 'op' ? op : net;
  // 분기마다 작년 같은 분기와 견준 매출 성장률과 최근 1년의 이익률. 그 숫자가 알려진 날에 놓아 PSR과 날짜를 맞춘다
  const yoy = (c) => up(c.rev, q.find((x) => x.date < c.date && Math.abs(days(x.date, c.date) - 365) <= 20)?.rev);
  const biz = q.map((c, i) => { const known = new Date(Date.parse(c.date) + LATE * 864e5).toISOString().slice(0, 10), r = sum(i, 'rev'); return {d: known > d.at(-1) ? d.at(-1) : known, q: c.date, g: yoy(c), m: part(sum(i, by === 'op' ? 'opinc' : 'ni'), r)}; }).filter((x) => x.d >= d[0] && (has(x.g) || has(x.m))).reverse();
  return {by, biz, d, v, now, lo: at(.25), hi: at(.75), rank: Math.round(line.filter((x) => x < now).length / line.length * 100), grow: yoy(q[0]), margin, marginOld, net: net[0], netOld: net[1]};
};
