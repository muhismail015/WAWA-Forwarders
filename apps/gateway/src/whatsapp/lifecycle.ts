// Satu pintu untuk restart socket. Logout dari dashboard, tombol "Sambungkan ulang", dan
// reconnect otomatis bisa meminta restart hampir bersamaan; hanya satu yang boleh jalan
// supaya tidak ada dua socket untuk sesi yang sama (440 connectionReplaced).

export function createRestartScheduler(run: () => void) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  return {
    schedule(delayMs: number) {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        run();
      }, delayMs);
    },
    pending: () => timer !== null,
  };
}

export const restarts = createRestartScheduler(() => {
  process.emit("restart" as never);
});

// Socket terbaru yang dibuat start(). Event dari socket lama (sudah diganti) diabaikan.
let latestSock: unknown = null;
export const registerSocket = (sock: unknown) => {
  latestSock = sock;
};
export const isLatestSocket = (sock: unknown) => sock === latestSock;
export const getLatestSocket = <T>() => latestSock as T | null;
