// Pilihan tampilan (tema) dan sidebar, disimpan di localStorage.

export type ThemePref = "light" | "dark" | "system";
export type SidebarPref = "expanded" | "collapsed";

export const THEME_KEY = "wawa-theme";
export const SIDEBAR_KEY = "wawa-sidebar";
export const DARK_QUERY = "(prefers-color-scheme: dark)";

export function parseThemePref(raw: string | null | undefined): ThemePref {
  return raw === "light" || raw === "dark" || raw === "system" ? raw : "system";
}

export function parseSidebarPref(raw: string | null | undefined): SidebarPref {
  return raw === "collapsed" ? "collapsed" : "expanded";
}

export function resolveTheme(pref: ThemePref, systemDark: boolean): "light" | "dark" {
  if (pref === "system") return systemDark ? "dark" : "light";
  return pref;
}

// Dijalankan di <head> sebelum halaman dilukis, supaya tidak ada kedipan putih
// atau sidebar yang "meloncat". Tidak boleh melempar (localStorage bisa diblokir).
export const BOOT_SCRIPT = `(function(){try{var d=document.documentElement,t=null,s=null;try{t=localStorage.getItem(${JSON.stringify(
  THEME_KEY,
)});s=localStorage.getItem(${JSON.stringify(
  SIDEBAR_KEY,
)})}catch(e){}if(t!=="light"&&t!=="dark")t="system";var dark=t==="dark"||(t==="system"&&matchMedia(${JSON.stringify(
  DARK_QUERY,
)}).matches);if(dark)d.classList.add("dark");if(s==="collapsed")d.dataset.sidebar="collapsed"}catch(e){}})();`;
