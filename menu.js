// The header is shared across the four pages. No other scripts are needed.
(() => {
  const toggle = document.querySelector('.menu-toggle');
  const navigation = document.querySelector('#navigation');

  // Leave the links visible if a page is missing either menu element.
  if (!toggle || !navigation) {
    return;
  }

  // Keep this width in sync with the mobile section in style.css.
  const mobileLayout = window.matchMedia('(max-width: 640px)');

  function setMenuOpen(open) {
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    navigation.classList.toggle('is-open', open);
  }

  // Open or close the menu using the hamburger button.
  toggle.addEventListener('click', () => {
    const isOpen = toggle.getAttribute('aria-expanded') === 'true';
    setMenuOpen(!isOpen);
  });

  // Escape closes the menu and returns focus to its button.
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
      setMenuOpen(false);
      toggle.focus();
    }
  });

  // Close the menu if the visitor clicks elsewhere.
  document.addEventListener('click', event => {
    if (!toggle.contains(event.target) && !navigation.contains(event.target)) {
      setMenuOpen(false);
    }
  });

  // Reset on a layout change without leaving focus inside hidden links.
  mobileLayout.addEventListener('change', event => {
    const focusWillBeHidden = event.matches && navigation.contains(document.activeElement);
    setMenuOpen(false);

    if (focusWillBeHidden) {
      toggle.focus();
    }
  });

  // Hide mobile links only after all menu controls have been set up.
  setMenuOpen(false);
  document.documentElement.classList.add('menu-ready');
})();
