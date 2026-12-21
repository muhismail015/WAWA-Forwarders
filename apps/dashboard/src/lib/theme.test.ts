import { describe, expect, test } from "bun:test";
import {
  BOOT_SCRIPT,
  parseSidebarPref,
  parseThemePref,
  resolveTheme,
} from "./theme";

describe("parseThemePref", () => {
  test("nilai sah dipakai apa adanya", () => {
    expect(parseThemePref("light")).toBe("light");
    expect(parseThemePref("dark")).toBe("dark");
    expect(parseThemePref("system")).toBe("system");
  });
  test("kosong atau tidak dikenal → system", () => {
    expect(parseThemePref(null)).toBe("system");
    expect(parseThemePref(undefined)).toBe("system");
    expect(parseThemePref("")).toBe("system");
    expect(parseThemePref("blue")).toBe("system");
  });
});

describe("parseSidebarPref", () => {
  test("collapsed dipakai, lainnya expanded", () => {
    expect(parseSidebarPref("collapsed")).toBe("collapsed");
    expect(parseSidebarPref("expanded")).toBe("expanded");
    expect(parseSidebarPref(null)).toBe("expanded");
    expect(parseSidebarPref("x")).toBe("expanded");
  });
});

describe("resolveTheme", () => {
  test("system mengikuti setelan OS, pilihan manual menang", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });
});

function runBoot(opts: {
  store?: Record<string, string>;
  systemDark?: boolean;
  storageThrows?: boolean;
}) {
  const classes = new Set<string>();
  const dataset: Record<string, string> = {};
  const document = {
    documentElement: {
      classList: {
        add: (c: string) => classes.add(c),
        remove: (c: string) => classes.delete(c),
      },
      dataset,
    },
  };
  const localStorage = {
    getItem: (k: string) => {
      if (opts.storageThrows) throw new Error("SecurityError");
      return opts.store?.[k] ?? null;
    },
  };
  const matchMedia = () => ({ matches: opts.systemDark ?? false });
  new Function("document", "localStorage", "matchMedia", BOOT_SCRIPT)(
    document,
    localStorage,
    matchMedia,
  );
  return { classes, dataset };
}

describe("BOOT_SCRIPT", () => {
  test("pilihan gelap tersimpan → kelas dark", () => {
    expect(runBoot({ store: { "wawa-theme": "dark" } }).classes.has("dark")).toBe(true);
  });
  test("system + OS gelap → kelas dark; OS terang → tidak", () => {
    expect(runBoot({ systemDark: true }).classes.has("dark")).toBe(true);
    expect(runBoot({ systemDark: false }).classes.has("dark")).toBe(false);
  });
  test("pilihan terang menang atas OS gelap", () => {
    const r = runBoot({ store: { "wawa-theme": "light" }, systemDark: true });
    expect(r.classes.has("dark")).toBe(false);
  });
  test("sidebar diciutkan → data-sidebar=collapsed", () => {
    const r = runBoot({ store: { "wawa-sidebar": "collapsed" } });
    expect(r.dataset.sidebar).toBe("collapsed");
  });
  test("localStorage diblokir → tidak melempar, pakai bawaan", () => {
    const r = runBoot({ storageThrows: true });
    expect(r.classes.has("dark")).toBe(false);
    expect(r.dataset.sidebar).toBeUndefined();
  });
});
