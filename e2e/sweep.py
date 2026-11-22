"""Browser sweep: every website page's links, and every app screen on desktop and phone, with the main action on each.
Fails on: page errors, unexpected 5xx, broken internal links, sideways scrolling, screens that never finish loading.
Usage: python3 e2e/sweep.py [base_url]   (server running with a fresh or existing DB)
"""
import json, os, re, sys, time, urllib.request
from html.parser import HTMLParser
from playwright.sync_api import sync_playwright, expect

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8787"
problems, checked = [], []


def note(ok, what, detail=""):
    checked.append(what)
    if not ok:
        problems.append(f"{what}: {detail}")
        print("FAIL", what, detail)


# ---------- 1. every internal link on the website resolves ----------
class Links(HTMLParser):
    def __init__(self):
        super().__init__(); self.hrefs = set()
    def handle_starttag(self, tag, attrs):
        for k, v in attrs:
            if k in ("href", "src") and v and v.startswith("/") and not v.startswith("//"):
                self.hrefs.add(v.split("#")[0])

pages = json.load(open("apps/site/dist/pages.json"))
paths = [p if isinstance(p, str) else p.get("path") for p in pages] if isinstance(pages, list) else list(pages)
seen, links = set(), set()
for pth in paths:
    with urllib.request.urlopen(BASE + pth, timeout=20) as r:
        html = r.read().decode("utf8", "replace")
    lp = Links(); lp.feed(html); links |= lp.hrefs
for href in sorted(links):
    if not href or href in seen or href.startswith("/app") or href.startswith("/api"):
        continue
    seen.add(href)
    try:
        code = urllib.request.urlopen(BASE + href, timeout=20).status
    except urllib.error.HTTPError as e:
        code = e.code
    note(code == 200, f"link {href}", code)
print(f"website: {len(paths)} pages, {len(seen)} distinct internal links checked")

# ---------- 2. the app, screen by screen ----------
with sync_playwright() as p:
    b = p.chromium.launch(**({"executable_path": "/usr/bin/google-chrome"} if os.path.exists("/usr/bin/google-chrome") else {}), args=["--no-sandbox"])
    for label, ctx_opts in [("desktop", {"viewport": {"width": 1440, "height": 900}}), ("phone", {"viewport": {"width": 390, "height": 844}, "is_mobile": True, "has_touch": True})]:
        ctx = b.new_context(**ctx_opts)
        pg = ctx.new_page()
        errs, bad = [], []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.on("response", lambda r: r.status >= 500 and bad.append(f"{r.status} {r.url}"))
        email = f"sweep-{label}-{int(time.time())}@test.in"
        pg.goto(BASE + "/signup")
        pg.get_by_label("Your name").fill("Sweep Tester"); pg.get_by_label("Business name").fill("Sweep Stores")
        pg.get_by_label("Email").fill(email); pg.get_by_label("Password", exact=True).fill("sweep-password-1")
        pg.get_by_role("button", name="Create account").click()
        pg.get_by_role("button", name=re.compile("Skip for now")).click()
        pg.wait_for_url("**/app**", timeout=15000); pg.wait_for_timeout(1500)
        api = pg.request

        def screen(path, must=None, action=None):
            pg.goto(BASE + path); pg.wait_for_load_state("networkidle")
            try:
                expect(pg.locator(".spinner")).to_have_count(0, timeout=8000)
                if must: expect(pg.locator("main h1, main h2").filter(has_text=must).first).to_be_visible(timeout=8000)
                if action: action()
                ok = True; why = ""
            except Exception as e:
                ok = False; why = str(e).split("\n")[0][:160]
            over = pg.evaluate("document.documentElement.scrollWidth - innerWidth")
            note(ok, f"{label} {path}", why)
            note(over <= 1, f"{label} {path} no sideways scroll", f"{over}px")

        def ask():
            pg.get_by_label("Question").fill("What are your payment terms?"); pg.get_by_role("button", name="Ask").click()
            expect(pg.locator("[aria-live=polite].sunk")).to_be_visible(timeout=8000)
        screen("/app", "Needs you", ask)

        def approve():
            pg.get_by_role("button", name=re.compile("^Approve")).first.click()
            expect(pg.locator(".toast").first).to_be_visible(timeout=8000)
        screen("/app/approvals", "Approvals", approve)
        screen("/app/automations", "Automations")

        def store():
            pg.get_by_label("Search automations").fill("tally"); pg.wait_for_timeout(600)
            expect(pg.locator(".acard").first).to_contain_text(re.compile("Payment Reminders|Invoice|Expense"))
        screen("/app/automations?tab=store", "Get paid on time", store)
        autos = api.get(BASE + "/api/automations").json()
        if autos:
            aid = autos[0]["id"]
            def run_test():
                pg.get_by_role("button", name="Run a test").click(); pg.wait_for_url("**/app/activity/*", timeout=10000)
                expect(pg.get_by_role("heading", name="What happened")).to_be_visible(timeout=10000)
            screen(f"/app/automations/{aid}", "How much should it do on its own?", run_test)
        screen("/app/activity", "Activity")
        runs = api.get(BASE + "/api/runs").json()
        if runs: screen(f"/app/activity/{runs[0]['id']}", "What happened")
        screen("/app/connections", "Connections")

        def brand_save():
            btn = pg.get_by_role("button", name=re.compile("^Save"))
            if btn.count(): btn.first.click(); expect(pg.locator(".toast").last).to_be_visible(timeout=8000)
        screen("/app/brand", "Brand", brand_save)

        def kb_add():
            t = pg.get_by_label(re.compile("Title", re.I))
            if t.count():
                t.first.fill("Payment terms")
                pg.get_by_label(re.compile("Text|Content|Paste", re.I)).first.fill("We accept UPI and bank transfer. Regular shops get 15 days credit.")
                pg.get_by_role("button", name=re.compile("Add|Save", re.I)).first.click()
                expect(pg.get_by_text("Payment terms").first).to_be_visible(timeout=8000)
        screen("/app/knowledge", "Knowledge", kb_add)
        screen("/app/insights", "Insights")

        def topup():
            b2 = pg.get_by_role("button", name=re.compile("credits|Top up|Buy", re.I))
            if b2.count(): b2.first.click(); pg.wait_for_timeout(800)
        screen("/app/billing", "Billing", topup)

        def apikey():
            b3 = pg.get_by_role("button", name=re.compile("Create.*key|New.*key", re.I))
            if b3.count(): b3.first.click(); pg.wait_for_timeout(800)
        screen("/app/settings", "Settings", apikey)
        if label == "phone": screen("/app/more", "More")
        screen("/app/nope", "")
        # sign out and back in
        pg.goto(BASE + "/app"); pg.get_by_role("button", name="Sign out").click(); pg.wait_for_timeout(1200)
        note("/app" not in pg.url or "/login" in pg.url, f"{label} sign out leaves the app", pg.url)
        pg.goto(BASE + "/app/approvals"); pg.wait_for_url("**/login**", timeout=8000)
        pg.get_by_label("Email").fill(email); pg.get_by_label("Password", exact=True).fill("sweep-password-1"); pg.get_by_role("button", name="Sign in").click()
        pg.wait_for_url("**/app/approvals", timeout=10000)
        note(True, f"{label} deep link survives sign-in")
        note(not errs, f"{label} no page errors", errs[:3])
        note(not bad, f"{label} no server errors", bad[:3])
        ctx.close()
    b.close()

print(f"\nchecked {len(checked)} things, {len(problems)} problems")
for x in problems: print(" -", x)
sys.exit(1 if problems else 0)
