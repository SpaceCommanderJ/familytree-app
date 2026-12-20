import type { Person } from '../model/types';
import type { Kinship } from './kinship';

/** "great-" once for each extra generation */
const greats = (count: number) => 'great-'.repeat(Math.max(0, count));
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** parent, grandparent, great-grandparent... */
function ancestorWord(generations: number, parent: string, grandparent: string): string {
  return generations === 1 ? parent : greats(generations - 2) + grandparent;
}

const DEGREES = ['', '', 'second ', 'third ', 'fourth ', 'fifth '];

function cousinWord(degree: number, removed: number): string {
  const which = DEGREES[degree] ?? `${degree}th `;
  const times = ['', ' once removed', ' twice removed'][removed] ?? ` ${removed} times removed`;
  return `${which}cousin${times}`;
}

/** The English word for a relationship. All wording lives in this file. */
export function termFor(kin: Kinship, gender: Person['gender']): string {
  const pick = (female: string, male: string, neutral: string) =>
    gender === 'female' ? female : gender === 'male' ? male : neutral;

  const word = (): string => {
    switch (kin.type) {
      case 'partner':
        return pick('wife', 'husband', 'partner');
      case 'formerPartner':
        return 'former partner';
      case 'parent':
        return (
          (kin.step ? 'step-' : '') +
          ancestorWord(
            kin.generations,
            pick('mom', 'dad', 'parent'),
            pick('grandma', 'grandpa', 'grandparent'),
          )
        );
      case 'child':
        return (
          (kin.step ? 'step-' : '') +
          ancestorWord(
            kin.generations,
            pick('daughter', 'son', 'child'),
            pick('granddaughter', 'grandson', 'grandchild'),
          )
        );
      case 'sibling': {
        const prefix = kin.kind === 'half' ? 'half-' : kin.kind === 'step' ? 'step-' : '';
        return prefix + pick('sister', 'brother', 'sibling');
      }
      case 'auntUncle': {
        const neutral = `${ancestorWord(kin.generations, 'parent', 'grandparent')}'s sibling${kin.byMarriage ? "'s partner" : ''}`;
        const great = greats(kin.generations - 1);
        return pick(`${great}aunt`, `${great}uncle`, neutral);
      }
      case 'nieceNephew': {
        const neutral = `${kin.byMarriage ? "partner's " : ''}sibling's ${ancestorWord(kin.generations, 'child', 'grandchild')}`;
        const great = greats(kin.generations - 1);
        return pick(`${great}niece`, `${great}nephew`, neutral);
      }
      case 'cousin':
        return cousinWord(kin.degree, kin.removed);
      case 'siblingInLaw':
        return pick('sister-in-law', 'brother-in-law', 'sibling-in-law');
      case 'parentInLaw':
        return `${ancestorWord(kin.generations, pick('mother', 'father', 'parent'), pick('grandmother', 'grandfather', 'grandparent'))}-in-law`;
      case 'childInLaw':
        return `${ancestorWord(kin.generations, pick('daughter', 'son', 'child'), pick('granddaughter', 'grandson', 'grandchild'))}-in-law`;
    }
  };
  return capitalize(word());
}
