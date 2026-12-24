'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { supabase } from '../../../lib/supabase'

const BUCKET = 'aglac'
const KOLONLAR = 'id, ad, mesaj, foto, x, y, created_at'
const FOTO_KENAR = 640
const LS_KEY = 'aglac_benim'
const LS_HEDIYE = 'aglac_hediye_ad'

// ───────── Ağaç geometrisi: 100 x 120 birimlik alan ─────────
const TIERS = [
  { apex: 10, bottom: 38, hw: 18 },
  { apex: 26, bottom: 62, hw: 28 },
  { apex: 46, bottom: 86, hw: 38 },
  { apex: 66, bottom: 108, hw: 48 },
]

// Her katman: dalgalı alt kenarlı gövde yolu + kar kenarı yolu
function katmanYolu(t) {
  const n = Math.max(4, Math.round(t.hw / 4.5))
  const L = 50 - t.hw
  const R = 50 + t.hw
  const adim = (R - L) / n
  let hem = ''
  for (let i = 0; i < n; i++) {
    const xm = R - adim * (i + 0.5)
    const x1 = R - adim * (i + 1)
    hem += ` Q${xm.toFixed(2)} ${t.bottom + 3} ${x1.toFixed(2)} ${t.bottom}`
  }
  return {
    fill: `M50 ${t.apex} L${R} ${t.bottom}${hem} Z`,
    hem: `M${R} ${t.bottom}${hem}`,
    isik: `M50 ${t.apex} L${L} ${t.bottom} L50 ${t.bottom} Z`,
  }
}
const KATMANLAR = TIERS.map(katmanYolu)

// Işık zincirleri: her katmanda bir sarkma ve üstünde ampuller
const AMPUL_RENK = ['#ffd45a', '#ff6b6b', '#5ab0ff', '#ffffff', '#8affc1']
const ZINCIRLER = TIERS.map((t, i) => {
  const ym = t.apex + (t.bottom - t.apex) * 0.56
  const hwm = (t.hw * (ym - t.apex)) / (t.bottom - t.apex) * 0.9
  const x0 = 50 - hwm
  const x2 = 50 + hwm
  const cy = ym + 13
  const adet = 5 + i
  const ampuller = []
  for (let k = 1; k <= adet; k++) {
    const u = k / (adet + 1)
    const x = (1 - u) * (1 - u) * x0 + 2 * (1 - u) * u * 50 + u * u * x2
    const y = (1 - u) * (1 - u) * ym + 2 * (1 - u) * u * cy + u * u * ym
    ampuller.push({ x, y, c: AMPUL_RENK[(k + i) % AMPUL_RENK.length] })
  }
  return { d: `M${x0.toFixed(2)} ${ym.toFixed(2)} Q50 ${cy.toFixed(2)} ${x2.toFixed(2)} ${ym.toFixed(2)}`, ampuller }
})

// Uzaktaki çamlar (derinlik için)
const UZAK_CAMLAR = [
  'M-2 114 L5 90 L12 114 Z', 'M8 114 L15 96 L22 114 Z',
  'M80 114 L86 94 L93 114 Z', 'M90 114 L97 88 L104 114 Z',
]

const HEDIYELER = [
  [14, 107, 10, 8, '#2D6FFF'],
  [25, 110, 7, 6, '#c0392b'],
  [72, 108, 9, 7.5, '#120a94'],
  [82, 111, 6, 5, '#2a8f5a'],
]

const YILDIZ_YOLU =
  'M50 2.4 L52.5 7.4 L58 8.2 L54 12 L55 17.4 L50 14.8 L45 17.4 L46 12 L42 8.2 L47.5 7.4 Z'

function icerideMi(x, y, m) {
  return TIERS.some(
    t =>
      y >= t.apex + 6 &&
      y <= t.bottom - m * 0.5 &&
      Math.abs(x - 50) <= (t.hw * (y - t.apex)) / (t.bottom - t.apex) - m * 0.8
  )
}

// Polaroid genişliği (100 birim genişlik üzerinden). Sayı arttıkça küçülür.
function polW(n) {
  // sayı arttıkça polaroidler kademesiz küçülür (ağaç alanı sabit)
  return Math.max(3.5, Math.min(19, +(78 / Math.sqrt(Math.max(n, 1))).toFixed(2)))
}

function yeniKonum(mevcut) {
  const w = polW(mevcut.length + 1)
  const r = w * 0.55
  let en = null
  let enUzak = -1
  for (let i = 0; i < 120; i++) {
    const x = 8 + Math.random() * 84
    const y = 14 + Math.random() * 90
    if (!icerideMi(x, y, r)) continue
    let d = Infinity
    for (const s of mevcut) {
      d = Math.min(d, Math.hypot(s.x * 100 - x, s.y * 120 - y))
    }
    if (d > enUzak) {
      enUzak = d
      en = { x, y }
    }
  }
  if (!en) en = { x: 50, y: 78 }
  return { x: +(en.x / 100).toFixed(4), y: +(en.y / 120).toFixed(4) }
}

// Her polaroid'in hafif eğimi (id'den türetilir, herkes için aynı)
function egim(id) {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0
  return ((Math.abs(h) % 17) - 8) * 0.9
}

// Kar tanesi ayarları (sabit, sunucu ve tarayıcı aynı üretir)
const KARLAR = Array.from({ length: 42 }, (_, i) => ({
  left: (i * 47) % 100,
  boy: 2 + ((i * 13) % 4),
  sure: 9 + ((i * 7) % 10),
  gecikme: -((i * 5) % 14),
  kayma: ((i * 11) % 60) - 30,
  opak: 0.35 + ((i * 3) % 5) * 0.1,
}))

function fotoUrl(path) {
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl
}

function okuBenim() {
  try {
    const v = JSON.parse(localStorage.getItem(LS_KEY) || '[]')
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
}

function yazBenim(liste) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(liste))
  } catch {}
}

function rastgeleKod() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID() + crypto.randomUUID().slice(0, 8)
  }
  return Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2) + Date.now().toString(36)
}

async function resmiAc(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file)
      return { src: bmp, w: bmp.width, h: bmp.height }
    } catch {}
  }
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise((res, rej) => {
      const i = new Image()
      i.onload = () => res(i)
      i.onerror = rej
      i.src = url
    })
    return { src: img, w: img.naturalWidth, h: img.naturalHeight }
  } finally {
    URL.revokeObjectURL(url)
  }
}

// Siyah beyaz: hafif kontrastlı gri tonlama
function griYapCanvas(c) {
  const ctx = c.getContext('2d')
  const d = ctx.getImageData(0, 0, c.width, c.height)
  const p = d.data
  for (let i = 0; i < p.length; i += 4) {
    let g = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2]
    g = (g - 128) * 1.1 + 128
    g = g < 0 ? 0 : g > 255 ? 255 : g
    p[i] = p[i + 1] = p[i + 2] = g
  }
  ctx.putImageData(d, 0, 0)
}

function griResim(img) {
  if (!img) return null
  const c = document.createElement('canvas')
  c.width = img.naturalWidth
  c.height = img.naturalHeight
  c.getContext('2d').drawImage(img, 0, 0)
  try {
    griYapCanvas(c)
  } catch {}
  return c
}

// Fotoğrafı ortadan kare kırpıp küçültür
async function kucult(file) {
  const { src, w, h } = await resmiAc(file)
  const kenar = Math.min(w, h)
  const hedef = Math.min(FOTO_KENAR, kenar)
  const c = document.createElement('canvas')
  c.width = hedef
  c.height = hedef
  const ctx = c.getContext('2d')
  ctx.drawImage(src, (w - kenar) / 2, (h - kenar) / 2, kenar, kenar, 0, 0, hedef, hedef)
  griYapCanvas(c)
  return new Promise((res, rej) => {
    c.toBlob(b => (b ? res(b) : rej(new Error('Fotoğraf işlenemedi'))), 'image/jpeg', 0.82)
  })
}

function resimYukle(url) {
  return new Promise(res => {
    const i = new Image()
    i.crossOrigin = 'anonymous'
    i.onload = () => res(i)
    i.onerror = () => res(null)
    i.src = url
  })
}

// ───────── Hikaye görseli (canvas) ─────────
function yuvarlakDikdortgen(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function agacCiz(ctx, ox, oy, S) {
  ctx.save()
  ctx.translate(ox, oy)
  ctx.scale(S, S)

  // mavi parıltı
  const gl = ctx.createRadialGradient(50, 66, 4, 50, 66, 64)
  gl.addColorStop(0, 'rgba(45,111,255,0.26)')
  gl.addColorStop(1, 'rgba(45,111,255,0)')
  ctx.fillStyle = gl
  ctx.fillRect(-30, -20, 160, 170)

  // uzak çamlar
  ctx.fillStyle = 'rgba(8,34,28,0.8)'
  UZAK_CAMLAR.forEach(d => ctx.fill(new Path2D(d)))

  // kar zemin
  const zg = ctx.createLinearGradient(0, 108, 0, 122)
  zg.addColorStop(0, '#f2f7ff')
  zg.addColorStop(1, '#8fa9e6')
  ctx.fillStyle = zg
  ctx.beginPath()
  ctx.ellipse(50, 116, 62, 8.5, 0, 0, Math.PI * 2)
  ctx.fill()

  // hediye kutuları
  const kutu = (x, y, w, h, renk) => {
    ctx.fillStyle = renk
    ctx.fillRect(x, y, w, h)
    ctx.fillStyle = '#ffd45a'
    ctx.fillRect(x + w / 2 - 0.7, y, 1.4, h)
    ctx.fillRect(x, y + h / 2 - 0.7, w, 1.4)
    ctx.beginPath()
    ctx.arc(x + w / 2, y - 0.4, 1.3, 0, Math.PI * 2)
    ctx.fill()
  }
  HEDIYELER.forEach(([x, y, w, h, c]) => kutu(x, y, w, h, c))

  // gövde
  ctx.fillStyle = '#5a3a1e'
  ctx.fillRect(44, 104, 12, 12)

  // katmanlar (alttan üste)
  for (let i = TIERS.length - 1; i >= 0; i--) {
    const t = TIERS[i]
    const g = ctx.createLinearGradient(0, t.apex, 0, t.bottom + 3)
    g.addColorStop(0, i % 2 ? '#1f8a52' : '#1a7345')
    g.addColorStop(1, '#0a3320')
    ctx.fillStyle = g
    ctx.fill(new Path2D(KATMANLAR[i].fill))
    ctx.fillStyle = 'rgba(255,255,255,0.06)'
    ctx.fill(new Path2D(KATMANLAR[i].isik))
    ctx.strokeStyle = 'rgba(232,242,255,0.85)'
    ctx.lineWidth = 1.3
    ctx.lineCap = 'round'
    ctx.stroke(new Path2D(KATMANLAR[i].hem))

    // ışık zinciri
    const z = ZINCIRLER[i]
    ctx.strokeStyle = 'rgba(5,25,16,0.9)'
    ctx.lineWidth = 0.45
    ctx.stroke(new Path2D(z.d))
    z.ampuller.forEach(a => {
      ctx.save()
      ctx.shadowColor = a.c
      ctx.shadowBlur = S * 2.2
      ctx.fillStyle = a.c
      ctx.beginPath()
      ctx.arc(a.x, a.y, 0.95, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    })
  }

  // yıldız
  ctx.save()
  ctx.shadowColor = '#ffd45a'
  ctx.shadowBlur = S * 5
  ctx.fillStyle = '#ffd45a'
  ctx.fill(new Path2D(YILDIZ_YOLU))
  ctx.restore()

  ctx.restore()
}

function polaroidCiz(ctx, img, cx, cy, w, rot, ben, ad) {
  const pad = w * 0.05
  const alt = w * 0.17
  const ic = w * 0.9
  const h = pad + ic + alt
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate((rot * Math.PI) / 180)
  ctx.shadowColor = ben ? 'rgba(255,212,90,0.85)' : 'rgba(0,0,0,0.55)'
  ctx.shadowBlur = ben ? w * 0.22 : w * 0.14
  ctx.shadowOffsetY = ben ? 0 : w * 0.05
  ctx.fillStyle = '#fdfbf6'
  ctx.fillRect(-w / 2, -h / 2, w, h)
  ctx.shadowColor = 'transparent'
  ctx.shadowBlur = 0
  ctx.shadowOffsetY = 0

  ctx.save()
  ctx.beginPath()
  ctx.rect(-w / 2 + pad, -h / 2 + pad, ic, ic)
  ctx.clip()
  if (img) ctx.drawImage(img, -w / 2 + pad, -h / 2 + pad, ic, ic)
  else {
    ctx.fillStyle = '#120a94'
    ctx.fillRect(-w / 2 + pad, -h / 2 + pad, ic, ic)
  }
  ctx.restore()

  if (ben) {
    ctx.strokeStyle = '#ffd45a'
    ctx.lineWidth = Math.max(2, w * 0.012)
    ctx.strokeRect(-w / 2, -h / 2, w, h)
  }

  // toplu iğne
  ctx.fillStyle = '#ffd45a'
  ctx.beginPath()
  ctx.arc(0, -h / 2 + w * 0.012, Math.max(3, w * 0.03), 0, Math.PI * 2)
  ctx.fill()

  if (ad) {
    ctx.textAlign = 'center'
    ctx.fillStyle = '#1A1208'
    ctx.font = `700 ${w * 0.072}px Poppins, sans-serif`
    ctx.fillText(ad, 0, h / 2 - alt * 0.52)
    ctx.fillStyle = '#7A6A5A'
    ctx.font = `500 ${w * 0.038}px "DM Sans", sans-serif`
    ctx.fillText('bizzat runners · Aralık 2026', 0, h / 2 - alt * 0.16)
  }
  ctx.restore()
}

// 1080 x 1920 hikaye görseli
async function hikayeCiz(suslar, benimIdler) {
  const W = 1080
  const H = 1920
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const ctx = c.getContext('2d')

  try {
    await document.fonts.load('800 80px Poppins')
    await document.fonts.load('700 40px Poppins')
    await document.fonts.load('500 30px "DM Sans"')
  } catch {}

  const benim = [...suslar].reverse().find(s => benimIdler.has(s.id)) || null

  // gece gökyüzü
  const bg = ctx.createLinearGradient(0, 0, 0, H)
  bg.addColorStop(0, '#070713')
  bg.addColorStop(0.5, '#0a1236')
  bg.addColorStop(1, '#13189e')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)

  // aurora
  const au1 = ctx.createRadialGradient(300, 260, 10, 300, 260, 620)
  au1.addColorStop(0, 'rgba(45,111,255,0.35)')
  au1.addColorStop(1, 'rgba(45,111,255,0)')
  ctx.fillStyle = au1
  ctx.fillRect(0, 0, W, 1000)
  const au2 = ctx.createRadialGradient(820, 180, 10, 820, 180, 520)
  au2.addColorStop(0, 'rgba(130,80,255,0.28)')
  au2.addColorStop(1, 'rgba(130,80,255,0)')
  ctx.fillStyle = au2
  ctx.fillRect(0, 0, W, 900)

  // yıldızlar ve kar
  let seed = 11
  const rnd = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  for (let i = 0; i < 110; i++) {
    ctx.fillStyle = `rgba(255,255,255,${0.15 + rnd() * 0.55})`
    ctx.beginPath()
    ctx.arc(rnd() * W, rnd() * H, 1 + rnd() * 2.8, 0, Math.PI * 2)
    ctx.fill()
  }

  // ağaç + tüm polaroidler (herkesin anısı)
  const S = 9
  const ox = (W - 100 * S) / 2
  const oy = 560
  agacCiz(ctx, ox, oy, S)

  const cap = polW(suslar.length)
  const resimler = (await Promise.all(suslar.map(s => resimYukle(fotoUrl(s.foto))))).map(griResim)
  // kendi anısı en üstte çizilsin
  const sirali = suslar.map((s, i) => ({ s, i })).sort((x, y) => Number(benimIdler.has(x.s.id)) - Number(benimIdler.has(y.s.id)))
  sirali.forEach(({ s, i }) => {
    polaroidCiz(ctx, resimler[i], ox + s.x * 100 * S, oy + s.y * 120 * S, cap * S, egim(s.id), benimIdler.has(s.id), null)
  })

  // marka
  ctx.textAlign = 'left'
  ctx.font = '800 66px Poppins, sans-serif'
  const a = 'bizzat '
  const b = 'runners'
  const wa = ctx.measureText(a).width
  const wb = ctx.measureText(b).width
  const bx = (W - wa - wb) / 2
  ctx.fillStyle = '#FAF7F2'
  ctx.fillText(a, bx, 170)
  ctx.fillStyle = '#2D6FFF'
  ctx.fillText(b, bx + wa, 170)

  ctx.textAlign = 'center'
  ctx.fillStyle = 'rgba(250,247,242,0.5)'
  ctx.font = '500 32px "DM Sans", sans-serif'
  ctx.fillText('Ankara merkezli koşu odaklı komünite', W / 2, 222)

  ctx.fillStyle = '#FAF7F2'
  ctx.font = '800 96px Poppins, sans-serif'
  if (benim) {
    ctx.fillText('Bizim anılarımız', W / 2, 345)
    ctx.fillStyle = '#2D6FFF'
    ctx.fillText('burada ölümsüz.', W / 2, 447)
  } else {
    ctx.fillText('Hatıralarımız', W / 2, 345)
    ctx.fillStyle = '#2D6FFF'
    ctx.fillText('ağaçta asılı.', W / 2, 447)
  }

  // alt çağrı
  ctx.fillStyle = '#FAF7F2'
  ctx.font = '800 54px Poppins, sans-serif'
  ctx.fillText(suslar.length > 0 ? `${suslar.length} anı asıldı. Sen de as.` : 'Sen de anını as', W / 2, 1735)

  const url = 'bizzatankara.com/runners/aglac'
  ctx.font = '600 32px "DM Sans", sans-serif'
  const uw = ctx.measureText(url).width + 72
  yuvarlakDikdortgen(ctx, (W - uw) / 2, 1762, uw, 70, 35)
  ctx.fillStyle = 'rgba(45,111,255,0.18)'
  ctx.fill()
  ctx.strokeStyle = '#2D6FFF'
  ctx.lineWidth = 2.5
  ctx.stroke()
  ctx.fillStyle = '#FAF7F2'
  ctx.fillText(url, W / 2, 1807)

  ctx.fillStyle = 'rgba(250,247,242,0.5)'
  ctx.font = '500 26px "DM Sans", sans-serif'
  ctx.fillText('@bizzatrunners · Ankara', W / 2, 1870)

  return new Promise((res, rej) => {
    c.toBlob(b => (b ? res(b) : rej(new Error('Görsel oluşturulamadı'))), 'image/png')
  })
}

export default function AglacClient() {
  const [suslar, setSuslar] = useState([])
  const [yukleniyor, setYukleniyor] = useState(true)
  const [yuklemeHata, setYuklemeHata] = useState(false)
  const [benim, setBenim] = useState([])
  const [panel, setPanel] = useState(false)
  const [secili, setSecili] = useState(null)

  // ekleme formu
  const [dosya, setDosya] = useState(null)
  const [onizleme, setOnizleme] = useState(null)
  const [ad, setAd] = useState('')
  const [mesaj, setMesaj] = useState('')
  const [onay, setOnay] = useState(false)
  const [gonderiyor, setGonderiyor] = useState(false)
  const [hata, setHata] = useState('')

  // hikaye
  const [hikayeBusy, setHikayeBusy] = useState(false)
  const [hikayeMesaj, setHikayeMesaj] = useState('')

  // hediyeleşme
  const [hAd, setHAd] = useState('')
  const [hBusy, setHBusy] = useState(false)
  const [hDurum, setHDurum] = useState('')
  const [hKayitli, setHKayitli] = useState('')

  const dosyaRef = useRef(null)

  const yukle = useCallback(async () => {
    const { data, error } = await supabase
      .from('aglac_suslar')
      .select(KOLONLAR)
      .order('created_at', { ascending: true })
      .limit(300)
    if (error) {
      setYuklemeHata(true)
    } else {
      setYuklemeHata(false)
      setSuslar(data || [])
    }
    setYukleniyor(false)
  }, [])

  useEffect(() => {
    setBenim(okuBenim())
    try {
      setHKayitli(localStorage.getItem(LS_HEDIYE) || '')
    } catch {}
    yukle()
    const t = setInterval(() => {
      if (!document.hidden) yukle()
    }, 20000)
    return () => clearInterval(t)
  }, [yukle])

  useEffect(() => {
    if (!dosya) {
      setOnizleme(null)
      return
    }
    const url = URL.createObjectURL(dosya)
    setOnizleme(url)
    return () => URL.revokeObjectURL(url)
  }, [dosya])

  const benimIdler = new Set(benim.map(b => b.id))
  const cap = polW(suslar.length)

  function paneliKapat() {
    setPanel(false)
    setDosya(null)
    setHata('')
    if (dosyaRef.current) dosyaRef.current.value = ''
  }

  async function ekle(e) {
    e.preventDefault()
    if (!dosya) {
      setHata('Önce bir fotoğraf seç.')
      return
    }
    if (!onay) {
      setHata('Lütfen fotoğrafın yayınlanmasını onayla.')
      return
    }
    setGonderiyor(true)
    setHata('')
    try {
      const blob = await kucult(dosya)
      const yol = `${rastgeleKod()}.jpg`
      const { error: upErr } = await supabase.storage
        .from(BUCKET)
        .upload(yol, blob, { contentType: 'image/jpeg', cacheControl: '31536000' })
      if (upErr) throw upErr

      const kod = rastgeleKod()
      const konum = yeniKonum(suslar)
      const { data, error } = await supabase
        .from('aglac_suslar')
        .insert({
          ad: ad.trim().slice(0, 40) || 'bizzat runner',
          mesaj: mesaj.trim().slice(0, 140) || null,
          foto: yol,
          x: konum.x,
          y: konum.y,
          sahip_kodu: kod,
        })
        .select(KOLONLAR)
        .single()
      if (error) throw error

      const yeni = [...benim, { id: data.id, kod }]
      setBenim(yeni)
      yazBenim(yeni)
      setSuslar(prev => [...prev, data])
      setAd('')
      setMesaj('')
      setOnay(false)
      paneliKapat()
      setSecili(data)
    } catch (err) {
      setHata('Fotoğraf eklenemedi, tekrar dene.')
    } finally {
      setGonderiyor(false)
    }
  }

  async function kaldir(sus) {
    const kayit = benim.find(b => b.id === sus.id)
    if (!kayit) return
    if (!window.confirm('Fotoğrafını ağaçtan kaldırmak istediğine emin misin?')) return
    const { data, error } = await supabase.rpc('aglac_sil', { p_id: sus.id, p_kod: kayit.kod })
    if (error || data === false) {
      window.alert('Kaldırılamadı, tekrar dene.')
      return
    }
    const yeni = benim.filter(b => b.id !== sus.id)
    setBenim(yeni)
    yazBenim(yeni)
    setSuslar(prev => prev.filter(s => s.id !== sus.id))
    setSecili(null)
  }

  async function hikayeOlustur() {
    setHikayeBusy(true)
    setHikayeMesaj('')
    try {
      const blob = await hikayeCiz(suslar, benimIdler)
      const file = new File([blob], 'bizzat-runners-yilbasi-agaci.png', { type: 'image/png' })
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: 'bizzat runners · Yılbaşı Ağacı' })
          setHikayeBusy(false)
          return
        } catch (err) {
          if (err && err.name === 'AbortError') {
            setHikayeBusy(false)
            return
          }
        }
      }
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'bizzat-runners-yilbasi-agaci.png'
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 4000)
      setHikayeMesaj('Görsel indirildi. Galerinden hikayene ekleyebilirsin.')
    } catch {
      setHikayeMesaj('Görsel oluşturulamadı, tekrar dene.')
    }
    setHikayeBusy(false)
  }

  async function hediyeKatil(e) {
    e.preventDefault()
    const isim = hAd.trim()
    if (isim.length < 2) {
      setHDurum('Lütfen adını yaz.')
      return
    }
    setHBusy(true)
    setHDurum('')
    const { error } = await supabase.from('aglac_hediye').insert({ ad: isim.slice(0, 60) })
    setHBusy(false)
    if (error) {
      setHDurum('Kaydedilemedi, tekrar dene.')
      return
    }
    try {
      fetch('/api/sheets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tur: 'hediye', ad: isim.slice(0, 60) }),
      })
    } catch {}
    try {
      localStorage.setItem(LS_HEDIYE, isim)
    } catch {}
    setHKayitli(isim)
    setHAd('')
  }

  const seciliBenim = secili && benimIdler.has(secili.id)

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Poppins:wght@600;700;800;900&family=DM+Sans:wght@300;400;500;700&display=swap');
        *{box-sizing:border-box;margin:0;padding:0}
        .ag{min-height:100vh;font-family:'DM Sans',sans-serif;color:#FAF7F2;overflow-x:hidden}
        .ag-nav{position:fixed;top:0;left:0;right:0;z-index:100;display:flex;align-items:center;justify-content:space-between;padding:0 48px;height:64px;background:rgba(10,10,10,0.92);backdrop-filter:blur(12px);border-bottom:1px solid rgba(255,255,255,0.06)}
        .ag-logo{font-family:'Poppins',sans-serif;font-weight:800;font-size:1.1rem;letter-spacing:-0.02em;color:#FAF7F2;text-decoration:none}
        .ag-logo span{color:#2D6FFF}
        .ag-back{color:rgba(250,247,242,0.5);text-decoration:none;font-size:0.82rem;letter-spacing:0.06em;text-transform:uppercase}
        .ag-back:hover{color:#FAF7F2}
        .ag-hero{padding:110px 24px 8px;text-align:center;position:relative}
        .ag-hero::before{content:'';position:absolute;inset:0;background:radial-gradient(ellipse at 50% 30%,rgba(18,10,148,0.35) 0%,transparent 65%);pointer-events:none}
        .ag-tag{display:inline-flex;align-items:center;gap:8px;font-size:0.72rem;letter-spacing:0.15em;text-transform:uppercase;color:#2D6FFF;font-weight:600;margin-bottom:16px}
        .ag-tag::before,.ag-tag::after{content:'';width:24px;height:1px;background:#2D6FFF}
        .ag-title{font-family:'Poppins',sans-serif;font-weight:900;font-size:clamp(2rem,6vw,3.4rem);line-height:1;letter-spacing:-0.04em;margin-bottom:14px}
        .ag-accent{color:#2D6FFF}
        .ag-sub{font-size:1rem;color:rgba(250,247,242,0.6);max-width:520px;margin:0 auto;line-height:1.7}
        .ag-sub b{color:#FAF7F2;font-weight:500}
        .ag-treewrap{max-width:460px;margin:24px auto 0;padding:0 16px}
        .ag-tree{position:relative;width:100%;aspect-ratio:100/120}
        .ag-tree svg{position:absolute;inset:0;width:100%;height:100%}
        .ag-count{text-align:center;font-size:0.82rem;color:rgba(250,247,242,0.55);margin-top:30px}
        .ag-actions{display:flex;flex-direction:column;gap:12px;max-width:420px;margin:22px auto 0;padding:0 16px}
        .ag-btn{width:100%;padding:16px;background:#120a94;color:#fff;border:1.5px solid #2D6FFF;border-radius:12px;font-family:'DM Sans',sans-serif;font-size:1rem;font-weight:700;cursor:pointer;transition:all .2s}
        .ag-btn:hover{background:#2D6FFF}
        .ag-btn:disabled{opacity:.5;cursor:not-allowed}
        .ag-btn-o{background:transparent;color:rgba(250,247,242,0.85);border-color:rgba(45,111,255,0.35)}
        .ag-btn-o:hover{background:rgba(45,111,255,0.12);color:#fff}
        .ag-note{font-size:0.8rem;color:rgba(45,111,255,0.85);text-align:center;margin-top:2px;line-height:1.5}
        .ag-card{max-width:520px;margin:28px auto 0;padding:0 16px}
        .ag-box{background:rgba(13,13,32,0.72);backdrop-filter:blur(10px);border:1px solid rgba(45,111,255,0.25);border-radius:24px;padding:32px;position:relative;overflow:hidden}
        .ag-box::before{content:'';position:absolute;top:0;left:0;right:0;height:3px;background:linear-gradient(90deg,#120a94,#2D6FFF)}
        .ag-box h2{font-family:'Poppins',sans-serif;font-weight:800;font-size:1.3rem;letter-spacing:-0.02em;margin-bottom:8px}
        .ag-box p{font-size:0.9rem;color:rgba(250,247,242,0.55);line-height:1.7;margin-bottom:18px}
        .ag-field{margin-bottom:16px}
        .ag-field label{display:block;font-size:0.75rem;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:rgba(250,247,242,0.5);margin-bottom:8px}
        .ag-field input[type=text],.ag-field textarea{width:100%;padding:13px 16px;background:rgba(255,255,255,0.05);border:1.5px solid rgba(45,111,255,0.2);border-radius:10px;color:#FAF7F2;font-family:'DM Sans',sans-serif;font-size:0.95rem;outline:none}
        .ag-field input[type=text]:focus,.ag-field textarea:focus{border-color:#2D6FFF;background:rgba(45,111,255,0.06)}
        .ag-field textarea{resize:none;min-height:70px;line-height:1.5}
        .ag-ok{margin-top:12px;font-size:0.9rem;color:#4ABA7A;line-height:1.6}
        .ag-err{margin-top:12px;font-size:0.85rem;color:#E05050;text-align:center}
        .ag-foot{text-align:center;padding:40px 16px 40px;font-size:0.78rem;color:rgba(250,247,242,0.25);line-height:1.7}
        .ag-ov{position:fixed;inset:0;z-index:9000;background:rgba(9,9,21,0.9);backdrop-filter:blur(10px);display:flex;align-items:flex-end;justify-content:center;padding:0}
        .ag-modal{background:#0D0D20;border:1px solid rgba(45,111,255,0.3);border-radius:24px 24px 0 0;padding:28px 24px 32px;width:100%;max-width:520px;max-height:92vh;overflow-y:auto;position:relative}
        .ag-x{position:absolute;top:14px;right:14px;z-index:2;width:34px;height:34px;border-radius:50%;background:rgba(9,9,21,0.7);border:none;color:rgba(250,247,242,0.8);font-size:1.1rem;cursor:pointer}
        .ag-modal h3{font-family:'Poppins',sans-serif;font-weight:800;font-size:1.15rem;margin-bottom:16px;padding-right:24px}
        .ag-pick{display:block;width:100%;padding:20px;text-align:center;border:1.5px dashed rgba(45,111,255,0.45);border-radius:14px;color:rgba(250,247,242,0.7);font-size:0.92rem;cursor:pointer;margin-bottom:16px}
        .ag-prev{filter:grayscale(1) contrast(1.1);width:150px;height:150px;border-radius:50%;object-fit:cover;border:3px solid #FAF7F2;display:block;margin:0 auto 16px;box-shadow:0 4px 24px rgba(45,111,255,0.35)}
        .ag-check{display:flex;gap:12px;align-items:flex-start;padding:12px 14px;background:rgba(18,10,148,0.15);border:1.5px solid rgba(45,111,255,0.15);border-radius:10px;margin-bottom:18px;font-size:0.82rem;color:rgba(250,247,242,0.65);line-height:1.5}
        .ag-check input{width:20px;height:20px;flex-shrink:0;accent-color:#2D6FFF;margin-top:1px}
        .ag-big{filter:grayscale(1) contrast(1.1);width:100%;aspect-ratio:1/1;object-fit:cover;border-radius:16px;display:block;margin-bottom:14px}
        .ag-who{font-family:'Poppins',sans-serif;font-weight:700;font-size:1.05rem}
        .ag-msg{font-size:0.92rem;color:rgba(250,247,242,0.7);line-height:1.6;margin-top:6px}
        .ag-del{margin-top:18px;background:none;border:1.5px solid rgba(224,80,80,0.5);color:#E05050;border-radius:10px;padding:11px 16px;font-family:inherit;font-size:0.88rem;cursor:pointer;width:100%}
        .ag-del:hover{background:rgba(224,80,80,0.1)}

        .ag{position:relative;background:linear-gradient(180deg,#070713 0%,#0a1236 55%,#0d1470 100%)}
        .ag-scene{position:fixed;inset:0;pointer-events:none;z-index:0;overflow:hidden}
        .ag-aurora{position:absolute;filter:blur(40px);animation:ag-drift 16s ease-in-out infinite alternate}
        .ag-aurora.a1{left:-10%;top:-8%;width:85%;height:55%;background:radial-gradient(closest-side,rgba(45,111,255,0.4),transparent)}
        .ag-aurora.a2{right:-15%;top:2%;width:75%;height:45%;background:radial-gradient(closest-side,rgba(130,80,255,0.32),transparent);animation-delay:-6s}
        @keyframes ag-drift{from{transform:translate3d(-4%,0,0) scale(1)}to{transform:translate3d(5%,4%,0) scale(1.1)}}
        .ag-snow{position:absolute;top:0;border-radius:50%;background:#fff;animation:ag-fall linear infinite;will-change:transform}
        @keyframes ag-fall{from{transform:translate3d(0,-6vh,0)}to{transform:translate3d(var(--dx),106vh,0)}}
        .ag-hero,.ag-card,.ag-treewrap,.ag-actions,.ag-foot{position:relative;z-index:1}
        .ag-pol{position:absolute;display:block;box-sizing:border-box;transform:translate(-50%,-50%) rotate(var(--rot));background:#fdfbf6;border:none;border-radius:2px;cursor:pointer;box-shadow:0 6px 14px rgba(0,0,0,0.55);transition:transform .2s}
        .ag-pol::before{content:'';position:absolute;top:-3px;left:50%;width:7px;height:7px;margin-left:-3.5px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff3b8,#ffd45a 55%,#b8860b);box-shadow:0 1px 3px rgba(0,0,0,0.6)}
        .ag-pol img{filter:grayscale(1) contrast(1.1);width:100%;aspect-ratio:1/1;object-fit:cover;display:block}
        @media(hover:hover){.ag-pol:hover{transform:translate(-50%,-50%) rotate(var(--rot)) scale(1.12);z-index:9 !important}}
        .ag-pol.ben{box-shadow:0 0 0 2px #ffd45a,0 0 22px rgba(255,212,90,0.65)}
        .ag-star{transform-origin:50px 10px;animation:ag-star 3s ease-in-out infinite}
        @keyframes ag-star{0%,100%{transform:scale(1)}50%{transform:scale(1.12)}}
        @media(prefers-reduced-motion:reduce){.ag-snow,.ag-aurora,.ag-lamp,.ag-star{animation:none}}
        @keyframes ag-tw{0%,100%{opacity:.4}50%{opacity:1}}
        .ag-lamp{animation:ag-tw 2.4s ease-in-out infinite}
        @media(min-width:640px){.ag-ov{align-items:center;padding:24px}.ag-modal{border-radius:24px}}
        @media(max-width:768px){.ag-nav{padding:0 20px}}
      `}</style>

      <div className="ag">
        <div className="ag-scene" aria-hidden="true">
          <div className="ag-aurora a1" />
          <div className="ag-aurora a2" />
          {KARLAR.map((k, i) => (
            <i
              key={i}
              className="ag-snow"
              style={{ left: `${k.left}%`, width: k.boy, height: k.boy, opacity: k.opak, animationDuration: `${k.sure}s`, animationDelay: `${k.gecikme}s`, '--dx': `${k.kayma}px` }}
            />
          ))}
        </div>
        <nav className="ag-nav">
          <a href="/runners" className="ag-logo">bizzat <span>runners</span></a>
          <Link href="/runners" className="ag-back">← Geri dön</Link>
        </nav>

        <header className="ag-hero">
          <div className="ag-tag">Rota #045 · Yılın Son Koşusu</div>
          <h1 className="ag-title">Yılbaşı <span className="ag-accent">Ağacı</span></h1>
          <p className="ag-sub">
            Yıl boyu biriktirdiğimiz anılarımız artık <b>bizzat runners</b> ağacında! Sen de anını ağaca as.
          </p>
        </header>

        <section className="ag-card">
          <div className="ag-box">
            <h2>🎁 Hediyeleşme</h2>
            <p>
              Yılın son koşusu olan 30 Aralık koşusunda hediyelerimizi birbirimizle
              buluşturacağız. Katılmak istersen adını bırak. Üst limit 400₺. Detayları
              paylaşacağız.
            </p>
            {hKayitli ? (
              <div className="ag-ok">Tamam {hKayitli}, hediyeleşme listesindesin 🎁</div>
            ) : (
              <form onSubmit={hediyeKatil}>
                <div className="ag-field">
                  <label htmlFor="ag-hadi">Adın</label>
                  <input id="ag-hadi" type="text" value={hAd} onChange={e => setHAd(e.target.value)} placeholder="Adın (soyadın isteğe bağlı)" maxLength={60} />
                </div>
                <button type="submit" className="ag-btn" disabled={hBusy}>
                  {hBusy ? 'Kaydediliyor...' : 'Hediyeleşmeye Katıl →'}
                </button>
                {hDurum && <div className="ag-err">{hDurum}</div>}
              </form>
            )}
          </div>
        </section>

        <div className="ag-treewrap">
          <div className="ag-tree">
            <svg viewBox="0 0 100 120" aria-hidden="true" style={{ overflow: 'visible' }}>
              <defs>
                <radialGradient id="agGl" cx="50%" cy="55%" r="55%">
                  <stop offset="0" stopColor="rgba(45,111,255,0.3)" />
                  <stop offset="1" stopColor="rgba(45,111,255,0)" />
                </radialGradient>
                <linearGradient id="agZemin" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#f2f7ff" />
                  <stop offset="1" stopColor="#8fa9e6" />
                </linearGradient>
                {TIERS.map((t, i) => (
                  <linearGradient key={i} id={`agK${i}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor={i % 2 ? '#1f8a52' : '#1a7345'} />
                    <stop offset="1" stopColor="#0a3320" />
                  </linearGradient>
                ))}
                <filter id="agBlur" x="-100%" y="-100%" width="300%" height="300%">
                  <feGaussianBlur stdDeviation="1.3" />
                </filter>
              </defs>
              <rect x="-30" y="-20" width="160" height="170" fill="url(#agGl)" />
              {UZAK_CAMLAR.map(d => (
                <path key={d} d={d} fill="rgba(8,34,28,0.8)" />
              ))}
              <ellipse cx="50" cy="116" rx="62" ry="8.5" fill="url(#agZemin)" />
              {HEDIYELER.map(([x, y, w, h, c], i) => (
                <g key={i}>
                  <rect x={x} y={y} width={w} height={h} fill={c} />
                  <rect x={x + w / 2 - 0.7} y={y} width="1.4" height={h} fill="#ffd45a" />
                  <rect x={x} y={y + h / 2 - 0.7} width={w} height="1.4" fill="#ffd45a" />
                  <circle cx={x + w / 2} cy={y - 0.4} r="1.3" fill="#ffd45a" />
                </g>
              ))}
              <rect x="44" y="104" width="12" height="12" fill="#5a3a1e" />
              {[3, 2, 1, 0].map(i => (
                <g key={i}>
                  <path d={KATMANLAR[i].fill} fill={`url(#agK${i})`} />
                  <path d={KATMANLAR[i].isik} fill="rgba(255,255,255,0.06)" />
                  <path d={KATMANLAR[i].hem} fill="none" stroke="rgba(232,242,255,0.85)" strokeWidth="1.3" strokeLinecap="round" />
                  <path d={ZINCIRLER[i].d} fill="none" stroke="rgba(5,25,16,0.9)" strokeWidth="0.45" />
                  {ZINCIRLER[i].ampuller.map((a, k) => (
                    <g key={k} className="ag-lamp" style={{ animationDelay: `${((i * 3 + k) % 7) * 0.35}s` }}>
                      <circle cx={a.x} cy={a.y} r="2.3" fill={a.c} opacity="0.4" filter="url(#agBlur)" />
                      <circle cx={a.x} cy={a.y} r="0.95" fill={a.c} />
                    </g>
                  ))}
                </g>
              ))}
              <g className="ag-star">
                <circle cx="50" cy="10" r="8" fill="#ffd45a" opacity="0.3" filter="url(#agBlur)" />
                <path d={YILDIZ_YOLU} fill="#ffd45a" />
              </g>
            </svg>

            {suslar.map(s => {
              const ben = benimIdler.has(s.id)
              const pad = cap * 0.05
              return (
                <button
                  key={s.id}
                  type="button"
                  className={`ag-pol${ben ? ' ben' : ''}`}
                  style={{
                    left: `${s.x * 100}%`,
                    top: `${s.y * 100}%`,
                    width: `${cap}%`,
                    padding: `${pad}% ${pad}% ${cap * 0.17}%`,
                    '--rot': `${egim(s.id)}deg`,
                    zIndex: ben ? 3 : 1,
                  }}
                  onClick={() => setSecili(s)}
                  aria-label={`${s.ad} anısı`}
                >
                  <img src={fotoUrl(s.foto)} alt="" loading="lazy" />
                </button>
              )
            })}
          </div>
          <div className="ag-count">
            {yukleniyor
              ? 'Ağaç yükleniyor...'
              : yuklemeHata
              ? 'Ağaç yüklenemedi. Sayfayı yenile.'
              : suslar.length === 0
              ? 'İlk anıyı sen as ✨'
              : `${suslar.length} anı asıldı`}
          </div>
        </div>

        <div className="ag-actions">
          <button className="ag-btn" onClick={() => setPanel(true)}>📸 Anını Ağaca As</button>
          <button className="ag-btn ag-btn-o" onClick={hikayeOlustur} disabled={hikayeBusy || suslar.length === 0}>
            {hikayeBusy ? 'Hazırlanıyor...' : benim.length > 0 ? '📲 Ağacı Hikayeye Ekle' : '📲 Ağacı Hikayeye Ekle'}
          </button>
          {hikayeMesaj && <div className="ag-note">{hikayeMesaj}</div>}
          {benim.length > 0 && (
            <div className="ag-note">Hikaye görselinde tüm ağaç görünür, senin anın parlayan altın çerçeveyle öne çıkar.</div>
          )}
        </div>


        <div className="ag-foot">
          Run Beyond Running — Ankara<br />
          <a href="https://instagram.com/bizzatrunners" target="_blank" rel="noopener noreferrer" style={{ color: '#2D6FFF', textDecoration: 'none' }}>
            @bizzatrunners
          </a>
        </div>

        {panel && (
          <div className="ag-ov" onClick={e => { if (e.target === e.currentTarget && !gonderiyor) paneliKapat() }}>
            <div className="ag-modal">
              <button className="ag-x" onClick={paneliKapat} disabled={gonderiyor} aria-label="Kapat">✕</button>
              <h3>Anını ağaca as</h3>
              <form onSubmit={ekle}>
                {onizleme && <img className="ag-prev" src={onizleme} alt="Seçtiğin fotoğraf" />}
                <label className="ag-pick" htmlFor="ag-dosya">
                  {dosya ? 'Başka bir fotoğraf seç' : '📷 Fotoğraf seç ya da çek'}
                </label>
                <input
                  id="ag-dosya"
                  ref={dosyaRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={e => setDosya(e.target.files && e.target.files[0] ? e.target.files[0] : null)}
                />
                <div className="ag-field">
                  <label htmlFor="ag-ad">Adın</label>
                  <input id="ag-ad" type="text" value={ad} onChange={e => setAd(e.target.value)} placeholder="Sadece adın yeterli" maxLength={40} />
                </div>
                <div className="ag-field">
                  <label htmlFor="ag-mesaj">Bir not bırak (isteğe bağlı)</label>
                  <textarea id="ag-mesaj" value={mesaj} onChange={e => setMesaj(e.target.value)} placeholder="Yılın son koşusu..." maxLength={140} />
                </div>
                <label className="ag-check">
                  <input type="checkbox" checked={onay} onChange={e => setOnay(e.target.checked)} />
                  <span>Fotoğrafımın bu sayfada herkese açık görünmesini kabul ediyorum. İstediğim zaman kaldırabileceğimi biliyorum.</span>
                </label>
                <button type="submit" className="ag-btn" disabled={gonderiyor}>
                  {gonderiyor ? 'Asılıyor...' : 'Ağaca As ✨'}
                </button>
                {hata && <div className="ag-err">{hata}</div>}
              </form>
            </div>
          </div>
        )}

        {secili && (
          <div className="ag-ov" onClick={e => { if (e.target === e.currentTarget) setSecili(null) }}>
            <div className="ag-modal">
              <button className="ag-x" onClick={() => setSecili(null)} aria-label="Kapat">✕</button>
              <img className="ag-big" src={fotoUrl(secili.foto)} alt={`${secili.ad} fotoğrafı`} />
              <div className="ag-who">{secili.ad}</div>
              {secili.mesaj && <div className="ag-msg">{secili.mesaj}</div>}
              {seciliBenim && (
                <>
                  <button className="ag-btn ag-btn-o" style={{ marginTop: 18 }} onClick={hikayeOlustur} disabled={hikayeBusy}>
                    {hikayeBusy ? 'Hazırlanıyor...' : '📲 Hikayeye Ekle'}
                  </button>
                  <button className="ag-del" onClick={() => kaldir(secili)}>Fotoğrafımı kaldır</button>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </>
  )
}
