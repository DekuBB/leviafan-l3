"use client"

import { useEffect, useState } from "react"
import useSWR from "swr"
import { authClient } from "@/lib/auth-client"

type Item = { id: string; name: string; description: string; image_url: string; price?: string; stock?: number }
type Catalog = { categories: Item[]; products: Item[] }
const initialForm = { name: "", description: "", price: "", stock: "", categoryId: "", imageUrl: "" }

async function fetchCatalog(url: string): Promise<Catalog | null> {
  const response = await fetch(url, { cache: "no-store" })
  if (response.status === 401) return null
  if (!response.ok) throw new Error("Nie można pobrać katalogu.")
  return response.json()
}

export default function AdminPage() {
  const { data: session, isPending } = authClient.useSession()
  const { data, error: catalogError, mutate } = useSWR(session ? "/api/admin/catalog" : null, fetchCatalog, { shouldRetryOnError: false })
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [tab, setTab] = useState("products")
  const [form, setForm] = useState(initialForm)

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("login") === "error") setError("Nie udało się zweryfikować konta Telegram. Spróbuj ponownie.")
  }, [])

  async function signIn() {
    setError(""); setBusy(true)
    try {
      const result = await authClient.signIn.social({ provider: "telegram", callbackURL: "/", errorCallbackURL: "/?login=error" })
      if (result.error) setError("Nie udało się rozpocząć logowania. Spróbuj ponownie.")
    } catch { setError("Nie udało się rozpocząć logowania. Spróbuj ponownie.") }
    finally { setBusy(false) }
  }
  async function unlock(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError("")
    try {
      const response = await fetch("/api/admin/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password }) })
      const body = await response.json()
      if (!response.ok) setError(body.error || "Nie udało się zalogować.")
      else { setPassword(""); await mutate() }
    } catch { setError("Nie można połączyć się z panelem. Spróbuj ponownie.") }
    finally { setBusy(false) }
  }
  async function signOut() {
    await fetch("/api/admin/session", { method: "DELETE" })
    await authClient.signOut()
    setPassword(""); setError(""); await mutate(undefined, { revalidate: false })
  }
  async function save(e: React.FormEvent) {
    e.preventDefault(); setError(""); setBusy(true)
    try {
      const response = await fetch("/api/admin/catalog", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, type: tab === "categories" ? "category" : "product" }) })
      if (!response.ok) throw new Error("Nie udało się zapisać. Sprawdź dane i spróbuj ponownie.")
      setForm(initialForm); await mutate()
    } catch (err) { setError(err instanceof Error ? err.message : "Nie udało się zapisać.") }
    finally { setBusy(false) }
  }

  if (isPending) return <main className="admin-shell"><div className="login-card">Sprawdzanie sesji...</div></main>
  if (!session) return <main className="admin-shell"><div className="login-card"><div className="brand-mark">L</div><h1>Panel administratora</h1><p>Zaloguj się kontem Telegram uprawnionym do zarządzania sklepem.</p>{error && <p role="alert">{error}</p>}<button onClick={signIn} disabled={busy}>{busy ? "Łączenie..." : "Zaloguj przez Telegram"}</button></div></main>
  if (!data) return <main className="admin-shell"><form className="login-card" onSubmit={unlock}><div className="brand-mark">L</div><h1>Potwierdź dostęp</h1><p>Konto Telegram zostało zweryfikowane. Wpisz hasło administratora.</p><label htmlFor="admin-password">Hasło</label><input id="admin-password" type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} />{(error || catalogError) && <p role="alert">{error || "Nie można połączyć się z panelem."}</p>}<button disabled={busy}>{busy ? "Sprawdzanie..." : "Otwórz panel"}</button><button type="button" onClick={signOut}>Wyloguj z Telegrama</button></form></main>

  return <main className="admin-shell"><aside><strong>LEVIAFAN</strong><span>CONTROL PANEL</span>{["dashboard", "products", "categories", "orders", "settings"].map(x => <button className={tab === x ? "active" : ""} onClick={() => { setTab(x); setError(""); setForm(initialForm) }} key={x}>{x === "products" ? "Asortyment" : x === "categories" ? "Kategorie" : x === "dashboard" ? "Dashboard" : x === "orders" ? "Zamówienia" : "Ustawienia"}</button>)}</aside><section className="admin-content"><header><div><small>CONTROL PANEL / {tab}</small><h1>{tab === "products" ? "Asortyment" : tab === "categories" ? "Kategorie" : "Dashboard"}</h1></div><button onClick={signOut}>Wyloguj</button></header>{tab === "products" || tab === "categories" ? <><div className="stats"><div><small>Produkty</small><b>{data.products.length}</b></div><div><small>Kategorie</small><b>{data.categories.length}</b></div><div><small>Status</small><b>Aktywny</b></div></div><form className="editor" onSubmit={save}><h2>{tab === "categories" ? "Dodaj kategorię" : "Dodaj produkt"}</h2>{tab === "products" && <select aria-label="Kategoria" required value={form.categoryId} onChange={e => setForm({ ...form, categoryId: e.target.value })}><option value="">Wybierz kategorię</option>{data.categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>}<input aria-label="Nazwa" required placeholder="Nazwa" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /><textarea aria-label="Opis" placeholder="Opis" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />{tab === "products" && <div className="row"><input aria-label="Cena PLN" required type="number" min="0" step="0.01" placeholder="Cena PLN" value={form.price} onChange={e => setForm({ ...form, price: e.target.value })} /><input aria-label="Ilość" required type="number" min="0" step="1" placeholder="Ilość" value={form.stock} onChange={e => setForm({ ...form, stock: e.target.value })} /></div>}<input aria-label="URL zdjęcia" placeholder="URL zdjęcia" value={form.imageUrl} onChange={e => setForm({ ...form, imageUrl: e.target.value })} />{error && <p role="alert">{error}</p>}<button disabled={busy}>+ Zapisz</button></form><div className="table-card"><h2>{tab === "products" ? "Produkty" : "Kategorie"}</h2>{(tab === "products" ? data.products : data.categories).map(item => <div className="table-row" key={item.id}><span aria-hidden="true">{item.image_url ? "▣" : "○"}</span><strong>{item.name}</strong><em>{tab === "products" ? `${item.price} PLN · ${item.stock} szt.` : item.description}</em></div>)}</div></> : <div className="empty">Panel gotowy. Wybierz Asortyment lub Kategorie.</div>}</section></main>
}
