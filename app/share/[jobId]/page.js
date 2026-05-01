'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Download, Copy, Loader2, AlertTriangle, Zap, ArrowLeft } from 'lucide-react'
import { toast } from 'sonner'
import { Toaster } from '@/components/ui/sonner'

export default function SharePage({ params }) {
  const { jobId } = params
  const [job, setJob] = useState(null)
  const [audit, setAudit] = useState(null)
  const [err, setErr] = useState(null)

  useEffect(() => {
    let alive = true
    const tick = async () => {
      try {
        const r = await fetch(`/api/jobs/${jobId}`)
        const j = await r.json()
        if (!alive) return
        if (!j.ok) { setErr(j.error || 'not found'); return }
        setJob(j.job); setAudit(j.audit)
      } catch (e) { if (alive) setErr(String(e.message || e)) }
    }
    tick()
    const t = setInterval(tick, 4000)
    return () => { alive = false; clearInterval(t) }
  }, [jobId])

  if (err) {
    return (
      <div className="min-h-screen grid place-items-center px-4">
        <div className="brut-card brut-shadow p-8 text-center max-w-md">
          <AlertTriangle className="w-10 h-10 mx-auto mb-3 text-[#ff3366]" />
          <div className="font-display text-2xl uppercase mb-2">Share link not found</div>
          <div className="font-mono text-sm">{err}</div>
          <Link href="/" className="brut-btn brut-press inline-flex items-center gap-2 px-5 py-3 mt-5 text-sm"><ArrowLeft className="w-4 h-4" strokeWidth={3}/> HOME</Link>
        </div>
      </div>
    )
  }
  if (!job) {
    return <div className="min-h-screen grid place-items-center"><Loader2 className="w-10 h-10 animate-spin" /></div>
  }

  const items = (job.items || []).filter(i => i.status === 'done')
  const brand = audit?.brand || job.brand || 'brand'

  return (
    <div className="min-h-screen relative">
      <Toaster position="top-right" />
      <header className="sticky top-0 z-40 bg-[#fef200] border-b-[6px] border-black">
        <div className="max-w-[1500px] mx-auto px-6 py-4 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3">
            <div className="w-10 h-10 bg-black grid place-items-center brut-border-thick" style={{boxShadow:'4px 4px 0 #ff3366'}}>
              <Zap className="w-6 h-6 text-[#fef200]" strokeWidth={3} />
            </div>
            <div className="font-display text-2xl tracking-tight">BRUTAL/ADS</div>
          </Link>
          <div className="font-mono text-xs font-bold uppercase brut-border bg-white px-3 py-1.5">SHARED GALLERY · READ-ONLY</div>
        </div>
      </header>

      <main className="max-w-[1500px] mx-auto px-6 pt-10 pb-24">
        <div className="tag-pill mb-3" style={{background:'#a855f7', color:'#fff'}}>▍ SHARED CREATIVES</div>
        <h1 className="font-display text-5xl lg:text-6xl uppercase">{brand}</h1>
        {audit?.audit?.tagline && <div className="font-display text-2xl uppercase mt-2 opacity-80">"{audit.audit.tagline}"</div>}
        <div className="font-mono text-xs uppercase mt-3 opacity-70">{items.length} / {job.total} creatives ready</div>

        <div className="masonry mt-10">
          {items.map(it => <ShareCard key={it.id} item={it} brand={brand} />)}
        </div>

        {items.length === 0 && (
          <div className="brut-card brut-shadow p-10 text-center mt-10">
            <Loader2 className="w-10 h-10 animate-spin mx-auto mb-4" />
            <div className="font-display text-2xl uppercase">Creatives still cooking…</div>
            <div className="font-mono text-xs uppercase mt-1 opacity-70">This page auto-refreshes</div>
          </div>
        )}
      </main>

      <footer className="border-t-[6px] border-black bg-black text-[#fef200] py-6">
        <div className="max-w-[1500px] mx-auto px-6 flex flex-col md:flex-row items-center justify-between gap-4 font-mono text-xs uppercase">
          <div>© BRUTAL/ADS — built loud.</div>
          <Link href="/" className="underline">Generate your own ads →</Link>
        </div>
      </footer>
    </div>
  )
}

function ShareCard({ item, brand }) {
  const safeBrand = (brand || 'brand').replace(/\s+/g, '-').toLowerCase()
  const filename = `${safeBrand}-${item.formatId}-v${item.variant||1}.png`

  const onCopy = async () => {
    try {
      const res = await fetch(item.url)
      const blob = await res.blob()
      const pngBlob = blob.type === 'image/png' ? blob : new Blob([await blob.arrayBuffer()], { type: 'image/png' })
      if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) { toast.error('Clipboard not supported'); return }
      await navigator.clipboard.write([ new ClipboardItem({ 'image/png': pngBlob }) ])
      toast.success('Image copied')
    } catch (e) { toast.error('Copy failed') }
  }
  const onDownload = () => {
    const a = document.createElement('a')
    a.href = `/api/download?path=${encodeURIComponent(item.url)}&name=${encodeURIComponent(filename)}`
    a.download = filename
    document.body.appendChild(a); a.click(); a.remove()
  }
  return (
    <div className="brut-card brut-shadow group overflow-hidden relative">
      <span className="absolute top-3 left-3 z-10 tag-pill" style={{background:'#0a0a0a', color:'#fef200'}}>V{item.variant || 1}</span>
      <div className="aspect-square overflow-hidden border-b-4 border-black bg-black">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={item.url} alt={item.label} className="w-full h-full object-cover" />
      </div>
      <div className="p-4 bg-white">
        <div className="mb-3">
          <div className="font-display text-sm uppercase leading-tight truncate">{item.label}</div>
          <div className="font-mono text-[10px] uppercase opacity-70 truncate">{item.category}</div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button onClick={onCopy} className="brut-btn brut-press py-2 text-[11px] flex items-center justify-center gap-1"><Copy className="w-3.5 h-3.5" strokeWidth={3}/> COPY</button>
          <button onClick={onDownload} className="brut-btn brut-press py-2 text-[11px] flex items-center justify-center gap-1"><Download className="w-3.5 h-3.5" strokeWidth={3}/> SAVE</button>
        </div>
      </div>
    </div>
  )
}
