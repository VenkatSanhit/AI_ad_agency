#!/usr/bin/env python3
"""
SCOPED RE-TEST for BRUTAL/ADS Backend API
Tests ONLY new/changed endpoints WITHOUT triggering LLM/image generation
(Budget exhausted - no POST /api/audit, no polling for image completion)
"""
import requests
import time
import json
import sys

# Base URL from .env
BASE_URL = "https://audit-creative-hub.preview.emergentagent.com/api"

# Global variables to store IDs from history
AUDIT_ID = None
JOB_ID = None
ITEM_ID = None

def print_test(name, passed, details=""):
    """Print test result"""
    status = "✅ PASS" if passed else "❌ FAIL"
    print(f"\n{status}: {name}")
    if details:
        print(f"  Details: {details}")
    return passed

def test_history():
    """Test A: GET /api/history"""
    print("\n" + "="*60)
    print("TEST A: GET /api/history")
    print("="*60)
    
    try:
        resp = requests.get(f"{BASE_URL}/history", timeout=10)
        data = resp.json()
        
        if resp.status_code != 200 or not data.get('ok'):
            return print_test("GET /api/history", False, f"Status: {resp.status_code}, Response: {json.dumps(data)}")
        
        audits = data.get('audits', [])
        if not audits:
            return print_test("GET /api/history", False, "No audits found in history")
        
        # Verify structure of first audit
        audit = audits[0]
        required_fields = ['id', 'brand', 'url', 'createdAt', 'tone', 'colors', 'tagline']
        missing = [f for f in required_fields if f not in audit]
        
        if missing:
            return print_test("GET /api/history", False, f"Missing fields: {missing}")
        
        # Verify latestJob structure if present
        if audit.get('latestJob'):
            job = audit['latestJob']
            job_fields = ['id', 'status', 'total', 'doneCount', 'thumbs']
            missing_job = [f for f in job_fields if f not in job]
            if missing_job:
                return print_test("GET /api/history", False, f"Missing latestJob fields: {missing_job}")
            
            # Store IDs for later tests
            global AUDIT_ID, JOB_ID, ITEM_ID
            AUDIT_ID = audit['id']
            JOB_ID = job['id']
            
            # Get item ID from the job
            job_resp = requests.get(f"{BASE_URL}/jobs/{JOB_ID}", timeout=10)
            if job_resp.status_code == 200:
                job_data = job_resp.json()
                if job_data.get('ok') and job_data.get('job', {}).get('items'):
                    ITEM_ID = job_data['job']['items'][0]['id']
        else:
            # Use first audit without job
            AUDIT_ID = audit['id']
        
        # Verify sort order (desc by createdAt)
        if len(audits) > 1:
            first_date = audits[0]['createdAt']
            second_date = audits[1]['createdAt']
            if first_date < second_date:
                return print_test("GET /api/history", False, "Sort order incorrect (not desc by createdAt)")
        
        return print_test(
            "GET /api/history",
            True,
            f"Found {len(audits)} audits, stored auditId={AUDIT_ID}, jobId={JOB_ID}, itemId={ITEM_ID}"
        )
        
    except Exception as e:
        return print_test("GET /api/history", False, f"Exception: {str(e)}")

def test_jobs_with_audit():
    """Test B: GET /api/jobs/:id (now returns audit field)"""
    print("\n" + "="*60)
    print("TEST B: GET /api/jobs/:id (with audit)")
    print("="*60)
    
    if not JOB_ID:
        return print_test("GET /api/jobs/:id with audit", False, "No jobId from history")
    
    try:
        resp = requests.get(f"{BASE_URL}/jobs/{JOB_ID}", timeout=10)
        data = resp.json()
        
        if resp.status_code != 200 or not data.get('ok'):
            return print_test("GET /api/jobs/:id with audit", False, f"Status: {resp.status_code}, Response: {json.dumps(data)}")
        
        # Verify job structure
        job = data.get('job')
        if not job:
            return print_test("GET /api/jobs/:id with audit", False, "No job in response")
        
        job_fields = ['id', 'auditId', 'status', 'items']
        missing = [f for f in job_fields if f not in job]
        if missing:
            return print_test("GET /api/jobs/:id with audit", False, f"Missing job fields: {missing}")
        
        # Verify audit field (NEW)
        audit = data.get('audit')
        if not audit:
            return print_test("GET /api/jobs/:id with audit", False, "No audit field in response (NEW REQUIREMENT)")
        
        # Verify audit.id matches job.auditId
        if audit.get('id') != job.get('auditId'):
            return print_test("GET /api/jobs/:id with audit", False, f"audit.id ({audit.get('id')}) != job.auditId ({job.get('auditId')})")
        
        # Verify items structure
        items = job.get('items', [])
        if items:
            item = items[0]
            item_fields = ['id', 'formatId', 'variant', 'label', 'category', 'status']
            missing_item = [f for f in item_fields if f not in item]
            if missing_item:
                return print_test("GET /api/jobs/:id with audit", False, f"Missing item fields: {missing_item}")
        
        return print_test(
            "GET /api/jobs/:id with audit",
            True,
            f"Job {JOB_ID} has {len(items)} items, audit.id={audit.get('id')}"
        )
        
    except Exception as e:
        return print_test("GET /api/jobs/:id with audit", False, f"Exception: {str(e)}")

def test_jobs_not_found():
    """Test B2: GET /api/jobs/:id with non-existent ID"""
    print("\n" + "="*60)
    print("TEST B2: GET /api/jobs/:id (not found)")
    print("="*60)
    
    try:
        fake_id = "00000000-0000-0000-0000-000000000000"
        resp = requests.get(f"{BASE_URL}/jobs/{fake_id}", timeout=10)
        data = resp.json()
        
        passed = (resp.status_code == 404 and data.get('ok') == False)
        
        return print_test(
            "GET /api/jobs/:id not found → 404",
            passed,
            f"Status: {resp.status_code}"
        )
        
    except Exception as e:
        return print_test("GET /api/jobs/:id not found → 404", False, f"Exception: {str(e)}")

def test_preview_prompt_valid():
    """Test C: POST /api/preview-prompt with valid params"""
    print("\n" + "="*60)
    print("TEST C: POST /api/preview-prompt (valid)")
    print("="*60)
    
    if not AUDIT_ID:
        return print_test("POST /api/preview-prompt valid", False, "No auditId from history")
    
    try:
        payload = {"auditId": AUDIT_ID, "formatId": "headline_ads"}
        resp = requests.post(f"{BASE_URL}/preview-prompt", json=payload, timeout=10)
        data = resp.json()
        
        if resp.status_code != 200 or not data.get('ok'):
            return print_test("POST /api/preview-prompt valid", False, f"Status: {resp.status_code}, Response: {json.dumps(data)}")
        
        prompt = data.get('prompt', '')
        if not prompt:
            return print_test("POST /api/preview-prompt valid", False, "No prompt in response")
        
        # Verify prompt mentions "Square 1024x1024"
        if "Square 1024x1024" not in prompt:
            return print_test("POST /api/preview-prompt valid", False, f"Prompt doesn't mention 'Square 1024x1024': {prompt[:100]}")
        
        return print_test(
            "POST /api/preview-prompt valid",
            True,
            f"Prompt length: {len(prompt)}, contains 'Square 1024x1024'"
        )
        
    except Exception as e:
        return print_test("POST /api/preview-prompt valid", False, f"Exception: {str(e)}")

def test_preview_prompt_missing_audit():
    """Test C2: POST /api/preview-prompt missing auditId"""
    print("\n" + "="*60)
    print("TEST C2: POST /api/preview-prompt (missing auditId)")
    print("="*60)
    
    try:
        payload = {"formatId": "headline_ads"}
        resp = requests.post(f"{BASE_URL}/preview-prompt", json=payload, timeout=10)
        data = resp.json()
        
        passed = (resp.status_code == 400 and data.get('ok') == False)
        
        return print_test(
            "POST /api/preview-prompt missing auditId → 400",
            passed,
            f"Status: {resp.status_code}"
        )
        
    except Exception as e:
        return print_test("POST /api/preview-prompt missing auditId → 400", False, f"Exception: {str(e)}")

def test_preview_prompt_missing_format():
    """Test C3: POST /api/preview-prompt missing formatId"""
    print("\n" + "="*60)
    print("TEST C3: POST /api/preview-prompt (missing formatId)")
    print("="*60)
    
    if not AUDIT_ID:
        return print_test("POST /api/preview-prompt missing formatId", False, "No auditId from history")
    
    try:
        payload = {"auditId": AUDIT_ID}
        resp = requests.post(f"{BASE_URL}/preview-prompt", json=payload, timeout=10)
        data = resp.json()
        
        passed = (resp.status_code == 400 and data.get('ok') == False)
        
        return print_test(
            "POST /api/preview-prompt missing formatId → 400",
            passed,
            f"Status: {resp.status_code}"
        )
        
    except Exception as e:
        return print_test("POST /api/preview-prompt missing formatId → 400", False, f"Exception: {str(e)}")

def test_preview_prompt_invalid_format():
    """Test C4: POST /api/preview-prompt invalid formatId"""
    print("\n" + "="*60)
    print("TEST C4: POST /api/preview-prompt (invalid formatId)")
    print("="*60)
    
    if not AUDIT_ID:
        return print_test("POST /api/preview-prompt invalid formatId", False, "No auditId from history")
    
    try:
        payload = {"auditId": AUDIT_ID, "formatId": "garbage"}
        resp = requests.post(f"{BASE_URL}/preview-prompt", json=payload, timeout=10)
        data = resp.json()
        
        passed = (resp.status_code == 400 and data.get('ok') == False)
        
        return print_test(
            "POST /api/preview-prompt invalid formatId → 400",
            passed,
            f"Status: {resp.status_code}"
        )
        
    except Exception as e:
        return print_test("POST /api/preview-prompt invalid formatId → 400", False, f"Exception: {str(e)}")

def test_preview_prompt_bad_audit():
    """Test C5: POST /api/preview-prompt bad auditId"""
    print("\n" + "="*60)
    print("TEST C5: POST /api/preview-prompt (bad auditId)")
    print("="*60)
    
    try:
        payload = {"auditId": "00000000-0000-0000-0000-000000000000", "formatId": "headline_ads"}
        resp = requests.post(f"{BASE_URL}/preview-prompt", json=payload, timeout=10)
        data = resp.json()
        
        passed = (resp.status_code == 404 and data.get('ok') == False)
        
        return print_test(
            "POST /api/preview-prompt bad auditId → 404",
            passed,
            f"Status: {resp.status_code}"
        )
        
    except Exception as e:
        return print_test("POST /api/preview-prompt bad auditId → 404", False, f"Exception: {str(e)}")

def test_generate_legacy_string_array():
    """Test D1: POST /api/generate with legacy string array (DO NOT POLL)"""
    print("\n" + "="*60)
    print("TEST D1: POST /api/generate (legacy string array)")
    print("="*60)
    
    if not AUDIT_ID:
        return print_test("POST /api/generate legacy", False, "No auditId from history")
    
    try:
        payload = {"auditId": AUDIT_ID, "formats": ["headline_ads"]}
        resp = requests.post(f"{BASE_URL}/generate", json=payload, timeout=10)
        data = resp.json()
        
        if resp.status_code != 200 or not data.get('ok'):
            return print_test("POST /api/generate legacy", False, f"Status: {resp.status_code}, Response: {json.dumps(data)}")
        
        job_id = data.get('jobId')
        if not job_id:
            return print_test("POST /api/generate legacy", False, "No jobId in response")
        
        # Immediately GET the job to verify items
        time.sleep(0.5)  # Brief wait for DB write
        job_resp = requests.get(f"{BASE_URL}/jobs/{job_id}", timeout=10)
        job_data = job_resp.json()
        
        if not job_data.get('ok'):
            return print_test("POST /api/generate legacy", False, f"Failed to get job: {json.dumps(job_data)}")
        
        items = job_data.get('job', {}).get('items', [])
        
        # Verify: 2 items (2 variants), both formatId='headline_ads', both have prompt
        if len(items) != 2:
            return print_test("POST /api/generate legacy", False, f"Expected 2 items, got {len(items)}")
        
        for item in items:
            if item.get('formatId') != 'headline_ads':
                return print_test("POST /api/generate legacy", False, f"Item formatId={item.get('formatId')}, expected 'headline_ads'")
            if not item.get('prompt'):
                return print_test("POST /api/generate legacy", False, f"Item missing prompt")
            if item.get('variant') not in [1, 2]:
                return print_test("POST /api/generate legacy", False, f"Item variant={item.get('variant')}, expected 1 or 2")
        
        return print_test(
            "POST /api/generate legacy",
            True,
            f"Job {job_id} created with {len(items)} items, both have prompts"
        )
        
    except Exception as e:
        return print_test("POST /api/generate legacy", False, f"Exception: {str(e)}")

def test_generate_custom_prompt():
    """Test D2: POST /api/generate with custom prompt (CRITICAL TEST)"""
    print("\n" + "="*60)
    print("TEST D2: POST /api/generate (custom prompt)")
    print("="*60)
    
    if not AUDIT_ID:
        return print_test("POST /api/generate custom", False, "No auditId from history")
    
    try:
        custom_prompt = "CUSTOM TEST PROMPT 12345"
        payload = {"auditId": AUDIT_ID, "formats": [{"id": "manifesto_ads", "prompt": custom_prompt}]}
        resp = requests.post(f"{BASE_URL}/generate", json=payload, timeout=10)
        data = resp.json()
        
        if resp.status_code != 200 or not data.get('ok'):
            return print_test("POST /api/generate custom", False, f"Status: {resp.status_code}, Response: {json.dumps(data)}")
        
        job_id = data.get('jobId')
        if not job_id:
            return print_test("POST /api/generate custom", False, "No jobId in response")
        
        # Immediately GET the job to verify BOTH variant items have the custom prompt
        time.sleep(0.5)  # Brief wait for DB write
        job_resp = requests.get(f"{BASE_URL}/jobs/{job_id}", timeout=10)
        job_data = job_resp.json()
        
        if not job_data.get('ok'):
            return print_test("POST /api/generate custom", False, f"Failed to get job: {json.dumps(job_data)}")
        
        items = job_data.get('job', {}).get('items', [])
        
        # CRITICAL: BOTH variant items must have item.prompt === custom_prompt
        if len(items) != 2:
            return print_test("POST /api/generate custom", False, f"Expected 2 items, got {len(items)}")
        
        for item in items:
            if item.get('prompt') != custom_prompt:
                return print_test(
                    "POST /api/generate custom",
                    False,
                    f"CRITICAL: Item prompt='{item.get('prompt')}', expected '{custom_prompt}'"
                )
        
        return print_test(
            "POST /api/generate custom",
            True,
            f"Job {job_id} created, BOTH variants have custom prompt: '{custom_prompt}'"
        )
        
    except Exception as e:
        return print_test("POST /api/generate custom", False, f"Exception: {str(e)}")

def test_generate_mixed_array():
    """Test D3: POST /api/generate with mixed array"""
    print("\n" + "="*60)
    print("TEST D3: POST /api/generate (mixed array)")
    print("="*60)
    
    if not AUDIT_ID:
        return print_test("POST /api/generate mixed", False, "No auditId from history")
    
    try:
        override_prompt = "OVERRIDE PROMPT 999"
        payload = {
            "auditId": AUDIT_ID,
            "formats": [
                "headline_ads",
                {"id": "manifesto_ads", "prompt": override_prompt}
            ]
        }
        resp = requests.post(f"{BASE_URL}/generate", json=payload, timeout=10)
        data = resp.json()
        
        if resp.status_code != 200 or not data.get('ok'):
            return print_test("POST /api/generate mixed", False, f"Status: {resp.status_code}, Response: {json.dumps(data)}")
        
        job_id = data.get('jobId')
        if not job_id:
            return print_test("POST /api/generate mixed", False, "No jobId in response")
        
        # Immediately GET the job to verify prompts
        time.sleep(0.5)  # Brief wait for DB write
        job_resp = requests.get(f"{BASE_URL}/jobs/{job_id}", timeout=10)
        job_data = job_resp.json()
        
        if not job_data.get('ok'):
            return print_test("POST /api/generate mixed", False, f"Failed to get job: {json.dumps(job_data)}")
        
        items = job_data.get('job', {}).get('items', [])
        
        # Verify: 4 items (2 formats × 2 variants)
        if len(items) != 4:
            return print_test("POST /api/generate mixed", False, f"Expected 4 items, got {len(items)}")
        
        # headline_ads items should have auto-built prompt (long)
        headline_items = [i for i in items if i.get('formatId') == 'headline_ads']
        if len(headline_items) != 2:
            return print_test("POST /api/generate mixed", False, f"Expected 2 headline_ads items, got {len(headline_items)}")
        
        for item in headline_items:
            prompt = item.get('prompt', '')
            if len(prompt) < 100:  # Auto-built prompts are long
                return print_test("POST /api/generate mixed", False, f"headline_ads prompt too short: {len(prompt)} chars")
        
        # manifesto_ads items should have override prompt
        manifesto_items = [i for i in items if i.get('formatId') == 'manifesto_ads']
        if len(manifesto_items) != 2:
            return print_test("POST /api/generate mixed", False, f"Expected 2 manifesto_ads items, got {len(manifesto_items)}")
        
        for item in manifesto_items:
            if item.get('prompt') != override_prompt:
                return print_test(
                    "POST /api/generate mixed",
                    False,
                    f"manifesto_ads prompt='{item.get('prompt')}', expected '{override_prompt}'"
                )
        
        return print_test(
            "POST /api/generate mixed",
            True,
            f"Job {job_id} created, headline_ads has auto-prompt, manifesto_ads has override"
        )
        
    except Exception as e:
        return print_test("POST /api/generate mixed", False, f"Exception: {str(e)}")

def test_generate_empty_formats():
    """Test D4: POST /api/generate with empty formats"""
    print("\n" + "="*60)
    print("TEST D4: POST /api/generate (empty formats)")
    print("="*60)
    
    if not AUDIT_ID:
        return print_test("POST /api/generate empty", False, "No auditId from history")
    
    try:
        payload = {"auditId": AUDIT_ID, "formats": []}
        resp = requests.post(f"{BASE_URL}/generate", json=payload, timeout=10)
        data = resp.json()
        
        passed = (resp.status_code == 400 and data.get('ok') == False)
        
        return print_test(
            "POST /api/generate empty formats → 400",
            passed,
            f"Status: {resp.status_code}"
        )
        
    except Exception as e:
        return print_test("POST /api/generate empty formats → 400", False, f"Exception: {str(e)}")

def test_generate_bad_audit():
    """Test D5: POST /api/generate with bad auditId"""
    print("\n" + "="*60)
    print("TEST D5: POST /api/generate (bad auditId)")
    print("="*60)
    
    try:
        payload = {"auditId": "00000000-0000-0000-0000-000000000000", "formats": ["headline_ads"]}
        resp = requests.post(f"{BASE_URL}/generate", json=payload, timeout=10)
        data = resp.json()
        
        passed = (resp.status_code == 404 and data.get('ok') == False)
        
        return print_test(
            "POST /api/generate bad auditId → 404",
            passed,
            f"Status: {resp.status_code}"
        )
        
    except Exception as e:
        return print_test("POST /api/generate bad auditId → 404", False, f"Exception: {str(e)}")

def test_generate_invalid_formats():
    """Test D6: POST /api/generate with all invalid formats"""
    print("\n" + "="*60)
    print("TEST D6: POST /api/generate (invalid formats)")
    print("="*60)
    
    if not AUDIT_ID:
        return print_test("POST /api/generate invalid", False, "No auditId from history")
    
    try:
        payload = {"auditId": AUDIT_ID, "formats": ["foo", "bar"]}
        resp = requests.post(f"{BASE_URL}/generate", json=payload, timeout=10)
        data = resp.json()
        
        passed = (resp.status_code == 400 and data.get('ok') == False and 'no valid formats' in data.get('error', ''))
        
        return print_test(
            "POST /api/generate invalid formats → 400",
            passed,
            f"Status: {resp.status_code}, Error: {data.get('error')}"
        )
        
    except Exception as e:
        return print_test("POST /api/generate invalid formats → 400", False, f"Exception: {str(e)}")

def test_regenerate_basic():
    """Test E1: POST /api/regenerate basic (DO NOT POLL)"""
    print("\n" + "="*60)
    print("TEST E1: POST /api/regenerate (basic)")
    print("="*60)
    
    if not JOB_ID or not ITEM_ID:
        return print_test("POST /api/regenerate basic", False, "No jobId or itemId from history")
    
    try:
        payload = {"jobId": JOB_ID, "itemId": ITEM_ID}
        resp = requests.post(f"{BASE_URL}/regenerate", json=payload, timeout=10)
        data = resp.json()
        
        if resp.status_code != 200 or not data.get('ok'):
            return print_test("POST /api/regenerate basic", False, f"Status: {resp.status_code}, Response: {json.dumps(data)}")
        
        # Immediately GET the job to verify item status changed to 'running' and url cleared
        time.sleep(0.5)  # Brief wait for DB write
        job_resp = requests.get(f"{BASE_URL}/jobs/{JOB_ID}", timeout=10)
        job_data = job_resp.json()
        
        if not job_data.get('ok'):
            return print_test("POST /api/regenerate basic", False, f"Failed to get job: {json.dumps(job_data)}")
        
        items = job_data.get('job', {}).get('items', [])
        target_item = next((i for i in items if i.get('id') == ITEM_ID), None)
        
        if not target_item:
            return print_test("POST /api/regenerate basic", False, f"Item {ITEM_ID} not found in job")
        
        # Verify status is 'running' and url is cleared
        if target_item.get('status') != 'running':
            return print_test("POST /api/regenerate basic", False, f"Item status={target_item.get('status')}, expected 'running'")
        
        if target_item.get('url') is not None:
            return print_test("POST /api/regenerate basic", False, f"Item url={target_item.get('url')}, expected None/cleared")
        
        return print_test(
            "POST /api/regenerate basic",
            True,
            f"Item {ITEM_ID} status='running', url cleared"
        )
        
    except Exception as e:
        return print_test("POST /api/regenerate basic", False, f"Exception: {str(e)}")

def test_regenerate_custom_prompt():
    """Test E2: POST /api/regenerate with custom prompt"""
    print("\n" + "="*60)
    print("TEST E2: POST /api/regenerate (custom prompt)")
    print("="*60)
    
    if not JOB_ID or not ITEM_ID:
        return print_test("POST /api/regenerate custom", False, "No jobId or itemId from history")
    
    try:
        custom_prompt = "REGEN CUSTOM 999"
        payload = {"jobId": JOB_ID, "itemId": ITEM_ID, "prompt": custom_prompt}
        resp = requests.post(f"{BASE_URL}/regenerate", json=payload, timeout=10)
        data = resp.json()
        
        if resp.status_code != 200 or not data.get('ok'):
            return print_test("POST /api/regenerate custom", False, f"Status: {resp.status_code}, Response: {json.dumps(data)}")
        
        # Immediately GET the job to verify item.prompt updated
        time.sleep(0.5)  # Brief wait for DB write
        job_resp = requests.get(f"{BASE_URL}/jobs/{JOB_ID}", timeout=10)
        job_data = job_resp.json()
        
        if not job_data.get('ok'):
            return print_test("POST /api/regenerate custom", False, f"Failed to get job: {json.dumps(job_data)}")
        
        items = job_data.get('job', {}).get('items', [])
        target_item = next((i for i in items if i.get('id') == ITEM_ID), None)
        
        if not target_item:
            return print_test("POST /api/regenerate custom", False, f"Item {ITEM_ID} not found in job")
        
        # Verify prompt updated
        if target_item.get('prompt') != custom_prompt:
            return print_test(
                "POST /api/regenerate custom",
                False,
                f"Item prompt='{target_item.get('prompt')}', expected '{custom_prompt}'"
            )
        
        return print_test(
            "POST /api/regenerate custom",
            True,
            f"Item {ITEM_ID} prompt updated to '{custom_prompt}'"
        )
        
    except Exception as e:
        return print_test("POST /api/regenerate custom", False, f"Exception: {str(e)}")

def test_regenerate_missing_job():
    """Test E3: POST /api/regenerate missing jobId"""
    print("\n" + "="*60)
    print("TEST E3: POST /api/regenerate (missing jobId)")
    print("="*60)
    
    if not ITEM_ID:
        return print_test("POST /api/regenerate missing job", False, "No itemId from history")
    
    try:
        payload = {"itemId": ITEM_ID}
        resp = requests.post(f"{BASE_URL}/regenerate", json=payload, timeout=10)
        data = resp.json()
        
        passed = (resp.status_code == 400 and data.get('ok') == False)
        
        return print_test(
            "POST /api/regenerate missing jobId → 400",
            passed,
            f"Status: {resp.status_code}"
        )
        
    except Exception as e:
        return print_test("POST /api/regenerate missing jobId → 400", False, f"Exception: {str(e)}")

def test_regenerate_missing_item():
    """Test E4: POST /api/regenerate missing itemId"""
    print("\n" + "="*60)
    print("TEST E4: POST /api/regenerate (missing itemId)")
    print("="*60)
    
    if not JOB_ID:
        return print_test("POST /api/regenerate missing item", False, "No jobId from history")
    
    try:
        payload = {"jobId": JOB_ID}
        resp = requests.post(f"{BASE_URL}/regenerate", json=payload, timeout=10)
        data = resp.json()
        
        passed = (resp.status_code == 400 and data.get('ok') == False)
        
        return print_test(
            "POST /api/regenerate missing itemId → 400",
            passed,
            f"Status: {resp.status_code}"
        )
        
    except Exception as e:
        return print_test("POST /api/regenerate missing itemId → 400", False, f"Exception: {str(e)}")

def test_regenerate_bad_job():
    """Test E5: POST /api/regenerate bad jobId"""
    print("\n" + "="*60)
    print("TEST E5: POST /api/regenerate (bad jobId)")
    print("="*60)
    
    if not ITEM_ID:
        return print_test("POST /api/regenerate bad job", False, "No itemId from history")
    
    try:
        payload = {"jobId": "00000000-0000-0000-0000-000000000000", "itemId": ITEM_ID}
        resp = requests.post(f"{BASE_URL}/regenerate", json=payload, timeout=10)
        data = resp.json()
        
        passed = (resp.status_code == 404 and data.get('ok') == False)
        
        return print_test(
            "POST /api/regenerate bad jobId → 404",
            passed,
            f"Status: {resp.status_code}"
        )
        
    except Exception as e:
        return print_test("POST /api/regenerate bad jobId → 404", False, f"Exception: {str(e)}")

def test_regenerate_bad_item():
    """Test E6: POST /api/regenerate bad itemId"""
    print("\n" + "="*60)
    print("TEST E6: POST /api/regenerate (bad itemId)")
    print("="*60)
    
    if not JOB_ID:
        return print_test("POST /api/regenerate bad item", False, "No jobId from history")
    
    try:
        payload = {"jobId": JOB_ID, "itemId": "00000000-0000-0000-0000-000000000000"}
        resp = requests.post(f"{BASE_URL}/regenerate", json=payload, timeout=10)
        data = resp.json()
        
        passed = (resp.status_code == 404 and data.get('ok') == False)
        
        return print_test(
            "POST /api/regenerate bad itemId → 404",
            passed,
            f"Status: {resp.status_code}"
        )
        
    except Exception as e:
        return print_test("POST /api/regenerate bad itemId → 404", False, f"Exception: {str(e)}")

def test_health():
    """Test F: GET /api/health (spot check)"""
    print("\n" + "="*60)
    print("TEST F: GET /api/health (spot check)")
    print("="*60)
    
    try:
        resp = requests.get(f"{BASE_URL}/health", timeout=10)
        data = resp.json()
        
        passed = (resp.status_code == 200 and data.get('ok') == True)
        
        return print_test(
            "GET /api/health",
            passed,
            f"Status: {resp.status_code}"
        )
        
    except Exception as e:
        return print_test("GET /api/health", False, f"Exception: {str(e)}")

def test_download_invalid_path():
    """Test G: GET /api/download error case (spot check)"""
    print("\n" + "="*60)
    print("TEST G: GET /api/download (invalid path)")
    print("="*60)
    
    try:
        url = f"{BASE_URL}/download?path=/etc/passwd&name=test.txt"
        resp = requests.get(url, timeout=10)
        data = resp.json()
        
        passed = (resp.status_code == 400 and data.get('ok') == False)
        
        return print_test(
            "GET /api/download invalid path → 400",
            passed,
            f"Status: {resp.status_code}"
        )
        
    except Exception as e:
        return print_test("GET /api/download invalid path → 400", False, f"Exception: {str(e)}")

def main():
    """Run all scoped tests"""
    print("\n" + "="*60)
    print("BRUTAL/ADS SCOPED RE-TEST (NO LLM SPEND)")
    print("="*60)
    print(f"Base URL: {BASE_URL}")
    print("\nConstraints:")
    print("- NO POST /api/audit (budget exhausted)")
    print("- Use existing audit from GET /api/history")
    print("- NO polling for image completion")
    print("- Only verify API accepts requests and updates DB")
    
    results = []
    
    # Run tests in order
    results.append(test_history())  # A - must run first to get IDs
    results.append(test_jobs_with_audit())  # B
    results.append(test_jobs_not_found())  # B2
    results.append(test_preview_prompt_valid())  # C
    results.append(test_preview_prompt_missing_audit())  # C2
    results.append(test_preview_prompt_missing_format())  # C3
    results.append(test_preview_prompt_invalid_format())  # C4
    results.append(test_preview_prompt_bad_audit())  # C5
    results.append(test_generate_legacy_string_array())  # D1
    results.append(test_generate_custom_prompt())  # D2 - CRITICAL
    results.append(test_generate_mixed_array())  # D3
    results.append(test_generate_empty_formats())  # D4
    results.append(test_generate_bad_audit())  # D5
    results.append(test_generate_invalid_formats())  # D6
    results.append(test_regenerate_basic())  # E1
    results.append(test_regenerate_custom_prompt())  # E2
    results.append(test_regenerate_missing_job())  # E3
    results.append(test_regenerate_missing_item())  # E4
    results.append(test_regenerate_bad_job())  # E5
    results.append(test_regenerate_bad_item())  # E6
    results.append(test_health())  # F
    results.append(test_download_invalid_path())  # G
    
    # Summary
    print("\n" + "="*60)
    print("TEST SUMMARY")
    print("="*60)
    passed = sum(results)
    total = len(results)
    print(f"Passed: {passed}/{total}")
    print(f"Failed: {total - passed}/{total}")
    
    if passed == total:
        print("\n✅ ALL TESTS PASSED")
        return 0
    else:
        print(f"\n❌ {total - passed} TEST(S) FAILED")
        return 1

if __name__ == '__main__':
    sys.exit(main())
