// 한국 회사의 주식 수를 분기끼리 견줄 수 있게 맞춘다.
// 1분기와 3분기 보고서에는 주식 수가 없는 회사가 많고, 야후는 분기에 따라 우선주를 넣기도 빼기도 한다
import {days} from './yahoo.js';

const near = (a, b, p) => Math.abs(a - b) <= b * p;
/* rows의 sh를 고친다. 다른 날의 보고서 숫자를 쓴 줄에는 그 날짜를 shAt에 적는다. book.sh는 [보통주, 우선주까지 더한 수] */
export const even = (rows, book, splits = []) => {
  const lines = (book.sh ?? []).map(({v, f}) => book.d.map((date, i) => ({date, v: v[i] && splits.filter((s) => s.date > f[i]).reduce((n, s) => n * s.by, v[i])})).filter((x) => x.v));
  const same = (l, d) => l.find((x) => days(x.date, d) <= 20), last = (l, d) => same(l, d) ?? l.findLast((x) => x.date < d && days(x.date, d) <= 200), next = (l, d) => l.find((x) => x.date > d);
  // 야후와 한 번이라도 맞는 쪽을 쓴다. 우선주까지 더한 수가 먼저다
  const line = [...lines].reverse().find((l) => rows.some((c) => c.sh && same(l, c.date) && near(c.sh, same(l, c.date).v, .015))); if (!line) return;
  const [common] = lines, all = line !== common;
  for (const c of rows) {
    // 공시 자료보다 앞선 연간 숫자는 다음 보고서와 견준다. 빈칸을 채우지는 않는다
    const by = last(line, c.date) || !c.sh ? last : (l, d) => l.find((x) => x.date > d && days(x.date, d) <= 200), x = by(line, c.date), only = by(common, c.date); if (!x) continue;
    if (c.sh ? !all || near(c.sh, x.v, .015) || !only || !near(c.sh, only.v, .015) : x !== same(line, c.date) && next(line, c.date) && !near(next(line, c.date).v, x.v, .05)) continue;
    c.sh = x.v; if (x !== same(line, c.date)) c.shAt = x.date;
  }
};
