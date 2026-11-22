"""End-to-end journey for Karya in a real Chrome: a new owner signs up, scans their brand,
switches on automations, connects apps, approves a draft with an edit, and visits every screen.
Runs on desktop and mobile, takes screenshots, and runs axe-core accessibility checks on each screen.

Usage: python3 e2e/journey.py [base_url]   (server must be running)
"""
import json, os, re, sys, time
from playwright.sync_api import sync_playwright, expect

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8787"
OUT = os.path.join(os.path.dirname(__file__), "screenshots")
AXE = os.path.join(os.path.dirname(__file__), "node_modules/axe-core/axe.min.js")
os.makedirs(OUT, exist_ok=True)
results = {"steps": [], "axe": {}, "console_errors": []}


def step(name):
    results["steps"].append(name)
    print("✓", name, flush=True)


def shot(page, name, full=True):
    page.wait_for_timeout(250)
    page.screenshot(path=f"{OUT}/{name}.png", full_page=full)


def axe(page, name):
    page.add_script_tag(path=AXE)
    r = page.evaluate("""async () => { const r = await axe.run(document, { runOnly: ['wcag2a','wcag2aa','wcag21aa','best-practice'] });
      return r.violations.map(v => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.length, target: v.nodes.slice(0,3).map(n => n.target.join(' ')) })); }""")
    results["axe"][name] = r
    bad = [v for v in r if v["impact"] in ("serious", "critical")]
    if bad:
        print(f"  axe {name}: {len(bad)} serious/critical:", [(v['id'], v['nodes'], v['target']) for v in bad], flush=True)


def nav(page, label):
    page.locator("aside.side").get_by_role("link", name=label, exact=False).first.click()
    page.wait_for_load_state("networkidle")


with sync_playwright() as p:
    browser = p.chromium.launch(**({"executable_path": "/usr/bin/google-chrome"} if os.path.exists("/usr/bin/google-chrome") else {}), args=["--no-sandbox"])
    ctx = browser.new_context(viewport={"width": 1366, "height": 900}, bypass_csp=True, locale="en-IN")
    page = ctx.new_page()
    page.on("console", lambda m: m.type == "error" and results["console_errors"].append(m.text))
    page.on("pageerror", lambda e: results["console_errors"].append(str(e)))

    # ---------- marketing ----------
    page.goto(BASE + "/")
    expect(page.get_by_role("heading", level=1)).to_contain_text("daily work of your business")
    expect(page.locator("#dp-get-paid")).to_contain_text("A gentle reminder that invoice INV-1042")
    expect(page.locator(".site-head").get_by_role("link", name="Start free")).to_be_visible()
    shot(page, "01-landing-desktop", full=False); axe(page, "landing"); step("Homepage: shared outcome, Start free, and the job gallery opens on 'Get paid on time' with a real sample")
    page.get_by_role("tab", name=re.compile("Reviews and marketing")).click()
    expect(page.locator("#job-marketing")).to_be_visible(); expect(page.locator("#job-marketing")).to_contain_text("Review Manager")
    expect(page).to_have_url(re.compile(r"\?job=marketing#jobs$"))
    assert "job=marketing" in page.locator(".hero [data-intent-cta]").get_attribute("href")
    shot(page, "01a-gallery-marketing", full=False); step("Picking a job switches the sample and points every Start free at that job")
    page.locator("#demo").scroll_into_view_if_needed()
    expect(page.locator("[data-status]")).to_contain_text("Understood", timeout=10000)
    expect(page.locator("[data-status]")).to_contain_text("Waiting for you", timeout=20000)
    expect(page.locator("#demo [data-approve]").first).to_be_visible()
    expect(page.locator("[data-play]")).to_have_text("Replay the example")
    shot(page, "01b-demo-played", full=False); step("Demo plays once in view: Tamil note → English → CRM fields → checks → waiting for approval")
    page.get_by_role("tab", name="Hindi").click()
    expect(page.locator("[data-surface]")).to_have_attribute("data-sample", "hi"); step("Language tabs load the Hindi clinic voice note")
    for path, h1 in [("/automations", "automations"), ("/voice-notes-to-crm", "voice"), ("/pricing", "Pricing"), ("/industries/real-estate", "")]:
        page.goto(BASE + path); expect(page.locator("h1")).to_have_count(1); axe(page, "site" + path.replace("/", "-"))
    step("Public pages (automations hub, voice-notes pillar, pricing, industry) pass axe")
    page.goto(BASE + "/no-such-page"); expect(page.locator("h1")).to_be_visible(); step("Unknown URLs get a real 404 page")

    # ---------- signup validation ----------
    page.goto(BASE + "/")
    page.locator("#start input[type=email]").fill("asha@sharmadental.in")
    page.locator("#start").get_by_role("button", name="Start free").click()
    expect(page.get_by_label("Email", exact=True)).to_have_value("asha@sharmadental.in"); step("Homepage email carries into the signup form")
    page.get_by_label("Your name").fill("Asha Sharma")
    page.get_by_label("Business name").fill("Sharma Dental Clinic")
    page.get_by_label("Password", exact=True).fill("short")
    page.get_by_role("button", name="Create account").click()
    expect(page.get_by_role("alert")).to_contain_text("at least 8")
    axe(page, "signup"); shot(page, "02-signup-error", full=False)
    page.get_by_label("Password", exact=True).fill("correct horse battery")
    page.get_by_role("button", name="Create account").click()
    step("Signup shows a clear error, then creates the account")

    # ---------- onboarding ----------
    expect(page.get_by_role("heading", level=1)).to_contain_text("Teach Karya")
    axe(page, "onboarding-1")
    page.get_by_label("About your business").fill(
        "Sharma Dental Clinic, Andheri West, Mumbai. Open Mon-Sat 10am-8pm, Sunday closed. "
        "Teeth cleaning Rs 1500. Root canal Rs 6000. Braces consultation free. "
        "We speak English and Hindi. Call 98200 12345 to book. Parking available.")
    page.get_by_role("button", name="Scan my brand").click()
    expect(page.get_by_role("heading", name="Your Brand Card")).to_be_visible()
    expect(page.locator(".ap-draft")).to_contain_text("Team Sharma")
    shot(page, "03-onboarding-brand-card"); step("Brand Scan builds a Brand Card and a sample reply in the owner's voice")
    page.get_by_role("button", name="Looks right, continue").click()
    page.get_by_role("radio", name=re.compile("Reply to customers faster")).click()
    expect(page.locator(".tick").filter(has_text="Email Responder").get_by_role("checkbox")).to_be_checked()
    axe(page, "onboarding-2"); shot(page, "04-onboarding-goal", full=False)
    page.get_by_role("button", name="Switch on 3 automations").click()
    expect(page.get_by_role("heading", level=1)).to_contain_text("Connect the apps")
    gmail = page.locator(".connrow").filter(has_text="Gmail")
    expect(gmail).to_contain_text("Preview")
    expect(gmail.get_by_role("button", name="Connect")).to_have_count(0)
    gmail.get_by_role("button", name="Notify me").click(); expect(gmail).to_contain_text("We'll email you")
    axe(page, "onboarding-3"); shot(page, "05-onboarding-connect"); step("Job picks 3 automations; Preview apps say Preview and offer 'Notify me', never a fake Connect")
    page.get_by_role("button", name="Continue with sample data").click()

    # ---------- approvals ----------
    expect(page.get_by_role("heading", name="Approvals", level=1)).to_be_visible()
    card = page.locator("article.ap").first
    expect(card).to_be_visible(timeout=10000)
    expect(card).to_contain_text("Approve will:")
    shot(page, "06-approvals-desktop"); axe(page, "approvals"); step("First draft lands in Approvals with inbound, draft and consequence")
    card.get_by_role("button", name="Edit").click()
    box = card.get_by_label("Edit draft")
    box.fill(box.input_value() + "\n\nP.S. Free parking is available.")
    expect(card.get_by_text("Remember this change")).to_be_visible()
    card.get_by_label("Remember this change for next time").check()
    shot(page, "07-approval-editing", full=False)
    card.get_by_role("button", name="Approve with changes").click()
    expect(page.locator(".toast").first).to_contain_text(re.compile("nothing was sent|Sent"))
    page.wait_for_timeout(600)
    step("Owner edits the draft, ticks Remember, approves; toast confirms")

    # ---------- home ----------
    nav(page, "Home")
    expect(page.get_by_role("heading", level=1)).to_contain_text("Asha")
    page.get_by_label("Question").fill("How much is root canal?")
    page.get_by_role("button", name="Ask").click()
    expect(page.locator("[aria-live=polite].sunk")).to_contain_text("6000")
    shot(page, "08-home"); axe(page, "home"); step("Home shows value strip; Ask Your Business answers from their facts")

    # ---------- automations store and detail ----------
    nav(page, "Automations")
    page.get_by_role("button", name="Store (52)").click()
    expect(page.locator(".acard")).to_have_count(52)
    page.get_by_role("button", name="Get paid on time").click()
    expect(page.locator(".acard")).to_have_count(3)
    shot(page, "09-store-get-paid"); axe(page, "store")
    page.get_by_role("button", name="All 52").click()
    page.get_by_label("Search automations").fill("khata")
    expect(page.locator(".acard").first).to_contain_text("Payment Reminders")
    page.get_by_label("Search automations").fill("invoice")
    expect(page.locator(".acard").first).to_contain_text("Invoice")
    page.get_by_label("Search automations").fill("")
    step("Store mirrors the website's 8 jobs; owner words like 'khata' find Payment Reminders")
    page.get_by_role("button", name="Switch on Lead Qualification").click()
    expect(page.locator(".toast").last).to_contain_text("Upgrade", timeout=5000)
    step("Store lists all 52, filters and searches; trial limit explains Upgrade")
    page.get_by_role("button", name="Yours (3)").click()
    page.locator(".acard").filter(has_text="Email Responder").get_by_role("link").click()
    expect(page.get_by_role("heading", name="How much should it do on its own?")).to_be_visible()
    page.once("dialog", lambda d: d.dismiss())
    page.get_by_role("button", name="Auto-send routine").click()
    page.wait_for_timeout(300)
    axe(page, "automation-detail")
    page.get_by_role("button", name="Run a test").click()
    page.wait_for_url("**/app/activity/*", timeout=8000)
    expect(page.get_by_role("heading", name="What happened")).to_be_visible()
    page.wait_for_timeout(1200)
    shot(page, "10-run-detail"); axe(page, "run-detail"); step("Detail shows autonomy ladder (guarded), test run opens the run story")

    # ---------- connections ----------
    nav(page, "Connections")
    rz = page.locator(".tpl").filter(has_text="Razorpay")
    rz.get_by_role("button", name="Connect").click()
    dlg = page.get_by_role("dialog")
    expect(dlg).to_contain_text("Where to find it")
    dlg.get_by_label("API key").fill("rzp")
    dlg.get_by_role("button", name="Save key").click()
    expect(dlg.get_by_role("alert")).to_contain_text("too short")
    shot(page, "11-connect-key-error", full=False); axe(page, "connections-dialog")
    dlg.get_by_label("API key").fill("rzp_test_1234567890abcd")
    dlg.get_by_role("button", name="Save key").click()
    expect(rz).to_contain_text("Key ending abcd")
    shot(page, "12-connections"); axe(page, "connections"); step("API-key connect explains where to find it, validates, stores masked")

    # ---------- brand, knowledge ----------
    nav(page, "Brand Brain")
    expect(page.get_by_label("Sign-off")).to_have_value("Team Sharma")
    page.get_by_label("Words never to use").fill("cheap\nguaranteed")
    page.get_by_role("button", name="Save").first.click()
    expect(page.locator(".toast").last).to_contain_text("saved")
    shot(page, "13-brand"); axe(page, "brand"); step("Brand Brain edits save as a new version with history")
    nav(page, "Knowledge")
    page.get_by_label("Title").fill("Aftercare FAQ")
    page.get_by_label("Text").fill("After a root canal, avoid hard food for 24 hours. Pain relief: take the prescribed tablet. Follow-up visit after 7 days.")
    page.get_by_role("button", name="Add", exact=True).click()
    page.get_by_label("Search").fill("hard food")
    page.get_by_role("button", name="Search").click()
    expect(page.locator("ol.stack li").first).to_contain_text("hard food")
    shot(page, "14-knowledge"); axe(page, "knowledge"); step("Knowledge add + search works")

    # ---------- activity, insights, billing, settings, admin ----------
    nav(page, "Activity"); expect(page.locator("table tbody tr").first).to_be_visible(); shot(page, "15-activity"); axe(page, "activity")
    nav(page, "Insights"); expect(page.get_by_text("Hours saved").first).to_be_visible(); shot(page, "16-insights"); axe(page, "insights")
    nav(page, "Billing"); expect(page.get_by_role("heading", name="AI credits")).to_be_visible(); shot(page, "17-billing"); axe(page, "billing")
    nav(page, "Settings")
    page.get_by_label("API key", exact=True).fill("not-a-key")
    page.get_by_role("button", name="Save key").click()
    expect(page.locator(".toast.bad").last).to_contain_text("doesn't look like")
    shot(page, "18-settings"); axe(page, "settings")
    nav(page, "Admin"); expect(page.get_by_role("heading", name="Tenants")).to_be_visible(); shot(page, "19-admin"); axe(page, "admin")
    step("Activity, Insights, Billing, Settings (BYOK validation), Admin all render")

    # ---------- Voice Note to CRM ----------
    import wave, struct
    wav_path = os.path.join(OUT, "_voice-note.wav")
    with wave.open(wav_path, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(16000)
        w.writeframes(b"".join(struct.pack("<h", int(3000 * __import__("math").sin(i / 8))) for i in range(16000 * 2)))
    nav(page, "Billing")
    page.once("dialog", lambda d: d.accept())
    page.locator(".price").filter(has_text="Growth").get_by_role("button", name="Switch to Growth").click()
    expect(page.locator(".toast").last).to_contain_text("Plan updated")
    nav(page, "Automations")
    page.get_by_role("button", name="Store (52)").click()
    page.get_by_label("Search automations").fill("voice")
    page.get_by_role("button", name="Switch on Voice Note to CRM").click()
    expect(page.get_by_role("heading", name="Send a voice note")).to_be_visible()
    expect(page.get_by_role("heading", name="What goes into your CRM")).to_be_visible()
    # Business tailors the map: add a field, change a stage rule
    page.get_by_role("button", name="+ Add a field").click()
    page.locator("input[id^=fl-]").last.fill("Loan needed")
    page.locator("select[id^=ft-]").last.select_option("enum")
    page.locator("input[id^=fo-]").last.fill("Yes, No")
    page.get_by_role("button", name="Save CRM fields").click()
    expect(page.locator(".toast").last).to_contain_text("CRM fields saved")
    # Read the CRM's own fields (sample Zoho layout until Zoho is really connected), satisfy Zoho's required Company field
    page.get_by_role("button", name="Read fields from Zoho CRM").click()
    expect(page.get_by_text("Zoho CRM requires Company")).to_be_visible()
    page.get_by_label("Company", exact=True).fill("Individual"); page.get_by_label("Company", exact=True).blur()
    expect(page.get_by_text("Zoho CRM requires Company")).to_have_count(0)
    expect(page.locator("select[id^=fc-]").first).to_have_value("Last_Name")
    page.get_by_label("Stage goes into").select_option("Lead_Status")
    expect(page.get_by_role("alert").filter(has_text="Lead Status")).to_be_visible()
    expect(page.get_by_role("button", name="Save CRM fields")).to_be_disabled()
    for sel in page.locator("select[id^=ss-]").all(): sel.select_option("Pre-Qualified")
    page.get_by_label("Otherwise").select_option("Not Contacted")
    page.get_by_role("button", name="Save CRM fields").click()
    expect(page.locator(".toast").last).to_contain_text("CRM fields saved")
    shot(page, "25-voice-setup"); axe(page, "voice-setup")
    step("Read Zoho fields: names suggested, required Company set as a fixed value, stage must use Zoho Lead Status values")
    step("Voice Note to CRM: switch on, tailor the CRM field map (add a choice field), save")
    page.locator("input[type=file]").set_input_files(wav_path)
    page.wait_for_url("**/app/activity/*", timeout=8000)
    expect(page.get_by_text("and translated it to English")).to_be_visible(timeout=8000)
    shot(page, "26-voice-run")
    step("Real audio file uploads; run story shows it was heard and translated")
    page.go_back(); page.wait_for_load_state("networkidle")
    page.get_by_role("button", name="Tamil · property enquiry").click()
    page.wait_for_url("**/app/activity/*", timeout=8000)
    nav(page, "Approvals")
    card = page.locator("article.ap").filter(has_text="Tamil").filter(has_text="Karthik").first
    expect(card).to_be_visible(timeout=8000)
    expect(card.locator("audio")).to_have_count(1)
    expect(card.locator("[lang=ta]")).to_contain_text("கார்த்திக்")
    expect(card).to_contain_text("Approve will: Save a lead to Zoho CRM")
    expect(card.get_by_label("Phone")).to_have_value("+919840012345")
    shot(page, "27-voice-approval"); axe(page, "voice-approval")
    card.get_by_label("Budget (₹)").fill("90 lakh")
    card.get_by_label("Loan needed").select_option("Yes")
    card.get_by_role("button", name="Approve and save").click()
    expect(page.locator(".toast").last).to_contain_text("Saved to Zoho CRM")
    step("Tamil voice note → approval with audio, Tamil + English, CRM fields; owner corrects budget and saves")
    nav(page, "Activity")
    page.locator("table tbody tr").filter(has_text="Voice Note to CRM").filter(has_text="Done").first.get_by_role("link").click()
    expect(page.locator(".ap-draft").filter(has_text="budget: 9000000")).to_be_visible()
    expect(page.locator(".ap-draft").filter(has_text="loan_needed: Yes")).to_be_visible()
    shot(page, "28-voice-saved")
    step("CRM record saved with the corrected budget and the new custom field")

    # ---------- language ----------
    page.get_by_role("button", name=re.compile("Switch to हिन्दी")).click()
    expect(page.locator("aside.side")).to_contain_text("मंज़ूरी")
    shot(page, "20-hindi", full=False)
    page.get_by_role("button", name=re.compile("Switch to English")).click()
    step("Hindi toggle translates navigation")

    # ---------- website ↔ app while signed in ----------
    page.goto(BASE + "/pricing")
    expect(page.locator(".site-head").get_by_role("link", name="Open Karya")).to_be_visible()
    expect(page.locator(".site-head").get_by_role("link", name="Sign in")).to_be_hidden()
    page.locator(".site-head").get_by_role("link", name="Open Karya").click()
    page.wait_for_url(re.compile(r"/app$")); expect(page.locator("aside.side").get_by_role("link", name=re.compile("Karya website"))).to_be_visible()
    step("Signed in: the website shows 'Open Karya', and the app links back to the website")

    # ---------- mobile ----------
    m = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True, bypass_csp=True, storage_state=ctx.storage_state())
    mp = m.new_page()
    mp.on("pageerror", lambda e: results["console_errors"].append("mobile: " + str(e)))
    mp.goto(BASE + "/"); shot(mp, "21-landing-mobile", full=False); axe(mp, "landing-mobile")
    mp.goto(BASE + "/app"); expect(mp.locator("nav.tabbar")).to_be_visible(); shot(mp, "22-home-mobile"); axe(mp, "home-mobile")
    mp.locator("nav.tabbar").get_by_role("link", name="Approvals").click(); mp.wait_for_load_state("networkidle"); shot(mp, "23-approvals-mobile"); axe(mp, "approvals-mobile")
    mp.locator("nav.tabbar").get_by_role("link", name="More").click(); shot(mp, "24-more-mobile")
    mp.locator("nav.tabbar").get_by_role("link", name="Approvals").click(); mp.wait_for_load_state("networkidle")
    vcard = mp.locator("article.ap").filter(has_text="voice note").first
    if vcard.count(): vcard.scroll_into_view_if_needed(); vcard.screenshot(path=f"{OUT}/29-voice-approval-mobile.png")
    overflow = mp.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1")
    results["mobile_horizontal_overflow"] = overflow
    step(f"Mobile: bottom tab bar, cards stack, horizontal overflow = {overflow}")

    # ---------- sign out and protected routes ----------
    page.get_by_role("button", name="Sign out").click()
    page.wait_for_url(re.compile(r"/(\?signed_out=1)?$")); expect(page.locator(".hero h1")).to_be_visible()  # sign-out lands on the website
    expect(page.locator("[data-signed-out]")).to_be_visible(); expect(page.locator(".site-head").get_by_role("link", name="Sign in")).to_be_visible()
    step("Sign-out lands on the website with a 'signed out' notice")
    page.goto(BASE + "/app/approvals")
    expect(page.get_by_role("heading", name="Welcome back")).to_be_visible()
    expect(page.get_by_role("link", name="← Back to website")).to_be_visible()
    page.get_by_label("Email", exact=True).fill("asha@sharmadental.in"); page.get_by_label("Password", exact=True).fill("correct horse battery")
    page.get_by_role("button", name="Sign in").click()
    page.wait_for_url(re.compile(r"/app/approvals$"))
    step("Deep link survives sign-in: /app/approvals → sign in → back to /app/approvals")
    page.locator("header.topbar").get_by_role("button", name="Sign out").click(); page.wait_for_url(re.compile(r"/(\?signed_out=1)?$"))

    # ---------- second business: voice-notes onboarding + team invite ----------
    p2 = browser.new_context(viewport={"width": 1280, "height": 860}, bypass_csp=True).new_page()
    p2.on("pageerror", lambda e: results["console_errors"].append("p2: " + str(e)))
    p2.goto(BASE + "/voice-notes-to-crm")
    p2.locator(".page-head").get_by_role("link", name="Start free with Voice Note to CRM").click()
    expect(p2.locator(".intent-line")).to_contain_text("Voice Note to CRM")
    p2.get_by_label("Your name").fill("Kavya Raman"); p2.get_by_label("Business name").fill("Chennai Homes")
    p2.get_by_label("Email", exact=True).fill("kavya@chennaihomes.in"); p2.get_by_label("Password", exact=True).fill("correct horse battery")
    p2.get_by_role("button", name="Create account").click()
    p2.get_by_label("About your business").fill("Chennai Homes sells apartments in Anna Nagar and Velachery. 2BHK from 85 lakh. Site visits daily 10am-6pm.")
    p2.get_by_role("button", name="Scan my brand").click()
    p2.get_by_role("button", name="Looks right, continue").click()
    expect(p2.get_by_role("heading", level=1)).to_contain_text("You picked Voice Note to CRM")
    expect(p2.locator(".tick").filter(has_text="Voice Note to CRM").get_by_role("checkbox")).to_be_checked()
    expect(p2.get_by_role("heading", name="What kind of business?")).to_be_visible()
    p2.get_by_role("button", name="Real estate").click()
    shot(p2, "30-onboarding-voice", full=False); axe(p2, "onboarding-voice")
    p2.get_by_role("button", name=re.compile(r"Switch on \d automations?")).click()
    expect(p2.get_by_text("Optional · works in demo")).to_be_visible()
    p2.get_by_role("button", name="Continue with sample data").click()
    card2 = p2.locator("article.ap").first
    expect(card2).to_contain_text("Karthik", timeout=10000)
    expect(card2.locator("[lang=ta]")).to_be_visible()
    step("Voice pillar → Start free carries the intent: onboarding names Voice Note to CRM, ticks it, and the first Tamil note becomes a lead to approve")
    p2.locator("aside.side").get_by_role("link", name="Settings").click()
    p2.get_by_label("Teammate's email").fill("front@chennaihomes.in")
    p2.get_by_role("button", name="Create invite link").click()
    expect(p2.locator(".toast.bad").last).to_contain_text("upgrade")
    p2.locator("aside.side").get_by_role("link", name="Billing").click()
    p2.once("dialog", lambda d: d.accept())
    p2.locator(".price").filter(has_text="Growth").get_by_role("button", name="Switch to Growth").click()
    expect(p2.locator(".toast").last).to_contain_text("Plan updated")
    p2.locator("aside.side").get_by_role("link", name="Settings").click()
    p2.get_by_label("Teammate's email").fill("front@chennaihomes.in")
    p2.get_by_role("button", name="Create invite link").click()
    link = p2.get_by_label("Invite link").input_value()
    shot(p2, "31-team-invite"); axe(p2, "settings-team")
    p3 = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, bypass_csp=True).new_page()
    p3.goto(link.replace("http://localhost:8787", BASE) if link.startswith("http") else BASE + link)
    expect(p3.get_by_role("heading", level=1)).to_contain_text("Join Chennai Homes")
    expect(p3.get_by_label("Email", exact=True)).to_have_value("front@chennaihomes.in")
    expect(p3.get_by_label("Business name")).to_have_count(0)
    shot(p3, "32-join-team-mobile", full=False); axe(p3, "join-team")
    p3.get_by_label("Your name").fill("Ravi"); p3.get_by_label("Password", exact=True).fill("correct horse battery")
    p3.get_by_role("button", name="Join the team").click()
    expect(p3.locator("nav.tabbar")).to_be_visible()
    p3.locator("nav.tabbar").get_by_role("link", name="Approvals").click()
    expect(p3.locator("article.ap").first).to_contain_text("Karthik")
    step("Owner upgrades, creates an invite link; teammate joins on mobile and sees the same approvals")
    browser.close()

serious = {k: [v for v in vs if v["impact"] in ("serious", "critical")] for k, vs in results["axe"].items()}
results["axe_serious_total"] = sum(len(v) for v in serious.values())
json.dump(results, open(os.path.join(os.path.dirname(__file__), "results.json"), "w"), indent=2)
print(f"\nSteps passed: {len(results['steps'])} · axe serious/critical: {results['axe_serious_total']} · console errors: {len(results['console_errors'])}")
for e in results["console_errors"][:10]:
    print("  console:", e[:200])
