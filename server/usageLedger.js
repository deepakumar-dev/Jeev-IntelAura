import { PLAN_LIMIT_KEYS, activePlan, usagePeriodKey } from "./subscriptionPolicy.js";

const USAGE_FEATURES = new Set(Object.keys(PLAN_LIMIT_KEYS));

export function createWriteTransactionQueue() {
  let tail = Promise.resolve();
  return function withWriteTransaction(operation) {
    const current = tail.then(operation, operation);
    tail = current.then(() => undefined, () => undefined);
    return current;
  };
}

export function createUsageLedger({ db, getSubscription, withWriteTransaction = createWriteTransactionQueue() }) {
  async function readUsageSnapshot(userId, now = new Date()) {
    return withWriteTransaction(async () => {
      const subscription = await getSubscription(userId);
      const plan = activePlan(subscription, now);
      const usage = {};
      for (const feature of USAGE_FEATURES) {
        const periodKey = usagePeriodKey(feature, {
          cycleStart: subscription.cycle_start,
          cycleEnd: subscription.cycle_end,
          now,
        });
        const limit = plan.limits[PLAN_LIMIT_KEYS[feature]];
        if (!periodKey || limit === undefined) {
          usage[feature] = { tracked: false, limit: limit ?? null, used: 0, remaining: limit ?? null };
          continue;
        }
        const result = await db.execute({
          sql: "SELECT COALESCE(SUM(units), 0) AS used FROM usage_events WHERE user_id = ? AND feature = ? AND period_key = ? AND status IN ('reserved', 'completed')",
          args: [userId, feature, periodKey],
        });
        const used = Number(result.rows[0]?.used || 0);
        usage[feature] = { tracked: true, limit, used, remaining: Math.max(0, limit - used) };
      }
      return { plan, subscription, usage };
    });
  }

  async function reserveUsage({ userId, feature, idempotencyKey, units = 1, now = new Date() }) {
    if (!USAGE_FEATURES.has(feature) || !Number.isSafeInteger(units) || units < 1 || units > 50 || typeof idempotencyKey !== "string" || !/^[a-zA-Z0-9._:-]{8,128}$/.test(idempotencyKey)) {
      return { allowed: false, error: "A valid usage reservation is required." };
    }
    return withWriteTransaction(async () => {
      const tx = await db.transaction("write");
      try {
      await tx.execute({
        sql: "UPDATE usage_events SET status = 'released', updated_at = CURRENT_TIMESTAMP WHERE status = 'reserved' AND created_at < datetime('now', '-1 hour')",
      });
      const subscription = await getSubscription(userId, tx);
      const plan = activePlan(subscription, now);
      const periodKey = usagePeriodKey(feature, {
        cycleStart: subscription.cycle_start,
        cycleEnd: subscription.cycle_end,
        now,
      });
      const limit = plan.limits[PLAN_LIMIT_KEYS[feature]];
      if (!periodKey || limit === undefined || limit <= 0) {
        await tx.rollback();
        return { allowed: false, plan, limit: limit ?? 0, used: 0, feature, error: "This feature is not included in your current plan." };
      }

      const existing = await tx.execute({
        sql: "SELECT id, units, status, result_json FROM usage_events WHERE user_id = ? AND feature = ? AND idempotency_key = ?",
        args: [userId, feature, idempotencyKey],
      });
      if (existing.rows.length) {
        const event = existing.rows[0];
        if (event.status === "completed") {
          await tx.commit();
          return { allowed: true, replay: true, completed: true, result: event.result_json ? JSON.parse(event.result_json) : null, eventId: Number(event.id), plan, limit, feature };
        }
        if (event.status === "reserved") {
          await tx.commit();
          return { allowed: true, replay: true, pending: true, eventId: Number(event.id), plan, limit, feature };
        }
      }

      const usedResult = await tx.execute({
        sql: "SELECT COALESCE(SUM(units), 0) AS used FROM usage_events WHERE user_id = ? AND feature = ? AND period_key = ? AND status IN ('reserved', 'completed')",
        args: [userId, feature, periodKey],
      });
      const used = Number(usedResult.rows[0]?.used || 0);
      if (used + units > limit) {
        await tx.rollback();
        return { allowed: false, plan, limit, used, remaining: Math.max(0, limit - used), feature };
      }

      let eventId;
      if (existing.rows.length) {
        eventId = Number(existing.rows[0].id);
        await tx.execute({
          sql: "UPDATE usage_events SET period_key = ?, units = ?, status = 'reserved', result_json = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
          args: [periodKey, units, eventId],
        });
      } else {
        const inserted = await tx.execute({
          sql: "INSERT INTO usage_events (user_id, feature, period_key, units, status, idempotency_key) VALUES (?, ?, ?, ?, 'reserved', ?)",
          args: [userId, feature, periodKey, units, idempotencyKey],
        });
        eventId = Number(inserted.lastInsertRowid);
      }
        await tx.commit();
        return { allowed: true, replay: false, eventId, feature, periodKey, plan, limit, used };
      } catch (error) {
        try { await tx.rollback(); } catch { /* transaction may already have rolled back */ }
        throw error;
      }
    });
  }

  async function settleUsage(eventId, result = null) {
    await withWriteTransaction(() => db.execute({
      sql: "UPDATE usage_events SET status = 'completed', result_json = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status = 'reserved'",
      args: [result === null ? null : JSON.stringify(result).slice(0, 100000), eventId],
    }));
  }

  async function releaseUsage(eventId) {
    if (!eventId) return;
    await withWriteTransaction(() => db.execute({
      sql: "UPDATE usage_events SET status = 'released', result_json = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status = 'reserved'",
      args: [eventId],
    }));
  }

  return { readUsageSnapshot, reserveUsage, settleUsage, releaseUsage };
}
