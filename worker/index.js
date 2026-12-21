/**
 * Folio Studio — Cloudflare Workers + D1 Backend API
 * Auto-saves notebooks & folders for cross-device internet access.
 */

function corsHeaders(origin) {
  return {
    'Access-Control-Allow-Origin': origin || '*',
    'Access-Control-Allow-Methods': 'GET, PUT, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400'
  };
}

function jsonResponse(data, status = 200, origin = '*') {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...corsHeaders(origin)
    }
  });
}

function sanitizeWorkspace(raw) {
  const ws = String(raw || 'default').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '-').slice(0, 64);
  return ws || 'default';
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '*';
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    try {
      // Health check
      if (url.pathname === '/' || url.pathname === '/api/health') {
        return jsonResponse({
          ok: true,
          service: 'folio-studio-cloudflare-backend',
          storage: env.DB ? 'd1' : (env.FOLIO_KV ? 'kv' : 'none'),
          timestamp: Date.now()
        }, 200, origin);
      }

      const workspace = sanitizeWorkspace(url.searchParams.get('workspace'));

      // GET /api/state?workspace=<id>
      if (url.pathname === '/api/state' && request.method === 'GET') {
        if (env.DB) {
          const row = await env.DB.prepare(
            'SELECT state_json, updated_at FROM workspaces WHERE id = ?'
          ).bind(workspace).first();
          if (!row) {
            return jsonResponse({ workspace, updatedAt: 0, state: null }, 200, origin);
          }
          return jsonResponse({
            workspace,
            updatedAt: row.updated_at,
            state: JSON.parse(row.state_json)
          }, 200, origin);
        }
        if (env.FOLIO_KV) {
          const raw = await env.FOLIO_KV.get(`ws:${workspace}`);
          if (!raw) return jsonResponse({ workspace, updatedAt: 0, state: null }, 200, origin);
          return jsonResponse(JSON.parse(raw), 200, origin);
        }
        return jsonResponse({ error: 'No D1 or KV binding configured' }, 500, origin);
      }

      // PUT /api/state?workspace=<id>
      if (url.pathname === '/api/state' && request.method === 'PUT') {
        const body = await request.json();
        if (!body || !body.state || typeof body.state !== 'object') {
          return jsonResponse({ error: 'Invalid payload: missing state object' }, 400, origin);
        }
        const updatedAt = Number(body.updatedAt) || Date.now();
        const stateJson = JSON.stringify(body.state);

        if (env.DB) {
          await env.DB.prepare(
            `INSERT INTO workspaces (id, state_json, updated_at)
             VALUES (?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET state_json = excluded.state_json, updated_at = excluded.updated_at`
          ).bind(workspace, stateJson, updatedAt).run();
          return jsonResponse({ ok: true, workspace, updatedAt }, 200, origin);
        }
        if (env.FOLIO_KV) {
          await env.FOLIO_KV.put(`ws:${workspace}`, JSON.stringify({ workspace, updatedAt, state: body.state }));
          return jsonResponse({ ok: true, workspace, updatedAt }, 200, origin);
        }
        return jsonResponse({ error: 'No D1 or KV binding configured' }, 500, origin);
      }

      return jsonResponse({ error: 'Not found' }, 404, origin);
    } catch (err) {
      return jsonResponse({ error: String(err && err.message ? err.message : err) }, 500, origin);
    }
  }
};
