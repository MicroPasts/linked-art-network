import { describe, expect, it } from 'vitest';
import {
  computeMetrics,
  extractEgoNetwork,
  extractLinkedArtGraph,
  filterGraph,
  findShortestPath,
  projectActorNetwork,
  projectBipartite,
} from '../src/core/index';
import { EUROPEAN_PAINTINGS_BUNDLE } from '../demo/datasets';

describe('Linked Art Entity Extraction & Deduplication', () => {
  it('deduplicates entities by canonical URI and equivalent authority URIs', () => {
    const graph = extractLinkedArtGraph(EUROPEAN_PAINTINGS_BUNDLE);
    const rembrandts = graph.nodes.filter((n) => n.label.includes('Rembrandt van Rijn'));
    expect(rembrandts).toHaveLength(1);
    expect(rembrandts[0].id).toBe('http://vocab.getty.edu/ulan/500011051');
    expect(rembrandts[0].authoritySources).toContain('ULAN');
    expect(rembrandts[0].authoritySources).toContain('Wikidata');
  });

  it('merges entities without external URIs via fuzzy normalized label fallback', () => {
    const records = [
      {
        id: 'urn:obj:1',
        type: 'HumanMadeObject',
        _label: 'Object One',
        produced_by: {
          type: 'Production',
          carried_out_by: [{ type: 'Person', _label: 'José García' }],
        },
      },
      {
        id: 'urn:obj:2',
        type: 'HumanMadeObject',
        _label: 'Object Two',
        produced_by: {
          type: 'Production',
          carried_out_by: [{ type: 'Person', _label: 'Jose Garcia' }],
        },
      },
    ];
    const graph = extractLinkedArtGraph(records, { fuzzyMatch: true });
    const makers = graph.nodes.filter((n) => n.type === 'Person');
    expect(makers).toHaveLength(1);
    expect(makers[0].recordCount).toBe(2);
  });

  it('unwraps Activity Streams OrderedCollectionPage inputs', () => {
    const page = {
      type: 'OrderedCollectionPage',
      orderedItems: [
        { id: 'urn:obj:a', type: 'HumanMadeObject', _label: 'Vase A' },
        { id: 'urn:obj:b', type: 'HumanMadeObject', _label: 'Vase B' },
      ],
    };
    const graph = extractLinkedArtGraph(page);
    expect(graph.nodes).toHaveLength(2);
  });
});

describe('Graph Projections, Pathfinding & Metrics', () => {
  it('projects bipartite graph into weighted Actor-to-Actor network', () => {
    const raw = extractLinkedArtGraph(EUROPEAN_PAINTINGS_BUNDLE);
    const actorGraph = projectActorNetwork(raw);

    expect(actorGraph.mode).toBe('actor');
    expect(actorGraph.nodes.every((n) => n.type === 'Person' || n.type === 'Group')).toBe(true);

    // Knoedler & Co. and Henry Clay Frick co-occur on both Rembrandt paintings
    const knoedlerFrick = actorGraph.edges.find(
      (e) =>
        (e.source === 'http://vocab.getty.edu/ulan/500304270' &&
          e.target === 'http://vocab.getty.edu/ulan/500317965') ||
        (e.target === 'http://vocab.getty.edu/ulan/500304270' &&
          e.source === 'http://vocab.getty.edu/ulan/500317965'),
    );
    expect(knoedlerFrick).toBeDefined();
    expect(knoedlerFrick!.weight).toBe(2);
    expect(knoedlerFrick!.sharedObjectIds).toHaveLength(2);
  });

  it('computes shortest relational path between two distant entities', () => {
    const raw = extractLinkedArtGraph(EUROPEAN_PAINTINGS_BUNDLE);
    const bip = projectBipartite(raw);

    const path = findShortestPath(
      bip,
      'https://data.getty.edu/museum/object/rembrandt-old-man',
      'https://data.nga.gov/object/vermeer-girl-red-hat',
    );
    expect(path.found).toBe(true);
    expect(path.hops).toBe(2); // Both passed through M. Knoedler & Co.
    expect(path.nodeIds).toContain('http://vocab.getty.edu/ulan/500304270');
  });

  it('extracts k-hop ego networks', () => {
    const raw = extractLinkedArtGraph(EUROPEAN_PAINTINGS_BUNDLE);
    const ego = extractEgoNetwork(raw, 'http://vocab.getty.edu/ulan/500304270', 1);
    expect(ego.mode).toBe('ego');
    expect(ego.nodes.some((n) => n.id === 'http://vocab.getty.edu/ulan/500304270')).toBe(true);
    expect(ego.nodes.length).toBeGreaterThanOrEqual(4);
  });

  it('computes betweenness centrality and detects bridge actors', () => {
    const raw = computeMetrics(projectBipartite(extractLinkedArtGraph(EUROPEAN_PAINTINGS_BUNDLE)));
    const knoedler = raw.nodes.find((n) => n.id === 'http://vocab.getty.edu/ulan/500304270');
    expect(knoedler?.metrics?.degree).toBeGreaterThanOrEqual(3);
    expect(knoedler?.metrics?.betweenness).toBeGreaterThan(0);
    expect(knoedler?.metrics?.isBridge).toBe(true);
  });

  it('filters graph by date window', () => {
    const raw = computeMetrics(projectBipartite(extractLinkedArtGraph(EUROPEAN_PAINTINGS_BUNDLE)));
    const earlyOnly = filterGraph(raw, { yearMax: 1700 });
    expect(earlyOnly.edges.length).toBeLessThan(raw.edges.length);
    for (const e of earlyOnly.edges) {
      if (e.dateRange?.beginYear !== undefined) {
        expect(e.dateRange.beginYear).toBeLessThanOrEqual(1700);
      }
    }
  });
});
