import { createHash, timingSafeEqual } from "node:crypto";
import type { NextFunction, Request, Response } from "express";

// Token rahasia bersama gateway ↔ api (env GATEWAY_API_TOKEN, sama di kedua service).
// Kosong = mode terbuka (hanya untuk transisi; startup mencetak peringatan).

const sha256 = (s: string) => createHash("sha256").update(s).digest();

export function isAuthorized(
  authorization: string | undefined,
  token: string | undefined,
): boolean {
  const expected = token?.trim();
  if (!expected) return true;

  const match = /^Bearer\s+(.+)$/i.exec(authorization?.trim() ?? "");
  if (!match) return false;

  // Bandingkan hash (panjang sama) dengan timingSafeEqual agar tidak bocor lewat waktu respons.
  return timingSafeEqual(sha256(match[1]!.trim()), sha256(expected));
}

export function requireGatewayToken(token: string | undefined) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (isAuthorized(req.headers.authorization, token)) return next();
    res.status(401).json({ error: "Unauthorized: token gateway tidak valid." });
  };
}
