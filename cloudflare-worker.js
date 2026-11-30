  /**
   * Slipstreams HLS Proxy Worker
   *
   * Proxies HLS playlists and media segments from upstream streaming servers,
   * spoofing the required Origin/Referer headers so CORS-restricted servers
   * accept the request. Segment URLs inside .m3u8 playlists are rewritten to
   * route back through this worker.
   *
   * Deploy:
   *   npx wrangler deploy cloudflare-worker.js --name slipstreams-proxy
   *
   * Usage (from the browser):
   *   https://<worker-url>/proxy?url=<encoded-stream-url>&origin=<encoded-allowed-origin>
   */

  const ALLOWED_ORIGINS = [
    'https://slipstreams.space',
    'https://www.slipstreams.space',
    'http://localhost:3000',
    'http://localhost:3001',
  ];

  export default {
    async fetch(request, env, ctx) {
      const url = new URL(request.url);

      // ── CORS preflight ──────────────────────────────────────────────────────
      const requestOrigin = request.headers.get('Origin') || '';
      const corsOrigin = ALLOWED_ORIGINS.includes(requestOrigin)
        ? requestOrigin
        : ALLOWED_ORIGINS[0];

      if (request.method === 'OPTIONS') {
        return new Response(null, {
          status: 204,
          headers: {
            'Access-Control-Allow-Origin': corsOrigin,
            'Access-Control-Allow-Methods': 'GET, OPTIONS',
            'Access-Control-Allow-Headers': 'Range, Content-Type',
            'Access-Control-Max-Age': '86400',
          },
        });
      }

      // ── Only handle /proxy path ─────────────────────────────────────────────
      if (url.pathname !== '/proxy') {
        return new Response('Not found', { status: 404 });
      }

      const targetUrl = url.searchParams.get('url');
      const spoofOrigin = url.searchParams.get('origin') || 'https://domainx.rest';

      if (!targetUrl) {
        return new Response('Missing ?url= parameter', { status: 400 });
      }

      // Decode and validate the target URL
      let decodedUrl;
      try {
        decodedUrl = decodeURIComponent(targetUrl);
        new URL(decodedUrl); // throws if invalid
      } catch {
        return new Response('Invalid target URL', { status: 400 });
      }

      // ── Fetch from upstream with spoofed headers ────────────────────────────
      let upstreamResponse;
      try {
        upstreamResponse = await fetch(decodedUrl, {
          method: 'GET',
          headers: {
            'Origin': spoofOrigin,
            'Referer': spoofOrigin + '/',
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
            'Accept': '*/*',
            'Accept-Language': 'en-US,en;q=0.9',
            ...(request.headers.get('Range') ? { 'Range': request.headers.get('Range') } : {}),
          },
        });
      } catch (err) {
        return new Response(`Upstream fetch failed: ${err.message}`, { status: 502 });
      }

      const contentType = upstreamResponse.headers.get('content-type') || '';
      const isPlaylist =
        contentType.includes('mpegurl') ||
        contentType.includes('x-mpegurl') ||
        decodedUrl.includes('.m3u8') ||
        decodedUrl.endsWith('/v1');

      // ── Rewrite .m3u8 playlist segment URLs ────────────────────────────────
      if (isPlaylist) {
        const text = await upstreamResponse.text();
        const baseUrl = new URL(decodedUrl);
        const workerBase = `${url.origin}/proxy`;

        const rewritten = text
          .split('\n')
          .map((line) => {
            const trimmed = line.trim();
            if (trimmed.startsWith('#') || trimmed === '') return line;

            let segmentUrl;
            try {
              segmentUrl = new URL(trimmed, baseUrl).href;
            } catch {
              return line;
            }

            return `${workerBase}?url=${encodeURIComponent(segmentUrl)}&origin=${encodeURIComponent(spoofOrigin)}`;
          })
          .join('\n');

        return new Response(rewritten, {
          status: upstreamResponse.status,
          headers: {
            'Content-Type': 'application/vnd.apple.mpegurl',
            'Access-Control-Allow-Origin': corsOrigin,
            'Cache-Control': 'no-cache',
          },
        });
      }

      // ── Pass through media segments ─────────────────────────────────────────
      const responseHeaders = new Headers();
      responseHeaders.set('Access-Control-Allow-Origin', corsOrigin);

      for (const header of ['content-type', 'content-length', 'content-range', 'accept-ranges']) {
        const val = upstreamResponse.headers.get(header);
        if (val) responseHeaders.set(header, val);
      }

      return new Response(upstreamResponse.body, {
        status: upstreamResponse.status,
        headers: responseHeaders,
      });
    },
  };
