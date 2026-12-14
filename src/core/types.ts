export type EntityType =
  | 'HumanMadeObject'
  | 'Person'
  | 'Group'
  | 'Place'
  | 'Set'
  | 'Activity';

export type EdgeType =
  | 'produced_by'
  | 'influenced_by'
  | 'changed_ownership_through'
  | 'transferred_title'
  | 'transfer_of_custody'
  | 'moved_by'
  | 'attributed_by'
  | 'collected_by'
  | 'member_of'
  | 'encountered_by'
  | 'current_owner'
  | 'current_keeper'
  | 'current_location'
  | 'took_place_at'
  | 'co_occurred';

export type AuthoritySource = 'ULAN' | 'Wikidata' | 'VIAF' | 'TGN' | 'AAT' | 'local';

export type ProjectionMode = 'bipartite' | 'actor' | 'ego' | 'shortest-path';

export interface TimeBounds {
  beginYear?: number;
  endYear?: number;
  label?: string;
}

export interface AuthorityLink {
  source: AuthoritySource;
  uri: string;
}

export interface EventCitation {
  eventId?: string;
  eventType: string;
  label?: string;
  role?: string;
  dateRange?: TimeBounds;
  objectId?: string;
  objectLabel?: string;
  rawEvent?: Record<string, unknown>;
}

export interface NetworkNode {
  id: string;
  type: EntityType;
  label: string;
  aliases: string[];
  authorities: AuthorityLink[];
  authoritySources: AuthoritySource[];
  lifespan?: TimeBounds;
  activeSpan?: TimeBounds;
  thumbnail?: string;
  classification?: string[];
  roles: string[];
  recordCount: number;
  rawRecord?: Record<string, unknown>;
  metrics?: NodeMetrics;
}

export interface NetworkEdge {
  id: string;
  source: string;
  target: string;
  type: EdgeType;
  directed: boolean;
  weight: number;
  roles: string[];
  dateRange?: TimeBounds;
  sharedObjectIds: string[];
  citations: EventCitation[];
}

export interface NodeMetrics {
  degree: number;
  weightedDegree: number;
  betweenness: number;
  componentId: number;
  communityId: number;
  isBridge: boolean;
}

export interface GraphSummary {
  nodeCount: number;
  edgeCount: number;
  componentCount: number;
  communityCount: number;
  yearMin?: number;
  yearMax?: number;
  entityCounts: Record<EntityType, number>;
  edgeCounts: Partial<Record<EdgeType, number>>;
}

export interface NetworkGraph {
  nodes: NetworkNode[];
  edges: NetworkEdge[];
  mode: ProjectionMode;
  summary: GraphSummary;
}

export interface ExtractorOptions {
  /** Enable fuzzy label + lifespan merging when entities lack canonical external URIs */
  fuzzyMatch?: boolean;
  /** Include raw JSON-LD snippets on nodes and edge citations */
  includeRaw?: boolean;
}

export interface GraphFilter {
  yearMin?: number;
  yearMax?: number;
  edgeTypes?: EdgeType[];
  entityTypes?: EntityType[];
  minWeight?: number;
  authoritySources?: AuthoritySource[];
  searchQuery?: string;
}

export interface ShortestPathResult {
  found: boolean;
  nodeIds: string[];
  edgeIds: string[];
  hops: number;
  subgraph: NetworkGraph;
}

export type LinkedArtInput =
  | Record<string, unknown>
  | Array<Record<string, unknown>>;
