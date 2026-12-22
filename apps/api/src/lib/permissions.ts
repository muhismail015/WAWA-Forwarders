// Aturan akses jadwal tim (design.md dashboard §9 / P19).
// Semua staf boleh melihat semua jadwal; mengubah hanya pembuat atau Super Admin.
// Sengaja tanpa import firebase-admin supaya bisa dites tanpa kredensial.

export const SUPER_ADMIN_EMAIL = "muhismail@indahberbagi.org";

export type Actor = { uid: string; email: string };

export function isSuperAdmin(email: string | null | undefined): boolean {
  return (email ?? "").trim().toLowerCase() === SUPER_ADMIN_EMAIL;
}

export function canModifySchedule(doc: { uid?: string | null }, actor: Actor): boolean {
  if (isSuperAdmin(actor.email)) return true;
  return Boolean(doc.uid) && doc.uid === actor.uid;
}

export type ScheduleAuthor = {
  createdBy: string;
  createdByName: string | null;
  createdByPhoto: string | null;
};

// Identitas pembuat diambil dari klaim ID token, bukan dari body request.
export function scheduleAuthor(claims: {
  email: string;
  name?: string | null;
  picture?: string | null;
}): ScheduleAuthor {
  return {
    createdBy: claims.email.trim().toLowerCase(),
    createdByName: claims.name?.trim() || null,
    createdByPhoto: claims.picture?.trim() || null,
  };
}
