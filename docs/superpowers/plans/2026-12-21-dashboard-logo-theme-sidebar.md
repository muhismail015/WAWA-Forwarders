# P17 Logo, mode terang/gelap, sidebar diciutkan — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dashboard memakai logo dua gelembung, punya mode Terang/Gelap/Ikuti sistem tanpa kedipan, dan sidebar desktop bisa diciutkan dengan animasi.

**Architecture:** Warna netral jadi token semantik (variabel CSS di `globals.css`, ditukar di bawah `.dark`, dipetakan ke utilitas Tailwind 4 lewat `@theme inline`). Logika pilihan tema & sidebar murni di `src/lib/theme.ts` (dites `bun test`), dipakai oleh skrip `<head>` (anti-kedip) dan hook React. Logo = komponen SVG inline.

**Tech Stack:** Next 16 (app router), React 19, Tailwind 4, bun test.

**Spec:** `apps/dashboard/design.md` §7 (P17). Contoh visual: https://claude.ai/artifact/8yLvm7MoiJicQGecZ7qiBj

## Global Constraints

- Bahasa UI/komentar: Indonesia. Tidak ada dependency baru.
- Kontras teks ≥ 4.5:1 di kedua mode. Token & nilai persis dari design.md §7.B (termasuk `muted` terang `#5b6676`, `accent` terang `emerald-700` + putih, gelap `emerald-400` + `#022c22`).
- Kunci `localStorage`: `wawa-theme` (`"light" | "dark" | "system"`), `wawa-sidebar` (`"expanded" | "collapsed"`). Nilai lain/tak terbaca = bawaan (`system`, `expanded`).
- Sidebar tetap gelap di kedua mode; HP (< `md`) tetap laci, tanpa tombol ciutkan.
- Lebar sidebar 256 px ↔ 72 px, 200 ms ease-out; `motion-reduce` tanpa animasi.
- Tagline: landscape "Part of WAWA-Forwarder" 11 px di sidebar; portrait 10 px di login; header HP tanpa tagline.
- Tanpa ikon telepon-dalam-gelembung WhatsApp.

## Review Focus

1. `localStorage` diblokir (mode privat / iframe) → skrip `<head>` dan hook tidak boleh melempar; pakai bawaan. (Task 1 test)
2. "Ikuti sistem" lalu OS berganti mode saat halaman terbuka → halaman ikut berganti tanpa reload. (Task 4, cek manual)
3. Sidebar diciutkan lalu reload → tidak ada loncatan lebar 256→72 saat hidrasi. (Task 1 test skrip memasang atribut; Task 6 CSS membaca atribut)
4. Menu diciutkan dipakai dengan keyboard → nama menu tetap terbaca (tooltip saat fokus, `aria-label` pada link). (Task 6)
5. Teks berwarna (hijau/merah/kuning di badge, toast, error) di mode gelap tetap terbaca. (Task 5)

---

### Task 1: Logika tema & sidebar + skrip anti-kedip

**Files:**
- Create: `apps/dashboard/src/lib/theme.ts`
- Test: `apps/dashboard/src/lib/theme.test.ts`

**Interfaces — Produces:**
- `type ThemePref = "light" | "dark" | "system"`, `type SidebarPref = "expanded" | "collapsed"`
- `THEME_KEY = "wawa-theme"`, `SIDEBAR_KEY = "wawa-sidebar"`
- `parseThemePref(raw: string | null | undefined): ThemePref`
- `parseSidebarPref(raw: string | null | undefined): SidebarPref`
- `resolveTheme(pref: ThemePref, systemDark: boolean): "light" | "dark"`
- `BOOT_SCRIPT: string` — JS sebaris untuk `<head>`: baca kedua kunci (try/catch), pasang `class="dark"` di `<html>` bila efektif gelap, `data-sidebar="collapsed"` bila diciutkan. Tidak pernah melempar.

- [ ] **Step 1: Tes gagal** — `theme.test.ts`:
  - `parseThemePref`: `"light"/"dark"/"system"` apa adanya; `null`, `""`, `"blue"` → `"system"`.
  - `parseSidebarPref`: `"collapsed"` → collapsed; lainnya → `"expanded"`.
  - `resolveTheme("system", true) === "dark"`, `("system", false) === "light"`, `("light", true) === "light"`, `("dark", false) === "dark"`.
  - `BOOT_SCRIPT` dijalankan via `new Function("document","localStorage","matchMedia", BOOT_SCRIPT)` dengan tiruan: (a) `wawa-theme=dark` → `classList` berisi `dark`; (b) `system` + `matchMedia` gelap → `dark`; (c) `wawa-sidebar=collapsed` → `dataset.sidebar === "collapsed"`; (d) `localStorage.getItem` melempar → tidak melempar, tanpa `dark`.
- [ ] **Step 2:** `bun test src/lib/theme.test.ts` → FAIL (modul belum ada).
- [ ] **Step 3:** Implementasi. `BOOT_SCRIPT` memakai variabel global `document`/`localStorage`/`matchMedia` (bukan `window.`), supaya bisa dites.
- [ ] **Step 4:** Tes → PASS.

### Task 2: Token warna, varian `dark`, skrip `<head>`, ikon tab

**Files:**
- Modify: `apps/dashboard/src/app/globals.css`, `apps/dashboard/src/app/layout.tsx`
- Create: `apps/dashboard/src/app/icon.svg` (tanda dalam kotak, viewBox 48, geometri design.md §7.A)
- Delete: `apps/dashboard/src/app/favicon.ico`

**Interfaces — Produces (utilitas Tailwind):** `bg-page`, `bg-surface`, `bg-surface-muted`, `text-fg`, `text-fg-soft`, `text-muted`, `border-line`, `border-line-strong`, `bg-accent`, `hover:bg-accent-hover`, `text-on-accent`, `text-accent-fg` (teks hijau di atas surface: terang `#047857`, gelap `#34d399`), plus varian `dark:`.
- `globals.css`: `@custom-variant dark (&:where(.dark, .dark *));`, `:root{--page…}` + `.dark{…}` nilai design.md, `@theme inline { --color-page: var(--page); … }`, `color-scheme: light` / `dark`. `accent-hover`: terang `#065f46`, gelap `#6ee7b7`.
- `layout.tsx`: `<html lang="id" suppressHydrationWarning>`, `<head><script dangerouslySetInnerHTML={{ __html: BOOT_SCRIPT }} /></head>`, body `bg-page text-fg`.

- [ ] **Step 1:** Tulis CSS, layout, icon.svg; hapus favicon.ico.
- [ ] **Step 2:** `bun run typecheck && bun run build:cf` (env dummy seperti CI) → sukses; `.open-next` berisi rute `/icon.svg`.

### Task 3: Komponen logo + pemakaian

**Files:**
- Create: `apps/dashboard/src/components/logo.tsx`
- Modify: `apps/dashboard/src/app/dashboard/layout.tsx` (sidebar + header HP), `apps/dashboard/src/app/login/page.tsx` (`BrandMark`)

**Interfaces — Produces:**
- `LogoMark({ variant = "tile", size = 32, className? }: { variant?: "tile" | "bare"; size?: number; className?: string })` — SVG `role="img" aria-label="WAWA Scheduler"`; warna lewat kelas (`fill-*` + `dark:`), `bare` memakai warna latar sebagai garis pemisah (prop `gapClass` internal: `stroke-white dark:stroke-[#0b1120]`; di panel login hijau tua pakai `stroke-emerald-900`).
- `LogoLockup({ layout, variant, showTagline = true, tone = "auto" }: { layout: "landscape" | "portrait"; variant?: "tile" | "bare"; showTagline?: boolean; tone?: "auto" | "onDark" })` — `onDark` untuk sidebar & panel login (teks putih/abu terang).
- Sidebar terbuka: `LogoLockup layout="landscape" variant="tile" tone="onDark"` (tagline 11 px). Header HP: `showTagline={false}`. Login: `layout="portrait" variant="bare" tone="onDark"` (tagline 10 px).

- [ ] **Step 1:** Implementasi; `bun run typecheck && bun run lint` → 0 error.

### Task 4: Pilihan tema di menu profil

**Files:**
- Create: `apps/dashboard/src/components/ThemeMenu.tsx`
- Modify: `apps/dashboard/src/components/icons.tsx` (SunIcon, MoonIcon, MonitorIcon, ChevronsLeftIcon, ChevronsRightIcon — gaya garis 24px yang ada), `apps/dashboard/src/app/dashboard/layout.tsx`

**Interfaces:**
- Consumes: Task 1 (`parseThemePref`, `resolveTheme`, `THEME_KEY`).
- Produces: `useThemePref(): [ThemePref, (p: ThemePref) => void]` (di `ThemeMenu.tsx`) — simpan ke `localStorage` (try/catch), pasang/lepas `dark` di `document.documentElement`, dengarkan `matchMedia('(prefers-color-scheme: dark)')` `change` saat `system`.
- `ThemeMenu`: grup `role="radiogroup" aria-label="Tampilan"` berisi tiga tombol `role="radio" aria-checked` (Terang/Gelap/Sistem, ikon + teks), di menu profil di atas "Akun".

- [ ] **Step 1:** Implementasi; typecheck + lint → 0 error.

### Task 5: Pindahkan warna halaman ke token

**Files (Modify):** `src/components/ui.tsx`, `src/app/dashboard/page.tsx`, `src/app/dashboard/schedule/page.tsx`, `src/app/dashboard/whitelist/page.tsx`, `src/app/dashboard/account/page.tsx`, `src/app/login/page.tsx` (panel kanan), `src/app/page.tsx`, `src/app/dashboard/layout.tsx` (header, menu profil, main, footer — **bukan** `<aside>`).

Pemetaan (prefiks `hover:`/`focus:`/`placeholder:`/`disabled:` ikut):
| Lama | Baru |
|---|---|
| `bg-white` | `bg-surface` |
| `bg-slate-50` (latar halaman layout) | `bg-page` |
| `bg-slate-50`, `bg-slate-100` (hover/baris/disabled) | `bg-surface-muted` |
| `text-slate-900`, `text-slate-800` | `text-fg` |
| `text-slate-700`, `text-slate-600` | `text-fg-soft` |
| `text-slate-500`, `text-slate-400` | `text-muted` |
| `border-slate-100`, `border-slate-200`, `divide-slate-*` | `border-line` / `divide-line` |
| `border-slate-300` | `border-line-strong` |
| `bg-emerald-600 … hover:bg-emerald-700 text-white` (tombol utama) | `bg-accent hover:bg-accent-hover text-on-accent` |
| `text-emerald-700/800` (teks di surface) | `text-accent-fg` |
| `bg-{emerald,rose,amber,sky}-50`, `border-…-200`, `text-…-700/800`, `ring-…` | tetap, plus `dark:bg-…-950/40 dark:border-…-800 dark:text-…-300 dark:ring-…-700` |

- [ ] **Step 1:** Ubah per file; `grep -rn "slate-\|bg-white" src --include=*.tsx` hanya menyisakan `<aside>` sidebar, panel hijau login, dan overlay `bg-slate-900/50`.
- [ ] **Step 2:** typecheck + lint + test → hijau.

### Task 6: Sidebar bisa diciutkan

**Files:** Modify `apps/dashboard/src/app/dashboard/layout.tsx`, `apps/dashboard/src/app/globals.css`

**Interfaces:** Consumes Task 1 (`SIDEBAR_KEY`, `parseSidebarPref`), Task 3 (`LogoMark`, `LogoLockup`), Task 4 ikon chevrons.
- State `collapsed` dibaca dari `document.documentElement.dataset.sidebar` saat mount (sudah dipasang `BOOT_SCRIPT`), ditulis ke `localStorage` + `dataset` saat tombol ditekan.
- Lebar lewat CSS, bukan state React, agar tanpa loncatan: `<aside>` `md:w-64`, dan di `globals.css` `@media (min-width: 48rem){ html[data-sidebar="collapsed"] .sidebar { width: 4.5rem } }` + `transition: width 200ms ease-out` + `@media (prefers-reduced-motion: reduce){ .sidebar{transition:none} }`. Label (`.sidebar-label`) disembunyikan dengan selektor yang sama (opacity 150 ms lalu `display:none` setelah selesai — cukup `opacity:0; width:0; overflow:hidden`).
- Tombol ciutkan (hanya `md:flex`) di atas status server: `aria-label` "Ciutkan sidebar"/"Buka sidebar", `aria-expanded`.
- Saat diciutkan: logo = `LogoMark`; tiap link punya `aria-label={item.name}` dan tooltip (`.sidebar-tip`, muncul pada `:hover` dan `:focus-visible` link, hanya saat collapsed); status server = titik + `title`.

- [ ] **Step 1:** Implementasi; typecheck + lint + test → hijau.
- [ ] **Step 2:** `bun run build:cf` dengan env dummy → sukses.

### Task 7: Verifikasi akhir & catatan

- [ ] `bun run typecheck`, `bun run lint`, `bun run test`, `bun run build:cf` (dashboard) → hijau.
- [ ] Ubah status P17 di `design.md` §7 jadi "diterapkan, belum dicek di browser", plus daftar cek manual dari §7 Pengujian untuk pemilik repo.
