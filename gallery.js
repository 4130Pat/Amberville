// The HTML contains one set of photographs. Copies on either side allow looping.
document.querySelectorAll('[data-gallery]').forEach(gallery => {
  const track = gallery.querySelector('.gallery-track');
  const slides = Array.from(track.children);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (slides.length < 2) return;

  function copySlides() {
    return slides.map(slide => {
      const copy = slide.cloneNode(true);
      copy.setAttribute('aria-hidden', 'true');
      copy.setAttribute('inert', '');
      copy.removeAttribute('id');
      copy.querySelectorAll('[id]').forEach(element => element.removeAttribute('id'));
      return copy;
    });
  }

  track.prepend(...copySlides());
  track.append(...copySlides());
  track.classList.add('is-looping');

  const tiles = Array.from(track.children);
  const count = slides.length;
  let current = 0;
  let edges = [];
  let animation = 0;
  let drag = null;

  // Anchor the current photo in the middle set, including after a resize.
  // Measure each edge separately so portrait and landscape photos can mix.
  function align() {
    cancelAnimationFrame(animation);
    const start = tiles[0].getBoundingClientRect().left;
    edges = tiles.map(tile => tile.getBoundingClientRect().left - start);
    track.scrollLeft = edges[count + current];
  }

  const observer = new ResizeObserver(align);
  observer.observe(track);
  slides.forEach(slide => observer.observe(slide));
  align();

  // Commit the destination on release so a second quick swipe starts there.
  // When looping, keep the same visible offset from the matching original.
  function move(direction) {
    cancelAnimationFrame(animation);
    const remaining = edges[count + current + direction] - track.scrollLeft;
    current = (current + direction + count) % count;
    const to = edges[count + current];
    const from = to - remaining;
    const start = performance.now();

    function frame(now) {
      const elapsed = Math.max(0, now - start);
      const progress = reducedMotion.matches ? 1 : Math.min(elapsed / 260, 1);
      if (progress === 1 || Math.abs(remaining) < 1) {
        track.scrollLeft = to;
        return;
      }

      const eased = 1 - (1 - progress) ** 3;
      track.scrollLeft = from + remaining * eased;
      animation = requestAnimationFrame(frame);
    }

    frame(start);
  }

  gallery.querySelector('[data-previous]').addEventListener('click', () => move(-1));
  gallery.querySelector('[data-next]').addEventListener('click', () => move(1));
  track.addEventListener('keydown', event => {
    track.classList.remove('pointer-interaction');
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      move(event.key === 'ArrowLeft' ? -1 : 1);
    }
  });

  track.addEventListener('blur', () => track.classList.remove('pointer-interaction'));

  // One drag or swipe can reveal one neighbour, regardless of flick speed.
  track.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    cancelAnimationFrame(animation);
    track.classList.add('pointer-interaction');
    drag = { id: event.pointerId, x: event.clientX, left: track.scrollLeft };
    track.setPointerCapture(event.pointerId);
    track.classList.add('is-dragging');
    if (event.pointerType === 'mouse') {
      event.preventDefault();
    }
  });

  track.addEventListener('pointermove', event => {
    if (!drag || drag.id !== event.pointerId) return;
    const index = count + current;
    const left = drag.left + drag.x - event.clientX;
    track.scrollLeft = Math.max(edges[index - 1], Math.min(left, edges[index + 1]));
  });

  function finishDrag(event) {
    if (!drag || drag.id !== event.pointerId) return;
    const distance = event.type === 'pointerup' ? drag.x - event.clientX : 0;
    drag = null;
    track.classList.remove('is-dragging');
    move(Math.abs(distance) >= 32 ? Math.sign(distance) : 0);
  }

  track.addEventListener('pointerup', finishDrag);
  track.addEventListener('pointercancel', finishDrag);
  track.addEventListener('lostpointercapture', finishDrag);
  track.addEventListener('dragstart', event => event.preventDefault());

  // A trackpad swipe produces a stream of wheel events, including momentum.
  // Count it once and leave vertical scrolling and pinch zoom to the browser.
  let wheelDistance = 0;
  let wheelTimer;
  track.addEventListener('wheel', event => {
    if (event.ctrlKey || drag || Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
    event.preventDefault();
    clearTimeout(wheelTimer);
    wheelTimer = setTimeout(() => { wheelDistance = 0; }, 160);
    if (Math.abs(wheelDistance) >= 32) return;
    wheelDistance += event.deltaX;
    if (Math.abs(wheelDistance) >= 32) move(Math.sign(wheelDistance));
  }, { passive: false });

  gallery.querySelector('.gallery-controls').hidden = false;
});
