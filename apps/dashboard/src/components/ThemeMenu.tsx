"use client";

import { useEffect, useState, type ComponentType, type SVGProps } from "react";
import { MonitorIcon, MoonIcon, SunIcon } from "@/components/icons";
import {
  DARK_QUERY,
  THEME_KEY,
  parseThemePref,
  resolveTheme,
  type ThemePref,
} from "@/lib/theme";

// Cadangan di memori saat localStorage diblokir, supaya pilihan bertahan selama tab terbuka.
let memoryPref: ThemePref | null = null;

function readPref(): ThemePref {
  try {
    return parseThemePref(localStorage.getItem(THEME_KEY));
  } catch {
    return memoryPref ?? "system";
  }
}

function applyTheme(pref: ThemePref) {
  const dark = resolveTheme(pref, window.matchMedia(DARK_QUERY).matches) === "dark";
  document.documentElement.classList.toggle("dark", dark);
}

// Saat pilihan "Sistem", ikut berganti kalau mode OS berubah selagi halaman terbuka.
// Dipasang di root layout supaya berlaku di semua halaman, termasuk login.
export function ThemeSync() {
  useEffect(() => {
    applyTheme(readPref());
    const media = window.matchMedia(DARK_QUERY);
    const onChange = () => {
      if (readPref() === "system") applyTheme("system");
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);
  return null;
}

// Hanya dipakai di komponen yang dirender di klien setelah interaksi (menu profil),
// jadi aman membaca localStorage saat inisialisasi.
export function useThemePref(): [ThemePref, (pref: ThemePref) => void] {
  const [pref, setPref] = useState<ThemePref>(readPref);

  const update = (next: ThemePref) => {
    setPref(next);
    memoryPref = next;
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // localStorage diblokir: pilihan hanya berlaku sampai halaman ditutup.
    }
    applyTheme(next);
  };

  return [pref, update];
}

const OPTIONS: { value: ThemePref; label: string; icon: ComponentType<SVGProps<SVGSVGElement>> }[] = [
  { value: "light", label: "Terang", icon: SunIcon },
  { value: "dark", label: "Gelap", icon: MoonIcon },
  { value: "system", label: "Sistem", icon: MonitorIcon },
];

export function ThemeMenu() {
  const [pref, setPref] = useThemePref();

  return (
    <div className="px-3 py-2">
      <p id="theme-menu-label" className="pb-1.5 text-xs font-medium text-muted">
        Tampilan
      </p>
      <div
        role="group"
        aria-labelledby="theme-menu-label"
        className="grid grid-cols-3 gap-1 rounded-lg bg-surface-muted p-1"
      >
        {OPTIONS.map(({ value, label, icon: OptionIcon }) => {
          const checked = pref === value;
          return (
            <button
              key={value}
              type="button"
              role="menuitemradio"
              aria-checked={checked}
              onClick={() => setPref(value)}
              className={`flex flex-col items-center gap-0.5 rounded-md px-1 py-1.5 text-xs font-medium transition ${
                checked
                  ? "bg-surface text-fg shadow-sm"
                  : "text-muted hover:text-fg"
              }`}
            >
              <OptionIcon className="h-4 w-4" />
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
