import { test } from "node:test";
import assert from "node:assert/strict";
import { nodeToJson, parseMessageUpdates } from "./newsletterStats.js";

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

test("nodeToJson mengubah buffer jadi teks yang bisa dibaca", () => {
  const json = nodeToJson({
    tag: "plaintext",
    attrs: {},
    content: Buffer.from("Halo channel"),
  } as any);
  assert.deepEqual(json, { tag: "plaintext", attrs: {}, text: "Halo channel" });
});
