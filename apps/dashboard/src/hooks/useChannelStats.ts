"use client";

import { useAuth } from "@/context/AuthContext";
import { API_BASE_URL, FETCH_TIMEOUT_MS } from "@/lib/schedules";
import { describeFetchError, errorFromResponse } from "@/lib/httpError";
import type { ChannelStats } from "@/lib/channelStats";
import { useCallback, useEffect, useState } from "react";

// Statistik satu saluran untuk Ringkasan (design.md §13 / P23)
export function useChannelStats(jid: string, days: number) {
  const { user } = useAuth();
  const [data, setData] = useState<ChannelStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [snapshotting, setSnapshotting] = useState(false);

  const call = useCallback(
    async (method: "GET" | "POST") => {
      if (!user || !jid) return null;
      const token = await user.getIdToken();
      const path = method === "POST" ? `/snapshot` : "";
      const res = await fetch(
        `${API_BASE_URL}/api/stats/${encodeURIComponent(jid)}${path}?days=${days}`,
        { method, headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) },
      );
      if (!res.ok) throw await errorFromResponse(res);
      return (await res.json()) as ChannelStats;
    },
    [user, jid, days],
  );

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const next = await call("GET");
      if (next) setData(next);
      setError(null);
    } catch (err) {
      setError(describeFetchError(err));
    } finally {
      setLoading(false);
    }
  }, [call]);

  // Super Admin: ambil snapshot sekarang tanpa menunggu cron 03.00
  const takeSnapshot = useCallback(async (): Promise<string | null> => {
    setSnapshotting(true);
    try {
      const next = await call("POST");
      if (next) setData(next);
      setError(null);
      return null;
    } catch (err) {
      return describeFetchError(err);
    } finally {
      setSnapshotting(false);
    }
  }, [call]);

  // Muat ulang saat saluran atau rentang berubah (pola sama dengan useSchedules)
  useEffect(() => {
    if (!user) return;
    const timeout = window.setTimeout(() => {
      void reload();
    }, 0);
    return () => window.clearTimeout(timeout);
  }, [user, reload]);

  return { data, error, loading, snapshotting, reload, takeSnapshot };
}
