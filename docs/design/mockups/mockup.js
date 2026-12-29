// MOCKUP ONLY. Press T to switch theme, or open a file with ?theme=light or ?theme=dark.
const root = document.documentElement;
const wanted = new URLSearchParams(location.search).get('theme');
if (wanted) root.dataset.theme = wanted;
addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() !== 't' || e.target.matches('input, textarea')) return;
  root.dataset.theme = root.dataset.theme === 'light' ? 'dark' : 'light';
});
