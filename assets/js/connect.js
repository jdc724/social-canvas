'use strict';
// Shows the floating invitation until the visitor closes it. The choice stays in this browser.
{
  const KEY = 'social-canvas-connect-closed';
  const box = document.getElementById('connect');
  let closed = false;
  try {
    closed = localStorage.getItem(KEY) === '1';
  } catch {}

  if (box && !closed) {
    // Leave room at the end of the page so the box never covers the footer.
    const makeRoom = () => {
      const floating = getComputedStyle(box).position === 'fixed';
      document.body.style.paddingBottom = floating && !box.hidden ? `${box.offsetHeight + 32}px` : '';
    };
    box.hidden = false;
    makeRoom();
    addEventListener('resize', makeRoom);

    document.getElementById('connect-close').addEventListener('click', () => {
      box.hidden = true;
      makeRoom();
      document.getElementById('main').focus({ preventScroll: true });
      try {
        localStorage.setItem(KEY, '1');
      } catch {}
    });
  }
}
