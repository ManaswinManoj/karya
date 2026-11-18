// Policy Engine: plain code decides allow / approve / deny for every tool call.
// The model can never talk its way past this.
import type { PolicyContext, PolicyDecision, SideEffect } from './types.ts';

export interface ToolCall {
  action: string;
  sideEffect: SideEffect;
  args: Record<string, unknown>;
}

const emailsIn = (v: unknown): string[] =>
  String(v ?? '').split(/[,;]+/).map((s) => s.trim().toLowerCase()).filter(Boolean);

export function decide(call: ToolCall, ctx: PolicyContext): PolicyDecision {
  // 1. Money and deletes always need a human, at every autonomy level.
  if ((call.sideEffect === 'money' || call.sideEffect === 'delete') && !ctx.approvedByHuman)
    return { effect: 'approve', reason: `${call.sideEffect} actions always need human approval` };

  // 2. Discounts above the tenant limit are denied outright.
  const pct = Number(call.args.discountPercent ?? 0);
  if (pct > ctx.tenant.maxDiscount)
    return { effect: 'deny', reason: `discount ${pct}% is above this business's limit of ${ctx.tenant.maxDiscount}%` };

  if (call.sideEffect === 'external_send') {
    const to = emailsIn(call.args.to);
    // 3. Tainted runs (read untrusted content) may only reply to people already in the thread.
    if (ctx.tainted) {
      const allowed = new Set(ctx.threadParticipants.map((p) => p.toLowerCase()));
      const outsiders = to.filter((t) => !allowed.has(t));
      if (outsiders.length) return { effect: 'deny', reason: `blocked send to ${outsiders.join(', ')}: not in the original conversation` };
    }
    // 4. Optional domain allowlist for outbound email.
    if (ctx.tenant.allowedDomains.length) {
      const bad = to.filter((t) => t.includes('@') && !ctx.tenant.allowedDomains.some((d) => t.endsWith('@' + d) || ctx.threadParticipants.includes(t)));
      if (bad.length) return { effect: 'deny', reason: `domain not allowed: ${bad.join(', ')}` };
    }
    // 5. Autonomy ladder: L0/L1 need a human before anything leaves.
    if (ctx.autonomy < 2 && !ctx.approvedByHuman) return { effect: 'approve', reason: 'outgoing message waits for approval at this autonomy level' };
  }
  return { effect: 'allow', reason: 'within policy' };
}
