import assert from "node:assert/strict";
import test from "node:test";
import { createMockDrive, createMockDriveFile, createMockGitHub, loadScript } from "./helpers.mjs";

const FOLDER = "FOLDER_PLACEHOLDER";
const WHEN = "2026-12-02T12:00:00.000Z";
const HOUR = 60 * 60 * 1000;

function paste(id, lastUpdated = WHEN, extra = {}) {
  return createMockDriveFile({
    id, name: "Sample " + id, content: "example " + id + "\n", mimeType: "text/plain", lastUpdated, ...extra,
  });
}

function harness(files, options = {}) {
  const drive = createMockDrive(FOLDER, files);
  const github = options.github || createMockGitHub();
  return {
    drive, github,
    ...loadScript({ ...options, github: github.fetch, driveApp: drive.DriveApp }),
  };
}

function stateKey(instance, field) {
  return instance.ctx.syncStateKey_(instance.ctx.cfg_()) + "_" + field;
}

function branchPaths(github) {
  return Object.keys(github.getBranchFiles("drive2git-sync") || {}).sort();
}

test("a file whose ID cannot be read is skipped instead of holding the scan", () => {
  const broken = paste("BROKEN", "2026-12-01T12:00:00.000Z");
  // Only the scan's read fails; the mock Drive's own lookups still need the ID.
  let failNextRead = true;
  broken.getId = () => {
    if (failNextRead) {
      failNextRead = false;
      throw new Error("Drive could not read this file");
    }
    return "BROKEN";
  };
  const x = harness([broken, paste("LATER")]);
  const run = x.ctx.syncChats();
  assert.equal(run.failed, 1);
  assert.equal(run.written, 1);
  assert.equal(run.stoppedEarly, false);
  assert.deepEqual(JSON.parse(x.store[stateKey(x, "CURSOR")]), [WHEN, "LATER"]);
  assert.equal(x.store[stateKey(x, "RETRY_IDS")], undefined);
});

test("a file that keeps failing leaves the retry queue after the attempt cap and a day", () => {
  let now = Date.parse("2026-12-03T00:00:00.000Z");
  const bad = paste("BAD", "2026-12-01T12:00:00.000Z", {
    getBytesOverride: () => {
      throw new Error("Drive could not read this file");
    },
  });
  const x = harness([bad, paste("GOOD")], { nowFn: () => now });

  for (let run = 0; run < 6; run++) {
    const summary = x.ctx.syncChats();
    assert.equal(summary.deadLettered, 0, "the cap alone is not enough within a day");
    now += HOUR;
  }
  assert.deepEqual(JSON.parse(x.store[stateKey(x, "RETRY_IDS")]), ["BAD"]);
  assert.deepEqual(JSON.parse(x.store[stateKey(x, "ATTEMPT_BAD")])[0], 6);

  now += 24 * HOUR;
  const summary = x.ctx.syncChats();
  assert.equal(summary.deadLettered, 1);
  assert.equal(summary.remainingRetries, 0);
  assert.equal(x.store[stateKey(x, "RETRY_IDS")], undefined);
  assert.equal(x.store[stateKey(x, "ATTEMPT_BAD")], undefined);
  assert.deepEqual(JSON.parse(x.store[stateKey(x, "DEAD_LETTER")]), ["BAD"]);
  assert.ok(x.errors.some((line) => line.includes("gave up retrying BAD")));
  assert.equal(x.ctx.syncChats().failed, 0, "a dead-lettered file is not retried");
});

test("a dead-lettered file is copied again when it changes and then leaves the list", () => {
  let broken = true;
  const file = paste("FIXED", "2026-12-01T12:00:00.000Z", {
    getBytesOverride: () => {
      if (broken) throw new Error("Drive could not read this file");
      return Array.from(Buffer.from("fixed\n"));
    },
  });
  const x = harness([file]);
  x.store[stateKey(x, "DEAD_LETTER")] = JSON.stringify(["FIXED"]);
  assert.equal(x.ctx.syncChats().failed, 1);
  assert.equal(x.store[stateKey(x, "RETRY_IDS")], undefined, "a failure does not requeue a dead-lettered file");

  broken = false;
  file._state.lastUpdated = new Date("2026-12-05T12:00:00.000Z");
  assert.equal(x.ctx.syncChats().written, 1);
  assert.equal(x.store[stateKey(x, "DEAD_LETTER")], undefined);
});

test("a GitHub rate limit stops the run, records the wait and does not count against the file", () => {
  let now = Date.parse("2026-12-03T00:00:00.000Z");
  let limited = true;
  const github = createMockGitHub({
    onRequest(req) {
      if (limited && req.method === "put") return [429, { message: "Too many requests" }, { "Retry-After": "120" }];
      return null;
    },
  });
  const x = harness([paste("ONE"), paste("TWO")], { github, nowFn: () => now });
  const first = x.ctx.syncChats();
  assert.equal(first.stoppedEarly, true);
  assert.equal(first.failed, 0);
  assert.equal(x.store[stateKey(x, "RETRY_IDS")], undefined);
  assert.equal(Number(x.store.GITHUB_PAUSE_UNTIL), now + 120_000);

  limited = false;
  const callsBefore = github.calls.length;
  now += 60_000;
  const waiting = x.ctx.syncChats();
  assert.equal(waiting.stoppedEarly, true);
  assert.equal(github.calls.length, callsBefore, "no GitHub calls while waiting");

  now += 61_000;
  assert.equal(x.ctx.syncChats().written, 2);
  assert.equal(x.store.GITHUB_PAUSE_UNTIL, undefined);
});

test("a 403 with an exhausted rate limit waits until the reset time", () => {
  const now = Date.parse("2026-12-03T00:00:00.000Z");
  const reset = Math.floor(now / 1000) + 600;
  const github = createMockGitHub({
    onRequest(req) {
      if (req.method === "put") {
        return [403, { message: "API rate limit exceeded" }, { "x-ratelimit-remaining": "0", "x-ratelimit-reset": String(reset) }];
      }
      return null;
    },
  });
  const x = harness([paste("ONE")], { github, nowFn: () => now });
  assert.equal(x.ctx.syncChats().failed, 0);
  assert.equal(Number(x.store.GITHUB_PAUSE_UNTIL), reset * 1000);
});

test("a 403 without rate-limit headers is an ordinary per-file failure", () => {
  const github = createMockGitHub({
    onRequest(req) {
      if (req.method === "put") return [403, { message: "Resource not accessible" }];
      return null;
    },
  });
  const x = harness([paste("ONE")], { github });
  const run = x.ctx.syncChats();
  assert.equal(run.failed, 1);
  assert.equal(x.store.GITHUB_PAUSE_UNTIL, undefined);
  assert.deepEqual(JSON.parse(x.store[stateKey(x, "RETRY_IDS")]), ["ONE"]);
});

test("a Drive error does not reload the branch tree", () => {
  const bad = paste("BAD", "2026-12-01T12:00:00.000Z", {
    getBytesOverride: () => {
      throw new Error("Drive could not read this file");
    },
  });
  const github = createMockGitHub();
  const x = harness([bad, paste("GOOD")], { github });
  x.ctx.syncChats();
  const treeLoads = github.calls.filter((req) => req.method === "get" && req.query.includes("recursive=1"));
  assert.equal(treeLoads.length, 1);
});

test("a branch deleted between runs is created again and every file is copied again", () => {
  const github = createMockGitHub();
  const x = harness([paste("ONE", "2026-12-01T12:00:00.000Z"), paste("TWO")], { github });
  assert.equal(x.ctx.syncChats().written, 2);
  github.refs.delete("drive2git-sync");

  const again = x.ctx.syncChats();
  assert.equal(again.written, 2);
  assert.ok(x.errors.some((line) => line.includes("was missing and has been created again")));
  assert.deepEqual(branchPaths(github), [
    "aistudio/pastes/sample-one--ONE.txt",
    "aistudio/pastes/sample-two--TWO.txt",
  ]);
});

test("a branch deleted during a run stops the run and the next run copies everything", () => {
  let deleteOnPut = true;
  const github = createMockGitHub({
    onRequest(req) {
      if (deleteOnPut && req.method === "put") {
        deleteOnPut = false;
        github.refs.delete("drive2git-sync");
        return [404, { message: "Branch not found" }];
      }
      return null;
    },
  });
  const files = [paste("ONE", "2026-12-01T12:00:00.000Z"), paste("TWO", "2026-12-01T13:00:00.000Z"), paste("THREE")];
  const x = harness(files, { github });
  const first = x.ctx.syncChats();
  assert.equal(first.stoppedEarly, true);
  assert.equal(first.failed, 1);

  const second = x.ctx.syncChats();
  assert.equal(second.stoppedEarly, false);
  assert.equal(branchPaths(github).length, 3);
  assert.equal(x.store[stateKey(x, "RETRY_IDS")], undefined);
});

test("a branch created by someone else between lookup and create is used", () => {
  const github = createMockGitHub({
    onRequest(req) {
      if (req.method === "post" && req.urlNoQuery.endsWith("/git/refs")) {
        github.refs.set("drive2git-sync", req.body.sha);
        return [422, { message: "Reference already exists" }];
      }
      return null;
    },
  });
  const x = harness([paste("ONE")], { github });
  assert.equal(x.ctx.syncChats().written, 1);
});

test("unreadable saved state is reported and kept aside", () => {
  const x = harness([paste("ONE")]);
  const key = stateKey(x, "RETRY_IDS");
  x.store[key] = "[not json";
  assert.equal(x.ctx.syncChats().written, 1);
  assert.equal(x.store[key + "_CORRUPT"], "[not json");
  assert.ok(x.errors.some((line) => line.includes("could not be read") && line.includes(key)));
});

test("an oversized stored retry list is trimmed instead of breaking every save", () => {
  const x = harness([paste("ONE")]);
  x.ctx.MAX_RETRY_PROPERTY_BYTES = 30;
  x.store[stateKey(x, "RETRY_IDS")] = JSON.stringify(["MISSING_1", "MISSING_2", "MISSING_3", "MISSING_4"]);
  const run = x.ctx.syncChats();
  assert.equal(run.written, 1);
  assert.ok(x.errors.some((line) => line.includes("over its size limit")));
  assert.equal(x.store[stateKey(x, "RETRY_IDS")], undefined);
});

test("changing OUTPUT_PREFIX warns once about files left under the old prefix", () => {
  const x = harness([paste("ONE")]);
  x.ctx.syncChats();
  assert.ok(!x.errors.some((line) => line.includes("OUTPUT_PREFIX changed")));
  x.store.OUTPUT_PREFIX = "archive/";
  x.ctx.syncChats();
  x.ctx.syncChats();
  assert.equal(x.errors.filter((line) => line.includes("OUTPUT_PREFIX changed")).length, 1);
});

test("a file written later in the cursor's millisecond is still copied", () => {
  const x = harness([paste("MMM")]);
  assert.equal(x.ctx.syncChats().written, 1);
  assert.deepEqual(JSON.parse(x.store[stateKey(x, "CURSOR")]), [WHEN, "MMM"]);
  x.drive.addFile(paste("AAA"));
  assert.equal(x.ctx.syncChats().written, 1);
  assert.deepEqual(JSON.parse(x.store[stateKey(x, "CURSOR")]), [WHEN, "MMM"]);
});
