import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Check, Clock3, Crown, ExternalLink, Gauge, ShieldCheck, Sparkles } from "lucide-react";
import { apiRequest } from "../lib/api";
import "./Subscription.css";

type Plan = {
  key: "free" | "premium_monthly" | "premium_yearly";
  name: string;
  price: number;
  billing: "monthly" | "yearly";
  monthlyEquivalent?: number;
  annualSavings?: number;
  limits: Record<string, number>;
};
type Usage = { tracked: boolean; limit: number | null; used: number; remaining: number | null };
type UsageData = {
  plan: { key: Plan["key"]; name: string; price: number; billing: Plan["billing"] };
  subscription: { status: string; cycleStart: string | null; cycleEnd: string | null; provider: string | null; providerSubscriptionId: string | null };
  resetTimezone: string;
  dailyPeriod: string | null;
  usage: Record<string, Usage>;
  standardFeatures: string;
};
type Catalog = { plans: Plan[]; billingConfigured: boolean; razorpayKeyId: string | null; portalUrl: string | null };
type PaidPlanKey = "premium_monthly" | "premium_yearly";

const fallbackCatalog: Catalog = {
  billingConfigured: false,
  razorpayKeyId: null,
  portalUrl: null,
  plans: [
    { key: "free", name: "Free", price: 0, billing: "monthly", limits: { chatMessages: 60, imageUploads: 7, imageGenerations: 5, imageEdits: 5, videoAnalyses: 5, videoGenerations: 0, imageBytes: 5 * 1024 * 1024, videoBytes: 25 * 1024 * 1024, videoDurationSeconds: 60 } },
    { key: "premium_monthly", name: "Premium Monthly", price: 300, billing: "monthly", limits: { chatMessages: 300, imageUploads: 50, imageGenerations: 20, imageEdits: 20, videoAnalyses: 20, videoGenerations: 5, imageBytes: 20 * 1024 * 1024, videoBytes: 50 * 1024 * 1024, videoDurationSeconds: 300 } },
    { key: "premium_yearly", name: "Premium Yearly", price: 2500, billing: "yearly", monthlyEquivalent: 2500 / 12, annualSavings: 1100, limits: { chatMessages: 300, imageUploads: 50, imageGenerations: 20, imageEdits: 20, videoAnalyses: 20, videoGenerations: 5, imageBytes: 20 * 1024 * 1024, videoBytes: 50 * 1024 * 1024, videoDurationSeconds: 300 } },
  ],
};

type RazorpayCheckoutResult = {
  razorpay_payment_id: string;
  razorpay_subscription_id: string;
  razorpay_signature: string;
};

type RazorpayCheckoutOptions = {
  key: string;
  subscription_id: string;
  name: string;
  description: string;
  prefill: { name: string; email: string };
  theme: { color: string };
  handler: (result: RazorpayCheckoutResult) => void;
  modal: { ondismiss: () => void };
};

type RazorpayCheckout = { open: () => void };
type RazorpayConstructor = new (options: RazorpayCheckoutOptions) => RazorpayCheckout;

declare global {
  interface Window { Razorpay?: RazorpayConstructor }
}

const counters = [
  { key: "chat_messages", label: "Chat", unit: "messages", period: "daily" },
  { key: "image_uploads", label: "Image uploads & analysis", unit: "images", period: "daily" },
  { key: "video_analyses", label: "Video uploads & analysis", unit: "videos", period: "daily" },
];

const premiumIncludes = ["Premium Gemini model for Chat, Voice, Agents, coding and document analysis when configured", "Longer Chat context and responses", "Expanded daily image and video-analysis allowances", "Up to 20 MB per image upload", "Up to 50 MB and 5 minutes per video analysis"];

export default function Subscription() {
  const [usage, setUsage] = useState<UsageData | null>(null);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [billingNotice, setBillingNotice] = useState("");

  useEffect(() => {
    let active = true;
    Promise.allSettled([apiRequest<UsageData>("/api/usage"), apiRequest<Catalog>("/api/subscription/plans")])
      .then(([usageResult, catalogResult]) => {
        if (!active) return;
        if (usageResult.status === "fulfilled") setUsage(usageResult.value);
        else setError("Your plan allowances are shown below, but current usage could not be loaded. Make sure the IntelAura server is running and you are signed in.");
        if (catalogResult.status === "fulfilled") setCatalog(catalogResult.value);
        else {
          setCatalog(fallbackCatalog);
          if (usageResult.status === "fulfilled") setError("Showing available plans. Razorpay checkout and live usage require a running backend.");
        }
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const free = catalog?.plans.find((plan) => plan.key === "free");
  const monthly = catalog?.plans.find((plan) => plan.key === "premium_monthly");
  const yearly = catalog?.plans.find((plan) => plan.key === "premium_yearly");
  const activePlan = usage?.plan.key || "free";

  async function loadRazorpayCheckout() {
    if (window.Razorpay) return;
    await new Promise<void>((resolve, reject) => {
      const existing = document.querySelector<HTMLScriptElement>('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
      if (existing) {
        if (existing.dataset.loaded === "true" && window.Razorpay) { resolve(); return; }
        if (existing.dataset.failed === "true") { reject(new Error("Unable to load Razorpay checkout.")); return; }
        existing.addEventListener("load", () => resolve(), { once: true });
        existing.addEventListener("error", () => reject(new Error("Unable to load Razorpay checkout.")), { once: true });
        if (window.Razorpay) resolve();
        return;
      }
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.async = true;
      script.onload = () => { script.dataset.loaded = "true"; resolve(); };
      script.onerror = () => { script.dataset.failed = "true"; reject(new Error("Unable to load Razorpay checkout.")); };
      document.body.appendChild(script);
    });
  }

  async function beginCheckout(planKey: PaidPlanKey) {
    if (checkoutBusy || !catalog?.billingConfigured || !catalog.razorpayKeyId) return;
    setCheckoutBusy(true);
    setError("");
    setBillingNotice("");
    try {
      const checkout = await apiRequest<{ subscriptionId: string; keyId: string; name: string; email: string; planName: string }>("/api/billing/checkout", {
        method: "POST",
        body: JSON.stringify({ planKey }),
      });
      await loadRazorpayCheckout();
      const Razorpay = window.Razorpay;
      if (!Razorpay) throw new Error("Razorpay checkout did not initialize.");
      new Razorpay({
        key: checkout.keyId,
        subscription_id: checkout.subscriptionId,
        name: "Jeev IntelAura",
        description: checkout.planName,
        prefill: { name: checkout.name, email: checkout.email },
        theme: { color: "#7656f6" },
        modal: { ondismiss: () => setCheckoutBusy(false) },
        handler: async (result) => {
          try {
            await apiRequest("/api/billing/confirm", { method: "POST", body: JSON.stringify(result) });
            const refreshed = await apiRequest<UsageData>("/api/usage");
            setUsage(refreshed);
            setBillingNotice("Payment verified. Your plan is active.");
          } catch (confirmationError) {
            setBillingNotice(confirmationError instanceof Error ? confirmationError.message : "Payment was received; plan status is syncing. Refresh this page shortly.");
          } finally {
            setCheckoutBusy(false);
          }
        },
      }).open();
    } catch (checkoutError) {
      setError(checkoutError instanceof Error ? checkoutError.message : "Unable to start Razorpay checkout.");
      setCheckoutBusy(false);
    }
  }

  async function cancelSubscription() {
    if (cancelBusy) return;
    setCancelBusy(true);
    setError("");
    try {
      const result = await apiRequest<{ message: string }>("/api/billing/cancel", { method: "POST", body: JSON.stringify({}) });
      setBillingNotice(result.message);
    } catch (cancelError) {
      setError(cancelError instanceof Error ? cancelError.message : "Unable to cancel this subscription.");
    } finally {
      setCancelBusy(false);
    }
  }

  return <main className="subscription-page">
    <header className="subscription-topbar"><Link to="/" className="subscription-back"><ArrowLeft size={17} /> Dashboard</Link><span><Crown size={17} /> INTELAURA · PLANS & USAGE</span><Link to="/chat?settings=1" className="subscription-account">Account settings</Link></header>
    <div className="subscription-shell">
      <section className="subscription-hero"><span><Sparkles size={14} /> SIMPLE, TRANSPARENT ACCESS</span><h1>Your plan. Your usage.</h1><p>Clear allowances for resource-intensive features. Standard workspace tools stay available under fair-use and technical safeguards.</p></section>
      {error && <div className="subscription-error" role="alert">{error}</div>}
      {billingNotice && <div className="billing-not-configured" role="status">{billingNotice}</div>}
      {loading && <div className="subscription-loading">Loading your plan and usage…</div>}
      {usage && <>
        <section className="subscription-current">
          <div className="subscription-current-icon"><Gauge size={20} /></div>
          <div className="subscription-current-copy">
            <span>YOUR CURRENT PLAN</span>
            <h2>{usage.plan.name}</h2>
            <p>
              {usage.plan.key === "free"
                ? `₹${usage.plan.price}/month · Basic access`
                : `Purchased · ₹${usage.plan.price}/${usage.plan.billing === "yearly" ? "year" : "month"} · ${usage.subscription.status.replaceAll("_", " ")}`}
            </p>
          </div>
          <div className="subscription-renewal">
            {usage.subscription.cycleEnd ? <>
              <small>Current cycle ends</small>
              <strong>{new Date(usage.subscription.cycleEnd).toLocaleDateString("en-IN")}</strong>
            </> : <>
              <small>Usage timezone</small>
              <strong>Asia/Kolkata</strong>
            </>}
          </div>
        </section>

        <section className="usage-panel"><div className="subscription-section-heading"><div><span>YOUR ALLOWANCES</span><h2>Usage counters</h2></div><span className="usage-period"><Clock3 size={14} /> {usage.dailyPeriod || "No standard-feature daily counters"}</span></div>
          <div className="usage-grid">{counters.map((counter) => {
            const item = usage.usage[counter.key];
            if (!item || !item.tracked) return null;
            const percent = item.limit ? Math.min(100, (item.used / item.limit) * 100) : 0;
            return <article className="usage-counter" key={counter.key}><div><strong>{counter.label}</strong><span>{counter.period}</span></div><b>{item.used}/{item.limit} <small>{counter.unit}</small></b><div className="usage-meter"><i style={{ width: `${percent}%` }} /></div><small>{item.remaining} remaining this {counter.period === "daily" ? "day" : "billing month"}</small></article>;
          })}</div>
          <p className="usage-not-included"><ShieldCheck size={15} /> Image and video generation are coming soon and are not available on any plan yet.</p>
          <p className="usage-standard"><Check size={15} /> {usage.standardFeatures}</p>
          {usage.plan.key !== "free" && usage.subscription.provider === "razorpay" && usage.subscription.status === "active" && <button className="plan-button secondary" type="button" disabled={cancelBusy} onClick={() => void cancelSubscription()}>{cancelBusy ? "Submitting cancellation…" : "Cancel at end of billing period"}</button>}
        </section>
      </>}

      {catalog && <section className="subscription-section"><div className="subscription-section-heading"><div><span>PLANS</span><h2>Choose what fits</h2></div></div><div className="plan-grid">
        {free && <article className={`plan-card ${activePlan === "free" ? "current" : ""}`}><div className="plan-card-top"><div><span className="plan-kicker">START HERE</span><h3>Free</h3></div>{activePlan === "free" && <span className="plan-current-badge">CURRENT</span>}</div><div className="plan-price">₹0 <small>/ month</small></div><ul><li><Check size={15} />60 chat messages/day</li><li><Check size={15} />7 image uploads & analysis/day</li><li><Check size={15} />Image generation & editing · Coming soon</li><li><Check size={15} />5 video analyses/day</li><li><Check size={15} />Video generation · Coming soon</li><li><Check size={15} />Image uploads up to 5 MB</li><li><Check size={15} />Standard tools under fair use</li></ul><button className="plan-button secondary" disabled>{activePlan === "free" ? "Your current plan" : "Included"}</button></article>}
        {monthly && <article className={`plan-card premium ${activePlan === "premium_monthly" ? "current" : ""}`}><div className="plan-card-top"><div><span className="plan-kicker">MORE ROOM TO CREATE</span><h3>Premium Monthly</h3></div>{activePlan === "premium_monthly" && <span className="plan-current-badge">CURRENT</span>}</div><div className="plan-price">₹300 <small>/ month</small></div><ul><li><Check size={15} />300 chat messages/day</li><li><Check size={15} />50 image uploads & analysis/day</li><li><Check size={15} />Image generation & editing · Coming soon</li><li><Check size={15} />20 video analyses/day</li><li><Check size={15} />Video generation · Coming soon</li><li><Check size={15} />Images up to 20 MB · videos up to 50 MB</li>{premiumIncludes.map((item) => <li key={item}><Check size={15} />{item}</li>)}</ul><button className="plan-button premium-button" disabled={!catalog.billingConfigured || checkoutBusy || activePlan === "premium_monthly"} onClick={() => void beginCheckout("premium_monthly")}>{activePlan === "premium_monthly" ? "Your current plan" : checkoutBusy ? "Opening Razorpay…" : catalog.billingConfigured ? <><ExternalLink size={15} /> Pay with Razorpay</> : "Billing setup required"}</button></article>}
        {yearly && <article className={`plan-card premium yearly ${activePlan === "premium_yearly" ? "current" : ""}`}><div className="plan-card-top"><div><span className="plan-kicker">BEST VALUE</span><h3>Premium Yearly</h3></div>{activePlan === "premium_yearly" ? <span className="plan-current-badge">CURRENT</span> : <span className="plan-save-badge">SAVE ₹1,100/YR</span>}</div><div className="plan-price">₹2,500 <small>/ year</small></div><p className="yearly-equivalent">₹208.33/month equivalent · Save ₹1,100 annually vs monthly</p><ul><li><Check size={15} />All Premium Monthly allowances</li><li><Check size={15} />300 chat messages/day</li><li><Check size={15} />Image generation & editing · Coming soon</li><li><Check size={15} />20 video analyses/day</li><li><Check size={15} />Video generation · Coming soon</li>{premiumIncludes.map((item) => <li key={item}><Check size={15} />{item}</li>)}</ul><button className="plan-button premium-button" disabled={!catalog.billingConfigured || checkoutBusy || activePlan === "premium_yearly"} onClick={() => void beginCheckout("premium_yearly")}>{activePlan === "premium_yearly" ? "Your current plan" : checkoutBusy ? "Opening Razorpay…" : catalog.billingConfigured ? <><ExternalLink size={15} /> Pay with Razorpay</> : "Billing setup required"}</button></article>}
      </div></section>}
      {catalog && <section className="subscription-notice"><ShieldCheck size={19} /><div><strong>Standard features stay available</strong><p>Regular coding help, document analysis, web search, normal voice, history and basic tools have no plan-based daily counters. Fair-use throttles and technical file-size protections still apply.</p></div></section>}
      {catalog && !catalog.billingConfigured && <div className="billing-not-configured" role="status">Razorpay subscriptions are not configured. Add server credentials and plan IDs to enable secure checkout.</div>}
    </div>
  </main>;
}
