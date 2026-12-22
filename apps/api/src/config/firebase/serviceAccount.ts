export type ServiceAccount = {
  projectId: string;
  clientEmail: string;
  privateKey: string;
};

type Env = Record<string, string | undefined>;

// Prioritas: FIREBASE_SERVICE_ACCOUNT_B64 (JSON service account di-base64).
// Fallback: FIREBASE_PROJECT_ID / FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY.
// Pesan error hanya menyebut nama env, tidak pernah nilainya.
export function resolveServiceAccount(env: Env): ServiceAccount {
  const b64 = env.FIREBASE_SERVICE_ACCOUNT_B64?.trim();
  if (b64) {
    let json: Record<string, unknown>;
    try {
      json = JSON.parse(Buffer.from(b64, "base64").toString("utf8"));
    } catch {
      throw new Error(
        "[firebase] FIREBASE_SERVICE_ACCOUNT_B64 bukan base64 dari JSON yang valid",
      );
    }
    const { project_id, client_email, private_key } = json;
    if (
      typeof project_id !== "string" ||
      typeof client_email !== "string" ||
      typeof private_key !== "string"
    ) {
      throw new Error(
        "[firebase] FIREBASE_SERVICE_ACCOUNT_B64 tidak berisi project_id / client_email / private_key",
      );
    }
    return {
      projectId: project_id,
      clientEmail: client_email,
      privateKey: private_key,
    };
  }

  const missing = [
    "FIREBASE_PROJECT_ID",
    "FIREBASE_CLIENT_EMAIL",
    "FIREBASE_PRIVATE_KEY",
  ].filter((n) => !env[n]?.trim());
  if (missing.length) {
    throw new Error(
      `[firebase] Isi FIREBASE_SERVICE_ACCOUNT_B64 atau env berikut: ${missing.join(", ")}`,
    );
  }

  return {
    projectId: env.FIREBASE_PROJECT_ID!,
    clientEmail: env.FIREBASE_CLIENT_EMAIL!,
    privateKey: env.FIREBASE_PRIVATE_KEY!.replace(/\\n/g, "\n"),
  };
}
