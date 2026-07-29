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

interface AuthContextType {
  user: User | null;
  loading: boolean;
  isSuperAdmin: boolean;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

const SUPER_ADMIN_EMAIL = "muhismail@indahberbagi.org";
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:6100";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);

  // FUNGSI UTAMA: Verifikasi keberadaan Email di Firestore Collection 'whitelist'
  const verifyWhitelistStatus = useCallback(
    async (currentUser: User): Promise<boolean> => {
      // Super Admin utama selalu diizinkan
      if (currentUser.email === SUPER_ADMIN_EMAIL) return true;

      try {
        const token = await currentUser.getIdToken();
        const res = await fetch(`${API_BASE_URL}/api/whitelist/check`, {
          headers: { Authorization: `Bearer ${token}` },
        });

        if (!res.ok) return false;
        const data = (await res.json()) as { isWhitelisted: boolean };

        // Mengembalikan true jika ada di Firestore collection 'whitelist', false jika tidak ada
        return data.isWhitelisted === true;
      } catch (error) {
        console.error("Gagal verifikasi data whitelist:", error);
        return false;
      }
    },
    [],
  );

  // FUNGSI LOGOUT / TENDANG USER
  const forceLogout = useCallback(async (reasonMessage: string) => {
    alert(reasonMessage);
    await signOut(auth);
    setUser(null);
    setIsSuperAdmin(false);
  }, []);

  // 1. Initial Auth State Observer
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (currentUser) {
        // Cek 1: Domain Email
        if (!currentUser.email?.endsWith("@indahberbagi.org")) {
          await forceLogout(
            "Akses Ditolak: Email wajib menggunakan domain @indahberbagi.org",
          );
          setLoading(false);
          return;
        }

        // Cek 2: Keberadaan Data di Collection 'whitelist'
        const isWhitelisted = await verifyWhitelistStatus(currentUser);
        if (!isWhitelisted) {
          await forceLogout(
            `Akses Ditolak: Email (${currentUser.email}) tidak terdaftar di whitelist.`,
          );
          setLoading(false);
          return;
        }

        setUser(currentUser);
        setIsSuperAdmin(currentUser.email === SUPER_ADMIN_EMAIL);
      } else {
        setUser(null);
        setIsSuperAdmin(false);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, [verifyWhitelistStatus, forceLogout]);

  // 2. Real-time Interval Guard (Pengecekan Berkala saat User Aktif di Dashboard)
  useEffect(() => {
    if (!user) return;

    // Cek setiap 10 detik apakah email user MASIH ADA di collection 'whitelist' Firestore
    const interval = setInterval(async () => {
      const isStillWhitelisted = await verifyWhitelistStatus(user);

      if (!isStillWhitelisted) {
        // Jika data di Firestore sudah dihapus oleh Super Admin -> KICK OTOMATIS!
        await forceLogout(
          "Akses Anda telah dicabut oleh Administrator. Anda akan dialihkan keluar.",
        );
      }
    }, 10000); // 10000ms = 10 detik

    return () => clearInterval(interval);
  }, [user, verifyWhitelistStatus, forceLogout]);

  const loginWithGoogle = async () => {
    try {
      setLoading(true);
      const provider = new GoogleAuthProvider();
      const result = await signInWithPopup(auth, provider);

      // Validasi awal domain
      if (!result.user.email?.endsWith("@indahberbagi.org")) {
        alert(
          "Akses Ditolak: Email wajib menggunakan domain @indahberbagi.org",
        );
        await signOut(auth);
        setUser(null);
        return;
      }

      // Validasi Whitelist
      const isWhitelisted = await verifyWhitelistStatus(result.user);
      if (!isWhitelisted) {
        alert(
          `Akses Ditolak: Email (${result.user.email}) belum terdaftar di whitelist.`,
        );
        await signOut(auth);
        setUser(null);
        return;
      }

      setUser(result.user);
      setIsSuperAdmin(result.user.email === SUPER_ADMIN_EMAIL);
    } catch (error: unknown) {
      console.error("Login Error:", error);
      alert(`Login Gagal: ${(error as Error).message}`);
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    await signOut(auth);
    setUser(null);
    setIsSuperAdmin(false);
  };

  return (
    <AuthContext.Provider
      value={{ user, loading, isSuperAdmin, loginWithGoogle, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
