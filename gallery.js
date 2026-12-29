// One full-screen viewer for every gallery on this page.
const viewer = document.createElement('dialog');
viewer.className = 'photo-viewer';
viewer.setAttribute('aria-label', 'Enlarged photograph');

const closeButton = document.createElement('button');
closeButton.type = 'button';
closeButton.setAttribute('aria-label', 'Close photograph');
closeButton.textContent = '×';
document.body.append(viewer);

let returnPosition;

function restorePage() {
  if (!returnPosition || viewer.open) return;
  const { x, y, track, left } = returnPosition;
  returnPosition = null;
  document.body.classList.remove('viewing-photo');
  document.body.style.removeProperty('--viewer-offset');
  window.scrollTo({ left: x, top: y, behavior: 'instant' });
  track.scrollLeft = left;
}

function closePhoto() {
  viewer.close();
  restorePage();
}

async function openPhoto(image) {
  if (viewer.open) return;
  const track = image.closest('.gallery-track');
  returnPosition = { x: window.scrollX, y: window.scrollY, track, left: track.scrollLeft };
  // Pin the page behind the dialog, including on mobile Safari.
  document.body.style.setProperty('--viewer-offset', -window.scrollY + 'px');
  document.body.classList.add('viewing-photo');
  // Keep the carousel photo visible while the full-size copy downloads.
  const preview = new Image();
  preview.alt = image.alt;
  preview.src = image.currentSrc || image.src;
  viewer.replaceChildren(preview, closeButton);
  viewer.showModal();

  if (!image.dataset.full) return;
  const full = new Image();
  full.alt = image.alt;
  full.src = image.dataset.full;
  try {
    await full.decode();
  } catch {
    // A failed download or decode should leave the preview in place.
    return;
  }
  // An earlier download must never replace a newly opened photo.
  if (viewer.open && preview.parentNode === viewer) preview.replaceWith(full);
}

viewer.addEventListener('click', closePhoto);
viewer.addEventListener('cancel', event => {
  event.preventDefault();
  closePhoto();
});
viewer.addEventListener('close', () => {
  // The close event can arrive after another photo has already opened.
  restorePage();
  if (!viewer.open) viewer.replaceChildren();
});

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
      copy.removeAttribute('id');
      copy.querySelectorAll('[id]').forEach(element => element.removeAttribute('id'));
      return copy;
    });
  }

  track.prepend(...copySlides());
  track.append(...copySlides());
  track.classList.add('is-looping');

  const tiles = Array.from(track.children);
  // The track is a single Tab stop. Enter enlarges the leading photograph.
  track.setAttribute('aria-keyshortcuts', 'Enter Space ArrowLeft ArrowRight');
  tiles.forEach(tile => {
    const image = tile.querySelector('img');
    const button = document.createElement('button');
    button.type = 'button';
    button.tabIndex = -1;
    button.setAttribute('aria-label', 'Enlarge ' + image.alt);
    button.setAttribute('aria-haspopup', 'dialog');
    image.replaceWith(button);
    button.append(image);
    button.addEventListener('click', event => {
      if (event.detail === 0 || !moved) openPhoto(image);
    });
  });

  const count = slides.length;
  let current = 0;
  let edges = [];
  let animation = 0;
  let drag = null;
  let moved = false;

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
    if (event.target === track && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      openPhoto(slides[current].querySelector('img'));
    }
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      move(event.key === 'ArrowLeft' ? -1 : 1);
    }
  });

  track.addEventListener('blur', () => track.classList.remove('pointer-interaction'));

  // Keep short horizontal gestures distinct from the 8px tap tolerance.
  const dragThreshold = 12;
  const touchThreshold = 16;
  track.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    cancelAnimationFrame(animation);
    track.classList.add('pointer-interaction');
    moved = false;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, left: track.scrollLeft };
    // Keep clicks on the button even when the visible tile is a loop copy.
    const target = event.target.closest('button') || track;
    target.setPointerCapture(event.pointerId);
    track.classList.add('is-dragging');
    if (event.pointerType === 'mouse') {
      event.preventDefault();
    }
  });

  track.addEventListener('pointermove', event => {
    if (!drag || drag.id !== event.pointerId) return;
    if (Math.hypot(drag.x - event.clientX, drag.y - event.clientY) > 8) moved = true;
    if (!moved) return;
    const index = count + current;
    const left = drag.left + drag.x - event.clientX;
    track.scrollLeft = Math.max(edges[index - 1], Math.min(left, edges[index + 1]));
  });

  function finishDrag(event) {
    if (!drag || drag.id !== event.pointerId) return;
    const distance = event.type === 'pointerup' ? drag.x - event.clientX : 0;
    if (event.type !== 'pointerup' || Math.abs(distance) > 8) moved = true;
    const threshold = event.pointerType === 'touch' ? touchThreshold : dragThreshold;
    const horizontal = Math.abs(distance) > Math.abs(drag.y - event.clientY);
    drag = null;
    track.classList.remove('is-dragging');
    move(horizontal && Math.abs(distance) >= threshold ? Math.sign(distance) : 0);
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
    if (Math.abs(wheelDistance) >= dragThreshold) return;
    wheelDistance += event.deltaX;
    if (Math.abs(wheelDistance) >= dragThreshold) move(Math.sign(wheelDistance));
  }, { passive: false });

  gallery.querySelector('.gallery-controls').hidden = false;
});
