// 야후는 분기를 최근 다섯 개만 준다. 그 앞은 SEC 공시로 만들어 둔 books/<티커>.json으로 잇는다
import {close, days} from './yahoo.js';

const SINCE = '2023-01-01';                                          // 2024년의 증가율을 내려면 한 해 앞이 있어야 한다
/* book: {d: 분기 말, 항목: [후보, ...]}. 후보는 d와 같은 순서의 천 단위 숫자다. 주식 수는 {v: 숫자, f: 공시일}이다.
   같은 이름이라도 야후와 뜻이 다를 수 있어, 겹치는 분기에서 야후와 가장 잘 맞는 후보만 쓰고 맞는 것이 없으면 비워 둔다 */
const pick = (lines, dates, q, key, near) => {
  let best = null, most = 0;
  for (const v of lines) {
    let same = 0, both = 0;
    dates.forEach((d, i) => { const y = q.find((c) => days(c.date, d) <= 20)?.[key]; if (y == null || v[i] == null) return; both++; if (near(y, v[i])) same++; });
    if (both >= 2 && same / both >= 0.75 && same > most) { best = v; most = same; }
  }
  return best;
};
export const older = (q, book, splits = []) => {
  const last = q.at(-1); if (!last || !book) return q;
  const got = {}, {d: dates, sh = [], tsy = [], kr, kept = [], ...rest} = book, at = (v, i) => v == null ? null : v * 1000;
  for (const [k, lines] of Object.entries(rest)) got[k] = pick(lines.map((l) => l.map(at)), dates, q, k, close);
  // 공시한 뒤에 액면분할이 있었으면 지금 주식 수로 고친다
  const now = ({v, f}) => v.map((x, i) => x == null ? null : splits.filter((s) => s.date > f[i]).reduce((n, s) => n * s.by, x));
  // 종류가 둘 이상인 주식은 SEC 자료에 합계가 없어, 석 달 평균 주식 수(5% 안쪽)로 대신한다
  const within = (p) => (a, b) => Math.abs(a - b) <= a * p, n = sh.map(now);
  got.sh = pick(n, dates, q, 'sh', within(0.015)) ?? pick(n, dates, q, 'sh', within(0.05)); got.tsy = pick(tsy.map(now), dates, q, 'tsy', within(0.015));
  // 야후처럼 분기 말을 그 달의 마지막 날로 적는다. 6월 27일이나 8월 2일에 끝나는 분기도 있다
  const end = (d) => { const t = new Date(d), last = (m) => new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + m, 0)).toISOString().slice(0, 10); return t.getUTCDate() <= 14 ? last(0) : last(1); };
  const none = Object.fromEntries(Object.keys(last).map((k) => [k, null]));
  // kept: 야후에서 받아 보관해 둔 분기. 야후가 지운 뒤에도 남기고, 공시에 없는 감가상각비 같은 항목도 채운다
  const every = [...dates.map((date, i) => ({date, i})), ...kept.filter((y) => !dates.some((d) => days(d, y.date) <= 20)).map(({date}) => ({date, i: -1}))];
  const add = every.filter((x) => x.date >= SINCE && x.date < last.date && days(x.date, last.date) > 45).sort((a, b) => a.date < b.date ? 1 : -1).map(({date, i}) => {
    const c = {...none, date: end(date), ...Object.fromEntries(Object.entries(got).filter(([, v]) => v).map(([k, v]) => [k, v[i] ?? null]))};
    const y = kept.find((x) => days(x.date, date) <= 20), split = (v) => v == null ? null : splits.filter((s) => s.date > y.at).reduce((n, s) => n * s.by, v);
    if (y) for (const k of Object.keys(none)) if (k !== 'date') c[k] = k === 'sh' || k === 'tsy' ? c[k] ?? split(y[k]) : y[k] ?? c[k];
    // 최근 분기에는 있는데 이 분기에 없는 이자. 0으로 치면 이익이 달라 보여서, 셈에 쓰지 않게 적어 둔다
    if (kr) c.lack = ['nii', 'int'].filter((k) => c[k] == null && q.some((x) => x[k] != null));
    if (c.gp != null) { c.opex ??= c.opinc != null ? c.gp - c.opinc : null; c.opinc ??= c.opex != null ? c.gp - c.opex : null; }
    if (c.ocf != null && c.capex != null) c.fcf = c.ocf + c.capex;
    if (c.tax != null && c.pre > 0) c.rate = Math.min(1, Math.max(0, c.tax / c.pre));
    delete c.tax; return c;
  });
  return [...q, ...add];
};
