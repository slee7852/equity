// 야후 파이낸스에서 받은 재무 자료를 기간별 숫자로 정리한다. 돈은 원 단위, 비용과 연구개발비는 양수, 나간 현금은 음수다

/* 항목마다 먼저 쓸 이름과 대신 쓸 이름. 야후가 항목 이름을 새 기호로 바꾸는 중이라,
   최신 분기는 새 이름에만 있고 지난 분기는 옛 이름에만 있는 회사가 섞여 있다 */
const ITEMS = {
  rev: [['EQT07'], 'TotalRevenue', 'OperatingRevenue'], gp: ['GrossProfit', ['EQ46Q']], opex: ['OperatingExpense', ['-EQNIG']], rd: ['ResearchAndDevelopment', ['-EQWH1']],
  pre: ['PretaxIncome', ['EQHE5']], ni: ['NetIncomeCommonStockholders', ['EQUVT']], nii: ['NetInterestIncome', ['EQSX8']], dep: ['ReconciledDepreciation', ['EQV3R']],
  fcf: ['FreeCashFlow', ['EQ9RO', '-EQUZ0']], bb: ['RepurchaseOfCapitalStock', ['EQB2X']], capex: ['CapitalExpenditure', ['-EQUZ0']], icf: ['InvestingCashFlow', ['EQ1HW']],
  eq: ['CommonStockEquity', ['EQTCA', '-EQ5U6']], wc: ['WorkingCapital', ['EQZSD']], ic: ['InvestedCapital', ['EQTCA', '-EQ5U6', 'EQRIO', '-EQWRT', '-EQJFL']],
  re: ['RetainedEarnings', ['EQ20R']], sh: [['EQIZJ'], 'OrdinarySharesNumber'], tsy: ['TreasurySharesNumber', ['EQYA3']], pref: ['PreferredSharesNumber', ['EQYZ2']],
  opinc: ['OperatingIncome', ['EQIEA']], ocf: ['OperatingCashFlow', ['EQ9RO']], int: ['InterestExpense', ['-EQC28']], tax: ['TaxProvision', ['-EQYDI']], rate: ['TaxRateForCalcs', ['EQBM5']],
  tc: ['TotalCapitalization', ['EQTCA', 'EQW4W']], cash: ['CashCashEquivalentsAndShortTermInvestments', ['EQCAM'], 'CashAndCashEquivalents', ['EQWXW']],
};
const BANK = 'InterestIncomeAfterProvisionForLoanLoss';
const HELD = ['eq', 'wc', 'ic', 're', 'sh', 'tsy', 'pref', 'tc', 'cash'];             // 재무상태: 그날의 잔액
const SPANS = {q: ['quarterly', '_3M'], y: ['annual', '_12M'], t: ['trailing', '_TTM']};
const bare = (c) => c.replace('-', '');
const typesOf = ([old, now], keys) => keys.flatMap((k) => ITEMS[k].flatMap((n) => typeof n === 'string' ? old + n : n.map((c) => bare(c) + now)));

// 야후는 브라우저가 아닌 요청을 막는다. 8초 안에 답이 없으면 그만둔다
export const get = (url, headers = {}) => fetch(url, {headers: {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36', ...headers}, redirect: 'manual', signal: AbortSignal.timeout(8000)});
export const json = async (url, headers) => { const r = await get(url, headers); if (!r.ok) throw Object.assign(new Error(new URL(url).hostname + ' ' + r.status), {status: r.status}); return r.json(); };

export const ask = (symbol, host = 'query1') => {
  const flows = Object.keys(ITEMS).filter((k) => !HELD.includes(k)), types = new Set([...typesOf(SPANS.q, Object.keys(ITEMS)), ...typesOf(SPANS.y, Object.keys(ITEMS)), ...typesOf(SPANS.t, flows), ...Object.values(SPANS).map(([old]) => old + BANK)]);
  return `https://${host}.finance.yahoo.com/ws/fundamentals-timeseries/v1/finance/timeseries/${encodeURIComponent(symbol)}?` + new URLSearchParams({symbol, type: [...types].join(','), period1: '493590046', period2: Math.floor(Date.now() / 1000)});
};

export const days = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5;
export const close = (a, b) => Math.abs(a - b) <= Math.max(Math.abs(a) < 1 ? 0.005 : 1000, Math.abs(a) * 0.005);

export const read = (json) => {
  const raw = {}; let currency = null;
  for (const r of json?.timeseries?.result ?? []) {
    const name = r.meta.type[0], got = {};
    for (const x of r[name] ?? []) { const v = (x?.restatedValue ?? x?.reportedValue)?.raw; if (typeof v !== 'number') continue; got[x.asOfDate] = v; if (x.currencyCode) currency ??= x.currencyCode; }
    raw[name] = got;
  }
  // 이름 하나를 날짜별 숫자로. 새 이름은 더하고 빼서 옛 항목과 같은 뜻으로 맞춘다. 첫 기호가 없는 날은 비운다
  const line = ([old, now], n, k) => {
    if (typeof n === 'string') return raw[old + n] ?? {};
    const parts = n.map((c) => [raw[bare(c) + now] ?? {}, c[0] === '-' ? -1 : 1]);
    // 잔액은 없으면 0(빚이나 우선주가 없는 회사)이고, 흐름은 다른 날에 있는데 그날만 없으면 아직 안 나온 것이라 비운다
    const ready = (d) => HELD.includes(k) || parts.every(([v]) => d in v || !Object.keys(v).length);
    return Object.fromEntries(Object.keys(parts[0][0]).filter(ready).map((d) => [d, parts.reduce((s, [v, sign]) => s + (v[d] ?? 0) * sign, 0)]));
  };
  // 앞 이름에 없는 날만 뒤 이름으로 채운다. 겹치는 날의 절반 넘게 값이 다르면 뜻이 다른 항목이라 쓰지 않는다
  const merge = (span, k, names) => names.map((n) => line(span, n, k)).reduce((a, b) => {
    const both = Object.keys(b).filter((d) => d in a);
    return both.filter((d) => close(a[d], b[d])).length * 2 < both.length ? a : {...b, ...a};
  }, {});
  const bank = Object.keys(raw['quarterly' + BANK] ?? {}).length + Object.keys(raw['annual' + BANK] ?? {}).length > 0;
  const lines = (span) => Object.fromEntries(Object.entries(ITEMS).map(([k, names]) => [k, merge(span, k, k === 'nii' && bank ? [BANK] : names)]));
  const table = (span, most) => {
    const all = lines(span), dates = [...new Set(Object.values(all).flatMap(Object.keys))].sort().reverse(), cols = [];
    // 옛 이름과 새 이름의 날짜가 며칠 어긋나는 회사가 있어, 45일 안의 날짜는 한 열로 본다
    for (const d of dates) { const c = cols.at(-1); if (c && days(c[0], d) <= 45) c.push(d); else cols.push([d]); }
    return cols.slice(0, most).map((c) => ({date: c[0], ...Object.fromEntries(Object.entries(all).map(([k, v]) => { const d = c.find((x) => x in v); return [k, d ? v[d] : null]; }))}));
  };
  const q = table(SPANS.q, 5), y = table(SPANS.y, 4);
  if (!q.length && !y.length) return null;
  const flow = lines(SPANS.t), date = Object.values(flow).flatMap(Object.keys).sort().at(-1), same = q.find((c) => date && days(c.date, date) <= 45);
  const ttm = !date || (y[0] && date <= y[0].date) ? null : {date, ...Object.fromEntries(Object.entries(flow).map(([k, v]) => [k, HELD.includes(k) ? same?.[k] ?? null : v[date] ?? null]))};
  return {currency, bank, q, y, ttm};
};
