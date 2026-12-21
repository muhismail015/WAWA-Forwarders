"use client";

import { useState, type CSSProperties } from "react";
import { PauseIcon, PlayIcon } from "@/components/icons";
import { BACK, FRONT } from "@/components/logo";

// Gelembung chat dari logo yang melayang pelan di latar hero login: pesan "berangkat"
// dari satu WhatsApp ke WhatsApp lain. Hanya transform yang dianimasikan (dikerjakan GPU),
// berhenti saat prefers-reduced-motion, dan bisa dijeda (gerak > 5 detik wajib bisa dihentikan).

type Bubble = {
  shape: "front" | "back";
  left: string;
  top: string;
  size: number;
  opacity: number;
  duration: number;
  delay: number;
  dx: number;
  dy: number;
  desktopOnly?: boolean;
};

const BUBBLES: Bubble[] = [
  { shape: "front", left: "72%", top: "8%", size: 120, opacity: 0.12, duration: 26, delay: -4, dx: -24, dy: 36 },
  { shape: "back", left: "84%", top: "38%", size: 64, opacity: 0.16, duration: 19, delay: -11, dx: -18, dy: -28 },
  { shape: "front", left: "58%", top: "62%", size: 88, opacity: 0.1, duration: 31, delay: -7, dx: 22, dy: -40, desktopOnly: true },
  { shape: "back", left: "78%", top: "74%", size: 150, opacity: 0.08, duration: 34, delay: -15, dx: -30, dy: -24, desktopOnly: true },
  { shape: "front", left: "8%", top: "82%", size: 56, opacity: 0.12, duration: 22, delay: -2, dx: 16, dy: -30, desktopOnly: true },
  { shape: "back", left: "40%", top: "4%", size: 44, opacity: 0.14, duration: 17, delay: -9, dx: 14, dy: 22 },
];

const SHAPES = {
  // viewBox dipotong ke batas tiap jalur (geometri sama dengan LogoMark)
  front: { d: FRONT, viewBox: "7 9 24 25" },
  back: { d: BACK, viewBox: "17 18 24 24" },
};

export function HeroBubbles() {
  const [paused, setPaused] = useState(false);

  return (
    <>
      <div
        aria-hidden="true"
        data-paused={paused || undefined}
        className="hero-bubbles pointer-events-none absolute inset-0 -z-10"
      >
        {BUBBLES.map((b, i) => {
          const shape = SHAPES[b.shape];
          const style = {
            left: b.left,
            top: b.top,
            width: b.size,
            height: b.size,
            opacity: b.opacity,
            animationDuration: `${b.duration}s`,
            animationDelay: `${b.delay}s`,
            "--dx": `${b.dx}px`,
            "--dy": `${b.dy}px`,
          } as CSSProperties;
          return (
            <svg
              key={i}
              viewBox={shape.viewBox}
              style={style}
              className={`hero-bubble absolute text-white ${b.desktopOnly ? "hidden lg:block" : ""}`}
            >
              <path d={shape.d} fill="currentColor" />
            </svg>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => setPaused((p) => !p)}
        aria-pressed={paused}
        aria-label="Jeda animasi latar"
        className="absolute top-5 right-3 flex h-11 w-11 items-center justify-center rounded-full text-white/80 transition hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white motion-reduce:hidden sm:right-6 lg:top-auto lg:bottom-6"
      >
        {paused ? <PlayIcon className="h-4 w-4" /> : <PauseIcon className="h-4 w-4" />}
      </button>
    </>
  );
}
