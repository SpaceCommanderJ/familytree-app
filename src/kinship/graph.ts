import type { FamilyData, Id } from '../model/types';

/** 'unknown' means they share a parent, but too little is known to say whether they are full or half siblings. */
export type SiblingKind = 'full' | 'half' | 'step' | 'unknown';

/** Quick answers to simple questions about a family. Nothing here knows any words like "aunt". */
export interface FamilyGraph {
  parents: (id: Id) => ReadonlySet<Id>;
  partners: (id: Id) => ReadonlySet<Id>;
  formerPartners: (id: Id) => ReadonlySet<Id>;
  /** How two different people are siblings, or null if they aren't. */
  siblingKind: (a: Id, b: Id) => SiblingKind | null;
  /** Everyone above this person, with how many generations up they are. Includes the person, at 0. */
  ancestors: (id: Id) => ReadonlyMap<Id, number>;
}

const NOBODY: ReadonlySet<Id> = new Set();

function link(map: Map<Id, Set<Id>>, from: Id, to: Id): void {
  const set = map.get(from);
  if (set) set.add(to);
  else map.set(from, new Set([to]));
}

const pairKey = (a: Id, b: Id) => JSON.stringify(a < b ? [a, b] : [b, a]);

export function buildGraph({ people, relationships }: FamilyData): FamilyGraph {
  const parentMap = new Map<Id, Set<Id>>();
  const partnerMap = new Map<Id, Set<Id>>();
  const formerMap = new Map<Id, Set<Id>>();
  const fullSiblingMap = new Map<Id, Set<Id>>();
  const drawnKinds = new Map<string, 'full' | 'half' | 'step'>();

  for (const rel of relationships) {
    if (rel.type === 'parent') {
      link(parentMap, rel.childId, rel.parentId);
    } else if (rel.type === 'partner') {
      const map = rel.status === 'current' ? partnerMap : formerMap;
      link(map, rel.a, rel.b);
      link(map, rel.b, rel.a);
    } else {
      drawnKinds.set(pairKey(rel.a, rel.b), rel.kind);
      if (rel.kind === 'full') {
        link(fullSiblingMap, rel.a, rel.b);
        link(fullSiblingMap, rel.b, rel.a);
      }
    }
  }

  // Full siblings of full siblings are full siblings, so collect them into sets.
  const siblingSetOf = new Map<Id, Id[]>();
  for (const { id } of people) {
    if (siblingSetOf.has(id)) continue;
    const members = [id];
    siblingSetOf.set(id, members);
    for (const member of members) {
      for (const sibling of fullSiblingMap.get(member) ?? []) {
        if (siblingSetOf.has(sibling)) continue;
        siblingSetOf.set(sibling, members);
        members.push(sibling);
      }
    }
    // Full siblings have the same parents, so a parent drawn for one counts for all.
    // More than two between them means the drawing is unusual, so don't fill anything in.
    const shared = new Set(members.flatMap((member) => [...(parentMap.get(member) ?? [])]));
    if (members.length > 1 && shared.size > 0 && shared.size <= 2) {
      for (const member of members) parentMap.set(member, new Set(shared));
    }
  }

  // A half or step line to one full sibling is true for the others too.
  const setKinds = new Map<string, 'half' | 'step'>();
  const setId = (id: Id) => siblingSetOf.get(id)?.[0] ?? id;
  for (const rel of relationships) {
    if (rel.type === 'sibling' && rel.kind !== 'full') setKinds.set(pairKey(setId(rel.a), setId(rel.b)), rel.kind);
  }

  const parents = (id: Id) => parentMap.get(id) ?? NOBODY;
  const partners = (id: Id) => partnerMap.get(id) ?? NOBODY;

  const siblingKind = (a: Id, b: Id): SiblingKind | null => {
    if (a === b) return null;
    const drawn = drawnKinds.get(pairKey(a, b));
    if (drawn) return drawn;
    if (setId(a) === setId(b)) return 'full';

    const parentsA = parents(a);
    const parentsB = parents(b);
    const shared = [...parentsA].filter((parent) => parentsB.has(parent)).length;
    if (shared >= 2) return 'full';
    const viaSiblings = setKinds.get(pairKey(setId(a), setId(b)));
    if (viaSiblings) return viaSiblings;
    if (shared === 1) return parentsA.size >= 2 && parentsB.size >= 2 ? 'half' : 'unknown';

    const haveParentsTogether = [...parentsA].some((parent) => [...partners(parent)].some((p) => parentsB.has(p)));
    return haveParentsTogether ? 'step' : null;
  };

  const ancestorCache = new Map<Id, ReadonlyMap<Id, number>>();
  const ancestors = (id: Id): ReadonlyMap<Id, number> => {
    const cached = ancestorCache.get(id);
    if (cached) return cached;
    // Nearest first. A Map can grow while it is being looped over, and never visits anyone twice.
    const found = new Map<Id, number>([[id, 0]]);
    for (const [person, generation] of found) {
      for (const parent of parents(person)) if (!found.has(parent)) found.set(parent, generation + 1);
    }
    ancestorCache.set(id, found);
    return found;
  };

  return { parents, partners, formerPartners: (id) => formerMap.get(id) ?? NOBODY, siblingKind, ancestors };
}
