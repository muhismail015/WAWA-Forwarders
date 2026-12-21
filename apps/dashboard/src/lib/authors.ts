// Pembuat jadwal & hak ubah di jadwal tim (design.md §9 / P19).
// Harus sama dengan aturan API (apps/api/src/lib/permissions.ts): pemilik atau Super Admin.

type AuthorFields = {
  uid?: string;
  createdBy?: string | null;
  createdByName?: string | null;
  createdByPhoto?: string | null;
};

export type Author = {
  name: string;
  email: string | null;
  photoURL: string | null;
  isMe: boolean;
};

export function authorOf(item: AuthorFields, currentUid: string | undefined): Author {
  const email = item.createdBy?.trim() || null;
  const name =
    item.createdByName?.trim() || email?.split("@")[0] || "Tidak diketahui";
  return {
    name,
    email,
    photoURL: item.createdByPhoto?.trim() || null,
    isMe: Boolean(item.uid) && item.uid === currentUid,
  };
}

export function canModify(
  item: { uid?: string },
  viewer: { uid: string | undefined; isSuperAdmin: boolean },
): boolean {
  if (viewer.isSuperAdmin) return true;
  return Boolean(item.uid) && item.uid === viewer.uid;
}
