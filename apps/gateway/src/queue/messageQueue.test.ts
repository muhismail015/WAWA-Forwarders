import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { addToQueue, configureQueueDelay, runInQueue } from "./messageQueue.js";

beforeEach(() => configureQueueDelay(0, 0));

test("runInQueue selesai setelah job selesai", async () => {
  let ran = false;
  await runInQueue(async () => {
    ran = true;
  });
  assert.equal(ran, true);
});

test("runInQueue menolak dengan error dari job", async () => {
  const err = new Error("gagal kirim");
  await assert.rejects(
    runInQueue(async () => {
      throw err;
    }),
    (e) => e === err,
  );
});

test("job gagal tidak menghentikan antrean, urutan tetap", async () => {
  const order: string[] = [];
  addToQueue(async () => {
    order.push("a");
  });
  const failing = runInQueue(async () => {
    order.push("b");
    throw new Error("x");
  });
  const last = runInQueue(async () => {
    order.push("c");
  });
  await assert.rejects(failing);
  await last;
  assert.deepEqual(order, ["a", "b", "c"]);
});
