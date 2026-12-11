import { NextResponse } from "next/server"
import { ADMIN_COOKIE, createAdminProof, passwordMatches, passwordReady, sameOrigin, telegramAdmin } from "@/lib/admin-auth"

export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Brak dostępu" }, { status: 403 })
  const session = await telegramAdmin(request)
  if (!session) return NextResponse.json({ error: "Brak dostępu" }, { status: 401 })
  if (!passwordReady()) return NextResponse.json({ error: "Hasło administratora wymaga zmiany w ustawieniach projektu." }, { status: 503 })
  let body: unknown
  try { body = await request.json() } catch { return NextResponse.json({ error: "Nieprawidłowe żądanie" }, { status: 400 }) }
  if (!body || typeof body !== "object" || !("password" in body) || !passwordMatches(body.password)) return NextResponse.json({ error: "Nieprawidłowe dane logowania." }, { status: 401 })
  const response = NextResponse.json({ ok: true })
  response.cookies.set(ADMIN_COOKIE, await createAdminProof(session.session.id), { httpOnly: true, secure: true, sameSite: process.env.NODE_ENV === "development" ? "none" : "strict", path: "/", maxAge: 60 * 60 * 8 })
  return response
}

export async function DELETE(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Brak dostępu" }, { status: 403 })
  const response = NextResponse.json({ ok: true })
  response.cookies.set(ADMIN_COOKIE, "", { httpOnly: true, secure: true, sameSite: process.env.NODE_ENV === "development" ? "none" : "strict", path: "/", maxAge: 0 })
  return response
}
