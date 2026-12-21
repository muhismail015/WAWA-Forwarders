import { test } from "node:test";
import assert from "node:assert/strict";
import { parseMessageUpdates, parseSubscribers, tryWithin } from "./newsletterStats.js";

// Bentuk dugaan respons <message_updates>; dipastikan lewat uji coba di channel DEV.
const sample = {
  tag: "iq",
  attrs: { type: "result" },
  content: [
    {
      tag: "message_updates",
      attrs: {},
      content: [
        {
          tag: "messages",
          attrs: {},
          content: [
            {
              tag: "message",
              attrs: { server_id: "101", id: "3EB0AAA", t: "1766300000", type: "text" },
              content: [
                { tag: "views_count", attrs: { count: "42" } },
                {
                  tag: "reactions",
                  attrs: {},
                  content: [
                    { tag: "reaction", attrs: { code: "👍", count: "5" } },
                    { tag: "reaction", attrs: { code: "❤️", count: "2" } },
                  ],
                },
              ],
            },
            { tag: "message", attrs: { server_id: "102" } },
          ],
        },
      ],
    },
  ],
};

test("parseMessageUpdates membaca view dan reaction per pesan", () => {
  assert.deepEqual(parseMessageUpdates(sample as any), [
    {
      serverId: "101",
      messageId: "3EB0AAA",
      timestamp: 1766300000,
      type: "text",
      views: 42,
      reactions: [
        { code: "👍", count: 5 },
        { code: "❤️", count: 2 },
      ],
    },
    { serverId: "102", messageId: null, timestamp: null, type: null, views: null, reactions: [] },
  ]);
});

test("parseMessageUpdates aman untuk node kosong", () => {
  assert.deepEqual(parseMessageUpdates(undefined), []);
  assert.deepEqual(parseMessageUpdates({ tag: "iq", attrs: {} } as any), []);
});

test("parseSubscribers membaca thread_metadata.subscribers_count (string dari WhatsApp)", () => {
  assert.equal(parseSubscribers({ thread_metadata: { subscribers_count: "3" } }), 3);
  assert.equal(parseSubscribers({ thread_metadata: { subscribers_count: 120 } }), 120);
  assert.equal(parseSubscribers({ thread_metadata: {} }), null);
  assert.equal(parseSubscribers({ thread_metadata: { subscribers_count: "abc" } }), null);
  assert.equal(parseSubscribers(null), null);
});

test("tryWithin: hasil sukses dicatat ok + durasi", async () => {
  const r = await tryWithin(Promise.resolve(42), 1000);
  assert.equal(r.ok, true);
  assert.equal(r.ok && r.value, 42);
  assert.equal(typeof r.ms, "number");
});

test("tryWithin: error dicatat sebagai teks, tidak melempar", async () => {
  const r = await tryWithin(Promise.reject(new Error("bad-request")), 1000);
  assert.deepEqual({ ok: r.ok, error: !r.ok && r.error }, { ok: false, error: "bad-request" });
});

test("tryWithin: query yang tidak dijawab berhenti di batas waktu", async () => {
  const never = new Promise<number>(() => {});
  const r = await tryWithin(never, 20);
  assert.equal(r.ok, false);
  assert.equal(!r.ok && r.error, "tidak dijawab dalam 20 ms");
});
