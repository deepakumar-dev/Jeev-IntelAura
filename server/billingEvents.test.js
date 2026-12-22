import test from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@libsql/client";
import { createWriteTransactionQueue } from "./usageLedger.js";
import { createBillingEventProcessor } from "./billingEvents.js";

test("billing event replay is idempotent and cannot overwrite a settled subscription", async () => {
  const db = createClient({ url: "file::memory:" });
  await db.execute("CREATE TABLE billing_webhook_events (event_id TEXT PRIMARY KEY, received_at TEXT DEFAULT CURRENT_TIMESTAMP)");
  await db.execute("CREATE TABLE user_subscriptions (user_id INTEGER PRIMARY KEY, plan_key TEXT, status TEXT, cycle_start TEXT, cycle_end TEXT, provider TEXT, provider_subscription_id TEXT, updated_at TEXT)");
  const processBillingEvent = createBillingEventProcessor({ db, withWriteTransaction: createWriteTransactionQueue() });
  try {
    const event = {
      eventId: "provider-event-0001",
      userId: 7,
      planKey: "premium_monthly",
      status: "active",
      cycleStart: "2026-01-15T00:00:00.000Z",
      cycleEnd: "2026-02-15T00:00:00.000Z",
      provider: "test-provider",
      providerSubscriptionId: "subscription-7",
    };
    assert.deepEqual(await processBillingEvent(event), { duplicate: false });
    assert.deepEqual(await processBillingEvent({ ...event, planKey: "free", status: "canceled", cycleStart: null, cycleEnd: null }), { duplicate: true });
    const result = await db.execute({ sql: "SELECT plan_key, status FROM user_subscriptions WHERE user_id = ?", args: [7] });
    assert.equal(result.rows[0].plan_key, "premium_monthly");
    assert.equal(result.rows[0].status, "active");
  } finally {
    await db.close();
  }
});
