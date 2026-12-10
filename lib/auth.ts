import { betterAuth } from "better-auth"
import { genericOAuth } from "better-auth/plugins"
import { createRemoteJWKSet, jwtVerify } from "jose"
import { pool, ADMIN_IDS } from "@/lib/catalog"

const telegramKeys = createRemoteJWKSet(new URL("https://oauth.telegram.org/.well-known/jwks.json"))
const clientId = process.env.TELEGRAM_CLIENT_ID || ""
const clientSecret = process.env.TELEGRAM_CLIENT_SECRET || ""

export const auth = betterAuth({
  database: pool,
  baseURL: process.env.BETTER_AUTH_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : process.env.V0_RUNTIME_URL),
  trustedOrigins: [
    ...(process.env.NODE_ENV === "development" ? ["http://localhost:3000", ...[process.env.V0_RUNTIME_URL, process.env.V0_DEV_APP_URL, process.env.V0_BUILD_URL, process.env.V0_SANDBOX_URL].filter((v): v is string => Boolean(v))] : []),
    ...(process.env.NODE_ENV === "production" ? [process.env.VERCEL_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL].filter((v): v is string => Boolean(v)).map(v => `https://${v}`) : []),
  ],
  account: { accountLinking: { enabled: false } },
  session: { expiresIn: 60 * 60 * 24, updateAge: 60 * 60 },
  ...(process.env.NODE_ENV === "development" ? { advanced: { defaultCookieAttributes: { sameSite: "none" as const, secure: true } } } : {}),
  plugins: [genericOAuth({ config: clientId && clientSecret ? [{
    providerId: "telegram",
    clientId,
    clientSecret,
    discoveryUrl: "https://oauth.telegram.org/.well-known/openid-configuration",
    requireIdTokenVerification: true,
    tokenEndpointAuth: { method: "client_secret_basic" },
    scopes: ["openid", "profile"],
    pkce: true,
    accountSubject: ({ profile }) => String(profile.id),
    getUserInfo: async tokens => {
      if (!tokens.idToken) return null
      try {
        const { payload } = await jwtVerify(tokens.idToken, telegramKeys, { issuer: "https://oauth.telegram.org", audience: clientId })
        const id = String(payload.id ?? "")
        if (!/^\d+$/.test(id) || !ADMIN_IDS.has(id) || typeof payload.sub !== "string") return null
        return { id, sub: payload.sub, name: typeof payload.name === "string" ? payload.name : "Administrator", email: `telegram-${id}@identity.invalid`, emailVerified: false }
      } catch { return null }
    },
  }] : [] })],
})
