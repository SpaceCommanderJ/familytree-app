import { familiesFrom, type Branch, type Family } from '../model/familyLines';
import { describeSharedChild } from '../model/parentLines';
import { describeRelationship, endsOf } from '../model/relationships';
import type { Id, Relationship } from '../model/types';
import type { LineKey } from './lineStyles';
import type { RouteRequest } from './treeRoutes';

/** One part of a family's lines that can be clicked. */
export interface TreeEdge {
  id: string;
  familyId: string;
  /** The child this part hangs from the bar. Unset for the bracket itself. */
  childId?: Id;
  line: LineKey;
  /** The relationships this part stands for, as pairs of people. */
  pairs: [Id, Id][];
  label: string;
  /** The parts without this are covered by others, so the keyboard skips them. */
  isFocusable: boolean;
}

const listOf = (names: string[]) => [names.slice(0, -1).join(', '), names.at(-1)].filter(Boolean).join(' and ');

function requestFor(family: Family): RouteRequest {
  const { id, kind } = family;
  if (kind === 'siblings') return { id, parents: [], children: family.siblingIds };
  const parents = kind === 'couple' ? [family.partner.a, family.partner.b] : [family.parentId];
  return { id, parents, children: family.branches.map(({ childId }) => childId) };
}

function describeBranch({ childId, lines }: Branch, nameOf: (id: Id) => string): string {
  const [a, b] = lines;
  return a && b ? describeSharedChild({ childId, lines: [a, b] }, nameOf) : describeRelationship(a!, nameOf);
}

function edgesFor(family: Family, nameOf: (id: Id) => string): TreeEdge[] {
  const { id: familyId } = family;
  if (family.kind === 'siblings') {
    const { lines, siblingIds } = family;
    const label = lines.length === 1 ? describeRelationship(lines[0]!, nameOf) : `${listOf(siblingIds.map(nameOf))} are siblings`;
    return [{ id: familyId, familyId, line: lines[0]!.kind, pairs: lines.map(endsOf), label, isFocusable: true }];
  }

  const branches = family.branches.map((branch): TreeEdge => ({
    id: branch.lines.map((line) => line.id).join(' and '),
    familyId,
    childId: branch.childId,
    line: 'parent',
    pairs: branch.lines.map(endsOf),
    label: describeBranch(branch, nameOf),
    isFocusable: true,
  }));
  if (family.kind === 'couple') {
    const { partner } = family;
    const line = partner.status === 'current' ? 'partner' : 'separated';
    const label = describeRelationship(partner, nameOf);
    return [{ id: familyId, familyId, line, pairs: [endsOf(partner)], label, isFocusable: true }, ...branches];
  }
  if (branches.length === 1) return branches;
  const label = `${nameOf(family.parentId)} is the parent of ${listOf(family.branches.map(({ childId }) => nameOf(childId)))}`;
  const pairs = branches.flatMap((branch) => branch.pairs);
  return [{ id: familyId, familyId, line: 'parent', pairs, label, isFocusable: false }, ...branches];
}

/** Everything to draw in the "Family tree" line style: what to plan routes for, and the parts that can be clicked. */
export function treeEdgesFor(relationships: Relationship[], nameOf: (id: Id) => string) {
  const families = familiesFrom(relationships);
  return { requests: families.map(requestFor), edges: families.flatMap((family) => edgesFor(family, nameOf)) };
}
