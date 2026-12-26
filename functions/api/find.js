// 이름이나 티커로 종목을 찾는다. 야후 검색은 한글을 받지 않아 한글 이름은 네이버 증권에서 찾는다
import {json} from '../yahoo.js';

const ENDS = {KOSPI: '.KS', KOSDAQ: '.KQ', TOKYO: '.T', HONG_KONG: '.HK', SHANGHAI: '.SS', SHENZHEN: '.SZ', HOCHIMINH: '.VN', HANOI: '.VN', NASDAQ: '', NYSE: '', AMEX: ''};
const korean = async (q) => {
  const {items} = await json('https://ac.stock.naver.com/ac?' + new URLSearchParams({q, target: 'stock'}));
  return items.filter((x) => x.typeCode in ENDS && !/ PR/.test(x.code))
    .map((x) => ({symbol: (x.typeCode === 'HONG_KONG' ? String(+x.code).padStart(4, '0') : x.code.replace(' ', '-')) + ENDS[x.typeCode], name: x.name, market: x.typeName}));
};
const english = async (q) => {
  const {quotes} = await json('https://query1.finance.yahoo.com/v1/finance/search?' + new URLSearchParams({q, quotesCount: 8, newsCount: 0}));
  return quotes.filter((x) => x.quoteType === 'EQUITY').map((x) => ({symbol: x.symbol, name: x.longname ?? x.shortname ?? x.symbol, market: x.exchDisp}));
};

export const onRequestGet = async ({request}) => {
  let q = (new URL(request.url).searchParams.get('q') ?? '').trim().slice(0, 60);
  if (!q) return new Response(null, {status: 400});
  if (/^[a-z]{1,5}\.[abc]$/i.test(q)) q = q.replace('.', '-');   // BRK.B는 야후에서 BRK-B다
  try {
    const list = await (/[ㄱ-ㅎㅏ-ㅣ가-힣]/.test(q) ? korean : english)(q), same = (x) => x.symbol.toUpperCase() === q.toUpperCase();
    return Response.json([...list.filter(same), ...list.filter((x) => !same(x))]);
  } catch (e) { console.error(e); return new Response(null, {status: 502}); }
};
