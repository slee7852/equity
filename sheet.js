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
      <section class="my-band" id="sheet-out" hidden><div class="sheet-top"><div><h2 id="sheet-name"></h2><p class="cap" id="sheet-kind"></p></div><button type="button" class="my-btn" id="sheet-keep"></button></div>
      <dl class="sheet-facts" id="sheet-facts"></dl><p class="cap" id="sheet-else"></p>
      <details class="sheet-in" id="sheet-in"></details>
      <div class="sheet-bar"><div class="sheet-spans" id="sheet-spans" role="group" aria-label="기간"><button type="button" class="my-btn" data-span="q">분기</button><button type="button" class="my-btn" data-span="y">연간</button></div><p class="cap" id="sheet-unit"></p></div>
      <div class="sheet-scroll" tabindex="0" role="region" aria-label="재무표"><table class="sheet-table" id="sheet-table"></table></div><div class="sheet-notes" id="sheet-notes"></div></section>`;
    document.getElementById('tab-long').before(button); document.getElementById('long').after(panel);
    const $ = (id) => document.getElementById('sheet-' + id), say = (s) => { $('say').textContent = s; };
    let now = null, span = 'q', turn = 0, psrOpen = false;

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

    /* PSR 그래프: 표의 PSR을 누르면 바로 아래 줄에 펼치고, 다시 누르면 접는다 */
    const psrButton = () => { const b = make('button', {type: 'button', className: 'psr-open'}, make('b', {textContent: 'PSR'}), make('span', {})); b.onclick = () => { psrOpen = !psrOpen; showTrend(); }; label(b); return b; };
    const label = (b) => { b.setAttribute('aria-expanded', String(psrOpen)); b.lastChild.textContent = psrOpen ? '그래프 접기' : '그래프 보기'; };
    // 사업 확인: 사고팔라는 말이 아니라 있는 사실만 적는다. 이익률은 1년 전보다 2%p 넘게 달라졌을 때만 변한 것으로 본다
    const NAME = {op: '영업이익률', ni: '순이익률'}, moved = (gap) => gap < -2 ? '하락' : gap > 2 ? '상승' : '유지';
    const quarter = (d) => `${+d.slice(0, 4)}년 ${+d.slice(5, 7)}월 분기`;
    const check = (t, pct, up) => {
      if (![t.grow, t.margin, t.marginOld].every(has)) return {poor: false, biz: ['작년과 견줄 자료가 모자라 판단하지 않습니다.']};
      const m = NAME[t.by], red = t.by === 'op' ? '영업적자' : '적자', black = t.by === 'op' ? '영업흑자' : '흑자', gap = t.margin - t.marginOld, g = Math.round(t.grow), less = g < 0, loss = Math.round(t.margin) < 0, was = Math.round(t.marginOld) < 0, fall = !loss && gap < -2;
      const word = loss ? red + (!was ? ' 전환' : gap > 2 ? ' 줄어듦' : gap < -2 ? ' 커짐' : ' 지속') : was ? black + ' 전환' : `${m} ${moved(gap)}`;
      const why = [less && ['매출이 줄고', '매출이 줄어든'], loss ? [, was ? `${red}가 이어지는` : `${red}로 돌아선`] : fall && [, `${m}이 떨어진`]].filter(Boolean), poor = why.length > 0;
      const net = t.net - t.netOld, apart = t.by === 'op' && has(t.net) && has(t.netOld) && moved(net) !== moved(gap) && Math.abs(net - gap) > 3;
      const note = t.by === 'ni' ? '영업이익률을 1년 전과 견줄 자료가 없어 순이익률로 봅니다.' : apart ? `순이익률은 1년 전 ${pct(t.netOld)}, 지금 ${pct(t.net)}로 흐름이 다릅니다. 일회성 손익이나 세금의 영향일 수 있습니다.` : '';
      return {poor, biz: [make('b', {textContent: `매출 ${less ? '감소' : g ? '증가' : '유지'}, ${word}`}), ` ${quarter(t.biz.at(-1).q)} 매출은 작년 같은 분기보다 ${up(t.grow)}, 최근 1년 ${m}은 1년 전 ${pct(t.marginOld)}, 지금 ${pct(t.margin)}입니다.${poor ? ` ${why.length > 1 ? why[0][0] + ' ' + why[1][1] : why[0][1]} 까닭을 확인하세요.` : ''}`, ...(note ? [make('small', {textContent: note})] : [])]};
    };
    const showTrend = () => {
      const row = $('table').querySelector('[data-row=psr]'), b = row.querySelector('button'); $('trend')?.remove(); if (!b) return; label(b); if (!psrOpen) return;
      const t = now.trend, x1 = (v) => v.toFixed(v < 1 ? 2 : 1), pct = (v) => (v < 0 && Math.round(v) ? '-' : '') + Math.abs(Math.round(v)) + '%', state = t.now < t.lo ? '평소보다 낮음' : t.now > t.hi ? '평소보다 높음' : '평소 범위 안';
      const up = (v) => (Math.round(v) > 0 ? '+' : '') + pct(v), {poor, biz} = check(t, pct, up);
      const plot = make('div', {className: 'psr-plot'}), at = make('p', {className: 'cap psr-at'}), box = make('div', {className: 'psr-box'},
        make('p', {className: 'psr-say'}, make('b', {textContent: state}), ` 지금 ${x1(t.now)}배, 평소 범위 ${x1(t.lo)}~${x1(t.hi)}배. 이 기간의 ${t.rank}%가 지금보다 낮았습니다.`), plot, at,
        make('p', {className: 'psr-biz' + (poor ? ' poor' : '')}, make('span', {textContent: '사업 확인'}), ...biz),
        make('p', {className: 'cap', textContent: `PSR과 이익률은 최근 1년 실적 기준이라 분기 표의 숫자(석 달 기준)와 다릅니다. 분기 표의 증가율은 작년이 아니라 바로 앞 분기와 견준 값입니다. 평소 범위는 ${day(t.d[0])}부터의 가운데 절반입니다.${t.v.length < 104 ? ' 자료가 2년이 안 되어 참고만 하세요.' : ''}`}),
        make('p', {className: 'cap', textContent: '매매 신호가 아닙니다. 2013~2026년 S&P 500 시험에서 PSR이 낮을 때 사고 높을 때 파는 방법은 계속 보유보다 낫지 않았습니다.'}));
      const tr = make('tr', {id: 'sheet-trend'}, make('td', {colSpan: row.cells.length}, box)); row.after(tr); drawTrend(plot, at, t, x1, pct, up);
    };
    const drawTrend = (plot, at, t, x1, pct, up) => {
      const W = plot.clientWidth, P = 184, SUB = 128, H = P + 2 * SUB + 26, L = 44, R = 74, T = 28, B = H - P; if (!W) return;
      const NS = 'http://www.w3.org/2000/svg', el = (tag, a, text) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); if (text) e.textContent = text; return e; };
      const time = t.d.map((d) => Date.parse(d)), a = Math.min(...t.v), b = Math.max(...t.v), pad = (b - a) * .08 || 1, x = (ms) => L + (ms - time[0]) / (time.at(-1) - time[0]) * (W - L - R), y = (v) => H - B - (v - a + pad) / (b - a + 2 * pad) * (H - T - B), top = y(t.hi), low = y(t.lo), tight = Math.max(0, 15 - (low - top)) / 2;
      const svg = el('svg', {viewBox: `0 0 ${W} ${H}`, width: W, height: H, tabindex: 0, role: 'img', 'aria-label': `위에서부터 PSR, 매출 성장률, ${NAME[t.by]}. 주마다 계산한 PSR은 지금 ${x1(t.now)}배, 평소 범위 ${x1(t.lo)}배에서 ${x1(t.hi)}배. 왼쪽과 오른쪽 화살표로 날짜별 값을 봅니다`});
      svg.append(el('rect', {class: 'psr-band', x: L, y: top, width: W - L - R, height: Math.max(1, low - top)}), el('text', {x: L - 6, y: top + 4 - tight, 'text-anchor': 'end'}, x1(t.hi)), el('text', {x: L - 6, y: low + 4 + tight, 'text-anchor': 'end'}, x1(t.lo)));
      for (let k = +t.d[0].slice(0, 4) + 1; k <= +t.d.at(-1).slice(0, 4); k++) { const p = x(Date.parse(k + '-01-01')); if (p > L + 14) svg.append(el('line', {class: 'psr-tick', x1: p, x2: p, y1: T, y2: H - 22}), el('text', {x: p, y: H - 6, 'text-anchor': 'middle'}, String(k))); }
      const cross = el('line', {class: 'psr-cross', y1: T, y2: H - 22}), dot = el('circle', {class: 'psr-dot', r: 4}), end = y(t.now); for (const e of [cross, dot]) e.style.display = 'none';
      svg.append(cross, el('path', {class: 'psr-line', d: t.v.map((v, i) => (i && time[i] - time[i - 1] < 21 * 864e5 ? 'L' : 'M') + x(time[i]).toFixed(1) + ',' + y(v).toFixed(1)).join('')}), dot, el('circle', {class: 'psr-dot', r: 5, cx: x(time.at(-1)), cy: end}), el('text', {class: 'psr-now', x: x(time.at(-1)) + 10, y: end + 5}, '지금 ' + x1(t.now)));
      svg.append(el('text', {class: 'psr-title', x: 0, y: 14}, 'PSR, 배'));
      // 아래 두 칸: 분기마다 막대 하나, 막대마다 숫자 하나. PSR과 날짜를 맞춰 놓는다
      const MEAN = {g: '그 분기 매출이 작년 같은 분기보다 몇 % 늘었는지', op: '최근 1년 매출 100 가운데 본업으로 남긴 이익', ni: '최근 1년 매출 100 가운데 마지막에 남은 순이익'}, bars = [];
      [['g', '매출 성장률'], ['m', NAME[t.by]]].forEach(([k, name], n) => {
        const o = P + n * SUB, p = t.biz.filter((c) => has(c[k])), set = el('g', {class: 'psr-set'}); svg.append(set);
        set.append(el('text', {class: 'psr-title', x: 0, y: o + 18}, name + ', %'), el('text', {class: 'psr-mean', x: 0, y: o + 36}, MEAN[k === 'g' ? 'g' : t.by])); if (!p.length) return void set.append(el('text', {x: L, y: o + 80}, '자료 없음'));
        const X = (c) => x(Date.parse(c.d)), all = p.map((c) => c[k]), hi = Math.max(...all, 0), lo = Math.min(...all, 0), y0 = o + 60, y1 = o + (lo < 0 ? 104 : 116), yy = (v) => y1 - (v - lo) / ((hi - lo) || 1) * (y1 - y0), wide = Math.min(26, Math.max(6, Math.min(...p.slice(1).map((c, i) => X(c) - X(p[i])), 40) * .6));
        const step = Math.min(40, ...p.slice(1).map((c, i) => X(c) - X(p[i]))), size = Math.max(8.4, Math.min(12, 12 * step / (Math.max(...all.map((v) => String(Math.round(v)).length)) * 8.4)));   // 숫자가 길고 막대가 좁으면 글자를 줄인다
        p.forEach((c, i) => { const v = c[k], up0 = Math.round(v) >= 0, last = i === p.length - 1 ? ' last' : '', bar = el('rect', {class: 'psr-bar' + last, x: X(c) - wide / 2, width: wide, y: Math.min(yy(v), yy(0)), height: Math.max(1.5, Math.abs(yy(v) - yy(0)))}); bars.push([bar, c.d]); set.append(bar, el('text', {class: 'psr-num' + last, x: X(c), y: up0 ? yy(Math.max(v, 0)) - 5 : yy(v) + 14, 'text-anchor': 'middle', style: `font-size:${size.toFixed(1)}px`}, String(Math.round(v) || 0))); });
        set.append(el('line', {class: 'psr-zero', x1: L, x2: W - R + wide / 2, y1: yy(0), y2: yy(0)}));
      });
      const then = (d) => t.biz.findLast((c) => c.d <= d), told = (d) => { const c = then(d), w = c ? [has(c.g) && `매출 성장률 ${up(c.g)}`, has(c.m) && `최근 1년 ${NAME[t.by]} ${pct(c.m)}`].filter(Boolean) : []; return w.length ? `, ${quarter(c.q)} ${w.join(', ')}` : ''; };
      let i = -1; const hint = '회색 띠가 평소 범위입니다. 막대는 분기마다 하나이고 맨 오른쪽이 최근입니다. 대면 날짜별 값이 나옵니다.', mark = (n) => { i = n; const on = n >= 0; for (const e of [cross, dot]) e.style.display = on ? '' : 'none'; const c = on && then(t.d[n]); for (const [e, d] of bars) e.classList.toggle('on', !!c && c.d === d); at.textContent = on ? `${day(t.d[n])} PSR ${x1(t.v[n])}배${told(t.d[n])}` : hint; if (on) { const p = x(time[n]); cross.setAttribute('x1', p); cross.setAttribute('x2', p); dot.setAttribute('cx', p); dot.setAttribute('cy', y(t.v[n])); } };
      const near = (e) => { const ms = time[0] + (e.clientX - svg.getBoundingClientRect().left - L) / (W - L - R) * (time.at(-1) - time[0]); let n = 0; time.forEach((m, k) => { if (Math.abs(m - ms) < Math.abs(time[n] - ms)) n = k; }); mark(n); };
      svg.onpointermove = svg.onpointerdown = near; svg.onpointerleave = (e) => { if (e.pointerType === 'mouse') mark(-1); }; svg.onblur = () => mark(-1);
      svg.onkeydown = (e) => { const step = {ArrowLeft: -1, ArrowRight: 1}[e.key]; if (step) { e.preventDefault(); mark(Math.max(0, Math.min(time.length - 1, (i < 0 ? time.length - 1 : i) + step))); } };
      mark(-1); plot.replaceChildren(svg);
    };
    let wide = 0; new ResizeObserver(([e]) => { const w = Math.round(e.contentRect.width); if (w && w !== wide) { wide = w; if (psrOpen && now) showTrend(); } }).observe($('table').parentElement);

    /* 그리기 */
    const paint = () => {
      // 2023년 분기는 2024년의 증가율을 내는 데만 쓰고 보여 주지 않는다
      const quarter = span === 'q', cols = quarter ? calc(now.q, true).filter((c, i) => i < 5 || c.date >= '2024-02-15') : calc([now.ttm, ...now.y].filter(Boolean)), dates = () => cols.map((c) => { const th = make('th', {scope: 'col'}); th.append(...(c === cols[0] && span === 'y' && now.ttm ? ['TTM', make('small', {textContent: day(c.date) + '까지'})] : [day(c.date)])); return th; });
      $('table').replaceChildren(...PARTS.map(([title, rows]) => make('tbody', {}, make('tr', {className: 'sheet-head'}, make('th', {scope: 'rowgroup', textContent: title}), ...dates()), ...rows.filter(([k]) => quarter || k !== 'sh_q').map(([key, name, what, how, tone]) => {
        const sub = name[0] === '-', about = !quarter && key === 'sh_g' ? '늘거나 준 비율, %' : what, tr = make('tr', {className: [sub && 'sheet-sub', tone && 'sheet-' + tone].filter(Boolean).join(' ')}, make('th', {scope: 'row'}, key === 'psr' && now.trend ? psrButton() : make('b', {textContent: sub ? name.slice(1) : name}), ' ', make('small', {textContent: glue(about)})), ...cols.map((c) => make('td', {className: has(c[key]) ? '' : 'none', textContent: show(c[key], how)})));
        tr.dataset.row = key; return tr;
      }))));
      if (psrOpen) showTrend();
      for (const b of $('spans').children) b.setAttribute('aria-pressed', String(b.dataset.span === span));
      const money = coin(now.currency), price = coin(now.unit), notes = [];
      $('unit').textContent = `${money} 기준. 금액은 천 단위이고 주당 값은 그대로입니다. ▲는 마이너스입니다.`;
      if (now.bank) notes.push('은행은 매출의 대부분이 이자입니다. 이 식은 순이익에 이자수익을 한 번 더 더하므로 CLEAN SURPLUS INCOME과 SURPLUS ROE가 실제보다 훨씬 크게 나옵니다. 은행은 C/A(자본효율)로 보세요.');
      if (cols.some((c) => c.eq < 0)) notes.push('보통주 자본이 마이너스인 기간이 있습니다. 이런 기간의 C/A(자본효율)는 뜻이 없으니 보지 마세요. 자사주를 많이 사들인 회사에서 흔합니다.');
      if (!now.quarters) notes.push('분기 손익을 발표하지 않는 회사라 연간 숫자를 먼저 보여 줍니다.');
      if (now.unit && now.unit !== now.currency) notes.push(`주가는 ${price}, 재무제표는 ${money} 기준입니다.`);
      notes.push(span === 'q' ? '분기 숫자는 석 달치입니다. 증가율은 1년 전 같은 분기와 견준 값입니다. C/A, ROTC, ROIC, PSR도 석 달치 이익과 매출로 계산하므로, 연간 값과 비교할 때는 연간 표를 보세요.' : (now.ttm ? 'TTM은 최근 네 분기를 더한 값입니다. ' : '') + '증가율은 오른쪽 칸과 견준 값입니다.', '장부가치는 가장 오래된 열의 보통주 자본에서 시작하고 배당과 자사주 매입을 빼지 않습니다. 그래서 실제 자본보다 클 수 있습니다. 야후에 없는 숫자는 –로 둡니다.');
      if (quarter) notes.push(cols.length > 5 ? '야후는 최근 다섯 분기만 줍니다. 그 앞은 미국 증권거래위원회(SEC) 공시로 채웠고, 야후와 뜻이 같다고 확인된 항목만 넣어 빈칸이 있을 수 있습니다.' : '이 회사는 미국 증권거래위원회(SEC)에 분기 재무제표를 내지 않거나 자료가 없어, 야후가 주는 최근 분기만 보여 줍니다.');
      if (!now.trend) notes.push('PSR 그래프는 주가와 재무제표의 통화가 같고, 최근 네 분기 매출을 한 해 넘게 이어서 낼 수 있는 회사만 나옵니다.');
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
