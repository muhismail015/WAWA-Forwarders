"use client";

import { Bounce, ToastContainer } from "react-toastify";

// Wadah notifikasi react-toastify untuk seluruh aplikasi (design.md §17 / P27).
// Warna diatur lewat variabel --toastify-* di globals.css supaya ikut mode terang/gelap.
// Animasi Bounce dipersingkat lewat globals.css saat prefers-reduced-motion aktif.
export function AppToaster() {
  return (
    <ToastContainer
      position="bottom-right"
      autoClose={5000}
      newestOnTop
      closeOnClick={false}
      pauseOnFocusLoss
      pauseOnHover
      draggable
      theme="light"
      transition={Bounce}
    />
  );
}
