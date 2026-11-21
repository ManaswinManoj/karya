// Shared types for the workflow graph, runs and the harness.

export type NodeKind =
  | 'trigger' | 'action' | 'function' | 'ai_step' | 'branch'
  | 'parallel' | 'wait' | 'approval' | 'loop' | 'subflow' | 'speech';

export type TaskClass = 'classify' | 'extract' | 'draft' | 'reason' | 'summarise' | 'translate';

export type SideEffect = 'read' | 'internal_write' | 'external_send' | 'money' | 'delete';

export interface GraphNode {
  id: string;
  kind: NodeKind;
  next?: string;                       // default next node id
  // trigger
  source?: string;
  // action
  action?: string;                     // e.g. "email.reply"
  inputs?: Record<string, string>;     // values may be {{templates}}
  idempotency?: string;
  // function
  fn?: string;                         // name of a registered pure transform
  // ai_step
  task?: TaskClass;
  instruction?: string;
  tools?: string[];
  maxTurns?: number;
  budgetUsd?: number;
  output?: string[];                   // required keys of the JSON output
  inputFrom?: string;                  // state path to read the step's input from (default: the trigger's text)
  fieldMap?: string;                   // extraction driven by the business's field map (value = default preset)
  checks?: ('grounding' | 'brand' | 'policy')[];
  writes?: string;                     // state key to store output under
  // branch
  on?: string;                         // state path to switch on
  cases?: Record<string, string>;      // value -> node id ("default" allowed)
  // parallel
  branches?: string[];
  // wait
  seconds?: number;
  // approval
  draftFrom?: string;                  // state path holding the draft text
  // loop
  over?: string;                       // state path of an array
  body?: string;                       // node id run per item
  maxItems?: number;
  // subflow
  automationId?: string;
  targetsFrom?: string;                // subflow: state path holding the template ids to hand off to
  catalogue?: boolean;                 // ai_step: give the model the workspace's installed automations to choose from
}

export interface Graph {
  start: string;
  nodes: GraphNode[];
}

export type RunStatus = 'queued' | 'running' | 'waiting' | 'waiting_approval' | 'done' | 'failed' | 'stopped';

export interface StepLog {
  node: string;
  kind: NodeKind;
  status: 'ok' | 'skipped' | 'error' | 'paused' | 'denied';
  note: string;                        // plain-language story line
  costUsd?: number;
  tokens?: number;
  model?: string;
  at: string;
}

export interface RunState {
  input: Record<string, unknown>;
  vars: Record<string, unknown>;
  tainted: boolean;                    // run has read untrusted content
  costUsd: number;
  credits: number;
  steps: StepLog[];
  cursor: string | null;               // next node to execute
  resumeAt?: number;                   // epoch ms for waits
  approvalId?: string;
}

export interface PolicyContext {
  tenant: { maxDiscount: number; allowedDomains: string[] };
  tainted: boolean;
  approvedByHuman: boolean;
  autonomy: 0 | 1 | 2 | 3;
  threadParticipants: string[];
}

export type PolicyDecision = { effect: 'allow' | 'approve' | 'deny'; reason: string };
