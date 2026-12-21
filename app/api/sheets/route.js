export async function POST(req) {
  try {
    const body = await req.json()
    const url = process.env.SHEETS_URL
    const secret = process.env.SHEETS_SECRET
    if (!url || !secret) {
      return Response.json({ ok: false, hata: 'degisken eksik', url: !!url, secret: !!secret })
    }
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ ...body, secret }),
    })
    const t = await r.text()
    return Response.json({ ok: true, status: r.status, cevap: t.slice(0, 200) })
  } catch (e) {
    return Response.json({ ok: false, hata: String(e) })
  }
}