type QueueJob = () => Promise<void>;

const queue: QueueJob[] = [];

let processing = false;

// Jeda acak antar job (anti-spam). Bisa diubah lewat configureQueueDelay (mis. 0 di test).
let minDelayMs = 3000;
let maxDelayMs = 6000;

export function configureQueueDelay(min: number, max: number) {
  minDelayMs = min;
  maxDelayMs = max;
}

function randomDelay() {
  return Math.floor(Math.random() * (maxDelayMs - minDelayMs + 1)) + minDelayMs;
}

function sleep(ms: number) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function processQueue() {
  if (processing) return;

  processing = true;

  while (queue.length > 0) {
    const job = queue.shift();

    if (!job) continue;

    try {
      const delay = randomDelay();

      if (delay > 0) {
        console.log(`[QUEUE] menunggu ${delay} ms`);
        await sleep(delay);
      }

      await job();
    } catch (err) {
      console.error("[QUEUE ERROR]", err);
    }
  }

  processing = false;
}

/** Masukkan job ke antrean tanpa menunggu hasilnya (fire-and-forget). */
export async function addToQueue(job: QueueJob) {
  queue.push(job);

  processQueue();
}

/**
 * Masukkan job ke antrean dan tunggu sampai job itu selesai.
 * Resolve kalau job berhasil, reject dengan error job kalau gagal.
 * Error tetap dicatat "[QUEUE ERROR]" dan antrean tetap berjalan.
 */
export function runInQueue(job: QueueJob): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    addToQueue(async () => {
      try {
        await job();
        resolve();
      } catch (err) {
        reject(err);
        throw err;
      }
    });
  });
}
