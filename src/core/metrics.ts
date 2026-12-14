import { buildGraphSummary } from './extractor';
import type { GraphFilter, NetworkGraph, NetworkNode } from './types';

/**
 * Computes degree centrality, Brandes betweenness centrality (bridge detection),
 * connected components, and deterministic label-propagation community clusters.
 */
export function computeMetrics(graph: NetworkGraph): NetworkGraph {
  const nodes: NetworkNode[] = graph.nodes.map((n) => ({ ...n }));
  const edges = graph.edges.map((e) => ({ ...e }));

  const adj = new Map<string, Array<{ target: string; weight: number }>>();
  for (const n of nodes) {
    adj.set(n.id, []);
  }
  for (const e of edges) {
    if (adj.has(e.source) && adj.has(e.target)) {
      adj.get(e.source)!.push({ target: e.target, weight: e.weight });
      adj.get(e.target)!.push({ target: e.source, weight: e.weight });
    }
  }

  // 1. Degree & weighted degree
  const degree = new Map<string, number>();
  const weightedDegree = new Map<string, number>();
  for (const n of nodes) {
    const neighbors = adj.get(n.id) ?? [];
    degree.set(n.id, neighbors.length);
    weightedDegree.set(
      n.id,
      neighbors.reduce((acc, nb) => acc + nb.weight, 0),
    );
  }

  // 2. Connected components (BFS)
  const componentId = new Map<string, number>();
  let compCounter = 0;
  for (const n of nodes) {
    if (componentId.has(n.id)) continue;
    const cid = compCounter++;
    const queue = [n.id];
    componentId.set(n.id, cid);
    while (queue.length > 0) {
      const curr = queue.shift()!;
      for (const nb of adj.get(curr) ?? []) {
        if (!componentId.has(nb.target)) {
          componentId.set(nb.target, cid);
          queue.push(nb.target);
        }
      }
    }
  }

  // 3. Brandes Betweenness Centrality (exact for <= 120 nodes, deterministic sampled pivots for larger graphs)
  const betweenness = new Map<string, number>();
  for (const n of nodes) betweenness.set(n.id, 0);

  const maxPivots = 80;
  const pivots =
    nodes.length <= maxPivots
      ? nodes
      : (() => {
          const step = nodes.length / maxPivots;
          const sampled: NetworkNode[] = [];
          for (let i = 0; i < maxPivots; i++) {
            sampled.push(nodes[Math.floor(i * step)]);
          }
          return sampled;
        })();

  const pivotScale = nodes.length / Math.max(1, pivots.length);

  for (const s of pivots) {
    const stack: string[] = [];
    const pred = new Map<string, string[]>();
    const sigma = new Map<string, number>();
    const dist = new Map<string, number>();

    for (const v of nodes) {
      pred.set(v.id, []);
      sigma.set(v.id, 0);
      dist.set(v.id, -1);
    }

    sigma.set(s.id, 1);
    dist.set(s.id, 0);
    const queue: string[] = [s.id];

    while (queue.length > 0) {
      const v = queue.shift()!;
      stack.push(v);
      const dv = dist.get(v)!;
      for (const { target: w } of adj.get(v) ?? []) {
        if (dist.get(w)! < 0) {
          queue.push(w);
          dist.set(w, dv + 1);
        }
        if (dist.get(w) === dv + 1) {
          sigma.set(w, sigma.get(w)! + sigma.get(v)!);
          pred.get(w)!.push(v);
        }
      }
    }

    const delta = new Map<string, number>();
    for (const v of nodes) delta.set(v.id, 0);

    while (stack.length > 0) {
      const w = stack.pop()!;
      const sw = sigma.get(w) || 1;
      for (const v of pred.get(w)!) {
        const contribution = (sigma.get(v)! / sw) * (1 + delta.get(w)!);
        delta.set(v, delta.get(v)! + contribution);
      }
      if (w !== s.id) {
        betweenness.set(w, betweenness.get(w)! + delta.get(w)!);
      }
    }
  }

  // Normalize betweenness for undirected graph
  const nCount = nodes.length;
  const normFactor = nCount > 2 ? (nCount - 1) * (nCount - 2) : 1;
  let maxBetweenness = 0;
  for (const n of nodes) {
    const val = ((betweenness.get(n.id)! * pivotScale) / 2) / (normFactor / 2 || 1);
    betweenness.set(n.id, Number(val.toFixed(4)));
    if (val > maxBetweenness) maxBetweenness = val;
  }

  // 4. Deterministic Label Propagation for Community Detection
  const labels = new Map<string, number>();
  nodes.forEach((n, idx) => labels.set(n.id, idx));

  const maxIterations = 15;
  for (let iter = 0; iter < maxIterations; iter++) {
    let changed = false;
    for (const n of nodes) {
      const neighbors = adj.get(n.id) ?? [];
      if (neighbors.length === 0) continue;

      const freq = new Map<number, number>();
      for (const nb of neighbors) {
        const lbl = labels.get(nb.target)!;
        freq.set(lbl, (freq.get(lbl) ?? 0) + nb.weight);
      }

      let bestLabel = labels.get(n.id)!;
      let bestScore = -1;
      for (const [lbl, score] of freq.entries()) {
        if (score > bestScore || (score === bestScore && lbl < bestLabel)) {
          bestScore = score;
          bestLabel = lbl;
        }
      }

      if (bestLabel !== labels.get(n.id)) {
        labels.set(n.id, bestLabel);
        changed = true;
      }
    }
    if (!changed) break;
  }

  // Compact community IDs to 0..k-1
  const commRemap = new Map<number, number>();
  let commCounter = 0;
  for (const n of nodes) {
    const rawComm = labels.get(n.id)!;
    if (!commRemap.has(rawComm)) {
      commRemap.set(rawComm, commCounter++);
    }
  }

  for (const n of nodes) {
    const bVal = betweenness.get(n.id) ?? 0;
    n.metrics = {
      degree: degree.get(n.id) ?? 0,
      weightedDegree: weightedDegree.get(n.id) ?? 0,
      betweenness: bVal,
      componentId: componentId.get(n.id) ?? 0,
      communityId: commRemap.get(labels.get(n.id)!) ?? 0,
      isBridge: maxBetweenness > 0 && bVal >= maxBetweenness * 0.5 && (degree.get(n.id) ?? 0) >= 2,
    };
  }

  return {
    nodes,
    edges,
    mode: graph.mode,
    summary: buildGraphSummary(nodes, edges),
  };
}

/**
 * Filters a NetworkGraph dynamically by date window, edge types, entity types,
 * minimum edge weight, authority sources, and search query.
 */
export function filterGraph(graph: NetworkGraph, filter: GraphFilter): NetworkGraph {
  const edgeTypeSet = filter.edgeTypes?.length ? new Set(filter.edgeTypes) : null;
  const entityTypeSet = filter.entityTypes?.length ? new Set(filter.entityTypes) : null;
  const authSet = filter.authoritySources?.length ? new Set(filter.authoritySources) : null;
  const minWeight = filter.minWeight ?? 1;
  const query = filter.searchQuery?.trim().toLowerCase();

  const allowedNodes = new Set<string>();
  for (const node of graph.nodes) {
    if (entityTypeSet && !entityTypeSet.has(node.type)) continue;
    if (authSet && !node.authoritySources.some((s) => authSet.has(s))) continue;
    if (query) {
      const hay = [node.label, ...node.aliases, ...node.roles, node.id].join(' ').toLowerCase();
      if (!hay.includes(query)) continue;
    }
    allowedNodes.add(node.id);
  }

  const filteredEdges = graph.edges.filter((edge) => {
    if (!allowedNodes.has(edge.source) || !allowedNodes.has(edge.target)) return false;
    if (edgeTypeSet && !edgeTypeSet.has(edge.type)) return false;
    if (edge.weight < minWeight) return false;

    if (filter.yearMin !== undefined || filter.yearMax !== undefined) {
      const eBegin = edge.dateRange?.beginYear;
      const eEnd = edge.dateRange?.endYear ?? eBegin;
      if (eBegin !== undefined || eEnd !== undefined) {
        if (filter.yearMin !== undefined && (eEnd ?? eBegin)! < filter.yearMin) return false;
        if (filter.yearMax !== undefined && (eBegin ?? eEnd)! > filter.yearMax) return false;
      }
    }
    return true;
  });

  // If edge-level filters are active, prune isolated nodes unless a search query matched them directly
  const hasEdgeFilter =
    Boolean(edgeTypeSet) ||
    minWeight > 1 ||
    filter.yearMin !== undefined ||
    filter.yearMax !== undefined;

  const connectedIds = new Set<string>();
  for (const e of filteredEdges) {
    connectedIds.add(e.source);
    connectedIds.add(e.target);
  }

  const filteredNodes = graph.nodes.filter((n) => {
    if (!allowedNodes.has(n.id)) return false;
    if (hasEdgeFilter && !query && filteredEdges.length > 0) {
      return connectedIds.has(n.id);
    }
    return true;
  });

  return computeMetrics({
    nodes: filteredNodes,
    edges: filteredEdges,
    mode: graph.mode,
    summary: buildGraphSummary(filteredNodes, filteredEdges),
  });
}
