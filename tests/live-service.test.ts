import assert from "node:assert/strict";
import test from "node:test";
import {
  createSeededLiveWorkspace,
  executeLiveAction,
  updateActionApproval,
} from "@/lib/live/service";

test("seeded live workspace sync produces a persisted live snapshot", async () => {
  const { snapshot } = await createSeededLiveWorkspace({});

  assert.equal(snapshot.workspaceMode, "live");
  assert.ok(snapshot.connectorStates.length >= 4);
  assert.ok(snapshot.connectorStates.every((state) => state.status === "connected"));
  assert.ok(snapshot.sourceEvents.length > 0);
  assert.ok(snapshot.syncJobs.length > 0);
  assert.ok(snapshot.actionProposals.every((proposal) => proposal.workspaceId === snapshot.workspaceId));
});

test("live slack actions execute after approval through the adapter path", async () => {
  const { snapshot } = await createSeededLiveWorkspace({});
  const slackProposal = snapshot.actionProposals.find(
    (proposal) => proposal.provider === "slack"
  );

  assert.ok(slackProposal);

  const approved = await updateActionApproval({
    workspaceId: snapshot.workspaceId,
    actionId: slackProposal.id,
    status: "approved",
    actor: "Test Operator",
  });

  assert.equal(approved?.status, "approved");

  const result = await executeLiveAction({
    workspaceId: snapshot.workspaceId,
    actionId: slackProposal.id,
  });

  assert.equal(result.proposal.status, "executed");
  assert.equal(result.logEntry.provider, "slack");
  assert.match(result.logEntry.message, /slack adapter/i);
});

test("preview-only providers stay blocked even after approval", async () => {
  const { snapshot } = await createSeededLiveWorkspace({});
  const previewOnlyProposal = snapshot.actionProposals.find(
    (proposal) => proposal.provider === "calendar" || proposal.provider === "docs"
  );

  assert.ok(previewOnlyProposal);

  await updateActionApproval({
    workspaceId: snapshot.workspaceId,
    actionId: previewOnlyProposal.id,
    status: "approved",
  });

  const result = await executeLiveAction({
    workspaceId: snapshot.workspaceId,
    actionId: previewOnlyProposal.id,
  });

  assert.equal(result.proposal.status, "failed");
  assert.match(result.logEntry.message, /preview-only/i);
});
