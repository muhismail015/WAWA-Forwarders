"use client";

import { useCallback } from "react";
import { useAuth } from "@/context/AuthContext";
import { usePreview } from "@/context/PreviewContext";
import { createDemoStore, type DemoStore } from "@/lib/demo/store";
import { API_BASE_URL } from "@/lib/schedules";

// Satu pintu untuk semua permintaan dashboard ke API (design.md §16 / P26).
// Mode akun: tambah token Firebase lalu fetch ke API. Mode preview: dijawab data contoh di browser.
export type ApiFetch = (path: string, init?: RequestInit) => Promise<Response>;

let demoStore: DemoStore | null = null;
// Jeda kecil supaya tampilan memuat tetap terlihat seperti aslinya
const DEMO_LATENCY_MS = 250;

export async function demoFetch(path: string, init: RequestInit = {}): Promise<Response> {
  demoStore ??= createDemoStore();
  const url = new URL(path, "http://preview.local");
  let body: unknown;
  let file: { url: string; type: string } | undefined;
  if (init.body instanceof FormData) {
    const picked = init.body.get("file");
    if (picked instanceof Blob) file = { url: URL.createObjectURL(picked), type: picked.type };
  } else if (typeof init.body === "string") {
    try {
      body = JSON.parse(init.body);
    } catch {
      body = undefined;
    }
  }

  await new Promise((resolve) => setTimeout(resolve, DEMO_LATENCY_MS));
  const res = demoStore.handle({
    method: init.method ?? "GET",
    path: url.pathname,
    query: url.searchParams,
    body,
    file,
  });
  return new Response(JSON.stringify(res.body), {
    status: res.status,
    headers: { "Content-Type": "application/json" },
  });
}

export function useApi(): ApiFetch {
  const { user } = useAuth();
  const { demo } = usePreview();
  return useCallback<ApiFetch>(
    async (path, init = {}) => {
      if (demo) return demoFetch(path, init);
      const headers = new Headers(init.headers);
      if (user) headers.set("Authorization", `Bearer ${await user.getIdToken()}`);
      return fetch(`${API_BASE_URL}${path}`, { ...init, headers });
    },
    [user, demo],
  );
}
