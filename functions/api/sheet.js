// 종목 하나의 재무 자료: 야후 파이낸스의 분기, 연간, 최근 1년 숫자와 지금 주가
import {ask, get, json, read} from '../yahoo.js';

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
const kind = async (symbol) => (await json(HOST + 'v1/finance/search?' + new URLSearchParams({q: symbol, quotesCount: 3, newsCount: 0}))).quotes.find((x) => x.symbol === symbol)?.sector;
const books = async (symbol) => read(await json(ask(symbol)).catch(() => json(ask(symbol, 'query2'))));

export const onRequestGet = async ({request}) => {
  const symbol = (new URL(request.url).searchParams.get('symbol') ?? '').trim().toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9.-]{0,14}$/.test(symbol)) return new Response(null, {status: 400});
  const soft = (p) => p.catch((e) => { console.error(symbol, e.message); });
  try {
    const [b, now = {}, sector = null] = await Promise.all([books(symbol), soft(quote(symbol)), soft(kind(symbol))]);
    if (!b) return new Response(null, {status: 404});
    // 야후가 시가총액이나 PER을 안 주면 재무제표로 셈한다. 통화가 다른 해외 상장 주식과 적자 회사는 비워 둔다
    const sh = b.q.find((c) => c.sh)?.sh ?? b.y.find((c) => c.sh)?.sh, own = now.unit === b.currency, year = (b.ttm ?? b.y[0])?.ni;
    const cap = now.cap ?? (own && sh ? now.price * sh : null), per = now.per ?? (own && cap && year > 0 ? cap / year : null);
    return Response.json({symbol, name: now.name ?? symbol, sector, price: now.price ?? null, unit: now.unit ?? null, cap, per, ...b}, {headers: {'Cache-Control': 'private, max-age=600'}});
  } catch (e) { console.error(symbol, e); return new Response(null, {status: 502}); }
};
