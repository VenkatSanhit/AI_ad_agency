import { NextResponse } from 'next/server'
import { MongoClient } from 'mongodb'
import { v4 as uuidv4 } from 'uuid'
import { spawn } from 'child_process'
import path from 'path'
import fs from 'fs'

const MONGO_URL = process.env.MONGO_URL
const DB_NAME = process.env.DB_NAME || 'ad_agency_db'

let _client = null
async function db() {
  if (!_client) {
    _client = new MongoClient(MONGO_URL)
    await _client.connect()
  }
  return _client.db(DB_NAME)
}

function runPython(payload, timeoutMs = 180000) {
  return new Promise((resolve, reject) => {
    const PY = fs.existsSync('/root/.venv/bin/python3') ? '/root/.venv/bin/python3' : 'python3'
    const proc = spawn(PY, ['/app/scripts/llm_runner.py'], {
      env: { ...process.env },
    })
    let out = '', err = ''
    const t = setTimeout(() => { try { proc.kill('SIGKILL') } catch {} ; reject(new Error('python timeout')) }, timeoutMs)
    proc.stdout.on('data', d => out += d.toString())
    proc.stderr.on('data', d => err += d.toString())
    proc.on('close', code => {
      clearTimeout(t)
      if (!out) return reject(new Error('python no output: ' + err.slice(0, 400)))
      try {
        const j = JSON.parse(out)
        if (!j.ok) return reject(new Error(j.error || 'python error'))
        resolve(j.data)
      } catch (e) { reject(new Error('python parse: ' + out.slice(0,400))) }
    })
    proc.stdin.write(JSON.stringify(payload))
    proc.stdin.end()
  })
}

// ============= FORMAT PROMPT BUILDERS =============
const FORMAT_META = {
  testimonial_cards:    { label: 'Testimonial Card',          category: 'Social Proof', spec: 'A glowing 5-star customer testimonial card. Big quotation marks, a short authentic-sounding quote about the product, customer name + role, 5 yellow stars. Feels like a screenshot.' },
  review_cards:         { label: 'Review Card',               category: 'Social Proof', spec: 'A product review card layout with overall rating (e.g. 4.9/5), bar-graph breakdown by rating, short headline review, and "verified buyer" badge.' },
  before_after_ugc:     { label: 'Before & After UGC',        category: 'Social Proof', spec: 'A split-screen BEFORE / AFTER user-generated photo. Big bold BEFORE on left, AFTER on right with arrow. Authentic phone-shot vibes, not studio.' },
  press_editorial:      { label: 'Press / Editorial',         category: 'Social Proof', spec: 'A press / magazine editorial layout. Mock magazine masthead, a striking pull-quote about the brand, fake publication credit (e.g. THE TIMES, FORBES, WIRED).' },
  lifestyle_ugc_selfies:{ label: 'Lifestyle UGC Selfie',      category: 'Social Proof', spec: 'A casual phone-front-camera selfie of a real-feeling person using/holding the product, with a caption overlay in a chat-app style bubble.' },
  unboxing_vibe:        { label: 'Unboxing Vibe',             category: 'Social Proof', spec: 'A flat-lay unboxing photograph: open box, packaging, the product, tissue paper, brand sticker. Aesthetic, top-down shot.' },
  headline_ads:         { label: 'Headline Ad',               category: 'Direct Response', spec: 'A massive single-headline ad. ONE giant punchy headline (max 6 words) dominates. Tiny supporting subhead and CTA button.' },
  offer_promotions:     { label: 'Offer Promotion',           category: 'Direct Response', spec: 'A LIMITED-TIME-OFFER promo poster. Huge "50% OFF" or similar slashed-price visual, urgency timer feel, big CTA.' },
  us_vs_them:           { label: 'Us vs Them',                category: 'Direct Response', spec: 'A two-column comparison chart titled US vs THEM. List 4 wins for the brand (✓) and 4 losses for competitors (✗).' },
  negative_marketing:   { label: 'Bait & Switch',             category: 'Direct Response', spec: 'A bait-&-switch / negative-marketing creative: starts looking like a warning/hate ad (e.g. "DO NOT BUY THIS"), then flips with a smaller line revealing it is a humorous endorsement.' },
  stats_radial:         { label: 'Stats / Radial Callout',    category: 'Direct Response', spec: 'A bold stat callout poster. ONE huge percentage / number (e.g. 87% or 3.2x) inside a radial / circular gauge graphic, with a one-line context underneath.' },
  data_roi:             { label: 'Data / ROI Infographic',    category: 'Direct Response', spec: 'A simple ROI infographic: bar chart or line chart showing growth, with three KPI tiles (revenue, conversion, retention).' },
  manifesto_ads:        { label: 'Manifesto Ad',              category: 'Brand Story', spec: 'A manifesto poster with multiple short defiant lines stacked left-aligned. Anti-establishment punk energy. Big bold sans type.' },
  product_story:        { label: 'Product Story',             category: 'Brand Story', spec: 'A product origin story poster: hero shot of the product center, 3 numbered chapters (01/02/03) around it with one-liners explaining how it is made or what it does.' },
  founder_story:        { label: 'Founder / BTS',             category: 'Brand Story', spec: 'A behind-the-scenes founder portrait or workshop scene with a handwritten-style note overlay quoting the founder.' },
  feature_callouts:     { label: 'Feature Callouts',          category: 'Native', spec: 'A product photo in the center with 4 callout labels pointing at parts of the product, each label naming a feature with a 2-3 word benefit.' },
  ingredient_heros:     { label: 'Ingredient Hero',           category: 'Native', spec: 'An exploded-view / ingredient hero shot: the product surrounded by its key ingredients labeled with their names and percentages.' },
  faux_phone_screens:   { label: 'Faux Phone Screenshot',     category: 'Native', spec: 'A faux iPhone screenshot ad. Render a realistic iPhone status bar, an app interface mockup that pitches the brand, and a chat / push-notification overlay.' },
  post_it_note:         { label: 'Post-it Note',              category: 'Native', spec: 'A yellow post-it note style ad. Tilted post-it with a hand-written-style scribbled message about the brand stuck on a desk.' },
  meme_trend:           { label: 'Meme / Trend Hijack',       category: 'Native', spec: 'A meme template hijack with the brand name inserted. Top-text / bottom-text format, exaggerated reaction emoji or stock-style face.' },
}

function buildPrompt(audit, formatId, brand) {
  const meta = FORMAT_META[formatId]
  if (!meta) return null
  const colors = (audit.colors || []).slice(0,4).join(', ')
  const tones  = (audit.tone || []).slice(0,4).join(', ')
  const tagline = audit.tagline || ''
  const product = audit.product_summary || audit.story || ''
  return [
    `Square 1024x1024 social ad creative for the brand "${brand}".`,
    `Ad format: ${meta.label} (${meta.category}).`,
    `Format spec: ${meta.spec}`,
    `Brand product: ${product}`,
    `Brand tagline (use sparingly if it fits): "${tagline}".`,
    `Brand voice: ${tones}.`,
    `Brand color palette: ${colors}. Use these as the dominant colors.`,
    `Style: confident, modern, direct-response. Strong typographic hierarchy. Crisp, well-rendered legible text. Center-friendly composition. Avoid lorem ipsum. No watermark. No multiple ads in one image. No collage.`,
    `The brand name "${brand}" should appear clearly somewhere.`
  ].join(' ')
}

// ===================== ROUTES =====================
async function handler(req, { params }) {
  const url = new URL(req.url)
  const segs = (params?.path || []).filter(Boolean)
  const route = segs.join('/')
  const method = req.method

  try {
    // --- POST /api/audit ---
    if (method === 'POST' && route === 'audit') {
      const body = await req.json()
      const { brand, url: site } = body || {}
      if (!brand || !site) return NextResponse.json({ ok: false, error: 'brand and url required' }, { status: 400 })
      const audit = await runPython({ action: 'audit', brand, url: site }, 90000)
      const id = uuidv4()
      const doc = { id, brand, url: site, audit, createdAt: new Date().toISOString() }
      const dbi = await db()
      await dbi.collection('audits').insertOne(doc)
      return NextResponse.json({ ok: true, id, audit })
    }

    // --- POST /api/generate ---
    if (method === 'POST' && route === 'generate') {
      const body = await req.json()
      const { auditId, formats } = body || {}
      if (!auditId || !Array.isArray(formats) || formats.length === 0) {
        return NextResponse.json({ ok: false, error: 'auditId and formats required' }, { status: 400 })
      }
      const dbi = await db()
      const auditDoc = await dbi.collection('audits').findOne({ id: auditId })
      if (!auditDoc) return NextResponse.json({ ok: false, error: 'audit not found' }, { status: 404 })

      const jobId = uuidv4()
      // For each selected format, create 2 variant items
      const validFormats = formats.filter(f => FORMAT_META[f])
      const items = []
      for (const fid of validFormats) {
        for (let v = 1; v <= 2; v++) {
          items.push({
            id: uuidv4(), formatId: fid, variant: v,
            label: FORMAT_META[fid].label, category: FORMAT_META[fid].category,
            status: 'pending'
          })
        }
      }
      const job = { id: jobId, auditId, status: 'running', total: items.length, items, createdAt: new Date().toISOString() }
      await dbi.collection('jobs').insertOne(job)

      // fire-and-forget: kick off generation per FORMAT (each call returns 2 variants)
      ;(async () => {
        const concurrency = 3
        let idx = 0
        const work = async () => {
          while (idx < validFormats.length) {
            const myIdx = idx++
            const fid = validFormats[myIdx]
            const variantItems = items.filter(it => it.formatId === fid)
            try {
              await dbi.collection('jobs').updateOne(
                { id: jobId },
                { $set: { 'items.$[el].status': 'running' } },
                { arrayFilters: [{ 'el.formatId': fid }] }
              )
              const prompt = buildPrompt(auditDoc.audit, fid, auditDoc.brand)
              const res = await runPython({ action: 'image', prompt, quality: 'high', n: 2 }, 240000)
              const imgs = res.images || []
              for (let i = 0; i < variantItems.length; i++) {
                const it = variantItems[i]
                const img = imgs[i] || imgs[0]
                if (img) {
                  await dbi.collection('jobs').updateOne(
                    { id: jobId, 'items.id': it.id },
                    { $set: { 'items.$.status': 'done', 'items.$.url': img.url, 'items.$.filename': img.filename } }
                  )
                } else {
                  await dbi.collection('jobs').updateOne(
                    { id: jobId, 'items.id': it.id },
                    { $set: { 'items.$.status': 'error', 'items.$.error': 'no image returned' } }
                  )
                }
              }
            } catch (e) {
              for (const it of variantItems) {
                await dbi.collection('jobs').updateOne(
                  { id: jobId, 'items.id': it.id },
                  { $set: { 'items.$.status': 'error', 'items.$.error': String(e.message || e) } }
                )
              }
            }
          }
        }
        await Promise.all(Array.from({length: Math.min(concurrency, validFormats.length)}, work))
        // finalize
        const final = await dbi.collection('jobs').findOne({ id: jobId })
        const allErr = final.items.every(i => i.status === 'error')
        await dbi.collection('jobs').updateOne({ id: jobId }, { $set: { status: allErr ? 'error' : 'done', finishedAt: new Date().toISOString() } })
      })().catch(e => console.error('gen-job error', e))

      return NextResponse.json({ ok: true, jobId })
    }

    // --- GET /api/jobs/:id ---
    if (method === 'GET' && segs[0] === 'jobs' && segs[1]) {
      const dbi = await db()
      const job = await dbi.collection('jobs').findOne({ id: segs[1] }, { projection: { _id: 0 } })
      if (!job) return NextResponse.json({ ok: false, error: 'job not found' }, { status: 404 })
      return NextResponse.json({ ok: true, job })
    }

    // --- GET /api/download?path=/generated/xxx.png&name=foo.png ---
    if (method === 'GET' && route === 'download') {
      const p = url.searchParams.get('path') || ''
      const name = url.searchParams.get('name') || 'ad.png'
      if (!p.startsWith('/generated/')) return NextResponse.json({ ok: false, error: 'bad path' }, { status: 400 })
      const fp = path.join('/app/public', p)
      if (!fs.existsSync(fp)) return NextResponse.json({ ok: false, error: 'not found' }, { status: 404 })
      const buf = fs.readFileSync(fp)
      return new NextResponse(buf, {
        status: 200,
        headers: {
          'Content-Type': 'image/png',
          'Content-Disposition': `attachment; filename="${name.replace(/"/g,'')}"`,
        }
      })
    }

    // --- GET /api/health ---
    if (method === 'GET' && (route === '' || route === 'health')) {
      return NextResponse.json({ ok: true, msg: 'BRUTAL/ADS API alive' })
    }

    return NextResponse.json({ ok: false, error: 'route not found', route, method }, { status: 404 })
  } catch (e) {
    console.error('API error', e)
    return NextResponse.json({ ok: false, error: String(e.message || e) }, { status: 500 })
  }
}

export const GET = handler
export const POST = handler
export const PUT = handler
export const DELETE = handler
