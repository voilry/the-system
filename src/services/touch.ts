/**
 * THE SYSTEM — touch.
 *
 * design.md 11.4 — "The dock ... fades to 30% after 3 seconds of no touch
 * and returns on touch."
 *
 * The dock is not the only thing the user touches: the Core, the quests,
 * the buttons. A dock that only comes back when the dock itself is touched
 * stays at 30% while the user is working, which is the opposite of what
 * the design asks for.
 *
 * The screen reports every touch here, and the dock listens. It is a
 * handful of listeners and one message: the app does not need an event
 * system for it.
 */

type Listener = () => void;

const listeners = new Set<Listener>();

/** A touch happened somewhere in the app. */
export function notifyTouch(): void {
  for (const listener of [...listeners]) {
    try {
      listener();
    } catch {
      // One listener that throws must not silence the others. The touch
      // still happened, and the dock still has to hear it.
    }
  }
}

/**
 * Listen for touches.
 *
 * The function that is given back takes the listener away again.
 */
export function onTouch(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
