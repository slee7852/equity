// 로그인하고, 승인된 회원이면 화면과 자료를 받아 연다. 이 파일에는 투자 규칙이나 숫자가 없다.
(() => {
  const {url, key} = window.SITE, $ = (id) => document.getElementById(id), KEEP = 'family-session', PROOF = 'family-proof';
  const HERE = location.origin + location.pathname;
  let session = null;
  const gate = (say, ...show) => { $('gate').hidden = false; $('dash-root').hidden = true; $('say').textContent = say; for (const b of ['google', 'again', 'check', 'other']) $(b).hidden = !show.includes(b); };
  const load = () => { try { return JSON.parse(localStorage.getItem(KEEP)); } catch { return null; } };
  const keep = (s) => { session = s && {access: s.access_token, refresh: s.refresh_token, until: Date.now() + s.expires_in * 1000, id: s.user.id}; if (session) localStorage.setItem(KEEP, JSON.stringify(session)); else localStorage.removeItem(KEEP); };
  class Out extends Error {}                         // 로그인이 풀림
  const auth = async (path, body) => {
    const r = await fetch(url + '/auth/v1/' + path, {method: 'POST', headers: {apikey: key, 'Content-Type': 'application/json'}, body: JSON.stringify(body)});
    if (r.status >= 400 && r.status < 500 && r.status !== 429) throw new Out();
    if (!r.ok) throw new Error('auth ' + r.status);
    return r.json();
  };
  // 갱신 표는 한 번만 쓸 수 있어서, 탭이 여러 개여도 한 곳에서만 새로 받는다
  const renew = () => { const run = async () => { session = load() ?? session; if (session && session.until - Date.now() > 60000) return; if (!session) throw new Out(); keep(await auth('token?grant_type=refresh_token', {refresh_token: session.refresh})); }; return navigator.locks ? navigator.locks.request(KEEP, run) : run(); };
  // ‘/’로 시작하는 주소는 이 사이트의 서버 기능(functions/api), 나머지는 자료 저장소다
  const call = async (path, opt = {}, again = true) => {
    if (!session || session.until - Date.now() < 60000) await renew();
    const r = await fetch(path[0] === '/' ? path : url + '/rest/v1/' + path, {...opt, headers: {apikey: key, Authorization: 'Bearer ' + session.access, 'Content-Type': 'application/json', ...opt.headers}});
    if (r.status === 401 && again) { session.until = 0; localStorage.setItem(KEEP, JSON.stringify(session)); await renew(); return call(path, opt, false); }
    if (r.status === 401) throw new Out();
    if (!r.ok) throw Object.assign(new Error(path.split('?')[0] + ' ' + r.status), {status: r.status});
    return r.status === 204 || r.headers.get('content-length') === '0' ? null : r.text().then((t) => t ? JSON.parse(t) : null);
  };
  const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const login = async (pick) => {
    const proof = b64(crypto.getRandomValues(new Uint8Array(48))), hash = b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(proof)));
    sessionStorage.setItem(PROOF, proof);
    location.assign(url + '/auth/v1/authorize?' + new URLSearchParams({provider: 'google', redirect_to: HERE, code_challenge: hash, code_challenge_method: 's256', ...(pick ? {prompt: 'select_account'} : {})}));
  };
  const logout = async () => { try { await fetch(url + '/auth/v1/logout?scope=local', {method: 'POST', headers: {apikey: key, Authorization: 'Bearer ' + session.access}}); } catch { /* 인터넷이 끊겨도 이 기기에서는 나간다 */ } keep(null); location.replace(HERE); };

  /* 화면이 쓰는 도구: 자료 읽기, 계산, 그리기, 저장 */
  const start = (pages, shared, mine) => {
    const store = {}, calcs = {}, draws = [], ons = [], cache = new Map(), of = (kind) => mine.filter((m) => m.kind === kind).map((m) => ({...m.row, id: m.id}));
    for (const d of shared) store[d.id] = d.rows;
    const own = () => { for (const k of ['positions', 'trades', 'closed']) store[k] = of(k); };
    own();
    // 목록 밖 보유 종목의 시세와 점검은 본인 자료에만 있다. 공용 자료 뒤에 붙인다
    for (const k of ['stocks', 'long', 'filings']) store[k] = [...(store[k] ?? []), ...of('extra_' + k).map(({id, ...r}) => r).filter((r) => !(store[k] ?? []).some((s) => s.ticker === r.ticker))];
    store.long_alike = of('alike');
    const get = (id) => {
      if (id in store) return {status: 'ok', data: store[id]};
      if (cache.has(id)) return cache.get(id);
      if (!(id in calcs)) return {status: 'missing', data: []};
      const c = calcs[id], g = c.inputs.map(get), bad = g.find((x) => x.status !== 'ok');
      const r = bad ? {status: bad.status, data: []} : {status: 'ok', data: c.fn(...g.map((x) => x.data))}; cache.set(id, r); return r;
    };
    const paint = (n) => draws.filter((d) => !n || d.n === n).forEach((d) => document.querySelectorAll(`[data-draw="${d.n}"]`).forEach((e) => { if (e.closest('[hidden]')) return; try { d.f(e); } catch (x) { console.error(d.n, x); } }));
    const refresh = () => { cache.clear(); ons.forEach((f) => { try { f(); } catch (x) { console.error(x); } }); paint(); };
    window.dash = {data: get, calc: (id, c) => { calcs[id] = c; }, draw: (n, f) => { if (f) draws.push({n, f}); else paint(n); }, onData: (f) => ons.push(f), colors: ['var(--c1)', 'var(--c2)', 'var(--c3)'], setLink: (id) => { history.pushState(null, '', '#' + id); refresh(); }, refresh};
    const kindOf = (p) => p.split('/').at(-2), at = (kind, id) => `mine?owner=eq.${session.id}&kind=eq.${kind}&id=eq.${encodeURIComponent(id)}`;
    const put = async (kind, id, row) => { await call('mine?on_conflict=owner,kind,id', {method: 'POST', headers: {Prefer: 'resolution=merge-duplicates,return=minimal'}, body: JSON.stringify({owner: session.id, kind, id, row})}); mine = [...mine.filter((m) => m.kind !== kind || m.id !== id), {kind, id, row}]; own(); refresh(); };
    const cut = async (kind, id) => { await call(at(kind, id), {method: 'DELETE', headers: {Prefer: 'return=minimal'}}); mine = mine.filter((m) => m.kind !== kind || m.id !== id); own(); refresh(); };
    const collection = (p) => { const kind = kindOf(p); return {
      add: (row) => put(kind, crypto.randomUUID(), row),
      doc: (id) => ({set: (row) => put(kind, id, row), update: (row) => put(kind, id, {...mine.find((m) => m.kind === kind && m.id === id)?.row, ...row}),
        delete: () => cut(kind, id)}),
    }; };
    window.door = {list: () => call('rpc/door', {method: 'POST', body: '{}'}), set: (who, let_in) => call('rpc/door_set', {method: 'POST', body: JSON.stringify({who, let_in})})};
    window.claude = {use: async (n) => n === 'db' ? {collection} : {id: async () => session.id}};
    const text = Object.fromEntries(pages.map((p) => [p.name, p.text]));
    const style = document.createElement('style'); style.textContent = text['app.css']; document.head.append(style);
    $('dash-root').innerHTML = text['page.html']; document.title = '투자 대시보드'; $('gate').hidden = true; $('dash-root').hidden = false;
    try { window.sheet.tab({ask: call, saved: () => of('sheet'), put: (id, row) => put('sheet', id, row), cut: (id) => cut('sheet', id)}); } catch (x) { console.error('sheet', x); }
    for (const n of ['base.js', 'long.js', 'short.js', 'hold.js', 'rules.js', 'learn.js', 'top.js', 'world.js', 'big.js', 'door.js']) new Function(text[n])();
    $('log-out').addEventListener('click', logout);
    refresh(); let t; addEventListener('resize', () => { clearTimeout(t); t = setTimeout(refresh, 120); });
  };
  const enter = async () => {
    gate('불러오고 있습니다.');
    try {
      // 처음 온 계정이면 이때 승인 요청이 남는다
      const {state, email} = await call('rpc/ask_in', {method: 'POST', body: '{}'});
      if (state === 'wait') return gate(`${email} 계정으로 이용을 신청했습니다. 관리자가 승인하면 바로 이용할 수 있습니다.`, 'check', 'other');
      if (state === 'full') return gate('승인을 기다리는 사람이 너무 많아 요청을 남기지 못했습니다. 관리자에게 알려 주세요.', 'check', 'other');
      if (state !== 'ok') return gate(`${email} 계정은 이용할 수 없습니다. 관리자에게 문의해 주세요.`, 'other');
      start(...await Promise.all([call('pages?select=name,text'), call('datasets?select=id,rows&id=not.like.book_*'), call('mine?select=kind,id,row')]));
    } catch (e) {
      if (e instanceof Out) { keep(null); return gate('로그인이 풀렸습니다. 다시 로그인해 주세요.', 'google'); }
      console.error(e); gate('불러오지 못했습니다. 잠시 뒤 다시 시도해 주세요.', 'again');
    }
  };
  $('google').onclick = () => login(false); $('other').onclick = () => { keep(null); login(true); }; $('check').onclick = enter; $('again').onclick = () => { if (session) enter(); else location.replace(HERE); };
  (async () => {
    const q = new URLSearchParams(location.search), code = q.get('code'), proof = sessionStorage.getItem(PROOF);
    if (q.has('code') || q.has('error')) history.replaceState(null, '', location.pathname);
    if (code && proof) {
      sessionStorage.removeItem(PROOF);
      try { keep(await auth('token?grant_type=pkce', {auth_code: code, code_verifier: proof})); } catch { return gate('로그인을 마치지 못했습니다. 다시 로그인해 주세요.', 'google'); }
    } else if (q.has('error')) return gate('로그인이 취소되었거나 허용되지 않았습니다.', 'google', 'other');
    else session = load();
    if (session) return enter();
    gate('승인된 회원만 이용할 수 있습니다. 처음이면 Google 계정으로 로그인해 이용을 신청해 주세요.', 'google');
  })();
})();
