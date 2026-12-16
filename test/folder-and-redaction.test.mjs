import assert from "node:assert/strict";
import test from "node:test";
import { createMockDriveFile, loadScript } from "./helpers.mjs";

test("Folder check treats a file without parent information as outside the folder", () => {
  const { ctx } = loadScript({});
  assert.equal(ctx.isInFolder_({}, "FOLDER_PLACEHOLDER"), false);
  assert.equal(ctx.isInFolder_(null, "FOLDER_PLACEHOLDER"), false);
  const inside = createMockDriveFile({ id: "a", name: "a", content: "{}", parents: ["other", "FOLDER_PLACEHOLDER"] });
  const outside = createMockDriveFile({ id: "b", name: "b", content: "{}", parents: ["other"] });
  assert.equal(ctx.isInFolder_(inside, "FOLDER_PLACEHOLDER"), true);
  assert.equal(ctx.isInFolder_(outside, "FOLDER_PLACEHOLDER"), false);
});

test("Redaction removes the token in plain and URL-encoded form", () => {
  const token = ["fixture", "value", "with/slash+plus"].join("-");
  const { ctx } = loadScript({});
  const text = ctx.redactError_("a " + token + " b " + encodeURIComponent(token), token);
  assert.ok(!text.includes(token));
  assert.ok(!text.includes(encodeURIComponent(token)));
  assert.equal(text, "a [redacted] b [redacted]");
});

test("Redaction removes common credential shapes but keeps Git SHAs and ordinary words", () => {
  const { ctx } = loadScript({});
  const opaque = "Zx9" + "q".repeat(20) + "W8" + "r".repeat(20);
  const sha = "0123456789abcdef0123456789abcdef01234567";
  const cases = [
    ["fetch https://x-access-token:secretvalue@github.com/o/r failed", "secretvalue"],
    ["callback?access_token=abc123&state=1", "abc123"],
    ['{"password": "hunter2xyz"}', "hunter2xyz"],
    ["Authorization: tokenvalue123", "tokenvalue123"],
    ["header token abcdefghijklmnopqrstuvwxyz0123", "abcdefghijklmnopqrstuvwxyz0123"],
    ["opaque " + opaque + " end", opaque],
  ];
  for (const [input, secret] of cases) {
    const out = ctx.redactError_(input, "");
    assert.ok(!out.includes(secret), `${input} -> ${out}`);
    assert.ok(out.includes("[redacted]"), out);
  }
  assert.equal(ctx.redactError_("blob " + sha + " missing", ""), "blob " + sha + " missing");
  assert.equal(ctx.redactError_("token expired, sign in again", ""), "token expired, sign in again");
});
