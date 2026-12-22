# React + TypeScript + Vite

## Direct OAuth connectors

OAuth connectors keep their provider-specific plus buttons. Add the client ID and client secret for each provider to the server's private `.env` file; never add secret values to frontend variables (`VITE_*`) or commit them. The generic callback for providers in `server/providerOAuth.js` is:

`http://localhost:3001/api/integrations/providers/callback`

Configured providers currently include Microsoft, GitHub, GitLab, Slack, Discord, Notion, Dropbox, Asana, Linear, Figma, Airtable, HubSpot, Salesforce, Atlassian (Jira/Trello), and Zapier. Their variable pairs use prefixes such as `MICROSOFT_CLIENT_ID` / `MICROSOFT_CLIENT_SECRET` and `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET`. Set `BACKEND_ORIGIN` to the public HTTPS backend origin in production and register the matching callback URL with each provider.

OAuth authorization and encrypted per-user token storage are implemented centrally. Provider-specific data/actions still require API endpoints and must be completed/tested before claiming an app's capabilities are available. Google Gmail/Drive use the existing Google OAuth integration; MCP-backed services use Custom MCP. Rotate any credentials that have been exposed and secure/remove secret-bearing history snapshots before deploying.

OAuth scope requests are intentionally provider-specific and should be reviewed against the relevant provider's consent requirements before production use.

## AI workspaces

- **Code Assistant** streams build/debug/review/explain/test guidance. Users may paste code or explicitly attach up to five source files (200 KB each). It does not execute code or modify the repository.
- **Image Studio** generates and saves actual images with the Gemini image model. Configure `GEMINI_IMAGE_MODEL` and optionally `GEMINI_IMAGE_FALLBACK_MODEL` for a second model available to your project. Temporary throttles are retried; model-level limits can fall back, but exhausted account-wide quotas or billing restrictions still require provider-side capacity. The app preserves the prompt and offers retry rather than exposing raw provider errors.
- **Video Studio** uses Vertex AI Veo. Configure `GOOGLE_CLOUD_PROJECT`, `GOOGLE_CLOUD_LOCATION`, and optionally `VEO_MODEL`; the backend process also needs Google Application Default Credentials with Vertex AI permissions and billing enabled. The Gemini API key alone is not enough for this Veo endpoint.
- **Research Agent** uses the live web research path and therefore requires `TAVILY_API_KEY`. Other specialist agents use the configured Gemini chat model.

Generated image/video files are stored under the signed-in user's generated-data directory and use the authenticated generated-file download endpoint. Video generation is asynchronous and the current operation tracker is in-memory, so a backend restart interrupts status tracking.

Each conversational AI workspace has private, account-backed history separate from text chat: Coding Assistant, each specialist agent, Voice, Image Studio, and Video Studio. Generated-media history also keeps a reference to the saved private file. Existing chat sessions remain in the Chat history.

## Plans and usage

The subscription policy is enforced server-side. Free allowances are 60 chat messages, 7 image uploads/analyses, 5 image generations, 5 image edits, and 5 video analyses per Asia/Kolkata day; Free video generation is not included. Premium Monthly (₹300/month) and Premium Yearly (₹2,500/year) share the same daily allowances: 300 chat messages, 50 image uploads/analyses, 20 image generations, 20 image edits, and 20 video analyses. Both Premium plans include 5 video generations per monthly billing window. Yearly subscriptions keep their annual cycle while video allowances reset on each billing-month anniversary. Video analysis accepts up to 5 minutes, with a 25 MB Free or 50 MB Premium per-video limit; image limits are 5 MB Free and 20 MB Premium. Chat exchanges count two messages (user and assistant).

Daily counters reset at midnight Asia/Kolkata. Usage is reserved transactionally with idempotency keys, then settled only after a successful operation; failures release the reservation. Standard coding, document, research, voice, history, and basic tools have no artificial plan-based daily counters, but remain subject to technical safeguards and fair-use throttling. Configure `GEMINI_PREMIUM_MODEL` to use a separate Gemini model for Premium Chat, Voice, Agents, coding, and document analysis; otherwise Premium uses the standard model.

Razorpay subscription checkout is implemented. Set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `RAZORPAY_MONTHLY_PLAN_ID`, and `RAZORPAY_YEARLY_PLAN_ID` in the private server `.env`. Create Razorpay plans in INR at exactly ₹300/month and ₹2,500/year; the backend fetches and checks plan amount, currency, and interval before starting checkout and again before activating an account. Configure the Razorpay webhook URL as `https://YOUR_BACKEND/api/billing/webhook` and subscribe to `subscription.activated`, `subscription.charged`, `subscription.resumed`, `subscription.cancelled`, `subscription.halted`, `subscription.paused`, `subscription.completed`, `subscription.pending`, and `payment.failed`. Use Razorpay test credentials and test plans before switching to live mode. Checkout signatures, provider payment status, raw-body webhook signatures, stored subscription ownership, plan IDs, and current provider subscription state are verified server-side. Never expose the Razorpay key secret or webhook secret to the browser. Confirm Razorpay account activation, webhook delivery, taxes, and refund/cancellation operations before production launch.

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...

      // Remove tseslint.configs.recommended and replace with this
      tseslint.configs.recommendedTypeChecked,
      // Alternatively, use this for stricter rules
      tseslint.configs.strictTypeChecked,
      // Optionally, add this for stylistic rules
      tseslint.configs.stylisticTypeChecked,

      // Other configs...
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])

```

You can also install [eslint-plugin-react-x](https://npmx.dev/package/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://npmx.dev/package/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from 'eslint-plugin-react-x'
import reactDom from 'eslint-plugin-react-dom'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...
      // Enable lint rules for React
      reactX.configs['recommended-typescript'],
      // Enable lint rules for React DOM
      reactDom.configs.recommended,
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])

```
