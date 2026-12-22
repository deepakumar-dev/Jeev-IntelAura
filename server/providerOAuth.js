import crypto from "node:crypto";

const providers = {
  microsoft: {
    label: "Microsoft",
    envPrefix: "MICROSOFT",
    authorizeUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
    tokenUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/token",
    scopes: ["openid", "profile", "email", "offline_access", "User.Read", "Mail.Read", "Calendars.Read", "Files.Read.All", "ChannelMessage.Read.All"],
    apiBase: "https://graph.microsoft.com/v1.0/me",
    authStyle: "form"
  },
  github: {
    label: "GitHub",
    envPrefix: "GITHUB",
    authorizeUrl: "https://github.com/login/oauth/authorize",
    tokenUrl: "https://github.com/login/oauth/access_token",
    scopes: ["read:user", "user:email", "repo"],
    apiBase: "https://api.github.com",
    authStyle: "form",
    accept: "application/json"
  },
  gitlab: {
    label: "GitLab",
    envPrefix: "GITLAB",
    authorizeUrl: "https://gitlab.com/oauth/authorize",
    tokenUrl: "https://gitlab.com/oauth/token",
    scopes: ["read_user", "read_api", "read_repository"],
    apiBase: "https://gitlab.com/api/v4",
    authStyle: "form"
  },
  bitbucket: {
    label: "Bitbucket",
    envPrefix: "BITBUCKET",
    authorizeUrl: "https://bitbucket.org/site/oauth2/authorize",
    tokenUrl: "https://bitbucket.org/site/oauth2/access_token",
    scopes: ["account", "repository", "pullrequest"],
    apiBase: "https://api.bitbucket.org/2.0",
    authStyle: "basic-form"
  },
  slack: {
    label: "Slack",
    envPrefix: "SLACK",
    authorizeUrl: "https://slack.com/oauth/v2/authorize",
    tokenUrl: "https://slack.com/api/oauth.v2.access",
    scopes: ["users:read", "channels:read", "channels:history"],
    apiBase: "https://slack.com/api",
    authStyle: "form"
  },
  discord: {
    label: "Discord",
    envPrefix: "DISCORD",
    authorizeUrl: "https://discord.com/oauth2/authorize",
    tokenUrl: "https://discord.com/api/oauth2/token",
    scopes: ["identify", "email", "guilds", "guilds.members.read"],
    apiBase: "https://discord.com/api/v10",
    authStyle: "form"
  },
  notion: {
    label: "Notion",
    envPrefix: "NOTION",
    authorizeUrl: "https://api.notion.com/v1/oauth/authorize",
    tokenUrl: "https://api.notion.com/v1/oauth/token",
    scopes: [],
    apiBase: "https://api.notion.com/v1",
    authStyle: "basic-json",
    accept: "application/json"
  },
  dropbox: {
    label: "Dropbox",
    envPrefix: "DROPBOX",
    authorizeUrl: "https://www.dropbox.com/oauth2/authorize",
    tokenUrl: "https://api.dropboxapi.com/oauth2/token",
    scopes: ["account_info.read", "files.metadata.read", "files.content.read"],
    apiBase: "https://api.dropboxapi.com/2",
    authStyle: "form"
  },
  box: {
    label: "Box",
    envPrefix: "BOX",
    authorizeUrl: "https://account.box.com/api/oauth2/authorize",
    tokenUrl: "https://api.box.com/oauth2/token",
    scopes: [],
    apiBase: "https://api.box.com/2.0",
    authStyle: "form"
  },
  asana: {
    label: "Asana",
    envPrefix: "ASANA",
    authorizeUrl: "https://app.asana.com/-/oauth_authorize",
    tokenUrl: "https://app.asana.com/-/oauth_token",
    scopes: ["default"],
    apiBase: "https://app.asana.com/api/1.0",
    authStyle: "form"
  },
  linear: {
    label: "Linear",
    envPrefix: "LINEAR",
    authorizeUrl: "https://linear.app/oauth/authorize",
    tokenUrl: "https://api.linear.app/oauth/token",
    scopes: ["read"],
    apiBase: "https://api.linear.app/graphql",
    authStyle: "form"
  },
  figma: {
    label: "Figma",
    envPrefix: "FIGMA",
    authorizeUrl: "https://www.figma.com/oauth",
    tokenUrl: "https://api.figma.com/v1/oauth/token",
    scopes: ["current_user:read", "file_content:read", "file_metadata:read"],
    apiBase: "https://api.figma.com/v1",
    authStyle: "form"
  },
  airtable: {
    label: "Airtable",
    envPrefix: "AIRTABLE",
    authorizeUrl: "https://airtable.com/oauth2/v1/authorize",
    tokenUrl: "https://airtable.com/oauth2/v1/token",
    scopes: ["data.records:read", "data.recordComments:read", "schema.bases:read", "user.email:read"],
    apiBase: "https://api.airtable.com/v0",
    authStyle: "basic-form",
    pkce: true
  },
  hubspot: {
    label: "HubSpot",
    envPrefix: "HUBSPOT",
    authorizeUrl: "https://app.hubspot.com/oauth/authorize",
    tokenUrl: "https://api.hubapi.com/oauth/v1/token",
    scopes: ["oauth", "crm.objects.contacts.read", "crm.objects.companies.read", "crm.objects.deals.read", "tickets"],
    apiBase: "https://api.hubapi.com",
    authStyle: "form"
  },
  salesforce: {
    label: "Salesforce",
    envPrefix: "SALESFORCE",
    authorizeUrl: "https://login.salesforce.com/services/oauth2/authorize",
    tokenUrl: "https://login.salesforce.com/services/oauth2/token",
    scopes: ["api", "refresh_token", "openid", "email", "profile"],
    apiBase: "https://login.salesforce.com/services/data",
    authStyle: "form"
  },
  atlassian: {
    label: "Atlassian",
    envPrefix: "ATLASSIAN",
    authorizeUrl: "https://auth.atlassian.com/authorize",
    tokenUrl: "https://auth.atlassian.com/oauth/token",
    scopes: ["read:me", "read:jira-user", "read:jira-work", "read:confluence-content.all", "offline_access"],
    apiBase: "https://api.atlassian.com",
    authStyle: "form",
    audience: "api.atlassian.com",
    prompt: "consent"
  },
  zapier: {
    label: "Zapier",
    envPrefix: "ZAPIER",
    authorizeUrl: "https://zapier.com/oauth/authorize",
    tokenUrl: "https://zapier.com/oauth/token",
    scopes: [],
    apiBase: "https://api.zapier.com",
    authStyle: "form"
  }
};

export function listOAuthProviders() {
  return Object.entries(providers).map(([id, provider]) => ({
    id,
    label: provider.label,
    configured: Boolean(process.env[`${provider.envPrefix}_CLIENT_ID`] && process.env[`${provider.envPrefix}_CLIENT_SECRET`]),
    requiredEnv: [`${provider.envPrefix}_CLIENT_ID`, `${provider.envPrefix}_CLIENT_SECRET`],
    scopes: provider.scopes
  }));
}

export function getOAuthProvider(providerId) {
  return providers[providerId] || null;
}

export function createOAuthAuthorizationUrl(providerId, state, redirectUri, codeChallenge) {
  const provider = providers[providerId];
  if (!provider) throw new Error("Unsupported OAuth provider.");
  const clientId = process.env[`${provider.envPrefix}_CLIENT_ID`];
  if (!clientId || !process.env[`${provider.envPrefix}_CLIENT_SECRET`]) {
    throw new Error(`${provider.label} OAuth credentials are not configured on this server.`);
  }

  const url = new URL(provider.authorizeUrl);
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("state", state);
  if (provider.scopes.length && providerId !== "slack") url.searchParams.set("scope", provider.scopes.join(" "));
  if (provider.audience) url.searchParams.set("audience", provider.audience);
  if (provider.prompt) url.searchParams.set("prompt", provider.prompt);
  if (providerId === "slack") url.searchParams.set("user_scope", provider.scopes.join(","));
  if (providerId === "notion") url.searchParams.set("owner", "user");
  if (providerId === "figma") url.searchParams.set("scope", provider.scopes.join(","));
  if (provider.pkce && codeChallenge) {
    url.searchParams.set("code_challenge", codeChallenge);
    url.searchParams.set("code_challenge_method", "S256");
  }
  return url.toString();
}

export async function exchangeOAuthCode(providerId, code, redirectUri, codeVerifier) {
  const provider = providers[providerId];
  if (!provider) throw new Error("Unsupported OAuth provider.");
  const clientId = process.env[`${provider.envPrefix}_CLIENT_ID`];
  const clientSecret = process.env[`${provider.envPrefix}_CLIENT_SECRET`];
  if (!clientId || !clientSecret) throw new Error(`${provider.label} OAuth credentials are not configured.`);

  const body = {
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri,
    client_id: clientId,
    client_secret: clientSecret
  };
  if (provider.audience) body.audience = provider.audience;
  if (provider.pkce && codeVerifier) body.code_verifier = codeVerifier;

  const headers = { Accept: provider.accept || "application/json" };
  let requestBody;
  if (provider.authStyle === "basic-json" || provider.authStyle === "basic-form") {
    headers.Authorization = `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`;
    if (provider.authStyle === "basic-json") {
      headers["Content-Type"] = "application/json";
      requestBody = JSON.stringify({ grant_type: body.grant_type, code, redirect_uri: redirectUri });
    } else {
      headers["Content-Type"] = "application/x-www-form-urlencoded";
      const { client_id: _clientId, client_secret: _clientSecret, ...basicBody } = body;
      requestBody = new URLSearchParams(basicBody);
    }
  } else {
    headers["Content-Type"] = "application/x-www-form-urlencoded";
    requestBody = new URLSearchParams(body);
  }

  const response = await fetch(provider.tokenUrl, { method: "POST", headers, body: requestBody, signal: AbortSignal.timeout(20000) });
  const text = await response.text();
  let tokenData;
  try { tokenData = JSON.parse(text); }
  catch { throw new Error(`${provider.label} returned an invalid token response.`); }
  if (!response.ok || tokenData.error || !tokenData.access_token) {
    throw new Error(tokenData.error_description || tokenData.error || `${provider.label} authorization failed.`);
  }
  if (providerId === "slack" && tokenData.authed_user?.access_token) {
    tokenData.access_token = tokenData.authed_user.access_token;
  }
  return tokenData;
}

export function encryptProviderToken(value) {
  const secret = process.env.OAUTH_TOKEN_ENCRYPTION_KEY || process.env.GOOGLE_TOKEN_ENCRYPTION_KEY || process.env.MCP_ENCRYPTION_KEY;
  if (!secret) throw new Error("A server-side token encryption key is required.");
  const key = crypto.createHash("sha256").update(secret).digest();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString("base64");
}

export function decryptProviderToken(value) {
  const secret = process.env.OAUTH_TOKEN_ENCRYPTION_KEY || process.env.GOOGLE_TOKEN_ENCRYPTION_KEY || process.env.MCP_ENCRYPTION_KEY;
  if (!secret) throw new Error("A server-side token encryption key is required.");
  const key = crypto.createHash("sha256").update(secret).digest();
  const packed = Buffer.from(value, "base64");
  if (packed.length < 29) throw new Error("Encrypted provider token data is invalid.");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, packed.subarray(0, 12));
  decipher.setAuthTag(packed.subarray(12, 28));
  const plaintext = Buffer.concat([decipher.update(packed.subarray(28)), decipher.final()]);
  return JSON.parse(plaintext.toString("utf8"));
}

export function makeOAuthState() {
  return crypto.randomBytes(32).toString("hex");
}

export function makePkcePair() {
  const verifier = crypto.randomBytes(32).toString("base64url");
  const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}
