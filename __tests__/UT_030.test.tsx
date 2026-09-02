/**
 * UT-030: useMenu — a menu survives repeated taps on its anchor
 *
 * Reproduces the "press it twice and it stops working" report: while a Paper
 * <Menu> is open its backdrop swallows the tap, firing onDismiss, and on
 * Android the anchor's onPress fires for that same tap. Both land in one
 * commit. With a plain useState toggle that leaves visible=true on a menu that
 * has already animated closed, and it never recovers.
 */
import { act } from 'react';
import { renderHook } from '@testing-library/react-native';

import { useMenu } from '../src/hooks/useMenu';

describe('UT-030: useMenu keeps a Paper menu tappable', () => {
  let now = 1_000_000;

  beforeEach(() => {
    now = 1_000_000;
    jest.spyOn(Date, 'now').mockImplementation(() => now);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('Step 1: starts closed', () => {
    const { result } = renderHook(() => useMenu());
    expect(result.current.visible).toBe(false);
  });

  test('Step 2: first tap on the anchor opens it', () => {
    const { result } = renderHook(() => useMenu());
    act(() => result.current.open());
    expect(result.current.visible).toBe(true);
  });

  test('Step 3: backdrop dismiss closes it', () => {
    const { result } = renderHook(() => useMenu());
    act(() => result.current.open());
    act(() => result.current.close());
    expect(result.current.visible).toBe(false);
  });

  test('Step 4: dismiss + anchor press in the same commit leaves it closed', () => {
    const { result } = renderHook(() => useMenu());
    act(() => result.current.open());

    // The second tap: backdrop dismisses, then the anchor's onPress fires for
    // the same touch. Without the guard this ends on visible=true over a menu
    // that has already animated away -- the permanently dead state.
    act(() => {
      result.current.close();
      result.current.open();
    });

    expect(result.current.visible).toBe(false);
  });

  test('Step 5: a third tap after the close animation reopens it', () => {
    const { result } = renderHook(() => useMenu());
    act(() => result.current.open());
    act(() => {
      result.current.close();
      result.current.open();
    });

    now += 300; // past the close animation window
    act(() => result.current.open());

    expect(result.current.visible).toBe(true);
  });

  test('Step 6: repeated tapping never wedges it shut', () => {
    const { result } = renderHook(() => useMenu());

    for (let tap = 0; tap < 5; tap++) {
      now += 300;
      act(() => {
        if (result.current.visible) {
          result.current.close();
          result.current.open(); // suppressed by the guard
        } else {
          result.current.open();
        }
      });
      expect(result.current.visible).toBe(tap % 2 === 0);
    }
  });
});
