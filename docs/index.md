# `@micropasts/linked-art-network` Documentation

## Architecture Overview

1. **Core Engine (`src/core/`)**
   - `extractor.ts`: Harvests `HumanMadeObject`, `Person`, `Group`, `Place`, `Set`, and `Activity` entities from arrays, `@graph` bundles, and IIIF/Activity Streams collections. Deduplicates by canonical URI, `equivalent` authority URIs (ULAN, Wikidata, VIAF, TGN), and optional normalized label + lifespan fallback.
   - `projections.ts`: Switches between `bipartite` (Object–Actor–Place), `actor` (projected Actor-to-Actor weighted by shared objects + direct title transfers), `ego` ($k$-hop neighborhood), and `shortest-path` (BFS relational pathfinding).
   - `metrics.ts`: Computes degree centrality, Brandes betweenness centrality (bridge-actor detection), connected components, and deterministic label-propagation communities, plus dynamic time-window, weight, and authority filtering.
2. **Exporters (`src/exporters/`)**
   - `exportGraphML`, `exportGEXF` (Gephi 1.3), `exportCSV` (RFC 4180), and `exportSubgraphJsonLD`.
3. **Web Component (`src/component/`)**
   - `<linked-art-network>` Shadow DOM Custom Element with 60fps canvas rendering, deterministic force/radial layouts, synchronized entity/edge inspector drawer, and WCAG 2.2 AA tabular adjacency list view.
