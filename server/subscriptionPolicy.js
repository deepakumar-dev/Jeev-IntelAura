export const PLAN_DEFINITIONS = Object.freeze({
  free: Object.freeze({
    key: "free",
    name: "Free",
    price: 0,
    billing: "monthly",
    limits: Object.freeze({
      chatMessages: 60,
      imageUploads: 7,
      imageGenerations: 5,
      imageEdits: 5,
      videoAnalyses: 5,
      videoGenerations: 0,
      imageBytes: 5 * 1024 * 1024,
      videoBytes: 25 * 1024 * 1024,
      videoDurationSeconds: 60,
    }),
  }),
  premium_monthly: Object.freeze({
    key: "premium_monthly",
    name: "Premium Monthly",
    price: 300,
    billing: "monthly",
    limits: Object.freeze({
      chatMessages: 300,
      imageUploads: 50,
      imageGenerations: 20,
      imageEdits: 20,
      videoAnalyses: 20,
      videoGenerations: 5,
      imageBytes: 20 * 1024 * 1024,
      videoBytes: 50 * 1024 * 1024,
      videoDurationSeconds: 300,
    }),
  }),
  premium_yearly: Object.freeze({
    key: "premium_yearly",
    name: "Premium Yearly",
    price: 2500,
    billing: "yearly",
    monthlyEquivalent: 2500 / 12,
    annualSavings: 1100,
    limits: Object.freeze({
      chatMessages: 300,
      imageUploads: 50,
      imageGenerations: 20,
      imageEdits: 20,
      videoAnalyses: 20,
      videoGenerations: 5,
      imageBytes: 20 * 1024 * 1024,
      videoBytes: 50 * 1024 * 1024,
      videoDurationSeconds: 300,
    }),
  }),
});

export const DAILY_USAGE = Object.freeze(new Set([
  "chat_messages",
  "image_uploads",
  "image_generations",
  "image_edits",
  "video_analyses",
]));

export const PLAN_LIMIT_KEYS = Object.freeze({
  chat_messages: "chatMessages",
  image_uploads: "imageUploads",
  image_generations: "imageGenerations",
  image_edits: "imageEdits",
  video_analyses: "videoAnalyses",
  video_generations: "videoGenerations",
});

export function kolkataDayKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const value = Object.fromEntries(parts.map(({ type, value: part }) => [type, part]));
  return `daily:${value.year}-${value.month}-${value.day}`;
}

function addUtcMonths(date, months) {
  const source = new Date(date);
  const targetMonth = source.getUTCMonth() + months;
  const year = source.getUTCFullYear() + Math.floor(targetMonth / 12);
  const month = ((targetMonth % 12) + 12) % 12;
  const day = source.getUTCDate();
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  source.setUTCFullYear(year, month, Math.min(day, lastDay));
  return source;
}

export function billingMonthWindow(cycleStartValue, cycleEndValue, nowValue = new Date()) {
  const cycleStart = new Date(cycleStartValue);
  const cycleEnd = new Date(cycleEndValue);
  const now = new Date(nowValue);
  if (![cycleStart, cycleEnd, now].every((date) => Number.isFinite(date.getTime())) || cycleEnd <= cycleStart || now < cycleStart || now >= cycleEnd) {
    return null;
  }

  let monthIndex = Math.max(0, (now.getUTCFullYear() - cycleStart.getUTCFullYear()) * 12 + now.getUTCMonth() - cycleStart.getUTCMonth());
  let start = addUtcMonths(cycleStart, monthIndex);
  while (start > now && monthIndex > 0) {
    monthIndex -= 1;
    start = addUtcMonths(cycleStart, monthIndex);
  }
  let end = addUtcMonths(cycleStart, monthIndex + 1);
  if (end > cycleEnd) end = cycleEnd;
  return { start, end, key: `billing-month:${start.toISOString()}` };
}

export function usagePeriodKey(feature, { cycleStart, cycleEnd, now = new Date() } = {}) {
  if (DAILY_USAGE.has(feature)) return kolkataDayKey(now);
  if (feature === "video_generations") {
    const window = billingMonthWindow(cycleStart, cycleEnd, now);
    return window?.key || null;
  }
  return null;
}

export function activePlan(subscription, now = new Date()) {
  if (!subscription || subscription.status !== "active" || !PLAN_DEFINITIONS[subscription.plan_key]) return PLAN_DEFINITIONS.free;
  if (subscription.plan_key === "free") return PLAN_DEFINITIONS.free;
  const cycleEnd = subscription.cycle_end ? new Date(subscription.cycle_end) : null;
  const cycleStart = subscription.cycle_start ? new Date(subscription.cycle_start) : null;
  if (!cycleStart || !cycleEnd || !Number.isFinite(cycleStart.getTime()) || !Number.isFinite(cycleEnd.getTime()) || now < cycleStart || now >= cycleEnd) return PLAN_DEFINITIONS.free;
  return PLAN_DEFINITIONS[subscription.plan_key];
}
