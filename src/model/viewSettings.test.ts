import { describe, expect, it } from 'vitest';
import { DEFAULT_VIEW, viewFromText } from './viewSettings';

describe('viewFromText', () => {
  it('starts with both labels on', () => {
    expect(viewFromText(null)).toEqual(DEFAULT_VIEW);
    expect(DEFAULT_VIEW).toMatchObject({ showNames: true, showCallNames: true });
  });

  it('reads back what was saved', () => {
    const view = { ...DEFAULT_VIEW, showNames: false, showCallNames: false, colorBy: 'group' as const, lineStyle: 'arrows' as const, snap: false };
    expect(viewFromText(JSON.stringify(view))).toEqual(view);
  });

  it('reads settings from before there were line styles', () => {
    const { lineStyle: _new, ...old } = { ...DEFAULT_VIEW, colorBy: 'gender' as const, snap: false };
    expect(viewFromText(JSON.stringify(old))).toEqual({ ...old, lineStyle: 'tree' });
    expect(viewFromText('{"lineStyle":"wiggly"}')).toEqual(DEFAULT_VIEW);
  });

  it('replaces only the damaged parts', () => {
    expect(viewFromText('{"showNames":false,"showCallNames":"maybe","colorBy":"mood","extra":1}')).toEqual({ ...DEFAULT_VIEW, showNames: false });
    for (const text of ['', 'oops', '[]', '5', 'null']) expect(viewFromText(text)).toEqual(DEFAULT_VIEW);
  });
});
