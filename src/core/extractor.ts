import type {
  AuthorityLink,
  AuthoritySource,
  EdgeType,
  EntityType,
  EventCitation,
  ExtractorOptions,
  GraphSummary,
  LinkedArtInput,
  NetworkEdge,
  NetworkGraph,
  NetworkNode,
  TimeBounds,
} from './types';

type RawObj = Record<string, unknown>;

function asArray<T>(val: unknown): T[] {
  if (val == null) return [];
  return Array.isArray(val) ? (val as T[]) : [val as T];
}

function asObj(val: unknown): RawObj | undefined {
  return val && typeof val === 'object' && !Array.isArray(val)
    ? (val as RawObj)
    : undefined;
}

function asStr(val: unknown): string | undefined {
  return typeof val === 'string' && val.trim().length > 0 ? val.trim() : undefined;
}

export function detectAuthoritySource(uri: string): AuthoritySource {
  const lower = uri.toLowerCase();
  if (lower.includes('vocab.getty.edu/ulan')) return 'ULAN';
  if (lower.includes('wikidata.org/entity') || lower.includes('wikidata.org/wiki')) return 'Wikidata';
  if (lower.includes('viaf.org/viaf')) return 'VIAF';
  if (lower.includes('vocab.getty.edu/tgn')) return 'TGN';
  if (lower.includes('vocab.getty.edu/aat')) return 'AAT';
  return 'local';
}

export function normalizeLabel(label: string): string {
  return label
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseYear(iso?: string): number | undefined {
  if (!iso) return undefined;
  const match = iso.match(/^(-?\d{1,4})/);
  if (!match) return undefined;
  const yr = Number.parseInt(match[1], 10);
  return Number.isNaN(yr) ? undefined : yr;
}

export function extractTimeBounds(timespanRaw: unknown): TimeBounds | undefined {
  const ts = asObj(timespanRaw);
  if (!ts) return undefined;
  const begin =
    parseYear(asStr(ts.begin_of_the_begin)) ??
    parseYear(asStr(ts.end_of_the_begin));
  const end =
    parseYear(asStr(ts.end_of_the_end)) ??
    parseYear(asStr(ts.begin_of_the_end));
  const label = extractLabel(ts);
  if (begin === undefined && end === undefined && !label) return undefined;
  return { beginYear: begin, endYear: end ?? begin, label };
}

export function extractLabel(entity: RawObj): string | undefined {
  const direct = asStr(entity._label) ?? asStr(entity.label) ?? asStr(entity.name);
  if (direct) return direct;
  const identifiedBy = asArray<RawObj>(entity.identified_by);
  for (const ident of identifiedBy) {
    if (ident.type === 'Name' || !ident.type) {
      const content = asStr(ident.content);
      if (content) return content;
    }
  }
  for (const ident of identifiedBy) {
    const content = asStr(ident.content);
    if (content) return content;
  }
  return undefined;
}

export function extractThumbnail(entity: RawObj): string | undefined {
  const reps = asArray<RawObj>(entity.representation);
  for (const rep of reps) {
    const directId = asStr(rep.id);
    const digitallyShown = asArray<RawObj>(rep.digitally_shown_by);
    for (const ds of digitallyShown) {
      const accessPoints = asArray<RawObj>(ds.access_point);
      for (const ap of accessPoints) {
        const apId = asStr(ap.id);
        if (apId) return apId;
      }
      const dsId = asStr(ds.id);
      if (dsId && /\.(jpg|jpeg|png|webp)/i.test(dsId)) return dsId;
    }
    if (directId && (/\.(jpg|jpeg|png|webp)/i.test(directId) || directId.includes('iiif'))) {
      return directId;
    }
  }
  return undefined;
}

function extractAuthorities(entity: RawObj): AuthorityLink[] {
  const links: AuthorityLink[] = [];
  const seen = new Set<string>();
  const addUri = (uri?: string) => {
    if (!uri || seen.has(uri)) return;
    seen.add(uri);
    const source = detectAuthoritySource(uri);
    if (source !== 'local') {
      links.push({ source, uri });
    }
  };
  addUri(asStr(entity.id));
  for (const eq of asArray<RawObj>(entity.equivalent)) {
    addUri(asStr(eq.id));
  }
  return links;
}

function mapEntityType(rawType?: string, fallback: EntityType = 'HumanMadeObject'): EntityType {
  switch (rawType) {
    case 'HumanMadeObject':
    case 'Person':
    case 'Group':
    case 'Place':
    case 'Set':
    case 'Activity':
      return rawType;
    case 'Actor':
      return 'Person';
    case 'Organization':
      return 'Group';
    default:
      return fallback;
  }
}

function mergeTimeBounds(a?: TimeBounds, b?: TimeBounds): TimeBounds | undefined {
  if (!a) return b;
  if (!b) return a;
  const beginYear =
    a.beginYear !== undefined && b.beginYear !== undefined
      ? Math.min(a.beginYear, b.beginYear)
      : (a.beginYear ?? b.beginYear);
  const endYear =
    a.endYear !== undefined && b.endYear !== undefined
      ? Math.max(a.endYear, b.endYear)
      : (a.endYear ?? b.endYear);
  return { beginYear, endYear, label: a.label ?? b.label };
}

function extractRoleLabel(entity: RawObj, defaultRole: string): string {
  const classified = asArray<RawObj>(entity.classified_as);
  for (const c of classified) {
    const lbl = extractLabel(c);
    if (lbl) return lbl;
  }
  return defaultRole;
}

/**
 * Unwrap arrays, `@graph` bundles, or IIIF / Activity Streams collections into flat records.
 */
export function unwrapLinkedArtInput(input: LinkedArtInput): RawObj[] {
  const queue: unknown[] = Array.isArray(input) ? [...input] : [input];
  const records: RawObj[] = [];

  while (queue.length > 0) {
    const item = queue.shift();
    if (Array.isArray(item)) {
      queue.push(...item);
      continue;
    }
    const obj = asObj(item);
    if (!obj) continue;

    if (Array.isArray(obj['@graph'])) {
      queue.push(...obj['@graph']);
      continue;
    }
    if (Array.isArray(obj.orderedItems)) {
      queue.push(...obj.orderedItems);
      continue;
    }
    if (Array.isArray(obj.items)) {
      queue.push(...obj.items);
      continue;
    }
    records.push(obj);
  }
  return records;
}

export function buildGraphSummary(nodes: NetworkNode[], edges: NetworkEdge[]): GraphSummary {
  const entityCounts: Record<EntityType, number> = {
    HumanMadeObject: 0,
    Person: 0,
    Group: 0,
    Place: 0,
    Set: 0,
    Activity: 0,
  };
  for (const n of nodes) {
    entityCounts[n.type] = (entityCounts[n.type] ?? 0) + 1;
  }

  const edgeCounts: Partial<Record<EdgeType, number>> = {};
  let yearMin: number | undefined;
  let yearMax: number | undefined;

  for (const e of edges) {
    edgeCounts[e.type] = (edgeCounts[e.type] ?? 0) + 1;
    if (e.dateRange?.beginYear !== undefined) {
      yearMin = yearMin === undefined ? e.dateRange.beginYear : Math.min(yearMin, e.dateRange.beginYear);
    }
    if (e.dateRange?.endYear !== undefined) {
      yearMax = yearMax === undefined ? e.dateRange.endYear : Math.max(yearMax, e.dateRange.endYear);
    }
  }

  const components = new Set<number>();
  const communities = new Set<number>();
  for (const n of nodes) {
    if (n.metrics) {
      components.add(n.metrics.componentId);
      communities.add(n.metrics.communityId);
    }
  }

  return {
    nodeCount: nodes.length,
    edgeCount: edges.length,
    componentCount: components.size || (nodes.length > 0 ? 1 : 0),
    communityCount: communities.size || (nodes.length > 0 ? 1 : 0),
    yearMin,
    yearMax,
    entityCounts,
    edgeCounts,
  };
}

/**
 * Extract a deduplicated, domain-projected Linked Art entity graph from one or more JSON-LD records.
 */
export function extractLinkedArtGraph(
  input: LinkedArtInput,
  options: ExtractorOptions = {},
): NetworkGraph {
  const fuzzyMatch = options.fuzzyMatch ?? true;
  const includeRaw = options.includeRaw ?? true;

  const records = unwrapLinkedArtInput(input);
  const nodeMap = new Map<string, NetworkNode>();
  const uriAliasMap = new Map<string, string>();
  const fuzzyIndex = new Map<string, string>();
  const edgeMap = new Map<string, NetworkEdge>();
  let anonCounter = 0;

  function makeFuzzyKey(type: EntityType, label: string, lifespan?: TimeBounds): string {
    const norm = normalizeLabel(label);
    const spanKey =
      lifespan?.beginYear !== undefined || lifespan?.endYear !== undefined
        ? `${lifespan?.beginYear ?? ''}-${lifespan?.endYear ?? ''}`
        : '';
    return `${type}::${norm}::${spanKey}`;
  }

  function upsertNode(raw: RawObj, fallbackType: EntityType, role?: string): NetworkNode {
    const type = mapEntityType(asStr(raw.type), fallbackType);
    const label = extractLabel(raw) ?? asStr(raw.id) ?? `${type} #${++anonCounter}`;
    const authorities = extractAuthorities(raw);

    const born = asObj(raw.born);
    const died = asObj(raw.died);
    const formed = asObj(raw.formed_by);
    const dissolved = asObj(raw.dissolved_by);
    const beginTs = extractTimeBounds(born?.timespan ?? formed?.timespan);
    const endTs = extractTimeBounds(died?.timespan ?? dissolved?.timespan);
    const lifespan: TimeBounds | undefined =
      beginTs || endTs
        ? {
            beginYear: beginTs?.beginYear,
            endYear: endTs?.endYear ?? endTs?.beginYear,
          }
        : undefined;

    // 1. Resolve canonical ID via direct URI or equivalent authority URIs
    const rawId = asStr(raw.id);
    const candidateUris = [
      ...(rawId ? [rawId] : []),
      ...authorities.map((a) => a.uri),
    ];

    let canonicalId: string | undefined;
    for (const uri of candidateUris) {
      const mapped = uriAliasMap.get(uri);
      if (mapped) {
        canonicalId = mapped;
        break;
      }
      if (nodeMap.has(uri)) {
        canonicalId = uri;
        break;
      }
    }

    // 2. Fuzzy label + lifespan fallback when no external authority URI matches
    if (!canonicalId && fuzzyMatch && label) {
      const exactKey = makeFuzzyKey(type, label, lifespan);
      const labelOnlyKey = makeFuzzyKey(type, label);
      canonicalId = fuzzyIndex.get(exactKey) ?? fuzzyIndex.get(labelOnlyKey);
    }

    // 3. Pick canonical ID: prefer external authority URI if present, else rawId, else synthetic
    if (!canonicalId) {
      const externalAuth = authorities.find((a) => a.source !== 'local');
      canonicalId = externalAuth?.uri ?? rawId ?? `urn:micropasts:${type.toLowerCase()}:${++anonCounter}`;
    }

    for (const uri of candidateUris) {
      uriAliasMap.set(uri, canonicalId);
    }

    const existing = nodeMap.get(canonicalId);
    if (existing) {
      if (label && label !== existing.label && !existing.aliases.includes(label)) {
        existing.aliases.push(label);
      }
      for (const auth of authorities) {
        if (!existing.authorities.some((a) => a.uri === auth.uri)) {
          existing.authorities.push(auth);
        }
        if (!existing.authoritySources.includes(auth.source)) {
          existing.authoritySources.push(auth.source);
        }
      }
      if (lifespan) {
        existing.lifespan = mergeTimeBounds(existing.lifespan, lifespan);
      }
      const thumb = extractThumbnail(raw);
      if (thumb && !existing.thumbnail) {
        existing.thumbnail = thumb;
      }
      if (role && !existing.roles.includes(role)) {
        existing.roles.push(role);
      }
      if (includeRaw && !existing.rawRecord && (raw.identified_by || raw.produced_by || raw.changed_ownership_through)) {
        existing.rawRecord = raw;
      }
      existing.recordCount += 1;
      return existing;
    }

    const authoritySources: AuthoritySource[] =
      authorities.length > 0
        ? Array.from(new Set(authorities.map((a) => a.source)))
        : ['local'];

    const classification = asArray<RawObj>(raw.classified_as)
      .map((c) => extractLabel(c))
      .filter((x): x is string => Boolean(x));

    const node: NetworkNode = {
      id: canonicalId,
      type,
      label,
      aliases: [],
      authorities,
      authoritySources,
      lifespan,
      thumbnail: extractThumbnail(raw),
      classification: classification.length > 0 ? classification : undefined,
      roles: role ? [role] : [],
      recordCount: 1,
      rawRecord: includeRaw ? raw : undefined,
    };

    nodeMap.set(canonicalId, node);
    if (fuzzyMatch && label) {
      fuzzyIndex.set(makeFuzzyKey(type, label, lifespan), canonicalId);
      if (!fuzzyIndex.has(makeFuzzyKey(type, label))) {
        fuzzyIndex.set(makeFuzzyKey(type, label), canonicalId);
      }
    }
    return node;
  }

  function addEdge(params: {
    source: string;
    target: string;
    type: EdgeType;
    directed: boolean;
    role?: string;
    dateRange?: TimeBounds;
    objectId?: string;
    citation: EventCitation;
  }) {
    if (params.source === params.target) return;
    const key = params.directed
      ? `${params.source}-->${params.target}::${params.type}`
      : [params.source, params.target].sort().join('<->') + `::${params.type}`;

    const existing = edgeMap.get(key);
    if (existing) {
      existing.weight += 1;
      if (params.role && !existing.roles.includes(params.role)) {
        existing.roles.push(params.role);
      }
      existing.dateRange = mergeTimeBounds(existing.dateRange, params.dateRange);
      if (params.objectId && !existing.sharedObjectIds.includes(params.objectId)) {
        existing.sharedObjectIds.push(params.objectId);
      }
      existing.citations.push(params.citation);
    } else {
      edgeMap.set(key, {
        id: key,
        source: params.source,
        target: params.target,
        type: params.type,
        directed: params.directed,
        weight: 1,
        roles: params.role ? [params.role] : [],
        dateRange: params.dateRange,
        sharedObjectIds: params.objectId ? [params.objectId] : [],
        citations: [params.citation],
      });
    }

    // Update active spans on endpoint nodes
    if (params.dateRange) {
      const sNode = nodeMap.get(params.source);
      const tNode = nodeMap.get(params.target);
      if (sNode) sNode.activeSpan = mergeTimeBounds(sNode.activeSpan, params.dateRange);
      if (tNode) tNode.activeSpan = mergeTimeBounds(tNode.activeSpan, params.dateRange);
    }
  }

  for (const record of records) {
    const recType = mapEntityType(asStr(record.type), 'HumanMadeObject');
    const mainNode = upsertNode(record, recType);
    const objectId = recType === 'HumanMadeObject' ? mainNode.id : undefined;
    const objectLabel = recType === 'HumanMadeObject' ? mainNode.label : undefined;

    // 1. Creation & Workshop Edges (produced_by)
    const producedBy = asObj(record.produced_by);
    if (producedBy) {
      const prodTime = extractTimeBounds(producedBy.timespan);
      const processProduction = (prod: RawObj, inheritedRole?: string) => {
        const ts = extractTimeBounds(prod.timespan) ?? prodTime;
        const role = inheritedRole ?? extractRoleLabel(prod, 'maker');

        for (const actorRaw of asArray<RawObj>(prod.carried_out_by)) {
          const actor = upsertNode(actorRaw, 'Person', role);
          addEdge({
            source: mainNode.id,
            target: actor.id,
            type: 'produced_by',
            directed: true,
            role,
            dateRange: ts,
            objectId,
            citation: {
              eventId: asStr(prod.id),
              eventType: asStr(prod.type) ?? 'Production',
              label: extractLabel(prod) ?? `Production (${role})`,
              role,
              dateRange: ts,
              objectId,
              objectLabel,
              rawEvent: includeRaw ? prod : undefined,
            },
          });
        }

        for (const infRaw of asArray<RawObj>(prod.influenced_by)) {
          const inf = upsertNode(infRaw, 'Person', 'influence');
          addEdge({
            source: mainNode.id,
            target: inf.id,
            type: 'influenced_by',
            directed: true,
            role: 'influence',
            dateRange: ts,
            objectId,
            citation: {
              eventId: asStr(prod.id),
              eventType: 'Production',
              label: extractLabel(prod) ?? 'Influenced by',
              role: 'influence',
              dateRange: ts,
              objectId,
              objectLabel,
              rawEvent: includeRaw ? prod : undefined,
            },
          });
        }

        for (const placeRaw of asArray<RawObj>(prod.took_place_at)) {
          const place = upsertNode(placeRaw, 'Place', 'production place');
          addEdge({
            source: mainNode.id,
            target: place.id,
            type: 'took_place_at',
            directed: true,
            role: 'production place',
            dateRange: ts,
            objectId,
            citation: {
              eventId: asStr(prod.id),
              eventType: 'Production',
              label: extractLabel(prod) ?? 'Produced at',
              role: 'production place',
              dateRange: ts,
              objectId,
              objectLabel,
              rawEvent: includeRaw ? prod : undefined,
            },
          });
        }

        for (const part of asArray<RawObj>(prod.part)) {
          const partRole = extractRoleLabel(part, role);
          processProduction(part, partRole);
        }
      };

      processProduction(producedBy);
    }

    // 2. Custody & Provenance Edges (changed_ownership_through)
    for (const acq of asArray<RawObj>(record.changed_ownership_through)) {
      const acqTime = extractTimeBounds(acq.timespan);
      const acqLabel = extractLabel(acq) ?? 'Acquisition';
      const fromActors = asArray<RawObj>(acq.transferred_title_from).map((a) =>
        upsertNode(a, 'Person', 'former owner'),
      );
      const toActors = asArray<RawObj>(acq.transferred_title_to).map((a) =>
        upsertNode(a, 'Person', 'owner'),
      );
      const intermediaries = asArray<RawObj>(acq.carried_out_by).map((a) =>
        upsertNode(a, 'Group', 'dealer / auction house'),
      );

      for (const actor of [...fromActors, ...toActors]) {
        addEdge({
          source: mainNode.id,
          target: actor.id,
          type: 'changed_ownership_through',
          directed: true,
          role: toActors.includes(actor) ? 'owner' : 'former owner',
          dateRange: acqTime,
          objectId,
          citation: {
            eventId: asStr(acq.id),
            eventType: asStr(acq.type) ?? 'Acquisition',
            label: acqLabel,
            role: toActors.includes(actor) ? 'owner' : 'former owner',
            dateRange: acqTime,
            objectId,
            objectLabel,
            rawEvent: includeRaw ? acq : undefined,
          },
        });
      }

      for (const dealer of intermediaries) {
        addEdge({
          source: mainNode.id,
          target: dealer.id,
          type: 'changed_ownership_through',
          directed: true,
          role: 'dealer / auction house',
          dateRange: acqTime,
          objectId,
          citation: {
            eventId: asStr(acq.id),
            eventType: asStr(acq.type) ?? 'Acquisition',
            label: acqLabel,
            role: 'dealer / auction house',
            dateRange: acqTime,
            objectId,
            objectLabel,
            rawEvent: includeRaw ? acq : undefined,
          },
        });
      }

      // Direct title transfer edges between actors for provenance flow
      for (const from of fromActors) {
        for (const to of toActors) {
          addEdge({
            source: from.id,
            target: to.id,
            type: 'transferred_title',
            directed: true,
            role: 'title transfer',
            dateRange: acqTime,
            objectId,
            citation: {
              eventId: asStr(acq.id),
              eventType: asStr(acq.type) ?? 'Acquisition',
              label: acqLabel,
              role: 'title transfer',
              dateRange: acqTime,
              objectId,
              objectLabel,
              rawEvent: includeRaw ? acq : undefined,
            },
          });
        }
      }

      for (const placeRaw of asArray<RawObj>(acq.took_place_at)) {
        const place = upsertNode(placeRaw, 'Place', 'acquisition place');
        addEdge({
          source: mainNode.id,
          target: place.id,
          type: 'took_place_at',
          directed: true,
          role: 'acquisition place',
          dateRange: acqTime,
          objectId,
          citation: {
            eventId: asStr(acq.id),
            eventType: asStr(acq.type) ?? 'Acquisition',
            label: acqLabel,
            role: 'acquisition place',
            dateRange: acqTime,
            objectId,
            objectLabel,
            rawEvent: includeRaw ? acq : undefined,
          },
        });
      }
    }

    // 3. Transfer of Custody & Move
    for (const toc of asArray<RawObj>(record.changed_custody_through)) {
      const tocTime = extractTimeBounds(toc.timespan);
      for (const actorRaw of [
        ...asArray<RawObj>(toc.transferred_custody_from),
        ...asArray<RawObj>(toc.transferred_custody_to),
        ...asArray<RawObj>(toc.carried_out_by),
      ]) {
        const actor = upsertNode(actorRaw, 'Group', 'custodian');
        addEdge({
          source: mainNode.id,
          target: actor.id,
          type: 'transfer_of_custody',
          directed: true,
          role: 'custodian',
          dateRange: tocTime,
          objectId,
          citation: {
            eventId: asStr(toc.id),
            eventType: 'TransferOfCustody',
            label: extractLabel(toc) ?? 'Transfer of Custody',
            role: 'custodian',
            dateRange: tocTime,
            objectId,
            objectLabel,
            rawEvent: includeRaw ? toc : undefined,
          },
        });
      }
    }

    for (const mv of asArray<RawObj>(record.moved_by)) {
      const mvTime = extractTimeBounds(mv.timespan);
      for (const placeRaw of [
        ...asArray<RawObj>(mv.moved_from),
        ...asArray<RawObj>(mv.moved_to),
      ]) {
        const place = upsertNode(placeRaw, 'Place', 'movement');
        addEdge({
          source: mainNode.id,
          target: place.id,
          type: 'moved_by',
          directed: true,
          role: 'movement',
          dateRange: mvTime,
          objectId,
          citation: {
            eventId: asStr(mv.id),
            eventType: 'Move',
            label: extractLabel(mv) ?? 'Move',
            role: 'movement',
            dateRange: mvTime,
            objectId,
            objectLabel,
            rawEvent: includeRaw ? mv : undefined,
          },
        });
      }
    }

    // 4. Attribution (attributed_by)
    for (const attr of asArray<RawObj>(record.attributed_by)) {
      const attrTime = extractTimeBounds(attr.timespan);
      for (const actorRaw of asArray<RawObj>(attr.carried_out_by)) {
        const actor = upsertNode(actorRaw, 'Person', 'attributor');
        addEdge({
          source: mainNode.id,
          target: actor.id,
          type: 'attributed_by',
          directed: true,
          role: 'attributor',
          dateRange: attrTime,
          objectId,
          citation: {
            eventId: asStr(attr.id),
            eventType: 'AttributeAssignment',
            label: extractLabel(attr) ?? 'Attribution',
            role: 'attributor',
            dateRange: attrTime,
            objectId,
            objectLabel,
            rawEvent: includeRaw ? attr : undefined,
          },
        });
      }
    }

    // 5. Archaeological Encounter / Excavation (encountered_by)
    for (const enc of asArray<RawObj>(record.encountered_by)) {
      const encTime = extractTimeBounds(enc.timespan);
      const encLabel = extractLabel(enc) ?? 'Encounter / Excavation';
      for (const actorRaw of asArray<RawObj>(enc.carried_out_by)) {
        const actor = upsertNode(actorRaw, 'Person', 'excavator');
        addEdge({
          source: mainNode.id,
          target: actor.id,
          type: 'encountered_by',
          directed: true,
          role: 'excavator',
          dateRange: encTime,
          objectId,
          citation: {
            eventId: asStr(enc.id),
            eventType: 'Encounter',
            label: encLabel,
            role: 'excavator',
            dateRange: encTime,
            objectId,
            objectLabel,
            rawEvent: includeRaw ? enc : undefined,
          },
        });
      }
      for (const placeRaw of asArray<RawObj>(enc.took_place_at)) {
        const place = upsertNode(placeRaw, 'Place', 'findspot');
        addEdge({
          source: mainNode.id,
          target: place.id,
          type: 'took_place_at',
          directed: true,
          role: 'findspot',
          dateRange: encTime,
          objectId,
          citation: {
            eventId: asStr(enc.id),
            eventType: 'Encounter',
            label: encLabel,
            role: 'findspot',
            dateRange: encTime,
            objectId,
            objectLabel,
            rawEvent: includeRaw ? enc : undefined,
          },
        });
      }
    }

    // 6. Collections & Sets (member_of)
    for (const setRaw of asArray<RawObj>(record.member_of)) {
      const setNode = upsertNode(setRaw, 'Set', 'collection');
      addEdge({
        source: mainNode.id,
        target: setNode.id,
        type: 'member_of',
        directed: true,
        role: 'collection',
        objectId,
        citation: {
          eventType: 'SetMembership',
          label: `Member of ${setNode.label}`,
          role: 'collection',
          objectId,
          objectLabel,
        },
      });
    }

    // 7. Spatial & Institutional Anchors (current_owner, current_keeper, current_location)
    for (const ownerRaw of asArray<RawObj>(record.current_owner)) {
      const owner = upsertNode(ownerRaw, 'Group', 'current owner');
      addEdge({
        source: mainNode.id,
        target: owner.id,
        type: 'current_owner',
        directed: true,
        role: 'current owner',
        objectId,
        citation: {
          eventType: 'CurrentOwnership',
          label: `Currently owned by ${owner.label}`,
          role: 'current owner',
          objectId,
          objectLabel,
        },
      });
    }

    for (const keeperRaw of asArray<RawObj>(record.current_keeper)) {
      const keeper = upsertNode(keeperRaw, 'Group', 'current keeper');
      addEdge({
        source: mainNode.id,
        target: keeper.id,
        type: 'current_keeper',
        directed: true,
        role: 'current keeper',
        objectId,
        citation: {
          eventType: 'CurrentCustody',
          label: `Currently held by ${keeper.label}`,
          role: 'current keeper',
          objectId,
          objectLabel,
        },
      });
    }

    for (const locRaw of asArray<RawObj>(record.current_location)) {
      const loc = upsertNode(locRaw, 'Place', 'current location');
      addEdge({
        source: mainNode.id,
        target: loc.id,
        type: 'current_location',
        directed: true,
        role: 'current location',
        objectId,
        citation: {
          eventType: 'CurrentLocation',
          label: `Located at ${loc.label}`,
          role: 'current location',
          objectId,
          objectLabel,
        },
      });
    }
  }

  const nodes = Array.from(nodeMap.values());
  const edges = Array.from(edgeMap.values());

  return {
    nodes,
    edges,
    mode: 'bipartite',
    summary: buildGraphSummary(nodes, edges),
  };
}
