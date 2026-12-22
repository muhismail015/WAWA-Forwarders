"use client";

import { createContext, useCallback, useContext } from "react";
import CHANNELS, { DEMO_CHANNELS, type Channel } from "@/utils/constants/channels";
import { ALLOWED_DOMAIN } from "@/context/AuthContext";
import { DEMO_EMAIL_DOMAIN } from "@/lib/demo/store";

// Mode tampilan dashboard (design.md §16 / P26).
// "/dashboard" = akun sungguhan, "/preview" = data contoh tanpa login dan tanpa API.
export type PreviewMode = { demo: boolean; basePath: "/dashboard" | "/preview" };

export const PreviewContext = createContext<PreviewMode>({ demo: false, basePath: "/dashboard" });

export const usePreview = () => useContext(PreviewContext);

// Saluran tujuan: saluran contoh di preview, supaya angka contoh tidak tampil atas nama saluran asli
export function useChannels(): Channel[] {
  const { demo } = usePreview();
  return demo ? DEMO_CHANNELS : CHANNELS;
}

// Domain email yang boleh masuk: domain yayasan di mode akun, example.com di preview
export function useAllowedDomain(): string {
  const { demo } = usePreview();
  return demo ? DEMO_EMAIL_DOMAIN : ALLOWED_DOMAIN;
}

// Link internal dashboard: href("/schedule?status=failed") -> "/preview/schedule?status=failed" di preview
export function useHref() {
  const { basePath } = usePreview();
  return useCallback((path = "") => `${basePath}${path}`, [basePath]);
}
