import { buildGraph } from '../kinship/graph';
import type { FamilyData, Group, Id, Relationship } from './types';

interface Shown {
  /** Everyone who isn't listed is visible, which is why somebody new always is. */
  hidden: Id[];
  /** The people whose direct relatives were asked for. */
  centers: Id[];
}

/** Who is on the canvas. None of this is saved. */
export interface Visibility extends Shown {
  /** Earlier views, for the Back button. */
  past: Shown[];
}

export const EVERYONE: Visibility = { hidden: [], centers: [], past: [] };

export const LINE_TYPES = ['parent', 'partner', 'sibling'] as const;
export type LineType = (typeof LINE_TYPES)[number];

const sameIds = (a: Id[], b: Id[]) => a.length === b.length && a.every((id) => b.includes(id));

/** Whether two views show the same people, even if they were asked for in different ways. */
export const showsSamePeople = (a: Visibility, b: Visibility): boolean => sameIds(a.hidden, b.hidden);

function change(view: Visibility, next: Shown): Visibility {
  if (sameIds(view.hidden, next.hidden) && sameIds(view.centers, next.centers)) return view;
  if (next.hidden.length === 0) return EVERYONE;
  const { hidden, centers, past } = view;
  return { ...next, past: [...past, { hidden, centers }] };
}

/** Someone with their parents, children, partners past and present, and siblings of every kind. */
export function withDirectRelatives(family: FamilyData, id: Id): Set<Id> {
  const graph = buildGraph(family);
  const isClose = (other: Id) =>
    other === id ||
    graph.parents(id).has(other) ||
    graph.parents(other).has(id) ||
    graph.partners(id).has(other) ||
    graph.formerPartners(id).has(other) ||
    graph.siblingKind(id, other) !== null;
  return new Set(family.people.map((person) => person.id).filter(isClose));
}

export function showOnly(view: Visibility, family: FamilyData, id: Id): Visibility {
  const close = withDirectRelatives(family, id);
  const hidden = family.people.map((person) => person.id).filter((other) => !close.has(other));
  return change(view, { hidden, centers: [id] });
}

export function showAlso(view: Visibility, family: FamilyData, id: Id): Visibility {
  const close = withDirectRelatives(family, id);
  const hidden = view.hidden.filter((other) => !close.has(other));
  // Nobody new means there is nothing to go back from.
  return hidden.length === view.hidden.length
    ? view
    : change(view, { hidden, centers: [...view.centers.filter((center) => center !== id), id] });
}

export const hide = (view: Visibility, id: Id): Visibility =>
  view.hidden.includes(id) ? view : change(view, { ...view, hidden: [...view.hidden, id] });

export const bringBack = (view: Visibility, id: Id): Visibility =>
  change(view, { ...view, hidden: view.hidden.filter((other) => other !== id) });

/** The view before this one, without anyone who has left the tree since. */
export function goBack(view: Visibility, family: FamilyData): Visibility {
  const previous = view.past.at(-1);
  return previous ? withoutMissing({ ...previous, past: view.past.slice(0, -1) }, family) : EVERYONE;
}

/** Forgets people who are no longer in the tree, so that they are visible if they ever return. */
export function withoutMissing(view: Visibility, family: FamilyData): Visibility {
  const hidden = view.hidden.filter((id) => family.people.some((person) => person.id === id));
  if (hidden.length === 0) return EVERYONE;
  return hidden.length === view.hidden.length ? view : { ...view, hidden };
}

/** What is on screen, such as "Anna's direct relatives: 8 of 12 people". Null when that is everyone. */
export function describeShown({ hidden, centers }: Visibility, family: FamilyData): string | null {
  if (hidden.length === 0) return null;
  const { people } = family;
  const visible = people.map((person) => person.id).filter((id) => !hidden.includes(id));
  const count = `${visible.length} of ${people.length} people`;

  // People may have been hidden, brought back or added since, and then the title would no longer be true.
  const names = people.filter((person) => centers.includes(person.id)).map((person) => `${person.name}'s`);
  const asked = new Set(centers.flatMap((id) => [...withDirectRelatives(family, id)]));
  const isExact = names.length > 0 && asked.size === visible.length && visible.every((id) => asked.has(id));
  if (!isExact) return `Showing ${count}`;
  const list = [names.slice(0, -1).join(', '), names.at(-1)].filter(Boolean).join(' and ');
  return `${list} direct relatives: ${count}`;
}

/** Groups are hidden along with their last visible member. Empty groups stay. */
export const isGroupVisible = (group: Group, hidden: ReadonlySet<Id>): boolean =>
  group.memberIds.length === 0 || group.memberIds.some((id) => !hidden.has(id));

/** The relationships to draw: both people are visible, and so are lines of that type. */
export function visibleLines(
  relationships: Relationship[],
  hidden: ReadonlySet<Id>,
  hiddenLines: readonly LineType[],
): Relationship[] {
  return relationships.filter((rel) => {
    const [a, b] = rel.type === 'parent' ? [rel.parentId, rel.childId] : [rel.a, rel.b];
    return !hiddenLines.includes(rel.type) && !hidden.has(a) && !hidden.has(b);
  });
}
