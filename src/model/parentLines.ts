import type { Id, ParentRelationship, PartnerRelationship, Relationship } from './types';

/** A child reached by one arrow from both parents. */
export interface SharedChild {
  childId: Id;
  /** The two relationships the arrow stands for, in the same order as the partner line's `a` and `b`. */
  lines: [ParentRelationship, ParentRelationship];
}

/** Two partners, and the children they share an arrow to. */
export interface Couple {
  partner: PartnerRelationship;
  children: SharedChild[];
}

export interface ParentLines {
  /** Only couples with at least one child together. */
  couples: Couple[];
  /** Parent lines that keep an arrow of their own. */
  single: ParentRelationship[];
}

/**
 * Decides which parent lines can be drawn as one arrow from a couple. Every parent line ends up in exactly one place.
 * When a child has several parents, couples who are together now come first, then those listed first in the file.
 */
export function shareParentLines(relationships: Relationship[]): ParentLines {
  const parentLines = relationships.filter((rel) => rel.type === 'parent');
  const partners = relationships.filter((rel) => rel.type === 'partner');
  const inOrder = [
    ...partners.filter((rel) => rel.status === 'current'),
    ...partners.filter((rel) => rel.status === 'separated'),
  ];

  const linesByChild = new Map<Id, ParentRelationship[]>();
  for (const line of parentLines) {
    const lines = linesByChild.get(line.childId);
    if (lines) lines.push(line);
    else linesByChild.set(line.childId, [line]);
  }

  const used = new Set<ParentRelationship>();
  const couples: Couple[] = [];
  for (const partner of inOrder) {
    const children: SharedChild[] = [];
    for (const [childId, lines] of linesByChild) {
      const fromA = lines.find((line) => line.parentId === partner.a && !used.has(line));
      const fromB = lines.find((line) => line.parentId === partner.b && !used.has(line));
      if (!fromA || !fromB) continue;
      used.add(fromA).add(fromB);
      children.push({ childId, lines: [fromA, fromB] });
    }
    if (children.length > 0) couples.push({ partner, children });
  }

  return { couples, single: parentLines.filter((line) => !used.has(line)) };
}

/** A sentence such as "Anna and David are Leo's parents". */
export function describeSharedChild({ childId, lines }: SharedChild, nameOf: (id: Id) => string): string {
  const [a, b] = lines;
  return `${nameOf(a.parentId)} and ${nameOf(b.parentId)} are ${nameOf(childId)}'s parents`;
}
