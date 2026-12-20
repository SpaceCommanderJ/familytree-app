/** What the bubble colors mean. 'different' means nothing: it only tells people apart. */
export const COLOR_CHOICES = ['different', 'gender', 'group', 'generation'] as const;
export type ColorBy = (typeof COLOR_CHOICES)[number];

/** How relationships are drawn: as brackets like in a printed family tree, or as a line or arrow for each. */
export const LINE_STYLE_CHOICES = ['tree', 'arrows'] as const;
export type LineStyle = (typeof LINE_STYLE_CHOICES)[number];

/** How the tree is drawn. Remembered in the browser, and never part of the tree file. */
export interface ViewSettings {
  showNames: boolean;
  /** The "What do you call them?" text. */
  showCallNames: boolean;
  colorBy: ColorBy;
  lineStyle: LineStyle;
  /** Whether people snap into line with each other while they are dragged. */
  snap: boolean;
}

export const DEFAULT_VIEW: ViewSettings = {
  showNames: true,
  showCallNames: true,
  colorBy: 'different',
  lineStyle: 'tree',
  snap: true,
};

/** Reads remembered settings. Anything missing or damaged goes back to its default. */
export function viewFromText(text: string | null): ViewSettings {
  let saved: unknown = null;
  try {
    saved = JSON.parse(text ?? 'null');
  } catch {
    // Not worth bothering anyone about.
  }
  const found = (typeof saved === 'object' && saved !== null ? saved : {}) as Record<string, unknown>;
  const onOff = (key: 'showNames' | 'showCallNames' | 'snap') => {
    const value = found[key];
    return typeof value === 'boolean' ? value : DEFAULT_VIEW[key];
  };
  return {
    showNames: onOff('showNames'),
    showCallNames: onOff('showCallNames'),
    colorBy: COLOR_CHOICES.find((choice) => choice === found.colorBy) ?? DEFAULT_VIEW.colorBy,
    lineStyle: LINE_STYLE_CHOICES.find((choice) => choice === found.lineStyle) ?? DEFAULT_VIEW.lineStyle,
    snap: onOff('snap'),
  };
}
