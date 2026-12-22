import { OAuth2Client } from "google-auth-library";
import crypto from "node:crypto";

const CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET;
const REDIRECT_URI = process.env.GOOGLE_REDIRECT_URI;
const ENCRYPTION_SECRET = process.env.GOOGLE_TOKEN_ENCRYPTION_KEY;

if (!CLIENT_ID || !CLIENT_SECRET || !REDIRECT_URI || !ENCRYPTION_SECRET) {
  throw new Error("Google OAuth environment variables are missing.");
}

const oauthClient = new OAuth2Client(CLIENT_ID, CLIENT_SECRET, REDIRECT_URI);

const SCOPES = [
  "openid",
  "email",
  "profile",
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/drive.readonly",
  "https://www.googleapis.com/auth/calendar.readonly",
  "https://www.googleapis.com/auth/contacts.readonly"
];

export function getGoogleAuthorizationUrl(state) {
  return oauthClient.generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: true,
    scope: SCOPES,
    state
  });
}

// Exchange the one-time authorization code and verify the Google identity.
export async function exchangeGoogleCode(code) {
  const { tokens } = await oauthClient.getToken(code);

  if (!tokens.id_token || !tokens.access_token) {
    throw new Error("Google did not return the required ID and access tokens.");
  }

  const ticket = await oauthClient.verifyIdToken({
    idToken: tokens.id_token,
    audience: CLIENT_ID
  });
  const profile = ticket.getPayload();

  if (!profile?.sub || !profile?.email) {
    throw new Error("Unable to verify the Google account.");
  }

  return {
    googleId: profile.sub,
    email: profile.email,
    name: profile.name || "",
    picture: profile.picture || "",
    tokens
  };
}

// Refresh an expired access token using the saved refresh token.
export async function getGoogleAccessToken(tokens) {
  if (!tokens?.refresh_token) {
    throw new Error("No Google refresh token is saved. Disconnect and reconnect Google, approving Gmail read-only access.");
  }

  const client = new OAuth2Client(CLIENT_ID, CLIENT_SECRET, REDIRECT_URI);
  client.setCredentials(tokens);

  try {
    const response = await client.getAccessToken();
    if (!response.token) {
      throw new Error("Google did not return an access token.");
    }
    return {
      accessToken: response.token,
      updatedTokens: client.credentials
    };
  } catch (error) {
    if (error?.message?.includes("invalid_grant") || error?.response?.data?.error === "invalid_grant") {
      throw new Error("Google rejected the saved refresh token (invalid_grant). The latest OAuth callback must complete successfully and save a new refresh token.");
    }
    throw error;
  }
}

function getEncryptionKey() {
  if (/^[a-f0-9]{64}$/i.test(ENCRYPTION_SECRET)) {
    return Buffer.from(ENCRYPTION_SECRET, "hex");
  }
  return crypto.createHash("sha256").update(ENCRYPTION_SECRET).digest();
}

export function encryptGoogleTokens(tokens) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify(tokens), "utf8"),
    cipher.final()
  ]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString("base64");
}

export function decryptGoogleTokens(value) {
  const packed = Buffer.from(value, "base64");
  if (packed.length < 29) {
    throw new Error("Invalid encrypted Google token data.");
  }
  const iv = packed.subarray(0, 12);
  const tag = packed.subarray(12, 28);
  const encrypted = packed.subarray(28);
  const decipher = crypto.createDecipheriv("aes-256-gcm", getEncryptionKey(), iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([
    decipher.update(encrypted),
    decipher.final()
  ]);
  return JSON.parse(decrypted.toString("utf8"));
}
