# `@micropasts/linked-art-network`

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

A modular, framework-agnostic TypeScript web component (`<linked-art-network>`) and headless graph extraction engine for exploring **cross-record actor, provenance, and collection networks** from [Linked Art](https://linked.art/) JSON-LD datasets.

- **Live Demo:** https://micropasts.github.io/linked-art-network/ — explore the overview or launch the interactive explorer with sample datasets or your own JSON-LD.
- **Zero Runtime Dependencies:** Lightweight deterministic force-directed & radial layout engine, Brandes betweenness centrality, and label-propagation community detection.
- **Ecosystem Ready:** Emits standard `micropasts:*` CustomEvents for seamless orchestration with `@micropasts/linked-art-viewer`, `@micropasts/provenance-timeline`, and `@micropasts/linked-art-geotrail`.
- **Accessible (WCAG 2.2 AA):** Built-in keyboard-navigable Tabular Matrix / Adjacency List toggle, ARIA live status announcements, and high-contrast light/dark themes.

---

## Installation

```bash
npm install @micropasts/linked-art-network
```

Or via CDN:

```html
<script type="module" src="https://unpkg.com/@micropasts/linked-art-network/dist/linked-art-network.js"></script>
```

---

## Quick Start

### HTML Web Component

```html
<linked-art-network
  id="net"
  src="./collection-bundle.jsonld"
  mode="bipartite"
  layout="force"
  theme="auto"
></linked-art-network>

<script type="module">
  import '@micropasts/linked-art-network';

  const net = document.getElementById('net');
  net.addEventListener('micropasts:select-entity', (event) => {
    const { node } = event.detail;
    console.log('Selected entity:', node.id, node.label, node.type);
  });
</script>
```

### Headless Graph Engine (Node.js or Browser)

```ts
import {
  extractLinkedArtGraph,
  projectActorNetwork,
  findShortestPath,
  computeMetrics,
  exportGraphML,
  exportGEXF,
} from '@micropasts/linked-art-network/core';

const base = extractLinkedArtGraph(jsonLdBundle, { fuzzyMatch: true });
const actors = computeMetrics(projectActorNetwork(base));
const path = findShortestPath(base, objectAId, collectorBId);

const gephiXml = exportGEXF(actors);
```

---

## Component API

### Attributes

| Attribute | Values | Default | Description |
| :--- | :--- | :--- | :--- |
| `src` | URL string | — | Remote Linked Art JSON-LD document, `@graph` bundle, or Activity Streams collection. |
| `mode` | `bipartite` \| `actor` \| `ego` | `bipartite` | Analytical graph projection mode. |
| `layout` | `force` \| `radial` | `force` | Deterministic force-directed or concentric radial ring layout. |
| `view` | `graph` \| `table` | `graph` | Interactive canvas or WCAG-compliant keyboard-navigable table view. |
| `theme` | `auto` \| `light` \| `dark` | `auto` | Color theme (respects `prefers-color-scheme` when `auto`). |

### Properties & Methods

- `el.setData(input: LinkedArtInput)` — Load an array of Linked Art records, a `@graph` bundle, or an `OrderedCollectionPage`.
- `el.setFilter(filter: Partial<GraphFilter>)` — Dynamically filter by `yearMin`, `yearMax`, `edgeTypes`, `entityTypes`, `minWeight`, `authoritySources`, or `searchQuery`.
- `el.findPath(sourceId: string, targetId: string)` — Highlight and return the shortest relational path between two nodes.
- `el.focusEgo(nodeId: string, hops = 2)` — Switch to a $k$-hop ego-network around a node.
- `el.exportGraph('graphml' | 'gexf' | 'csv' | 'jsonld')` — Export the current filtered/projected subgraph.

### CustomEvents (Cross-Widget Orchestration)

| Event | `detail` Payload | Purpose |
| :--- | :--- | :--- |
| `micropasts:select-entity` | `{ node, graphMode }` | Link clicks to `<linked-art-viewer>` or `<provenance-timeline>`. |
| `micropasts:select-edge` | `{ edge, graphMode }` | Inspect underlying `Acquisition`, `Production`, or `Encounter` citations. |
| `micropasts:graph-ready` | `{ summary, mode }` | Fires after extraction/projection completes. |
| `micropasts:filter-change` | `{ filter, summary }` | Fires when time-window, weight, or search filters change. |
| `micropasts:path-found` | `ShortestPathResult` | Fires after a shortest-path query runs. |

### CSS Custom Properties (`--la-net-*`)

Customize appearance via Shadow DOM CSS variables: `--la-net-bg`, `--la-net-surface`, `--la-net-border`, `--la-net-text`, `--la-net-accent`, `--la-net-object`, `--la-net-person`, `--la-net-group`, `--la-net-place`, `--la-net-set`.

---

## Development

```bash
npm install
npm run dev        # Launch interactive demo explorer
npm test           # Run Vitest unit & component tests
npm run typecheck  # Strict TypeScript check
npm run build      # Build ES + UMD + .d.ts library bundles
npm run build:demo # Build GitHub Pages static bundle
```

## License

MIT © MicroPasts
