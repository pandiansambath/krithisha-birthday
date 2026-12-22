// The page-turn curtain (App.goto): it fades in, the next page mounts behind it, then it lifts.
// Building a 3D scene keeps a phone busy for a second or two, and while it's busy the curtain can't move: it would
// freeze on a plain dark screen ("is it loading?"). So 3D pages wait for the curtain to lift (afterCurtain), show a
// small CSS animation meanwhile (it keeps moving on its own even while the phone is busy), then build and fade in.

let open = true;
const waiters = new Set<() => void>();

/** App: a page turn has started. */
export function curtainClosing() {
  open = false;
}

/** App: the curtain has fully lifted off the new page. */
export function curtainOpened() {
  open = true;
  const list = [...waiters];
  waiters.clear();
  list.forEach((f) => f());
}

/**
 * Run fn once the curtain has fully lifted (on the next frames if no page turn is running, e.g. a deep link).
 * Returns a cancel function for an effect's cleanup.
 */
export function afterCurtain(fn: () => void): () => void {
  let done = false;
  let raf = 0;
  const run = () => {
    if (done) return;
    // two frames: the page as it is now (with its little animation) is on screen before the heavy work starts
    raf = requestAnimationFrame(() => {
      raf = requestAnimationFrame(() => {
        if (done) return;
        done = true;
        fn();
      });
    });
  };
  if (open) run();
  else waiters.add(run);
  return () => {
    done = true;
    cancelAnimationFrame(raf);
    waiters.delete(run);
  };
}
