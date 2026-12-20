import type { FamilyData, Id } from '../model/types';
import { buildGraph, type FamilyGraph, type SiblingKind } from './graph';
import { termFor } from './terms';

/**
 * What someone is to "me", without any words.
 * `generations` is 1 for a parent, child, aunt or niece, 2 for a grandparent, grandchild, great-aunt and so on.
 */
export type Kinship =
  | { type: 'parent' | 'child'; generations: number; step: boolean }
  | { type: 'sibling'; kind: SiblingKind }
  | { type: 'auntUncle' | 'nieceNephew'; generations: number; byMarriage: boolean }
  | { type: 'cousin'; degree: number; removed: number }
  | { type: 'partner' | 'formerPartner' | 'siblingInLaw' }
  | { type: 'parentInLaw' | 'childInLaw'; generations: 1 | 2 };

/** Family by birth or adoption: everything that follows parent lines and full or half siblings. */
function closeKin(graph: FamilyGraph, me: Id, other: Id): Kinship | null {
  const above = graph.ancestors(me);
  const aboveOther = graph.ancestors(other);

  const up = above.get(other);
  if (up) return { type: 'parent', generations: up, step: false };
  const down = aboveOther.get(me);
  if (down) return { type: 'child', generations: down, step: false };

  // Find the nearest pair of siblings where one is me or above me, and the other is them or above them.
  let best: { up: number; down: number; kind: SiblingKind } | null = null;
  for (const [x, upSteps] of above) {
    for (const [y, downSteps] of aboveOther) {
      if (best && upSteps + downSteps >= best.up + best.down) continue;
      const kind = graph.siblingKind(x, y);
      if (kind && kind !== 'step') best = { up: upSteps, down: downSteps, kind };
    }
  }
  if (!best) return null;
  if (best.up === 0 && best.down === 0) return { type: 'sibling', kind: best.kind };
  if (best.down === 0) return { type: 'auntUncle', generations: best.up, byMarriage: false };
  if (best.up === 0) return { type: 'nieceNephew', generations: best.down, byMarriage: false };
  return { type: 'cousin', degree: Math.min(best.up, best.down), removed: Math.abs(best.up - best.down) };
}

/** Family through a couple who are together now. People who have separated don't count here. */
function kinByMarriage(graph: FamilyGraph, me: Id, other: Id): Kinship | null {
  // What my partner's family is to me
  const fromMyPartner = (kin: Kinship): Kinship | null => {
    if (kin.type === 'child' && kin.generations <= 2) return { ...kin, step: true };
    if (kin.type === 'parent' && (kin.generations === 1 || kin.generations === 2)) {
      return { type: 'parentInLaw', generations: kin.generations };
    }
    if (kin.type === 'sibling') return { type: 'siblingInLaw' };
    if (kin.type === 'nieceNephew') return { ...kin, byMarriage: true };
    return null;
  };

  // What the partners of my own family are to me
  const fromTheirPartner = (kin: Kinship): Kinship | null => {
    if (kin.type === 'parent' && kin.generations <= 2) return { ...kin, step: true };
    if (kin.type === 'child' && (kin.generations === 1 || kin.generations === 2)) {
      return { type: 'childInLaw', generations: kin.generations };
    }
    if (kin.type === 'sibling') return { type: 'siblingInLaw' };
    if (kin.type === 'auntUncle') return { ...kin, byMarriage: true };
    return null;
  };

  const found: Kinship[] = [];
  const add = (kin: Kinship | null) => {
    if (kin) found.push(kin);
  };

  for (const partner of graph.partners(me)) {
    const kin = closeKin(graph, partner, other);
    add(kin && fromMyPartner(kin));
  }
  for (const partner of graph.partners(other)) {
    const kin = closeKin(graph, me, partner);
    add(kin && fromTheirPartner(kin));
  }
  if (graph.siblingKind(me, other) === 'step') add({ type: 'sibling', kind: 'step' });

  // A step-parent's parents, and the step-children of my children
  for (const parent of graph.parents(me)) {
    for (const stepParent of graph.partners(parent)) {
      if (graph.parents(stepParent).has(other)) add({ type: 'parent', generations: 2, step: true });
    }
  }
  for (const parent of graph.parents(other)) {
    for (const stepParent of graph.partners(parent)) {
      if (graph.parents(stepParent).has(me)) add({ type: 'child', generations: 2, step: true });
    }
  }

  // Step-family first, then the nearest generation.
  const rank = (kin: Kinship) =>
    ('step' in kin || kin.type === 'sibling' ? 0 : 10) + ('generations' in kin ? kin.generations : 1);
  return found.sort((a, b) => rank(a) - rank(b))[0] ?? null;
}

/** What `other` is to `me`, or null if it can't be worked out. */
export function findKinship(graph: FamilyGraph, me: Id, other: Id): Kinship | null {
  if (me === other) return null;
  if (graph.partners(me).has(other)) return { type: 'partner' };
  return (
    closeKin(graph, me, other) ??
    kinByMarriage(graph, me, other) ??
    (graph.formerPartners(me).has(other) ? { type: 'formerPartner' } : null)
  );
}

/** A word for what everyone is to `me`, keyed by person. People who can't be worked out are left out. */
export function labelsFor(family: FamilyData, me: Id): Map<Id, string> {
  const graph = buildGraph(family);
  const labels = new Map<Id, string>();
  for (const person of family.people) {
    const kin = findKinship(graph, me, person.id);
    if (kin) labels.set(person.id, termFor(kin, person.gender));
  }
  return labels;
}
