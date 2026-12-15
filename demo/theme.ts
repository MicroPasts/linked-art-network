const root = document.documentElement;
const toggle = document.getElementById('btn-theme') as HTMLButtonElement;
const explorer = document.querySelector('linked-art-network');
const prefersDark = window.matchMedia('(prefers-color-scheme: dark)');

function setTheme(theme: 'light' | 'dark') {
  root.dataset.theme = theme;
  explorer?.setAttribute('theme', theme);
  toggle.setAttribute('aria-label', `Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`);
}

setTheme(prefersDark.matches ? 'dark' : 'light');
toggle.addEventListener('click', () => {
  setTheme(root.dataset.theme === 'dark' ? 'light' : 'dark');
});
