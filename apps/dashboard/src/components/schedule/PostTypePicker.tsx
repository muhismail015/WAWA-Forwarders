"use client";

import type { ComponentType, SVGProps } from "react";
import {
  CheckIcon,
  ImageIcon,
  MicIcon,
  PollIcon,
  TextIcon,
  VideoIcon,
} from "@/components/icons";
import { MEDIA_LABEL, type MediaType } from "@/lib/schedules";

const TYPES: {
  type: MediaType;
  hint: string;
  Icon: ComponentType<SVGProps<SVGSVGElement>>;
}[] = [
  { type: "none", hint: "Pesan tulisan saja", Icon: TextIcon },
  { type: "image", hint: "Gambar dengan keterangan", Icon: ImageIcon },
  { type: "video", hint: "MP4 dengan keterangan", Icon: VideoIcon },
  { type: "poll", hint: "Pilihan untuk pengikut", Icon: PollIcon },
  { type: "audio", hint: "Rekaman, kajian, murottal", Icon: MicIcon },
];

// Radio asli (tersembunyi) di dalam label: panah kiri/kanan dan Tab sudah ditangani browser.
export function PostTypePicker({
  value,
  onChange,
}: {
  value: MediaType;
  onChange: (type: MediaType) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-1.5 block text-sm font-medium text-fg-soft">
        Jenis postingan
      </legend>
      {/* Kolom mengikuti lebar isian form (@container di halaman Jadwal), bukan layar: sebagian lebar dipakai pratinjau HP */}
      <div className="grid grid-cols-2 gap-2 @md:grid-cols-3 @3xl:grid-cols-5">
        {TYPES.map(({ type, hint, Icon }) => {
          const selected = value === type;
          return (
            <label
              key={type}
              className={`relative flex cursor-pointer flex-col gap-1 rounded-lg border px-3 py-2.5 transition has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent ${
                selected
                  ? "border-accent bg-emerald-50 dark:bg-emerald-950/40"
                  : "border-line-strong bg-surface hover:border-emerald-400 hover:bg-surface-muted dark:hover:border-emerald-700"
              }`}
            >
              <input
                type="radio"
                name="postType"
                value={type}
                checked={selected}
                onChange={() => onChange(type)}
                className="sr-only"
              />
              <span className="flex items-center justify-between">
                <Icon
                  className={`h-5 w-5 ${selected ? "text-accent-fg" : "text-fg-soft"}`}
                />
                {selected && (
                  <span className="flex h-4 w-4 items-center justify-center rounded-full bg-accent text-on-accent">
                    <CheckIcon className="h-3 w-3" strokeWidth={2.5} />
                  </span>
                )}
              </span>
              <span
                className={`text-sm ${selected ? "font-semibold text-fg" : "font-medium text-fg-soft"}`}
              >
                {MEDIA_LABEL[type]}
              </span>
              <span className="text-xs leading-snug text-muted">{hint}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
