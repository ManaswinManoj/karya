"""End-to-end check of all 52 automations through the real HTTP API and worker.

For each template: switch it on, run it with its own sample, wait for the worker, approve every
draft it asks for (rejecting one per job family to test that path too), and record how the run ends.
Usage:  KARYA_DB=/tmp/x.db npm start   (in another terminal)
        python3 e2e/all_automations.py [base_url]
Writes e2e/out/automations-report.json and prints a table. Exit code 1 if any automation fails.
"""
import json, os, sys, time, urllib.request, http.cookiejar

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8787"
jar = http.cookiejar.CookieJar()
op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))


def call(method, path, body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(BASE + path, data=data, method=method, headers={"content-type": "application/json"} if data else {})
    try:
        with op.open(req, timeout=30) as r:
            return r.status, json.loads(r.read() or b"null")
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read() or b"null")
        except Exception:
            return e.code, None


def wait_run(run_id, timeout=45):
    t0 = time.time()
    while time.time() - t0 < timeout:
        s, r = call("GET", f"/api/runs/{run_id}")
        if s == 200 and r["status"] not in ("queued", "running"):
            return r
        time.sleep(0.4)
    return call("GET", f"/api/runs/{run_id}")[1]


email = f"e2e{int(time.time())}@test.in"
s, _ = call("POST", "/api/auth/signup", {"email": email, "name": "Test Owner", "password": "e2e-password-1", "business": "E2E Traders"})
assert s == 200, f"signup failed {s}"
assert call("POST", "/api/billing/plan", {"plan": "pro"})[0] == 200, "upgrade failed"
call("POST", "/api/billing/topup", {"packs": 20})
s, cat = call("GET", "/api/templates")
templates = cat["templates"]
print(f"{len(templates)} automations in the catalogue")

results, rejected_jobs = [], set()
for t in templates:
    row = {"id": t["id"], "name": t["name"], "job": t.get("job")}
    try:
        s, a = call("POST", "/api/automations", {"templateId": t["id"]})
        if s != 200:
            row.update(ok=False, stage="switch on", error=a); results.append(row); continue
        s, detail = call("GET", f"/api/automations/{a['id']}")
        sample = detail.get("sample") or {}
        s, r = call("POST", f"/api/automations/{a['id']}/run", {"input": sample, "test": True})
        if s != 200:
            row.update(ok=False, stage="start run", error=r); results.append(row); continue
        run_id = r["runId"]
        run = wait_run(run_id)
        approvals_done, drafts = 0, []
        for _ in range(6):  # some runs ask more than once (reminder, then a second reminder)
            if run["status"] != "waiting_approval":
                break
            s, aps = call("GET", "/api/approvals")
            mine = [x for x in aps if x["run_id"] == run_id]
            if not mine:
                time.sleep(0.5); run = wait_run(run_id); continue
            ap = mine[0]
            drafts.append({"draft": (ap.get("draft") or "")[:300], "risk": ap["risk"], "consequence": ap["context"].get("consequence")})
            if not (ap.get("draft") or "").strip() and ap["context"].get("kind") != "record":
                row["warning"] = "empty draft"
            job = t.get("job") or "behind"
            if job not in rejected_jobs and len(results) % 3 == 0:
                s, d = call("POST", f"/api/approvals/{ap['id']}/reject", {"reason": "Wrong tone: e2e check"})
                rejected_jobs.add(job); row["rejected"] = True
            else:
                s, d = call("POST", f"/api/approvals/{ap['id']}/approve", {})
            if s != 200:
                row.update(ok=False, stage="decide", error=d); break
            approvals_done += 1
            run = wait_run(run_id)
        steps = run.get("steps") or []
        errs = [st for st in steps if st.get("status") == "error" or st.get("error")]
        row.update(status=run["status"], approvals=approvals_done, steps=len(steps), outbox=len(run.get("outbox") or []),
                   credits=run.get("credits"), drafts=drafts, step_errors=[{"node": e.get("node") or e.get("id"), "error": e.get("error")} for e in errs][:3])
        row["ok"] = run["status"] in ("done", "waiting", "stopped") and not errs and "stage" not in row
        if run["status"] == "stopped" and not row.get("rejected"):
            row["ok"] = False; row["stage"] = "stopped without a rejection"
    except Exception as e:  # keep going: one broken automation must not hide the others
        row.update(ok=False, stage="exception", error=repr(e))
    results.append(row)
    mark = "OK " if row.get("ok") else "FAIL"
    print(f"{mark} {t['id']:<28} {row.get('status', '-'):<17} approvals={row.get('approvals', 0)} outbox={row.get('outbox', 0)} {row.get('stage', '')} {json.dumps(row.get('step_errors') or row.get('error') or '')[:140]}")

# the webhook trigger path, once, with and without the secret
s, autos = call("GET", "/api/automations")
hook = autos[0]
s, det = call("GET", f"/api/automations/{hook['id']}")
bad = urllib.request.Request(f"{BASE}/hooks/{hook['id']}", data=b'{"text":"hello"}', method="POST", headers={"content-type": "application/json", "x-karya-secret": "wrong"})
try:
    op.open(bad, timeout=10); hook_bad = 200
except urllib.error.HTTPError as e:
    hook_bad = e.code
good = urllib.request.Request(f"{BASE}/hooks/{hook['id']}", data=json.dumps(det.get("sample") or {}).encode(), method="POST", headers={"content-type": "application/json", "x-karya-secret": det["webhookSecret"]})
try:
    with op.open(good, timeout=10) as r: hook_good = r.status
except urllib.error.HTTPError as e:
    hook_good = e.code

s, ins = call("GET", "/api/insights")
s, me = call("GET", "/api/me")
failed = [r for r in results if not r.get("ok")]
summary = {"total": len(results), "passed": len(results) - len(failed), "failed": [r["id"] for r in failed],
           "rejections_tested": sorted(rejected_jobs), "webhook_wrong_secret": hook_bad, "webhook_right_secret": hook_good,
           "credits_left": me.get("credits"), "insights": ins}
os.makedirs(os.path.join(os.path.dirname(__file__), "out"), exist_ok=True)
json.dump({"summary": summary, "results": results}, open(os.path.join(os.path.dirname(__file__), "out", "automations-report.json"), "w"), indent=2, ensure_ascii=False)
print(json.dumps(summary, indent=2))
sys.exit(1 if failed or hook_bad == 200 or hook_good != 200 else 0)
