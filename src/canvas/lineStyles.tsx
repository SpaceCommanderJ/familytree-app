import type { NewRelationship } from '../model/relationships';
import type { LineStyle } from '../model/viewSettings';
import { useViewStore } from '../store/viewStore';

interface LineLook {
  label: string;
  color: string;
  /** SVG dash pattern. Unset means solid. */
  dash?: string;
}

const PARENT = '#55695f';
const PARTNER = '#b0566e';
const SIBLING = '#4a76a8';
/** The "Family tree" style tells lines apart by shape and dash only. */
export const TREE_COLOR = PARENT;
const DASHED = '12 10';
const DOTTED = '0.1 10'; // round line ends turn these into dots

/** One entry per line in the legend. Types differ by color and shape, and kinds by dash. */
export const LINE_STYLES = {
  parent: { label: 'Parent to child', color: PARENT },
  partner: { label: 'Partners', color: PARTNER },
  separated: { label: 'Used to be partners', color: PARTNER, dash: DASHED },
  full: { label: 'Siblings', color: SIBLING },
  half: { label: 'Half-siblings', color: SIBLING, dash: DASHED },
  step: { label: 'Step-siblings', color: SIBLING, dash: DOTTED },
} satisfies Record<string, LineLook>;

export type LineKey = keyof typeof LINE_STYLES;

export function lineKeyOf(rel: NewRelationship): LineKey {
  if (rel.type === 'parent') return 'parent';
  if (rel.type === 'partner') return rel.status === 'current' ? 'partner' : 'separated';
  return rel.kind;
}

/** SVG stroke settings shared by the canvas, the legend and the picker. */
export function strokeFor(key: LineKey, style: LineStyle = 'arrows') {
  const { color, dash }: LineLook = LINE_STYLES[key];
  const stroke = style === 'tree' ? TREE_COLOR : color;
  return { stroke, strokeWidth: 5, strokeDasharray: dash, strokeLinecap: 'round', fill: 'none' } as const;
}

/**
 * A small drawing of a line in the chosen style. As arrows, parents have an arrow, partners are straight and siblings
 * are curved. In a family tree, children hang from a bar, partners are joined from below and siblings from above.
 */
export function LineSample({ line }: { line: LineKey }) {
  const style = useViewStore((view) => view.lineStyle);
  const isSibling = line === 'full' || line === 'half' || line === 'step';
  if (style === 'tree') {
    const bracket = isSibling ? 'M 6 20 V 10 Q 6 4 12 4 H 52 Q 58 4 58 10 V 20' : 'M 6 4 V 14 Q 6 20 12 20 H 52 Q 58 20 58 14 V 4';
    return (
      <svg className="line-sample" width="64" height="24" viewBox="0 0 64 24" aria-hidden="true">
        <path d={line === 'parent' ? 'M 8 4 H 56 M 32 4 V 21' : bracket} {...strokeFor(line, style)} />
      </svg>
    );
  }
  return (
    <svg className="line-sample" width="64" height="24" viewBox="0 0 64 24" aria-hidden="true">
      <path d={isSibling ? 'M 4 18 Q 32 -2 60 18' : `M 4 12 H ${line === 'parent' ? 48 : 60}`} {...strokeFor(line)} />
      {line === 'parent' && <path d="M 46 3 L 62 12 L 46 21 Z" fill={LINE_STYLES.parent.color} />}
    </svg>
  );
}
