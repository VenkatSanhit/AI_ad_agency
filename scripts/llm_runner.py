#!/usr/bin/env python3
"""LLM runner: handles 'audit' (Claude text) and 'image' (gpt-image-1).
Reads a JSON request from stdin, prints a single JSON line to stdout.
"""
import sys, os, json, asyncio, uuid, traceback, base64, re
from pathlib import Path
from urllib.parse import urlparse
import urllib.request

from emergentintegrations.llm.chat import LlmChat, UserMessage
from emergentintegrations.llm.openai.image_generation import OpenAIImageGeneration

API_KEY = os.environ.get('EMERGENT_LLM_KEY', 'sk-emergent-4DbBa976fEf67D674C')
GEN_DIR = Path('/app/public/generated')
GEN_DIR.mkdir(parents=True, exist_ok=True)


def fetch_site(url: str, max_chars: int = 12000) -> str:
    if not url.startswith('http'):
        url = 'https://' + url
    try:
        req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (BrandAudit) AppleWebKit/537.36'})
        with urllib.request.urlopen(req, timeout=12) as r:
            raw = r.read(400_000).decode('utf-8', errors='ignore')
    except Exception as e:
        return f"<FETCH_ERROR>{e}</FETCH_ERROR>"
    # Strip scripts & styles; keep visible-ish text plus hex colors found in source
    no_script = re.sub(r'<script[\s\S]*?</script>', ' ', raw, flags=re.I)
    no_style = re.sub(r'<style[\s\S]*?</style>', ' ', no_script, flags=re.I)
    # Keep hex colors from original (they live in style/css)
    hex_colors = list(dict.fromkeys(re.findall(r'#[0-9a-fA-F]{6}\b', raw)))[:30]
    text = re.sub(r'<[^>]+>', ' ', no_style)
    text = re.sub(r'\s+', ' ', text).strip()
    return f"HEX_COLORS_FOUND: {hex_colors}\n\nVISIBLE_TEXT:\n{text[:max_chars]}"


async def run_audit(payload):
    brand = payload['brand']
    url = payload['url']
    site_text = fetch_site(url)
    system = (
        "You are a senior brand strategist for a top creative agency. You will analyze a brand's website "
        "and produce a TIGHT, structured brand audit. Always output STRICT JSON only — no prose."
    )
    user_prompt = f"""BRAND: {brand}
URL: {url}

WEBSITE EXTRACT:
{site_text}

Return JSON with this EXACT shape (no extra keys, no markdown fences):
{{
  "colors": ["#RRGGBB", "#RRGGBB", "#RRGGBB", "#RRGGBB"],   // 3-5 brand hex colors. Prefer those found in HEX_COLORS_FOUND if they look intentional, otherwise infer from the visible text/vibe.
  "tone": ["adjective", "adjective", "adjective"],          // 3-5 short tone words (e.g. \"playful\", \"premium\", \"clinical\")
  "tone_summary": "one-sentence tone description",
  "story": "2-3 sentence brand story / positioning",
  "audience": "one-sentence target audience",
  "tagline": "a punchy 3-7 word tagline that fits this brand",
  "product_summary": "one-sentence summary of what they sell"
}}
"""
    chat = LlmChat(api_key=API_KEY, session_id=f"audit-{uuid.uuid4()}", system_message=system).with_model('anthropic', 'claude-4-sonnet-20250514')
    msg = UserMessage(text=user_prompt)
    raw = await chat.send_message(msg)
    text = raw if isinstance(raw, str) else str(raw)
    # Find first JSON object
    m = re.search(r'\{[\s\S]*\}', text)
    if not m:
        raise RuntimeError(f"No JSON in model response: {text[:500]}")
    data = json.loads(m.group(0))
    return data


async def run_image(payload):
    prompt = payload['prompt']
    quality = payload.get('quality', 'high')
    n = int(payload.get('n', 1))
    img_gen = OpenAIImageGeneration(api_key=API_KEY)
    images = await img_gen.generate_images(prompt=prompt, model='gpt-image-1', number_of_images=n, quality=quality)
    out = []
    for b in images:
        fname = f"{uuid.uuid4().hex}.png"
        fpath = GEN_DIR / fname
        with open(fpath, 'wb') as f:
            f.write(b)
        out.append({'filename': fname, 'url': f"/generated/{fname}"})
    return {'images': out}


async def main():
    raw = sys.stdin.read()
    try:
        req = json.loads(raw)
        action = req['action']
        if action == 'audit':
            res = await run_audit(req)
        elif action == 'image':
            res = await run_image(req)
        else:
            raise ValueError(f"Unknown action: {action}")
        sys.stdout.write(json.dumps({'ok': True, 'data': res}))
    except Exception as e:
        sys.stdout.write(json.dumps({'ok': False, 'error': str(e), 'trace': traceback.format_exc()}))


if __name__ == '__main__':
    asyncio.run(main())
