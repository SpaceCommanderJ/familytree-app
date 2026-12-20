import { describe, expect, it } from 'vitest';
import { emptyHistory, record as recordStep, redo, redoStatus, undo, undoStatus, type History } from './history';

const record = <T>(history: History<T>, version: T, typingKey: string | null, now: number, view = 0) =>
  recordStep(history, { version, what: `replace ${version}`, view }, typingKey, now);
const versions = <T>({ past }: History<T>) => past.map((step) => step.version);

describe('history', () => {
  it('goes back and forward through steps', () => {
    let history = record(emptyHistory<string>(), 'a', null, 0);
    history = record(history, 'b', null, 1);

    const first = undo(history, 'c')!;
    expect(first.current).toBe('b');
    expect(first.what).toBe('replace b');
    const second = undo(first.history, first.current)!;
    expect(second.current).toBe('a');
    expect(undo(second.history, second.current)).toBeNull();

    const forward = redo(second.history, second.current)!;
    expect(forward.current).toBe('b');
    expect(forward.what).toBe('replace a');
    expect(redo(forward.history, forward.current)!.current).toBe('c');
  });

  it('forgets undone steps after a new change', () => {
    const { history, current } = undo(record(emptyHistory<string>(), 'a', null, 0), 'b')!;
    expect(redo(record(history, current, null, 1), 'c')).toBeNull();
  });

  it('treats a burst of typing in one box as one step', () => {
    let history = record(emptyHistory<string>(), '', 'name', 0);
    history = record(history, 'M', 'name', 200);
    history = record(history, 'Ma', 'name', 400);
    expect(versions(history)).toEqual(['']);
    expect(undo(history, 'May')!.what).toBe('replace '); // the description of the first letter
  });

  it('starts a new step after a pause, in another box, or after an undo', () => {
    const typed = record(emptyHistory<string>(), 'a', 'name', 0);
    expect(versions(record(typed, 'b', 'name', 5000))).toEqual(['a', 'b']);
    expect(versions(record(typed, 'b', 'town', 100))).toEqual(['a', 'b']);
    expect(versions(record(typed, 'b', null, 100))).toEqual(['a', 'b']);

    const twoSteps = record(typed, 'b', 'town', 100);
    const undone = undo(twoSteps, 'c')!;
    expect(versions(record(undone.history, undone.current, 'town', 200))).toEqual(['a', 'b']);
  });

  it('keeps only the most recent 100 steps', () => {
    let history = emptyHistory<number>();
    for (let i = 0; i < 150; i++) history = record(history, i, null, i);
    expect(history.past).toHaveLength(100);
    expect(history.past[0]!.version).toBe(50);
  });

  it('starts a new step when the view changes in the middle of typing', () => {
    const typed = record(emptyHistory<string>(), 'a', 'name', 0, 1);
    expect(versions(record(typed, 'b', 'name', 100, 2))).toEqual(['a', 'b']);
  });

  it('only reaches steps from the current view, unless everyone is visible', () => {
    const before = record(emptyHistory<string>(), 'a', null, 0, 1);
    expect([undoStatus(before, 1), undoStatus(before, 2), undoStatus(before, null)]).toEqual(['ready', 'blocked', 'ready']);
    expect([redoStatus(before, 1), redoStatus(before, null)]).toEqual(['none', 'none']);

    const during = undo(record(before, 'b', null, 1, 2), 'c')!.history;
    expect([undoStatus(during, 2), redoStatus(during, 2)]).toEqual(['blocked', 'ready']);
    expect([undoStatus(during, 3), redoStatus(during, 3)]).toEqual(['blocked', 'blocked']);
    expect(undoStatus(redo(during, 'b')!.history, 2)).toBe('ready');
  });

  it('still knows which view a step belongs to when the oldest steps are dropped', () => {
    let history = emptyHistory<number>();
    for (let i = 0; i < 100; i++) history = record(history, i, null, i, 1);
    for (let i = 100; i < 103; i++) history = record(history, i, null, i, 2);
    let current = 103;
    let undone = 0;
    while (undoStatus(history, 2) === 'ready') {
      ({ history, current } = undo(history, current)!);
      undone++;
    }
    expect([undone, current]).toEqual([3, 100]);
  });
});
