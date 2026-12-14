import { buildGraphSummary } from './extractor';
import type {
  NetworkEdge,
  NetworkGraph,
  NetworkNode,
  ShortestPathResult,
  TimeBounds,
} from './types';

function mergeBounds(a?: TimeBounds, b?: TimeBounds): TimeBounds | undefined {
  if (!a) return b;
  if (!b) return a;
  return {
    beginYear:
      a.beginYear !== undefined && b.beginYear !== undefined
        ? Math.min(a.beginYear, b.beginYear)
        : (a.beginYear ?? b.beginYear),
    endYear:
      a.endYear !== undefined && b.endYear !== undefined
        ? Math.max(a.endYear, b.endYear)
        : (a.endYear ?? b.endYear),
    label: a.label ?? b.label,
  };
}

/**
 * Returns the Bipartite Object-Actor-Place graph (excluding actor-to-actor shortcut edges
 * so objects remain the primary connectors).
 */
export function projectBipartite(graph: NetworkGraph): NetworkGraph {
  const edges = graph.edges.filter((e) => e.type !== 'transferred_title' && e.type !== 'co_occurred');
  const nodes = graph.nodes.map((n) => ({ ...n }));
  return {
    nodes,
    edges: edges.map((e) => ({ ...e })),
    mode: 'bipartite',
    summary: buildGraphSummary(nodes, edges),
  };
}

/**
 * Projects the graph into an Actor-to-Actor (Person & Group) network.
 * Connects two actors whenever they share a direct custody transfer (`from -> to`)
 * or co-occur on the same HumanMadeObject, weighted by shared object count.
 */
export function projectActorNetwork(graph: NetworkGraph): NetworkGraph {
  const actorMap = new Map<string, NetworkNode>();
  for (const node of graph.nodes) {
    if (node.type === 'Person' || node.type === 'Group') {
      actorMap.set(node.id, { ...node });
    }
  }

  const edgeMap = new Map<string, NetworkEdge>();

  // 1. Preserve direct title-transfer edges between actors
  for (const edge of graph.edges) {
    if (
      edge.type === 'transferred_title' &&
      actorMap.has(edge.source) &&
      actorMap.has(edge.target)
    ) {
      const key = `${edge.source}-->${edge.target}::transferred_title`;
      edgeMap.set(key, {
        ...edge,
        id: key,
        sharedObjectIds: [...edge.sharedObjectIds],
        roles: [...edge.roles],
        citations: [...edge.citations],
      });
    }
  }

  // 2. Fold bipartite object -> actor edges into co-occurrence edges
  const objectToActorEdges = new Map<string, NetworkEdge[]>();
  for (const edge of graph.edges) {
    if (edge.type === 'transferred_title' || edge.type === 'co_occurred') continue;
    const sourceNode = graph.nodes.find((n) => n.id === edge.source);
    const targetNode = graph.nodes.find((n) => n.id === edge.target);
    if (sourceNode?.type === 'HumanMadeObject' && targetNode && actorMap.has(targetNode.id)) {
      const list = objectToActorEdges.get(sourceNode.id) ?? [];
      list.push(edge);
      objectToActorEdges.set(sourceNode.id, list);
    }
  }

  for (const [objectId, objEdges] of objectToActorEdges.entries()) {
    const uniqueActors = Array.from(new Set(objEdges.map((e) => e.target)));
    for (let i = 0; i < uniqueActors.length; i++) {
      for (let j = i + 1; j < uniqueActors.length; j++) {
        const a = uniqueActors[i];
        const b = uniqueActors[j];
        // Skip if there is already a direct transferred_title edge between these actors for this object
        const directAB = edgeMap.get(`${a}-->${b}::transferred_title`);
        const directBA = edgeMap.get(`${b}-->${a}::transferred_title`);
        if (
          directAB?.sharedObjectIds.includes(objectId) ||
          directBA?.sharedObjectIds.includes(objectId)
        ) {
          continue;
        }

        const [s, t] = [a, b].sort();
        const key = `${s}<->${t}::co_occurred`;
        const edgeA = objEdges.find((e) => e.target === a);
        const edgeB = objEdges.find((e) => e.target === b);
        const dateRange = mergeBounds(edgeA?.dateRange, edgeB?.dateRange);
        const objLabel = edgeA?.citations[0]?.objectLabel ?? objectId;

        const existing = edgeMap.get(key);
        if (existing) {
          if (!existing.sharedObjectIds.includes(objectId)) {
            existing.sharedObjectIds.push(objectId);
            existing.weight = existing.sharedObjectIds.length;
          }
          existing.dateRange = mergeBounds(existing.dateRange, dateRange);
          existing.citations.push({
            eventType: 'CoOccurrence',
            label: `Co-occurred on ${objLabel}`,
            objectId,
            objectLabel: objLabel,
            dateRange,
          });
        } else {
          edgeMap.set(key, {
            id: key,
            source: s,
            target: t,
            type: 'co_occurred',
            directed: false,
            weight: 1,
            roles: ['co-occurrence'],
            dateRange,
            sharedObjectIds: [objectId],
            citations: [
              {
                eventType: 'CoOccurrence',
                label: `Co-occurred on ${objLabel}`,
                objectId,
                objectLabel: objLabel,
                dateRange,
              },
            ],
          });
        }
      }
    }
  }

  const edges = Array.from(edgeMap.values());
  const connectedIds = new Set<string>();
  for (const e of edges) {
    connectedIds.add(e.source);
    connectedIds.add(e.target);
  }
  // Keep all actors that participate in the network (or all actors if graph has no edges)
  const nodes = Array.from(actorMap.values()).filter(
    (n) => edges.length === 0 || connectedIds.has(n.id),
  );

  return {
    nodes,
    edges,
    mode: 'actor',
    summary: buildGraphSummary(nodes, edges),
  };
}

/**
 * Extracts a k-hop ego-network around `centerNodeId`.
 */
export function extractEgoNetwork(
  graph: NetworkGraph,
  centerNodeId: string,
  hops = 2,
): NetworkGraph {
  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));
  if (!nodeMap.has(centerNodeId)) {
    return {
      nodes: [],
      edges: [],
      mode: 'ego',
      summary: buildGraphSummary([], []),
    };
  }

  const adj = new Map<string, Set<string>>();
  for (const e of graph.edges) {
    if (!adj.has(e.source)) adj.set(e.source, new Set());
    if (!adj.has(e.target)) adj.set(e.target, new Set());
    adj.get(e.source)!.add(e.target);
    adj.get(e.target)!.add(e.source);
  }

  const visited = new Set<string>([centerNodeId]);
  let frontier = [centerNodeId];

  for (let d = 0; d < hops && frontier.length > 0; d++) {
    const next: string[] = [];
    for (const curr of frontier) {
      for (const nb of adj.get(curr) ?? []) {
        if (!visited.has(nb)) {
          visited.add(nb);
          next.push(nb);
        }
      }
    }
    frontier = next;
  }

  const nodes = graph.nodes.filter((n) => visited.has(n.id)).map((n) => ({ ...n }));
  const edges = graph.edges
    .filter((e) => visited.has(e.source) && visited.has(e.target))
    .map((e) => ({ ...e }));

  return {
    nodes,
    edges,
    mode: 'ego',
    summary: buildGraphSummary(nodes, edges),
  };
}

/**
 * Computes the shortest relational path between two nodes using BFS.
 */
export function findShortestPath(
  graph: NetworkGraph,
  sourceId: string,
  targetId: string,
): ShortestPathResult {
  const emptyResult: ShortestPathResult = {
    found: false,
    nodeIds: [],
    edgeIds: [],
    hops: 0,
    subgraph: {
      nodes: [],
      edges: [],
      mode: 'shortest-path',
      summary: buildGraphSummary([], []),
    },
  };

  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));
  if (!nodeMap.has(sourceId) || !nodeMap.has(targetId)) {
    return emptyResult;
  }

  if (sourceId === targetId) {
    const singleNode = [{ ...nodeMap.get(sourceId)! }];
    return {
      found: true,
      nodeIds: [sourceId],
      edgeIds: [],
      hops: 0,
      subgraph: {
        nodes: singleNode,
        edges: [],
        mode: 'shortest-path',
        summary: buildGraphSummary(singleNode, []),
      },
    };
  }

  const adj = new Map<string, Array<{ neighbor: string; edge: NetworkEdge }>>();
  for (const e of graph.edges) {
    if (!adj.has(e.source)) adj.set(e.source, []);
    if (!adj.has(e.target)) adj.set(e.target, []);
    adj.get(e.source)!.push({ neighbor: e.target, edge: e });
    adj.get(e.target)!.push({ neighbor: e.source, edge: e });
  }

  const visited = new Set<string>([sourceId]);
  const parent = new Map<string, { prev: string; edge: NetworkEdge }>();
  const queue: string[] = [sourceId];

  let found = false;
  while (queue.length > 0) {
    const curr = queue.shift()!;
    if (curr === targetId) {
      found = true;
      break;
    }
    for (const { neighbor, edge } of adj.get(curr) ?? []) {
      if (!visited.has(neighbor)) {
        visited.add(neighbor);
        parent.set(neighbor, { prev: curr, edge });
        queue.push(neighbor);
      }
    }
  }

  if (!found) return emptyResult;

  const nodeIds: string[] = [];
  const edgeIds: string[] = [];
  const pathEdges: NetworkEdge[] = [];
  let cursor: string | undefined = targetId;

  while (cursor) {
    nodeIds.unshift(cursor);
    const step = parent.get(cursor);
    if (step) {
      edgeIds.unshift(step.edge.id);
      pathEdges.unshift({ ...step.edge });
      cursor = step.prev;
    } else {
      cursor = undefined;
    }
  }

  const pathNodes = nodeIds.map((id) => ({ ...nodeMap.get(id)! }));

  return {
    found: true,
    nodeIds,
    edgeIds,
    hops: pathEdges.length,
    subgraph: {
      nodes: pathNodes,
      edges: pathEdges,
      mode: 'shortest-path',
      summary: buildGraphSummary(pathNodes, pathEdges),
    },
  };
}
