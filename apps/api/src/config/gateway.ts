// Header untuk memanggil gateway Baileys.
// GATEWAY_API_TOKEN harus sama dengan env di gateway; kosong = tanpa Authorization.
export function gatewayHeaders(
  env: Record<string, string | undefined> = process.env,
): Record<string, string> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const token = env.GATEWAY_API_TOKEN?.trim();
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}
