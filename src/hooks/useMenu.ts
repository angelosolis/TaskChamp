import { useCallback, useRef, useState } from 'react';

/**
 * Paper's <Menu> animates closed over ~250ms, so a reopen fired inside that
 * window is dropped.
 */
const REOPEN_GUARD_MS = 250;

/**
 * Open/close state for a react-native-paper <Menu>.
 *
 * While a Menu is open it covers the screen with a transparent backdrop, so a
 * second tap on the anchor is caught by the backdrop (firing onDismiss) rather
 * than by the anchor itself. On Android the anchor's onPress can still fire for
 * that same tap, and the two land in one commit: onDismiss sets visible=false,
 * then the anchor sets it back to true. The menu has already animated closed at
 * that point, so it stays invisible while `visible` says otherwise -- and every
 * later tap just hits the invisible backdrop. That is the "press it twice and
 * it stops working" failure.
 *
 * Recording when the menu last closed and ignoring reopens inside the animation
 * window keeps the flag in step with what is actually on screen.
 */
export function useMenu(initiallyVisible = false) {
  const [visible, setVisible] = useState(initiallyVisible);
  const closedAt = useRef(0);

  const close = useCallback(() => {
    closedAt.current = Date.now();
    setVisible(false);
  }, []);

  const open = useCallback(() => {
    if (Date.now() - closedAt.current < REOPEN_GUARD_MS) return;
    setVisible(true);
  }, []);

  return { visible, open, close };
}
