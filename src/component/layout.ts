import type { NetworkGraph } from '../core/types';

export type LayoutMode = 'force' | 'radial';

export interface PositionedNode {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  pinned?: boolean;
  radius: number;
}

/** Simple deterministic Mulberry32 PRNG */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function nodeRadius(degree: number): number {
  return Math.min(28, 16 + Math.sqrt(Math.max(0, degree)) * 3.2);
}

export function computeInitialPositions(
  graph: NetworkGraph,
  width: number,
  height: number,
  layout: LayoutMode = 'force',
  seed = 42,
): Map<string, PositionedNode> {
  const rand = mulberry32(seed);
  const cx = width / 2;
  const cy = height / 2;
  const positions = new Map<string, PositionedNode>();

  if (layout === 'radial') {
    const groups = new Map<string, string[]>();
    for (const n of graph.nodes) {
      const list = groups.get(n.type) ?? [];
      list.push(n.id);
      groups.set(n.type, list);
    }
    const order = ['Group', 'Person', 'HumanMadeObject', 'Place', 'Set', 'Activity'];
    const ringStep = 210;
    let ringIdx = 0;

    for (const type of order) {
      const ids = groups.get(type);
      if (!ids || ids.length === 0) continue;
      ringIdx++;
      const r = ids.length === 1 && ringIdx === 1 ? 0 : ringStep * ringIdx;
      const phaseOffset = ringIdx * 0.45;
      ids.forEach((id, i) => {
        const angle = (2 * Math.PI * i) / ids.length - Math.PI / 2 + phaseOffset;
        const node = graph.nodes.find((n) => n.id === id);
        const deg = node?.metrics?.degree ?? 1;
        positions.set(id, {
          id,
          x: cx + r * Math.cos(angle),
          y: cy + r * Math.sin(angle),
          vx: 0,
          vy: 0,
          radius: nodeRadius(deg),
        });
      });
    }
    return positions;
  }

  // Generous golden-angle spiral seed so nodes start well-separated
  const spread = Math.max(360, Math.sqrt(Math.max(1, graph.nodes.length)) * 145);
  graph.nodes.forEach((n, idx) => {
    const angle = idx * 2.399963229728653;
    const r = spread * Math.sqrt((idx + 1) / Math.max(1, graph.nodes.length));
    const deg = n.metrics?.degree ?? 1;
    positions.set(n.id, {
      id: n.id,
      x: cx + r * Math.cos(angle) + (rand() - 0.5) * 18,
      y: cy + r * Math.sin(angle) + (rand() - 0.5) * 18,
      vx: 0,
      vy: 0,
      radius: nodeRadius(deg),
    });
  });

  // Warm-up iterations scaled by graph size for instant initial load
  const warmup = graph.nodes.length > 200 ? 35 : graph.nodes.length > 80 ? 70 : 120;
  stepForceLayout(graph, positions, width, height, warmup);
  return positions;
}

export function stepForceLayout(
  graph: NetworkGraph,
  positions: Map<string, PositionedNode>,
  width: number,
  height: number,
  iterations = 1,
): void {
  const nodes = Array.from(positions.values());
  const n = nodes.length;
  if (n === 0) return;

  const cx = width / 2;
  const cy = height / 2;
  const repulsion = Math.min(48000, 26000 + n * 240);
  const springLength = Math.max(230, Math.min(340, 240 + n * 1.1));
  const springK = 0.022;
  const gravity = 0.003;
  const damping = 0.8;
  const padX = n > 120 ? 95 : 130;
  const padY = n > 120 ? 64 : 84;
  const cellSize = 340;

  for (let iter = 0; iter < iterations; iter++) {
    // O(N) Spatial Hash Grid for repulsion + collision avoidance
    const grid = new Map<string, PositionedNode[]>();
    for (let i = 0; i < n; i++) {
      const node = nodes[i];
      const gx = Math.floor(node.x / cellSize);
      const gy = Math.floor(node.y / cellSize);
      const key = `${gx},${gy}`;
      let bucket = grid.get(key);
      if (!bucket) {
        bucket = [];
        grid.set(key, bucket);
      }
      bucket.push(node);
    }

    for (let i = 0; i < n; i++) {
      const a = nodes[i];
      const gx = Math.floor(a.x / cellSize);
      const gy = Math.floor(a.y / cellSize);

      for (let ox = -1; ox <= 1; ox++) {
        for (let oy = -1; oy <= 1; oy++) {
          const bucket = grid.get(`${gx + ox},${gy + oy}`);
          if (!bucket) continue;
          for (let j = 0; j < bucket.length; j++) {
            const b = bucket[j];
            if (b === a) continue;
            let dx = a.x - b.x;
            let dy = a.y - b.y;
            let distSq = dx * dx + dy * dy;
            if (distSq < 1) {
              dx = 1;
              dy = 0.5;
              distSq = 1.25;
            }
            const dist = Math.sqrt(distSq);

            if (distSq < 900000) {
              const force = (repulsion / distSq) * 0.5;
              if (!a.pinned) {
                a.vx += (dx / dist) * force;
                a.vy += (dy / dist) * force;
              }
            }

            // Rectangular collision push (wider horizontally for label pills)
            const minDx = a.radius + b.radius + padX;
            const minDy = a.radius + b.radius + padY;
            const overlapX = minDx - Math.abs(dx);
            const overlapY = minDy - Math.abs(dy);
            if (overlapX > 0 && overlapY > 0 && !a.pinned) {
              if (overlapX < overlapY) {
                a.x += (dx >= 0 ? 1 : -1) * overlapX * 0.16;
              } else {
                a.y += (dy >= 0 ? 1 : -1) * overlapY * 0.16;
              }
            }
          }
        }
      }
    }

    // Spring attraction along edges
    for (const edge of graph.edges) {
      const s = positions.get(edge.source);
      const t = positions.get(edge.target);
      if (!s || !t) continue;
      const dx = t.x - s.x;
      const dy = t.y - s.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const targetLen = springLength / Math.min(1.5, Math.pow(edge.weight, 0.2));
      const force = (dist - targetLen) * springK;
      const fx = (dx / dist) * force;
      const fy = (dy / dist) * force;
      if (!s.pinned) {
        s.vx += fx;
        s.vy += fy;
      }
      if (!t.pinned) {
        t.vx -= fx;
        t.vy -= fy;
      }
    }

    // Gentle centering gravity + damped integration
    for (const node of nodes) {
      if (node.pinned) {
        node.vx = 0;
        node.vy = 0;
        continue;
      }
      node.vx += (cx - node.x) * gravity;
      node.vy += (cy - node.y) * gravity;
      node.vx *= damping;
      node.vy *= damping;

      const speed = Math.sqrt(node.vx * node.vx + node.vy * node.vy);
      if (speed > 22) {
        node.vx = (node.vx / speed) * 22;
        node.vy = (node.vy / speed) * 22;
      }
      node.x += node.vx;
      node.y += node.vy;
    }
  }
}

/**
 * Computes pan/zoom transform to neatly frame all positioned nodes with padding.
 */
export function computeFitTransform(
  positions: Map<string, PositionedNode>,
  width: number,
  height: number,
  padding = 72,
): { x: number; y: number; k: number } {
  if (positions.size === 0) return { x: 0, y: 0, k: 1 };
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const p of positions.values()) {
    minX = Math.min(minX, p.x - p.radius - 40);
    maxX = Math.max(maxX, p.x + p.radius + 40);
    minY = Math.min(minY, p.y - p.radius - 20);
    maxY = Math.max(maxY, p.y + p.radius + 36);
  }

  const graphW = Math.max(1, maxX - minX);
  const graphH = Math.max(1, maxY - minY);
  const availW = Math.max(100, width - padding * 2);
  const availH = Math.max(100, height - padding * 2);
  const k = Math.max(0.35, Math.min(1.25, Math.min(availW / graphW, availH / graphH)));

  const graphCx = (minX + maxX) / 2;
  const graphCy = (minY + maxY) / 2;
  return {
    x: width / 2 - graphCx * k,
    y: height / 2 - graphCy * k,
    k,
  };
}
