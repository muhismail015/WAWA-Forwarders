// Versi yang ditampilkan /api/info (dan sidebar dashboard).
// CI mengisi APP_VERSION dengan tag rilis (vX.Y.Z / vX.Y.Z-dev.N) saat build image;
// tanpa itu (lokal) dipakai versi package.json.
export function resolveVersion(
  envVersion: string | undefined,
  packageVersion: string | undefined,
): string {
  const tag = envVersion?.trim().replace(/^v/, "");
  return tag || packageVersion || "0.0.0";
}
