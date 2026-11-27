// Restore the appearance before the page renders to avoid a light-theme flash.
(() => {
  let theme = 'light'; let pigIcons = 'on';
  try { if (localStorage.getItem('koodu-theme') === 'dark') theme = 'dark'; if (localStorage.getItem('koodu-pig-icons') === 'off') pigIcons = 'off'; } catch { /* Storage may be disabled. */ }
  document.documentElement.dataset.theme = theme;
  document.documentElement.dataset.pigIcons = pigIcons;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#111814' : '#345C48');
})();
