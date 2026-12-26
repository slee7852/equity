// 야후의 내부자 거래 목록에서 시장에서 사고판 것만 골라 정리한다. 주식 보상, 증여, 스톡옵션 행사는 매매로 세지 않는다
const DAY = 864e5, num = (x) => typeof x?.raw === 'number' ? x.raw : null, sum = (a) => a.reduce((s, r) => s + (r.value ?? 0), 0);
export const trades = (rows, now = Date.now(), most = 15) => {
  if (!rows?.length) return null;                                 // 신고 자체가 없다(해외 종목이거나 자료 없음)
  const all = rows.map((r) => ({date: r.startDate?.fmt ?? '', who: r.filerName ?? '', role: r.filerRelation ?? '', text: r.transactionText ?? '', shares: num(r.shares), value: num(r.value)})).filter((r) => r.date && now - Date.parse(r.date) <= 365 * DAY);
  // 옵션을 행사한 날 같은 사람이 판 것은 보상을 현금으로 바꾼 것일 때가 많아 따로 표시한다
  const used = new Set(all.filter((r) => /^Conversion/.test(r.text)).map((r) => r.who + r.date));
  const list = all.filter((r) => /^(Purchase|Sale) at/.test(r.text)).map(({text, ...r}) => ({...r, buy: text[0] === 'P', option: text[0] === 'S' && used.has(r.who + r.date)})).sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
  const buys = list.filter((r) => r.buy), sells = list.filter((r) => !r.buy), left = Math.max(0, most - buys.length);
  // 드문 매수는 빠뜨리지 않고, 남은 자리에 최근 매도를 넣는다
  return {buys: buys.length, bought: sum(buys), sells: sells.length, sold: sum(sells), list: list.filter((r) => r.buy ? buys.indexOf(r) < most : sells.indexOf(r) < left)};
};
// 앞으로 있을 가장 가까운 실적 발표일. 회사가 아직 확정하지 않았으면 guess가 참이다
export const report = (e, now = Date.now()) => { const today = new Date(now).toISOString().slice(0, 10), date = (e?.earningsDate ?? []).map((d) => d.fmt).filter((d) => d >= today).sort()[0]; return date ? {date, guess: e.isEarningsDateEstimate !== false} : null; };
