"""
The fitting room on a phone-sized screen, with no wallet: the page makes no network reads (not even after a while or
after trying things on); the five garments of the allka store show their photo, name, price and a link to their store
page with the fitting room's tags; each color shows the store's photo of that color; trying on is counted once per
garment and only names the garment; a tap on the link is counted; Bambu is a locked tile next to the doll.

Needs: the site built and running (any network; no chain is read), Python with Playwright, and Google Chrome.
Without access to allka.com.ar the site shows the values kept in the catalog, which these checks also accept.
Run: python3 web/tests/fitting_walkthrough.py   (screenshots go to SHOTS, by default /tmp/allka-fitting-shots)
"""
import os
import sys
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright

SITE = os.environ.get("SITE", "http://127.0.0.1:3100")
SHOTS = os.environ.get("SHOTS", "/tmp/allka-fitting-shots")
os.makedirs(SHOTS, exist_ok=True)

# Stands in for Google's script: keeps what would be sent.
GTAG = """
window.__events = [];
Object.defineProperty(window, "gtag", { configurable: true, get() { return (...a) => window.__events.push(a); }, set() {} });
"""

failures = []
def check(label, ok, extra=""):
    print(("OK   " if ok else "FAIL ") + label + (f"  [{extra}]" if extra else ""))
    if not ok:
        failures.append(label)

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path="/usr/bin/google-chrome", headless=True,
                                args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
    phone = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True,
                                has_touch=True)
    phone.add_init_script(GTAG)
    page = phone.new_page()
    requests, errors = [], []
    page.on("request", lambda r: requests.append(r.url))
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: m.type == "error" and errors.append(m.text))

    page.goto(f"{SITE}/archivo", wait_until="networkidle")
    page.wait_for_timeout(12_000)  # longer than any refresh interval the page used to have (10 s)

    rpc = [u for u in requests if "/api/rpc" in u or ":8545" in u or "rpc" in (urlparse(u).hostname or "")]
    check("no network reads without a wallet", len(rpc) == 0, f"{len(rpc)} requests: {rpc[:3]}")

    check("store heading", page.get_by_role("heading", name="DE LA TIENDA").is_visible())
    check("store tag", page.get_by_text("ALLKA.COM.AR", exact=True).first.is_visible())
    links = page.locator("a.store-link")
    check("five store garments", links.count() == 5, str(links.count()))
    for i in range(links.count()):
        href = links.nth(i).get_attribute("href")
        url = urlparse(href)
        q = parse_qs(url.query)
        ok = (url.scheme == "https" and url.hostname == "allka.com.ar" and url.path.startswith("/productos/")
              and q.get("utm_source") == ["allka_archivo"] and q.get("utm_medium") == ["probador"]
              and links.nth(i).get_attribute("target") == "_blank" and "noopener" in links.nth(i).get_attribute("rel"))
        check(f"link {i} goes to the store with the tags", ok, href)

    cards = page.locator("article.hanger:has(a.store-link)")
    names = [cards.nth(i).locator("span.small").first.inner_text() for i in range(cards.count())]
    prices = [cards.nth(i).locator("strong").inner_text() for i in range(cards.count())]
    print("     cards:", list(zip(names, prices)))
    check("every card has a price in dollars", all(pr.startswith("US$ ") for pr in prices))
    imgs = page.locator("article.hanger .store-photo img")
    srcs = [imgs.nth(i).get_attribute("src") for i in range(imgs.count())]
    check("every card has a store photo, small copy", len(srcs) == 5 and all(
        s.startswith("https://acdn-us.mitiendanube.com/stores/005/636/186/products/") and "-480-0." in s for s in srcs), str(srcs[:1]))

    # The page at the top, then the store section, as the phone shows them.
    page.screenshot(path=f"{SHOTS}/probador-1-arriba.png")
    page.get_by_role("heading", name="DE LA TIENDA").scroll_into_view_if_needed()
    page.wait_for_timeout(1500)
    page.screenshot(path=f"{SHOTS}/probador-2-tienda.png")

    # Try on the BRB short in blue.
    short = cards.filter(has_text="SHORT").filter(has_text="BRB").first
    short.get_by_role("button", name="Azul").click()
    page.wait_for_timeout(600)
    check("the short is on after a color", short.get_by_role("button", name="SACAR").is_visible())
    check("the card photo follows the color", "azul" in short.locator("img").get_attribute("src"),
          short.locator("img").get_attribute("src"))
    for name, word in [("Negro", "fotos-web-06"), ("Rojo", "fotos-web-04"), ("Azul", "azul")]:
        short.get_by_role("button", name=name).click()
        page.wait_for_timeout(300)
        check(f"short {name} shows its photo", word in short.locator("img").get_attribute("src"))
    brb_tee = cards.filter(has_text="REMERA").filter(has_text="BRB").first
    check("BRB tee shows the black one before trying", "fotos-web-03" in brb_tee.locator("img").get_attribute("src"))
    for name, word in [("Rojo", "fotos-web-01"), ("Azul", "azul"), ("Negro", "fotos-web-03")]:
        brb_tee.get_by_role("button", name=name).click()
        page.wait_for_timeout(300)
        check(f"BRB tee {name} shows its photo", word in brb_tee.locator("img").get_attribute("src"))
    tee = cards.filter(has_text="MYDAWG").filter(has_text="REMERA").first
    tee.get_by_role("button", name="PROBAR").click()
    page.wait_for_timeout(600)
    check("the MYDAWG tee is on", tee.get_by_role("button", name="SACAR").is_visible())
    saved = page.evaluate("Object.entries(localStorage).filter(([k]) => k.includes('outfit')).map(([k, v]) => v)")
    check("the look is kept on the phone", any("store-brb-short" in v and "store-mydawg-remera" in v for v in saved), str(saved))

    # Clicks on the store link: stop the new tab from opening the real store.
    phone.route("https://allka.com.ar/**", lambda route: route.fulfill(status=200, body="store"))
    with phone.expect_page() as opened:
        short.locator("a.store-link").click()
    opened.value.close()

    events = page.evaluate("window.__events.filter(a => a[0] === 'event').map(a => [a[1], a[2]])")
    print("     events:", events)
    tries = [e for e in events if e[0] == "try_on"]
    check("three try-ons counted once each, from the store",
          len(tries) == 3 and all(e[1].get("origin") == "store" for e in tries)
          and [e[1].get("piece") for e in tries] == ["store-brb-short", "store-brb-remera", "store-mydawg-remera"], str(tries))
    clicks = [e for e in events if e[0] == "store_click"]
    check("one click to the store counted", clicks == [["store_click", {"piece": "store-brb-short"}]], str(clicks))
    leak = [e for e in events if any(isinstance(v, str) and v.startswith("0x") for v in e[1].values())]
    check("no wallet in any event", not leak, str(leak))

    # The doll wearing them, and the Bambu tile next to it.
    page.locator(".avatar-stage").scroll_into_view_if_needed()
    page.wait_for_timeout(2500)
    page.screenshot(path=f"{SHOTS}/probador-3-puesto.png")
    bambu = page.locator(".character.locked")
    check("Bambu is a locked tile", bambu.count() == 1 and "COMING SOON" in bambu.inner_text()
          and bambu.get_attribute("aria-label") == "BAMBU · COMING SOON", bambu.inner_text() if bambu.count() else "")
    check("Bambu cannot be chosen", bambu.evaluate("e => e.tagName !== 'BUTTON' && e.tabIndex < 0 && !e.querySelector('button, a, [tabindex]')"))
    doll = page.locator(".character[aria-pressed='true']")
    check("the doll is the chosen character", doll.count() == 1)

    # The Archive section still links to its pieces.
    page.get_by_role("heading", name="DEL ARCHIVO").scroll_into_view_if_needed()
    page.wait_for_timeout(800)
    page.screenshot(path=f"{SHOTS}/probador-4-archivo.png")
    check("Archive pieces link to their page", page.locator("a[href^='/prenda/']").count() > 0)

    rpc = [u for u in requests if "/api/rpc" in u or ":8545" in u or "rpc" in (urlparse(u).hostname or "")]
    check("still no network reads after trying things on", len(rpc) == 0, str(len(rpc)))
    width = page.evaluate("document.documentElement.scrollWidth")
    check("nothing wider than the phone", width <= 390, str(width))
    real_errors = [e for e in errors if "acdn-us.mitiendanube.com" not in e and "ERR_" not in e]
    check("no page errors", not real_errors, str(real_errors[:3]))
    print("     other console lines:", errors[:4])
    browser.close()

print("\n" + ("ALL OK" if not failures else f"{len(failures)} FAILED: {failures}"))
sys.exit(1 if failures else 0)
