#!/usr/bin/env python3
"""
Backend API tests for BRUTAL/ADS
Tests all endpoints end-to-end with real LLM/image generation (no mocking)
"""
import requests
import time
import json
import sys

# Base URL from .env
BASE_URL = "https://audit-creative-hub.preview.emergentagent.com/api"

# Test data - using real brand
TEST_BRAND = "Vercel"
TEST_URL = "https://vercel.com"

def print_test(name, passed, details=""):
    """Print test result"""
    status = "✅ PASS" if passed else "❌ FAIL"
    print(f"\n{status}: {name}")
    if details:
        print(f"  Details: {details}")
    return passed

def test_health():
    """Test GET /api/health"""
    print("\n" + "="*60)
    print("TEST 1: GET /api/health")
    print("="*60)
    
    try:
        resp = requests.get(f"{BASE_URL}/health", timeout=10)
        data = resp.json()
        
        passed = (
            resp.status_code == 200 and
            data.get('ok') == True and
            'BRUTAL/ADS API alive' in data.get('msg', '')
        )
        
        return print_test(
            "Health check",
            passed,
            f"Status: {resp.status_code}, Response: {json.dumps(data)}"
        )
    except Exception as e:
        return print_test("Health check", False, f"Exception: {str(e)}")

def test_audit_success():
    """Test POST /api/audit with valid data"""
    print("\n" + "="*60)
    print("TEST 2: POST /api/audit (valid data)")
    print("="*60)
    
    try:
        payload = {"brand": TEST_BRAND, "url": TEST_URL}
        print(f"Sending: {json.dumps(payload)}")
        print("Note: This takes 8-25 seconds (fetching website + Claude call)...")
        
        resp = requests.post(
            f"{BASE_URL}/audit",
            json=payload,
            timeout=90
        )
        
        print(f"Status: {resp.status_code}")
        data = resp.json()
        
        # Check response structure
        passed = (
            resp.status_code == 200 and
            data.get('ok') == True and
            'id' in data and
            'audit' in data
        )
        
        if passed:
            audit = data['audit']
            # Verify audit structure
            required_fields = ['colors', 'tone', 'tone_summary', 'story', 'audience', 'tagline', 'product_summary']
            missing = [f for f in required_fields if f not in audit]
            
            if missing:
                passed = False
                details = f"Missing audit fields: {missing}"
            else:
                details = f"Audit ID: {data['id']}, Colors: {len(audit.get('colors', []))}, Tone: {audit.get('tone_summary', '')[:50]}..."
                # Store audit ID for next tests
                global AUDIT_ID
                AUDIT_ID = data['id']
        else:
            details = f"Response: {json.dumps(data)}"
        
        return print_test("Audit with valid data", passed, details)
        
    except Exception as e:
        return print_test("Audit with valid data", False, f"Exception: {str(e)}")

def test_audit_missing_brand():
    """Test POST /api/audit with missing brand"""
    print("\n" + "="*60)
    print("TEST 3: POST /api/audit (missing brand)")
    print("="*60)
    
    try:
        payload = {"url": TEST_URL}
        resp = requests.post(f"{BASE_URL}/audit", json=payload, timeout=10)
        data = resp.json()
        
        passed = (
            resp.status_code == 400 and
            data.get('ok') == False
        )
        
        return print_test(
            "Audit missing brand → 400",
            passed,
            f"Status: {resp.status_code}, Response: {json.dumps(data)}"
        )
    except Exception as e:
        return print_test("Audit missing brand → 400", False, f"Exception: {str(e)}")

def test_audit_missing_url():
    """Test POST /api/audit with missing url"""
    print("\n" + "="*60)
    print("TEST 4: POST /api/audit (missing url)")
    print("="*60)
    
    try:
        payload = {"brand": TEST_BRAND}
        resp = requests.post(f"{BASE_URL}/audit", json=payload, timeout=10)
        data = resp.json()
        
        passed = (
            resp.status_code == 400 and
            data.get('ok') == False
        )
        
        return print_test(
            "Audit missing url → 400",
            passed,
            f"Status: {resp.status_code}, Response: {json.dumps(data)}"
        )
    except Exception as e:
        return print_test("Audit missing url → 400", False, f"Exception: {str(e)}")

def test_generate_success():
    """Test POST /api/generate with valid data"""
    print("\n" + "="*60)
    print("TEST 5: POST /api/generate (valid data)")
    print("="*60)
    
    if not AUDIT_ID:
        return print_test("Generate with valid data", False, "No audit ID from previous test")
    
    try:
        payload = {
            "auditId": AUDIT_ID,
            "formats": ["headline_ads", "manifesto_ads"]
        }
        print(f"Sending: {json.dumps(payload)}")
        
        resp = requests.post(f"{BASE_URL}/generate", json=payload, timeout=10)
        data = resp.json()
        
        passed = (
            resp.status_code == 200 and
            data.get('ok') == True and
            'jobId' in data
        )
        
        if passed:
            global JOB_ID
            JOB_ID = data['jobId']
            details = f"Job ID: {JOB_ID}"
        else:
            details = f"Response: {json.dumps(data)}"
        
        return print_test("Generate with valid data", passed, details)
        
    except Exception as e:
        return print_test("Generate with valid data", False, f"Exception: {str(e)}")

def test_generate_bad_audit_id():
    """Test POST /api/generate with non-existent audit ID"""
    print("\n" + "="*60)
    print("TEST 6: POST /api/generate (bad auditId)")
    print("="*60)
    
    try:
        payload = {
            "auditId": "00000000-0000-0000-0000-000000000000",
            "formats": ["headline_ads"]
        }
        resp = requests.post(f"{BASE_URL}/generate", json=payload, timeout=10)
        data = resp.json()
        
        passed = (
            resp.status_code == 404 and
            data.get('ok') == False
        )
        
        return print_test(
            "Generate with bad auditId → 404",
            passed,
            f"Status: {resp.status_code}, Response: {json.dumps(data)}"
        )
    except Exception as e:
        return print_test("Generate with bad auditId → 404", False, f"Exception: {str(e)}")

def test_generate_empty_formats():
    """Test POST /api/generate with empty formats array"""
    print("\n" + "="*60)
    print("TEST 7: POST /api/generate (empty formats)")
    print("="*60)
    
    if not AUDIT_ID:
        return print_test("Generate with empty formats", False, "No audit ID from previous test")
    
    try:
        payload = {
            "auditId": AUDIT_ID,
            "formats": []
        }
        resp = requests.post(f"{BASE_URL}/generate", json=payload, timeout=10)
        data = resp.json()
        
        passed = (
            resp.status_code == 400 and
            data.get('ok') == False
        )
        
        return print_test(
            "Generate with empty formats → 400",
            passed,
            f"Status: {resp.status_code}, Response: {json.dumps(data)}"
        )
    except Exception as e:
        return print_test("Generate with empty formats → 400", False, f"Exception: {str(e)}")

def test_generate_missing_audit_id():
    """Test POST /api/generate with missing auditId"""
    print("\n" + "="*60)
    print("TEST 8: POST /api/generate (missing auditId)")
    print("="*60)
    
    try:
        payload = {"formats": ["headline_ads"]}
        resp = requests.post(f"{BASE_URL}/generate", json=payload, timeout=10)
        data = resp.json()
        
        passed = (
            resp.status_code == 400 and
            data.get('ok') == False
        )
        
        return print_test(
            "Generate missing auditId → 400",
            passed,
            f"Status: {resp.status_code}, Response: {json.dumps(data)}"
        )
    except Exception as e:
        return print_test("Generate missing auditId → 400", False, f"Exception: {str(e)}")

def test_job_polling():
    """Test GET /api/jobs/{jobId} - poll until completion"""
    print("\n" + "="*60)
    print("TEST 9: GET /api/jobs/{jobId} (polling)")
    print("="*60)
    
    if not JOB_ID:
        return print_test("Job polling", False, "No job ID from previous test")
    
    try:
        max_wait = 120  # 2 minutes max
        poll_interval = 5
        elapsed = 0
        
        print(f"Polling job {JOB_ID} every {poll_interval}s (max {max_wait}s)...")
        
        while elapsed < max_wait:
            resp = requests.get(f"{BASE_URL}/jobs/{JOB_ID}", timeout=10)
            
            if resp.status_code != 200:
                return print_test("Job polling", False, f"Status: {resp.status_code}")
            
            data = resp.json()
            if not data.get('ok'):
                return print_test("Job polling", False, f"Response: {json.dumps(data)}")
            
            job = data['job']
            status = job.get('status')
            items = job.get('items', [])
            
            print(f"  [{elapsed}s] Job status: {status}, Items: {len(items)}")
            
            # Check item statuses
            for item in items:
                item_status = item.get('status')
                print(f"    - {item.get('label')}: {item_status}")
            
            # Check if done
            if status == 'done':
                # Verify all items are done and have urls
                all_done = all(item.get('status') == 'done' for item in items)
                all_have_urls = all(
                    item.get('url', '').startswith('/generated/') and
                    item.get('filename', '').endswith('.png')
                    for item in items
                )
                
                if all_done and all_have_urls:
                    # Store first filename for download test
                    global GENERATED_FILENAME
                    GENERATED_FILENAME = items[0].get('filename')
                    
                    return print_test(
                        "Job polling → completed",
                        True,
                        f"All {len(items)} items completed in {elapsed}s"
                    )
                else:
                    return print_test(
                        "Job polling → completed but invalid",
                        False,
                        f"all_done={all_done}, all_have_urls={all_have_urls}"
                    )
            
            # Check for errors
            if status == 'error':
                error_items = [item for item in items if item.get('status') == 'error']
                error_msgs = [item.get('error', 'unknown') for item in error_items]
                
                # Check if it's a budget_exceeded error
                if any('budget_exceeded' in str(err).lower() for err in error_msgs):
                    return print_test(
                        "Job polling → budget_exceeded",
                        False,
                        "CRITICAL: Emergent credits exhausted. User needs to top up."
                    )
                
                return print_test(
                    "Job polling → error",
                    False,
                    f"Job failed: {error_msgs}"
                )
            
            # Wait and continue
            time.sleep(poll_interval)
            elapsed += poll_interval
        
        # Timeout
        return print_test(
            "Job polling → timeout",
            False,
            f"Job did not complete within {max_wait}s"
        )
        
    except Exception as e:
        return print_test("Job polling", False, f"Exception: {str(e)}")

def test_job_not_found():
    """Test GET /api/jobs/{jobId} with non-existent job"""
    print("\n" + "="*60)
    print("TEST 10: GET /api/jobs/{jobId} (not found)")
    print("="*60)
    
    try:
        fake_id = "00000000-0000-0000-0000-000000000000"
        resp = requests.get(f"{BASE_URL}/jobs/{fake_id}", timeout=10)
        data = resp.json()
        
        passed = (
            resp.status_code == 404 and
            data.get('ok') == False
        )
        
        return print_test(
            "Job not found → 404",
            passed,
            f"Status: {resp.status_code}, Response: {json.dumps(data)}"
        )
    except Exception as e:
        return print_test("Job not found → 404", False, f"Exception: {str(e)}")

def test_download_success():
    """Test GET /api/download with valid path"""
    print("\n" + "="*60)
    print("TEST 11: GET /api/download (valid path)")
    print("="*60)
    
    if not GENERATED_FILENAME:
        return print_test("Download valid file", False, "No generated filename from previous test")
    
    try:
        path = f"/generated/{GENERATED_FILENAME}"
        url = f"{BASE_URL}/download?path={path}&name=test.png"
        print(f"Downloading: {url}")
        
        resp = requests.get(url, timeout=30)
        
        passed = (
            resp.status_code == 200 and
            resp.headers.get('Content-Type') == 'image/png' and
            'attachment' in resp.headers.get('Content-Disposition', '')
        )
        
        if passed:
            size = len(resp.content)
            details = f"Downloaded {size} bytes, Content-Type: {resp.headers.get('Content-Type')}"
        else:
            details = f"Status: {resp.status_code}, Headers: {dict(resp.headers)}"
        
        return print_test("Download valid file", passed, details)
        
    except Exception as e:
        return print_test("Download valid file", False, f"Exception: {str(e)}")

def test_download_invalid_path():
    """Test GET /api/download with invalid path (security check)"""
    print("\n" + "="*60)
    print("TEST 12: GET /api/download (invalid path)")
    print("="*60)
    
    try:
        url = f"{BASE_URL}/download?path=/etc/passwd&name=test.txt"
        resp = requests.get(url, timeout=10)
        data = resp.json()
        
        passed = (
            resp.status_code == 400 and
            data.get('ok') == False
        )
        
        return print_test(
            "Download invalid path → 400",
            passed,
            f"Status: {resp.status_code}, Response: {json.dumps(data)}"
        )
    except Exception as e:
        return print_test("Download invalid path → 400", False, f"Exception: {str(e)}")

def test_download_not_found():
    """Test GET /api/download with non-existent file"""
    print("\n" + "="*60)
    print("TEST 13: GET /api/download (file not found)")
    print("="*60)
    
    try:
        url = f"{BASE_URL}/download?path=/generated/nonexistent.png&name=test.png"
        resp = requests.get(url, timeout=10)
        data = resp.json()
        
        passed = (
            resp.status_code == 404 and
            data.get('ok') == False
        )
        
        return print_test(
            "Download non-existent file → 404",
            passed,
            f"Status: {resp.status_code}, Response: {json.dumps(data)}"
        )
    except Exception as e:
        return print_test("Download non-existent file → 404", False, f"Exception: {str(e)}")

def main():
    """Run all tests"""
    print("\n" + "="*60)
    print("BRUTAL/ADS BACKEND API TESTS")
    print("="*60)
    print(f"Base URL: {BASE_URL}")
    print(f"Test Brand: {TEST_BRAND}")
    print(f"Test URL: {TEST_URL}")
    print("\nNote: Tests run end-to-end with real LLM/image generation (no mocking)")
    
    # Global variables to store IDs between tests
    global AUDIT_ID, JOB_ID, GENERATED_FILENAME
    AUDIT_ID = None
    JOB_ID = None
    GENERATED_FILENAME = None
    
    results = []
    
    # Run tests in order
    results.append(test_health())
    results.append(test_audit_success())
    results.append(test_audit_missing_brand())
    results.append(test_audit_missing_url())
    results.append(test_generate_success())
    results.append(test_generate_bad_audit_id())
    results.append(test_generate_empty_formats())
    results.append(test_generate_missing_audit_id())
    results.append(test_job_polling())
    results.append(test_job_not_found())
    results.append(test_download_success())
    results.append(test_download_invalid_path())
    results.append(test_download_not_found())
    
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
