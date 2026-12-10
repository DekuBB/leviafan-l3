import { NextResponse } from "next/server"
import { authorizedAdmin, sameOrigin } from "@/lib/admin-auth"
import { getCatalog, query } from "@/lib/catalog"

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type CatalogInput = { type: "category" | "product"; id?: string; name: string; description: string; imageUrl: string; categoryId?: string; price?: number; stock?: number; active: boolean }
function validate(body: unknown, update: boolean): CatalogInput | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null
  const b = body as Record<string, unknown>
  const allowed = ["type", "id", "name", "description", "imageUrl", "categoryId", "price", "stock", "active"]
  if (Object.keys(b).some(k => !allowed.includes(k)) || (b.type !== "category" && b.type !== "product")) return null
  if (typeof b.name !== "string" || !b.name.trim() || b.name.length > 200) return null
  if (b.description !== undefined && (typeof b.description !== "string" || b.description.length > 5000)) return null
  if (b.imageUrl !== undefined && (typeof b.imageUrl !== "string" || b.imageUrl.length > 2048 || (b.imageUrl !== "" && !/^https:\/\//i.test(b.imageUrl)))) return null
  if (b.active !== undefined && typeof b.active !== "boolean") return null
  if (update && (typeof b.id !== "string" || !uuid.test(b.id))) return null
  if (b.type === "product") {
    if (!update && (typeof b.categoryId !== "string" || !uuid.test(b.categoryId))) return null
    if ((typeof b.price !== "string" && typeof b.price !== "number") || (typeof b.stock !== "string" && typeof b.stock !== "number")) return null
    const price = Number(b.price), stock = Number(b.stock)
    if (!Number.isFinite(price) || price < 0 || price > 1000000 || !Number.isInteger(stock) || stock < 0 || stock > 1000000 || String(b.price).trim() === "" || String(b.stock).trim() === "") return null
    return { type: "product", id: b.id as string | undefined, name: b.name.trim(), description: (b.description as string) || "", imageUrl: (b.imageUrl as string) || "", categoryId: b.categoryId as string | undefined, price, stock, active: b.active !== false }
  }
  return { type: "category", id: b.id as string | undefined, name: b.name.trim(), description: (b.description as string) || "", imageUrl: (b.imageUrl as string) || "", active: b.active !== false }
}

export async function GET(request: Request) {
  if (!await authorizedAdmin(request)) return NextResponse.json({ error: "Brak dostępu" }, { status: 401 })
  return NextResponse.json(await getCatalog(), { headers: { "Cache-Control": "no-store" } })
}

async function mutate(request: Request, update: boolean) {
  if (!sameOrigin(request) || !await authorizedAdmin(request)) return NextResponse.json({ error: "Brak dostępu" }, { status: 401 })
  let raw: unknown
  try { raw = await request.json() } catch { return NextResponse.json({ error: "Nieprawidłowe dane" }, { status: 400 }) }
  const body = validate(raw, update)
  if (!body) return NextResponse.json({ error: "Nieprawidłowe dane" }, { status: 400 })
  if (body.type === "category") {
    if (update) await query("UPDATE leviafan_categories SET name=$1, description=$2, image_url=$3, updated_at=now() WHERE id=$4", [body.name, body.description, body.imageUrl, body.id])
    else await query("INSERT INTO leviafan_categories (name, description, image_url, active) VALUES ($1,$2,$3,true)", [body.name, body.description, body.imageUrl])
  } else {
    if (update) await query("UPDATE leviafan_products SET name=$1, description=$2, price=$3, stock=$4, image_url=$5, active=$6, updated_at=now() WHERE id=$7", [body.name, body.description, body.price, body.stock, body.imageUrl, body.active, body.id])
    else await query("INSERT INTO leviafan_products (category_id, name, description, price, stock, image_url, active) VALUES ($1,$2,$3,$4,$5,$6,$7)", [body.categoryId, body.name, body.description, body.price, body.stock, body.imageUrl, body.active])
  }
  return NextResponse.json({ ok: true })
}
export async function POST(request: Request) { return mutate(request, false) }
export async function PATCH(request: Request) { return mutate(request, true) }
