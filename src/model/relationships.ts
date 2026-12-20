import type { FamilyData, Id, ParentRelationship, PartnerRelationship, Relationship, SiblingRelationship, TreeFile } from './types';

/** A relationship before it has an id. */
export type NewRelationship =
  | Omit<ParentRelationship, 'id'>
  | Omit<PartnerRelationship, 'id'>
  | Omit<SiblingRelationship, 'id'>;

/** The two people in a relationship. For parents, the parent comes first. */
export const endsOf = (rel: NewRelationship): [Id, Id] =>
  rel.type === 'parent' ? [rel.parentId, rel.childId] : [rel.a, rel.b];

const connects = (rel: Relationship, a: Id, b: Id): boolean => {
  const [x, y] = endsOf(rel);
  return (x === a && y === b) || (x === b && y === a);
};

export const findBetween = (relationships: Relationship[], a: Id, b: Id): Relationship | undefined =>
  relationships.find((rel) => connects(rel, a, b));

/** Every way two people can be connected, in the order the picker shows them. */
export function choicesFor(a: Id, b: Id): NewRelationship[] {
  return [
    { type: 'parent', parentId: a, childId: b },
    { type: 'parent', parentId: b, childId: a },
    { type: 'partner', a, b, status: 'current' },
    { type: 'partner', a, b, status: 'separated' },
    { type: 'sibling', a, b, kind: 'full' },
    { type: 'sibling', a, b, kind: 'half' },
    { type: 'sibling', a, b, kind: 'step' },
  ];
}

/** True when both describe the same thing, whichever way round partners and siblings are listed. */
export function isSameRelationship(one: NewRelationship, two: NewRelationship): boolean {
  const [a, b] = endsOf(one);
  const [c, d] = endsOf(two);
  const sameOrder = a === c && b === d;
  const samePair = sameOrder || (a === d && b === c);
  if (one.type === 'parent') return two.type === 'parent' && sameOrder;
  if (one.type === 'partner') return two.type === 'partner' && samePair && one.status === two.status;
  return two.type === 'sibling' && samePair && one.kind === two.kind;
}

/** Follows parent lines upward. Copes with loops, which a hand-edited file could contain. */
function isAncestor(relationships: Relationship[], ancestor: Id, person: Id): boolean {
  const seen = new Set<Id>();
  const queue = [person];
  for (let id = queue.pop(); id !== undefined; id = queue.pop()) {
    for (const rel of relationships) {
      if (rel.type !== 'parent' || rel.childId !== id || seen.has(rel.parentId)) continue;
      if (rel.parentId === ancestor) return true;
      seen.add(rel.parentId);
      queue.push(rel.parentId);
    }
  }
  return false;
}

/** Whether this relationship could be true, given everyone else's. Any existing line between the two is ignored. */
export function isPossible(family: FamilyData, rel: NewRelationship): boolean {
  const [a, b] = endsOf(rel);
  if (a === b) return false;
  const others = family.relationships.filter((other) => !connects(other, a, b));
  if (isAncestor(others, b, a)) return false;
  // A grandparent may also be a legal parent, but not a partner or sibling.
  return rel.type === 'parent' || !isAncestor(others, a, b);
}

/** Adds the relationship, or replaces the one these two people already have. Impossible ones are ignored. */
export function setRelationship(tree: TreeFile, rel: NewRelationship, newId: Id): TreeFile {
  const { people, relationships } = tree.family;
  const [a, b] = endsOf(rel);
  const known = (id: Id) => people.some((person) => person.id === id);
  if (!known(a) || !known(b) || !isPossible(tree.family, rel)) return tree;

  const existing = findBetween(relationships, a, b);
  if (existing && isSameRelationship(existing, rel)) return tree;

  const next: Relationship = { ...rel, id: existing?.id ?? newId };
  return {
    ...tree,
    family: {
      ...tree.family,
      relationships: existing
        ? relationships.map((other) => (other === existing ? next : other))
        : [...relationships, next],
    },
  };
}

export function removeRelationship(tree: TreeFile, id: Id): TreeFile {
  const relationships = tree.family.relationships.filter((rel) => rel.id !== id);
  if (relationships.length === tree.family.relationships.length) return tree;
  return { ...tree, family: { ...tree.family, relationships } };
}

/** A sentence such as "Anna is Maya's parent". */
export function describeRelationship(rel: NewRelationship, nameOf: (id: Id) => string): string {
  const [a, b] = endsOf(rel).map(nameOf);
  if (rel.type === 'parent') return `${a} is ${b}'s parent`;
  if (rel.type === 'partner') {
    return rel.status === 'current' ? `${a} and ${b} are partners` : `${a} and ${b} used to be partners`;
  }
  const kind = { full: 'siblings', half: 'half-siblings', step: 'step-siblings' }[rel.kind];
  return `${a} and ${b} are ${kind}`;
}
