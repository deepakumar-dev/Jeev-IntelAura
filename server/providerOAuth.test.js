import test from "node:test";
import assert from "node:assert/strict";
import {
  createOAuthAuthorizationUrl,
  decryptProviderToken,
  encryptProviderToken,
  listOAuthProviders,
  makePkcePair
} from "./providerOAuth.js";

test("provider registry includes the direct OAuth integrations", () => {
  const ids = listOAuthProviders().map((provider) => provider.id);
  for (const id of ["microsoft", "github", "gitlab", "bitbucket", "slack", "discord", "notion", "dropbox", "box", "asana", "linear", "figma", "airtable", "hubspot", "salesforce", "atlassian"]) {
    assert.ok(ids.includes(id), `${id} should be registered`);
  }
});

test("OAuth URL contains client, callback and state without exposing secret", () => {
  process.env.GITHUB_CLIENT_ID = "dummy-client-id";
  process.env.GITHUB_CLIENT_SECRET = "dummy-client-secret";
  const url = new URL(createOAuthAuthorizationUrl("github", "dummy-state", "http://localhost/callback"));
  assert.equal(url.searchParams.get("client_id"), "dummy-client-id");
  assert.equal(url.searchParams.get("redirect_uri"), "http://localhost/callback");
  assert.equal(url.searchParams.get("state"), "dummy-state");
  assert.equal(url.searchParams.has("client_secret"), false);
});

test("Airtable authorization generates an S256 PKCE challenge", () => {
  process.env.AIRTABLE_CLIENT_ID = "dummy-airtable-id";
  process.env.AIRTABLE_CLIENT_SECRET = "dummy-airtable-secret";
  const { challenge } = makePkcePair();
  const url = new URL(createOAuthAuthorizationUrl("airtable", "state", "http://localhost/callback", challenge));
  assert.equal(url.searchParams.get("code_challenge"), challenge);
  assert.equal(url.searchParams.get("code_challenge_method"), "S256");
});

test("provider token encryption round-trips and rejects tampering", () => {
  process.env.OAUTH_TOKEN_ENCRYPTION_KEY = "dummy-test-encryption-key";
  const tokenData = { access_token: "dummy-access-token", scope: "read" };
  const encrypted = encryptProviderToken(tokenData);
  assert.deepEqual(decryptProviderToken(encrypted), tokenData);
  const packed = Buffer.from(encrypted, "base64");
  packed[packed.length - 1] ^= 1;
  assert.throws(() => decryptProviderToken(packed.toString("base64")));
});
