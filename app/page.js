'use client'
import { useState, useEffect, useRef } from 'react'
import { ArrowRight, Loader2, Download, Check, Zap, Sparkles, AlertTriangle, RotateCcw, Copy, Film, Pencil, RefreshCw, Share2, History, X } from 'lucide-react'
import { toast } from 'sonner'

const AD_CATEGORIES = [
  {
    key: 'social_proof',
    name: 'Social Proof & Trust',
    color: '#fef200',
    formats: [
      { id: 'testimonial_cards', name: 'Testimonial Cards' },
      { id: 'review_cards', name: 'Review Cards' },
      { id: 'before_after_ugc', name: 'Before & After UGC' },
      { id: 'press_editorial', name: 'Press / Editorial Layouts' },
      { id: 'lifestyle_ugc_selfies', name: 'Lifestyle UGC Selfies' },
      { id: 'unboxing_vibe', name: 'Unboxing Vibe' },
    ],
  },
  {
    key: 'direct_response',
    name: 'Direct Response & Offers',
    color: '#ff3366',
    formats: [
      { id: 'headline_ads', name: 'Headline Ads' },
      { id: 'offer_promotions', name: 'Offer Promotions' },
      { id: 'us_vs_them', name: 'Us vs Them (Competitors)' },
      { id: 'negative_marketing', name: 'Negative Marketing / Bait & Switch' },
      { id: 'stats_radial', name: 'Stats / Radial Callouts' },
      { id: 'data_roi', name: 'Data / ROI Infographic' },
    ],
  },
  {
    key: 'brand_story',
    name: 'Brand & Story',
    color: '#00e0ff',
    formats: [
      { id: 'manifesto_ads', name: 'Manifesto Ads' },
      { id: 'product_story', name: 'Product Story Based' },
      { id: 'founder_story', name: 'Founder Story / Behind the Scenes' },
    ],
  },
  {
    key: 'creative_native',
    name: 'Creative & Native Formats',
    color: '#a855f7',
    formats: [
      { id: 'feature_callouts', name: 'Feature Call Outs' },
      { id: 'ingredient_heros', name: 'Ingredient Heros' },
      { id: 'faux_phone_screens', name: 'Faux iPhone/Android Screenshots' },
      { id: 'post_it_note', name: 'Post-it Note Style' },
      { id: 'meme_trend', name: 'Meme / Trend Hijack' },
    ],
  },
]

const STAGES = ['input', 'audit', 'gallery']

export default function App() {
  const [stage, setStage] = useState('input')
  const [brand, setBrand] = useState('')
  const [url, setUrl] = useState('')
  const [auditLoading, setAuditLoading] = useState(false)
  const [audit, setAudit] = useState(null)
  const [auditId, setAuditId] = useState(null)
  const [selected, setSelected] = useState(new Set())
  const [customPrompts, setCustomPrompts] = useState({}) // {formatId: prompt}
  const [job, setJob] = useState(null)
  const [polling, setPolling] = useState(false)
  const pollRef = useRef(null)
  const [showHistory, setShowHistory] = useState(false)

  // -------- Page 1: Generate audit --------
  const submitAudit = async (e) => {
    e?.preventDefault?.()
    if (!brand.trim() || !url.trim()) {
      toast.error('Brand name and URL are required')
      return
    }
    setAuditLoading(true)
    try {
      const r = await fetch('/api/audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ brand: brand.trim(), url: url.trim() })
      })
      const j = await r.json()
      if (!j.ok) throw new Error(j.error || 'Audit failed')
      setAudit(j.audit)
      setAuditId(j.id)
      // pre-select 6 popular formats
      setSelected(new Set(['testimonial_cards','headline_ads','offer_promotions','stats_radial','manifesto_ads','feature_callouts']))
      setStage('audit')
      toast.success('Brand audit ready')
    } catch (err) {
      toast.error(err.message)
    } finally {
      setAuditLoading(false)
    }
  }

  // -------- Page 2: Toggle formats + generate --------
  const toggle = (id) => {
    setSelected(prev => {
      const n = new Set(prev)
      if (n.has(id)) {
        n.delete(id)
        setCustomPrompts(p => { const { [id]:_, ...rest } = p; return rest })
      } else {
        n.add(id)
      }
      return n
    })
  }

  const setPromptFor = (id, prompt) => {
    setCustomPrompts(p => ({ ...p, [id]: prompt }))
  }
  const clearPromptFor = (id) => {
    setCustomPrompts(p => { const { [id]:_, ...rest } = p; return rest })
  }

  const generateAds = async () => {
    if (selected.size === 0) { toast.error('Pick at least one ad format'); return }
    try {
      const formats = Array.from(selected).map(id => customPrompts[id] ? { id, prompt: customPrompts[id] } : id)
      const r = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ auditId, formats })
      })
      const j = await r.json()
      if (!j.ok) throw new Error(j.error || 'Generation failed to start')
      setJob({ id: j.jobId, status: 'pending', items: [] })
      setStage('gallery')
      setPolling(true)
    } catch (err) {
      toast.error(err.message)
    }
  }

  // -------- Regenerate single card --------
  const regenItem = async (itemId, prompt) => {
    if (!job?.id) return
    try {
      const r = await fetch('/api/regenerate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jobId: job.id, itemId, prompt: prompt || undefined })
      })
      const j = await r.json()
      if (!j.ok) throw new Error(j.error || 'regen failed')
      toast.success('Regenerating…')
      setPolling(true)
    } catch (e) { toast.error(e.message) }
  }

  // -------- History: open a past audit --------
  const openHistoryAudit = async (item) => {
    setAudit(item.audit || { colors: item.colors, tone: item.tone, tagline: item.tagline, story: item.story })
    setAuditId(item.id)
    setBrand(item.brand)
    setUrl(item.url)
    setShowHistory(false)
    if (item.latestJob?.id) {
      // load that job into the gallery
      try {
        const r = await fetch(`/api/jobs/${item.latestJob.id}`)
        const j = await r.json()
        if (j.ok) {
          setJob(j.job)
          if (j.audit?.audit) setAudit(j.audit.audit)
          setStage('gallery')
          if (j.job.status !== 'done' && j.job.status !== 'error') setPolling(true)
          return
        }
      } catch {}
    }
    setSelected(new Set(['testimonial_cards','headline_ads','offer_promotions','stats_radial','manifesto_ads','feature_callouts']))
    setStage('audit')
  }

  // -------- Page 3: Poll job --------
  useEffect(() => {
    if (!polling || !job?.id) return
    const tick = async () => {
      try {
        const r = await fetch(`/api/jobs/${job.id}`)
        const j = await r.json()
        if (j.ok) {
          setJob(j.job)
          if (j.job.status === 'done' || j.job.status === 'error') {
            setPolling(false)
            if (j.job.status === 'done') toast.success('All ads ready')
          }
        }
      } catch {}
    }
    tick()
    pollRef.current = setInterval(tick, 2500)
    return () => clearInterval(pollRef.current)
  }, [polling, job?.id])

  const restart = () => {
    setStage('input'); setAudit(null); setAuditId(null); setJob(null); setSelected(new Set()); setBrand(''); setUrl('')
  }

  return (
    <div className="min-h-screen relative overflow-x-hidden">
      <Header stage={stage} onRestart={restart} onHistory={() => setShowHistory(true)} />
      {stage === 'input' && (
        <InputPage brand={brand} url={url} setBrand={setBrand} setUrl={setUrl} loading={auditLoading} onSubmit={submitAudit} />
      )}
      {stage === 'audit' && audit && (
        <AuditPage audit={audit} brand={brand} url={url} auditId={auditId}
          selected={selected} toggle={toggle}
          customPrompts={customPrompts} setPromptFor={setPromptFor} clearPromptFor={clearPromptFor}
          onGenerate={generateAds} />
      )}
      {stage === 'gallery' && job && (
        <GalleryPage job={job} audit={audit} brand={brand} onRestart={restart} onBack={() => setStage('audit')} onRegen={regenItem} />
      )}
      {showHistory && (
        <HistoryDrawer onClose={() => setShowHistory(false)} onPick={openHistoryAudit} />
      )}
      <Footer />
    </div>
  )
}

function Header({ stage, onRestart, onHistory }) {
  return (
    <header className="sticky top-0 z-40 bg-[#fef200] border-b-[6px] border-black">
      <div className="max-w-[1500px] mx-auto px-6 py-4 flex items-center justify-between gap-3">
        <button onClick={onRestart} className="flex items-center gap-3 group">
          <div className="w-10 h-10 bg-black grid place-items-center brut-border-thick" style={{boxShadow:'4px 4px 0 #ff3366'}}>
            <Zap className="w-6 h-6 text-[#fef200]" strokeWidth={3} />
          </div>
          <div className="font-display text-2xl tracking-tight">BRUTAL/ADS</div>
        </button>
        <div className="hidden lg:flex items-center gap-2 font-mono text-xs font-bold uppercase">
          {STAGES.map((s, i) => (
            <div key={s} className="flex items-center gap-2">
              <div className={`px-3 py-1.5 brut-border ${stage===s ? 'bg-black text-[#fef200]' : 'bg-white text-black'}`}>
                0{i+1} / {s}
              </div>
              {i < STAGES.length - 1 && <span className="text-black">→</span>}
            </div>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <button onClick={onHistory} className="brut-btn brut-press px-4 py-2 text-xs flex items-center gap-2"><History className="w-4 h-4" strokeWidth={3}/>HISTORY</button>
          <button onClick={onRestart} className="brut-btn brut-press px-4 py-2 text-xs">NEW</button>
        </div>
      </div>
      <Marquee />
    </header>
  )
}

function Marquee() {
  const items = ['BRAND AUDIT', '★', 'AD CREATIVE GENERATION', '★', 'POWERED BY AI', '★', 'SHIP FAST.', '★', 'BREAK THE GRID', '★']
  return (
    <div className="bg-black text-[#fef200] py-2 overflow-hidden border-t-[3px] border-black">
      <div className="scroll-marquee font-display text-sm uppercase tracking-widest">
        {[...items, ...items, ...items].map((t, i) => <span key={i}>{t}</span>)}
      </div>
    </div>
  )
}

function Footer() {
  return (
    <footer className="mt-24 border-t-[6px] border-black bg-black text-[#fef200] py-6">
      <div className="max-w-[1500px] mx-auto px-6 flex flex-col md:flex-row items-center justify-between gap-4 font-mono text-xs uppercase">
        <div>© BRUTAL/ADS — built loud.</div>
        <div>CLAUDE x GPT-IMAGE-1 // EMERGENT</div>
      </div>
    </footer>
  )
}

/* ======================= PAGE 1: INPUT ======================= */
function InputPage({ brand, url, setBrand, setUrl, loading, onSubmit }) {
  return (
    <main className="relative">
      <div className="absolute inset-0 stripes-bg opacity-[0.06] pointer-events-none" />
      <div className="max-w-[1500px] mx-auto px-6 pt-16 pb-24 relative">
        <div className="grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7">
            <div className="tag-pill mb-6">▍ AI AD AGENCY OS</div>
            <h1 className="font-display text-[64px] sm:text-[88px] lg:text-[112px] leading-[0.85] uppercase">
              Steal<br/>
              <span className="inline-block bg-black text-[#fef200] px-3 -rotate-1">attention.</span><br/>
              Not <span className="inline-block bg-[#ff3366] text-white px-3 rotate-1">budgets.</span>
            </h1>
            <p className="mt-8 max-w-xl text-lg font-mono font-bold text-black">
              Drop a brand. We dissect it, rip its DNA, and spit out scroll-stopping ads in 4 categories — at the speed of sound.
            </p>
            <div className="mt-8 flex flex-wrap gap-3 font-mono text-xs font-bold uppercase">
              <span className="tag-pill">01 / Audit</span>
              <span className="tag-pill" style={{background:'#ff3366', color:'#fff', borderColor:'#0a0a0a'}}>02 / Pick formats</span>
              <span className="tag-pill" style={{background:'#00e0ff', color:'#0a0a0a'}}>03 / Generate</span>
            </div>
          </div>
          <div className="lg:col-span-5">
            <form onSubmit={onSubmit} className="brut-card p-6 sm:p-8 brut-shadow-lg">
              <div className="flex items-center justify-between mb-6">
                <div className="font-display text-xl uppercase">// Generate Audit</div>
                <div className="w-3 h-3 bg-[#ff3366] animate-pulse" />
              </div>
              <label className="block font-mono text-[11px] font-bold uppercase mb-2 tracking-widest">Brand Name</label>
              <input value={brand} onChange={e=>setBrand(e.target.value)} placeholder="e.g. Liquid Death" className="brut-input w-full px-4 py-4 text-lg mb-5" />
              <label className="block font-mono text-[11px] font-bold uppercase mb-2 tracking-widest">Website URL</label>
              <input value={url} onChange={e=>setUrl(e.target.value)} placeholder="https://liquiddeath.com" className="brut-input w-full px-4 py-4 text-lg mb-7" />
              <button type="submit" disabled={loading} className="brut-btn-glow brut-press w-full py-5 text-xl font-display flex items-center justify-center gap-3">
                {loading ? (<><Loader2 className="w-5 h-5 animate-spin" />Auditing brand...</>) : (<>Generate Audit <ArrowRight className="w-5 h-5" strokeWidth={3} /></>)}
              </button>
              <div className="mt-5 font-mono text-[10px] uppercase opacity-70 text-center tracking-widest">★ Powered by Claude + gpt-image-1 ★</div>
            </form>
          </div>
        </div>
        <FeatureRow />
      </div>
    </main>
  )
}

function FeatureRow() {
  const items = [
    { t: '4 Categories', d: 'Social Proof, Direct Response, Brand Story, Native', c: '#fef200' },
    { t: '20+ Formats', d: 'From testimonials to meme hijacks', c: '#ff3366' },
    { t: 'AI Brand DNA', d: 'Colors, tone & story extracted live', c: '#00e0ff' },
    { t: 'Download Ready', d: 'Square 1024 PNG. Drop into any feed.', c: '#a855f7' },
  ]
  return (
    <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-5 mt-20">
      {items.map((x, i) => (
        <div key={i} className="brut-card p-5 brut-shadow" style={{background: x.c}}>
          <div className="font-display text-2xl uppercase mb-1">{x.t}</div>
          <div className="font-mono text-sm font-bold">{x.d}</div>
        </div>
      ))}
    </div>
  )
}

/* ======================= PAGE 2: AUDIT + SELECTION ======================= */
function AuditPage({ audit, brand, url, auditId, selected, toggle, customPrompts, setPromptFor, clearPromptFor, onGenerate }) {
  const colors = audit.colors || []
  const tones = audit.tone || []
  return (
    <main className="relative pb-32">
      <div className="max-w-[1500px] mx-auto px-6 pt-10">
        <div className="flex items-end justify-between flex-wrap gap-4 mb-8">
          <div>
            <div className="tag-pill mb-3" style={{background:'#ff3366', color:'#fff'}}>▍ STEP 02 / BRAND DNA EXTRACTED</div>
            <h2 className="font-display text-5xl lg:text-6xl uppercase">{brand} <span className="font-mono text-base normal-case">// {url}</span></h2>
          </div>
        </div>

        {/* identity card */}
        <div className="brut-card brut-shadow-lg overflow-hidden mb-12">
          <div className="grid lg:grid-cols-12">
            <div className="lg:col-span-4 p-7 border-b-4 lg:border-b-0 lg:border-r-4 border-black bg-[#fef200]">
              <div className="font-mono text-[11px] font-bold uppercase tracking-widest mb-3">// COLORS</div>
              <div className="flex flex-wrap gap-3">
                {colors.map((c, i) => (
                  <div key={i} className="flex flex-col items-center gap-2">
                    <div className="w-16 h-16 brut-border" style={{ background: c, boxShadow:'4px 4px 0 #0a0a0a' }} />
                    <div className="font-mono text-[10px] font-bold">{c}</div>
                  </div>
                ))}
              </div>
              <div className="mt-7 font-mono text-[11px] font-bold uppercase tracking-widest mb-3">// TONE</div>
              <div className="flex flex-wrap gap-2">
                {tones.map((t, i) => <span key={i} className="tag-pill" style={{background: i%2 ? '#ff3366':'#0a0a0a', color:'#fff'}}>{t}</span>)}
              </div>
              {audit.tagline && (
                <div className="mt-7">
                  <div className="font-mono text-[11px] font-bold uppercase tracking-widest mb-2">// TAGLINE</div>
                  <div className="font-display text-xl uppercase">“{audit.tagline}”</div>
                </div>
              )}
            </div>
            <div className="lg:col-span-8 p-7 bg-white">
              <div className="font-mono text-[11px] font-bold uppercase tracking-widest mb-3">// STORY</div>
              <p className="text-xl leading-snug font-medium mb-6">{audit.story}</p>
              {audit.tone_summary && (
                <>
                  <div className="font-mono text-[11px] font-bold uppercase tracking-widest mb-2">// VOICE</div>
                  <p className="text-base font-mono mb-5">{audit.tone_summary}</p>
                </>
              )}
              {audit.audience && (
                <>
                  <div className="font-mono text-[11px] font-bold uppercase tracking-widest mb-2">// AUDIENCE</div>
                  <p className="text-base font-mono mb-5">{audit.audience}</p>
                </>
              )}
              {audit.product_summary && (
                <>
                  <div className="font-mono text-[11px] font-bold uppercase tracking-widest mb-2">// PRODUCT</div>
                  <p className="text-base font-mono">{audit.product_summary}</p>
                </>
              )}
            </div>
          </div>
        </div>

        {/* selection */}
        <div className="flex items-end justify-between flex-wrap gap-4 mb-6">
          <div>
            <div className="tag-pill mb-3" style={{background:'#00e0ff'}}>▍ AD FORMATS</div>
            <h3 className="font-display text-4xl uppercase">Pick your weapons.</h3>
          </div>
          <div className="font-mono text-sm font-bold uppercase brut-border bg-white px-4 py-2">{selected.size} selected</div>
        </div>

        <div className="space-y-8">
          {AD_CATEGORIES.map(cat => (
            <CategoryBlock key={cat.key} category={cat} selected={selected} toggle={toggle}
              auditId={auditId} customPrompts={customPrompts}
              setPromptFor={setPromptFor} clearPromptFor={clearPromptFor} />
          ))}
        </div>
      </div>

      {/* sticky generate */}
      <div className="fixed bottom-0 left-0 right-0 z-50 border-t-[6px] border-black bg-[#fef200]">
        <div className="max-w-[1500px] mx-auto px-6 py-4 flex items-center justify-between gap-4">
          <div className="font-mono text-xs sm:text-sm font-bold uppercase">
            ✦ {selected.size} format{selected.size===1?'':'s'} × 2 variants → ~{selected.size * 25}s gen time
          </div>
          <button onClick={onGenerate} disabled={selected.size===0} className="brut-btn-glow brut-press px-6 sm:px-10 py-4 text-lg sm:text-2xl font-display flex items-center gap-3">
            <Sparkles className="w-5 h-5" strokeWidth={3}/> Generate Ads <ArrowRight className="w-5 h-5" strokeWidth={3}/>
          </button>
        </div>
      </div>
    </main>
  )
}

function CategoryBlock({ category, selected, toggle, auditId, customPrompts, setPromptFor, clearPromptFor }) {
  const [editing, setEditing] = useState(null) // formatId or null
  const [draft, setDraft] = useState('')
  const [loadingPrompt, setLoadingPrompt] = useState(false)

  const openEditor = async (fid) => {
    setEditing(fid)
    if (customPrompts?.[fid]) {
      setDraft(customPrompts[fid]); return
    }
    setLoadingPrompt(true)
    try {
      const r = await fetch('/api/preview-prompt', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ auditId, formatId: fid })
      })
      const j = await r.json()
      setDraft(j.ok ? j.prompt : '')
    } catch { setDraft('') }
    setLoadingPrompt(false)
  }
  const closeEditor = () => { setEditing(null); setDraft('') }
  const saveEditor = () => {
    if (editing) setPromptFor(editing, draft.trim())
    closeEditor()
    toast.success('Custom prompt saved')
  }
  const resetEditor = () => {
    if (editing) { clearPromptFor(editing); closeEditor(); toast('Reset to default prompt') }
  }

  return (
    <div className="brut-card brut-shadow overflow-hidden">
      <div className="px-5 py-4 border-b-4 border-black flex items-center justify-between" style={{ background: category.color }}>
        <div className="font-display text-xl sm:text-2xl uppercase">{category.name}</div>
        <div className="font-mono text-[11px] font-bold uppercase">{category.formats.filter(f=>selected.has(f.id)).length} / {category.formats.length}</div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-0 bg-white">
        {category.formats.map((f, i) => {
          const on = selected.has(f.id)
          const hasCustom = !!customPrompts?.[f.id]
          return (
            <div key={f.id} className={`relative border-r-4 border-b-4 border-black ${on ? 'bg-black' : 'bg-white'}`}
                 style={{ borderRightWidth: (i%3===2) ? 0 : 4 }}>
              <button onClick={()=>toggle(f.id)}
                className={`w-full text-left p-5 pr-12 flex items-center gap-4 transition ${on ? 'text-[#fef200]' : 'hover:bg-[#fef200]'}`}>
                <div className={`w-7 h-7 brut-border grid place-items-center shrink-0 ${on ? 'bg-[#fef200]' : 'bg-white'}`}>
                  {on && <Check className="w-5 h-5 text-black" strokeWidth={4} />}
                </div>
                <div className="font-display text-lg uppercase leading-tight">{f.name}</div>
              </button>
              {on && (
                <button onClick={()=>openEditor(f.id)}
                  className="absolute top-3 right-3 w-8 h-8 grid place-items-center brut-border bg-[#fef200] hover:bg-[#ff3366] hover:text-white"
                  title={hasCustom ? 'Custom prompt set — click to edit' : 'Edit prompt'}>
                  <Pencil className="w-3.5 h-3.5" strokeWidth={3}/>
                  {hasCustom && <span className="absolute -top-1 -right-1 w-3 h-3 bg-[#ff3366] brut-border" style={{borderWidth:2}}/>}
                </button>
              )}
            </div>
          )
        })}
      </div>

      {/* prompt editor modal */}
      {editing && (
        <div className="fixed inset-0 z-[60] grid place-items-center px-4 py-8" style={{background:'rgba(0,0,0,0.55)'}} onClick={closeEditor}>
          <div className="brut-card brut-shadow-lg w-full max-w-2xl bg-[#fef200] p-6" onClick={e=>e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <div className="font-display text-2xl uppercase">// Edit Prompt</div>
              <button onClick={closeEditor} className="w-9 h-9 grid place-items-center brut-border bg-white"><X className="w-4 h-4" strokeWidth={3}/></button>
            </div>
            <div className="font-mono text-[11px] uppercase font-bold mb-2 opacity-70">
              Format: {category.formats.find(f=>f.id===editing)?.name}
            </div>
            {loadingPrompt ? (
              <div className="brut-card bg-white p-8 text-center"><Loader2 className="w-6 h-6 animate-spin mx-auto"/></div>
            ) : (
              <textarea value={draft} onChange={e=>setDraft(e.target.value)} rows={10}
                className="brut-input w-full p-3 text-sm font-mono"
                placeholder="Edit the prompt sent to gpt-image-1..." />
            )}
            <div className="grid grid-cols-3 gap-3 mt-4">
              <button onClick={resetEditor} className="brut-press py-3 text-xs font-display uppercase brut-border bg-white" style={{boxShadow:'4px 4px 0 #0a0a0a'}}>Reset Default</button>
              <button onClick={closeEditor} className="brut-press py-3 text-xs font-display uppercase brut-border bg-white" style={{boxShadow:'4px 4px 0 #0a0a0a'}}>Cancel</button>
              <button onClick={saveEditor} className="brut-btn brut-press py-3 text-xs">Save Prompt</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

/* ======================= PAGE 3: GALLERY ======================= */
function GalleryPage({ job, audit, brand, onBack, onRestart, onRegen }) {
  const items = job.items || []
  const done = items.filter(i => i.status === 'done').length
  const total = job.total || items.length
  const failed = items.filter(i => i.status === 'error').length

  const shareUrl = typeof window !== 'undefined' ? `${window.location.origin}/share/${job.id}` : ''
  const onShare = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl)
      toast.success('Share link copied to clipboard', { description: shareUrl })
    } catch { toast.error('Could not copy share link') }
  }

  return (
    <main className="relative pb-32">
      <div className="max-w-[1500px] mx-auto px-6 pt-10">
        <div className="flex items-end justify-between flex-wrap gap-4 mb-8">
          <div>
            <div className="tag-pill mb-3" style={{background:'#a855f7', color:'#fff'}}>▍ STEP 03 / GALLERY</div>
            <h2 className="font-display text-5xl lg:text-6xl uppercase">Ads. Cooked.</h2>
          </div>
          <div className="flex gap-3 flex-wrap">
            <button onClick={onBack} className="brut-btn brut-press px-5 py-3 text-sm">← FORMATS</button>
            <button onClick={onShare} className="brut-press px-5 py-3 text-sm font-display uppercase brut-border flex items-center gap-2"
              style={{background:'#00e0ff', color:'#0a0a0a', boxShadow:'6px 6px 0 #0a0a0a'}}>
              <Share2 className="w-4 h-4" strokeWidth={3}/> SHARE LINK
            </button>
            <button onClick={onRestart} className="brut-btn brut-press px-5 py-3 text-sm flex items-center gap-2"><RotateCcw className="w-4 h-4" strokeWidth={3}/>NEW BRAND</button>
          </div>
        </div>

        {/* progress bar */}
        <div className="brut-card brut-shadow mb-8 p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="font-mono text-xs font-bold uppercase">
              {job.status === 'done' ? '✓ All ads generated' : job.status === 'error' ? '! Job error' : '⟳ Generating ads...'}
            </div>
            <div className="font-mono text-xs font-bold uppercase">{done} / {total} {failed>0 && <span className="text-[#ff3366]">({failed} failed)</span>}</div>
          </div>
          <div className="w-full h-5 brut-border bg-white overflow-hidden">
            <div className="h-full bg-black transition-all" style={{ width: total ? `${(done/total)*100}%` : '0%' }} />
          </div>
        </div>

        {items.length === 0 && (
          <div className="brut-card brut-shadow p-10 text-center">
            <Loader2 className="w-10 h-10 animate-spin mx-auto mb-4" />
            <div className="font-display text-2xl uppercase">Spinning up creatives...</div>
          </div>
        )}

        <div className="masonry">
          {items.map((it, i) => <AdCard key={it.id || i} item={it} brand={brand} onRegen={onRegen} />)}
        </div>
      </div>
    </main>
  )
}

function AdCard({ item, brand, onRegen }) {
  const aspectClass = 'aspect-square'
  const [regenOpen, setRegenOpen] = useState(false)
  const [regenPrompt, setRegenPrompt] = useState('')

  const startRegen = () => {
    setRegenPrompt(item.prompt || '')
    setRegenOpen(true)
  }
  const confirmRegen = (useCustom) => {
    setRegenOpen(false)
    onRegen?.(item.id, useCustom ? regenPrompt : null)
  }

  if (item.status === 'pending' || item.status === 'running') {
    return (
      <div className={`brut-card brut-shadow ${aspectClass} grid place-items-center bg-[#fef200] relative`}>
        <span className="absolute top-3 left-3 tag-pill" style={{background:'#0a0a0a', color:'#fef200'}}>V{item.variant || 1}</span>
        <div className="text-center px-4">
          <Loader2 className="w-8 h-8 animate-spin mx-auto mb-3" />
          <div className="font-display text-base uppercase">{item.label}</div>
          <div className="font-mono text-[10px] mt-1 uppercase">cooking...</div>
        </div>
      </div>
    )
  }
  if (item.status === 'error') {
    return (
      <div className={`brut-card brut-shadow ${aspectClass} grid place-items-center bg-white relative`}>
        <span className="absolute top-3 left-3 tag-pill" style={{background:'#ff3366', color:'#fff'}}>V{item.variant || 1}</span>
        <div className="text-center px-4">
          <AlertTriangle className="w-8 h-8 mx-auto mb-2 text-[#ff3366]" />
          <div className="font-display text-base uppercase">{item.label}</div>
          <div className="font-mono text-[10px] mt-1 uppercase break-words text-black/60">{(item.error||'failed').slice(0,80)}</div>
          {onRegen && (
            <button onClick={startRegen} className="brut-btn brut-press px-3 py-2 text-[11px] mt-3 inline-flex items-center gap-1">
              <RefreshCw className="w-3 h-3" strokeWidth={3}/> RETRY
            </button>
          )}
        </div>
      </div>
    )
  }
  const safeBrand = (brand || 'brand').replace(/\s+/g, '-').toLowerCase()
  const filename = `${safeBrand}-${item.formatId}-v${item.variant||1}.png`

  const onCopy = async () => {
    try {
      const res = await fetch(item.url)
      const blob = await res.blob()
      const pngBlob = blob.type === 'image/png' ? blob : new Blob([await blob.arrayBuffer()], { type: 'image/png' })
      if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
        toast.error('Clipboard images not supported here')
        return
      }
      await navigator.clipboard.write([ new ClipboardItem({ 'image/png': pngBlob }) ])
      toast.success('Image copied to clipboard')
    } catch (e) {
      toast.error('Copy failed: ' + (e?.message || 'unknown'))
    }
  }

  const onDownload = () => {
    const a = document.createElement('a')
    a.href = `/api/download?path=${encodeURIComponent(item.url)}&name=${encodeURIComponent(filename)}`
    a.download = filename
    document.body.appendChild(a); a.click(); a.remove()
  }

  const onAnimate = () => {
    toast('MP4 animation coming soon', { description: 'Veo 3 video integration is queued — stay tuned.' })
  }

  return (
    <div className="brut-card brut-shadow group overflow-hidden relative">
      <span className="absolute top-3 left-3 z-10 tag-pill" style={{background:'#0a0a0a', color:'#fef200'}}>V{item.variant || 1}</span>
      {onRegen && (
        <button onClick={startRegen} title="Regenerate this card"
          className="absolute top-3 right-3 z-10 w-9 h-9 grid place-items-center brut-border bg-[#fef200] hover:bg-[#ff3366] hover:text-white transition">
          <RefreshCw className="w-4 h-4" strokeWidth={3}/>
        </button>
      )}
      <div className={aspectClass + ' overflow-hidden border-b-4 border-black bg-black'}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={item.url} alt={item.label} className="w-full h-full object-cover" />
      </div>
      <div className="p-4 bg-white">
        <div className="mb-3 min-w-0">
          <div className="font-display text-sm uppercase leading-tight truncate">{item.label}</div>
          <div className="font-mono text-[10px] uppercase opacity-70 truncate">{item.category}</div>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <button onClick={onCopy} className="brut-btn brut-press py-2 text-[11px] flex items-center justify-center gap-1" title="Copy to clipboard">
            <Copy className="w-3.5 h-3.5" strokeWidth={3}/> COPY
          </button>
          <button onClick={onDownload} className="brut-btn brut-press py-2 text-[11px] flex items-center justify-center gap-1" title="Download PNG">
            <Download className="w-3.5 h-3.5" strokeWidth={3}/> SAVE
          </button>
          <button onClick={onAnimate} className="brut-press py-2 text-[11px] flex items-center justify-center gap-1 relative"
            style={{background:'#ffffff', color:'#0a0a0a', border:'4px solid #0a0a0a', boxShadow:'4px 4px 0 #00e0ff', fontFamily:'Archivo Black, sans-serif', textTransform:'uppercase'}}
            title="Animate to MP4 (coming soon)">
            <Film className="w-3.5 h-3.5" strokeWidth={3}/> MP4
            <span className="absolute -top-2 -right-2 tag-pill text-[8px] px-1.5 py-0.5" style={{background:'#00e0ff', color:'#0a0a0a', borderColor:'#0a0a0a'}}>SOON</span>
          </button>
        </div>
      </div>

      {regenOpen && (
        <div className="fixed inset-0 z-[60] grid place-items-center px-4 py-8" style={{background:'rgba(0,0,0,0.55)'}} onClick={()=>setRegenOpen(false)}>
          <div className="brut-card brut-shadow-lg w-full max-w-2xl bg-[#fef200] p-6" onClick={e=>e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <div className="font-display text-2xl uppercase">// Regenerate {item.label}</div>
              <button onClick={()=>setRegenOpen(false)} className="w-9 h-9 grid place-items-center brut-border bg-white"><X className="w-4 h-4" strokeWidth={3}/></button>
            </div>
            <div className="font-mono text-[11px] uppercase font-bold mb-2 opacity-70">Tweak prompt or just regenerate as-is.</div>
            <textarea value={regenPrompt} onChange={e=>setRegenPrompt(e.target.value)} rows={10}
              className="brut-input w-full p-3 text-sm font-mono"
              placeholder="Prompt for the new image..." />
            <div className="grid grid-cols-2 gap-3 mt-4">
              <button onClick={()=>confirmRegen(false)} className="brut-press py-3 text-xs font-display uppercase brut-border bg-white" style={{boxShadow:'4px 4px 0 #0a0a0a'}}>Regen Same Prompt</button>
              <button onClick={()=>confirmRegen(true)} className="brut-btn brut-press py-3 text-xs">Regen With Edits</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

/* ======================= HISTORY DRAWER ======================= */
function HistoryDrawer({ onClose, onPick }) {
  const [data, setData] = useState(null)
  const [err, setErr] = useState(null)
  useEffect(() => {
    let alive = true
    fetch('/api/history').then(r => r.json()).then(j => {
      if (!alive) return
      if (j.ok) setData(j.audits); else setErr(j.error || 'failed')
    }).catch(e => alive && setErr(String(e.message || e)))
    return () => { alive = false }
  }, [])

  return (
    <div className="fixed inset-0 z-[55] grid place-items-stretch" style={{background:'rgba(0,0,0,0.55)'}} onClick={onClose}>
      <div className="ml-auto h-full w-full max-w-2xl bg-[#fef200] border-l-[6px] border-black overflow-y-auto" onClick={e=>e.stopPropagation()}>
        <div className="sticky top-0 z-10 bg-[#fef200] border-b-[6px] border-black px-6 py-5 flex items-center justify-between">
          <div className="font-display text-3xl uppercase flex items-center gap-3"><History className="w-7 h-7" strokeWidth={3}/>History</div>
          <button onClick={onClose} className="w-10 h-10 grid place-items-center brut-border bg-white"><X className="w-5 h-5" strokeWidth={3}/></button>
        </div>
        <div className="p-6 space-y-4">
          {!data && !err && (
            <div className="brut-card brut-shadow p-10 text-center bg-white"><Loader2 className="w-7 h-7 animate-spin mx-auto"/></div>
          )}
          {err && <div className="brut-card brut-shadow p-6 bg-white text-[#ff3366] font-mono text-sm">{err}</div>}
          {data && data.length === 0 && (
            <div className="brut-card brut-shadow p-10 text-center bg-white">
              <div className="font-display text-2xl uppercase">No audits yet</div>
              <div className="font-mono text-xs uppercase opacity-70 mt-2">Generate one and it will land here.</div>
            </div>
          )}
          {data?.map(a => (
            <button key={a.id} onClick={() => onPick(a)}
              className="w-full text-left brut-card brut-shadow p-4 bg-white hover:bg-[#fef200] transition relative">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-display text-xl uppercase truncate">{a.brand}</div>
                  <div className="font-mono text-[11px] uppercase opacity-70 truncate">{a.url}</div>
                  {a.tagline && <div className="font-display text-sm uppercase mt-1">"{a.tagline}"</div>}
                  <div className="flex flex-wrap gap-1 mt-2">
                    {(a.tone || []).slice(0,4).map(t => <span key={t} className="tag-pill text-[9px] px-1.5 py-0.5">{t}</span>)}
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1 shrink-0">
                  <div className="flex gap-1">
                    {(a.colors || []).slice(0,4).map((c,i)=>(<div key={i} className="w-5 h-5 brut-border" style={{background:c}} />))}
                  </div>
                  <div className="font-mono text-[10px] uppercase opacity-60 mt-1">{new Date(a.createdAt).toLocaleDateString()}</div>
                  {a.latestJob && (
                    <div className="font-mono text-[10px] uppercase font-bold mt-1">
                      {a.latestJob.doneCount}/{a.latestJob.total} ads
                    </div>
                  )}
                </div>
              </div>
              {a.latestJob?.thumbs?.length > 0 && (
                <div className="grid grid-cols-4 gap-1 mt-3">
                  {a.latestJob.thumbs.map((t, i) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={i} src={t} alt="" className="w-full aspect-square object-cover brut-border" />
                  ))}
                </div>
              )}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
