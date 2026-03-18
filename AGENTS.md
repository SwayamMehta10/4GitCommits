# AGENTS.md

## Repository mission
Build a **hackathon-grade AI Chief-of-Staff** for product / engineering / operations teams.

The app should ingest emails, meeting transcripts, and calendar snapshots; build a lightweight **organizational digital twin**; surface coordination debt; improve decision quality; and execute low-risk routine tasks with explicit human approval.

This repository is **demo-first**. Optimize for a polished 3-minute demo, strong storytelling, and reliable local execution.

---

## What this product is
This is **not** a generic meeting summarizer.

This product should feel like a **coordination intelligence system** that answers:
- What commitments were made?
- Which meetings are redundant?
- Which topics are turning into tribal knowledge?
- Which decisions are weak or risky?
- What routine task should be executed next?

**Positioning line:**
> Turn communication chaos into a living map of commitments, decisions, and knowledge gaps — then act on it.

---

## Primary user and demo scenario
### Primary user
- Product manager
- Engineering manager
- Founder
- Chief of Staff / ops lead

### Primary scenario
A launch / sprint operations workflow where a team has:
- recurring meetings
- email threads with legal / pricing / launch coordination
- a crowded calendar
- a few Jira issues
- important decisions that are partially documented

The demo should show that the system understands the week, detects coordination issues, and proposes or executes the right next action.

---

## Success criteria
A judge should be able to do the following in under 3 minutes:
1. Load demo data or paste sample text.
2. See extracted summaries, decisions, tasks, owners, blockers, and open questions.
3. See at least **one redundant meeting** alert.
4. See at least **one knowledge leak / tribal knowledge** alert.
5. Simulate at least **one decision** and receive a confidence score plus explanation.
6. Preview at least **one executable action** such as:
   - create Jira task
   - draft Slack async update
   - generate a decision memo
   - suggest cancel / shorten a meeting
7. Confirm the action in a human-in-the-loop flow.

---

## Non-goals
Do **not** spend hackathon time on these unless everything core is already complete:
- full OAuth for Gmail / Google Calendar / Slack / Jira
- multi-tenant auth / RBAC
- production-grade permissions
- background job infrastructure
- real-time inbox sync
- vector database / retrieval stack
- perfect AI accuracy
- autonomous action without explicit confirmation

Prefer **seeded demo data + strong UX** over broken integrations.

---

## Technical direction
If bootstrapping from scratch, use:
- **Frontend:** Next.js (App Router) + TypeScript + Tailwind CSS
- **State:** lightweight local state (React state / Zustand if truly needed)
- **API layer:** Next.js route handlers or server actions
- **Charts / graph:** React Flow or simple node/timeline UI if faster
- **Storage:** local JSON / SQLite / simple file-backed store for demo purposes
- **Testing:** minimal unit tests for scoring logic

### Reliability rule
The app must work **without external credentials**.

If `OPENAI_API_KEY` or third-party credentials are missing, the app must fall back to:
- deterministic heuristics
- local seeded data
- mock adapters for Slack / Jira / calendar actions

---

## Product architecture
Implement the system as a small set of modules. This can be done with functions and services; do not over-engineer real autonomous agents.

### 1. Intake / normalization layer
Input sources:
- email thread
- meeting transcript
- calendar events
- optional docs / notes
- optional Jira snapshot

Normalize everything into a shared event model.

### 2. Extraction layer
Extract:
- summary
- decisions
- action items
- owners
- due dates
- blockers
- recurring topics
- confidence

Use AI if available, but require deterministic fallback behavior.

### 3. Digital twin layer
Build a lightweight organizational twin containing:
- people
- projects
- meetings
- email threads
- topics
- decisions
- tasks
- documents
- risks

### 4. Insight layer
Generate:
- meeting overload / redundancy alerts
- knowledge leak alerts
- decision simulation and confidence
- suggested next actions

### 5. Execution layer
Preview actions and require explicit user confirmation before any simulated or real execution.

---

## Core features to implement

### Feature 1: Cross-source summarization and extraction
For any input source, extract a structured result.

#### Minimum output shape
```ts
export type ExtractedInsight = {
  summary: string;
  decisions: Array<{
    id: string;
    text: string;
    status: 'tentative' | 'confirmed' | 'blocked';
    confidence: number;
    topicIds: string[];
    sourceIds: string[];
  }>;
  tasks: Array<{
    id: string;
    title: string;
    owner?: string;
    dueDate?: string;
    status: 'open' | 'in_progress' | 'done' | 'blocked';
    confidence: number;
    sourceIds: string[];
  }>;
  blockers: string[];
  openQuestions: string[];
  topics: string[];
};
```

#### Important behavior
- Deduplicate tasks across sources when they are semantically similar.
- Raise confidence when a task or decision appears in multiple sources.
- Lower confidence when there is no owner, no date, or contradictory language.

---

### Feature 2: Meeting overload detector
Flag meetings that are likely redundant or should be async.

#### Inputs
- recent meeting history
- attendee overlap
- topic overlap
- decision yield
- action-item yield
- calendar density

#### Heuristic scoring (recommended)
Use a score from 0 to 100.

Suggested starting weights:
- +25 if topic overlap with prior meetings is high
- +20 if attendee overlap is above 70%
- +20 if last two related meetings produced no new decisions
- +15 if prior action items remain mostly incomplete
- +20 if agenda is largely status updates / FYIs

#### Output example
```ts
export type MeetingAlert = {
  meetingId: string;
  score: number; // 0-100
  verdict: 'keep' | 'shorten' | 'merge' | 'async' | 'cancel';
  reasons: string[];
  suggestedAsyncMessage?: string;
};
```

#### UX requirement
Each alert must explain **why** the meeting was flagged and offer a concrete recommendation.

---

### Feature 3: Knowledge leak detector
A knowledge leak is when an important topic is repeatedly discussed but not properly documented.

#### Detection signals
A topic should be flagged when:
- it appears in multiple sources
- it drives decisions or tasks
- it has weak or missing documentation
- it may not have a clear owner

#### Suggested starting heuristic
Flag a topic when:
- topic appears in >= 3 sources across >= 2 source types
- linked document count == 0
- task count or decision count for that topic > 0
- optional boost if no owner is found

#### Output example
```ts
export type KnowledgeLeakAlert = {
  topicId: string;
  topic: string;
  score: number; // 0-100
  sources: string[];
  missingArtifacts: string[];
  recommendedOwner?: string;
  recommendedDocTitle: string;
};
```

#### Expected action
Provide a button to generate a **decision memo / doc stub** for the topic.

---

### Feature 4: Decision simulator
This is the main “judgment” feature.

A user should be able to select or paste a decision like:
- launch Friday vs next Tuesday
- keep / cancel a recurring meeting
- ship limited beta vs full rollout
- approve a process change

The simulator should return:
- confidence score
- why confidence is high / low
- missing stakeholders
- missing evidence
- blockers
- safer alternative or fallback option

#### Suggested confidence formula
Use deterministic logic even if AI is unavailable.

Recommended factors:
- evidence coverage
- stakeholder coverage
- blocker resolution
- owner clarity
- contradiction penalty

Example formula:
```ts
confidence =
  0.30 * evidenceCoverage +
  0.25 * stakeholderCoverage +
  0.20 * blockerResolution +
  0.15 * ownerClarity +
  0.10 * (1 - contradictionPenalty);
```

Each factor should be normalized to `0..1`.

#### Output example
```ts
export type DecisionSimulation = {
  decisionId: string;
  confidence: number; // 0..1
  explanation: string[];
  missingStakeholders: string[];
  missingEvidence: string[];
  blockers: string[];
  recommendedAlternative?: string;
};
```

#### UX requirement
Show a clear “why” panel. This feature must feel like a decision-quality assistant, not just a confidence number.

---

### Feature 5: Action execution with approval
Support a small set of routine actions.

#### MVP actions
- draft Slack async update
- create Jira task (real API if fast, otherwise mock adapter)
- generate decision memo markdown
- suggest cancel / shorten a meeting

#### Rules
- Always preview before execution.
- Require explicit confirmation.
- Log what was proposed and what was executed.
- Prefer mocked adapters if live APIs slow development.

#### Output example
```ts
export type ActionProposal = {
  id: string;
  type: 'slack_draft' | 'jira_task' | 'decision_memo' | 'calendar_change';
  title: string;
  payloadPreview: Record<string, unknown>;
  rationale: string[];
  status: 'proposed' | 'approved' | 'executed' | 'failed';
};
```

---

## Required UI screens

### 1. Dashboard (required)
This is the home screen and the most important screen.

Show:
- high-level summary of the week
- action items count
- risky decisions count
- redundant meetings count
- undocumented topics count
- action queue

This screen should immediately communicate “Chief-of-Staff.”

### 2. Organizational Twin view (required)
Show a visual or structured representation of:
- sources
- topics
- decisions
- tasks
- docs
- risks

A graph is nice, but a timeline / grouped panel is acceptable if faster and clearer.

### 3. Decision Simulator view (required)
Show:
- selected decision
- confidence score
- explanation bullets
- missing evidence / stakeholder coverage
- recommended safer path

### 4. Action Queue view (required)
Show:
- proposed actions
- preview content
- approve / reject buttons
- execution log

### 5. Intake / Demo Loader (highly recommended)
Support either:
- pasted text inputs
- or a one-click “Load Demo Workspace” button

A demo loader is strongly recommended.

---

## Demo data requirements
Seed the repo with one clean, realistic workspace.

### Demo story
A team is preparing a product launch.

Artifacts should include:
- Monday launch sync transcript
- Tuesday pricing / legal email thread
- recurring launch meetings in calendar
- a small Jira issue list
- at least one topic that is repeatedly discussed but undocumented
- at least one decision that is risky to make this week

### Expected insights from demo data
The app should detect all of these:
- one launch sync instance is redundant and should be async
- “pricing exception” or similar topic is tribal knowledge / undocumented
- “launch Friday” has low-to-medium confidence
- a Jira task should be created for a decision memo or blocker resolution
- a Slack async update should be drafted to replace one meeting

### Demo button behavior
Include a button such as:
- `Load Demo Workspace`

That should hydrate the entire interface with compelling data immediately.

---

## Suggested project structure
Use something close to this unless the existing repo already dictates otherwise:

```text
src/
  app/
    page.tsx
    twin/page.tsx
    decisions/[id]/page.tsx
    actions/page.tsx
    api/
  components/
    dashboard/
    twin/
    decisions/
    actions/
    intake/
  data/
    demo/
      emails.json
      meetings.json
      calendar.json
      jira.json
      docs.json
  lib/
    ai/
      extract.ts
      prompts.ts
    twin/
      buildTwin.ts
    scoring/
      meetingRedundancy.ts
      knowledgeLeak.ts
      decisionConfidence.ts
    actions/
      slack.ts
      jira.ts
      docs.ts
    adapters/
      mock/
  types/
    domain.ts
```

---

## Data model guidance
Use simple domain types. Do not over-model.

Suggested entities:
```ts
type SourceKind = 'email' | 'meeting' | 'calendar' | 'doc' | 'jira';

type Person = {
  id: string;
  name: string;
  role?: string;
};

type Topic = {
  id: string;
  label: string;
  ownerId?: string;
};

type Decision = {
  id: string;
  text: string;
  status: 'tentative' | 'confirmed' | 'blocked';
  topicIds: string[];
  sourceIds: string[];
};

type Task = {
  id: string;
  title: string;
  ownerId?: string;
  dueDate?: string;
  status: 'open' | 'in_progress' | 'done' | 'blocked';
  sourceIds: string[];
  topicIds: string[];
};

type Document = {
  id: string;
  title: string;
  topicIds: string[];
  status: 'draft' | 'final' | 'missing';
};
```

---

## AI usage guidelines
If an AI model is used:
- Prefer structured outputs.
- Keep prompts in source control.
- Request JSON-shaped outputs.
- Add parsing guards and fallback logic.
- Never make UI success depend entirely on model output.

### Mandatory fallback
If no AI credentials are available:
- parse demo data deterministically
- use keyword / rule-based topic extraction
- preserve all major demo flows

The app must still be demoable without external services.

---

## UX and design guidance
The UI should feel like a clean internal operations tool.

### Design priorities
- fast to understand
- visually crisp
- minimal clutter
- enterprise dashboard aesthetic
- strong card hierarchy
- good empty states
- clear badges for risk / confidence / status

### Helpful UI patterns
- confidence pills
- “why this is flagged” expandable drawer
- source chips showing which email / meeting triggered an insight
- action preview modals
- one-click load demo workspace

Avoid over-animating.

---

## Build order
Follow this order unless the repository already has strong scaffolding.

### Phase 1: Scaffold
- Create app shell, routes, and shared types.
- Add demo data files.
- Add a `Load Demo Workspace` flow.

### Phase 2: Extraction + twin
- Normalize demo sources.
- Build extracted insight objects.
- Build digital twin data structure.

### Phase 3: Scoring and insights
- Implement meeting overload logic.
- Implement knowledge leak logic.
- Implement decision simulation logic.

### Phase 4: UI
- Dashboard
- Twin view
- Decision simulator
- Action queue

### Phase 5: Actions
- Add action proposal system.
- Add preview / confirm flow.
- Add mock Slack / Jira / doc generation adapters.

### Phase 6: Polish
- Improve labels and explanation copy.
- Make sure the demo story is obvious.
- Add loading / error / empty states.
- Add at least minimal tests for scoring logic.

---

## Definition of done
The MVP is done when all of the following are true:
- The app runs locally with no external credentials.
- Demo data can be loaded in one click.
- The dashboard shows extracted tasks, decisions, and risks.
- At least one meeting is flagged as redundant.
- At least one knowledge leak is flagged.
- At least one decision can be simulated with explanations.
- At least one action can be previewed and executed via mock or real adapter.
- The UI looks coherent and demo-ready.

---

## Code quality rules
- Use TypeScript throughout.
- Keep domain logic in `lib/`, not inside UI components.
- Keep components reasonably small and composable.
- Prefer pure functions for scoring logic.
- Add comments only where needed to clarify non-obvious choices.
- Avoid dead code and speculative abstractions.

### Before finalizing work
Run, if available:
- `pnpm lint`
- `pnpm test`
- `pnpm build`

If those scripts do not exist yet, create appropriate equivalents as part of the scaffold.

---

## If blocked
If implementation details are ambiguous, prefer choices that improve:
1. demo clarity
2. local reliability
3. visible product intelligence
4. human-in-the-loop trust

When forced to choose, cut integrations before cutting the core story.

---

## One-line pitch to preserve throughout the build
> We do not just summarize work. We detect coordination debt before it slows the team down.
