# Chief-of-Staff AI

Demo-first coordination intelligence for product, engineering, and ops teams.

This app turns seeded launch-week communication into a visible AI chief-of-staff workflow:
- normalize emails, meetings, calendar events, docs, and Jira issues
- extract commitments, blockers, decisions, and open questions
- build a lightweight organizational twin
- detect coordination debt such as redundant meetings, risky meetings, weak decisions, and undocumented topics
- propose low-risk actions with explicit human approval

The current MVP is optimized for a polished local demo and works without external credentials. When `OPENROUTER_API_KEY` is present, the visible agent narratives can run through OpenRouter; if not, the app falls back to deterministic scoring and seeded data.

## What Was Built

The implementation now includes:
- a Next.js App Router app with routes for the dashboard, twin view, decision simulator, and action queue
- a visible four-agent swarm:
  `Intake Agent`, `Twin Agent`, `Decision Agent`, and `Action Agent`
- deterministic extraction and scoring logic for:
  cross-source task and decision extraction,
  meeting redundancy,
  meeting risk,
  knowledge leaks,
  and decision confidence
- a seeded launch-week demo workspace that reliably produces:
  one redundant meeting,
  one risky underprepared meeting,
  one pricing-exception knowledge leak,
  one low-to-medium confidence launch decision,
  and multiple mock action proposals
- API endpoints for loading the demo, rerunning agents, simulating decisions, proposing actions, and executing approved actions
- unit tests plus a Playwright smoke test for the main demo flow

## Product Flow

1. `Load Demo Workspace` triggers the orchestrator.
2. The orchestrator normalizes the seeded sources and extracts structured insights.
3. The organizational twin is built from people, topics, decisions, tasks, docs, and risks.
4. Scoring modules generate:
   meeting overload alerts,
   meeting risk alerts,
   knowledge leak alerts,
   and decision simulations.
5. The action system creates preview-first proposals such as:
   Slack async updates,
   Jira memo tasks,
   decision memos,
   and calendar changes.
6. The UI surfaces agent runs, risks, and proposals, and requires explicit approval before execution.

## Key Features

### Dashboard
- weekly summary and launch narrative
- KPI cards for commitments, risky decisions, redundant meetings, underprepared meetings, and undocumented topics
- visible agent swarm cards with artifacts and run summaries
- dedicated panels for meeting overload, meeting risk, knowledge leaks, and decision pressure

### Organizational Twin
- grouped topic board with linked sources and tasks
- people/ownership panel
- document coverage panel
- risk register derived from meeting, knowledge, and decision signals

### Decision Simulator
- confidence score
- explanation factors
- missing stakeholders
- missing evidence
- blockers
- safer alternative when confidence is low

### Action Queue
- preview-first proposals
- approve / reject / execute flow
- mock execution log

## Architecture

Core files:
- [`src/lib/orchestrator/swarm.ts`](/Users/pragyan/Desktop/devhacks/src/lib/orchestrator/swarm.ts): main orchestrator and visible agent run assembly
- [`src/lib/orchestrator/intake.ts`](/Users/pragyan/Desktop/devhacks/src/lib/orchestrator/intake.ts): normalization, extraction, dedupe, confidence shaping
- [`src/lib/twin/build-twin.ts`](/Users/pragyan/Desktop/devhacks/src/lib/twin/build-twin.ts): digital twin construction
- [`src/lib/scoring/meeting-redundancy.ts`](/Users/pragyan/Desktop/devhacks/src/lib/scoring/meeting-redundancy.ts): meeting overload detector
- [`src/lib/scoring/meeting-risk.ts`](/Users/pragyan/Desktop/devhacks/src/lib/scoring/meeting-risk.ts): underprepared meeting detector
- [`src/lib/scoring/knowledge-leak.ts`](/Users/pragyan/Desktop/devhacks/src/lib/scoring/knowledge-leak.ts): undocumented topic detection
- [`src/lib/scoring/decision-confidence.ts`](/Users/pragyan/Desktop/devhacks/src/lib/scoring/decision-confidence.ts): decision simulator
- [`src/lib/actions/proposals.ts`](/Users/pragyan/Desktop/devhacks/src/lib/actions/proposals.ts): action proposal generation
- [`src/lib/ai/runtime.ts`](/Users/pragyan/Desktop/devhacks/src/lib/ai/runtime.ts): OpenRouter runtime plus deterministic fallback
- [`src/types/domain.ts`](/Users/pragyan/Desktop/devhacks/src/types/domain.ts): shared domain model

UI files:
- [`src/components/app/dashboard-screen.tsx`](/Users/pragyan/Desktop/devhacks/src/components/app/dashboard-screen.tsx)
- [`src/components/twin/twin-screen.tsx`](/Users/pragyan/Desktop/devhacks/src/components/twin/twin-screen.tsx)
- [`src/components/decisions/decision-screen.tsx`](/Users/pragyan/Desktop/devhacks/src/components/decisions/decision-screen.tsx)
- [`src/components/actions/actions-screen.tsx`](/Users/pragyan/Desktop/devhacks/src/components/actions/actions-screen.tsx)
- [`src/components/providers/workspace-provider.tsx`](/Users/pragyan/Desktop/devhacks/src/components/providers/workspace-provider.tsx)

Demo data:
- [`src/data/demo/emails.json`](/Users/pragyan/Desktop/devhacks/src/data/demo/emails.json)
- [`src/data/demo/meetings.json`](/Users/pragyan/Desktop/devhacks/src/data/demo/meetings.json)
- [`src/data/demo/calendar.json`](/Users/pragyan/Desktop/devhacks/src/data/demo/calendar.json)
- [`src/data/demo/jira.json`](/Users/pragyan/Desktop/devhacks/src/data/demo/jira.json)
- [`src/data/demo/docs.json`](/Users/pragyan/Desktop/devhacks/src/data/demo/docs.json)

## API Routes

- `POST /api/workspace/load-demo`
- `POST /api/agents/run`
- `POST /api/decisions/simulate`
- `POST /api/actions/propose`
- `POST /api/actions/execute`

## Local Development

Requirements:
- Node.js
- npm

Install dependencies:

```bash
npm install
```

Start the app:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## OpenRouter Configuration

The app works without credentials, but if you want live agent narratives through OpenRouter, set:

```bash
OPENROUTER_API_KEY=...
OPENROUTER_MODEL=...
```

Optional:

```bash
OPENROUTER_BASE_URL=...
OPENROUTER_HTTP_REFERER=...
OPENROUTER_X_TITLE=...
```

If these are missing or the model returns invalid output, the app falls back to deterministic logic.

## Scripts

```bash
npm run dev
npm run lint
npm test
npm run build
npm run test:ui
```

## Testing

Current coverage includes:
- scoring and swarm unit tests in [`tests/scoring.test.ts`](/Users/pragyan/Desktop/devhacks/tests/scoring.test.ts) and [`tests/swarm.test.ts`](/Users/pragyan/Desktop/devhacks/tests/swarm.test.ts)
- browser smoke test in [`tests/ui/demo-smoke.spec.ts`](/Users/pragyan/Desktop/devhacks/tests/ui/demo-smoke.spec.ts)

The smoke test verifies:
- loading the demo workspace
- seeing visible agent output
- opening the action queue
- approving an action
- executing it through the mock adapter

## Notes

- Actions are mock-executed in this MVP; there is no live Slack or Jira integration yet.
- The app persists the loaded workspace in `localStorage` for a smoother demo loop.
- The product is intentionally seeded and deterministic first, so the demo stays reliable even without external services.

## Good Next Features

Useful next additions:
- decision drift detector across docs, email, meetings, and Jira
- stakeholder coverage detector for weak decisions
- delta-since-last-run view
- richer risk register filters
- optional pasted-text intake in addition to demo loading
