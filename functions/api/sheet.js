// 종목 하나의 재무 자료: 야후 파이낸스의 분기, 연간, 최근 1년 숫자와 지금 주가
import {ask, days, get, json, read} from '../yahoo.js';
import {even} from '../shares.js'; import {older} from '../older.js';
import {report, trades} from '../insider.js';
import {trend, weekly} from '../trend.js';
import {SITE} from '../site.js';

const HOST = 'https://query1.finance.yahoo.com/';
// 시가총액과 PER은 야후가 준 쿠키와 짧은 표(crumb)가 있어야 받는다. 서버가 살아 있는 동안 다시 쓴다
let pass = null;
const enter = async () => {
  const Cookie = (await get('https://fc.yahoo.com/')).headers.getSetCookie().map((c) => c.split(';')[0]).join('; '), r = await get(HOST + 'v1/test/getcrumb', {Cookie});
  if (!r.ok) throw new Error('crumb ' + r.status);
  return {Cookie, crumb: await r.text()};
};
const quote = async (symbol, again = true) => {
  try {
    const {Cookie, crumb} = pass ??= await enter();
    const x = (await json(HOST + 'v7/finance/quote?' + new URLSearchParams({symbols: symbol, crumb}), {Cookie})).quoteResponse.result[0];
    return {name: x.longName ?? x.shortName, price: x.regularMarketPrice, unit: x.currency, cap: x.marketCap ?? null, per: x.trailingPE ?? null};
  } catch (e) {
    pass = null;
    if (again && e.status === 401) return quote(symbol, false);
    const m = (await json(HOST + `v8/finance/chart/${symbol}?range=1d&interval=1d`)).chart.result[0].meta;
    return {name: m.longName ?? m.shortName, price: m.regularMarketPrice, unit: m.currency};
  }
};
// 기관투자자가 가진 비율과 곳 수, 애널리스트 평균 목표주가, 다음 실적 발표일, 내부자 매매. 지금 값만 있고 지난 분기 값은 야후에 없다
const owners = async (symbol, again = true) => {
  try {
    const {Cookie, crumb} = pass ??= await enter();
    const x = (await json(HOST + `v10/finance/quoteSummary/${symbol}?` + new URLSearchParams({modules: 'majorHoldersBreakdown,financialData,calendarEvents,insiderTransactions', crumb}), {Cookie})).quoteSummary.result[0], h = x.majorHoldersBreakdown;
    return {inst: h?.institutionsPercentHeld?.raw ?? null, insts: h?.institutionsCount?.raw ?? null, target: x.financialData?.targetMeanPrice?.raw ?? null, report: report(x.calendarEvents?.earnings), insider: trades(x.insiderTransactions?.transactions)};
  } catch (e) { if (!again || e.status !== 401) throw e; pass = null; return owners(symbol, false); }
};
// 다섯 해 종가와 액면분할. 기간 말 시가총액을 셈하고 옛 주식 수를 고치는 데 쓴다
const past = async (symbol) => {
  const r = (await json(HOST + `v8/finance/chart/${symbol}?range=5y&interval=1d&events=split`)).chart.result[0], on = (t) => new Date((t + (r.meta.gmtoffset ?? 0)) * 1000).toISOString().slice(0, 10), p = r.indicators.quote[0].close;
  return {days: r.timestamp.map(on), close: p, splits: Object.values(r.events?.splits ?? {}).map((s) => ({date: on(s.date), by: s.numerator / s.denominator}))};
};
const closeOn = ({days: d, close: p}, date) => { let i = d.length - 1; while (i >= 0 && (d[i] > date || p[i] == null)) i--; return i >= 0 && days(d[i], date) <= 10 ? p[i] : null; };
const kind = async (symbol) => (await json(HOST + 'v1/finance/search?' + new URLSearchParams({q: symbol, quotesCount: 3, newsCount: 0}))).quotes.find((x) => x.symbol === symbol)?.sector;
// 지난 분기는 매주 쌓는 자료에 있고 회원만 읽는다. 물어본 사람의 로그인 표로 꺼낸다
const stored = async (symbol, Authorization) => (await json(SITE.url + '/rest/v1/datasets?' + new URLSearchParams({select: 'rows', id: 'eq.book_' + symbol}), {apikey: SITE.key, Authorization}))[0]?.rows ?? null;
const books = async (symbol) => read(await json(ask(symbol)).catch(() => json(ask(symbol, 'query2'))));

export const onRequestGet = async ({request, env}) => {
  const symbol = (new URL(request.url).searchParams.get('symbol') ?? '').trim().toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9.-]{0,14}$/.test(symbol)) return new Response(null, {status: 400});
  const soft = (p) => p.catch((e) => { console.error(symbol, e.message); });
  try {
    // 쌓아 둔 자료가 없거나 받지 못하면 2026년 12월에 만들어 둔 파일을 쓴다
    const file = new URL(`/books/${symbol}.json`, request.url), book = soft(stored(symbol, request.headers.get('Authorization') ?? '')).then((x) => x ?? (env?.ASSETS ? env.ASSETS.fetch(file) : fetch(file)).then((r) => r.ok && r.headers.get('Content-Type')?.includes('json') ? r.json() : null));
    const [b, now = {}, sector = null, held = {}, chart, sec] = await Promise.all([books(symbol), soft(quote(symbol)), soft(kind(symbol)), soft(owners(symbol)), soft(past(symbol)), soft(book)]);
    if (!b) return new Response(null, {status: 404});
    // 야후가 시가총액이나 PER을 안 주면 재무제표로 셈한다. 통화가 다른 해외 상장 주식과 적자 회사는 비워 둔다
    const sh = b.q.find((c) => c.sh)?.sh ?? b.y.find((c) => c.sh)?.sh, own = now.unit === b.currency, year = (b.ttm ?? b.y[0])?.ni;
    const cap = now.cap ?? (own && sh ? now.price * sh : null), per = now.per ?? (own && cap && year > 0 ? cap / year : null);
    if (sec && b.currency === (sec.kr ? 'KRW' : 'USD')) b.q = older(b.q, sec, chart?.splits);
    // 분기 자료에 주식 수가 없어도 같은 날 끝난 연간 자료에 있으면 그 값을 쓴다
    for (const c of b.q) c.sh ??= b.y.find((x) => x.date === c.date)?.sh ?? null;
    if (sec?.kr) even([b.ttm, ...b.q, ...b.y].filter((c) => c?.date), sec, chart?.splits);
    if (own && chart) for (const c of [...b.q, ...b.y]) { const p = closeOn(chart, c.date), n = c.sh ?? null; c.cap = p && n ? p * n : null; }
    if (b.ttm) b.ttm.cap = own ? cap : null;                        // 주가와 재무제표의 통화가 다르면 나눌 수 없다
    const line = own ? trend(b.q, chart) : null;
    return Response.json({symbol, name: now.name ?? symbol, sector, price: now.price ?? null, unit: now.unit ?? null, cap, per, ...held, ...b, trend: line, prices: weekly(chart)}, {headers: {'Cache-Control': 'private, max-age=600'}});
  } catch (e) { console.error(symbol, e); return new Response(null, {status: 502}); }
};
