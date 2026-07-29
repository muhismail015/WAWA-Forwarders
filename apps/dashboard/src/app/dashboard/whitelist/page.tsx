"use client";

import { useAuth } from "@/context/AuthContext";
import { useEffect, useState } from "react";

interface WhitelistItem {
  id: string;
  email: string;
  addedBy: string;
  createdAt: number;
}

export default function WhitelistPage() {
  const { user, isSuperAdmin } = useAuth();
  const [whitelist, setWhitelist] = useState<WhitelistItem[]>([]);
  const [newEmail, setNewEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);

  const API_BASE_URL =
    process.env.NEXT_PUBLIC_API_URL || "http://localhost:6100";

  const fetchWhitelist = async () => {
    if (!user) {
      setWhitelist([]);
      setFetching(false);
      return;
    }

    setFetching(true);

    try {
      const token = await user.getIdToken();
      const res = await fetch(`${API_BASE_URL}/api/whitelist`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res.ok) {
        const data = await res.json();
        setWhitelist(data as WhitelistItem[]);
      }
    } catch (error) {
      console.error("Gagal mengambil data whitelist:", error);
    } finally {
      setFetching(false);
    }
  };

  useEffect(() => {
    let isActive = true;

    const loadWhitelist = async () => {
      if (!user) {
        if (isActive) {
          setWhitelist([]);
          setFetching(false);
        }
        return;
      }

      if (isActive) {
        setFetching(true);
      }

      try {
        const token = await user.getIdToken();
        const res = await fetch(`${API_BASE_URL}/api/whitelist`, {
          headers: { Authorization: `Bearer ${token}` },
        });

        if (!isActive) return;

        if (res.ok) {
          const data = await res.json();
          setWhitelist(data as WhitelistItem[]);
        }
      } catch (error) {
        if (isActive) {
          console.error("Gagal mengambil data whitelist:", error);
        }
      } finally {
        if (isActive) {
          setFetching(false);
        }
      }
    };

    void loadWhitelist();

    return () => {
      isActive = false;
    };
  }, [user, API_BASE_URL]);

  // Tambah email ke Whitelist
  const handleAddEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEmail || !user) return;

    if (!newEmail.endsWith("@indahberbagi.org")) {
      alert("Email harus menggunakan domain @indahberbagi.org!");
      return;
    }

    setLoading(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch(`${API_BASE_URL}/api/whitelist`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          email: newEmail.trim().toLowerCase(),
          addedBy: user.email, // Mencatat email Super Admin yang menambahkan
        }),
      });

      if (res.ok) {
        alert("Email berhasil ditambahkan ke whitelist!");
        setNewEmail("");
        fetchWhitelist();
      } else {
        const err = (await res.json()) as { error: string };
        alert(`Gagal: ${err.error || "Gagal menambah email"}`);
      }
    } catch (error: unknown) {
      alert(`Error: ${(error as Error).message}`);
    } finally {
      setLoading(false);
    }
  };

  // Hapus email dari Whitelist
  const handleDelete = async (id: string, email: string) => {
    if (!user || !confirm(`Yakin ingin menghapus ${email} dari whitelist?`))
      return;

    try {
      const token = await user.getIdToken();
      const res = await fetch(`${API_BASE_URL}/api/whitelist/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res.ok) {
        fetchWhitelist();
      }
    } catch (error) {
      console.error("Gagal menghapus email:", error);
    }
  };

  if (!isSuperAdmin) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-rose-700">
        <h2 className="font-bold">Akses Ditolak</h2>
        <p className="text-sm mt-1">
          Hanya Super Admin yang dapat mengelola whitelist email.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">
          Whitelist Management
        </h1>
        <p className="text-sm text-slate-500">
          Kelola email pengguna yang diizinkan mengakses dashboard scheduler
          ini.
        </p>
      </div>

      {/* FORM TAMBAH WHITELIST */}
      <div className="rounded-xl border bg-white p-6 shadow-sm w-full">
        <h2 className="text-sm font-bold uppercase text-slate-500 mb-3">
          Tambah Email Baru
        </h2>
        <form
          onSubmit={handleAddEmail}
          className="flex flex-col lg:flex-row gap-3 max-w-lg"
        >
          <input
            type="email"
            placeholder="nama@indahberbagi.org"
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500"
            required
          />
          <button
            type="submit"
            disabled={loading}
            className="rounded-lg bg-emerald-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:bg-slate-400"
          >
            {loading ? "Menyimpan..." : "+ Tambah"}
          </button>
        </form>
      </div>

      {/* TABEL LIST WHITELIST */}
      <div className="rounded-xl border bg-white shadow-sm overflow-hidden">
        <div className="border-b bg-slate-50 px-6 py-4 flex justify-between items-center">
          <h3 className="font-semibold text-slate-800">Daftar Terotorisasi</h3>
          <span className="text-xs text-slate-400">
            {whitelist.length} Email Terdaftar
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-600">
            <thead className="bg-slate-50 border-b text-xs uppercase text-slate-500">
              <tr>
                <th className="px-6 py-3">Email Staf</th>
                <th className="px-6 py-3">Ditambahkan Oleh</th>
                <th className="px-6 py-3">Tanggal Dibuat</th>
                <th className="px-6 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {fetching ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-6 py-8 text-center text-slate-400"
                  >
                    Memuat data whitelist...
                  </td>
                </tr>
              ) : whitelist.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-6 py-8 text-center text-slate-400"
                  >
                    Belum ada email yang di-whitelist.
                  </td>
                </tr>
              ) : (
                whitelist.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="px-6 py-4 font-medium text-slate-800">
                      {item.email}
                    </td>
                    <td className="px-6 py-4 text-xs text-slate-500">
                      {item.addedBy || "System"}
                    </td>
                    <td className="px-6 py-4 text-xs">
                      {item.createdAt
                        ? new Date(item.createdAt).toLocaleDateString("id-ID")
                        : "-"}
                    </td>
                    <td className="px-6 py-4 text-right">
                      {item.email !== "muhismail@indahberbagi.org" && (
                        <button
                          onClick={() => handleDelete(item.id, item.email)}
                          className="text-xs font-semibold text-rose-600 hover:underline"
                        >
                          Hapus
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
