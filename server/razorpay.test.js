import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import {
  configuredPlanKey,
  getVerifiedCycle,
  razorpayBillingConfigured,
  razorpayPlanMatches,
  resolveRazorpaySubscription,
  verifyRazorpayCheckoutSignature,
  verifyRazorpayWebhookSignature,
} from "./razorpay.js";

const env = {
  RAZORPAY_KEY_ID: "rzp_test_id",
  RAZORPAY_KEY_SECRET: "test-key-secret",
  RAZORPAY_WEBHOOK_SECRET: "test-webhook-secret",
  RAZORPAY_MONTHLY_PLAN_ID: "plan_monthly",
  RAZORPAY_YEARLY_PLAN_ID: "plan_yearly",
};

test("billing is enabled only with complete Razorpay credentials and both plan IDs", () => {
  assert.equal(razorpayBillingConfigured(env), true);
  assert.equal(razorpayBillingConfigured({ ...env, RAZORPAY_YEARLY_PLAN_ID: "" }), false);
});

test("configured Razorpay plan IDs map only to their paid plan keys", () => {
  assert.equal(configuredPlanKey("plan_monthly", env), "premium_monthly");
  assert.equal(configuredPlanKey("plan_yearly", env), "premium_yearly");
  assert.equal(configuredPlanKey("unrecognized", env), null);
});

test("Razorpay plans must match INR amounts and billing interval", () => {
  assert.equal(razorpayPlanMatches({ item: { amount: 30000, currency: "INR" }, period: "monthly", interval: 1 }, "premium_monthly"), true);
  assert.equal(razorpayPlanMatches({ item: { amount: 250000, currency: "INR" }, period: "yearly", interval: 1 }, "premium_yearly"), true);
  assert.equal(razorpayPlanMatches({ item: { amount: 30000, currency: "USD" }, period: "monthly", interval: 1 }, "premium_monthly"), false);
  assert.equal(razorpayPlanMatches({ item: { amount: 300000, currency: "INR" }, period: "monthly", interval: 1 }, "premium_monthly"), false);
});

test("checkout and raw webhook signatures use constant-time HMAC verification", () => {
  const paymentId = "pay_123";
  const subscriptionId = "sub_456";
  const checkoutSignature = crypto.createHmac("sha256", env.RAZORPAY_KEY_SECRET).update(`${paymentId}|${subscriptionId}`).digest("hex");
  assert.equal(verifyRazorpayCheckoutSignature({ paymentId, subscriptionId, signature: checkoutSignature, keySecret: env.RAZORPAY_KEY_SECRET }), true);
  assert.equal(verifyRazorpayCheckoutSignature({ paymentId, subscriptionId, signature: "0".repeat(64), keySecret: env.RAZORPAY_KEY_SECRET }), false);

  const body = Buffer.from('{"event":"subscription.charged"}');
  const webhookSignature = crypto.createHmac("sha256", env.RAZORPAY_WEBHOOK_SECRET).update(body).digest("hex");
  assert.equal(verifyRazorpayWebhookSignature({ rawBody: body, signature: webhookSignature, webhookSecret: env.RAZORPAY_WEBHOOK_SECRET }), true);
  assert.equal(verifyRazorpayWebhookSignature({ rawBody: Buffer.from("tampered"), signature: webhookSignature, webhookSecret: env.RAZORPAY_WEBHOOK_SECRET }), false);
});

test("provider subscription must match its plan, account note, paid state, and valid billing cycle", () => {
  const now = Date.parse("2026-12-19T00:00:00.000Z");
  const currentStart = Math.floor(Date.parse("2026-12-01T00:00:00.000Z") / 1000);
  const currentEnd = Math.floor(Date.parse("2027-01-01T00:00:00.000Z") / 1000);
  const subscription = {
    id: "sub_456",
    plan_id: "plan_monthly",
    status: "active",
    paid_count: 1,
    current_start: currentStart,
    current_end: currentEnd,
    notes: { intelaura_user_id: "9" },
  };
  assert.deepEqual(resolveRazorpaySubscription(subscription, env, now), {
    planKey: "premium_monthly",
    userId: 9,
    status: "active",
    cycleStart: "2026-12-01T00:00:00.000Z",
    cycleEnd: "2027-01-01T00:00:00.000Z",
    providerSubscriptionId: "sub_456",
  });
  assert.equal(resolveRazorpaySubscription({ ...subscription, paid_count: 0 }, env, now).status, "canceled");
  assert.equal(resolveRazorpaySubscription({ ...subscription, plan_id: "other" }, env, now), null);
  assert.equal(getVerifiedCycle({ current_start: currentStart, current_end: currentStart + 10 * 86400 }, "premium_monthly", now), null);
});
