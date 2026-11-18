// MCP server (JSON-RPC 2.0 over HTTP, streamable-HTTP style single response).
// Lets Claude, ChatGPT, Cursor or any MCP client use a workspace's automations and knowledge.
// Auth: Bearer kar_... API key, which must belong to the workspace in the URL.
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { DB } from './db.ts';
import { sha256 } from './crypto.ts';
import { startRun, getBrand } from './runner.ts';
import { search, templateById, planById } from '../../../packages/core/src/index.ts';

const TOOLS = [
  { name: 'list_automations', description: 'List the automations installed in this business workspace.', inputSchema: { type: 'object', properties: {} }, readOnly: true },
  { name: 'search_knowledge', description: "Search the business's own documents and facts.", inputSchema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] }, readOnly: true },
  { name: 'get_brand_facts', description: 'Get the brand voice, rules and facts for this business.', inputSchema: { type: 'object', properties: {} }, readOnly: true },
  { name: 'list_pending_approvals', description: 'List drafts waiting for a human to approve.', inputSchema: { type: 'object', properties: {} }, readOnly: true },
  { name: 'run_automation', description: 'Start an automation with an input. Anything that sends, pays or deletes still waits for human approval under the workspace policy.', inputSchema: { type: 'object', properties: { automation_id: { type: 'string' }, input: { type: 'object' } }, required: ['automation_id'] }, readOnly: false },
];

export async function handleMcp(db: DB, req: IncomingMessage, res: ServerResponse, wsId: string, body: any) {
  const reply = (status: number, payload: unknown) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(payload)); };
  if (req.method !== 'POST') return reply(405, { error: 'use POST' });
  const auth = String(req.headers.authorization ?? '');
  const key = auth.startsWith('Bearer kar_') ? db.prepare('SELECT workspace_id FROM api_keys WHERE key_hash = ?').get(sha256(auth.slice(7))) as any : null;
  if (!key || key.workspace_id !== wsId) return reply(401, { jsonrpc: '2.0', id: body?.id ?? null, error: { code: -32001, message: 'invalid API key for this workspace' } });
  const w = db.prepare('SELECT plan FROM workspaces WHERE id = ?').get(wsId) as any;
  const feats = planById(w.plan).features;
  const canWrite = feats.includes('mcp');
  if (!canWrite && !feats.includes('mcp_read')) return reply(403, { jsonrpc: '2.0', id: body?.id ?? null, error: { code: -32002, message: 'MCP is available from the Starter plan' } });

  const ok = (result: unknown) => reply(200, { jsonrpc: '2.0', id: body.id, result });
  const err = (code: number, message: string) => reply(200, { jsonrpc: '2.0', id: body?.id ?? null, error: { code, message } });
  const text = (v: unknown) => ok({ content: [{ type: 'text', text: typeof v === 'string' ? v : JSON.stringify(v, null, 2) }] });

  if (!body || body.jsonrpc !== '2.0' || typeof body.method !== 'string') return err(-32600, 'invalid request');
  if (body.method.startsWith('notifications/')) { res.writeHead(202); return res.end(); }
  switch (body.method) {
    case 'initialize':
      return ok({ protocolVersion: '2025-06-18', capabilities: { tools: { listChanged: false } }, serverInfo: { name: 'karya', version: '1.0.0' } });
    case 'ping': return ok({});
    case 'tools/list':
      return ok({ tools: TOOLS.filter((t) => canWrite || t.readOnly).map(({ readOnly, ...t }) => ({ ...t, annotations: { readOnlyHint: readOnly } })) });
    case 'tools/call': {
      const { name, arguments: args = {} } = body.params ?? {};
      const tool = TOOLS.find((t) => t.name === name);
      if (!tool) return err(-32602, `unknown tool ${name}`);
      if (!tool.readOnly && !canWrite) return err(-32002, 'running automations over MCP needs the Growth plan');
      try {
        if (name === 'list_automations') return text((db.prepare('SELECT id, template_id, name, status, autonomy FROM automations WHERE workspace_id = ?').all(wsId) as any[]).map((a) => ({ ...a, outcome: templateById(a.template_id)?.outcome })));
        if (name === 'search_knowledge') return text(search(db.prepare('SELECT id, doc_id AS docId, text FROM chunks WHERE workspace_id = ?').all(wsId) as any[], String(args.query ?? ''), 5).map((h) => ({ id: h.id, text: h.text })));
        if (name === 'get_brand_facts') { const b = getBrand(db, wsId); return text({ business: b.businessName, voice: b.voice, signoff: b.signoff, rules: b.rules, facts: b.facts }); }
        if (name === 'list_pending_approvals') return text(db.prepare("SELECT id, automation_id, draft, reason, risk, created_at FROM approvals WHERE workspace_id = ? AND status = 'pending'").all(wsId));
        if (name === 'run_automation') {
          const runId = startRun(db, wsId, String(args.automation_id ?? ''), typeof args.input === 'object' && args.input ? { ...args.input, via: 'mcp' } : { via: 'mcp' });
          return text({ runId, note: 'Started. Sends and payments wait in Approvals unless the automation is on auto-send.' });
        }
      } catch (e: any) {
        return ok({ isError: true, content: [{ type: 'text', text: e.message }] });
      }
      return err(-32603, 'tool failed');
    }
    default: return err(-32601, `method not found: ${body.method}`);
  }
}
