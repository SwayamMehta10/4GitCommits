import { TOPIC_CATALOG, getPeopleForWorkspace, getTopicLabel } from "@/lib/demo/load-demo";
import { slugify, unique } from "@/lib/utils/text";
import type {
  Decision,
  DemoWorkspace,
  Document,
  NormalizedSource,
  Risk,
  Task,
  Topic,
  TwinEdge,
  TwinGraph,
} from "@/types/domain";

type BuildTwinInput = {
  workspace: DemoWorkspace;
  normalizedSources: NormalizedSource[];
  tasks: Task[];
  decisions: Decision[];
  risks?: Risk[];
};

function buildTopics(
  sources: NormalizedSource[],
  tasks: Task[],
  decisions: Decision[]
): Topic[] {
  const sourceMap = new Map<string, Set<string>>();

  for (const source of sources) {
    for (const topicId of source.topicIds) {
      const set = sourceMap.get(topicId) ?? new Set<string>();
      set.add(source.id);
      sourceMap.set(topicId, set);
    }
  }

  for (const task of tasks) {
    for (const topicId of task.topicIds) {
      const set = sourceMap.get(topicId) ?? new Set<string>();
      task.sourceIds.forEach((sourceId) => set.add(sourceId));
      sourceMap.set(topicId, set);
    }
  }

  for (const decision of decisions) {
    for (const topicId of decision.topicIds) {
      const set = sourceMap.get(topicId) ?? new Set<string>();
      decision.sourceIds.forEach((sourceId) => set.add(sourceId));
      sourceMap.set(topicId, set);
    }
  }

  return [...sourceMap.entries()].map(([topicId, sourceIds]) => ({
    id: topicId,
    label: getTopicLabel(topicId),
    sourceIds: [...sourceIds],
    ownerId: undefined,
  }));
}

function buildDocuments(workspace: DemoWorkspace): Document[] {
  return workspace.docs.map((doc) => ({
    id: doc.id,
    title: doc.title,
    owner: doc.owner,
    topicIds: unique(
      TOPIC_CATALOG.filter((topic) =>
        topic.keywords.some((keyword) =>
          `${doc.topicHints.join(" ")} ${doc.excerpt}`.toLowerCase().includes(keyword)
        )
      ).map((topic) => topic.id)
    ),
    status: doc.status,
  }));
}

function buildConnections(
  sources: NormalizedSource[],
  tasks: Task[],
  decisions: Decision[],
  topics: Topic[],
  documents: Document[]
): TwinEdge[] {
  const connections: TwinEdge[] = [];

  for (const source of sources) {
    for (const topicId of source.topicIds) {
      connections.push({
        id: `edge-${source.id}-${topicId}`,
        from: source.id,
        to: topicId,
        label: "mentions",
      });
    }
  }

  for (const task of tasks) {
    for (const topicId of task.topicIds) {
      connections.push({
        id: `edge-${task.id}-${topicId}`,
        from: task.id,
        to: topicId,
        label: "advances",
      });
    }
    if (task.owner) {
      connections.push({
        id: `edge-${task.id}-person-${slugify(task.owner)}`,
        from: task.id,
        to: `person-${slugify(task.owner)}`,
        label: "owned by",
      });
    }
  }

  for (const decision of decisions) {
    for (const topicId of decision.topicIds) {
      connections.push({
        id: `edge-${decision.id}-${topicId}`,
        from: decision.id,
        to: topicId,
        label: "affects",
      });
    }
  }

  for (const doc of documents) {
    for (const topicId of doc.topicIds) {
      connections.push({
        id: `edge-${doc.id}-${topicId}`,
        from: doc.id,
        to: topicId,
        label: "documents",
      });
    }
  }

  return connections.filter((edge) =>
    topics.some((topic) => topic.id === edge.to) || edge.to.startsWith("person-")
  );
}

export function buildTwinGraph({
  workspace,
  normalizedSources,
  tasks,
  decisions,
  risks = [],
}: BuildTwinInput): TwinGraph {
  const people = getPeopleForWorkspace(workspace);
  const topics = buildTopics(normalizedSources, tasks, decisions);
  const documents = buildDocuments(workspace);
  const connections = buildConnections(
    normalizedSources,
    tasks,
    decisions,
    topics,
    documents
  );

  return {
    people,
    topics,
    decisions,
    tasks,
    documents,
    risks,
    sources: normalizedSources,
    connections,
  };
}
