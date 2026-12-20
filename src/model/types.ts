export type Id = string;

export interface Person {
  id: Id;
  name: string;
  /** Unset means relationship labels use neutral terms. */
  gender?: 'female' | 'male';
  /** Image data URL, resized to about 256px. */
  photo?: string;
  /** Free text, e.g. "Dadaji". */
  relationshipLabel?: string;
  /** YYYY-MM-DD */
  birthday?: string;
  livesIn?: string;
  funFacts?: string;
}

export interface ParentRelationship {
  id: Id;
  type: 'parent';
  parentId: Id;
  childId: Id;
}

export interface PartnerRelationship {
  id: Id;
  type: 'partner';
  a: Id;
  b: Id;
  status: 'current' | 'separated';
}

export interface SiblingRelationship {
  id: Id;
  type: 'sibling';
  a: Id;
  b: Id;
  kind: 'full' | 'half' | 'step';
}

export type Relationship = ParentRelationship | PartnerRelationship | SiblingRelationship;

export const GROUP_SHAPES = ['oval', 'rectangle', 'snug'] as const;
export type GroupShape = (typeof GROUP_SHAPES)[number];

export interface Group {
  id: Id;
  name: string;
  /** Hex color, e.g. "#a8c5b5". */
  color: string;
  /** Unset means oval. A snug outline follows the members, and only uses the box on the canvas when there are none. */
  shape?: GroupShape;
  /** The only source of truth for membership; never worked out from position. */
  memberIds: Id[];
}

export interface Point {
  x: number;
  y: number;
}

export interface Box extends Point {
  width: number;
  height: number;
}

/** Who is in the family and how they are related. */
export interface FamilyData {
  people: Person[];
  relationships: Relationship[];
  groups: Group[];
}

/** Where things are drawn, keyed by person or group id. */
export interface CanvasLayout {
  people: Record<Id, Point>;
  groups: Record<Id, Box>;
}

export const SCHEMA_VERSION = 1;

/** The saved JSON file. */
export interface TreeFile {
  schemaVersion: typeof SCHEMA_VERSION;
  family: FamilyData;
  canvas: CanvasLayout;
  whoAmI?: Id;
}
