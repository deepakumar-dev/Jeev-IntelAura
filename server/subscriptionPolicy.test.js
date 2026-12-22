import test from "node:test";
import assert from "node:assert/strict";
import {
  PLAN_DEFINITIONS,
  activePlan,
  billingMonthWindow,
  kolkataDayKey,
  usagePeriodKey,
} from "./subscriptionPolicy.js";

const DAY = 24 * 60 * 60 * 1000;

test("Free plan allowances are exact and do not include video generation", () => {
  assert.deepEqual(PLAN_DEFINITIONS.free.limits, {
    chatMessages: 60,
    imageUploads: 7,
    imageGenerations: 5,
    imageEdits: 5,
    videoAnalyses: 5,
    videoGenerations: 0,
    imageBytes: 5 * 1024 * 1024,
    videoBytes: 25 * 1024 * 1024,
    videoDurationSeconds: 60,
  });
});

test("Premium Monthly and Yearly have equal daily and video allowances", () => {
  const monthly = PLAN_DEFINITIONS.premium_monthly;
  const yearly = PLAN_DEFINITIONS.premium_yearly;
  assert.equal(monthly.price, 300);
  assert.equal(yearly.price, 2500);
  assert.equal(yearly.annualSavings, 1100);
  assert.deepEqual(monthly.limits, yearly.limits);
  assert.deepEqual(
    [monthly.limits.chatMessages, monthly.limits.imageUploads, monthly.limits.imageGenerations, monthly.limits.imageEdits, monthly.limits.videoAnalyses, monthly.limits.videoGenerations],
    [300, 50, 20, 20, 20, 5],
  );
});

test("Asia/Kolkata daily period changes at midnight, not UTC midnight", () => {
  assert.equal(kolkataDayKey(new Date("2026-12-19T18:29:59.999Z")), "daily:2026-12-19");
  assert.equal(kolkataDayKey(new Date("2026-12-19T18:30:00.000Z")), "daily:2026-12-20");
  assert.equal(usagePeriodKey("chat_messages", { now: new Date("2026-12-19T18:30:00.000Z") }), "daily:2026-12-20");
});

test("video-generation period follows billing month anniversaries", () => {
  const cycleStart = "2026-01-31T12:00:00.000Z";
  const cycleEnd = "2027-01-31T12:00:00.000Z";
  const febWindow = billingMonthWindow(cycleStart, cycleEnd, new Date("2026-03-10T12:00:00.000Z"));
  assert.equal(febWindow.start.toISOString(), "2026-02-28T12:00:00.000Z");
  assert.equal(febWindow.end.toISOString(), "2026-03-31T12:00:00.000Z");

  const marchWindow = billingMonthWindow(cycleStart, cycleEnd, new Date("2026-04-01T12:00:00.000Z"));
  assert.equal(marchWindow.start.toISOString(), "2026-03-31T12:00:00.000Z");
  assert.equal(marchWindow.end.toISOString(), "2026-04-30T12:00:00.000Z");
});

test("yearly subscription video allowance resets monthly within its annual cycle", () => {
  const subscription = {
    plan_key: "premium_yearly",
    status: "active",
    cycle_start: "2026-01-15T00:00:00.000Z",
    cycle_end: "2027-01-15T00:00:00.000Z",
  };
  assert.equal(activePlan(subscription, new Date("2026-07-14T23:59:59.999Z")).key, "premium_yearly");
  assert.equal(
    usagePeriodKey("video_generations", {
      cycleStart: subscription.cycle_start,
      cycleEnd: subscription.cycle_end,
      now: new Date("2026-07-16T00:00:00.000Z"),
    }),
    "billing-month:2026-07-15T00:00:00.000Z",
  );
  assert.equal(activePlan(subscription, new Date("2027-01-15T00:00:00.000Z")).key, "free");
});

test("invalid, inactive, and expired paid subscriptions resolve to Free", () => {
  const start = new Date(Date.now() - DAY);
  const end = new Date(Date.now() + DAY);
  assert.equal(activePlan(null).key, "free");
  assert.equal(activePlan({ plan_key: "premium_monthly", status: "past_due", cycle_start: start, cycle_end: end }).key, "free");
  assert.equal(activePlan({ plan_key: "premium_monthly", status: "active", cycle_start: new Date(Date.now() - 3 * DAY), cycle_end: start }).key, "free");
});
