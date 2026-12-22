// Helper membaca secret dari environment variable.
// Pesan error hanya menyebut NAMA env, tidak pernah nilainya.

export function decodeBase64Json<T>(
  value: string | undefined,
  name: string,
): T | null {
  if (!value || !value.trim()) return null;
  try {
    const json = Buffer.from(value.trim(), "base64").toString("utf8");
    return JSON.parse(json) as T;
  } catch {
    throw new Error(`[env] ${name} bukan base64 dari JSON yang valid`);
  }
}

export function requireEnv<const K extends string>(
  names: readonly K[],
): Record<K, string> {
  const missing = names.filter((n) => !process.env[n]?.trim());
  if (missing.length) {
    throw new Error(`[env] Env wajib belum diisi: ${missing.join(", ")}`);
  }
  return Object.fromEntries(
    names.map((n) => [n, process.env[n]!.trim()]),
  ) as Record<K, string>;
}
