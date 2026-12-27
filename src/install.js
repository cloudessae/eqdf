import { useSyncExternalStore } from 'react';

// Browsers that can install the site announce it once, often before the page is drawn, so it is kept here
let offer = null;
const listeners = new Set();
const setOffer = (event) => { offer = event; listeners.forEach((tell) => tell()); };

window.addEventListener('beforeinstallprompt', (event) => { event.preventDefault(); setOffer(event); });
window.addEventListener('appinstalled', () => setOffer(null));

const subscribe = (tell) => { listeners.add(tell); return () => listeners.delete(tell); };

// Gives a function that opens the browser's install window, or null where it is not on offer
export const useInstall = () => {
  const current = useSyncExternalStore(subscribe, () => offer);
  return current && (() => { setOffer(null); current.prompt(); }); // Each offer can be used only once
};
