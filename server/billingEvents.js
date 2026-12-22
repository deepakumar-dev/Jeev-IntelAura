export function createBillingEventProcessor({ db, withWriteTransaction }) {
  return async function processBillingEvent({ eventId, userId, planKey, status, cycleStart, cycleEnd, provider, providerSubscriptionId }) {
    return withWriteTransaction(async () => {
      const tx = await db.transaction("write");
      try {
        const insertedEvent = await tx.execute({
          sql: "INSERT OR IGNORE INTO billing_webhook_events (event_id) VALUES (?)",
          args: [eventId],
        });
        if (Number(insertedEvent.rowsAffected) === 0) {
          await tx.commit();
          return { duplicate: true };
        }
        await tx.execute({
          sql: `INSERT INTO user_subscriptions (user_id, plan_key, status, cycle_start, cycle_end, provider, provider_subscription_id, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
                ON CONFLICT(user_id) DO UPDATE SET plan_key=excluded.plan_key, status=excluded.status, cycle_start=excluded.cycle_start, cycle_end=excluded.cycle_end, provider=excluded.provider, provider_subscription_id=excluded.provider_subscription_id, updated_at=CURRENT_TIMESTAMP`,
          args: [userId, planKey, status, cycleStart, cycleEnd, provider, providerSubscriptionId],
        });
        await tx.commit();
        return { duplicate: false };
      } catch (error) {
        try { await tx.rollback(); } catch { /* transaction may already have rolled back */ }
        throw error;
      }
    });
  };
}
