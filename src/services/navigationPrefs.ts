import { useEffect, useState } from 'react';

export type NavLayoutMode = 'topbar' | 'sidebar';

const NAV_LAYOUT_STORAGE_KEY = 'erp_nav_layout_mode_v1';
const NAV_LAYOUT_EVENT = 'erp-nav-layout-change';

export function getNavLayoutMode(): NavLayoutMode {
  try {
    const saved = localStorage.getItem(NAV_LAYOUT_STORAGE_KEY);
    if (saved === 'sidebar' || saved === 'topbar') return saved;
  } catch {}
  return 'topbar';
}

export function setNavLayoutMode(mode: NavLayoutMode): void {
  try {
    localStorage.setItem(NAV_LAYOUT_STORAGE_KEY, mode);
  } catch {}
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<NavLayoutMode>(NAV_LAYOUT_EVENT, { detail: mode }));
  }
}

export function useNavLayoutMode(): [NavLayoutMode, (mode: NavLayoutMode) => void] {
  const [mode, setModeState] = useState<NavLayoutMode>(() => getNavLayoutMode());

  useEffect(() => {
    const handler = (e: Event) => {
      const custom = e as CustomEvent<NavLayoutMode>;
      if (custom.detail === 'topbar' || custom.detail === 'sidebar') {
        setModeState(custom.detail);
      } else {
        setModeState(getNavLayoutMode());
      }
    };
    window.addEventListener(NAV_LAYOUT_EVENT, handler);
    return () => window.removeEventListener(NAV_LAYOUT_EVENT, handler);
  }, []);

  const updateMode = (next: NavLayoutMode) => {
    setNavLayoutMode(next);
    setModeState(next);
  };

  return [mode, updateMode];
}
