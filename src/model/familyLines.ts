import { shareParentLines } from './parentLines';
import type { Id, ParentRelationship, PartnerRelationship, Relationship, SiblingRelationship } from './types';

/** A child, and the lines to the one or two parents it hangs from. */
export interface Branch {
  childId: Id;
  lines: ParentRelationship[];
}

/** Everything that is drawn around one bar in the "Family tree" line style. */
export type Family =
  | { kind: 'couple'; id: string; partner: PartnerRelationship; branches: Branch[] }
  | { kind: 'parent'; id: string; parentId: Id; branches: Branch[] }
  | { kind: 'siblings'; id: string; siblingIds: Id[]; lines: SiblingRelationship[] };

/** How two people are siblings according to the parent and partner lines alone. Null when those don't say. */
function kindFromParents(relationships: Relationship[], a: Id, b: Id): SiblingRelationship['kind'] | null {
  const parentsOf = (id: Id) =>
    new Set(relationships.flatMap((rel) => (rel.type === 'parent' && rel.childId === id ? [rel.parentId] : [])));
  const ofA = parentsOf(a);
  const ofB = parentsOf(b);
  const shared = [...ofA].filter((id) => ofB.has(id)).length;
  if (shared > 0) return shared === ofA.size && shared === ofB.size ? 'full' : 'half';
  const areTogether = relationships.some(
    (rel) =>
      rel.type === 'partner' &&
      rel.status === 'current' &&
      ((ofA.has(rel.a) && ofB.has(rel.b)) || (ofA.has(rel.b) && ofB.has(rel.a))),
  );
  return areTogether ? 'step' : null;
}

/** The sibling lines that the other lines don't already show. Expects only what is visible. */
export function siblingLinesToDraw(relationships: Relationship[]): SiblingRelationship[] {
  return relationships
    .filter((rel) => rel.type === 'sibling')
    .filter((rel) => kindFromParents(relationships, rel.a, rel.b) !== rel.kind);
}

/** Puts full siblings without any parents together, however many lines there are between them. */
function siblingFamilies(relationships: Relationship[]): Family[] {
  const children = new Set(relationships.flatMap((rel) => (rel.type === 'parent' ? [rel.childId] : [])));
  let sets: { ids: Set<Id>; lines: SiblingRelationship[]; canGrow: boolean }[] = [];
  for (const line of siblingLinesToDraw(relationships)) {
    const canGrow = line.kind === 'full' && !children.has(line.a) && !children.has(line.b);
    const joined = canGrow ? sets.filter((set) => set.canGrow && (set.ids.has(line.a) || set.ids.has(line.b))) : [];
    sets = sets.filter((set) => !joined.includes(set));
    sets.push({
      ids: new Set([...joined.flatMap((set) => [...set.ids]), line.a, line.b]),
      lines: [...joined.flatMap((set) => set.lines), line],
      canGrow,
    });
  }
  return sets.map(({ ids, lines }) => ({
    kind: 'siblings',
    id: `siblings ${lines[0]!.id}`,
    siblingIds: [...ids],
    lines,
  }));
}

/** Sorts the visible relationships into families. Every parent and partner line ends up in exactly one. */
export function familiesFrom(relationships: Relationship[]): Family[] {
  const { couples, single } = shareParentLines(relationships);
  const alone = new Map<Id, Branch[]>();
  for (const line of single) {
    const branches = alone.get(line.parentId) ?? [];
    branches.push({ childId: line.childId, lines: [line] });
    alone.set(line.parentId, branches);
  }
  return [
    ...relationships
      .filter((rel) => rel.type === 'partner')
      .map((partner): Family => {
        const branches = couples.find((couple) => couple.partner === partner)?.children ?? [];
        return { kind: 'couple', id: partner.id, partner, branches };
      }),
    ...[...alone].map(([parentId, branches]): Family => ({
      kind: 'parent',
      id: `children of ${parentId}`,
      parentId,
      branches,
    })),
    ...siblingFamilies(relationships),
  ];
}
