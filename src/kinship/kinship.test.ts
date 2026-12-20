import { describe, expect, it } from 'vitest';
import sample from '../data/sampleFamily.json';
import type { FamilyData, Person, Relationship } from '../model/types';
import { parseTreeFile } from '../model/validate';
import { labelsFor } from './kinship';

/**
 * Builds a family from short lines of text:
 *   "Ann+Bob > Cy Di"   Ann and Bob are parents of Cy and Di
 *   "Ann = Bob"         partners          "Ann x Bob"   separated
 *   "Cy ~full Di"       a sibling line (full, half or step)
 * Genders are given as "f: Ann Di" and "m: Bob Cy". Anyone else has none.
 */
function family(...lines: string[]): FamilyData {
  const people = new Map<string, Person>();
  const relationships: Relationship[] = [];
  const person = (name: string) => {
    if (!people.has(name)) people.set(name, { id: name, name });
    return name;
  };
  for (const line of lines) {
    const id = () => `r${relationships.length}`;
    const words = line.split(/\s+/);
    if (words[0] === 'f:' || words[0] === 'm:') {
      const gender = words[0] === 'f:' ? 'female' : 'male';
      for (const name of words.slice(1)) people.get(person(name))!.gender = gender;
    } else if (words[1] === '>') {
      for (const parentId of words[0]!.split('+').map(person)) {
        for (const childId of words.slice(2).map(person)) relationships.push({ id: id(), type: 'parent', parentId, childId });
      }
    } else {
      const [a, b] = [person(words[0]!), person(words[2]!)];
      if (words[1] === '=') relationships.push({ id: id(), type: 'partner', a, b, status: 'current' });
      else if (words[1] === 'x') relationships.push({ id: id(), type: 'partner', a, b, status: 'separated' });
      else relationships.push({ id: id(), type: 'sibling', a, b, kind: words[1]!.slice(1) as 'full' | 'half' | 'step' });
    }
  }
  return { people: [...people.values()], relationships, groups: [] };
}

/** Labels as a plain object, leaving out anyone without one. */
const labels = (from: FamilyData, me: string) => Object.fromEntries(labelsFor(from, me));

describe('straight up and down', () => {
  const line = family('A > B', 'B > C', 'C > D', 'D > E', 'E > F', 'f: A C E', 'm: B D');

  it('names parents, grandparents and great-grandparents', () => {
    expect(labels(line, 'F')).toEqual({ E: 'Mom', D: 'Grandpa', C: 'Great-grandma', B: 'Great-great-grandpa', A: 'Great-great-great-grandma' });
  });

  it('names children, grandchildren and great-grandchildren', () => {
    expect(labels(line, 'A')).toEqual({ B: 'Son', C: 'Granddaughter', D: 'Great-grandson', E: 'Great-great-granddaughter', F: 'Great-great-great-grandchild' });
  });

  it('uses neutral words without a gender', () => {
    const plain = family('A > B', 'B > C', 'C > D');
    expect(labels(plain, 'D')).toEqual({ C: 'Parent', B: 'Grandparent', A: 'Great-grandparent' });
    expect(labels(plain, 'A')).toEqual({ B: 'Child', C: 'Grandchild', D: 'Great-grandchild' });
  });

  it('allows any number of parents, so two moms or adoptive parents all count', () => {
    expect(labels(family('M1+M2+D > Kid', 'f: M1 M2', 'm: D'), 'Kid')).toEqual({ M1: 'Mom', M2: 'Mom', D: 'Dad' });
  });
});

describe('siblings', () => {
  it('works out full siblings from two shared parents', () => {
    expect(labels(family('M+D > Me Sis Bro X', 'f: Sis', 'm: Bro'), 'Me')).toMatchObject({ Sis: 'Sister', Bro: 'Brother', X: 'Sibling' });
  });

  it('works out half siblings when both have two known parents', () => {
    expect(labels(family('M+D > Me', 'M+E > Sis', 'f: Sis'), 'Me')).toMatchObject({ Sis: 'Half-sister' });
  });

  it('just says sister when a parent is missing, because it could be either', () => {
    expect(labels(family('M+D > Me', 'M > Sis', 'f: Sis'), 'Me')).toMatchObject({ Sis: 'Sister' });
  });

  it("works out step siblings from parents who are partners now", () => {
    expect(labels(family('M > Me', 'D > Bro', 'M = D', 'm: Bro'), 'Me')).toMatchObject({ Bro: 'Step-brother' });
    expect(labels(family('M > Me', 'D > Bro', 'M x D', 'm: Bro'), 'Me')).not.toHaveProperty('Bro');
  });

  it('uses sibling lines when there are no parents', () => {
    const lines = family('Me ~full A', 'Me ~half B', 'Me ~step C', 'f: A B C');
    expect(labels(lines, 'Me')).toEqual({ A: 'Sister', B: 'Half-sister', C: 'Step-sister' });
  });

  it('believes a drawn line over what the parents suggest', () => {
    expect(labels(family('M > Me Sis', 'Me ~half Sis', 'f: Sis'), 'Me')).toMatchObject({ Sis: 'Half-sister' });
  });

  it('carries sibling lines across full siblings', () => {
    const lines = family('Me ~full A', 'A ~full B', 'B ~half C', 'B ~step D');
    expect(labels(lines, 'Me')).toEqual({ A: 'Sibling', B: 'Sibling', C: 'Half-sibling', D: 'Step-sibling' });
  });

  it('gives full siblings the same parents', () => {
    expect(labels(family('M+D > A', 'G > M', 'A ~full Me', 'f: M G', 'm: D'), 'Me')).toMatchObject({ M: 'Mom', D: 'Dad', G: 'Grandma' });
  });

  it('does not share parents through half or step lines', () => {
    expect(labels(family('M+D > A', 'A ~half Me'), 'Me')).toEqual({ A: 'Half-sibling' });
  });
});

describe('aunts, uncles, nieces, nephews and cousins', () => {
  const big = family(
    'GG > G GSis', 'G > M Aunt Uncle', 'M > Me Sis', 'Aunt > Cousin', 'Cousin > CKid', 'CKid > CGrandkid',
    'Sis > Niece', 'Niece > GNephew', 'GSis > MCousin', 'MCousin > Second', 'Second > SKid',
    'Aunt = AuntHusband', 'Uncle = Pat', 'GSis = GUncle', 'Cousin = CousinWife',
    'f: Aunt GSis Niece Sis CousinWife', 'm: Uncle AuntHusband GUncle GNephew',
  );

  it('names everyone from a child', () => {
    expect(labels(big, 'Me')).toMatchObject({
      Aunt: 'Aunt', Uncle: 'Uncle', GSis: 'Great-aunt', Niece: 'Niece', GNephew: 'Great-nephew',
      Cousin: 'Cousin', CKid: 'Cousin once removed', CGrandkid: 'Cousin twice removed',
      MCousin: 'Cousin once removed', Second: 'Second cousin', SKid: 'Second cousin once removed',
    });
  });

  it('includes aunts and uncles by marriage, but not the partners of cousins', () => {
    const mine = labels(big, 'Me');
    expect(mine).toMatchObject({ AuntHusband: 'Uncle', GUncle: 'Great-uncle', Pat: "Parent's sibling's partner" });
    expect(mine).not.toHaveProperty('CousinWife');
  });

  it('works the other way round', () => {
    // No parent line joins AuntHusband to Cousin, so as drawn he is a step-parent.
    expect(labels(big, 'AuntHusband')).toMatchObject({ Me: "Partner's sibling's child", Sis: 'Niece', Niece: 'Great-niece', Cousin: 'Step-child' });
    expect(labels(big, 'GSis')).toMatchObject({ M: "Sibling's child", Me: "Sibling's grandchild", Niece: 'Great-great-niece' });
  });

  it('uses neutral words without a gender', () => {
    const plain = family('GG > G GS GGX', 'GGG > GG GGS', 'G > M A', 'M > Me');
    expect(labels(plain, 'Me')).toMatchObject({ A: "Parent's sibling", GS: "Grandparent's sibling", GGS: "Great-grandparent's sibling" });
  });

  it('finds aunts, uncles and cousins through sibling lines alone', () => {
    expect(labels(family('M > Me', 'M ~half A', 'A > C', 'f: A'), 'Me')).toEqual({ M: 'Parent', A: 'Aunt', C: 'Cousin' });
  });

  it('drops an aunt or uncle by marriage after they separate', () => {
    expect(labels(family('G > M A', 'M > Me', 'A x Ex'), 'Me')).not.toHaveProperty('Ex');
  });
});

describe('partners and in-laws', () => {
  const couple = family(
    'PG > PM', 'PM+PD > P PSis', 'P = Me', 'PSis = PSisHusband', 'PSis > PNiece',
    'MM > Me MyBro', 'MyBro = BroWife', 'Me+P > Kid', 'Kid = KidWife', 'Kid+KidWife > Grandkid', 'Grandkid = GkHusband',
    'f: PG PM P PSis PNiece BroWife KidWife', 'm: PD MyBro PSisHusband Kid GkHusband',
  );

  it('names partners and in-laws', () => {
    expect(labels(couple, 'Me')).toMatchObject({
      P: 'Wife', PM: 'Mother-in-law', PD: 'Father-in-law', PG: 'Grandmother-in-law', PSis: 'Sister-in-law', PNiece: 'Niece',
      MyBro: 'Brother', BroWife: 'Sister-in-law', Kid: 'Son', KidWife: 'Daughter-in-law', GkHusband: 'Grandson-in-law',
    });
  });

  it("says nothing about a partner's sibling's partner", () => {
    expect(labels(couple, 'Me')).not.toHaveProperty('PSisHusband');
  });

  it('uses neutral words without a gender', () => {
    expect(labels(family('A = Me', 'B > A C', 'Me > K', 'K = L'), 'Me')).toMatchObject({ A: 'Partner', B: 'Parent-in-law', C: 'Sibling-in-law', L: 'Child-in-law' });
  });

  it('knows a former partner, but not their family', () => {
    expect(labels(family('Me x Ex', 'ExMom > Ex'), 'Me')).toEqual({ Ex: 'Former partner' });
  });
});

describe('step-family', () => {
  const blended = family(
    'M+Ex > Me', 'M = S', 'S+SEx > SBro', 'SG > S', 'G > M', 'G = G2', 'S ~full SSis', 'M x Ex', 'S x SEx',
    'f: M SG G2 SSis', 'm: S SBro Ex',
  );

  it('names step-parents, step-siblings and step-grandparents', () => {
    expect(labels(blended, 'Me')).toEqual({ M: 'Mom', Ex: 'Dad', S: 'Step-dad', SBro: 'Step-brother', SG: 'Step-grandma', G: 'Grandparent', G2: 'Step-grandma' });
  });

  it('works the other way round', () => {
    expect(labels(blended, 'S')).toMatchObject({ Me: 'Step-child', M: 'Wife', G: 'Parent-in-law', SBro: 'Son' });
    expect(labels(blended, 'SG')).toMatchObject({ Me: 'Step-grandchild', M: 'Daughter-in-law' });
    expect(labels(blended, 'G2')).toMatchObject({ M: 'Step-daughter', Me: 'Step-grandchild' });
  });

  it('keeps a parent who has separated, but not their former partners', () => {
    expect(labels(family('M+D > Me', 'M x D', 'M x Old', 'D = New', 'f: New M', 'm: D'), 'Me')).toEqual({ M: 'Mom', D: 'Dad', New: 'Step-mom' });
  });

  it('calls a step-parent who adopts simply a parent', () => {
    expect(labels(family('M+S > Me', 'M = S', 'm: S'), 'Me')).toMatchObject({ S: 'Dad' });
  });
});

describe('not guessing', () => {
  it('leaves out me, friends and unconnected people', () => {
    const mixed = family('M > Me', 'X = Y');
    expect(labels(mixed, 'Me')).toEqual({ M: 'Parent' });
  });

  it("leaves out the other parent of my child when no line says what we are", () => {
    expect(labels(family('Me+Other > Kid'), 'Me')).toEqual({ Kid: 'Child' });
  });

  it('finishes even when a file contains a loop', () => {
    expect(() => labels(family('A > B', 'B > C', 'C > A', 'C > D'), 'D')).not.toThrow();
  });

  it('prefers the closest of several connections', () => {
    // Also a half-sibling's partner, but a cousin by birth
    expect(labels(family('G > M A', 'M+D > Me', 'M+E > H', 'A > C', 'H = C'), 'Me')).toMatchObject({ C: 'Cousin' });
  });
});

describe('the example family', () => {
  const { family: example } = parseTreeFile(sample);

  it('from Maya', () => {
    expect(labels(example, 'maya')).toEqual({
      rose: 'Grandma', sam: 'Grandpa', anna: 'Mom', david: 'Step-dad', tom: 'Dad', ben: 'Uncle', priya: 'Aunt',
      leo: 'Half-brother', zoe: 'Step-sister', noah: 'Cousin',
    });
  });

  it('from Leo', () => {
    expect(labels(example, 'leo')).toEqual({
      rose: 'Grandma', sam: 'Grandpa', anna: 'Mom', david: 'Dad', ben: 'Uncle', priya: 'Aunt',
      maya: 'Half-sister', zoe: 'Sister', noah: 'Cousin',
    });
  });

  it('every label has a matching one the other way round', () => {
    const all = new Map(example.people.map((p) => [p.id, labelsFor(example, p.id)]));
    for (const a of example.people) {
      for (const b of example.people) {
        expect(all.get(a.id)!.has(b.id), `${a.name} and ${b.name}`).toBe(all.get(b.id)!.has(a.id));
      }
    }
  });
});
