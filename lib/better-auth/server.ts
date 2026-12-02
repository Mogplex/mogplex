// Neon-backed Better Auth for browser sessions and hosted MCP OAuth.
//
// The handler is mounted at /api/auth/[...all]. Existing static /api/auth/*
// routes take precedence over the catch-all where legacy integrations still
// coexist during the remaining Supabase retirement work.
//
// Module load must stay side-effect-free: the pg Pool does not connect until
// first query, so importing this file without DATABASE_URL (CI builds) is safe.

import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { jwt } from "better-auth/plugins";
import { oauthProvider } from "@better-auth/oauth-provider";
import { sso } from "@better-auth/sso";
import { dash } from "@better-auth/infra";
import { cliTokenTtl } from "@/lib/better-auth/cli-token-ttl";
import { legacyMcpCompatibility } from "@/lib/better-auth/mcp-compatibility";
import {
  hashAccountPassword,
  verifyAccountPassword,
} from "@/lib/better-auth/password";
import { Pool } from "pg";
import { createProfileForBetterAuthUser } from "@/lib/auth/better-auth-profile";
import { sendAuthActionEmail } from "@/lib/email/send-auth-action-email";
import { getRuntimeDatabaseUrl } from "@/lib/db/connection-urls";
import { handleConnectionErrors } from "@/lib/db/connection-errors";
import { readAppUrlEnv } from "@/lib/app-url";

const baseURL =
  process.env.BETTER_AUTH_URL || readAppUrlEnv() || "http://localhost:3000";
const mcpResource =
  process.env.MOGPLEX_MCP_RESOURCE_URL?.trim() ||
  new URL("/api/v1/mogplex/mcp", baseURL).toString();

const socialProviders: NonNullable<
  Parameters<typeof betterAuth>[0]["socialProviders"]
> = {};

function isLocalDevOrigin(origin: string) {
  if (
    process.env.NODE_ENV !== "development" &&
    process.env.PLAYWRIGHT !== "1"
  ) {
    return false;
  }
  try {
    const { hostname, protocol } = new URL(origin);
    if (protocol !== "http:" && protocol !== "https:") return false;
    if (
      hostname === "localhost" ||
      hostname === "127.0.0.1" ||
      hostname === "::1"
    ) {
      return true;
    }
    if (hostname.startsWith("192.168.") || hostname.startsWith("10.")) {
      return true;
    }
    const match = /^172\.(\d+)\./.exec(hostname);
    return Boolean(match && Number(match[1]) >= 16 && Number(match[1]) <= 31);
  } catch {
    return false;
  }
}

function getTrustedOrigins(request?: Request) {
  const configured = [
    baseURL,
    readAppUrlEnv(),
    process.env.BETTER_AUTH_URL,
  ].filter(Boolean);
  const origin = request?.headers.get("origin");
  if (origin && (configured.includes(origin) || isLocalDevOrigin(origin))) {
    configured.push(origin);
  }
  return [...new Set(configured)];
}

if (
  process.env.AUTH_GITHUB_CLIENT_ID &&
  process.env.AUTH_GITHUB_CLIENT_SECRET
) {
  socialProviders.github = {
    clientId: process.env.AUTH_GITHUB_CLIENT_ID,
    clientSecret: process.env.AUTH_GITHUB_CLIENT_SECRET,
  };
}

if (
  process.env.AUTH_GOOGLE_CLIENT_ID &&
  process.env.AUTH_GOOGLE_CLIENT_SECRET
) {
  socialProviders.google = {
    clientId: process.env.AUTH_GOOGLE_CLIENT_ID,
    clientSecret: process.env.AUTH_GOOGLE_CLIENT_SECRET,
  };
}

if (
  process.env.AUTH_MICROSOFT_CLIENT_ID &&
  process.env.AUTH_MICROSOFT_CLIENT_SECRET
) {
  socialProviders.microsoft = {
    clientId: process.env.AUTH_MICROSOFT_CLIENT_ID,
    clientSecret: process.env.AUTH_MICROSOFT_CLIENT_SECRET,
    tenantId: process.env.AUTH_MICROSOFT_TENANT_ID || "common",
  };
}

// The app owns MCP protected-resource discovery. Register its OAuth resource
// on the first OAuth request so builds never seed runtime resource records.
const provider = oauthProvider({
  loginPage: "/login",
  consentPage: "/oauth/consent",
  resources: [],
  refreshTokenReuseInterval: 30,
  scopes: ["openid", "profile", "email", "offline_access", "read", "write"],
  clientRegistrationDefaultScopes: [
    "openid",
    "profile",
    "email",
    "offline_access",
    "read",
    "write",
  ],
  grantTypes: ["authorization_code", "refresh_token"],
  clientRegistrationRequirePKCE: true,
  allowDynamicClientRegistration: true,
  allowUnauthenticatedClientRegistration: true,
  // Keep the existing Better Auth global policy across the endpoint migration.
  rateLimit: {
    token: false,
    authorize: false,
    introspect: false,
    revoke: false,
    register: false,
    userinfo: false,
  },
  // Preserve hosted-client continuity; CLI issuance is clamped separately.
  refreshTokenExpiresIn: 100 * 365 * 24 * 60 * 60,
  schema: {
    oauthAccessToken: { modelName: "oauthAccessTokenV2" },
    oauthConsent: { modelName: "oauthConsentV2" },
  },
});
export const auth = betterAuth({
  baseURL,
  secret: process.env.BETTER_AUTH_SECRET,
  // E2e-mode accommodations; PLAYWRIGHT is never set on real deployments.
  // - rateLimit: the auth specs fire several sign-in attempts back-to-back
  //   and CI retries reuse the same server, tripping the production-default
  //   limiter (429s).
  // trustedOrigins is resolved below for every runtime. Production trusts only
  // configured app/base URLs; local development and Playwright also allow
  // localhost and private-LAN origins so phone/Chrome testing can post to a
  // dev server bound on the local network.
  ...(process.env.PLAYWRIGHT === "1"
    ? {
        rateLimit: { enabled: false },
      }
    : {}),
  trustedOrigins: getTrustedOrigins,
  database: handleConnectionErrors(
    new Pool({
      connectionString: getRuntimeDatabaseUrl(),
      max: 5,
    }),
    "auth/pool"
  ),
  advanced: {
    database: {
      validateSchema: Boolean(getRuntimeDatabaseUrl()),
      // uuid ids so better-auth users can FK-map onto the existing
      // uuid-keyed profiles/auth.users shim at cutover.
      generateId: () => crypto.randomUUID(),
    },
  },
  session: {
    // Signed session snapshot in a cookie so the proxy can authenticate
    // requests without a database round-trip; the API layer still validates
    // the real session. Revocation propagates within maxAge.
    cookieCache: {
      enabled: true,
      maxAge: 5 * 60,
    },
  },
  databaseHooks: {
    user: {
      create: {
        after: async (user) => {
          await createProfileForBetterAuthUser(user);
        },
      },
    },
  },
  emailAndPassword: {
    enabled: true,
    // Existing password users retain sign-in and recovery; new users use OAuth.
    disableSignUp: true,
    requireEmailVerification: true,
    password: {
      hash: hashAccountPassword,
      verify: verifyAccountPassword,
    },
    sendResetPassword: async ({ user, url }) => {
      const result = await sendAuthActionEmail({
        kind: "reset-password",
        email: user.email,
        actionUrl: url,
      });
      if (!result.ok) {
        // Fail closed: better-auth surfaces the error instead of telling the
        // user a reset email is on the way when delivery is broken.
        throw new Error(`auth email delivery failed: ${result.reason}`);
      }
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: true,
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url }) => {
      const result = await sendAuthActionEmail({
        kind: "verify-email",
        email: user.email,
        actionUrl: url,
      });
      if (!result.ok) {
        throw new Error(`auth email delivery failed: ${result.reason}`);
      }
    },
  },
  socialProviders,
  plugins: [
    jwt({
      jwt: { issuer: new URL(baseURL).origin },
      jwks: { keyPairConfig: { alg: "RS256" } },
    }),
    provider,
    legacyMcpCompatibility(provider.options, mcpResource),
    cliTokenTtl(),
    sso(),
    // Better Auth cloud dashboard (ownership verification + remote admin).
    // Every dash endpoint requires a signed payload matched against
    // BETTER_AUTH_API_KEY; with the key unset they reject, so mounting
    // unconditionally is safe.
    dash(),
    // nextCookies must stay last: it rewrites Set-Cookie handling for
    // Next.js server actions.
    nextCookies(),
  ],
});

export type Session = typeof auth.$Infer.Session;
