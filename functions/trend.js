// PSR이 그 회사의 평소보다 낮은지 높은지: 주마다 한 점씩, 주가 × 주식 수 ÷ 최근 네 분기 매출
import {days} from './yahoo.js';

const LATE = 45, WEEKS = 52;                                         // 실적은 분기 말 45일쯤 뒤에 알려진다. 한 해가 안 되면 평소라 할 것이 없다
const has = (v) => typeof v === 'number' && Number.isFinite(v);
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
  return {d, v, now, lo: at(.25), hi: at(.75), rank: Math.round(line.filter((x) => x < now).length / line.length * 100)};
};
// 그래프에 그릴 주가: 주마다 한 점
export const weekly = (chart) => {
  if (!chart) return null;
  const d = [], v = [];
  for (let i = chart.days.length - 1; i >= 0; i -= 5) { const p = chart.close[i] ?? chart.close[i - 1]; if (has(p)) { d.unshift(chart.days[i]); v.unshift(Number(p.toPrecision(6))); } }
  return v.length > 1 ? {d, v} : null;
};
