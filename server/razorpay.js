import crypto from "node:crypto";

export const RAZORPAY_PLAN_ENV = Object.freeze({
  premium_monthly: "RAZORPAY_MONTHLY_PLAN_ID",
  premium_yearly: "RAZORPAY_YEARLY_PLAN_ID",
});

export function razorpayBillingConfigured(env = process.env) {
  return Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET && env.RAZORPAY_WEBHOOK_SECRET && env[RAZORPAY_PLAN_ENV.premium_monthly] && env[RAZORPAY_PLAN_ENV.premium_yearly]);
}

function safeCompareHex(expected, provided) {
  if (typeof provided !== "string" || !/^[a-f\d]{64}$/i.test(provided)) return false;
  const received = Buffer.from(provided, "hex");
  return received.length === expected.length && crypto.timingSafeEqual(received, expected);
}

export function verifyRazorpayCheckoutSignature({ paymentId, subscriptionId, signature, keySecret }) {
  if (!paymentId || !subscriptionId || !keySecret) return false;
  const expected = crypto.createHmac("sha256", keySecret).update(`${paymentId}|${subscriptionId}`).digest();
  return safeCompareHex(expected, signature);
}

export function verifyRazorpayWebhookSignature({ rawBody, signature, webhookSecret }) {
  if (!Buffer.isBuffer(rawBody) || !webhookSecret) return false;
  const expected = crypto.createHmac("sha256", webhookSecret).update(rawBody).digest();
  return safeCompareHex(expected, signature);
}

export function configuredPlanKey(providerPlanId, env = process.env) {
  if (!providerPlanId) return null;
  for (const [planKey, envKey] of Object.entries(RAZORPAY_PLAN_ENV)) {
    if (env[envKey] && env[envKey] === providerPlanId) return planKey;
  }
  return null;
}

export function razorpayPlanMatches(plan, planKey) {
  const expected = {
    premium_monthly: { amount: 30000, period: "monthly" },
    premium_yearly: { amount: 250000, period: "yearly" },
  }[planKey];
  return Boolean(expected && plan?.item?.amount === expected.amount && plan?.item?.currency === "INR" && plan?.period === expected.period && plan?.interval === 1);
}

export function getVerifiedCycle(subscription, planKey, now = Date.now()) {
  const start = Number(subscription?.current_start);
  const end = Number(subscription?.current_end);
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || end <= start) return null;
  const startDate = new Date(start * 1000);
  const endDate = new Date(end * 1000);
  const duration = (end - start) / 86400;
  const minDuration = planKey === "premium_yearly" ? 330 : 25;
  if (duration < minDuration || startDate.getTime() > now + 5 * 60 * 1000 || endDate.getTime() <= now) return null;
  return { cycleStart: startDate.toISOString(), cycleEnd: endDate.toISOString() };
}

export function resolveRazorpaySubscription(subscription, env = process.env, now = Date.now()) {
  const planKey = configuredPlanKey(subscription?.plan_id, env);
  const userId = Number(subscription?.notes?.intelaura_user_id);
  if (!planKey || !Number.isSafeInteger(userId) || userId <= 0) return null;
  const cycle = getVerifiedCycle(subscription, planKey, now);
  if (!cycle) return null;
  const active = subscription.status === "active" && Number(subscription.paid_count) > 0;
  return {
    planKey,
    userId,
    status: active ? "active" : subscription.status === "halted" || subscription.status === "pending" ? "past_due" : "canceled",
    cycleStart: cycle.cycleStart,
    cycleEnd: cycle.cycleEnd,
    providerSubscriptionId: String(subscription.id || ""),
  };
}

export async function razorpayRequest({ method, endpoint, body, env = process.env, fetchImpl = fetch }) {
  if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) throw new Error("Razorpay API credentials are not configured.");
  const auth = Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString("base64");
  const response = await fetchImpl(`https://api.razorpay.com/v1${endpoint}`, {
    method,
    headers: {
      Authorization: `Basic ${auth}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(15000),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const providerMessage = result?.error?.description || result?.error?.reason;
    throw new Error(providerMessage ? `Razorpay request failed: ${String(providerMessage).slice(0, 300)}` : `Razorpay request failed with HTTP ${response.status}.`);
  }
  return result;
}
