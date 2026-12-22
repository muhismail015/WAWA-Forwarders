"use client";

import { Fragment, useRef, useState, type ReactNode } from "react";
import { ImageIcon, PauseIcon, PlayIcon, VideoIcon } from "@/components/icons";
import { formatTime, type MediaType, type PollData } from "@/lib/schedules";
import { parseWaBlocks, type WaNode } from "@/lib/waFormat";
import type { Channel } from "@/utils/constants/channels";

// Pratinjau postingan di saluran, berbentuk layar HP (design.md §16 / P26).
// Bukan tangkapan layar WhatsApp: hanya mendekati, supaya staf bisa memeriksa isi, format, dan urutan pesan.
// Warna latar/gelembung meniru nuansa aplikasi chat (terang dan gelap) tanpa logo WhatsApp.

const bubble =
  "max-w-[85%] rounded-lg bg-white text-[12px] leading-snug text-[#111b21] shadow-[0_1px_0.5px_rgba(11,20,26,0.13)] dark:bg-[#1f2c34] dark:text-[#e9edef]";
const metaText = "text-[11px] text-[#54656f] dark:text-[#aebac1]";

function WaText({ nodes }: { nodes: WaNode[] }) {
  return (
    <>
      {nodes.map((node, i) => {
        if (typeof node === "string") return <Fragment key={i}>{node}</Fragment>;
        if (node.type === "code") return <code key={i} className="font-mono text-[11px]">{node.text}</code>;
        if (node.type === "link") {
          return (
            <a
              key={i}
              href={node.href}
              target="_blank"
              rel="noreferrer noopener"
              className="break-all text-[#0a6fa8] underline-offset-2 hover:underline dark:text-[#53bdeb]"
            >
              {node.href}
            </a>
          );
        }
        const Tag = node.type === "b" ? "strong" : node.type === "i" ? "em" : "s";
        return (
          <Tag key={i} className={node.type === "b" ? "font-semibold" : undefined}>
            <WaText nodes={node.children} />
          </Tag>
        );
      })}
    </>
  );
}

function Bubble({ time, children, padded = true }: { time: string; children: ReactNode; padded?: boolean }) {
  return (
    <div className={`${bubble} ${padded ? "px-2.5 pb-1.5 pt-1.5" : "p-1"}`}>
      {children}
      <p className={`${metaText} ${padded ? "" : "px-1.5 pb-0.5"} mt-0.5 text-right`}>{time}</p>
    </div>
  );
}

// Teks + daftar + kutipan seperti di WhatsApp: penanda baris diganti titik/nomor dengan indentasi menggantung
function Caption({ text }: { text: string }) {
  if (!text.trim()) return null;
  return (
    <div className="wrap-break-word">
      {parseWaBlocks(text).map((block, i) => {
        if (block.type === "text") {
          return (
            <p key={i} className="whitespace-pre-wrap">
              <WaText nodes={block.nodes} />
            </p>
          );
        }
        if (block.type === "quote") {
          return (
            <div key={i} className="my-0.5 border-l-[3px] border-[#8696a0]/60 pl-2 text-[#54656f] dark:text-[#aebac1]">
              {block.lines.map((line, j) => (
                <p key={j} className="whitespace-pre-wrap">
                  <WaText nodes={line} />
                </p>
              ))}
            </div>
          );
        }
        const items = block.type === "ul" ? block.items.map((nodes) => ({ n: "•", nodes })) : block.items.map((it) => ({ n: `${it.n}.`, nodes: it.nodes }));
        const List = block.type === "ul" ? "ul" : "ol";
        return (
          <List key={i} className="list-none">
            {items.map((item, j) => (
              <li key={j} className="flex gap-1.5">
                <span aria-hidden="true" className="shrink-0 tabular-nums">{item.n}</span>
                <span className="min-w-0 whitespace-pre-wrap">
                  <WaText nodes={item.nodes} />
                </span>
              </li>
            ))}
          </List>
        );
      })}
    </div>
  );
}

function MediaPlaceholder({ kind }: { kind: "image" | "video" }) {
  const Icon = kind === "image" ? ImageIcon : VideoIcon;
  return (
    <div className="flex aspect-4/3 w-full flex-col items-center justify-center gap-1.5 rounded-md bg-[#e9edef] px-4 text-center text-[11px] text-[#54656f] dark:bg-[#111b21] dark:text-[#aebac1]">
      <Icon className="h-6 w-6" aria-hidden="true" />
      {kind === "image" ? "Pilih gambar untuk melihatnya di sini" : "Pilih video untuk melihatnya di sini"}
    </div>
  );
}

// Tinggi batang gelombang suara: tetap, supaya tampilannya tidak berubah tiap render
const WAVE = [4, 9, 6, 12, 8, 14, 10, 6, 11, 15, 9, 5, 12, 8, 13, 7, 10, 5, 9, 12, 6, 10, 7, 4];

function VoiceNote({ url, time, avatar }: { url: string | null; time: string; avatar: ReactNode }) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState<number | null>(null);

  const toggle = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) void audio.play();
    else audio.pause();
  };
  const label = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

  return (
    <Bubble time={time}>
      {url && (
        <audio
          ref={audioRef}
          src={url}
          preload="metadata"
          onLoadedMetadata={(e) => setDuration(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : null)}
          onTimeUpdate={(e) => setProgress(e.currentTarget.duration ? e.currentTarget.currentTime / e.currentTarget.duration : 0)}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => {
            setPlaying(false);
            setProgress(0);
          }}
        />
      )}
      <div className="flex w-44 max-w-full items-center gap-2">
        {avatar}
        <button
          type="button"
          onClick={toggle}
          disabled={!url}
          aria-label={playing ? "Jeda pesan suara" : "Putar pesan suara"}
          className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#54656f] hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-50 dark:text-[#aebac1] dark:hover:bg-white/10"
        >
          {playing ? <PauseIcon className="h-5 w-5" /> : <PlayIcon className="h-5 w-5" />}
        </button>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex h-4 items-center gap-0.5" aria-hidden="true">
            {WAVE.map((h, i) => (
              <span
                key={i}
                style={{ height: h }}
                className={`w-0.75 rounded-full ${
                  i / WAVE.length < progress ? "bg-[#00a884]" : "bg-[#8696a0]/60"
                }`}
              />
            ))}
          </div>
          <span className={metaText}>
            {url ? (duration !== null ? label(duration) : "0:00") : "Pilih file audio"}
          </span>
        </div>
      </div>
    </Bubble>
  );
}

function PollBubble({ poll, time }: { poll: PollData; time: string }) {
  const options = poll.options.map((o) => o.trim()).filter(Boolean);
  const shown = options.length ? options : ["Opsi 1", "Opsi 2"];
  return (
    <Bubble time={time}>
      <div className="w-44 max-w-full">
        <p className={`font-semibold ${poll.question.trim() ? "" : "text-[#54656f] dark:text-[#aebac1]"}`}>
          {poll.question.trim() || "Pertanyaan polling"}
        </p>
        <p className={`${metaText} mt-0.5`}>{poll.multiple ? "Pilih satu atau lebih" : "Pilih satu"}</p>
        <ul className="mt-2 space-y-2.5">
          {shown.map((option, i) => (
            <li key={i} className="flex items-start gap-2">
              <span
                aria-hidden="true"
                className={`mt-0.5 h-4 w-4 shrink-0 border-2 border-[#8696a0] ${poll.multiple ? "rounded" : "rounded-full"}`}
              />
              <span className="min-w-0 flex-1">
                <span className={`block wrap-break-word ${options.length ? "" : "text-[#54656f] dark:text-[#aebac1]"}`}>
                  {option}
                </span>
                <span className="mt-1 block h-1 rounded-full bg-[#e9edef] dark:bg-[#374248]" />
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-2.5 border-t border-[#e9edef] pt-1.5 text-center text-[13px] font-medium text-[#008069] dark:border-[#374248] dark:text-[#00a884]">
          Lihat suara
        </p>
      </div>
    </Bubble>
  );
}

function ChannelAvatar({ channel, size }: { channel: Channel | null; size: number }) {
  if (channel?.photo) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- SVG lokal kecil, tidak perlu optimasi gambar
      <img src={channel.photo} alt="" width={size} height={size} className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />
    );
  }
  const initial = (channel?.name ?? "?").trim().charAt(0).toUpperCase();
  return (
    <span
      aria-hidden="true"
      className="flex shrink-0 items-center justify-center rounded-full bg-emerald-700 font-semibold text-white"
      style={{ width: size, height: size, fontSize: size * 0.42 }}
    >
      {initial}
    </span>
  );
}

export function ChannelPhonePreview({
  channel,
  mediaType,
  text,
  mediaUrl,
  poll,
  scheduledAt,
}: {
  channel: Channel | null;
  mediaType: MediaType;
  text: string;
  mediaUrl: string | null;
  poll: PollData | null;
  scheduledAt: number | null;
}) {
  // Jam di gelembung = waktu kirim. Belum diisi: tanda kosong, bukan jam palsu.
  const time = scheduledAt !== null ? formatTime(scheduledAt) : "--.--";
  const hasText = text.trim().length > 0;
  const isEmpty =
    (mediaType === "none" && !hasText) ||
    (mediaType === "poll" && !poll?.question.trim() && !poll?.options.some((o) => o.trim()));

  let content: ReactNode;
  if (isEmpty) {
    content = (
      <p className="mx-auto mt-auto max-w-44 rounded-lg bg-[#fff5c4] px-3 py-2 text-center text-[12px] text-[#54656f] dark:bg-[#182229] dark:text-[#aebac1]">
        Tulis isi postingan untuk melihat pratinjaunya di sini.
      </p>
    );
  } else if (mediaType === "poll" && poll) {
    content = <PollBubble poll={poll} time={time} />;
  } else if (mediaType === "audio") {
    // Sama dengan gateway: teks pengantar dikirim lebih dulu sebagai pesan terpisah
    content = (
      <>
        {hasText && (
          <Bubble time={time}>
            <Caption text={text} />
          </Bubble>
        )}
        {/* key: ganti file = pemutar mulai lagi dari awal */}
        <VoiceNote key={mediaUrl ?? "kosong"} url={mediaUrl} time={time} avatar={<ChannelAvatar channel={channel} size={36} />} />
      </>
    );
  } else if (mediaType === "image" || mediaType === "video") {
    content = (
      <Bubble time={time} padded={false}>
        <div className="w-44 max-w-full">
          {!mediaUrl ? (
            <MediaPlaceholder kind={mediaType} />
          ) : mediaType === "image" ? (
            // eslint-disable-next-line @next/next/no-img-element -- pratinjau blob/URL, bukan aset statis
            <img src={mediaUrl} alt="Gambar postingan" className="max-h-56 w-full rounded-md bg-black/5 object-cover" />
          ) : (
            <video src={mediaUrl} controls playsInline preload="metadata" className="max-h-56 w-full rounded-md bg-black" />
          )}
          {hasText && (
            <div className="px-1.5 pt-1.5">
              <Caption text={text} />
            </div>
          )}
        </div>
      </Bubble>
    );
  } else {
    content = (
      <Bubble time={time}>
        <Caption text={text} />
      </Bubble>
    );
  }

  return (
    <figure className="mx-auto w-full max-w-52">
      {/* Bingkai HP */}
      <div className="rounded-[2.25rem] bg-slate-800 p-2 shadow-lg ring-1 ring-black/10 dark:bg-slate-950 dark:ring-white/10">
        <div className="flex h-96 flex-col overflow-hidden rounded-[1.75rem] bg-[#efeae2] dark:bg-[#0b141a]">
          <div className="flex h-6 shrink-0 items-center justify-center bg-white dark:bg-[#1f2c34]" aria-hidden="true">
            <span className="h-1.5 w-14 rounded-full bg-slate-300 dark:bg-slate-600" />
          </div>
          {/* Kepala saluran */}
          <div className="flex shrink-0 items-center gap-2.5 border-b border-black/5 bg-white px-3 pb-2.5 pt-1 dark:border-white/5 dark:bg-[#1f2c34]">
            <ChannelAvatar channel={channel} size={34} />
            <div className="min-w-0">
              <p className="truncate text-[14px] font-semibold text-[#111b21] dark:text-[#e9edef]">
                {channel?.name ?? "Pilih saluran"}
              </p>
              <p className={metaText}>Saluran</p>
            </div>
          </div>
          {/* Isi saluran: pesan terbaru di bawah, seperti aplikasi chat */}
          <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
            <div className="flex min-h-full flex-col justify-end gap-1.5">
              {content}
            </div>
          </div>
        </div>
      </div>
      <figcaption className="mt-2 text-center text-xs text-muted">
        Pratinjau di saluran. Tampilan di WhatsApp bisa sedikit berbeda.
      </figcaption>
    </figure>
  );
}
