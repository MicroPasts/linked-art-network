import type { NetworkGraph } from '../core/types';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeCsv(val: string | number | undefined): string {
  if (val === undefined || val === null) return '';
  const s = String(val);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/**
 * Export NetworkGraph as GraphML XML.
 */
export function exportGraphML(graph: NetworkGraph): string {
  const lines: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<graphml xmlns="http://graphml.graphdrawing.org/xmlns"',
    '  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"',
    '  xsi:schemaLocation="http://graphml.graphdrawing.org/xmlns http://graphml.graphdrawing.org/xmlns/1.0/graphml.xsd">',
    '  <key id="n_label" for="node" attr.name="label" attr.type="string"/>',
    '  <key id="n_type" for="node" attr.name="type" attr.type="string"/>',
    '  <key id="n_roles" for="node" attr.name="roles" attr.type="string"/>',
    '  <key id="n_authorities" for="node" attr.name="authorities" attr.type="string"/>',
    '  <key id="n_degree" for="node" attr.name="degree" attr.type="int"/>',
    '  <key id="n_betweenness" for="node" attr.name="betweenness" attr.type="double"/>',
    '  <key id="n_community" for="node" attr.name="community" attr.type="int"/>',
    '  <key id="e_type" for="edge" attr.name="type" attr.type="string"/>',
    '  <key id="e_weight" for="edge" attr.name="weight" attr.type="double"/>',
    '  <key id="e_roles" for="edge" attr.name="roles" attr.type="string"/>',
    '  <key id="e_years" for="edge" attr.name="years" attr.type="string"/>',
    '  <graph id="linked-art-network" edgedefault="directed">',
  ];

  for (const node of graph.nodes) {
    lines.push(`    <node id="${escapeXml(node.id)}">`);
    lines.push(`      <data key="n_label">${escapeXml(node.label)}</data>`);
    lines.push(`      <data key="n_type">${escapeXml(node.type)}</data>`);
    lines.push(`      <data key="n_roles">${escapeXml(node.roles.join('; '))}</data>`);
    lines.push(
      `      <data key="n_authorities">${escapeXml(node.authorities.map((a) => a.uri).join('; '))}</data>`,
    );
    lines.push(`      <data key="n_degree">${node.metrics?.degree ?? 0}</data>`);
    lines.push(`      <data key="n_betweenness">${node.metrics?.betweenness ?? 0}</data>`);
    lines.push(`      <data key="n_community">${node.metrics?.communityId ?? 0}</data>`);
    lines.push('    </node>');
  }

  graph.edges.forEach((edge, idx) => {
    const years =
      edge.dateRange?.beginYear !== undefined
        ? `${edge.dateRange.beginYear}-${edge.dateRange.endYear ?? edge.dateRange.beginYear}`
        : '';
    lines.push(
      `    <edge id="e${idx}" source="${escapeXml(edge.source)}" target="${escapeXml(edge.target)}" directed="${edge.directed}">`,
    );
    lines.push(`      <data key="e_type">${escapeXml(edge.type)}</data>`);
    lines.push(`      <data key="e_weight">${edge.weight}</data>`);
    lines.push(`      <data key="e_roles">${escapeXml(edge.roles.join('; '))}</data>`);
    lines.push(`      <data key="e_years">${escapeXml(years)}</data>`);
    lines.push('    </edge>');
  });

  lines.push('  </graph>');
  lines.push('</graphml>');
  return lines.join('\n');
}

/**
 * Export NetworkGraph as GEXF 1.3 XML (compatible with Gephi).
 */
export function exportGEXF(graph: NetworkGraph): string {
  const today = new Date().toISOString().slice(0, 10);
  const lines: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gexf xmlns="http://gexf.net/1.3" version="1.3">',
    `  <meta lastmodifieddate="${today}">`,
    '    <creator>@micropasts/linked-art-network</creator>',
    `    <description>Linked Art ${escapeXml(graph.mode)} network export</description>`,
    '  </meta>',
    '  <graph defaultedgetype="directed" mode="static">',
    '    <attributes class="node">',
    '      <attribute id="0" title="entity_type" type="string"/>',
    '      <attribute id="1" title="roles" type="string"/>',
    '      <attribute id="2" title="community" type="integer"/>',
    '      <attribute id="3" title="betweenness" type="float"/>',
    '    </attributes>',
    '    <attributes class="edge">',
    '      <attribute id="0" title="edge_type" type="string"/>',
    '      <attribute id="1" title="roles" type="string"/>',
    '      <attribute id="2" title="shared_objects" type="integer"/>',
    '    </attributes>',
    '    <nodes>',
  ];

  for (const node of graph.nodes) {
    lines.push(`      <node id="${escapeXml(node.id)}" label="${escapeXml(node.label)}">`);
    lines.push('        <attvalues>');
    lines.push(`          <attvalue for="0" value="${escapeXml(node.type)}"/>`);
    lines.push(`          <attvalue for="1" value="${escapeXml(node.roles.join('; '))}"/>`);
    lines.push(`          <attvalue for="2" value="${node.metrics?.communityId ?? 0}"/>`);
    lines.push(`          <attvalue for="3" value="${node.metrics?.betweenness ?? 0}"/>`);
    lines.push('        </attvalues>');
    lines.push('      </node>');
  }

  lines.push('    </nodes>');
  lines.push('    <edges>');

  graph.edges.forEach((edge, idx) => {
    lines.push(
      `      <edge id="${idx}" source="${escapeXml(edge.source)}" target="${escapeXml(edge.target)}" weight="${edge.weight}" type="${edge.directed ? 'directed' : 'undirected'}">`,
    );
    lines.push('        <attvalues>');
    lines.push(`          <attvalue for="0" value="${escapeXml(edge.type)}"/>`);
    lines.push(`          <attvalue for="1" value="${escapeXml(edge.roles.join('; '))}"/>`);
    lines.push(`          <attvalue for="2" value="${edge.sharedObjectIds.length}"/>`);
    lines.push('        </attvalues>');
    lines.push('      </edge>');
  });

  lines.push('    </edges>');
  lines.push('  </graph>');
  lines.push('</gexf>');
  return lines.join('\n');
}

/**
 * Export NetworkGraph as RFC 4180 CSV node and edge tables.
 */
export function exportCSV(graph: NetworkGraph): { nodesCsv: string; edgesCsv: string } {
  const nodeRows = [
    ['id', 'label', 'type', 'roles', 'authorities', 'degree', 'betweenness', 'community'].join(','),
    ...graph.nodes.map((n) =>
      [
        escapeCsv(n.id),
        escapeCsv(n.label),
        escapeCsv(n.type),
        escapeCsv(n.roles.join('; ')),
        escapeCsv(n.authorities.map((a) => a.uri).join('; ')),
        escapeCsv(n.metrics?.degree ?? 0),
        escapeCsv(n.metrics?.betweenness ?? 0),
        escapeCsv(n.metrics?.communityId ?? 0),
      ].join(','),
    ),
  ];

  const edgeRows = [
    ['source', 'target', 'type', 'directed', 'weight', 'roles', 'begin_year', 'end_year', 'shared_objects'].join(','),
    ...graph.edges.map((e) =>
      [
        escapeCsv(e.source),
        escapeCsv(e.target),
        escapeCsv(e.type),
        escapeCsv(e.directed ? 'true' : 'false'),
        escapeCsv(e.weight),
        escapeCsv(e.roles.join('; ')),
        escapeCsv(e.dateRange?.beginYear),
        escapeCsv(e.dateRange?.endYear),
        escapeCsv(e.sharedObjectIds.join('; ')),
      ].join(','),
    ),
  ];

  return {
    nodesCsv: nodeRows.join('\n'),
    edgesCsv: edgeRows.join('\n'),
  };
}

/**
 * Export NetworkGraph subgraph as a Linked Art JSON-LD `@graph` document.
 */
export function exportSubgraphJsonLD(graph: NetworkGraph): string {
  const payload = {
    '@context': 'https://linked.art/ns/v1/linked-art.json',
    '@graph': graph.nodes.map((node) => {
      if (node.rawRecord) {
        return node.rawRecord;
      }
      return {
        id: node.id,
        type: node.type,
        _label: node.label,
        ...(node.authorities.length > 0
          ? { equivalent: node.authorities.map((a) => ({ id: a.uri, type: node.type })) }
          : {}),
      };
    }),
    _networkSummary: {
      mode: graph.mode,
      nodeCount: graph.summary.nodeCount,
      edgeCount: graph.summary.edgeCount,
    },
  };
  return JSON.stringify(payload, null, 2);
}
