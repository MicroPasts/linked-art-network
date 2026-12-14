import { describe, expect, it } from 'vitest';
import { computeMetrics, extractLinkedArtGraph } from '../src/core/index';
import {
  exportCSV,
  exportGEXF,
  exportGraphML,
  exportSubgraphJsonLD,
} from '../src/exporters/index';
import { EUROPEAN_PAINTINGS_BUNDLE } from '../demo/datasets';

describe('Graph Exporters', () => {
  const graph = computeMetrics(extractLinkedArtGraph(EUROPEAN_PAINTINGS_BUNDLE));

  it('exports valid GraphML XML with node and edge keys', () => {
    const xml = exportGraphML(graph);
    expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(xml).toContain('<graphml xmlns="http://graphml.graphdrawing.org/xmlns"');
    expect(xml).toContain('Rembrandt van Rijn');
    expect(xml).toContain('</graphml>');
  });

  it('exports valid GEXF 1.3 XML for Gephi', () => {
    const gexf = exportGEXF(graph);
    expect(gexf).toContain('<gexf xmlns="http://gexf.net/1.3" version="1.3">');
    expect(gexf).toContain('<creator>@micropasts/linked-art-network</creator>');
    expect(gexf).toContain('M. Knoedler &amp; Co.');
    expect(gexf).toContain('</gexf>');
  });

  it('exports RFC 4180 CSV node and edge tables', () => {
    const { nodesCsv, edgesCsv } = exportCSV(graph);
    expect(nodesCsv.split('\n')[0]).toBe('id,label,type,roles,authorities,degree,betweenness,community');
    expect(edgesCsv.split('\n')[0]).toBe('source,target,type,directed,weight,roles,begin_year,end_year,shared_objects');
    expect(nodesCsv).toContain('Rembrandt van Rijn');
  });

  it('exports Linked Art JSON-LD subgraph', () => {
    const jsonld = JSON.parse(exportSubgraphJsonLD(graph));
    expect(jsonld['@context']).toBe('https://linked.art/ns/v1/linked-art.json');
    expect(Array.isArray(jsonld['@graph'])).toBe(true);
    expect(jsonld._networkSummary.nodeCount).toBe(graph.nodes.length);
  });
});
