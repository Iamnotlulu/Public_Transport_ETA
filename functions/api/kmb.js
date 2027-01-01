export async function onRequestGet(context) {
  const reqUrl = new URL(context.request.url);
  const action = reqUrl.searchParams.get('action') || '';
  const target = reqUrl.searchParams.get('url') || '';
  const cb = reqUrl.searchParams.get('callback') || '';

  let body = JSON.stringify({ data: [] });
  let cacheSeconds = 20;

  try {
    if (action === 'nearby') {
      const lat = parseFloat(reqUrl.searchParams.get('lat'));
      const lng = parseFloat(reqUrl.searchParams.get('lng'));
      const rad = Math.max(parseFloat(reqUrl.searchParams.get('radius')) || 500, 1200);

      if (!isNaN(lat) && !isNaN(lng)) {
        const res = await fetch('https://data.etabus.gov.hk/v1/transport/kmb/stop', {
          headers: { 'User-Agent': 'HK-iPad2-Dashboard/1.0' },
          cf: { cacheTtl: 3600, cacheEverything: true }
        });
        if (res.ok) {
          const json = await res.json();
          const list = (json && json.data) ? json.data : [];
          const cosLat = Math.cos((lat * Math.PI) / 180);
          const hit = [];
          for (let i = 0; i < list.length; i++) {
            const s = list[i];
            const dLat = (parseFloat(s.lat) - lat) * 111320;
            const dLng = (parseFloat(s.long) - lng) * 111320 * cosLat;
            if (Math.sqrt(dLat * dLat + dLng * dLng) <= rad) {
              hit.push(s);
            }
          }
          body = JSON.stringify({ data: hit });
          cacheSeconds = 300;
        }
      }
    } else if (target.startsWith('https://data.etabus.gov.hk/')) {
      const isStaticList = target.endsWith('/stop') || target.includes('/route/');
      cacheSeconds = isStaticList ? 3600 : 20;
      const res = await fetch(target, {
        headers: { 'User-Agent': 'HK-iPad2-Dashboard/1.0' },
        cf: { cacheTtl: cacheSeconds, cacheEverything: true }
      });
      if (res.ok) {
        body = await res.text();
      } else {
        body = JSON.stringify({ error: 'Upstream HTTP ' + res.status, data: [] });
        cacheSeconds = 5;
      }
    } else {
      return new Response(JSON.stringify({ error: 'Only data.etabus.gov.hk is allowed', data: [] }), {
        status: 400,
        headers: { 'Content-Type': 'application/json; charset=utf-8' }
      });
    }
  } catch (err) {
    body = JSON.stringify({ error: String(err), data: [] });
    cacheSeconds = 5;
  }

  const headers = {
    'Cache-Control': 'public, max-age=' + cacheSeconds
  };

  if (cb && /^[A-Za-z0-9_$.]+$/.test(cb)) {
    headers['Content-Type'] = 'application/javascript; charset=utf-8';
    return new Response(cb + '(' + body + ');', { status: 200, headers });
  }

  headers['Content-Type'] = 'application/json; charset=utf-8';
  return new Response(body, { status: 200, headers });
}
