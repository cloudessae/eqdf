// The colours of each theme are in index.css
export const THEMES = [['light', 'Light'], ['dark', 'Dark'], ['blue', 'Ocean Blue'], ['green', 'Green'], ['purple', 'Purple'], ['midnight', 'Midnight']];

export const savedTheme = () => {
  const saved = localStorage.getItem('eqdf-theme');
  return THEMES.some(([id]) => id === saved) ? saved : 'light';
};
