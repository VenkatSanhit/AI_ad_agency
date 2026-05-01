#====================================================================================================
# START - Testing Protocol - DO NOT EDIT OR REMOVE THIS SECTION
#====================================================================================================

# THIS SECTION CONTAINS CRITICAL TESTING INSTRUCTIONS FOR BOTH AGENTS
# BOTH MAIN_AGENT AND TESTING_AGENT MUST PRESERVE THIS ENTIRE BLOCK

# Communication Protocol:
# If the `testing_agent` is available, main agent should delegate all testing tasks to it.
#
# You have access to a file called `test_result.md`. This file contains the complete testing state
# and history, and is the primary means of communication between main and the testing agent.
#
# Main and testing agents must follow this exact format to maintain testing data. 
# The testing data must be entered in yaml format Below is the data structure:
# 
## user_problem_statement: {problem_statement}
## backend:
##   - task: "Task name"
##     implemented: true
##     working: true  # or false or "NA"
##     file: "file_path.py"
##     stuck_count: 0
##     priority: "high"  # or "medium" or "low"
##     needs_retesting: false
##     status_history:
##         -working: true  # or false or "NA"
##         -agent: "main"  # or "testing" or "user"
##         -comment: "Detailed comment about status"
##
## frontend:
##   - task: "Task name"
##     implemented: true
##     working: true  # or false or "NA"
##     file: "file_path.js"
##     stuck_count: 0
##     priority: "high"  # or "medium" or "low"
##     needs_retesting: false
##     status_history:
##         -working: true  # or false or "NA"
##         -agent: "main"  # or "testing" or "user"
##         -comment: "Detailed comment about status"
##
## metadata:
##   created_by: "main_agent"
##   version: "1.0"
##   test_sequence: 0
##   run_ui: false
##
## test_plan:
##   current_focus:
##     - "Task name 1"
##     - "Task name 2"
##   stuck_tasks:
##     - "Task name with persistent issues"
##   test_all: false
##   test_priority: "high_first"  # or "sequential" or "stuck_first"
##
## agent_communication:
##     -agent: "main"  # or "testing" or "user"
##     -message: "Communication message between agents"

# Protocol Guidelines for Main agent
#
# 1. Update Test Result File Before Testing:
#    - Main agent must always update the `test_result.md` file before calling the testing agent
#    - Add implementation details to the status_history
#    - Set `needs_retesting` to true for tasks that need testing
#    - Update the `test_plan` section to guide testing priorities
#    - Add a message to `agent_communication` explaining what you've done
#
# 2. Incorporate User Feedback:
#    - When a user provides feedback that something is or isn't working, add this information to the relevant task's status_history
#    - Update the working status based on user feedback
#    - If a user reports an issue with a task that was marked as working, increment the stuck_count
#    - Whenever user reports issue in the app, if we have testing agent and task_result.md file so find the appropriate task for that and append in status_history of that task to contain the user concern and problem as well 
#
# 3. Track Stuck Tasks:
#    - Monitor which tasks have high stuck_count values or where you are fixing same issue again and again, analyze that when you read task_result.md
#    - For persistent issues, use websearch tool to find solutions
#    - Pay special attention to tasks in the stuck_tasks list
#    - When you fix an issue with a stuck task, don't reset the stuck_count until the testing agent confirms it's working
#
# 4. Provide Context to Testing Agent:
#    - When calling the testing agent, provide clear instructions about:
#      - Which tasks need testing (reference the test_plan)
#      - Any authentication details or configuration needed
#      - Specific test scenarios to focus on
#      - Any known issues or edge cases to verify
#
# 5. Call the testing agent with specific instructions referring to test_result.md
#
# IMPORTANT: Main agent must ALWAYS update test_result.md BEFORE calling the testing agent, as it relies on this file to understand what to test next.

#====================================================================================================
# END - Testing Protocol - DO NOT EDIT OR REMOVE THIS SECTION
#====================================================================================================



#====================================================================================================
# Testing Data - Main Agent and testing sub agent both should log testing data below this section
#====================================================================================================

user_problem_statement: |
  Build a sleek brutalist Next.js SaaS dashboard for an AI Ad Agency.
  Page 1: Brand name + Website URL → Generate Audit (LLM extracts colors, tone, story).
  Page 2: Brand identity card + 4 categorized format groups (Social Proof & Trust, Direct Response & Offers, Brand & Story, Creative & Native) with checkboxes; sticky 'Generate Ads' button.
  Page 3: Masonry gallery of generated ad creatives with download buttons.
  Style: Pure Brutalism (yellow/black/white/pink, thick borders, hard shadows).
  Integrations: Anthropic Claude (audit) + OpenAI gpt-image-1 (ad images), both via EMERGENT_LLM_KEY proxied through a Python sidecar (emergentintegrations).

backend:
  - task: "POST /api/audit — fetch website + run Claude brand audit"
    implemented: true
    working: true
    file: "/app/app/api/[[...path]]/route.js, /app/scripts/llm_runner.py"
    stuck_count: 0
    priority: "high"
    needs_retesting: false
    status_history:
        -working: true
        -agent: "main"
        -comment: "Verified manually with Vercel and Liquid Death — returns proper JSON {colors, tone, tone_summary, story, audience, tagline, product_summary}. Stored in MongoDB 'audits' collection with UUID."
        -working: true
        -agent: "testing"
        -comment: "✅ AUTOMATED TEST PASSED (13/13 tests). Tested with Vercel brand: (1) Valid request returned 200 with proper audit structure containing all required fields (colors, tone, tone_summary, story, audience, tagline, product_summary). (2) Missing brand → 400. (3) Missing url → 400. Audit completed in ~8s with real Claude integration. No issues found."
  - task: "POST /api/generate — start ad generation job"
    implemented: true
    working: true
    file: "/app/app/api/[[...path]]/route.js"
    stuck_count: 0
    priority: "high"
    needs_retesting: false
    status_history:
        -working: true
        -agent: "main"
        -comment: "Creates a job in MongoDB 'jobs' collection with items per format, returns jobId immediately. Spawns background worker with concurrency=3 that calls gpt-image-1 via Python sidecar. Saves PNGs to /app/public/generated/."
        -working: true
        -agent: "testing"
        -comment: "✅ AUTOMATED TEST PASSED (13/13 tests). Tested: (1) Valid request with auditId and formats=['headline_ads','manifesto_ads'] returned 200 with jobId. (2) Bad auditId → 404. (3) Empty formats array → 400. (4) Missing auditId → 400. All error cases handled correctly."
  - task: "GET /api/jobs/:id — poll job progress"
    implemented: true
    working: true
    file: "/app/app/api/[[...path]]/route.js"
    stuck_count: 0
    priority: "high"
    needs_retesting: false
    status_history:
        -working: true
        -agent: "main"
        -comment: "Returns full job doc with per-item status (pending|running|done|error) and url. Verified with 2-format flow that finished in ~20s."
        -working: true
        -agent: "testing"
        -comment: "✅ AUTOMATED TEST PASSED (13/13 tests). Polled job every 5s: job completed in 20s with both items status='done', each having url starting with '/generated/' and filename ending with '.png'. Real gpt-image-1 integration working. Also tested non-existent jobId → 404."
  - task: "GET /api/download — proxy download with proper Content-Disposition"
    implemented: true
    working: true
    file: "/app/app/api/[[...path]]/route.js"
    stuck_count: 0
    priority: "medium"
    needs_retesting: false
    status_history:
        -working: true
        -agent: "main"
        -comment: "Streams PNG from /app/public/generated with attachment header. Path-validated (must start with /generated/)."
        -working: true
        -agent: "testing"
        -comment: "✅ AUTOMATED TEST PASSED (13/13 tests). Tested: (1) Valid path downloaded 1.15MB PNG with Content-Type: image/png and Content-Disposition: attachment. (2) Invalid path /etc/passwd → 400 (security validation working). (3) Non-existent file → 404. All cases working correctly."
  - task: "GET /api/jobs/:id now also returns audit"
    implemented: true
    working: true
    file: "/app/app/api/[[...path]]/route.js"
    stuck_count: 0
    priority: "high"
    needs_retesting: true
    status_history:
        -working: true
        -agent: "main"
        -comment: "Response shape changed from {ok,job} to {ok,job,audit}. Audit fetched by job.auditId so /share and history pages can render in one call."
  - task: "POST /api/preview-prompt — return auto-built prompt for a {auditId, formatId}"
    implemented: true
    working: true
    file: "/app/app/api/[[...path]]/route.js"
    stuck_count: 0
    priority: "high"
    needs_retesting: true
    status_history:
        -working: true
        -agent: "main"
        -comment: "Used by the prompt editor in Page 2. Returns {ok:true, prompt:string}. 400 on missing/invalid params. 404 on bad auditId."
  - task: "POST /api/generate accepts custom prompts via formats:[{id, prompt}]"
    implemented: true
    working: true
    file: "/app/app/api/[[...path]]/route.js"
    stuck_count: 0
    priority: "high"
    needs_retesting: true
    status_history:
        -working: true
        -agent: "main"
        -comment: "formats can now be either ['headline_ads', ...] OR [{id:'headline_ads', prompt:'custom...'}, ...]. Custom prompts override the auto-built prompt. Items now also store the prompt that was used."
  - task: "POST /api/regenerate — re-render single card"
    implemented: true
    working: true
    file: "/app/app/api/[[...path]]/route.js"
    stuck_count: 0
    priority: "high"
    needs_retesting: true
    status_history:
        -working: true
        -agent: "main"
        -comment: "Body: {jobId, itemId, prompt?}. Marks the item running, fires single image gen, updates item to done/error, recomputes job.status when no items are still running. 400 on missing jobId/itemId, 404 on bad ids."
  - task: "GET /api/history — list past audits with latest job summary"
    implemented: true
    working: true
    file: "/app/app/api/[[...path]]/route.js"
    stuck_count: 0
    priority: "high"
    needs_retesting: true
    status_history:
        -working: true
        -agent: "main"
        -comment: "Returns {audits:[{id, brand, url, tone, colors, tagline, createdAt, latestJob:{id,status,total,doneCount,thumbs}}]} sorted desc by createdAt, capped at 50."

frontend:
  - task: "Brutalist 3-page flow (Input → Audit/Selection → Gallery)"
    implemented: true
    working: true
    file: "/app/app/page.js, /app/app/globals.css"
    stuck_count: 0
    priority: "high"
    needs_retesting: false
    status_history:
        -working: true
        -agent: "main"
        -comment: "Visually verified end-to-end with Liquid Death: landing renders, audit returns DNA, sticky Generate Ads triggers gallery, masonry shows real generated PNGs with download buttons."

metadata:
  created_by: "main_agent"
  version: "1.0"
  test_sequence: 2
  run_ui: false

test_plan:
  current_focus: []
  stuck_tasks: []
  test_all: false
  test_priority: "high_first"

agent_communication:
    -agent: "main"
    -message: |
      Implementation complete. All 4 backend endpoints work and were manually verified end-to-end with Liquid Death (audit returned correct tagline 'Murder Your Thirst', and gpt-image-1 generated real on-brand ad creatives in ~20s for 2 formats and ~45s for 6 formats). Please test:
      1. POST /api/audit with a real public site (e.g. https://vercel.com) — expect {ok:true, id, audit:{colors[], tone[], story, tagline, ...}}.
      2. POST /api/audit error cases (missing brand or url → 400).
      3. POST /api/generate with the id from #1 and formats=["headline_ads","manifesto_ads"]. Expect {ok:true, jobId}.
      4. POST /api/generate error cases (bad auditId → 404; empty formats → 400).
      5. Poll GET /api/jobs/{jobId} every few seconds until status=done. Verify each item has status='done' and url starting with /generated/.
      6. GET the image URL directly (it is served as a Next.js static file from /public/generated) — should return 200 image/png.
      7. GET /api/download?path=/generated/xxx.png&name=test.png — should return 200 with Content-Disposition attachment header.
      8. GET /api/download?path=/etc/passwd — should return 400 (path validation).
      Backend uses a Python sidecar at /app/scripts/llm_runner.py (Anthropic Claude for audit, OpenAI gpt-image-1 via emergentintegrations for images). The sidecar is invoked via child_process.spawn using /root/.venv/bin/python3. EMERGENT_LLM_KEY is in /app/.env.
    -agent: "testing"
    -message: |
      ✅ ALL BACKEND TESTS PASSED (13/13)
      
      Comprehensive automated testing completed for all 4 backend endpoints using /app/backend_test.py with real Vercel brand data. All tests executed end-to-end with live Claude (audit) and gpt-image-1 (image generation) integrations - NO MOCKING.
      
      Test Results:
      1. GET /api/health → 200 ✅
      2. POST /api/audit (valid: Vercel) → 200 with complete audit structure ✅
      3. POST /api/audit (missing brand) → 400 ✅
      4. POST /api/audit (missing url) → 400 ✅
      5. POST /api/generate (valid) → 200 with jobId ✅
      6. POST /api/generate (bad auditId) → 404 ✅
      7. POST /api/generate (empty formats) → 400 ✅
      8. POST /api/generate (missing auditId) → 400 ✅
      9. GET /api/jobs/{jobId} (polling) → completed in 20s, all items done with valid urls ✅
      10. GET /api/jobs/{jobId} (not found) → 404 ✅
      11. GET /api/download (valid path) → 200, 1.15MB PNG with proper headers ✅
      12. GET /api/download (invalid path /etc/passwd) → 400 (security working) ✅
      13. GET /api/download (non-existent file) → 404 ✅
      
      Performance: Audit completed in ~8s, 2-format ad generation completed in 20s.
      Integration: Python sidecar (/app/scripts/llm_runner.py) working correctly with Anthropic Claude and OpenAI gpt-image-1 via EMERGENT_LLM_KEY.
      Security: Path validation working (blocks /etc/passwd).
      
      All backend endpoints are production-ready. No critical issues found.
