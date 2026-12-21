"use client";

import { useRef } from "react";
import { CloseIcon, PlusIcon } from "@/components/icons";
import { inputClass } from "@/components/ui";
import {
  POLL_MAX_OPTIONS,
  POLL_MIN_OPTIONS,
  POLL_OPTION_MAX,
  POLL_QUESTION_MAX,
} from "@/lib/postContent";
import type { PollData } from "@/lib/schedules";

export const emptyPoll = (): PollData => ({
  question: "",
  options: ["", ""],
  multiple: false,
});

export function PollFields({
  poll,
  onChange,
  error,
}: {
  poll: PollData;
  onChange: (poll: PollData) => void;
  error: string | null;
}) {
  const listRef = useRef<HTMLOListElement>(null);

  const setOption = (index: number, value: string) =>
    onChange({
      ...poll,
      options: poll.options.map((o, i) => (i === index ? value : o)),
    });

  const removeOption = (index: number) =>
    onChange({ ...poll, options: poll.options.filter((_, i) => i !== index) });

  const addOption = () => {
    onChange({ ...poll, options: [...poll.options, ""] });
    // Fokus ke kolom baru setelah dirender
    requestAnimationFrame(() => {
      const inputs = listRef.current?.querySelectorAll("input");
      inputs?.[inputs.length - 1]?.focus();
    });
  };

  return (
    <div className="space-y-4 rounded-lg border border-line bg-surface-muted p-4">
      <div>
        <div className="mb-1.5 flex items-baseline justify-between">
          <label htmlFor="poll-question" className="text-sm font-medium text-fg-soft">
            Pertanyaan
          </label>
          <span className="text-xs text-muted">
            {poll.question.length} / {POLL_QUESTION_MAX}
          </span>
        </div>
        <input
          id="poll-question"
          value={poll.question}
          maxLength={POLL_QUESTION_MAX}
          onChange={(e) => onChange({ ...poll, question: e.target.value })}
          placeholder="Contoh: Kajian pekan depan mau bahas apa?"
          className={inputClass}
        />
      </div>

      <fieldset>
        <legend className="mb-1.5 text-sm font-medium text-fg-soft">
          Opsi jawaban{" "}
          <span className="font-normal text-muted">
            ({poll.options.length} dari maks {POLL_MAX_OPTIONS})
          </span>
        </legend>
        <ol ref={listRef} className="space-y-2">
          {poll.options.map((option, index) => (
            <li key={index} className="flex items-center gap-2">
              <span className="w-5 shrink-0 text-right text-xs tabular-nums text-muted">
                {index + 1}.
              </span>
              <input
                aria-label={`Opsi ${index + 1}`}
                value={option}
                maxLength={POLL_OPTION_MAX}
                onChange={(e) => setOption(index, e.target.value)}
                onKeyDown={(e) => {
                  // Enter di opsi terakhir = tambah opsi, bukan submit form
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if (index === poll.options.length - 1 && poll.options.length < POLL_MAX_OPTIONS) addOption();
                  }
                }}
                className={inputClass}
              />
              <button
                type="button"
                onClick={() => removeOption(index)}
                disabled={poll.options.length <= POLL_MIN_OPTIONS}
                aria-label={`Hapus opsi ${index + 1}`}
                title={
                  poll.options.length <= POLL_MIN_OPTIONS
                    ? `Polling butuh minimal ${POLL_MIN_OPTIONS} opsi`
                    : "Hapus opsi"
                }
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-rose-50 hover:text-rose-700 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-muted dark:hover:bg-rose-950/40 dark:hover:text-rose-200"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ol>
        {poll.options.length < POLL_MAX_OPTIONS && (
          <button
            type="button"
            onClick={addOption}
            className="mt-2 ml-7 inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-medium text-accent-fg hover:bg-surface"
          >
            <PlusIcon className="h-4 w-4" />
            Tambah opsi
          </button>
        )}
      </fieldset>

      <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-line pt-4">
        <span>
          <span className="block text-sm font-medium text-fg-soft">
            Boleh pilih lebih dari satu
          </span>
          <span className="block text-xs text-muted">
            Mati: pengikut hanya bisa memilih satu jawaban.
          </span>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={poll.multiple}
          onChange={(e) => onChange({ ...poll, multiple: e.target.checked })}
          className="peer sr-only"
        />
        <span
          aria-hidden="true"
          className="relative h-6 w-11 shrink-0 rounded-full bg-slate-500 transition peer-checked:bg-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent after:absolute after:top-0.5 after:left-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow-sm after:transition peer-checked:after:translate-x-5"
        />
      </label>

      {error && (
        <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">
          {error}
        </p>
      )}
    </div>
  );
}
