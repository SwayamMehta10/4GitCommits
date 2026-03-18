# Chief-of-Staff AI - Real API Upgrade Plan

## Goal
Take the current demo-first MVP and turn it into a live product with:
- real ingestion from Slack, Gmail, Google Calendar, Jira, and docs
- persistent workspace state in Postgres
- realtime UI updates
- real action execution with approval gates
- richer analytics and visualizations

## Current State
Based on the existing README, the app already has:
- Next.js App Router UI
- a visible four-agent swarm
- deterministic scoring for meeting redundancy, meeting risk, knowledge leaks, and decision confidence
- seeded launch-week demo data
- mock proposal + execution flow
- localStorage persistence for demo state

This means the product logic is already good enough to keep. The missing layers are:
1. live connectors
2. durable storage
3. event ingestion
4. realtime subscriptions
5. production-safe action execution

## Recommended Architecture

### Keep
- `src/lib/orchestrator/swarm.ts`
- `src/lib/orchestrator/intake.ts`
- `src/lib/twin/build-twin.ts`
- existing scoring modules
- current UI screens

### Replace or extend
- replace `load-demo` with connector sync jobs
- replace localStorage as source of truth with Postgres
- replace mock action adapters with provider-specific adapters
- add event/webhook ingestion and background processing

## System Design

### 1. Connectors layer
Create provider adapters with the same shape:

```ts
export interface SourceConnector {
  provider: "slack" | "gmail" | "calendar" | "jira" | "docs";
  initialSync(workspaceId: string): Promise<void>;
  deltaSync(workspaceId: string, cursor?: string): Promise<void>;
  handleWebhook(payload: unknown, headers: Headers): Promise<void>;
}
```

### 2. Normalization layer
Create one canonical event format:

```ts
export type NormalizedSourceEvent = {
  id: string;
  workspaceId: string;
  provider: "slack" | "gmail" | "calendar" | "jira" | "docs";
  externalId: string;
  eventType: string;
  actorId?: string;
  sourceTimestamp: string;
  rawRef?: string;
  threadRef?: string;
  entityRefs?: string[];
  payload: Record<string, unknown>;
};
```

All providers map into this format first. Then the intake/scoring/twin pipeline stays mostly unchanged.

### 3. Persistence layer
Use Postgres as the source of truth.

Tables:
- `users`
- `workspaces`
- `oauth_accounts`
- `connector_state`
- `source_events`
- `emails`
- `meetings`
- `calendar_events`
- `jira_issues`
- `documents`
- `topics`
- `decisions`
- `tasks`
- `risks`
- `agent_runs`
- `action_proposals`
- `action_executions`
- `webhook_deliveries`

Key fields to include:
- `workspace_id`
- `provider`
- `external_id`
- `checksum`
- `last_synced_at`
- `cursor`
- `dedupe_key`
- `approved_by`
- `executed_at`

### 4. Background jobs
Do not run everything inside user-facing requests.

Jobs:
- initial connector sync
- delta sync
- webhook fan-out
- extraction
- scoring recomputation
- twin rebuild
- proposal generation
- scheduled daily digest

### 5. Realtime layer
Add realtime updates to:
- agent run progress
- newly detected risks
- action queue changes
- decision confidence deltas

Two practical patterns:
- SSE for long-running agent runs
- database change subscriptions for dashboard refreshes

## Provider Integrations

### Slack
Use for:
- channel and DM ingestion
- async update suggestions
- posting approved messages

Implementation:
- install a Slack app
- use Events API or Socket Mode for inbound events
- use Conversations API for history backfill
- use `chat.postMessage` for approved outbound actions

Build first:
- subscribe to message events for 1-2 channels
- backfill last 7 days of conversation history
- post async meeting replacement summaries

### Gmail
Use for:
- inbox thread ingestion
- decision/task extraction from email
- follow-up draft generation

Implementation:
- OAuth with offline access
- initial sync for recent messages
- store Gmail history cursor
- use mailbox watch for push-based updates

Build first:
- sync inbox threads from a label or date window
- detect unresolved asks and ownerless follow-ups

### Google Calendar
Use for:
- live meeting ingestion
- meeting overload scoring
- meeting conflict detection
- schedule/cancel suggestions

Implementation:
- initial events sync for primary calendar
- store resource/channel expiration
- renew watch channels on a schedule
- create/update events only after approval

Build first:
- read-only event sync
- detect redundant recurring meetings
- create draft async replacement message

### Jira Cloud
Use for:
- read issue status and blockers
- create issues from approved tasks
- enrich decision confidence using issue states

Implementation:
- initial project sync
- store issue keys and changelog refs
- create issues/comments from approved actions
- consume webhooks if available in your auth mode

Build first:
- read a single project
- create one issue type reliably
- attach decision memo links to created issues

### Docs layer
Pick one first:
- Google Drive/Docs if your team lives in Workspace
- Confluence if your team lives in Atlassian

Use for:
- knowledge leak detection
- documentation coverage
- decision memo generation

Build first:
- read doc metadata + bodies for one space/folder
- create doc stub for undocumented topics

## New API Routes

### OAuth
- `GET /api/connect/slack/start`
- `GET /api/connect/slack/callback`
- `GET /api/connect/google/start`
- `GET /api/connect/google/callback`
- `GET /api/connect/jira/start`
- `GET /api/connect/jira/callback`

### Sync + webhooks
- `POST /api/sync/initial`
- `POST /api/sync/delta`
- `POST /api/webhooks/slack`
- `POST /api/webhooks/google/gmail`
- `POST /api/webhooks/google/calendar`
- `POST /api/webhooks/jira`
- `POST /api/webhooks/drive`

### Agent pipeline
- `POST /api/agents/run`
- `GET /api/agents/stream?runId=...`
- `POST /api/decisions/simulate`
- `POST /api/actions/propose`
- `POST /api/actions/approve`
- `POST /api/actions/execute`

## Action Execution Safety

Every action proposal should have:
- `risk_level`: `low | medium | high`
- `requires_human_approval`: boolean
- `provider`
- `target`
- `preview_payload`
- `execute_payload`
- `undo_supported`

Rules:
- always preview first
- only auto-execute low-risk internal actions if user enables it
- log who approved and what was sent
- keep provider response payloads for audit

## Realtime Features to Add

### High-value live features
1. Live inbox action feed
2. Meeting risk ticker
3. Decision confidence updates when new evidence arrives
4. "What changed since last hour/day" summary
5. Live agent run trace
6. Action queue updates after approval/execution

### Great user moments
- A Slack message lands -> the dashboard updates within seconds
- A recurring meeting becomes redundant -> a warning appears automatically
- A Jira blocker changes -> launch confidence drops in realtime
- A missing doc is created -> knowledge leak disappears live

## New Product Features

### Must-have next
- stakeholder coverage detector
- decision drift detector across email/meetings/Jira/docs
- owner load imbalance detector
- unresolved follow-up aging
- blocker critical-path view
- delta since last run
- source freshness score
- evidence coverage score per decision

### Strong differentiators
- async replacement generator for low-yield meetings
- launch room mode for a specific project
- commitment reliability score by owner/team
- recurring topic detector
- cross-source contradiction detector
- "missing approver" detector
- meeting ROI score
- confidence trend over time

## Visualizations to Add

### 1. Organizational Twin Graph
Nodes:
- people
- topics
- decisions
- tasks
- docs
- risks

Edges:
- owns
- blocks
- discussed_in
- documented_by
- depends_on
- contradicts

### 2. Event Timeline
A time-based lane view showing:
- emails
- meetings
- Slack spikes
- Jira changes
- decision changes
- action executions

### 3. Meeting Load Heatmap
Show:
- day vs hour
- count of meetings
- average redundancy score
- average decision yield

### 4. Confidence Waterfall
For a selected decision:
- evidence coverage
- stakeholder coverage
- blockers
- documentation health
- calendar readiness
- issue readiness

### 5. Knowledge Coverage Map
For each topic:
- discussion frequency
- doc coverage
- owner assigned
- risk level

### 6. Action Throughput Funnel
- proposed
- approved
- executed
- failed
- retried

## Suggested Data Model Changes

```ts
export type ActionProposal = {
  id: string;
  workspaceId: string;
  provider: "slack" | "jira" | "calendar" | "docs" | "gmail";
  type: string;
  title: string;
  rationale: string;
  previewPayload: Record<string, unknown>;
  executePayload: Record<string, unknown>;
  riskLevel: "low" | "medium" | "high";
  requiresHumanApproval: boolean;
  status: "proposed" | "approved" | "rejected" | "executed" | "failed";
  sourceRefs: string[];
};
```

```ts
export type DecisionSignal = {
  decisionId: string;
  evidenceCoverage: number;
  stakeholderCoverage: number;
  blockerPressure: number;
  documentationCoverage: number;
  contradictionScore: number;
  freshnessScore: number;
  confidence: number;
};
```

## AI Layer Changes

Keep deterministic heuristics as guardrails.
Use the model for:
- schema-constrained extraction
- explanation generation
- action draft generation
- conflict summarization
- decision scenario comparison

Do not let the model be the only source of truth for:
- execution safety
- approval requirements
- dedupe
- confidence math

## Best Build Order

### Phase 1 - Make it real
1. Add Postgres and move state out of localStorage
2. Add Google OAuth and sync Calendar + Gmail
3. Add Slack app and basic message ingestion
4. Add Jira read + create issue
5. Replace `load-demo` button with `Connect Workspace` + `Import Demo`

### Phase 2 - Make it live
6. Add webhook receivers / watches
7. Add delta sync cursors
8. Add SSE or database subscriptions for live UI
9. Stream agent run logs into the dashboard
10. Recompute scores incrementally on new events

### Phase 3 - Make it impressive
11. Add twin graph visualization
12. Add meeting heatmap + timeline
13. Add decision waterfall + trend chart
14. Add knowledge coverage map
15. Add launch room / watchlist mode

## Best 2-Week Practical Scope

Week 1:
- Postgres
- OAuth
- Gmail + Calendar sync
- Slack post/read
- Jira create/read
- agent runs persisted

Week 2:
- realtime subscriptions
- live dashboard refresh
- meeting heatmap
- twin graph
- decision trend line
- doc stub creation

## What Not to Do Yet
- do not add every provider at once
- do not auto-send high-risk actions
- do not replace deterministic scoring fully with LLM scoring
- do not build generic enterprise permissions before live ingestion works
- do not overbuild multi-agent autonomy before audit + approval are stable

## Best Immediate Task List

1. Add database + migrations
2. Add OAuth tables and token refresh handling
3. Implement `SlackConnector`
4. Implement `GoogleWorkspaceConnector`
5. Implement `JiraConnector`
6. Persist normalized events
7. Rebuild workspace from persisted events
8. Add live action adapters
9. Add SSE run streaming
10. Add three killer charts

## Three Killer Charts
1. Meeting Load Heatmap
2. Decision Confidence Waterfall
3. Topic Documentation Coverage Matrix

## Definition of Done for the next real version
- user connects at least one real workspace
- dashboard fills with live data
- at least one incoming event updates the UI without refresh
- at least one action can be approved and executed against a real provider
- at least three visualizations reflect live state
- every execution is logged with actor, payload preview, and provider response
