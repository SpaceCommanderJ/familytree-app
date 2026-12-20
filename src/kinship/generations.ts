import type { FamilyData, Id, Relationship } from '../model/types';

/** `b` is `gap` generations below `a`. */
interface Link {
  a: Id;
  b: Id;
  gap: 0 | 1;
}

const linkOf = (rel: Relationship): Link =>
  rel.type === 'parent' ? { a: rel.parentId, b: rel.childId, gap: 1 } : { a: rel.a, b: rel.b, gap: 0 };

/** The longest line of ancestors above each child. Someone drawn as their own ancestor is only followed once. */
function depthFinder(links: Link[]): (id: Id) => number {
  const parents = new Map<Id, Id[]>();
  for (const { a, b, gap } of links) if (gap === 1) parents.set(b, [...(parents.get(b) ?? []), a]);

  const depths = new Map<Id, number>();
  const depthOf = (id: Id): number => {
    const known = depths.get(id);
    if (known !== undefined) return known;
    depths.set(id, 0); // where a loop ends
    const depth = Math.max(0, ...(parents.get(id) ?? []).map((parent) => depthOf(parent) + 1));
    depths.set(id, depth);
    return depth;
  };
  // Where a loop gets cut depends on who is asked about first, so always ask in the same order.
  for (const id of [...parents.keys()].sort()) depthOf(id);
  return depthOf;
}

/**
 * Which generation everyone belongs to, with the oldest in each unconnected family as 1.
 * People without any relationships are left out.
 *
 * Links are used one at a time to join people into families. A link between two people who are already in the same
 * family adds nothing when it agrees with the others, and is ignored when it doesn't, so a contradictory drawing
 * can't cause trouble. The most telling links go first: parents, then partners, then siblings.
 */
export function generationsOf({ relationships }: FamilyData): Map<Id, number> {
  const links = relationships.map(linkOf);
  // In a fixed order, so the result doesn't depend on which line happened to be drawn first.
  const byName = (x: Link, y: Link) => (x.a < y.a ? -1 : x.a > y.a ? 1 : x.b < y.b ? -1 : x.b > y.b ? 1 : 0);
  const depthOf = depthFinder([...links].sort(byName));
  const rank = (rel: Relationship, link: Link) => {
    // When someone's parents are from different generations, they belong below the younger one.
    if (rel.type === 'parent') return depthOf(link.b) === depthOf(link.a) + 1 ? 0 : 1;
    return rel.type === 'partner' ? 2 : 3;
  };
  const ordered = relationships
    .map((rel, i) => ({ rank: rank(rel, links[i]!), link: links[i]! }))
    .sort((x, y) => x.rank - y.rank || byName(x.link, y.link));

  /** Each family so far, as everyone's level compared to each other. */
  const familyOf = new Map<Id, Map<Id, number>>();
  const find = (id: Id) => {
    const family = familyOf.get(id) ?? new Map([[id, 0]]);
    familyOf.set(id, family);
    return family;
  };
  for (const { link } of ordered) {
    const upper = find(link.a);
    const lower = find(link.b);
    if (upper === lower) continue;
    const shift = upper.get(link.a)! + link.gap - lower.get(link.b)!;
    for (const [id, level] of lower) {
      upper.set(id, level + shift);
      familyOf.set(id, upper);
    }
  }

  const generations = new Map<Id, number>();
  for (const family of new Set(familyOf.values())) {
    const oldest = [...family.values()].reduce((a, b) => Math.min(a, b));
    for (const [id, level] of family) generations.set(id, level - oldest + 1);
  }
  return generations;
}
