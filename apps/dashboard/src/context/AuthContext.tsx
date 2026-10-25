"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
} from "react";
import {
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  User,
} from "firebase/auth";
import { auth } from "@/lib/firebase";

export type AuthErrorCode =
  | "domain"
  | "not_whitelisted"
  | "check_failed"
  | "revoked"
  | "popup_blocked"
  | "unknown";

export interface AuthError {
  code: AuthErrorCode;
  email?: string | null;
  detail?: string;
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  signingIn: boolean;
  isSuperAdmin: boolean;
  authError: AuthError | null;
  clearAuthError: () => void;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
}

type WhitelistStatus = "allowed" | "denied" | "error";

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

export const SUPER_ADMIN_EMAIL = "muhismail@indahberbagi.org";
export const ALLOWED_DOMAIN = "indahberbagi.org";
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:6100";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [signingIn, setSigningIn] = useState(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [authError, setAuthError] = useState<AuthError | null>(null);

  // Verifikasi email di whitelist. "error" dibedakan dari "denied" supaya
  // API yang sedang mati/restart tidak dianggap sebagai akses ditolak.
  const verifyWhitelistStatus = useCallback(
    async (currentUser: User): Promise<WhitelistStatus> => {
      // Super Admin utama selalu diizinkan
      if (currentUser.email === SUPER_ADMIN_EMAIL) return "allowed";

      try {
        const token = await currentUser.getIdToken();
        const res = await fetch(`${API_BASE_URL}/api/whitelist/check`, {
          headers: { Authorization: `Bearer ${token}` },
        });

        if (res.status >= 500) return "error";
        if (!res.ok) return "denied";
        const data = (await res.json()) as { isWhitelisted: boolean };
        return data.isWhitelisted === true ? "allowed" : "denied";
      } catch (error) {
        console.error("Gagal verifikasi data whitelist:", error);
        return "error";
      }
    },
    [],
  );

  // Keluarkan user dan simpan alasannya untuk ditampilkan di halaman login
  const rejectUser = useCallback(async (error: AuthError) => {
    setAuthError(error);
    await signOut(auth);
    setUser(null);
    setIsSuperAdmin(false);
  }, []);

  // 1. Initial Auth State Observer (juga berjalan setelah login lewat popup)
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      try {
        if (!currentUser) {
          setUser(null);
          setIsSuperAdmin(false);
          return;
        }

        if (!currentUser.email?.endsWith(`@${ALLOWED_DOMAIN}`)) {
          await rejectUser({ code: "domain", email: currentUser.email });
          return;
        }

        const status = await verifyWhitelistStatus(currentUser);
        if (status !== "allowed") {
          await rejectUser({
            code: status === "error" ? "check_failed" : "not_whitelisted",
            email: currentUser.email,
          });
          return;
        }

        setAuthError(null);
        setUser(currentUser);
        setIsSuperAdmin(currentUser.email === SUPER_ADMIN_EMAIL);
      } finally {
        setLoading(false);
        setSigningIn(false);
      }
    });

    return () => unsubscribe();
  }, [verifyWhitelistStatus, rejectUser]);

  // 2. Real-time Interval Guard (Pengecekan Berkala saat User Aktif di Dashboard)
  useEffect(() => {
    if (!user) return;

    // Cek setiap 10 detik apakah email user MASIH ADA di whitelist.
    // Hanya "denied" yang mengeluarkan user; error jaringan diabaikan.
    const interval = setInterval(async () => {
      const status = await verifyWhitelistStatus(user);
      if (status === "denied") {
        await rejectUser({ code: "revoked", email: user.email });
      }
    }, 10000);

    return () => clearInterval(interval);
  }, [user, verifyWhitelistStatus, rejectUser]);

  // Validasi domain & whitelist dilakukan di observer onAuthStateChanged di atas
  const loginWithGoogle = async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      const provider = new GoogleAuthProvider();
      // Tampilkan akun domain yayasan lebih dulu dan selalu minta pilih akun
      provider.setCustomParameters({
        hd: ALLOWED_DOMAIN,
        prompt: "select_account",
      });
      await signInWithPopup(auth, provider);
    } catch (error: unknown) {
      setSigningIn(false);
      const code = (error as { code?: string }).code;
      if (
        code === "auth/popup-closed-by-user" ||
        code === "auth/cancelled-popup-request"
      ) {
        return;
      }
      console.error("Login Error:", error);
      setAuthError(
        code === "auth/popup-blocked"
          ? { code: "popup_blocked" }
          : { code: "unknown", detail: (error as Error).message },
      );
    }
  };

  const logout = async () => {
    setAuthError(null);
    await signOut(auth);
    setUser(null);
    setIsSuperAdmin(false);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        signingIn,
        isSuperAdmin,
        authError,
        clearAuthError: () => setAuthError(null),
        loginWithGoogle,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
