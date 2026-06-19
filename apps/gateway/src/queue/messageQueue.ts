type QueueJob = () => Promise<void>;

const queue: QueueJob[] = [];

let processing = false;

function randomDelay(min = 3000, max = 6000) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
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

      console.log(`[QUEUE] menunggu ${delay} ms`);

      await sleep(delay);

      await job();
    } catch (err) {
      console.error("[QUEUE ERROR]", err);
    }
  }

  processing = false;
}

export async function addToQueue(job: QueueJob) {
  queue.push(job);

  processQueue();
}
