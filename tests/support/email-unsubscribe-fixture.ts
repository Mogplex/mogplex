import crypto from "node:crypto";

/**
 * EMAIL_UNSUBSCRIBE_SECRET for the Playwright server. Production builds throw
 * without one, so the unsubscribe page could not render under test.
 */
export function getEmailUnsubscribeSecretFixture() {
  return crypto
    .createHash("sha256")
    .update(["mogplex", "playwright", "email-unsubscribe", "fixture"].join(":"))
    .digest("hex");
}

/** Signs an address the way lib/email/unsubscribe.ts does for the fixture secret. */
export function signUnsubscribeFixture(email: string) {
  return crypto
    .createHmac("sha256", getEmailUnsubscribeSecretFixture())
    .update(email.toLowerCase())
    .digest("hex");
}
