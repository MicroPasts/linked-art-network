import { extractLinkedArtGraph } from '../core/extractor';
import { computeMetrics, filterGraph } from '../core/metrics';
import {
  extractEgoNetwork,
  findShortestPath,
  projectActorNetwork,
  projectBipartite,
} from '../core/projections';
import type {
  EdgeType,
  EntityType,
  GraphFilter,
  LinkedArtInput,
  NetworkEdge,
  NetworkGraph,
  ProjectionMode,
  ShortestPathResult,
} from '../core/types';
import {
  exportCSV,
  exportGEXF,
  exportGraphML,
  exportSubgraphJsonLD,
} from '../exporters/index';
import {
  computeFitTransform,
  computeInitialPositions,
  stepForceLayout,
  type LayoutMode,
  type PositionedNode,
} from './layout';
import { COMPONENT_STYLES } from './styles';

const ENTITY_THEME: Record<
  EntityType,
  { stroke: string; fill: string; glyph: string }
> = {
  HumanMadeObject: { stroke: '#0369a1', fill: '#e0f2fe', glyph: 'object' },
  Person: { stroke: '#b45309', fill: '#fef3c7', glyph: 'person' },
  Group: { stroke: '#6d28d9', fill: '#ede9fe', glyph: 'group' },
  Place: { stroke: '#047857', fill: '#d1fae5', glyph: 'place' },
  Set: { stroke: '#be185d', fill: '#fce7f3', glyph: 'set' },
  Activity: { stroke: '#475569', fill: '#f1f5f9', glyph: 'activity' },
};

const ENTITY_COLORS: Record<EntityType, string> = {
  HumanMadeObject: '#0369a1',
  Person: '#b45309',
  Group: '#6d28d9',
  Place: '#047857',
  Set: '#be185d',
  Activity: '#475569',
};

const COMMUNITY_PALETTE = [
  '#2563eb',
  '#d97706',
  '#059669',
  '#7c3aed',
  '#db2777',
  '#0891b2',
  '#dc2626',
  '#65a30d',
  '#4f46e5',
  '#ea580c',
];

const EDGE_GROUPS: Array<{ id: string; label: string; types: EdgeType[] }> = [
  { id: 'production', label: 'Production', types: ['produced_by', 'influenced_by'] },
  {
    id: 'provenance',
    label: 'Provenance',
    types: ['changed_ownership_through', 'transferred_title', 'transfer_of_custody', 'co_occurred'],
  },
  { id: 'excavation', label: 'Excavation', types: ['encountered_by'] },
  { id: 'attribution', label: 'Attribution', types: ['attributed_by', 'member_of', 'collected_by'] },
  {
    id: 'anchors',
    label: 'Places & Holding',
    types: ['current_owner', 'current_keeper', 'current_location', 'took_place_at', 'moved_by'],
  },
];

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export class LinkedArtNetworkElement extends HTMLElement {
  static get observedAttributes(): string[] {
    return ['src', 'mode', 'layout', 'theme', 'view', 'height'];
  }

  private shadow: ShadowRoot;
  private rawInput: LinkedArtInput | null = null;
  private baseGraph: NetworkGraph | null = null;
  private activeGraph: NetworkGraph | null = null;

  private mode: ProjectionMode = 'bipartite';
  private layout: LayoutMode = 'force';
  private view: 'graph' | 'table' = 'graph';
  private colorBy: 'type' | 'community' = 'type';
  private activeEdgeGroups = new Set<string>(EDGE_GROUPS.map((g) => g.id));
  private filter: GraphFilter = {};
  private egoCenterId: string | null = null;
  private pathResult: ShortestPathResult | null = null;

  private selectedNodeId: string | null = null;
  private selectedEdgeId: string | null = null;
  private pathOriginId: string | null = null;
  private searchQuery = '';
  private searchMatchIds = new Set<string>();

  private positions = new Map<string, PositionedNode>();
  private transform = { x: 0, y: 0, k: 1 };
  private isDraggingNode: PositionedNode | null = null;
  private dragStart = { x: 0, y: 0 };
  private dragMoved = false;
  private hoveredNodeId: string | null = null;
  private isPanning = false;
  private panStart = { x: 0, y: 0 };
  private animFrame: number | null = null;
  private simTicksRemaining = 0;
  private pathDashOffset = 0;
  private filterDebounceTimer: number | null = null;
  private imageCache = new Map<string, HTMLImageElement | 'error'>();

  private canvas: HTMLCanvasElement | null = null;

  constructor() {
    super();
    this.shadow = this.attachShadow({ mode: 'open' });
  }

  connectedCallback(): void {
    if (!this.hasAttribute('theme')) {
      this.setAttribute('theme', 'auto');
    }
    this.renderShell();
    const src = this.getAttribute('src');
    if (src) {
      void this.loadFromUrl(src);
    } else if (this.rawInput) {
      this.rebuildGraph();
    }
  }

  disconnectedCallback(): void {
    if (this.animFrame !== null) {
      cancelAnimationFrame(this.animFrame);
      this.animFrame = null;
    }
    if (this.filterDebounceTimer !== null) {
      window.clearTimeout(this.filterDebounceTimer);
      this.filterDebounceTimer = null;
    }
  }

  attributeChangedCallback(name: string, oldVal: string | null, newVal: string | null): void {
    if (oldVal === newVal) return;
    if (name === 'src' && newVal) {
      void this.loadFromUrl(newVal);
    } else if (name === 'mode' && newVal) {
      if (newVal === 'bipartite' || newVal === 'actor' || newVal === 'ego') {
        this.mode = newVal;
        this.rebuildGraph();
      }
    } else if (name === 'layout' && (newVal === 'force' || newVal === 'radial')) {
      this.layout = newVal;
      this.resetLayout();
    } else if (name === 'view' && (newVal === 'graph' || newVal === 'table')) {
      this.view = newVal;
      this.renderShell();
      this.draw();
    }
  }

  set data(input: LinkedArtInput | null) {
    this.rawInput = input;
    if (input) {
      this.baseGraph = computeMetrics(extractLinkedArtGraph(input));
      this.filter = {};
      this.egoCenterId = null;
      this.pathOriginId = null;
      if (this.mode === 'ego') {
        this.mode = 'bipartite';
      }
      this.selectedNodeId = null;
      this.selectedEdgeId = null;
      this.pathResult = null;
      this.rebuildGraph();
    }
  }

  get data(): LinkedArtInput | null {
    return this.rawInput;
  }

  get graph(): NetworkGraph | null {
    return this.activeGraph;
  }

  public setData(input: LinkedArtInput): void {
    this.data = input;
  }

  public async loadFromUrl(url: string): Promise<void> {
    try {
      const resp = await fetch(url);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = (await resp.json()) as LinkedArtInput;
      this.data = json;
    } catch (err) {
      this.announce(`Failed to load Linked Art data: ${String(err)}`);
    }
  }

  public setSearch(query: string): void {
    this.searchQuery = query;
    this.searchMatchIds.clear();
    const q = query.trim().toLowerCase();
    if (q && this.activeGraph) {
      for (const n of this.activeGraph.nodes) {
        const hay = [n.label, ...n.aliases, ...n.roles, n.id].join(' ').toLowerCase();
        if (hay.includes(q)) {
          this.searchMatchIds.add(n.id);
        }
      }
      if (this.searchMatchIds.size > 0) {
        this.focusNodes(Array.from(this.searchMatchIds));
        this.announce(`Highlighted ${this.searchMatchIds.size} matching entities.`);
      } else {
        this.announce('No matching entities found.');
      }
    } else if (!q) {
      this.fitToView();
    }
    this.draw();
  }

  public setFilter(partial: Partial<GraphFilter>): void {
    const { searchQuery, ...rest } = partial;
    if (searchQuery !== undefined) {
      this.setSearch(searchQuery);
    }
    if (Object.keys(rest).length > 0) {
      this.filter = { ...this.filter, ...rest };
      this.rebuildGraph();
      this.dispatchEvent(
        new CustomEvent('micropasts:filter-change', {
          bubbles: true,
          composed: true,
          detail: { filter: this.filter, summary: this.activeGraph?.summary },
        }),
      );
    }
  }

  public focusEgo(nodeId: string, hops = 2): void {
    this.egoCenterId = nodeId;
    this.mode = 'ego';
    if (!this.baseGraph) return;
    const ego = extractEgoNetwork(this.baseGraph, nodeId, hops);
    this.activeGraph = computeMetrics(filterGraph(ego, this.filter));
    this.resetLayout();
    this.renderShell();
    this.draw();
  }

  public findPath(sourceId: string, targetId: string): ShortestPathResult | null {
    if (!this.baseGraph) return null;
    const result = findShortestPath(this.baseGraph, sourceId, targetId);
    this.pathResult = result;
    this.dispatchEvent(
      new CustomEvent('micropasts:path-found', {
        bubbles: true,
        composed: true,
        detail: result,
      }),
    );
    if (result.found) {
      this.announce(`Found connection in ${result.hops} hops.`);
      this.focusNodes(result.nodeIds);
      this.startLoop();
    } else {
      this.announce('No relational path found between selected entities.');
    }
    this.updatePathStatus();
    this.draw();
    return result;
  }

  public clearPath(): void {
    this.pathResult = null;
    this.updatePathStatus();
    this.fitToView();
  }

  private focusNodes(nodeIds: string[]): void {
    if (!this.canvas || nodeIds.length === 0) return;
    const subset = new Map<string, PositionedNode>();
    for (const id of nodeIds) {
      const p = this.positions.get(id);
      if (p) subset.set(id, p);
    }
    if (subset.size === 0) return;
    const width = this.canvas.clientWidth || 760;
    const height = this.canvas.clientHeight || 500;
    this.transform = computeFitTransform(subset, width, height, 96);
  }

  private updatePathStatus(): void {
    const el = this.shadow.querySelector('#path-status');
    if (!el) return;
    if (this.pathResult?.found) {
      el.innerHTML = `<strong>Path:</strong> ${this.pathResult.hops} hops <button id="btn-clear-path">Clear</button>`;
      el.querySelector('#btn-clear-path')?.addEventListener('click', () => this.clearPath());
    } else if (this.pathResult && !this.pathResult.found) {
      el.innerHTML = `<strong>Path:</strong> No connection found <button id="btn-clear-path">Clear</button>`;
      el.querySelector('#btn-clear-path')?.addEventListener('click', () => this.clearPath());
    } else {
      el.innerHTML = '';
    }
  }

  public selectNode(nodeId: string): void {
    const node = this.activeGraph?.nodes.find((n) => n.id === nodeId);
    if (!node) return;
    this.selectedNodeId = node.id;
    this.selectedEdgeId = null;
    this.renderDrawer();
    this.draw();
    requestAnimationFrame(() => this.draw());
    this.announce(`Selected ${node.type}: ${node.label}`);
    this.dispatchEvent(
      new CustomEvent('micropasts:select-entity', {
        bubbles: true,
        composed: true,
        detail: { node, graphMode: this.mode },
      }),
    );
  }

  public selectEdge(edgeId: string): void {
    const edge = this.activeGraph?.edges.find((e) => e.id === edgeId);
    if (!edge) return;
    this.selectedEdgeId = edge.id;
    this.selectedNodeId = null;
    this.renderDrawer();
    this.draw();
    requestAnimationFrame(() => this.draw());
    this.announce(`Selected relationship ${edge.type} with weight ${edge.weight}`);
    this.dispatchEvent(
      new CustomEvent('micropasts:select-edge', {
        bubbles: true,
        composed: true,
        detail: { edge, graphMode: this.mode },
      }),
    );
  }

  public exportSVG(): string {
    if (!this.activeGraph || this.positions.size === 0) {
      return '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"></svg>';
    }
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of this.positions.values()) {
      minX = Math.min(minX, p.x - 90);
      maxX = Math.max(maxX, p.x + 90);
      minY = Math.min(minY, p.y - 50);
      maxY = Math.max(maxY, p.y + 70);
    }
    const w = Math.max(400, Math.ceil(maxX - minX));
    const h = Math.max(300, Math.ceil(maxY - minY));

    const edgePaths = this.activeGraph.edges
      .map((edge) => {
        const s = this.positions.get(edge.source);
        const t = this.positions.get(edge.target);
        if (!s || !t) return '';
        const dx = t.x - s.x;
        const dy = t.y - s.y;
        const dist = Math.hypot(dx, dy) || 1;
        const curve = Math.min(28, dist * 0.11);
        const mx = (s.x + t.x) / 2 - (dy / dist) * curve;
        const my = (s.y + t.y) / 2 + (dx / dist) * curve;
        const dash =
          edge.type === 'attributed_by' || edge.type === 'influenced_by' || edge.type === 'co_occurred'
            ? ' stroke-dasharray="5,5"'
            : '';
        const sw = Math.min(4.5, 1.2 + Math.log2(edge.weight + 1) * 1.1).toFixed(1);
        return `<path d="M ${s.x.toFixed(1)} ${s.y.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${t.x.toFixed(1)} ${t.y.toFixed(1)}" fill="none" stroke="#94a3b8" stroke-opacity="0.55" stroke-width="${sw}"${dash}/>`;
      })
      .join('\n  ');

    const clipDefs: string[] = [];
    const nodeEls = this.activeGraph.nodes
      .map((node, idx) => {
        const pos = this.positions.get(node.id);
        if (!pos) return '';
        const theme = ENTITY_THEME[node.type] ?? ENTITY_THEME.Activity;
        const stroke =
          this.colorBy === 'community'
            ? COMMUNITY_PALETTE[(node.metrics?.communityId ?? 0) % COMMUNITY_PALETTE.length]
            : theme.stroke;
        const fill = this.colorBy === 'community' ? '#f8fafc' : theme.fill;
        const label = escapeHtml(node.label.length > 28 ? node.label.slice(0, 26) + '…' : node.label);

        if (node.type === 'HumanMadeObject') {
          const rx = pos.x - pos.radius;
          const ry = pos.y - pos.radius * 0.85;
          const rw = pos.radius * 2;
          const rh = pos.radius * 1.7;
          let imgEl = '';
          if (node.thumbnail) {
            const clipId = `clip-obj-${idx}`;
            clipDefs.push(
              `<clipPath id="${clipId}"><rect x="${(rx + 2).toFixed(1)}" y="${(ry + 2).toFixed(1)}" width="${(rw - 4).toFixed(1)}" height="${(rh - 4).toFixed(1)}" rx="5"/></clipPath>`,
            );
            imgEl = `\n  <image href="${escapeHtml(node.thumbnail)}" x="${(rx + 2).toFixed(1)}" y="${(ry + 2).toFixed(1)}" width="${(rw - 4).toFixed(1)}" height="${(rh - 4).toFixed(1)}" preserveAspectRatio="xMidYMid slice" clip-path="url(#${clipId})"/>`;
          }
          return `<rect x="${rx.toFixed(1)}" y="${ry.toFixed(1)}" width="${rw.toFixed(1)}" height="${rh.toFixed(1)}" rx="7" fill="${fill}" stroke="${stroke}" stroke-width="2"/>${imgEl}\n  <text x="${pos.x.toFixed(1)}" y="${(pos.y + pos.radius + 16).toFixed(1)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" fill="#0f172a">${label}</text>`;
        }

        const shape = `<circle cx="${pos.x.toFixed(1)}" cy="${pos.y.toFixed(1)}" r="${pos.radius.toFixed(1)}" fill="${fill}" stroke="${stroke}" stroke-width="2"/>`;
        return `${shape}\n  <text x="${pos.x.toFixed(1)}" y="${(pos.y + pos.radius + 16).toFixed(1)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" fill="#0f172a">${label}</text>`;
      })
      .join('\n  ');

    const defsBlock = clipDefs.length > 0 ? `\n  <defs>\n    ${clipDefs.join('\n    ')}\n  </defs>` : '';
    return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX.toFixed(1)} ${minY.toFixed(1)} ${w} ${h}" width="${w}" height="${h}">${defsBlock}\n  <rect x="${minX.toFixed(1)}" y="${minY.toFixed(1)}" width="${w}" height="${h}" fill="#ffffff"/>\n  ${edgePaths}\n  ${nodeEls}\n</svg>`;
  }

  private loadCorsImage(url: string): Promise<HTMLImageElement | null> {
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img.naturalWidth > 0 ? img : null);
      img.onerror = () => resolve(null);
      img.src = url;
    });
  }

  public async exportPNG(scale = 2): Promise<string | null> {
    if (!this.activeGraph || this.positions.size === 0) return null;
    const width = this.canvas?.clientWidth || 900;
    const height = this.canvas?.clientHeight || 600;
    const offscreen = document.createElement('canvas');
    offscreen.width = width * scale;
    offscreen.height = height * scale;
    const ctx = offscreen.getContext('2d');
    if (!ctx) return null;

    // Preload CORS-safe thumbnails in parallel for object nodes
    const corsImages = new Map<string, HTMLImageElement>();
    await Promise.all(
      this.activeGraph.nodes
        .filter((n) => n.type === 'HumanMadeObject' && Boolean(n.thumbnail))
        .map(async (n) => {
          const loaded = await this.loadCorsImage(n.thumbnail!);
          if (loaded) corsImages.set(n.id, loaded);
        }),
    );

    ctx.scale(scale, scale);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);

    const fit = computeFitTransform(this.positions, width, height, 72);
    ctx.translate(fit.x, fit.y);
    ctx.scale(fit.k, fit.k);

    for (const edge of this.activeGraph.edges) {
      const s = this.positions.get(edge.source);
      const t = this.positions.get(edge.target);
      if (!s || !t) continue;
      const dx = t.x - s.x;
      const dy = t.y - s.y;
      const dist = Math.hypot(dx, dy) || 1;
      const curve = Math.min(28, dist * 0.11);
      const mx = (s.x + t.x) / 2 - (dy / dist) * curve;
      const my = (s.y + t.y) / 2 + (dx / dist) * curve;
      ctx.save();
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.45)';
      ctx.lineWidth = Math.min(4.5, 1.2 + Math.log2(edge.weight + 1) * 1.1);
      ctx.moveTo(s.x, s.y);
      ctx.quadraticCurveTo(mx, my, t.x, t.y);
      ctx.stroke();
      ctx.restore();
    }

    for (const node of this.activeGraph.nodes) {
      const pos = this.positions.get(node.id);
      if (!pos) continue;
      const theme = ENTITY_THEME[node.type] ?? ENTITY_THEME.Activity;
      const stroke =
        this.colorBy === 'community'
          ? COMMUNITY_PALETTE[(node.metrics?.communityId ?? 0) % COMMUNITY_PALETTE.length]
          : theme.stroke;
      ctx.save();
      ctx.fillStyle = this.colorBy === 'community' ? '#f8fafc' : theme.fill;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (node.type === 'HumanMadeObject') {
        ctx.roundRect(pos.x - pos.radius, pos.y - pos.radius * 0.85, pos.radius * 2, pos.radius * 1.7, 7);
      } else {
        ctx.arc(pos.x, pos.y, pos.radius, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.stroke();

      const thumbImg = corsImages.get(node.id);
      if (thumbImg && node.type === 'HumanMadeObject') {
        const r = pos.radius - 2;
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(pos.x - r, pos.y - r * 0.85, r * 2, r * 1.7, 5);
        ctx.clip();
        const imgScale = Math.max((r * 2) / thumbImg.naturalWidth, (r * 1.7) / thumbImg.naturalHeight);
        const drawW = thumbImg.naturalWidth * imgScale;
        const drawH = thumbImg.naturalHeight * imgScale;
        ctx.drawImage(thumbImg, pos.x - drawW / 2, pos.y - drawH / 2, drawW, drawH);
        ctx.restore();
      } else {
        this.drawGlyph(ctx, node.type, pos.x, pos.y, stroke);
      }

      const label = node.label.length > 26 ? node.label.slice(0, 24) + '…' : node.label;
      ctx.font = '500 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#0f172a';
      ctx.fillText(label, pos.x, pos.y + pos.radius + 16);
      ctx.restore();
    }

    return offscreen.toDataURL('image/png');
  }

  public exportGraph(format: 'graphml' | 'gexf' | 'csv' | 'jsonld'): string | { nodesCsv: string; edgesCsv: string } {
    const g = this.activeGraph ?? {
      nodes: [],
      edges: [],
      mode: this.mode,
      summary: {
        nodeCount: 0,
        edgeCount: 0,
        componentCount: 0,
        communityCount: 0,
        entityCounts: { HumanMadeObject: 0, Person: 0, Group: 0, Place: 0, Set: 0, Activity: 0 },
        edgeCounts: {},
      },
    };
    switch (format) {
      case 'graphml':
        return exportGraphML(g);
      case 'gexf':
        return exportGEXF(g);
      case 'csv':
        return exportCSV(g);
      case 'jsonld':
        return exportSubgraphJsonLD(g);
    }
  }

  private rebuildGraph(): void {
    if (!this.baseGraph) return;
    let projected: NetworkGraph;
    if (this.mode === 'actor') {
      projected = projectActorNetwork(this.baseGraph);
    } else if (this.mode === 'ego' && this.egoCenterId) {
      projected = extractEgoNetwork(this.baseGraph, this.egoCenterId, 2);
    } else {
      projected = projectBipartite(this.baseGraph);
    }

    this.activeGraph = computeMetrics(filterGraph(projected, this.filter));
    this.resetLayout();
    this.renderShell();
    this.draw();

    this.dispatchEvent(
      new CustomEvent('micropasts:graph-ready', {
        bubbles: true,
        composed: true,
        detail: { summary: this.activeGraph.summary, mode: this.mode },
      }),
    );
  }

  private resetLayout(): void {
    if (!this.activeGraph) return;
    const width = this.canvas?.clientWidth || 760;
    const height = this.canvas?.clientHeight || 500;
    this.positions = computeInitialPositions(this.activeGraph, width, height, this.layout);
    this.transform = computeFitTransform(this.positions, width, height);
    this.simTicksRemaining =
      this.layout === 'force' ? (this.activeGraph.nodes.length > 120 ? 15 : 30) : 0;
    this.startLoop();
  }

  private startLoop(): void {
    if (this.animFrame !== null) cancelAnimationFrame(this.animFrame);
    const tick = () => {
      const hasActivePath = Boolean(this.pathResult?.found);
      if (this.simTicksRemaining > 0 && this.activeGraph && this.layout === 'force') {
        const width = this.canvas?.clientWidth || 720;
        const height = this.canvas?.clientHeight || 480;
        stepForceLayout(this.activeGraph, this.positions, width, height, 2);
        this.simTicksRemaining--;
      }
      if (hasActivePath) {
        this.pathDashOffset = (this.pathDashOffset + 0.6) % 24;
      }
      this.draw();
      if ((this.simTicksRemaining > 0 && this.layout === 'force') || hasActivePath) {
        this.animFrame = requestAnimationFrame(tick);
      } else {
        this.animFrame = null;
      }
    };
    this.animFrame = requestAnimationFrame(tick);
  }

  private announce(msg: string): void {
    const el = this.shadow.querySelector('.sr-status');
    if (el) el.textContent = msg;
  }

  private renderShell(): void {
    const activeEl = this.shadow.activeElement as HTMLInputElement | null;
    const wasSearchFocused = activeEl?.id === 'search-input';
    const searchSelectionStart = wasSearchFocused ? activeEl.selectionStart : null;
    const searchSelectionEnd = wasSearchFocused ? activeEl.selectionEnd : null;

    const summary = this.activeGraph?.summary;
    const minY = this.baseGraph?.summary.yearMin ?? 1400;
    const maxY = this.baseGraph?.summary.yearMax ?? 2026;
    const currentYearMax = this.filter.yearMax ?? maxY;
    const hasDrawer = Boolean(this.selectedNodeId || this.selectedEdgeId);

    this.shadow.innerHTML = `
      <style>${COMPONENT_STYLES}</style>
      <div class="shell" role="region" aria-label="Linked Art Network Explorer">
        <div class="sr-status" role="status" aria-live="polite"></div>
        <div class="toolbar">
          <div class="toolbar-group">
            <label class="sr-only" for="mode-select">Projection mode</label>
            <select id="mode-select" aria-label="Projection mode">
              <option value="bipartite" ${this.mode === 'bipartite' ? 'selected' : ''}>Bipartite (Object–Actor–Place)</option>
              <option value="actor" ${this.mode === 'actor' ? 'selected' : ''}>Actor-to-Actor Network</option>
              ${this.egoCenterId ? `<option value="ego" ${this.mode === 'ego' ? 'selected' : ''}>Ego-Network</option>` : ''}
            </select>
            <label class="sr-only" for="layout-select">Layout</label>
            <select id="layout-select" aria-label="Graph layout">
              <option value="force" ${this.layout === 'force' ? 'selected' : ''}>Force-Directed</option>
              <option value="radial" ${this.layout === 'radial' ? 'selected' : ''}>Radial Rings</option>
            </select>
            <label class="sr-only" for="color-select">Color encoding</label>
            <select id="color-select" aria-label="Node color encoding">
              <option value="type" ${this.colorBy === 'type' ? 'selected' : ''}>Color: Entity Type</option>
              <option value="community" ${this.colorBy === 'community' ? 'selected' : ''}>Color: Community</option>
            </select>
          </div>
          <div class="toolbar-group">
            <label class="sr-only" for="search-input">Search entities</label>
            <input id="search-input" type="search" placeholder="Focus actors, objects, places…" value="${escapeHtml(this.searchQuery)}" />
          </div>
          <div class="toolbar-spacer"></div>
          <div class="toolbar-group">
            <button id="btn-view-graph" class="${this.view === 'graph' ? 'active' : ''}" aria-pressed="${this.view === 'graph'}">Graph</button>
            <button id="btn-view-table" class="${this.view === 'table' ? 'active' : ''}" aria-pressed="${this.view === 'table'}">Table (A11y)</button>
            <button id="btn-export-png" title="Download high-res PNG">PNG</button>
            <button id="btn-export-svg" title="Download vector SVG">SVG</button>
            <button id="btn-export-csv" title="Download CSV tables">CSV</button>
            <button id="btn-export-graphml" title="Download GraphML">GraphML</button>
            <button id="btn-export-gexf" title="Download GEXF for Gephi">GEXF</button>
            <button id="btn-export-jsonld" title="Download JSON-LD Subgraph">JSON-LD</button>
          </div>
        </div>
        <div class="subbar">
          <span>
            <label for="year-slider">Time window: <strong id="year-label">${minY} – ${currentYearMax}</strong></label>
            <input id="year-slider" type="range" min="${minY}" max="${maxY}" value="${currentYearMax}" />
          </span>
          <span>
            <label for="min-weight">Min weight:</label>
            <input id="min-weight" type="number" min="1" max="50" value="${this.filter.minWeight ?? 1}" style="width:56px" />
          </span>
          <span style="display:inline-flex;flex-wrap:wrap;gap:4px;align-items:center">
            <span>Relations:</span>
            ${EDGE_GROUPS.map(
              (g) =>
                `<button type="button" data-edge-group="${g.id}" class="${this.activeEdgeGroups.has(g.id) ? 'active' : ''}" style="font-size:11px;padding:2px 7px">${g.label}</button>`,
            ).join('')}
          </span>
          <span id="path-status"></span>
        </div>
        <div class="workspace ${hasDrawer ? '' : 'no-drawer'}">
          <div class="stage">
            ${
              this.view === 'graph'
                ? `
                  <canvas id="net-canvas" aria-label="Interactive Linked Art network graph. Switch to Table view for keyboard-accessible adjacency list."></canvas>
                  <div class="zoom-controls" aria-label="Zoom controls">
                    <button id="btn-zoom-in" title="Zoom in" aria-label="Zoom in">+</button>
                    <button id="btn-zoom-out" title="Zoom out" aria-label="Zoom out">−</button>
                    <button id="btn-zoom-fit" title="Fit graph to view" aria-label="Fit graph to view" style="font-size:11px">Fit</button>
                    <button id="btn-fullscreen" title="Toggle fullscreen" aria-label="Toggle fullscreen">⛶</button>
                  </div>
                  <div class="legend" aria-hidden="true">
                    <span class="legend-item"><span class="swatch" style="background:${ENTITY_COLORS.HumanMadeObject}"></span>Object</span>
                    <span class="legend-item"><span class="swatch" style="background:${ENTITY_COLORS.Person}"></span>Person</span>
                    <span class="legend-item"><span class="swatch" style="background:${ENTITY_COLORS.Group}"></span>Group</span>
                    <span class="legend-item"><span class="swatch" style="background:${ENTITY_COLORS.Place}"></span>Place</span>
                    <span class="legend-item"><span class="swatch" style="background:${ENTITY_COLORS.Set}"></span>Collection</span>
                  </div>
                  <div class="stats-badge">
                    ${summary ? `${summary.nodeCount} nodes · ${summary.edgeCount} edges · ${summary.communityCount} clusters` : 'No data loaded'}
                  </div>
                `
                : this.renderTableView()
            }
          </div>
          <aside class="drawer" aria-label="Entity and Relationship Inspector"></aside>
        </div>
        <div class="lightbox-backdrop" id="lightbox" role="dialog" aria-modal="true" aria-label="Image preview" hidden>
          <div class="lightbox-dialog">
            <div class="lightbox-header">
              <span id="lightbox-title"></span>
              <button id="lightbox-close" aria-label="Close image preview">✕</button>
            </div>
            <img id="lightbox-img" class="lightbox-img" src="" alt="" />
          </div>
        </div>
      </div>
    `;

    this.bindToolbarEvents();
    if (this.view === 'graph') {
      this.canvas = this.shadow.querySelector('#net-canvas');
      this.bindCanvasEvents();
    } else {
      this.canvas = null;
      this.bindTableEvents();
    }
    this.renderDrawer();
    this.updatePathStatus();
    if (wasSearchFocused) {
      const searchEl = this.shadow.querySelector('#search-input') as HTMLInputElement | null;
      if (searchEl) {
        searchEl.focus();
        if (searchSelectionStart !== null && searchSelectionEnd !== null) {
          searchEl.setSelectionRange(searchSelectionStart, searchSelectionEnd);
        }
      }
    }
  }

  private renderTableView(): string {
    if (!this.activeGraph || this.activeGraph.nodes.length === 0) {
      return '<div class="table-view"><p>No entities match the current filter.</p></div>';
    }

    const nodeRows = this.activeGraph.nodes
      .map(
        (n) => `
      <tr>
        <td><button class="link-btn" data-node-id="${escapeHtml(n.id)}">${escapeHtml(n.label)}</button></td>
        <td>${escapeHtml(n.type)}</td>
        <td>${escapeHtml(n.roles.join(', '))}</td>
        <td>${n.metrics?.degree ?? 0}</td>
        <td>${n.metrics?.betweenness ?? 0}${n.metrics?.isBridge ? ' (Bridge)' : ''}</td>
        <td>Cluster ${(n.metrics?.communityId ?? 0) + 1}</td>
      </tr>
    `,
      )
      .join('');

    const nodeById = new Map(this.activeGraph.nodes.map((n) => [n.id, n.label]));
    const edgeRows = this.activeGraph.edges
      .map(
        (e) => `
      <tr>
        <td>${escapeHtml(nodeById.get(e.source) ?? e.source)}</td>
        <td><button class="link-btn" data-edge-id="${escapeHtml(e.id)}">${escapeHtml(e.type)}</button></td>
        <td>${escapeHtml(nodeById.get(e.target) ?? e.target)}</td>
        <td>${e.weight}</td>
        <td>${e.dateRange?.beginYear ? `${e.dateRange.beginYear}–${e.dateRange.endYear ?? e.dateRange.beginYear}` : '—'}</td>
      </tr>
    `,
      )
      .join('');

    return `
      <div class="table-view">
        <h3>Entities (${this.activeGraph.nodes.length})</h3>
        <table aria-label="Network Entities">
          <thead>
            <tr>
              <th scope="col">Label</th>
              <th scope="col">Type</th>
              <th scope="col">Roles</th>
              <th scope="col">Degree</th>
              <th scope="col">Betweenness</th>
              <th scope="col">Community</th>
            </tr>
          </thead>
          <tbody>${nodeRows}</tbody>
        </table>
        <h3 style="margin-top:20px">Relationships (${this.activeGraph.edges.length})</h3>
        <table aria-label="Network Relationships">
          <thead>
            <tr>
              <th scope="col">Source</th>
              <th scope="col">Relationship</th>
              <th scope="col">Target</th>
              <th scope="col">Weight</th>
              <th scope="col">Years</th>
            </tr>
          </thead>
          <tbody>${edgeRows}</tbody>
        </table>
      </div>
    `;
  }

  private renderDrawer(): void {
    const workspace = this.shadow.querySelector('.workspace');
    const drawer = this.shadow.querySelector('.drawer');
    const hasSelection = Boolean(this.selectedNodeId || this.selectedEdgeId);
    if (workspace) {
      workspace.classList.toggle('no-drawer', !hasSelection);
    }
    if (!drawer || !this.activeGraph || !hasSelection) {
      if (drawer) drawer.innerHTML = '';
      return;
    }

    if (this.selectedNodeId) {
      const node = this.activeGraph.nodes.find((n) => n.id === this.selectedNodeId);
      if (!node) return;
      const connectedEdges = this.activeGraph.edges.filter(
        (e) => e.source === node.id || e.target === node.id,
      );
      const nodeMap = new Map(this.activeGraph.nodes.map((n) => [n.id, n]));

      const connectedRows = connectedEdges
        .map((e) => {
          const otherId = e.source === node.id ? e.target : e.source;
          const other = nodeMap.get(otherId);
          const dir = e.directed ? (e.source === node.id ? '→' : '←') : '↔';
          const years = e.dateRange?.beginYear
            ? `${e.dateRange.beginYear}${e.dateRange.endYear && e.dateRange.endYear !== e.dateRange.beginYear ? `–${e.dateRange.endYear}` : ''}`
            : '—';
          return `
            <tr>
              <td><button class="link-btn" data-jump-node="${escapeHtml(otherId)}">${escapeHtml(other?.label ?? otherId)}</button></td>
              <td>${dir} ${escapeHtml(e.type.replace(/_/g, ' '))}</td>
              <td>${e.weight}</td>
              <td>${years}</td>
            </tr>
          `;
        })
        .join('');

      const authHtml = node.authorities
        .map(
          (a) =>
            `<a class="pill" href="${escapeHtml(a.uri)}" target="_blank" rel="noopener noreferrer">${escapeHtml(a.source)} ↗</a>`,
        )
        .join('');

      drawer.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
          <h3>${escapeHtml(node.label)}</h3>
          <button id="btn-close-drawer" aria-label="Close inspector">✕</button>
        </div>
        <div class="pill-row">
          <span class="pill">${escapeHtml(node.type)}</span>
          ${node.metrics?.isBridge ? '<span class="pill bridge">Bridge Actor</span>' : ''}
          ${node.roles.map((r) => `<span class="pill">${escapeHtml(r)}</span>`).join('')}
        </div>
        ${
          node.thumbnail
            ? `<img class="thumb" id="drawer-thumb" src="${escapeHtml(node.thumbnail)}" alt="${escapeHtml(node.label)}" title="Click to view larger image" tabindex="0" role="button" />`
            : ''
        }
        ${authHtml ? `<div class="pill-row">${authHtml}</div>` : ''}
        <div class="metric-grid">
          <div class="metric-card"><div class="val">${node.metrics?.degree ?? 0}</div><div class="lbl">Degree</div></div>
          <div class="metric-card"><div class="val">${node.metrics?.betweenness ?? 0}</div><div class="lbl">Betweenness</div></div>
          <div class="metric-card"><div class="val">#${(node.metrics?.communityId ?? 0) + 1}</div><div class="lbl">Cluster</div></div>
        </div>
        <div style="display:flex;flex-direction:column;gap:6px;margin:8px 0">
          <button id="btn-ego-focus" class="primary" style="width:100%">Explore 2-Hop Ego Network</button>
          <div style="display:flex;gap:6px">
            <button id="btn-path-start" style="flex:1">${this.pathOriginId === node.id ? '✓ Path Start' : 'Set as Path Start'}</button>
            ${
              this.pathOriginId && this.pathOriginId !== node.id
                ? `<button id="btn-path-to" class="primary" style="flex:1">Find Path Here</button>`
                : ''
            }
          </div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:14px">
          <div class="section-title" style="margin:0">Connections (${connectedEdges.length})</div>
          ${connectedEdges.length > 0 ? '<button id="btn-export-node-csv" style="font-size:11px;padding:2px 8px">Export CSV</button>' : ''}
        </div>
        ${
          connectedEdges.length > 0
            ? `<div style="overflow-x:auto;margin-top:6px">
                <table style="font-size:11px" aria-label="Connections for ${escapeHtml(node.label)}">
                  <thead>
                    <tr>
                      <th scope="col">Entity</th>
                      <th scope="col">Relation</th>
                      <th scope="col">Wt</th>
                      <th scope="col">Years</th>
                    </tr>
                  </thead>
                  <tbody>${connectedRows}</tbody>
                </table>
              </div>`
            : '<p style="font-size:12px;color:var(--la-net-text-muted)">No visible connections</p>'
        }
        ${
          node.type === 'HumanMadeObject' && node.rawRecord
            ? `<div class="section-title">Linked Art JSON-LD</div>
               <pre class="json-snippet">${escapeHtml(JSON.stringify(node.rawRecord, null, 2).slice(0, 1400))}</pre>`
            : ''
        }
      `;

      drawer.querySelector('#btn-close-drawer')?.addEventListener('click', () => {
        this.selectedNodeId = null;
        this.renderDrawer();
        this.draw();
      });
      drawer.querySelector('#btn-ego-focus')?.addEventListener('click', () => {
        this.focusEgo(node.id, 2);
      });
      drawer.querySelector('#btn-path-start')?.addEventListener('click', () => {
        this.pathOriginId = node.id;
        this.announce(`Set ${node.label} as path start. Click another node to find a connection.`);
        this.renderDrawer();
      });
      drawer.querySelector('#btn-path-to')?.addEventListener('click', () => {
        if (this.pathOriginId) {
          this.findPath(this.pathOriginId, node.id);
        }
      });
      const thumbEl = drawer.querySelector('#drawer-thumb');
      const openThumbModal = () => {
        if (node.thumbnail) {
          this.openLightbox(node.thumbnail, node.label);
        }
      };
      thumbEl?.addEventListener('click', openThumbModal);
      thumbEl?.addEventListener('keydown', (e) => {
        if ((e as KeyboardEvent).key === 'Enter' || (e as KeyboardEvent).key === ' ') {
          e.preventDefault();
          openThumbModal();
        }
      });
      drawer.querySelector('#btn-export-node-csv')?.addEventListener('click', () => {
        const csvEsc = (v: string | number) => {
          const s = String(v);
          return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        };
        const rows = [
          ['node', 'direction', 'relation', 'connected_entity', 'connected_type', 'weight', 'years'].join(','),
          ...connectedEdges.map((e) => {
            const otherId = e.source === node.id ? e.target : e.source;
            const other = nodeMap.get(otherId);
            const dir = e.directed ? (e.source === node.id ? 'outgoing' : 'incoming') : 'undirected';
            const years = e.dateRange?.beginYear
              ? `${e.dateRange.beginYear}-${e.dateRange.endYear ?? e.dateRange.beginYear}`
              : '';
            return [
              csvEsc(node.label),
              csvEsc(dir),
              csvEsc(e.type),
              csvEsc(other?.label ?? otherId),
              csvEsc(other?.type ?? ''),
              csvEsc(e.weight),
              csvEsc(years),
            ].join(',');
          }),
        ].join('\n');
        const blob = new Blob([rows], { type: 'text/csv' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${node.label.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32)}-connections.csv`;
        a.click();
        URL.revokeObjectURL(url);
      });
      drawer.querySelectorAll('[data-jump-node]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const targetId = (btn as HTMLElement).dataset.jumpNode;
          if (targetId) this.selectNode(targetId);
        });
      });
      return;
    }

    if (this.selectedEdgeId) {
      const edge = this.activeGraph.edges.find((e) => e.id === this.selectedEdgeId);
      if (!edge) return;
      const sNode = this.activeGraph.nodes.find((n) => n.id === edge.source);
      const tNode = this.activeGraph.nodes.find((n) => n.id === edge.target);

      const citationsHtml = edge.citations
        .map(
          (c) => `
          <li class="list-item">
            <strong>${escapeHtml(c.eventType)}</strong>: ${escapeHtml(c.label ?? '')}
            ${c.dateRange?.beginYear ? `<div>Years: ${c.dateRange.beginYear}–${c.dateRange.endYear ?? c.dateRange.beginYear}</div>` : ''}
            ${c.objectLabel ? `<div>Object: ${escapeHtml(c.objectLabel)}</div>` : ''}
            ${
              c.rawEvent
                ? `<pre class="json-snippet">${escapeHtml(JSON.stringify(c.rawEvent, null, 2).slice(0, 600))}</pre>`
                : ''
            }
          </li>
        `,
        )
        .join('');

      drawer.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
          <h3>${escapeHtml(edge.type)}</h3>
          <button id="btn-close-drawer" aria-label="Close inspector">✕</button>
        </div>
        <p style="font-size:13px;margin:4px 0">
          <strong>${escapeHtml(sNode?.label ?? edge.source)}</strong>
          ${edge.directed ? ' → ' : ' ↔ '}
          <strong>${escapeHtml(tNode?.label ?? edge.target)}</strong>
        </p>
        <div class="pill-row">
          <span class="pill">Weight: ${edge.weight}</span>
          ${edge.roles.map((r) => `<span class="pill">${escapeHtml(r)}</span>`).join('')}
        </div>
        <div class="section-title">Supporting Events (${edge.citations.length})</div>
        <ul class="list">${citationsHtml}</ul>
      `;

      drawer.querySelector('#btn-close-drawer')?.addEventListener('click', () => {
        this.selectedEdgeId = null;
        this.renderDrawer();
        this.draw();
      });
    }
  }

  private bindToolbarEvents(): void {
    this.shadow.querySelector('#mode-select')?.addEventListener('change', (e) => {
      const val = (e.target as HTMLSelectElement).value as ProjectionMode;
      this.mode = val;
      this.rebuildGraph();
    });

    this.shadow.querySelector('#layout-select')?.addEventListener('change', (e) => {
      const val = (e.target as HTMLSelectElement).value as LayoutMode;
      this.layout = val;
      this.resetLayout();
    });

    this.shadow.querySelector('#color-select')?.addEventListener('change', (e) => {
      this.colorBy = (e.target as HTMLSelectElement).value as 'type' | 'community';
      this.draw();
    });

    this.shadow.querySelectorAll('[data-edge-group]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const gid = (btn as HTMLElement).dataset.edgeGroup;
        if (!gid) return;
        if (this.activeEdgeGroups.has(gid)) {
          if (this.activeEdgeGroups.size > 1) this.activeEdgeGroups.delete(gid);
        } else {
          this.activeEdgeGroups.add(gid);
        }
        const allowedTypes: EdgeType[] = [];
        for (const g of EDGE_GROUPS) {
          if (this.activeEdgeGroups.has(g.id)) allowedTypes.push(...g.types);
        }
        this.setFilter({
          edgeTypes: this.activeEdgeGroups.size === EDGE_GROUPS.length ? undefined : allowedTypes,
        });
      });
    });

    this.shadow.querySelector('#search-input')?.addEventListener('input', (e) => {
      const val = (e.target as HTMLInputElement).value;
      if (this.filterDebounceTimer !== null) window.clearTimeout(this.filterDebounceTimer);
      this.filterDebounceTimer = window.setTimeout(() => {
        this.filterDebounceTimer = null;
        this.setFilter({ searchQuery: val });
      }, 220);
    });

    this.shadow.querySelector('#year-slider')?.addEventListener('input', (e) => {
      const val = Number.parseInt((e.target as HTMLInputElement).value, 10);
      const minY = this.baseGraph?.summary.yearMin ?? 1400;
      const yearLabel = this.shadow.querySelector('#year-label');
      if (yearLabel) yearLabel.textContent = `${minY} – ${val}`;
      if (this.filterDebounceTimer !== null) window.clearTimeout(this.filterDebounceTimer);
      this.filterDebounceTimer = window.setTimeout(() => {
        this.filterDebounceTimer = null;
        this.setFilter({ yearMax: val });
      }, 120);
    });

    this.shadow.querySelector('#min-weight')?.addEventListener('change', (e) => {
      const val = Number.parseInt((e.target as HTMLInputElement).value, 10) || 1;
      this.setFilter({ minWeight: Math.max(1, val) });
    });

    this.shadow.querySelector('#btn-view-graph')?.addEventListener('click', () => {
      this.view = 'graph';
      this.renderShell();
      this.draw();
    });

    this.shadow.querySelector('#btn-view-table')?.addEventListener('click', () => {
      this.view = 'table';
      this.renderShell();
    });

    this.shadow.querySelector('#btn-clear-path')?.addEventListener('click', () => {
      this.clearPath();
      this.renderShell();
      this.draw();
    });

    const triggerDownload = (filename: string, content: string, mime: string) => {
      const blob = new Blob([content], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    };

    this.shadow.querySelector('#btn-export-png')?.addEventListener('click', () => {
      void this.exportPNG(2).then((dataUrl) => {
        if (!dataUrl) return;
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = 'linked-art-network.png';
        a.click();
      });
    });
    this.shadow.querySelector('#btn-export-svg')?.addEventListener('click', () => {
      triggerDownload('linked-art-network.svg', this.exportSVG(), 'image/svg+xml');
    });
    this.shadow.querySelector('#btn-export-csv')?.addEventListener('click', () => {
      const { nodesCsv, edgesCsv } = this.exportGraph('csv') as { nodesCsv: string; edgesCsv: string };
      triggerDownload('linked-art-nodes.csv', nodesCsv, 'text/csv');
      triggerDownload('linked-art-edges.csv', edgesCsv, 'text/csv');
    });
    this.shadow.querySelector('#btn-export-graphml')?.addEventListener('click', () => {
      triggerDownload('linked-art-network.graphml', this.exportGraph('graphml') as string, 'application/xml');
    });
    this.shadow.querySelector('#btn-export-gexf')?.addEventListener('click', () => {
      triggerDownload('linked-art-network.gexf', this.exportGraph('gexf') as string, 'application/xml');
    });
    this.shadow.querySelector('#btn-export-jsonld')?.addEventListener('click', () => {
      triggerDownload('linked-art-subgraph.jsonld', this.exportGraph('jsonld') as string, 'application/ld+json');
    });

    const lightbox = this.shadow.querySelector('#lightbox');
    this.shadow.querySelector('#lightbox-close')?.addEventListener('click', () => this.closeLightbox());
    lightbox?.addEventListener('click', (e) => {
      if (e.target === lightbox) this.closeLightbox();
    });
    lightbox?.addEventListener('keydown', (e) => {
      if ((e as KeyboardEvent).key === 'Escape') this.closeLightbox();
    });
  }

  private openLightbox(src: string, title: string): void {
    const lightbox = this.shadow.querySelector('#lightbox') as HTMLElement | null;
    const img = this.shadow.querySelector('#lightbox-img') as HTMLImageElement | null;
    const titleEl = this.shadow.querySelector('#lightbox-title');
    const closeBtn = this.shadow.querySelector('#lightbox-close') as HTMLButtonElement | null;
    if (!lightbox || !img) return;
    // Upgrade Wikimedia width param for crisp high-res preview
    img.src = src.replace(/([?&]width=)\d+/, '$11200');
    img.alt = title;
    if (titleEl) titleEl.textContent = title;
    lightbox.hidden = false;
    closeBtn?.focus();
  }

  private closeLightbox(): void {
    const lightbox = this.shadow.querySelector('#lightbox') as HTMLElement | null;
    if (lightbox) lightbox.hidden = true;
  }

  private bindTableEvents(): void {
    this.shadow.querySelectorAll('[data-node-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = (btn as HTMLElement).dataset.nodeId;
        if (id) {
          this.selectNode(id);
          this.renderShell();
        }
      });
    });
    this.shadow.querySelectorAll('[data-edge-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = (btn as HTMLElement).dataset.edgeId;
        if (id) {
          this.selectEdge(id);
          this.renderShell();
        }
      });
    });
  }

  private screenToWorld(clientX: number, clientY: number): { x: number; y: number } {
    if (!this.canvas) return { x: 0, y: 0 };
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: (clientX - rect.left - this.transform.x) / this.transform.k,
      y: (clientY - rect.top - this.transform.y) / this.transform.k,
    };
  }

  private hitTestNode(wx: number, wy: number): PositionedNode | null {
    for (const pos of this.positions.values()) {
      const dx = wx - pos.x;
      const dy = wy - pos.y;
      if (dx * dx + dy * dy <= (pos.radius + 4) * (pos.radius + 4)) {
        return pos;
      }
    }
    return null;
  }

  private hitTestEdge(wx: number, wy: number): NetworkEdge | null {
    if (!this.activeGraph) return null;
    for (const edge of this.activeGraph.edges) {
      const s = this.positions.get(edge.source);
      const t = this.positions.get(edge.target);
      if (!s || !t) continue;
      const dx = t.x - s.x;
      const dy = t.y - s.y;
      const lenSq = dx * dx + dy * dy;
      if (lenSq === 0) continue;
      const proj = Math.max(0, Math.min(1, ((wx - s.x) * dx + (wy - s.y) * dy) / lenSq));
      const px = s.x + proj * dx;
      const py = s.y + proj * dy;
      const dist = Math.hypot(wx - px, wy - py);
      if (dist <= 6) return edge;
    }
    return null;
  }

  private clampTransform(): void {
    if (!this.canvas || this.positions.size === 0) return;
    const width = this.canvas.clientWidth || 760;
    const height = this.canvas.clientHeight || 500;
    const fit = computeFitTransform(this.positions, width, height, 72);

    // Constrain zoom between slightly wider than fit-to-view and 3.5x
    const minK = Math.max(0.25, Math.min(0.85, fit.k * 0.85));
    const maxK = 3.5;
    this.transform.k = Math.max(minK, Math.min(maxK, this.transform.k));

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of this.positions.values()) {
      minX = Math.min(minX, p.x - p.radius);
      maxX = Math.max(maxX, p.x + p.radius);
      minY = Math.min(minY, p.y - p.radius);
      maxY = Math.max(maxY, p.y + p.radius);
    }

    const k = this.transform.k;
    const margin = 80;
    // Keep graph bounding box intersecting the viewport with at least `margin` px visible
    const minTx = margin - maxX * k;
    const maxTx = width - margin - minX * k;
    const minTy = margin - maxY * k;
    const maxTy = height - margin - minY * k;

    if (minTx <= maxTx) {
      this.transform.x = Math.max(minTx, Math.min(maxTx, this.transform.x));
    } else {
      this.transform.x = (minTx + maxTx) / 2;
    }
    if (minTy <= maxTy) {
      this.transform.y = Math.max(minTy, Math.min(maxTy, this.transform.y));
    } else {
      this.transform.y = (minTy + maxTy) / 2;
    }
  }

  public fitToView(): void {
    if (!this.canvas || this.positions.size === 0) return;
    const width = this.canvas.clientWidth || 760;
    const height = this.canvas.clientHeight || 500;
    this.transform = computeFitTransform(this.positions, width, height, 72);
    this.draw();
  }

  private zoomBy(factor: number): void {
    if (!this.canvas) return;
    const width = this.canvas.clientWidth || 760;
    const height = this.canvas.clientHeight || 500;
    const cx = width / 2;
    const cy = height / 2;
    const prevK = this.transform.k;
    this.transform.k = prevK * factor;
    this.clampTransform();
    const nextK = this.transform.k;
    this.transform.x = cx - ((cx - this.transform.x) / prevK) * nextK;
    this.transform.y = cy - ((cy - this.transform.y) / prevK) * nextK;
    this.clampTransform();
    this.draw();
  }

  private bindCanvasEvents(): void {
    const canvas = this.canvas;
    if (!canvas) return;

    this.shadow.querySelector('#btn-zoom-in')?.addEventListener('click', () => this.zoomBy(1.25));
    this.shadow.querySelector('#btn-zoom-out')?.addEventListener('click', () => this.zoomBy(0.8));
    this.shadow.querySelector('#btn-zoom-fit')?.addEventListener('click', () => this.fitToView());
    this.shadow.querySelector('#btn-fullscreen')?.addEventListener('click', () => {
      if (document.fullscreenElement === this) {
        void document.exitFullscreen();
      } else {
        void this.requestFullscreen?.();
      }
      setTimeout(() => this.fitToView(), 120);
    });

    canvas.addEventListener('dblclick', () => this.fitToView());

    canvas.addEventListener('mousedown', (e) => {
      const { x, y } = this.screenToWorld(e.clientX, e.clientY);
      const hitNode = this.hitTestNode(x, y);
      if (hitNode) {
        this.isDraggingNode = hitNode;
        this.dragStart = { x: e.clientX, y: e.clientY };
        this.dragMoved = false;
        return;
      }
      const hitEdge = this.hitTestEdge(x, y);
      if (hitEdge) {
        this.selectEdge(hitEdge.id);
        return;
      }
      this.isPanning = true;
      this.panStart = { x: e.clientX - this.transform.x, y: e.clientY - this.transform.y };
    });

    canvas.addEventListener('mousemove', (e) => {
      if (this.isDraggingNode) {
        const dist = Math.hypot(e.clientX - this.dragStart.x, e.clientY - this.dragStart.y);
        if (dist > 4) {
          this.dragMoved = true;
          this.isDraggingNode.pinned = true;
        }
        if (this.dragMoved) {
          const { x, y } = this.screenToWorld(e.clientX, e.clientY);
          this.isDraggingNode.x = x;
          this.isDraggingNode.y = y;
          this.draw();
        }
      } else if (this.isPanning) {
        this.transform.x = e.clientX - this.panStart.x;
        this.transform.y = e.clientY - this.panStart.y;
        this.clampTransform();
        this.draw();
      } else {
        const { x, y } = this.screenToWorld(e.clientX, e.clientY);
        const hit = this.hitTestNode(x, y);
        const nextHover = hit?.id ?? null;
        const hasEdgeHit =
          !hit && (this.activeGraph?.edges.length ?? 0) <= 150 && Boolean(this.hitTestEdge(x, y));
        canvas.style.cursor = hit || hasEdgeHit ? 'pointer' : 'grab';
        if (nextHover !== this.hoveredNodeId) {
          this.hoveredNodeId = nextHover;
          this.draw();
        }
      }
    });

    const endDrag = () => {
      if (this.isDraggingNode && !this.dragMoved) {
        this.selectNode(this.isDraggingNode.id);
      }
      this.isDraggingNode = null;
      this.isPanning = false;
      this.dragMoved = false;
    };
    canvas.addEventListener('mouseup', endDrag);
    canvas.addEventListener('mouseleave', () => {
      this.isDraggingNode = null;
      this.isPanning = false;
      this.dragMoved = false;
      if (this.hoveredNodeId !== null) {
        this.hoveredNodeId = null;
        this.draw();
      }
    });

    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        // Smooth exponential zoom for both trackpads and mouse wheels
        const factor = Math.max(0.9, Math.min(1.1, Math.exp(-e.deltaY * 0.0022)));
        const rect = canvas.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        const prevK = this.transform.k;
        this.transform.k = prevK * factor;
        this.clampTransform();
        const nextK = this.transform.k;
        this.transform.x = mx - ((mx - this.transform.x) / prevK) * nextK;
        this.transform.y = my - ((my - this.transform.y) / prevK) * nextK;
        this.clampTransform();
        this.draw();
      },
      { passive: false },
    );
  }

  private getCachedImage(url: string): HTMLImageElement | null {
    const existing = this.imageCache.get(url);
    if (existing === 'error') return null;
    if (existing) return existing.complete && existing.naturalWidth > 0 ? existing : null;

    const img = new Image();
    img.onload = () => this.draw();
    img.onerror = () => {
      this.imageCache.set(url, 'error');
    };
    img.src = url;
    this.imageCache.set(url, img);
    return null;
  }

  private drawGlyph(ctx: CanvasRenderingContext2D, type: EntityType, x: number, y: number, color: string): void {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (type === 'HumanMadeObject') {
      // Minimalist framed artwork icon
      ctx.strokeRect(x - 6, y - 5, 12, 10);
      ctx.beginPath();
      ctx.moveTo(x - 4, y + 3);
      ctx.lineTo(x - 1, y - 1);
      ctx.lineTo(x + 2, y + 2);
      ctx.lineTo(x + 4, y);
      ctx.stroke();
    } else if (type === 'Person') {
      // Minimalist portrait silhouette
      ctx.beginPath();
      ctx.arc(x, y - 3, 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y + 6, 5.5, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    } else if (type === 'Group') {
      // Minimalist museum / institution pediment
      ctx.beginPath();
      ctx.moveTo(x - 6, y - 2);
      ctx.lineTo(x, y - 6.5);
      ctx.lineTo(x + 6, y - 2);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - 4, y - 1);
      ctx.lineTo(x - 4, y + 4.5);
      ctx.moveTo(x, y - 1);
      ctx.lineTo(x, y + 4.5);
      ctx.moveTo(x + 4, y - 1);
      ctx.lineTo(x + 4, y + 4.5);
      ctx.moveTo(x - 6, y + 5);
      ctx.lineTo(x + 6, y + 5);
      ctx.stroke();
    } else if (type === 'Place') {
      // Minimalist map pin
      ctx.beginPath();
      ctx.arc(x, y - 2, 4, Math.PI * 0.85, Math.PI * 2.15);
      ctx.lineTo(x, y + 6);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y - 2, 1.3, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Stacked collection layers
      ctx.beginPath();
      ctx.moveTo(x, y - 5);
      ctx.lineTo(x + 6, y - 1.5);
      ctx.lineTo(x, y + 2);
      ctx.lineTo(x - 6, y - 1.5);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - 5.5, y + 2.5);
      ctx.lineTo(x, y + 5.5);
      ctx.lineTo(x + 5.5, y + 2.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  private draw(): void {
    if (!this.canvas || !this.activeGraph || this.view !== 'graph') return;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const width = this.canvas.clientWidth || 760;
    const height = this.canvas.clientHeight || 500;
    if (this.canvas.width !== width * dpr || this.canvas.height !== height * dpr) {
      this.canvas.width = width * dpr;
      this.canvas.height = height * dpr;
    }

    const styles = getComputedStyle(this);
    const isDark =
      this.getAttribute('theme') === 'dark' ||
      (this.getAttribute('theme') === 'auto' &&
        window.matchMedia?.('(prefers-color-scheme: dark)').matches);
    const textColor = styles.getPropertyValue('--la-net-text').trim() || (isDark ? '#f8fafc' : '#0f172a');

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    // Fast dot grid using fillRect
    const gridStep = 28 * this.transform.k;
    if (gridStep >= 14) {
      ctx.fillStyle = isDark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(100, 116, 139, 0.16)';
      const offsetX = ((this.transform.x % gridStep) + gridStep) % gridStep;
      const offsetY = ((this.transform.y % gridStep) + gridStep) % gridStep;
      for (let gx = offsetX; gx < width; gx += gridStep) {
        for (let gy = offsetY; gy < height; gy += gridStep) {
          ctx.fillRect(gx, gy, 1.5, 1.5);
        }
      }
    }

    // World-space viewport bounds for frustum culling
    const viewMinX = -this.transform.x / this.transform.k - 80;
    const viewMaxX = (width - this.transform.x) / this.transform.k + 80;
    const viewMinY = -this.transform.y / this.transform.k - 80;
    const viewMaxY = (height - this.transform.y) / this.transform.k + 80;
    const useShadows = this.activeGraph.nodes.length <= 60;

    ctx.translate(this.transform.x, this.transform.y);
    ctx.scale(this.transform.k, this.transform.k);

    const pathEdgeSet = new Set(this.pathResult?.edgeIds ?? []);
    const pathNodeSet = new Set(this.pathResult?.nodeIds ?? []);
    const hasPathSpotlight = Boolean(this.pathResult?.found && pathNodeSet.size > 0);
    const hasSearchSpotlight = !hasPathSpotlight && this.searchMatchIds.size > 0;
    const searchNeighborIds = new Set<string>();
    if (hasSearchSpotlight) {
      for (const e of this.activeGraph.edges) {
        if (this.searchMatchIds.has(e.source)) searchNeighborIds.add(e.target);
        if (this.searchMatchIds.has(e.target)) searchNeighborIds.add(e.source);
      }
    }

    // Draw curved Bézier edges
    for (const edge of this.activeGraph.edges) {
      const s = this.positions.get(edge.source);
      const t = this.positions.get(edge.target);
      if (!s || !t) continue;

      const isPathEdge = pathEdgeSet.has(edge.id);
      const isSearchEdge =
        hasSearchSpotlight &&
        (this.searchMatchIds.has(edge.source) || this.searchMatchIds.has(edge.target));
      const isHighlighted =
        isPathEdge ||
        isSearchEdge ||
        edge.id === this.selectedEdgeId ||
        (!hasPathSpotlight &&
          !hasSearchSpotlight &&
          this.selectedNodeId !== null &&
          (edge.source === this.selectedNodeId || edge.target === this.selectedNodeId));

      const dx = t.x - s.x;
      const dy = t.y - s.y;
      const dist = Math.hypot(dx, dy) || 1;
      // Gentle perpendicular curve offset
      const curve = Math.min(28, dist * 0.11);
      const mx = (s.x + t.x) / 2 - (dy / dist) * curve;
      const my = (s.y + t.y) / 2 + (dx / dist) * curve;

      ctx.save();
      if ((hasPathSpotlight && !isPathEdge) || (hasSearchSpotlight && !isSearchEdge)) {
        ctx.globalAlpha = 0.14;
      }
      ctx.beginPath();
      if (isPathEdge) {
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 5;
        ctx.shadowColor = 'rgba(245, 158, 11, 0.55)';
        ctx.shadowBlur = 12;
        ctx.moveTo(s.x, s.y);
        ctx.quadraticCurveTo(mx, my, t.x, t.y);
        ctx.stroke();

        // Animated flowing highlight dashes on top of the path edge
        ctx.shadowBlur = 0;
        ctx.beginPath();
        ctx.setLineDash([8, 8]);
        ctx.lineDashOffset = -this.pathDashOffset;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.moveTo(s.x, s.y);
        ctx.quadraticCurveTo(mx, my, t.x, t.y);
        ctx.stroke();
      } else {
        if (edge.type === 'attributed_by' || edge.type === 'influenced_by' || edge.type === 'co_occurred') {
          ctx.setLineDash([5, 5]);
        }
        ctx.strokeStyle = isHighlighted
          ? '#2563eb'
          : isDark
            ? 'rgba(148, 163, 184, 0.35)'
            : 'rgba(100, 116, 139, 0.38)';
        ctx.lineWidth = Math.min(4.5, 1.2 + Math.log2(edge.weight + 1) * 1.1) + (isHighlighted ? 1 : 0);
        ctx.moveTo(s.x, s.y);
        ctx.quadraticCurveTo(mx, my, t.x, t.y);
        ctx.stroke();
      }

      // Subtle arrowhead along tangent at target boundary
      if (edge.directed) {
        const angle = Math.atan2(t.y - my, t.x - mx);
        const ax = t.x - Math.cos(angle) * (t.radius + 5);
        const ay = t.y - Math.sin(angle) * (t.radius + 5);
        ctx.setLineDash([]);
        ctx.fillStyle = ctx.strokeStyle;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(ax - 7 * Math.cos(angle - Math.PI / 6.5), ay - 7 * Math.sin(angle - Math.PI / 6.5));
        ctx.lineTo(ax - 7 * Math.cos(angle + Math.PI / 6.5), ay - 7 * Math.sin(angle + Math.PI / 6.5));
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // Draw refined shadowed nodes with vector glyphs
    const showAllLabels = this.activeGraph.nodes.length <= 45 || this.transform.k > 0.9;
    for (const node of this.activeGraph.nodes) {
      const pos = this.positions.get(node.id);
      if (!pos) continue;
      if (pos.x < viewMinX || pos.x > viewMaxX || pos.y < viewMinY || pos.y > viewMaxY) continue;

      const isPathNode = pathNodeSet.has(node.id);
      const isSearchMatch = hasSearchSpotlight && this.searchMatchIds.has(node.id);
      const isSearchContext = hasSearchSpotlight && searchNeighborIds.has(node.id);
      const isSelected = node.id === this.selectedNodeId || isPathNode || isSearchMatch;
      const isHovered = node.id === this.hoveredNodeId;
      const theme = ENTITY_THEME[node.type] ?? ENTITY_THEME.Activity;

      ctx.save();
      if (
        (hasPathSpotlight && !isPathNode) ||
        (hasSearchSpotlight && !isSearchMatch && !isSearchContext)
      ) {
        ctx.globalAlpha = 0.16;
      } else if (hasSearchSpotlight && !isSearchMatch && isSearchContext) {
        ctx.globalAlpha = 0.65;
      }

      // Elevation shadow (only on smaller graphs or selected/hovered nodes for 60fps performance)
      if (useShadows || isSelected || isHovered) {
        ctx.shadowColor = isPathNode
          ? 'rgba(245, 158, 11, 0.65)'
          : isDark
            ? 'rgba(0, 0, 0, 0.45)'
            : 'rgba(15, 23, 42, 0.14)';
        ctx.shadowBlur = isPathNode ? 22 : isSelected || isHovered ? 18 : 10;
        ctx.shadowOffsetY = 3;
      }

      const communityColor =
        COMMUNITY_PALETTE[(node.metrics?.communityId ?? 0) % COMMUNITY_PALETTE.length];
      const baseStroke = this.colorBy === 'community' ? communityColor : theme.stroke;
      const baseFill = this.colorBy === 'community' ? (isDark ? '#1e293b' : '#f8fafc') : isDark ? '#1e293b' : theme.fill;

      ctx.fillStyle = baseFill;
      ctx.strokeStyle = isPathNode ? '#f59e0b' : isSelected ? '#2563eb' : isHovered ? '#3b82f6' : baseStroke;
      ctx.lineWidth = isPathNode ? 3.5 : isSelected ? 3 : isHovered ? 2.6 : 2;

      ctx.beginPath();
      if (node.type === 'HumanMadeObject') {
        const r = pos.radius;
        ctx.roundRect(pos.x - r, pos.y - r * 0.85, r * 2, r * 1.7, 7);
      } else {
        ctx.arc(pos.x, pos.y, pos.radius, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.stroke();

      // Bridge actor warm gold outer ring
      if (node.metrics?.isBridge) {
        ctx.beginPath();
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 1.75;
        ctx.setLineDash([4, 3]);
        ctx.arc(pos.x, pos.y, pos.radius + 5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Crisp inner image thumbnail (if available) or vector glyph
      const thumbImg = node.thumbnail ? this.getCachedImage(node.thumbnail) : null;
      if (thumbImg && node.type === 'HumanMadeObject') {
        const r = pos.radius - 2;
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(pos.x - r, pos.y - r * 0.85, r * 2, r * 1.7, 5);
        ctx.clip();
        const scale = Math.max((r * 2) / thumbImg.naturalWidth, (r * 1.7) / thumbImg.naturalHeight);
        const drawW = thumbImg.naturalWidth * scale;
        const drawH = thumbImg.naturalHeight * scale;
        ctx.drawImage(thumbImg, pos.x - drawW / 2, pos.y - drawH / 2, drawW, drawH);
        ctx.restore();
      } else {
        this.drawGlyph(ctx, node.type, pos.x, pos.y, isDark ? '#e2e8f0' : theme.stroke);
      }

      // Frosted label pill below node
      if (showAllLabels || isSelected || (node.metrics?.degree ?? 0) >= 3) {
        const label = node.label.length > 26 ? node.label.slice(0, 24) + '…' : node.label;
        ctx.font = `${isSelected ? '600 ' : '500 '}11px system-ui, -apple-system, sans-serif`;
        const textWidth = ctx.measureText(label).width;
        const pillW = textWidth + 12;
        const pillH = 20;
        const pillX = pos.x - pillW / 2;
        const pillY = pos.y + pos.radius + 7;

        ctx.fillStyle = isDark ? 'rgba(15, 23, 42, 0.88)' : 'rgba(255, 255, 255, 0.92)';
        ctx.strokeStyle = isSelected
          ? '#2563eb'
          : isDark
            ? 'rgba(51, 65, 85, 0.85)'
            : 'rgba(203, 213, 225, 0.9)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(pillX, pillY, pillW, pillH, 10);
        ctx.fill();
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = textColor;
        ctx.fillText(label, pos.x, pillY + pillH / 2);
      }

      ctx.restore();
    }

    ctx.restore();
  }
}

export function registerLinkedArtNetwork(): void {
  if (typeof customElements !== 'undefined' && !customElements.get('linked-art-network')) {
    customElements.define('linked-art-network', LinkedArtNetworkElement);
  }
}
