import { createHash, timingSafeEqual } from "node:crypto"
import { eq, and } from "drizzle-orm"
import { pgTable, text } from "drizzle-orm/pg-core"
import { drizzle } from "drizzle-orm/node-postgres"
import { SignJWT, jwtVerify } from "jose"
import { auth } from "@/lib/auth"
import { ADMIN_IDS, pool } from "@/lib/catalog"

const account = pgTable("account", { userId: text("userId"), providerId: text("providerId"), accountId: text("accountId") })
const db = drizzle(pool)
export const ADMIN_COOKIE = "leviafan_admin_confirmation"

export async function telegramAdmin(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers })
  if (!session?.user || !session.session) return null
  const accounts = await db.select({ id: account.accountId }).from(account).where(and(eq(account.userId, session.user.id), eq(account.providerId, "telegram")))
  if (!accounts.some(a => a.id && ADMIN_IDS.has(a.id))) return null
  return session
}

function passwordDigest(password: string) { return createHash("sha256").update(password).digest() }
function configuredPassword() {
  const password = process.env.ADMIN_PASSWORD
  if (!password || password.length < 20 || !/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password) || !/[^a-zA-Z0-9]/.test(password)) return null
  return password
}
function secret() { return process.env.BETTER_AUTH_SECRET ? new TextEncoder().encode(process.env.BETTER_AUTH_SECRET) : null }
export function sameOrigin(request: Request) {
  const origin = request.headers.get("origin")
  return Boolean(origin && origin === new URL(request.url).origin)
}
export function passwordMatches(value: unknown) {
  const password = configuredPassword()
  return typeof value === "string" && value.length <= 256 && !!password && timingSafeEqual(passwordDigest(value), passwordDigest(password))
}
export function passwordReady() { return Boolean(configuredPassword() && secret()) }
export async function createAdminProof(sessionId: string) {
  const password = configuredPassword(), key = secret()
  if (!password || !key) throw new Error("Admin credentials not configured")
  return new SignJWT({ sessionId, passwordHash: passwordDigest(password).toString("hex") }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("8h").sign(key)
}
export async function authorizedAdmin(request: Request) {
  const session = await telegramAdmin(request)
  const key = secret(), password = configuredPassword()
  if (!session || !key || !password) return false
  const cookie = request.headers.get("cookie")?.split(";").map(v => v.trim()).find(v => v.startsWith(`${ADMIN_COOKIE}=`))?.slice(ADMIN_COOKIE.length + 1)
  if (!cookie) return false
  try {
    const { payload } = await jwtVerify(cookie, key, { algorithms: ["HS256"] })
    return payload.sessionId === session.session.id && payload.passwordHash === passwordDigest(password).toString("hex")
  } catch { return false }
}
