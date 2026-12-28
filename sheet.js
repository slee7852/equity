// 재무표 탭: 종목을 찾으면 야후 파이낸스의 숫자를 엑셀 양식과 같은 줄, 같은 식으로 보여 준다
(() => {
  /* 계산: 열은 최신이 앞이다. 빈 값(null)으로 나누거나 비교하는 칸은 비워 둔다 */
  const has = (v) => typeof v === 'number' && Number.isFinite(v);
  const div = (a, b, times = 1) => has(a) && has(b) && b !== 0 ? a / b * times : null;
  // 증가율: 앞 값이 음수면 부호를 뒤집어 나눈다. 적자가 줄면 플러스로 나온다
  const grow = (a, b) => has(a) && has(b) && b !== 0 ? (a - b) / Math.abs(b) * 100 : null;
  const add = (a, ...rest) => has(a) ? rest.reduce((s, v) => s + (has(v) ? v : 0), a) : null;
  // 한 해(분기) 사이에 늘어난 금액. 은행처럼 두 해 모두 없는 항목은 0으로 본다
  const rise = (a, b) => has(a) && has(b) ? a - b : a == null && b == null ? 0 : null;
  const GROW = ['rev', 'gp', 'pre', 'ni', 'ni_ps', 'csi', 'eq', 'ic', 're', 'rev_ps', 'opinc_ps', 'pre_ps', 'csi_ps', 'book_ps', 'eq_ps', 'cash_ps', 're_ps', 'sroe', 'fcf_ps', 'fcff_ps', 'ocf_ps', 'sh'];
  const PER = ['rev', 'opinc', 'pre', 'ni', 're', 'csi', 'eq', 'cash', 'fcf', 'fcff', 'ocf'];                     // 주당 값을 내는 항목
  const apart = (a, b) => (Date.parse(a.date) - Date.parse(b.date)) / 864e5;
  // yearly: 분기 표에서 증가율을 1년 전 같은 분기와 견준다. 아니면 바로 앞 열과 견준다
  const calc = (cols, yearly = false) => {
    const out = cols.map((c) => ({...c}));
    for (const c of out) {
      c.gp_m = div(c.gp, c.rev, 100); c.opex_p = div(c.opex, c.rev, 100); c.rd_p = div(c.rd, c.rev, 100); c.ni_m = div(c.ni, c.rev, 100); c.dep_p = div(c.dep, c.rev, 100);
      const lack = c.lack ?? [];
      c.csi = lack.includes('nii') ? null : add(c.ni, c.nii);
      // 기업 전체의 잉여현금: 영업현금흐름에 세금을 뺀 이자비용을 되돌려 더하고 자본적지출을 뺀다
      c.fcff = has(c.ocf) && has(c.capex) && !lack.includes('int') ? c.ocf + c.capex + (has(c.int) ? c.int * (1 - (has(c.rate) ? c.rate : 0.21)) : 0) : null;
      for (const k of PER) c[k + '_ps'] = div(c[k], c.sh);
      c.psr = div(c.cap, c.rev); c.opinc_m = div(c.opinc, c.rev, 100); c.pre_m = div(c.pre, c.rev, 100);
      c.rotc = div(c.ni, c.tc, 100); c.roic = div(c.ni, c.ic, 100); c.fcf_ni = div(c.fcf, c.ni); c.ocf_ni = div(c.ocf, c.ni);
      c.ca = div(c.ni, c.eq, 100);
      c.qd = has(c.capex) ? div(-c.capex, c.dep, 100) : null;
    }
    // 장부가치: 가장 오래된 열은 보통주 자본에서 출발하고, 그 뒤로는 앞 열의 클린 서플러스 이익을 쌓는다
    // 분기 표는 2023년 말부터 쌓는다. 오래된 분기의 이익이 비어 있으면 그 뒤에서 새로 출발한다
    let from = out.length - 1;
    if (yearly) { const gap = out.findIndex((c, i) => i > 0 && !has(c.csi)), start = out.findLastIndex((c, i) => (gap < 0 || i < gap) && has(c.eq) && c.date >= '2023-12-15'); if (start >= 0) from = start; }
    for (let i = out.length - 1; i >= 0; i--) {
      const c = out[i], p = out[i + 1];
      c.book = i > from ? null : i < from ? (has(p.book) && has(p.csi) ? p.book + p.csi : null) : c.eq ?? null;
      c.sroe = div(c.csi, c.book, 100); c.book_ps = div(c.book, c.sh);
      if (!p) continue;
      c.sh_q = yearly && apart(c, p) > 110 ? null : grow(c.sh, p.sh);
      const ic = has(c.ic) && has(p.ic) ? c.ic - p.ic : null, wc = rise(c.wc, p.wc);
      c.inc_per = div(c.csi, ic);
      c.owner = ic === null || wc === null || !has(c.csi) ? null : add(c.csi, c.dep) - (wc + ic);
    }
    out.forEach((c, i) => { const p = yearly ? out.find((x) => Math.abs(apart(c, x) - 365) <= 25) : out[i + 1]; if (p) for (const k of GROW) c[k + '_g'] = grow(c[k], p[k]); });
    return out;
  };

  /* 줄: 항목, 엑셀의 이름(‘-’로 시작하면 바로 위 줄에 딸린 줄), 풀이, 자리(k 천 단위, n 주식 수, 2 소수 둘째 자리), 엑셀에서 강조한 색 */
  const PARTS = [
    ['시가총액', [['cap', 'MARKET CAP', '시가총액. 지난 기간은 기간 말 주가 × 주식 수', 'k'], ['psr', '-PSR', '시가총액 ÷ 그 기간 매출, 배', '2', 'blue']]],
    ['손익', [
      ['rev', 'REVENUE', '매출', 'k'], ['rev_g', '-GROWTH', '증가율, %', '2', 'red'], ['rev_ps', '-PER SHARE', '주당 매출', '2'], ['rev_ps_g', '-GROWTH', '주당 매출 증가율, %', '2', 'red'],
      ['gp', 'GROSS PROFIT', '매출총이익', 'k', 'bold'], ['gp_g', '-GROWTH', '증가율, %', '2', 'red'], ['gp_m', '-MARKUP', '매출총이익률, %', '2', 'blue'],
      ['opinc', 'OPERATING INCOME', '영업이익', 'k'], ['opinc_ps_g', '-GROWTH', '주당 영업이익 증가율, %', '2', 'red'], ['opinc_m', '-MARKUP', '영업이익률, %', '2', 'blue'], ['opinc_ps', '-PER SHARE', '주당 영업이익', '2'],
      ['opex', 'OPERATING EXPENSE', '영업비용', 'k'], ['rd', '-R&D', '연구개발비', 'k'], ['opex_p', '-OPERATING EXPENSE(%)', '영업비용 ÷ 매출, %', '2'], ['rd_p', '-R&D(%)', '연구개발비 ÷ 매출, %', '2', 'red'],
      ['pre', 'PRETAX INCOME', '세전이익', 'k'], ['pre_ps_g', '-GROWTH', '주당 세전이익 증가율, %', '2', 'red'], ['pre_m', '-MARKUP', '세전이익률, %', '2', 'blue'], ['pre_ps', '-PER SHARE', '주당 세전이익', '2'],
      ['ni', 'NET INCOME COMMON STOCKHOLDERS(C)', '보통주 순이익', 'k'], ['ni_m', '-MARKUP', '순이익률, %', '2', 'blue'], ['ni_ps', '-PER SHARE', '주당 순이익', '2'], ['ni_ps_g', '-GROWTH', '주당 순이익 증가율, %', '2', 'red']]],
    ['클린 서플러스', [
      ['nii', 'NET INTEREST INCOME', '순이자수익', 'k'], ['dep', 'Depreciation(D)', '감가상각비', 'k'], ['dep_p', '-상각율', '감가상각비 ÷ 매출, %', '2'],
      ['csi', 'CLEAN SURPLUS INCOME(E)', '순이익 + 순이자수익', 'k', 'bold'], ['csi_ps', '-PER SHARE', '주당 클린 서플러스 이익', '2', 'blue'], ['csi_ps_g', '-GROWTH', '주당 증가율, %', '2', 'red'],
      ['book', '장부가치', '직전 기간의 장부가치 + 직전 기간의 E', 'k'], ['book_ps', '-BV PER SHARE', '주당 장부가치', '2'], ['book_ps_g', '-GROWTH', '주당 증가율, %', '2', 'red'],
      ['sroe', 'SURPLUS ROE', 'E ÷ 장부가치, %', '2', 'blue'], ['sroe_g', '-GROWTH', '증가율, %', '2', 'red'], ['owner', '주주이익', 'E + D − 운전자본과 투하자본 증가액', 'k']]],
    ['자본', [
      ['eq', 'COMMON STOCK EQUITY(A)', '보통주 자본', 'k'], ['eq_ps', '-PER SHARE', '주당 자본', '2'], ['eq_ps_g', '-GROWTH', '주당 증가율, %', '2', 'red'], ['ca', '-C/A(자본효율)', '순이익 ÷ 보통주 자본, %', '2', 'blue'],
      ['tc', 'TOTAL CAPITALIZATION', '자본 + 장기 빚', 'k'], ['rotc', '-ROTC', '순이익 ÷ 자본과 장기 빚, %', '2', 'blue'], ['wc', 'WORKING CAPITAL(B)', '운전자본', 'k'],
      ['ic', 'INVESTED CAPITAL', '투하자본', 'k'], ['roic', '-ROIC', '순이익 ÷ 투하자본, %', '2', 'red'], ['ic_g', '-GROWTH', '증가율, %', '2'], ['inc_per', '-INCOME PER PRETAX INCOME', 'E ÷ 투하자본 증가액', '2'],
      ['cash', 'CASH, CASH EQUIVALENTS', '현금과 단기투자', 'k'], ['cash_ps', '-PER SHARE', '주당 현금', '2'], ['cash_ps_g', '-GROWTH', '주당 증가율, %', '2', 'red'],
      ['re', 'RETAINED EARNINGS(F)', '이익잉여금', 'k'], ['re_ps_g', '-GROWTH', '주당 증가율, %', '2', 'red'], ['re_ps', '-PER SHARE', '주당 이익잉여금', '2', 'bold']]],
    ['주식 수', [
      ['sh', 'NO OF STOCKS', '발행주식 수', 'n'], ['sh_q', '-직전 분기 대비', '늘거나 준 비율, %', '2', 'blue'], ['sh_g', '-1년 전 대비', '늘거나 준 비율, %', '2', 'red'], ['tsy', '-Treasury Shares Number', '자사주 수', 'n'], ['pref', '-Preferred Shares Number', '우선주 수', 'n']]],
    ['현금흐름', [
      ['fcf', 'FREE CASH FLOW', '잉여현금흐름', 'k', 'bold'], ['fcf_ps', '-PER SHARE', '주당 잉여현금', '2'], ['fcf_ps_g', '-GROWTH', '주당 증가율, %', '2', 'red'], ['fcf_ni', '-FCF / NET INCOME', '잉여현금 ÷ 순이익, 배', '2'],
      ['fcff', 'FREE CASH FLOW TO FIRM', '영업현금 + 세후 이자비용 − 자본적지출', 'k'], ['fcff_ps', '-PER SHARE', '주당 값', '2'], ['fcff_ps_g', '-GROWTH', '주당 증가율, %', '2', 'red'],
      ['ocf', 'OPERATING CASH FLOW', '영업현금흐름', 'k'], ['ocf_ps', '-PER SHARE', '주당 영업현금', '2'], ['ocf_ps_g', '-GROWTH', '주당 증가율, %', '2', 'red'], ['ocf_ni', '-OCF / NET INCOME', '영업현금 ÷ 순이익, 배', '2', 'blue'],
      ['bb', 'REPURCHASE OF CAPITAL STOCK', '자사주 매입', 'k'], ['capex', 'CAPITAL EXPENDITURE', '자본적지출', 'k'], ['icf', 'INVESTING CASH FLOW', '투자현금흐름', 'k'], ['qd', '-Q/D', '자본적지출 ÷ 감가상각비, %', '2', 'red']]],
  ];
  // 풀이가 줄을 넘길 때 기호와 단위가 뒷말, 앞말과 떨어지지 않게 묶는다
  const glue = (s) => s.replace(/([÷×+−]) /g, '$1\u00a0').replace(/, (%|배)$/, ',\u00a0$1');
  // 엑셀 서식 그대로: 마이너스는 ▲, 돈은 천 단위
  const show = (v, how) => {
    if (!has(v)) return '–';
    const d = how === '2' ? 2 : 0, s = Math.abs(how === 'k' ? v / 1000 : v).toLocaleString('en-US', {minimumFractionDigits: d, maximumFractionDigits: d});
    return (v < 0 && /[1-9]/.test(s) ? '▲' : '') + s;
  };
  const day = (s) => s.split('-').map(Number).join('.');
  const coin = (c) => { try { return c === c.toUpperCase() ? new Intl.DisplayNames('ko', {type: 'currency'}).of(c) : c; } catch { return c ?? ''; } };
  const SECTOR = {Technology: '기술', 'Financial Services': '금융', Healthcare: '헬스케어', 'Consumer Cyclical': '경기소비재', 'Consumer Defensive': '필수소비재', Industrials: '산업재', Energy: '에너지', 'Basic Materials': '소재', 'Communication Services': '통신과 미디어', Utilities: '유틸리티', 'Real Estate': '부동산'};
  const sector = (s) => SECTOR[s] ?? s ?? '기타';
  const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

  /* 탭: 사이트가 화면을 만든 바로 뒤, 탭 단추에 기능을 붙이기 전에 끼워 넣는다 */
  const tab = ({ask, saved, put, cut}) => {
    const button = make('button', {type: 'button', className: 'my-tab', id: 'tab-sheet', role: 'tab', tabIndex: -1}, make('b', {textContent: '재무'}), make('span', {textContent: '종목 찾기'}));
    button.setAttribute('aria-controls', 'sheet'); button.setAttribute('aria-selected', 'false');
    const panel = make('section', {className: 'my-panel', id: 'sheet', role: 'tabpanel', hidden: true}); panel.setAttribute('aria-labelledby', 'tab-sheet');
    panel.innerHTML = `<section class="my-band"><h2>종목별 재무표</h2>
      <p>회사 이름이나 티커를 입력하면 야후 파이낸스의 숫자를 엑셀 양식으로 보여 줍니다. 애플, coca cola, 8001.T처럼 한글, 영어, 티커 모두 됩니다.</p>
      <form class="sheet-find" id="sheet-find"><input class="my-in" id="sheet-q" aria-label="회사 이름이나 티커" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" maxlength="60" required><button class="my-btn pri" id="sheet-go">재무표 보기</button></form>
      <p class="sheet-say" id="sheet-say" role="status"></p><div class="sheet-list" id="sheet-list"></div></section>
      <section class="my-band" id="sheet-out" hidden><div class="sheet-top"><div><h2 id="sheet-name"></h2><p class="cap" id="sheet-kind"></p></div><div class="sheet-acts"><div class="sheet-spans" id="sheet-spans" role="group" aria-label="기간"><button type="button" class="my-btn" data-span="q">분기</button><button type="button" class="my-btn" data-span="y">연간</button></div><button type="button" class="my-btn" id="sheet-keep"></button></div></div>
      <p class="cap" id="sheet-else"></p>
      <div class="sheet-cards" id="sheet-cards"></div>
      <dl class="sheet-facts" id="sheet-facts"></dl>
      <div class="sheet-two"><section aria-labelledby="sheet-h-graph"><div class="sheet-graph-head"><h3 id="sheet-h-graph">지표별 그래프</h3><div class="sheet-legend" id="sheet-legend"></div></div><div class="sheet-draw"><div class="sheet-plot" id="sheet-plot"></div><div class="sheet-picks" id="sheet-picks" role="group" aria-label="그래프에 넣을 지표"></div></div><div class="sheet-under"><p class="cap sheet-at" id="sheet-at"></p><p class="cap" id="sheet-psr" hidden></p></div></section>
      <section aria-labelledby="sheet-h-income"><div class="sheet-graph-head"><h3 id="sheet-h-income">손익계산서</h3><p class="sheet-legend" id="sheet-when"></p></div><div class="sheet-inbox"><table class="sheet-income" id="sheet-income"></table></div><p class="cap">비중은 매출 대비이고 순이익은 보통주 주주 몫입니다.</p></section></div>
      <details class="sheet-in" id="sheet-in"></details>
      <h3 class="sheet-all">전체 지표</h3><p class="cap" id="sheet-unit"></p>
      <div class="sheet-scroll" tabindex="0" role="region" aria-label="전체 지표"><table class="sheet-table" id="sheet-table"></table></div><div class="sheet-bar" id="sheet-bar" hidden><button type="button" id="sheet-newer" aria-label="최근 쪽 열 보기">‹</button><input type="range" id="sheet-rail" min="0" step="1" value="0" aria-label="표를 좌우로 움직이기"><button type="button" id="sheet-older" aria-label="지난 쪽 열 보기">›</button></div><div class="sheet-notes" id="sheet-notes"></div></section>`;
    document.getElementById('tab-long').before(button); document.getElementById('long').after(panel);
    const $ = (id) => document.getElementById('sheet-' + id), say = (s) => { $('say').textContent = s; };
    let now = null, span = 'q', turn = 0;

    /* 저장한 종목: 계정에 저장하고, 서버가 받지 않으면 이 기기에 남긴다 */
    const LOCAL = 'sheet-list', local = () => { try { return JSON.parse(localStorage.getItem(LOCAL)) ?? []; } catch { return []; } }, keepLocal = (a) => localStorage.setItem(LOCAL, JSON.stringify(a));
    const list = () => { const a = saved(); return [...a, ...local().filter((x) => !a.some((y) => y.id === x.id))]; };
    // 단추에는 한글 이름이 있으면 그 이름, 없으면 티커를 쓴다. 숫자로 된 티커(일본, 한국)는 회사 이름을 쓴다
    const chip = (symbol, name) => { const b = make('button', {type: 'button', className: 'sheet-chip', textContent: name && (/[가-힣]/.test(name) || /^\d/.test(symbol)) ? name : symbol, title: name ? `${name} (${symbol})` : symbol}); b.setAttribute('aria-pressed', String(now?.symbol === symbol)); b.onclick = () => go(() => open({symbol, name})); return b; };
    // 화면 크기만 바뀌어도 불리므로, 달라진 것이 없으면 단추를 새로 만들지 않는다
    let drawn = '';
    const paintList = () => {
      const g = window.dash.data('positions'), held = g.status === 'ok' ? [...new Set(g.data.map((p) => p.ticker))] : [], kept = list(), sign = JSON.stringify([held, kept, now?.symbol]);
      if (sign === drawn) return; drawn = sign;
      const by = new Map(); for (const x of kept) by.set(sector(x.sector), [...(by.get(sector(x.sector)) ?? []), x]);
      const groups = [['보유', held.map((t) => chip(t))], ...[...by].sort(([a], [b]) => a.localeCompare(b, 'ko')).map(([k, v]) => [k, v.sort((a, b) => a.id.localeCompare(b.id)).map((x) => chip(x.id, x.name))])];
      $('list').replaceChildren(...groups.filter(([, c]) => c.length).map(([k, c]) => make('div', {}, make('h3', {textContent: k}), make('div', {}, ...c))));
      if (now) $('keep').textContent = kept.some((x) => x.id === now.symbol) ? '목록에서 빼기' : '목록에 저장';
    };
    $('keep').onclick = async () => {
      const {symbol: id, name, sector: kind} = now, row = {name, sector: kind}; $('keep').disabled = true; say('');
      try {
        if (list().some((x) => x.id === id)) { if (saved().some((x) => x.id === id)) await cut(id); keepLocal(local().filter((x) => x.id !== id)); }
        else await put(id, row).catch((e) => { console.warn(e); keepLocal([...local(), {id, ...row}]); say('목록을 계정에 저장하지 못해 이 기기에만 저장했습니다.'); });
      } catch (e) { console.error(e); say('목록에서 빼지 못했습니다. 잠시 뒤 다시 시도해 주세요.'); }
      $('keep').disabled = false; paintList();
    };

    /* 위쪽: 주요 지표 칸, 지표별 그래프, 손익계산서. 숫자는 모두 아래 전체 지표 표와 같은 계산(calc)에서 나온다 */
    const PICKS = [['rev', '매출', 'won'], ['gp', '매출총이익', 'won'], ['opinc', '영업이익', 'won'], ['ni', '순이익', 'won'], ['fcf', '잉여현금흐름', 'won'], ['rev_g', '매출 성장률', 'pct'], ['gp_m', '매출총이익률', 'pct'], ['opinc_m', '영업이익률', 'pct'], ['ni_m', '순이익률', 'pct'], ['psr', 'PSR', 'line'], ['price', '주가', 'line']];
    const picked = new Set(['opinc', 'price']), cash = () => coin(now.currency).replace(/^(미국|대한민국) /, '');
    // 금액의 단위는 가장 큰 값에 맞춰 하나로 고른다
    const scale = (values, big = true) => { const m = Math.max(...values.filter(has).map(Math.abs), 0), [by, unit] = big && m >= 1e13 ? [1e12, '조'] : m >= 1e8 ? [1e8, '억'] : [1e4, '만']; return {by, unit, most: m / by}; };
    const num = (v, d = 0) => { const s = Math.abs(v).toLocaleString('en-US', {minimumFractionDigits: d, maximumFractionDigits: d}); return (v < 0 && /[1-9]/.test(s) ? '-' : '') + s; };
    const term = (c) => span === 'q' ? `${+c.date.slice(0, 4)}년 ${+c.date.slice(5, 7)}월 분기` : `${+c.date.slice(0, 4)}년`, ago = () => span === 'q' ? '작년 같은 분기' : '전년';
    const before = (cols, c) => cols.find((x) => c && Math.abs(apart(c, x) - 365) <= 25);
    // 얼마나 달라졌나: 적자가 끼면 비율은 뜻이 없어 말로 적는다
    const change = (a, b) => {
      if (!has(a) || !has(b)) return ['–', ''];
      if (a < 0 || b <= 0) return a >= 0 ? ['흑자 전환', 'ok'] : b >= 0 ? ['적자 전환', 'bad'] : a > b ? ['적자 축소', 'ok'] : ['적자 확대', 'bad'];
      const g = (a / b - 1) * 100, t = num(g, 1); return [(g > 0 && /[1-9]/.test(t) ? '+' : '') + t + '%', /[1-9]/.test(t) ? (g > 0 ? 'ok' : 'bad') : ''];
    };

    const paintTop = (all) => {
      // 최근 1년(TTM)은 겹치는 기간이라 빼고, 끝난 기간끼리만 견준다
      const cols = span === 'y' && now.ttm ? all.slice(1) : all, a = cols.find((c) => has(c.rev) || has(c.ni)) ?? cols[0], b = before(cols, a) ?? {};
      if (a) { paintCards(a, b); paintIncome(a, b); } $('cards').hidden = !a; paintPicks(); draw(cols);
    };
    const paintCards = (a, b) => $('cards').replaceChildren(...[['rev', '매출'], ['opinc', '영업이익', 'opinc_m'], ['ni', '순이익', 'ni_m']].map(([k, name, m]) => {
      const s = scale([a[k], b[k]]), d = s.most < 100 ? 1 : 0, [word, tone] = change(a[k], b[k]), put = (v) => has(v) ? num(v / s.by, d) + s.unit : '–';
      return make('div', {}, make('p', {className: 'cap', textContent: `${name}, ${term(a)}`}), make('p', {className: 'big'}, put(a[k]), ...(has(a[k]) ? [' ', make('small', {textContent: cash()})] : [])),
        make('p', {className: 'cap'}, ...(!has(a[k]) ? ['이 회사는 자료가 없습니다.'] : has(b[k]) ? [`${ago()} ${put(b[k])} `, make('b', {className: tone, textContent: word})] : [`${ago()} 자료 없음`]), ...(m && has(a[m]) ? [`, ${name}률 ${num(a[m], 1)}%`] : [])));
    }));
    const paintIncome = (a, b) => {
      const less = (c, x, y) => has(c[x]) && has(c[y]) ? c[x] - c[y] : null, rest = (c) => has(c.gp) && has(c.opex) && has(c.opinc) ? c.gp - c.opex - c.opinc : null, odd = [a, b].some((c) => Math.abs(rest(c) ?? 0) > Math.abs(c.rev ?? 0) * .001);
      const rows = [['매출', (c) => c.rev, 1], ['매출원가', (c) => less(c, 'rev', 'gp')], ['매출총이익', (c) => c.gp, 1], ['영업비용', (c) => c.opex], ...(odd ? [['그 밖의 영업비용', rest, 2]] : []), ['영업이익', (c) => c.opinc, 1], ['영업외손익', (c) => less(c, 'pre', 'opinc'), 2], ['세전이익', (c) => c.pre, 1], ['법인세 등', (c) => less(c, 'pre', 'ni')], ['순이익', (c) => c.ni, 1]];
      const s = scale([a.rev, b.rev, a.ni, b.ni], false), d = s.most < 100 ? 2 : s.most < 1000 ? 1 : 0, put = (v) => has(v) ? num(v / s.by, d) : '–', part = (v, c) => has(v) && c.rev > 0 ? num(v / c.rev * 100, 1) + '%' : '–';
      $('when').textContent = `${ago()} 대비, 단위 ${s.unit} ${cash()}`;
      const th = (t, c = 'n') => make('th', {scope: 'col', className: c, textContent: t}), at = (c) => c.date ? `${c.date.slice(0, 4)}.${+c.date.slice(5, 7)}` : '–';
      $('income').replaceChildren(make('thead', {}, make('tr', {}, th('항목', ''), th(at(a)), th('비중'), th(at(b)), th('비중', 'n far'), th('증감', 'n far'), th('증감률'))), make('tbody', {}, ...rows.map(([name, f, kind]) => {
        const x = f(a), y = f(b), [word, tone] = kind === 2 || (!kind && (x < 0 || y <= 0)) ? ['–', ''] : change(x, y), td = (t, c = '') => make('td', {className: 'n ' + c, textContent: t});
        return make('tr', {className: kind === 1 ? 'sum' : ''}, make('th', {scope: 'row', textContent: name}), td(put(x)), td(part(x, a), 'soft'), td(put(y)), td(part(y, b), 'soft far'), td(has(x) && has(y) ? put(x - y) : '–', 'far'), td(word, kind === 1 ? tone : ''));
      })));
    };
    // 목록은 참고 화면처럼 그래프 옆에 두고 여러 개를 켜고 끈다. 눈금은 왼쪽과 오른쪽 둘뿐이라, 셋째 단위를 고르면 오른쪽 눈금의 지표를 끈다
    const UNITS = ['won', 'pct', 'psr', 'price'], kindOf = ([k, , how]) => how === 'line' ? k : how, sides = () => UNITS.filter((u) => PICKS.some((r) => picked.has(r[0]) && kindOf(r) === u)); let off = '';
    const choose = (row, on) => {
      off = ''; if (!on) picked.delete(row[0]); else { const was = sides(), u = kindOf(row); picked.add(row[0]); if (was.length === 2 && !was.includes(u)) { const out = PICKS.filter((r) => picked.has(r[0]) && kindOf(r) === was[1]); for (const r of out) picked.delete(r[0]); off = `눈금은 두 가지까지라 ${out.map((r) => r[1]).join(', ')}를 껐습니다. `.replace(/([률율름익출])를 껐/, '$1을 껐'); } }
      for (const i of $('picks').querySelectorAll('input')) i.checked = picked.has(i.value); paint();
    };
    const paintPicks = () => { if ($('picks').children.length) return; $('picks').replaceChildren(...PICKS.map((row) => { const [k, name] = row, i = make('input', {type: 'checkbox', value: k, checked: picked.has(k)}), l = make('label', {}, i, make('span', {className: 'key'}), name); l.dataset.k = k; i.onchange = () => choose(row, i.checked); return l; })); };
    const nice = (v) => { const p = 10 ** Math.floor(Math.log10(v)); return [1, 2, 2.5, 5, 10].find((n) => n * p >= v * .9999) * p; };

    /* 그래프: 고른 지표를 한 그래프에 겹친다. 금액끼리, 비율끼리는 같은 눈금을 쓰고, 두 눈금의 0은 같은 높이에 둔다 */
    const draw = (all) => {
      const plot = $('plot'), W = plot.clientWidth, cols = [...all].reverse(), SRC = {psr: now.trend, price: now.prices}, rows = PICKS.filter(([k]) => picked.has(k)); $('psr').hidden = !(picked.has('psr') && now.trend);
      const stop = (s) => { $('at').textContent = s; $('legend').replaceChildren(); plot.replaceChildren(); };
      if (!cols.length) return stop('그릴 자료가 없습니다.'); if (!rows.length) return stop('지표를 하나 이상 골라 주세요.'); if (!W) return;
      const lines = rows.map((r) => { const [k, name, how] = r, s = SRC[k], p = how === 'line' ? (s?.d ?? []).map((d, i) => ({d, v: s.v[i]})).filter((x) => x.d >= cols[0].date) : cols.filter((c) => has(c[k])).map((c) => ({d: c.date, v: c[k], c})); return {k, name, u: kindOf(r), weekly: how === 'line', p}; });
      const won = scale(lines.filter((l) => l.u === 'won').flatMap((l) => l.p.map((x) => x.v))), near0 = (v, by) => { const m = Math.abs(v / by); return m >= 100 ? 0 : 1; };
      const say = (u, v) => u === 'won' ? num(v / won.by, near0(v, won.by)) + won.unit : u === 'pct' ? num(v, 1) + '%' : u === 'psr' ? v.toFixed(v < 1 ? 2 : 1) + '배' : num(v, v < 1000 ? 2 : 0);
      const key = (k) => { const s = make('span', {className: 'key'}); s.dataset.k = k; return s; };
      $('legend').replaceChildren(...lines.map((l) => { const z = l.p.at(-1); return make('span', {}, key(l.k), l.name + ' ', make('b', {textContent: z ? say(l.u, z.v) : '자료 없음'}), z && l.weekly ? ' ' + z.d.slice(5).split('-').map(Number).join('/') : ''); }));
      const drawn = lines.filter((l) => l.p.length); if (!drawn.length) { stop('이 회사는 고른 지표의 자료가 없습니다.'); return; }

      // 눈금: 왼쪽을 먼저 정하고, 오른쪽은 칸 수를 왼쪽에 맞춘다
      const units = UNITS.filter((u) => drawn.some((l) => l.u === u)), span0 = (u) => { const v = drawn.filter((l) => l.u === u).flatMap((l) => l.p.map((x) => x.v)); if (u === 'psr') v.push(now.trend.lo, now.trend.hi); return [Math.min(...v), Math.max(...v)]; };
      const axes = {}, [lu, ru] = units, [lo, hi] = span0(lu); let up, down;
      if (!ru && (lu === 'psr' || lu === 'price')) { const step = nice((hi - lo || hi || 1) / 4), base = Math.floor(lo / step) * step; up = Math.ceil((hi - base) / step - 1e-9) || 1; down = 0; axes[lu] = {step, base}; }
      else { const step = nice((Math.max(hi, 0) - Math.min(lo, 0) || 1) / 4); up = Math.ceil(Math.max(hi, 0) / step - 1e-9); down = Math.ceil(Math.max(-lo, 0) / step - 1e-9); if (ru) { const r = span0(ru); if (r[0] < 0 && !down) down = 1; if (r[1] > 0 && !up) up = 1; axes[ru] = {step: nice(Math.max(up ? r[1] / up : 0, down ? -r[0] / down : 0) || 1), base: 0}; } axes[lu] = {step, base: 0}; }
      const tick = (u, v, step) => { const by = u === 'won' ? won.by : 1, d = Math.min(2, Math.max(0, -Math.floor(Math.log10(step / by) + 1e-9) + (/^25/.test(String(step / by).replace(/[.0]/g, '')) && step / by < 10 ? 1 : 0))); return v ? num(v / by, d) + (u === 'won' ? won.unit : u === 'pct' ? '%' : u === 'psr' ? '배' : '') : '0'; };
      const NS = 'http://www.w3.org/2000/svg', el = (tag, a, text) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); if (text) e.textContent = text; return e; };
      const side = $('income').getBoundingClientRect(), H = side.left > plot.getBoundingClientRect().right ? Math.max(320, Math.round(side.height)) : W < 420 ? 270 : 320, T = 22, B = 44, words = (u) => u ? Array.from({length: up + down + 1}, (_, i) => i < down && span0(u)[0] >= 0 ? '' : tick(u, axes[u].base + (i - down) * axes[u].step, axes[u].step)) : [], wide = (u) => Math.max(0, ...words(u).map((s) => [...s].reduce((n, c) => n + (/[가-힣%]/.test(c) ? 12.5 : 7.2), 0))), L = wide(lu) + 10, R = ru ? wide(ru) + 10 : 18, IN = 16;
      const t0 = Date.parse(cols[0].date), t1 = Math.max(t0 + 864e5, ...drawn.map((l) => Date.parse(l.p.at(-1).d)), Date.parse(cols.at(-1).date)), x = (d) => L + IN + (Date.parse(d) - t0) / (t1 - t0) * (W - L - R - 2 * IN), y = (u, v) => H - B - ((v - axes[u].base) / axes[u].step + down) / (up + down) * (H - T - B), step = Math.min(...cols.slice(1).map((c, i) => x(c.date) - x(cols[i].date)), 64);
      const svg = el('svg', {viewBox: `0 0 ${W} ${H}`, width: W, height: H, tabindex: 0, role: 'img', 'aria-label': `${rows.map(([, n]) => n).join(', ')} 그래프. 왼쪽과 오른쪽 화살표로 기간별 값을 봅니다`}), zero = axes[lu].base === 0 ? down : -1;
      for (let i = 0; i <= up + down; i++) { const h = H - B - i / (up + down) * (H - T - B); svg.append(el('line', {class: i === zero ? 'g-zero' : 'g-grid', x1: L, x2: W - R, y1: h, y2: h}), el('text', {class: 'g-tick', x: L - 6, y: h + 4, 'text-anchor': 'end'}, words(lu)[i])); if (ru) svg.append(el('text', {class: 'g-tick right', x: W - R + 6, y: h + 4}, words(ru)[i])); }
      if (axes.psr) svg.append(el('rect', {class: 'g-band', x: L, width: W - L - R, y: y('psr', now.trend.hi), height: Math.max(1, y('psr', now.trend.lo) - y('psr', now.trend.hi))}));
      cols.forEach((c, i) => { const year = c.date.slice(0, 4), first = !i || cols[i - 1].date.slice(0, 4) !== year; if (span === 'q') svg.append(el('text', {class: 'g-when', x: x(c.date), y: H - 22, 'text-anchor': 'middle'}, +c.date.slice(5, 7) + (step < 27 ? '' : '월'))); if (first) svg.append(el('text', {class: 'g-year', x: x(c.date), y: H - (span === 'q' ? 5 : 20), 'text-anchor': 'middle'}, year)); });
      const cross = el('line', {class: 'g-cross', y1: T, y2: H - B}); cross.style.display = 'none'; svg.append(cross);
      const bars = drawn.filter((l) => !l.weekly), path = (l) => l.p.map((z, i) => { const gap = i && (Date.parse(z.d) - Date.parse(l.p[i - 1].d)) / 864e5; return (i && gap < (l.weekly ? 21 : span === 'q' ? 125 : 400) ? 'L' : 'M') + x(z.d).toFixed(1) + ',' + y(l.u, z.v).toFixed(1); }).join('');
      // 분기 지표가 하나뿐이면 참고 화면처럼 면을 옅게 칠하고 최근 값과 작년 값을 적는다
      if (bars.length === 1) { const l = bars[0], d = path(l), floor = y(l.u, 0); if (d.lastIndexOf('M') === 0) svg.append(el('path', {class: 'g-area', 'data-k': l.k, d: `${d}L${x(l.p.at(-1).d)},${floor}L${x(l.p[0].d)},${floor}Z`})); }
      const spots = []; for (const l of [...drawn].sort((a, b) => b.weekly - a.weekly)) {
        const set = el('g', {class: 'g-set' + (l.u === 'pct' ? ' rate' : ''), 'data-pick': l.k, 'data-k': l.k}); svg.append(set); set.append(el('path', {class: 'g-line', d: path(l)}));
        if (l.weekly) set.append(el('circle', {class: 'g-dot', r: 4, cx: x(l.p.at(-1).d), cy: y(l.u, l.p.at(-1).v)})); else for (const z of l.p) { const e = el('circle', {class: 'g-dot', r: z === l.p.at(-1) ? 5 : 3.5, cx: x(z.d), cy: y(l.u, z.v)}); set.append(e); }
        const hot = el('circle', {class: 'g-dot hot', r: 6}); hot.style.display = 'none'; set.append(hot); spots.push([l, hot]);
      }
      if (bars.length === 1) { const l = bars[0], z = l.p.at(-1), b = before(all, z.c), old = b && has(b[l.k]) ? l.p.find((q) => q.c === b) : null, note = (q, s, c) => {
        // 글씨는 점의 위아래에서 선과 다른 글씨를 가리지 않는 자리를 찾아 놓는다
        const w = [...s].reduce((n, ch) => n + (/[가-힣]/.test(ch) ? 13 : 7.5), 0) + 6, mid = Math.min(W - R - w / 2, Math.max(L + w / 2, x(q.d))), top = y(l.u, q.v), clash = (base) => marks.filter(([px, py]) => px > mid - w / 2 && px < mid + w / 2 && py > base - 14 && py < base + 5).length + (base < 14 || base > H - B - 4 ? 99 : 0);
        const best = [-12, 22, -28, 38, -44, 54].map((d) => [clash(top + d), top + d]).reduce((m, n) => n[0] < m[0] ? n : m); svg.append(el('text', {class: 'g-note ' + c, x: mid, y: best[1], 'text-anchor': 'middle'}, s)); for (let i = 0; i <= 8; i++) marks.push([mid - w / 2 + i * w / 8, best[1] - 5]); };
        const marks = drawn.flatMap((m) => m.p.flatMap((q, i) => { const p = m.p[i - 1], to = [x(q.d), y(m.u, q.v)]; if (!p) return [to]; const from = [x(p.d), y(m.u, p.v)], n = Math.ceil(Math.abs(to[0] - from[0]) / 4) || 1; return Array.from({length: n}, (_, k) => [from[0] + (to[0] - from[0]) * (k + 1) / n, from[1] + (to[1] - from[1]) * (k + 1) / n]); }));
        if (old) { svg.append(el('circle', {class: 'g-dot old', 'data-k': l.k, r: 5, cx: x(old.d), cy: y(l.u, old.v)})); note(old, `${span === 'q' ? '작년' : '전년'} ${say(l.u, old.v)}`, 'soft'); } note(z, say(l.u, z.v), 'last'); }

      const hint = off + '오른쪽 목록에서 지표를 여러 개 고를 수 있습니다. 그래프에 대면 값이 나옵니다.'.replace('오른쪽 목록', matchMedia('(max-width:700px)').matches ? '위 목록' : '오른쪽 목록'); let at = -1;
      const mark = (ms) => {
        cross.style.display = ms ? '' : 'none'; if (!ms) { at = -1; for (const [, e] of spots) e.style.display = 'none'; return void ($('at').textContent = hint); }
        const c = cols.reduce((m, z) => Math.abs(Date.parse(z.date) - ms) < Math.abs(Date.parse(m.date) - ms) ? z : m), by = [], wk = []; at = cols.indexOf(c);
        for (const [l, e] of spots) { const z = l.weekly ? l.p.reduce((m, q) => Math.abs(Date.parse(q.d) - ms) < Math.abs(Date.parse(m.d) - ms) ? q : m) : l.p.find((q) => q.c === c), ok = z && (!l.weekly || Math.abs(Date.parse(z.d) - ms) < 14 * 864e5); e.style.display = ok ? '' : 'none'; if (ok) { e.setAttribute('cx', x(z.d)); e.setAttribute('cy', y(l.u, z.v)); (l.weekly ? wk : by).push(`${l.name} ${say(l.u, z.v)}`); } }
        const p = x(new Date(ms).toISOString()); cross.setAttribute('x1', p); cross.setAttribute('x2', p); $('at').textContent = [by.length && `${term(c)} ${by.join(', ')}`, wk.length && `${day(new Date(ms).toISOString().slice(0, 10))} ${wk.join(', ')}`].filter(Boolean).join(' / ') || '이 날짜에는 자료가 없습니다.';
      };
      svg.onpointermove = svg.onpointerdown = (e) => mark(Math.min(t1, Math.max(t0, t0 + (e.clientX - svg.getBoundingClientRect().left - L - IN) / (W - L - R - 2 * IN) * (t1 - t0)))); svg.onpointerleave = (e) => { if (e.pointerType === 'mouse') mark(0); }; svg.onblur = () => mark(0);
      svg.onkeydown = (e) => { const go = {ArrowLeft: -1, ArrowRight: 1}[e.key]; if (go) { e.preventDefault(); mark(Date.parse(cols[at < 0 ? cols.length - 1 : Math.max(0, Math.min(cols.length - 1, at + go))].date)); } };
      if (now.trend) { const t = now.trend, f = (v) => v.toFixed(v < 1 ? 2 : 1); $('psr').textContent = `PSR은 지금 ${f(t.now)}배, 평소 ${f(t.lo)}~${f(t.hi)}배(회색 띠, ${day(t.d[0])}부터)로 ${t.now < t.lo ? '평소보다 낮습니다' : t.now > t.hi ? '평소보다 높습니다' : '평소 범위 안입니다'}. 최근 1년 매출로 나눠서, 석 달 매출로 나눈 분기 표의 PSR보다 작습니다.${t.v.length < 104 ? ' 자료가 2년이 안 되어 참고만 하세요.' : ''} 매매 신호가 아닙니다. 2013~2026년 S&P 500 시험에서 PSR이 낮을 때 사고 높을 때 파는 방법은 계속 보유보다 낫지 않았습니다.`; }
      mark(0); plot.replaceChildren(svg);
    };
    // 표가 길어 맨 아래의 막대가 안 보이므로, 같은 막대를 화면 아래에 붙여 표와 함께 움직인다
    const table = $('table').parentElement, rail = $('rail'), ends = () => { const most = table.scrollWidth - table.clientWidth; $('newer').disabled = table.scrollLeft < 2; $('older').disabled = table.scrollLeft > most - 2; };
    const fit = () => { const over = table.scrollWidth - table.clientWidth; $('bar').hidden = over < 2; rail.max = over; rail.style.setProperty('--thumb', Math.max(48, Math.round(rail.clientWidth * table.clientWidth / table.scrollWidth)) + 'px'); rail.value = table.scrollLeft; ends(); };
    table.onscroll = () => { rail.value = table.scrollLeft; ends(); }; rail.oninput = () => { table.scrollLeft = rail.value; };
    // 넓은 손잡이는 브라우저가 가운데를 잡은 것으로 쳐서 튄다. 잡은 자리에서 끈 만큼만 움직인다
    rail.onpointerdown = (e) => {
      if (e.button) return; e.preventDefault(); rail.focus({preventScroll: true}); rail.setPointerCapture(e.pointerId);
      const thumb = parseFloat(rail.style.getPropertyValue('--thumb')), room = rail.clientWidth - thumb, most = table.scrollWidth - table.clientWidth, x = e.clientX - rail.getBoundingClientRect().left, at = table.scrollLeft / most * room, grip = x >= at && x <= at + thumb ? x - at : thumb / 2;
      const go = (m) => { table.scrollLeft = (m.clientX - rail.getBoundingClientRect().left - grip) / room * most; }; go(e); rail.onpointermove = go; rail.onpointerup = rail.onpointercancel = () => { rail.onpointermove = null; };
    };
    for (const [id, way] of [['newer', -1], ['older', 1]]) $(id).onclick = () => table.scrollBy({left: way * Math.max(160, (table.clientWidth - $('table').querySelector('th').offsetWidth) * .7), behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth'});
    const seen = new ResizeObserver(fit); seen.observe(table); seen.observe($('table'));
    let wide = 0; new ResizeObserver(([e]) => { const w = Math.round(e.contentRect.width); if (w && w !== wide) { wide = w; if (now) paint(); } }).observe($('plot'));

    /* 그리기 */
    const paint = () => {
      // 2023년 분기는 2024년의 증가율을 내는 데만 쓰고 보여 주지 않는다
      const quarter = span === 'q', cols = quarter ? calc(now.q, true).filter((c, i) => i < 5 || c.date >= '2024-02-15') : calc([now.ttm, ...now.y].filter(Boolean)), dates = () => cols.map((c) => { const th = make('th', {scope: 'col'}); th.append(...(c === cols[0] && span === 'y' && now.ttm ? ['TTM', make('small', {textContent: day(c.date) + '까지'})] : [day(c.date)])); return th; });
      $('table').replaceChildren(...PARTS.map(([title, rows]) => make('tbody', {}, make('tr', {className: 'sheet-head'}, make('th', {scope: 'rowgroup', textContent: title}), ...dates()), ...rows.filter(([k]) => quarter || k !== 'sh_q').map(([key, name, what, how, tone]) => {
        const sub = name[0] === '-', about = !quarter && key === 'sh_g' ? '늘거나 준 비율, %' : what, tr = make('tr', {className: [sub && 'sheet-sub', tone && 'sheet-' + tone].filter(Boolean).join(' ')}, make('th', {scope: 'row'}, make('b', {textContent: sub ? name.slice(1) : name}), ' ', make('small', {textContent: glue(about)})), ...cols.map((c) => make('td', {className: has(c[key]) ? '' : 'none', textContent: show(c[key], how)})));
        tr.dataset.row = key; return tr;
      }))));
      paintTop(cols);
      for (const b of $('spans').children) b.setAttribute('aria-pressed', String(b.dataset.span === span));
      const money = coin(now.currency), price = coin(now.unit), notes = [];
      $('unit').textContent = `${money} 기준. 금액은 천 단위이고 주당 값은 그대로입니다. ▲는 마이너스입니다.`;
      if (now.bank) notes.push('은행은 매출의 대부분이 이자입니다. 이 식은 순이익에 이자수익을 한 번 더 더하므로 CLEAN SURPLUS INCOME과 SURPLUS ROE가 실제보다 훨씬 크게 나옵니다. 은행은 C/A(자본효율)로 보세요.');
      if (cols.some((c) => c.eq < 0)) notes.push('보통주 자본이 마이너스인 기간이 있습니다. 이런 기간의 C/A(자본효율)는 뜻이 없으니 보지 마세요. 자사주를 많이 사들인 회사에서 흔합니다.');
      if (!now.quarters) notes.push('분기 손익을 발표하지 않는 회사라 연간 숫자를 먼저 보여 줍니다.');
      if (now.unit && now.unit !== now.currency) notes.push(`주가는 ${price}, 재무제표는 ${money} 기준입니다.`);
      notes.push(span === 'q' ? '분기 숫자는 석 달치입니다. 증가율은 1년 전 같은 분기와 견준 값입니다. C/A, ROTC, ROIC, PSR도 석 달치 이익과 매출로 계산하므로, 연간 값과 비교할 때는 연간 표를 보세요.' : (now.ttm ? 'TTM은 최근 네 분기를 더한 값입니다. ' : '') + '증가율은 오른쪽 칸과 견준 값입니다.', '장부가치는 가장 오래된 열의 보통주 자본에서 시작하고 배당과 자사주 매입을 빼지 않습니다. 그래서 실제 자본보다 클 수 있습니다. 야후에 없는 숫자는 –로 둡니다.');
      if (quarter) notes.push(cols.length > 5 ? '야후는 최근 다섯 분기만 줍니다. 그 앞은 ' + (now.currency === 'KRW' ? '금융감독원 전자공시(DART)' : '미국 증권거래위원회(SEC) 공시') + '로 채웠고, 야후와 뜻이 같다고 확인된 항목만 넣어 빈칸이 있을 수 있습니다.' : '이 회사는 ' + (now.currency === 'KRW' ? '전자공시(DART)에서 받은 분기 자료가' : '미국 증권거래위원회(SEC)에 분기 재무제표를 내지 않거나 자료가') + ' 없어, 야후가 주는 최근 분기만 보여 줍니다.');
      const lent = cols.filter((c) => c.shAt); if (lent.length) notes.push(`${lent.map((c) => c.date.slice(0, 7).replace('-0', '.').replace('-', '.')).join(', ')} 시가총액과 PSR은 가까운 보고서의 주식 수로 셈했습니다. 그때의 보고서에 주식 수가 없거나, 야후가 우선주를 빼고 주는 때입니다.`);
      if (!now.trend) notes.push('그래프의 PSR은 주가와 재무제표의 통화가 같고, 최근 네 분기 매출을 한 해 넘게 이어서 낼 수 있는 회사만 나옵니다.');
      $('notes').replaceChildren(...notes.map((s) => make('p', {className: 'cap', textContent: s})));
    };
    $('spans').onclick = (e) => { const s = e.target.closest('[data-span]')?.dataset.span; if (s && s !== span) { span = s; paint(); } };
    const fact = (k, v, unit) => make('div', {}, make('dt', {textContent: k}), make('dd', {}, v, ...(unit ? [' ', make('small', {textContent: unit})] : [])));

    const left = (date) => { const t = new Date(), n = Math.round((Date.parse(date) - Date.UTC(t.getFullYear(), t.getMonth(), t.getDate())) / 864e5); return n > 0 ? n + '일 뒤' : n === 0 ? '오늘' : '지남'; };
    /* 내부자 매매: 한 줄 요약을 누르면 목록이 열린다 */
    const ROLE = [[/chief executive|\bceo\b/i, 'CEO'], [/chief financial|\bcfo\b/i, 'CFO'], [/chief operating/i, 'COO'], [/more than 10%|beneficial owner/i, '10% 넘는 대주주'], [/director/i, '이사'], [/president/i, '사장급']], role = (s) => ROLE.find(([r]) => r.test(s))?.[1] ?? '임원';
    const million = (v) => v >= 1e8 ? '$' + (v / 1e8).toLocaleString('en-US', {maximumFractionDigits: 1}) + '억' : v >= 1e4 ? '$' + Math.round(v / 1e4).toLocaleString('en-US') + '만' : '$' + Math.round(v).toLocaleString('en-US');
    const insider = (d, symbol) => {
      const box = $('in'), many = (n, v) => n ? `${n}건${v ? ' ' + million(v) : ''}` : '없음'; box.open = false; box.hidden = false;
      const td = (s, c) => make('td', {textContent: s, className: c ?? ''}), title = (s) => make('summary', {}, make('b', {textContent: '내부자 매매'}), ' ', make('span', {textContent: s}));
      if (!d) return box.replaceChildren(title('자료 없음'), make('p', {className: 'cap', textContent: /\./.test(symbol) ? '내부자 매매 신고는 미국에 상장한 종목만 나옵니다.' : '야후에 이 회사 임원과 대주주의 거래 신고가 없습니다.'}));
      const note = '임원, 이사, 지분 10% 넘는 대주주가 시장에서 직접 사고판 기록입니다. 회사가 준 주식, 증여, 스톡옵션 행사는 뺐습니다. 자기 돈으로 사는 매수는 드물어서 눈여겨볼 만합니다. 매도는 세금이나 생활비 때문일 때도 많아 그것만으로 나쁜 신호는 아닙니다.';
      box.replaceChildren(title(`최근 1년 매수 ${many(d.buys, d.bought)}, 매도 ${many(d.sells, d.sold)}`), make('p', {className: 'cap', textContent: note}),
        ...(d.list.length ? [make('div', {className: 'sheet-inbox'}, make('table', {}, make('thead', {}, make('tr', {}, ...['날짜', '누가', '거래', '주식 수', '금액'].map((s, i) => make('th', {scope: 'col', textContent: s, className: i > 2 ? 'n' : ''})))),
          make('tbody', {}, ...d.list.map((r) => make('tr', {}, td(day(r.date)), make('td', {}, make('b', {textContent: role(r.role)}), ' ', make('small', {textContent: r.who.toLowerCase().replace(/(^|[\s.'-])[a-z]/g, (c) => c.toUpperCase())})), make('td', {}, make('span', {className: r.buy ? 'ok' : 'bad', textContent: r.buy ? '매수' : '매도'}), ...(r.option ? [' ', make('small', {textContent: '옵션 행사 후'})] : [])), td(has(r.shares) ? r.shares.toLocaleString('en-US') : '–', 'n'), td(r.value ? million(r.value) : '–', 'n'))))))] : []),
        ...(d.buys + d.sells > d.list.length ? [make('p', {className: 'cap', textContent: `전체 ${d.buys + d.sells}건 가운데 ${d.list.length}건입니다. 매수를 먼저 넣고 나머지는 최근 매도입니다.`})] : []));
    };

    /* 찾기: 이름으로 찾아 첫 종목을 바로 열고, 나머지는 후보로 보여 준다. 늦게 온 앞 답은 버린다 */
    const go = async (work) => {
      const my = ++turn; $('go').disabled = true; say('야후 파이낸스에서 불러오고 있습니다.');
      let text = ''; try { text = await work(() => my === turn) ?? ''; } catch (e) { console.warn(e); text = '야후 파이낸스에서 자료를 받지 못했습니다. 잠시 뒤 다시 시도해 주세요.'; }
      if (my === turn) { $('go').disabled = false; say(text); }
    };
    const open = async ({symbol, name}, others = [], fresh = () => true) => {
      const d = await ask('/api/sheet?symbol=' + encodeURIComponent(symbol)).catch((e) => { if (e.status === 404) return null; throw e; });
      if (!fresh()) return;
      if (!d) return `${name ?? symbol}(${symbol})은 야후 파이낸스에 재무제표가 없는 종목입니다. ETF나 우선주인지 확인해 보세요.`;
      now = {...d, name: /[가-힣]/.test(name ?? '') ? name : d.name, quarters: d.q.some((c) => has(c.ni))}; span = now.quarters ? span : 'y';
      $('name').replaceChildren(now.name + ' ', make('span', {className: 'tk', textContent: now.symbol})); $('kind').textContent = now.sector ? sector(now.sector) : '';
      const big = (v) => v.toLocaleString('en-US', v < 1e10 ? {minimumFractionDigits: 2, maximumFractionDigits: 2} : {maximumFractionDigits: 0}), price = coin(now.unit), cap = has(now.cap) ? now.cap / 1e8 : null;
      $('facts').replaceChildren(fact('시가총액', cap === null ? '–' : cap.toLocaleString('en-US', {maximumFractionDigits: cap < 100 ? 2 : 0}) + '억', coin(now.unit?.toUpperCase())), fact('주가', has(now.price) ? big(now.price) : '–', price), fact('PER', show(now.per, '2')),
        fact('기관투자자 지분', has(now.inst) ? (now.inst * 100).toFixed(1) + '%' : '–', has(now.insts) ? now.insts.toLocaleString('en-US') + '곳' : ''),
        fact('1년 목표주가', has(now.target) ? big(now.target) : '–', has(now.target) && has(now.price) ? `애널리스트 평균, 지금보다 ${now.target >= now.price ? '+' : '-'}${Math.abs((now.target / now.price - 1) * 100).toFixed(0)}%` : ''),
        fact('다음 실적 발표', now.report ? day(now.report.date) : '–', now.report ? `${left(now.report.date)}, ${now.report.guess ? '예상 날짜' : '확정'}` : ''));
      insider(now.insider, symbol);
      $('else').replaceChildren(...(others.length ? ['다른 종목을 찾으셨나요? ', ...others.slice(0, 5).map((x) => { const b = make('button', {type: 'button', className: 'sheet-other', textContent: `${x.name} ${x.symbol}`}); b.onclick = () => go((f) => open(x, others.filter((y) => y !== x), f)); return b; })] : []));
      $('out').hidden = false; paint(); paintList();
      const top = $('out').getBoundingClientRect().top; if (top < 0 || top > innerHeight / 2) $('out').scrollIntoView();
    };
    $('find').onsubmit = (e) => { e.preventDefault(); const q = $('q').value.trim(); if (!q) return;
      // 휴대폰은 결과를 가리는 키보드를 닫고, 컴퓨터는 다음 티커를 바로 칠 수 있게 글자를 골라 둔다
      if (matchMedia('(pointer: coarse)').matches) $('q').blur(); else $('q').select();
      go(async (fresh) => {
      const found = await ask('/api/find?q=' + encodeURIComponent(q)); if (!fresh()) return;
      return found.length ? open(found[0], found.slice(1), fresh) : `‘${q}’에 맞는 종목을 찾지 못했습니다. 영어 이름이나 티커로도 찾아 보세요.`;
    }); };
    window.dash.onData(paintList); paintList();
  };
  window.sheet = {calc, tab};
})();
