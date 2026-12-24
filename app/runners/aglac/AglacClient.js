'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { supabase } from '../../../lib/supabase'

const BUCKET = 'aglac'
const KOLONLAR = 'id, ad, mesaj, foto, x, y, created_at'
const FOTO_KENAR = 640
const LS_KEY = 'aglac_benim'
const LS_HEDIYE = 'aglac_hediye_ad'

// Ağaç geometrisi: 100 x 120 birimlik alan
const TIERS = [
  { apex: 10, bottom: 46, hw: 24 },
  { apex: 30, bottom: 76, hw: 34 },
  { apex: 52, bottom: 106, hw: 46 },
]

function icerideMi(x, y, m) {
  return TIERS.some(
    t =>
      y >= t.apex + 6 &&
      y <= t.bottom - m * 0.6 &&
      Math.abs(x - 50) <= (t.hw * (y - t.apex)) / (t.bottom - t.apex) - m
  )
}

// Süs çapı (100 birim genişlik üzerinden). Süs arttıkça küçülür.
function susCapi(n) {
  return n <= 24 ? 12 : n <= 48 ? 10 : 8
}

function yeniKonum(mevcut) {
  const r = susCapi(mevcut.length + 1) / 2
  let en = null
  let enUzak = -1
  for (let i = 0; i < 90; i++) {
    const x = 6 + Math.random() * 88
    const y = 12 + Math.random() * 94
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
  if (!en) en = { x: 50, y: 70 }
  return { x: +(en.x / 100).toFixed(4), y: +(en.y / 120).toFixed(4) }
}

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

function yildiz(ctx, cx, cy, R, r) {
  ctx.beginPath()
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    const rad = i % 2 === 0 ? R : r
    const px = cx + Math.cos(a) * rad
    const py = cy + Math.sin(a) * rad
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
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
    await document.fonts.load('400 40px "DM Sans"')
  } catch {}

  // arka plan
  const bg = ctx.createLinearGradient(0, 0, 0, H)
  bg.addColorStop(0, '#090915')
  bg.addColorStop(0.55, '#0c1140')
  bg.addColorStop(1, '#120a94')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)

  // yıldızlar
  let seed = 7
  const rnd = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = `rgba(255,255,255,${0.15 + rnd() * 0.5})`
    ctx.beginPath()
    ctx.arc(rnd() * W, rnd() * H * 0.8, 1 + rnd() * 2.4, 0, Math.PI * 2)
    ctx.fill()
  }

  // üst yazı
  ctx.textAlign = 'center'
  ctx.fillStyle = '#2D6FFF'
  ctx.font = '700 34px Poppins, sans-serif'
  ctx.fillText('R O T A  # 0 4 5', W / 2, 190)
  ctx.fillStyle = '#FAF7F2'
  ctx.font = '800 84px Poppins, sans-serif'
  ctx.fillText('Yılın Son Koşusu', W / 2, 290)
  ctx.fillStyle = 'rgba(250,247,242,0.6)'
  ctx.font = '400 38px "DM Sans", sans-serif'
  ctx.fillText('30 Aralık · 20.00', W / 2, 352)

  // ağaç
  const S = 9.6
  const ox = 60
  const oy = 410
  const px = x => ox + x * S
  const py = y => oy + y * S

  ctx.save()
  ctx.shadowColor = 'rgba(45,111,255,0.45)'
  ctx.shadowBlur = 60
  ctx.fillStyle = '#5a3a1e'
  ctx.fillRect(px(44), py(104), 12 * S, 14 * S)
  ctx.restore()

  TIERS.forEach((t, i) => {
    const g = ctx.createLinearGradient(0, py(t.apex), 0, py(t.bottom))
    g.addColorStop(0, i % 2 ? '#1c7a4a' : '#17663f')
    g.addColorStop(1, '#0c3b24')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.moveTo(px(50), py(t.apex))
    ctx.lineTo(px(50 + t.hw), py(t.bottom))
    ctx.lineTo(px(50 - t.hw), py(t.bottom))
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = 'rgba(255,255,255,0.08)'
    ctx.lineWidth = 3
    ctx.stroke()
  })

  ctx.save()
  ctx.shadowColor = '#ffd45a'
  ctx.shadowBlur = 40
  ctx.fillStyle = '#ffd45a'
  yildiz(ctx, px(50), py(8), 5.2 * S, 2.2 * S)
  ctx.fill()
  ctx.restore()

  // süsler: önce diğerleri, sonra benimkiler üstte
  const cap = susCapi(suslar.length)
  const sirali = [...suslar].sort(
    (a, b) => (benimIdler.has(a.id) ? 1 : 0) - (benimIdler.has(b.id) ? 1 : 0)
  )
  const resimler = await Promise.all(sirali.map(s => resimYukle(fotoUrl(s.foto))))

  sirali.forEach((s, i) => {
    const benim = benimIdler.has(s.id)
    const r = ((benim ? cap * 1.3 : cap) / 2) * S
    const cx = px(s.x * 100)
    const cy = py(s.y * 120)
    ctx.save()
    if (benim) {
      ctx.shadowColor = '#ffd45a'
      ctx.shadowBlur = 50
    } else {
      ctx.shadowColor = 'rgba(0,0,0,0.45)'
      ctx.shadowBlur = 14
    }
    ctx.beginPath()
    ctx.arc(cx, cy, r + (benim ? 8 : 4), 0, Math.PI * 2)
    ctx.fillStyle = benim ? '#ffd45a' : '#FAF7F2'
    ctx.fill()
    ctx.restore()

    ctx.save()
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    ctx.clip()
    const img = resimler[i]
    if (img) {
      ctx.drawImage(img, cx - r, cy - r, r * 2, r * 2)
    } else {
      ctx.fillStyle = '#120a94'
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2)
    }
    ctx.restore()
  })

  // alt yazı
  ctx.fillStyle = '#FAF7F2'
  ctx.font = '800 64px Poppins, sans-serif'
  ctx.fillText('bizzat runners', W / 2, 1700)
  ctx.fillStyle = '#2D6FFF'
  ctx.font = '600 34px "DM Sans", sans-serif'
  ctx.fillText('Yılbaşı Ağacımız · @bizzatrunners', W / 2, 1760)
  ctx.fillStyle = 'rgba(250,247,242,0.45)'
  ctx.font = '400 30px "DM Sans", sans-serif'
  ctx.fillText('Run Beyond Running — Ankara', W / 2, 1815)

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
  const cap = susCapi(suslar.length)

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
        .ag{background:#090915;min-height:100vh;font-family:'DM Sans',sans-serif;color:#FAF7F2;overflow-x:hidden}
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
        .ag-sus{position:absolute;transform:translate(-50%,-50%);border-radius:50%;border:2.5px solid #FAF7F2;background:#120a94;padding:0;cursor:pointer;overflow:hidden;box-shadow:0 2px 10px rgba(0,0,0,0.5);transition:transform .18s}
        .ag-sus:hover{transform:translate(-50%,-50%) scale(1.25);z-index:5}
        .ag-sus img{width:100%;height:100%;object-fit:cover;display:block}
        .ag-sus.ben{border-color:#ffd45a;box-shadow:0 0 0 3px rgba(255,212,90,0.35),0 2px 12px rgba(0,0,0,0.5)}
        .ag-count{text-align:center;font-size:0.82rem;color:rgba(250,247,242,0.45);margin-top:6px}
        .ag-actions{display:flex;flex-direction:column;gap:12px;max-width:420px;margin:22px auto 0;padding:0 16px}
        .ag-btn{width:100%;padding:16px;background:#120a94;color:#fff;border:1.5px solid #2D6FFF;border-radius:12px;font-family:'DM Sans',sans-serif;font-size:1rem;font-weight:700;cursor:pointer;transition:all .2s}
        .ag-btn:hover{background:#2D6FFF}
        .ag-btn:disabled{opacity:.5;cursor:not-allowed}
        .ag-btn-o{background:transparent;color:rgba(250,247,242,0.85);border-color:rgba(45,111,255,0.35)}
        .ag-btn-o:hover{background:rgba(45,111,255,0.12);color:#fff}
        .ag-note{font-size:0.8rem;color:rgba(45,111,255,0.85);text-align:center;margin-top:2px;line-height:1.5}
        .ag-card{max-width:520px;margin:28px auto 0;padding:0 16px}
        .ag-box{background:#0D0D20;border:1px solid rgba(45,111,255,0.2);border-radius:24px;padding:32px;position:relative;overflow:hidden}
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
        .ag-prev{width:150px;height:150px;border-radius:50%;object-fit:cover;border:3px solid #FAF7F2;display:block;margin:0 auto 16px;box-shadow:0 4px 24px rgba(45,111,255,0.35)}
        .ag-check{display:flex;gap:12px;align-items:flex-start;padding:12px 14px;background:rgba(18,10,148,0.15);border:1.5px solid rgba(45,111,255,0.15);border-radius:10px;margin-bottom:18px;font-size:0.82rem;color:rgba(250,247,242,0.65);line-height:1.5}
        .ag-check input{width:20px;height:20px;flex-shrink:0;accent-color:#2D6FFF;margin-top:1px}
        .ag-big{width:100%;aspect-ratio:1/1;object-fit:cover;border-radius:16px;display:block;margin-bottom:14px}
        .ag-who{font-family:'Poppins',sans-serif;font-weight:700;font-size:1.05rem}
        .ag-msg{font-size:0.92rem;color:rgba(250,247,242,0.7);line-height:1.6;margin-top:6px}
        .ag-del{margin-top:18px;background:none;border:1.5px solid rgba(224,80,80,0.5);color:#E05050;border-radius:10px;padding:11px 16px;font-family:inherit;font-size:0.88rem;cursor:pointer;width:100%}
        .ag-del:hover{background:rgba(224,80,80,0.1)}
        @keyframes ag-tw{0%,100%{opacity:.35}50%{opacity:1}}
        .ag-lamp{animation:ag-tw 2.4s ease-in-out infinite}
        @media(min-width:640px){.ag-ov{align-items:center;padding:24px}.ag-modal{border-radius:24px}}
        @media(max-width:768px){.ag-nav{padding:0 20px}}
      `}</style>

      <div className="ag">
        <nav className="ag-nav">
          <a href="/runners" className="ag-logo">bizzat <span>runners</span></a>
          <Link href="/runners" className="ag-back">← Geri dön</Link>
        </nav>

        <header className="ag-hero">
          <div className="ag-tag">Rota #045 · Yılın Son Koşusu</div>
          <h1 className="ag-title">Yılbaşı <span className="ag-accent">Ağacı</span></h1>
          <p className="ag-sub">
            <b>30 Aralık · 20.00.</b> Koşudan anını ağacımıza as, hikayende paylaş.
            Sıcak çikolatalar bizden 🍫
          </p>
        </header>

        <section className="ag-card">
          <div className="ag-box">
            <h2>🎁 Hediyeleşme</h2>
            <p>
              Yılın son koşusunda hediyeleşmeye katılmak istersen adını bırak. Detayları
              koşudan önce sana ileteceğiz.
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
            <svg viewBox="0 0 100 120" aria-hidden="true">
              <defs>
                <linearGradient id="agT1" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#1c7a4a" />
                  <stop offset="1" stopColor="#0c3b24" />
                </linearGradient>
                <linearGradient id="agT2" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#17663f" />
                  <stop offset="1" stopColor="#0a3320" />
                </linearGradient>
                <filter id="agGlow" x="-50%" y="-50%" width="200%" height="200%">
                  <feGaussianBlur stdDeviation="2.2" />
                </filter>
              </defs>
              <ellipse cx="50" cy="70" rx="46" ry="52" fill="rgba(45,111,255,0.12)" filter="url(#agGlow)" />
              <rect x="44" y="104" width="12" height="14" rx="1.5" fill="#5a3a1e" />
              {TIERS.map((t, i) => (
                <polygon
                  key={i}
                  points={`50,${t.apex} ${50 + t.hw},${t.bottom} ${50 - t.hw},${t.bottom}`}
                  fill={i % 2 ? 'url(#agT1)' : 'url(#agT2)'}
                  stroke="rgba(255,255,255,0.08)"
                  strokeWidth="0.4"
                />
              ))}
              <polygon
                points="50,2.6 52.4,7.4 57.6,8.1 53.8,11.7 54.8,16.9 50,14.4 45.2,16.9 46.2,11.7 42.4,8.1 47.6,7.4"
                fill="#ffd45a"
              />
              {[[40, 36], [60, 40], [34, 62], [66, 66], [44, 88], [58, 92], [26, 98], [74, 98]].map(([x, y], i) => (
                <circle key={i} className="ag-lamp" cx={x} cy={y} r="0.9" fill="#ffe9a6" style={{ animationDelay: `${i * 0.3}s` }} />
              ))}
            </svg>

            {suslar.map(s => (
              <button
                key={s.id}
                type="button"
                className={`ag-sus${benimIdler.has(s.id) ? ' ben' : ''}`}
                style={{ left: `${s.x * 100}%`, top: `${s.y * 100}%`, width: `${cap}%` }}
                onClick={() => setSecili(s)}
                aria-label={`${s.ad} süsü`}
              >
                <img src={fotoUrl(s.foto)} alt="" loading="lazy" />
              </button>
            ))}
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
            {hikayeBusy ? 'Hazırlanıyor...' : '📲 Hikayeye Ekle'}
          </button>
          {hikayeMesaj && <div className="ag-note">{hikayeMesaj}</div>}
          {benim.length > 0 && (
            <div className="ag-note">Senin süsün altın çerçevede görünür, hikaye görselinde de öne çıkar.</div>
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
