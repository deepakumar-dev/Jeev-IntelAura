import test from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@libsql/client";
import { createUsageLedger } from "./usageLedger.js";

async function withLedger(run, planKey = "free") {
  const db = createClient({ url: "file::memory:" });
  await db.execute("CREATE TABLE user_subscriptions (user_id INTEGER PRIMARY KEY, plan_key TEXT, status TEXT, cycle_start TEXT, cycle_end TEXT)");
  await db.execute("CREATE TABLE usage_events (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, feature TEXT NOT NULL, period_key TEXT NOT NULL, units INTEGER NOT NULL, status TEXT NOT NULL, idempotency_key TEXT NOT NULL, result_json TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP, UNIQUE(user_id, feature, idempotency_key))");
  const cycleStart = "2026-01-15T00:00:00.000Z";
  const cycleEnd = planKey === "premium_yearly" ? "2027-01-15T00:00:00.000Z" : "2026-02-15T00:00:00.000Z";
  await db.execute({
    sql: "INSERT INTO user_subscriptions (user_id, plan_key, status, cycle_start, cycle_end) VALUES (1, ?, 'active', ?, ?)",
    args: [planKey, cycleStart, cycleEnd],
  });
  const getSubscription = async (userId, executor = db) => {
    const result = await executor.execute({ sql: "SELECT plan_key, status, cycle_start, cycle_end FROM user_subscriptions WHERE user_id = ?", args: [userId] });
    return result.rows[0] || { plan_key: "free", status: "active" };
  };
  const ledger = createUsageLedger({ db, getSubscription });
  try {
    await run({ db, ledger, cycleStart, cycleEnd });
  } finally {
    await db.close();
  }
}

test("Free image-upload reservations enforce the limit and report pending units", async () => {
  await withLedger(async ({ ledger }) => {
    const now = new Date("2026-12-19T10:00:00.000Z");
    for (let index = 0; index < 7; index += 1) {
      const result = await ledger.reserveUsage({ userId: 1, feature: "image_uploads", idempotencyKey: `free-image-${index}`, now });
      assert.equal(result.allowed, true);
    }
    const denied = await ledger.reserveUsage({ userId: 1, feature: "image_uploads", idempotencyKey: "free-image-denied", now });
    assert.equal(denied.allowed, false);
    assert.equal(denied.remaining, 0);
    const snapshot = await ledger.readUsageSnapshot(1, now);
    assert.equal(snapshot.usage.image_uploads.used, 7);
    assert.equal(snapshot.usage.image_uploads.remaining, 0);
  });
});

test("Premium Monthly and Yearly reserve only five video generations per billing month", async (t) => {
  for (const planKey of ["premium_monthly", "premium_yearly"]) {
    await t.test(planKey, async () => withLedger(async ({ db, ledger }) => {
      const now = new Date("2026-01-20T12:00:00.000Z");
      for (let index = 0; index < 5; index += 1) {
        assert.equal((await ledger.reserveUsage({ userId: 1, feature: "video_generations", idempotencyKey: `${planKey}-video-${index}`, now })).allowed, true);
      }
      const denied = await ledger.reserveUsage({ userId: 1, feature: "video_generations", idempotencyKey: `${planKey}-video-denied`, now });
      assert.equal(denied.allowed, false);
      if (planKey === "premium_monthly") {
        await db.execute({ sql: "UPDATE user_subscriptions SET cycle_start = ?, cycle_end = ? WHERE user_id = 1", args: ["2026-02-15T00:00:00.000Z", "2026-03-15T00:00:00.000Z"] });
      }
      const nextMonth = new Date("2026-02-16T00:00:00.000Z");
      assert.equal((await ledger.reserveUsage({ userId: 1, feature: "video_generations", idempotencyKey: `${planKey}-video-next-cycle`, now: nextMonth })).allowed, true);
    }, planKey));
  }
});

test("idempotent reservations replay pending/completed results and failed work can be retried", async () => {
  await withLedger(async ({ ledger }) => {
    const now = new Date("2026-12-19T10:00:00.000Z");
    const first = await ledger.reserveUsage({ userId: 1, feature: "image_generations", idempotencyKey: "same-image-request", now });
    const pending = await ledger.reserveUsage({ userId: 1, feature: "image_generations", idempotencyKey: "same-image-request", now });
    assert.equal(pending.pending, true);
    assert.equal(pending.eventId, first.eventId);

    await ledger.settleUsage(first.eventId, { image: { id: "asset-1" } });
    const replay = await ledger.reserveUsage({ userId: 1, feature: "image_generations", idempotencyKey: "same-image-request", now });
    assert.equal(replay.completed, true);
    assert.deepEqual(replay.result, { image: { id: "asset-1" } });

    const failed = await ledger.reserveUsage({ userId: 1, feature: "image_edits", idempotencyKey: "failed-edit-request", now });
    await ledger.releaseUsage(failed.eventId);
    const retry = await ledger.reserveUsage({ userId: 1, feature: "image_edits", idempotencyKey: "failed-edit-request", now });
    assert.equal(retry.allowed, true);
    assert.equal(retry.eventId, failed.eventId);
  });
});

test("concurrent Free requests cannot oversubscribe a daily allowance", async () => {
  await withLedger(async ({ ledger }) => {
    const now = new Date("2026-12-19T10:00:00.000Z");
    const results = await Promise.all(Array.from({ length: 20 }, (_, index) => ledger.reserveUsage({
      userId: 1,
      feature: "image_uploads",
      idempotencyKey: `concurrent-image-${index}`,
      now,
    })));
    assert.equal(results.filter((result) => result.allowed).length, 7);
    assert.equal(results.filter((result) => !result.allowed).length, 13);
  });
});

test("plan entitlement is resolved from stored subscription state", async () => {
  await withLedger(async ({ db, ledger }) => {
    const result = await ledger.reserveUsage({ userId: 1, feature: "video_generations", idempotencyKey: "free-video-denied", now: new Date("2026-01-20T12:00:00.000Z") });
    assert.equal(result.allowed, false);
    assert.equal(result.plan.key, "free");
    await db.execute({ sql: "UPDATE user_subscriptions SET plan_key = 'premium_monthly' WHERE user_id = 1", args: [] });
    const paid = await ledger.reserveUsage({ userId: 1, feature: "video_generations", idempotencyKey: "paid-video-allowed", now: new Date("2026-01-20T12:00:00.000Z") });
    assert.equal(paid.allowed, true);
    assert.equal(paid.plan.key, "premium_monthly");
  });
});
