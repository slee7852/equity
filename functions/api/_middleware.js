// /api 아래의 모든 기능 앞에서 승인된 회원인지 확인한다. 회원만 읽을 수 있는 pages 표가 읽히면 회원이다
const SITE = {url: 'https://kwkbenlfuwssigyxpsog.supabase.co', key: 'sb_publishable_mmlQxw7C60yRrD4w70XMaw_c1VdSUEo'};   // config.js와 같은 공개 값

export const onRequest = async ({request, next}) => {
  const Authorization = request.headers.get('Authorization') ?? '';
  if (!Authorization.startsWith('Bearer ')) return new Response(null, {status: 401});
  try {
    const r = await fetch(SITE.url + '/rest/v1/pages?select=name&limit=1', {headers: {apikey: SITE.key, Authorization}, signal: AbortSignal.timeout(8000)});
    if (r.status === 401) return new Response(null, {status: 401});
    if (!r.ok) return new Response(null, {status: 502});
    if (!(await r.json()).length) return new Response(null, {status: 403});
  } catch { return new Response(null, {status: 502}); }
  return next();
};
