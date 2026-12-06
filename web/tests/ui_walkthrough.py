"""
Clicks through the site like a buyer on a phone-sized screen, with a stand-in wallet wired to a local Hardhat node:
connect, get test money, approve, cancel a purchase from the wallet, buy, open Mi archivo, wear the piece, set a nick,
reload.

Needs: the local chain and test drop from web/README.md (with the drop already open: move the chain's time 15 minutes
ahead), the site built for it (with NEXT_PUBLIC_LOCAL_EXPLORER=https://explorer.invalid, to see how it links to the
explorer) and running on port 3100, Python with Playwright, and Google Chrome.
Run: python3 web/tests/ui_walkthrough.py   (screenshots go to SHOTS, by default /tmp/allka-shots)

The site only measures visits where it is public. Built as usual, this run also checks that it asks Google for
nothing. Built and started with ALLKA_ANALYTICS=on, run it with ANALYTICS=1: Google's script is replaced by an empty
stand-in, and the run checks what the site hands to it (the steps of the journey, and never the wallet, the nick or
an operation's hash), the notice, "NO MEDIR" and the browser's Global Privacy Control signal.
"""
import os
import sys
from playwright.sync_api import sync_playwright, expect

SITE = os.environ.get("SITE", "http://127.0.0.1:3100")
ACCOUNT = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8"  # Hardhat's public test account #1
SHOTS = os.environ.get("SHOTS", "/tmp/allka-shots")
CHROME = os.environ.get("CHROME", "/usr/bin/google-chrome")
ANALYTICS = os.environ.get("ANALYTICS") == "1"
os.makedirs(SHOTS, exist_ok=True)

# Everything pushed to the queue Google's script reads is copied out of the page, across reloads.
MEASURE_TAP = """
(() => {
  const queue = [];
  const push = queue.push.bind(queue);
  queue.push = function () {
    for (const entry of arguments) {
      try { window.__measured(JSON.stringify(Array.from(entry))); } catch (e) {}
    }
    return push.apply(null, arguments);
  };
  window.dataLayer = queue;
})();
"""

def stand_in_for_google(context, asked):
    """No request reaches Google: its script is an empty stand-in, and every attempt is written down."""
    context.on("request", lambda request: "google" in request.url and asked.append(request.url))
    context.route("**/*googletagmanager.com/**", lambda route: route.fulfill(
        status=200, content_type="application/javascript", body="/* stand-in for Google's script */"))
    context.route("**/*google-analytics.com/**", lambda route: route.fulfill(status=204, body=""))

# Whatever a pretend phone forgets to stand in for, the browser itself cannot find Google.
NO_GOOGLE = "--host-resolver-rules=" + ", ".join(
    f"MAP {host} ~NOTFOUND" for host in ("*.googletagmanager.com", "*.google-analytics.com", "*.doubleclick.net", "*.google.com"))

WALLET = """
(() => {
  const account = "%s";
  const node = "http://127.0.0.1:8545";
  const listeners = {};
  let id = 0;
  async function forward(method, params) {
    const response = await fetch(node, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params: params || [] }) });
    const body = await response.json();
    if (body.error) { const e = new Error(body.error.message); e.code = body.error.code; e.data = body.error.data; throw e; }
    return body.result;
  }
  window.ethereum = {
    isMetaMask: true,
    async request({ method, params }) {
      window.__walletCalls = (window.__walletCalls || []).concat(method);
      if (method === "eth_requestAccounts" || method === "eth_accounts") return [account];
      if (method === "eth_chainId") return "0x7a69";
      if (method === "wallet_switchEthereumChain" || method === "wallet_addEthereumChain") return null;
      if (method === "wallet_requestPermissions" || method === "wallet_getPermissions") return [{ parentCapability: "eth_accounts" }];
      if (method === "wallet_revokePermissions") return null;
      if (method === "eth_sendTransaction" && window.__cancelNextSend) {
        // What a wallet does when its owner cancels an operation that is still pending: another operation with the
        // same number and a higher fee, a transfer of nothing to oneself, goes out and takes its place. The site
        // was already given the hash of the first one. The node stops including operations on its own meanwhile.
        window.__cancelNextSend = false;
        await forward("evm_setAutomine", [false]);
        const nonce = await forward("eth_getTransactionCount", [account, "pending"]);
        const hash = await forward("eth_sendTransaction",
          [{ from: account, to: params[0].to, data: params[0].data, nonce, gas: "0x7a120", gasPrice: "0x77359400" }]);
        setTimeout(async () => {
          await forward("eth_sendTransaction",
            [{ from: account, to: account, value: "0x0", nonce, gas: "0x5208", gasPrice: "0xee6b2800" }]);
          await forward("evm_mine", []);
          await forward("evm_setAutomine", [true]);
        }, 6000);
        return hash;
      }
      return forward(method, params);
    },
    on(event, fn) { (listeners[event] = listeners[event] || []).push(fn); },
    removeListener(event, fn) { listeners[event] = (listeners[event] || []).filter((f) => f !== fn); },
  };
})();
""" % ACCOUNT

def opened_address(context, tap):
    """Taps something that opens a new tab and gives back the address that tab went to."""
    with context.expect_page() as opened:
        tap()
    tab = opened.value
    try:
        tab.wait_for_url("https://explorer.invalid/**", timeout=10000)
    except Exception:
        pass
    address = tab.url
    tab.close()
    return address

failures = []
def check(label, ok):
    print(("OK   " if ok else "FAIL ") + label)
    if not ok:
        failures.append(label)

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=CHROME, headless=True,
                                args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", NO_GOOGLE])
    phone = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    phone.add_init_script(WALLET)
    asked_google = []
    measured = []
    stand_in_for_google(phone, asked_google)
    phone.expose_binding("__measured", lambda source, payload: measured.append(payload))
    phone.add_init_script(MEASURE_TAP)
    phone.route("**/*explorer.invalid/**", lambda route: route.fulfill(status=200, content_type="text/html", body="explorer"))
    # The local chain was moved 15 minutes ahead to open the drop: the phone's clock goes with it.
    import json, urllib.request, datetime
    block = json.load(urllib.request.urlopen(urllib.request.Request("http://127.0.0.1:8545",
        data=json.dumps({"jsonrpc": "2.0", "id": 1, "method": "eth_getBlockByNumber", "params": ["latest", False]}).encode(),
        headers={"content-type": "application/json"})))["result"]
    chain_now = datetime.datetime.fromtimestamp(int(block["timestamp"], 16) + 5, tz=datetime.timezone.utc)
    phone.clock.install(time=chain_now)
    page = phone.new_page()
    page.clock.resume()
    errors = []
    step = {"name": "start"}
    page.on("pageerror", lambda e: errors.append(step["name"] + " @ " + page.url + " :: " + str(e)[:60]))
    page.on("console", lambda m: m.type == "error" and errors.append(page.url + " :: " + m.text[:120]))

    # The fitting room works without a wallet: try on the camo drop, move the doll, take a photo.
    step["name"] = "fitting room"
    page.goto(SITE + "/archivo")
    page.get_by_role("heading", name="INVITADO").wait_for(timeout=20000)
    if ANALYTICS:
        page.get_by_role("button", name="ENTENDIDO", exact=True).wait_for(timeout=10000)
        check("the notice says visits are measured, and offers not to", page.get_by_role("button", name="NO MEDIR", exact=True).count() == 1)
        page.screenshot(path=f"{SHOTS}/0-notice.png", full_page=False)
        page.get_by_role("button", name="ENTENDIDO", exact=True).click()
        check("the notice goes away once answered", page.get_by_role("button", name="ENTENDIDO", exact=True).count() == 0)
    remera = page.locator("article", has_text="Remera de algodón")
    remera.get_by_role("button", name="PROBAR").click()
    remera.get_by_role("button", name="Negro").click()
    page.locator("article", has_text="Mochila camo").get_by_role("button", name="PROBAR").click()
    page.get_by_text("PUESTA: Remera de algodón (probando) · Mochila camo (probando)").wait_for()
    check("try on a top and an accessory together", True)
    for move in ("SALUDAR", "GIRAR", "SALTAR"):
        page.get_by_role("button", name=move, exact=True).click()
        page.wait_for_timeout(700)
    page.screenshot(path=f"{SHOTS}/0-fitting.png", full_page=False)
    page.get_by_role("button", name="FOTO", exact=True).click()
    page.locator(".sheet img").wait_for(timeout=10000)
    natural = page.evaluate("() => document.querySelector('.sheet img').naturalWidth")
    check(f"the photo is ready to save or share ({natural}px wide)", natural == 1080)
    page.locator(".sheet img").screenshot(path=f"{SHOTS}/0-photo.png")
    page.get_by_role("button", name="CERRAR").click()
    page.reload()
    page.get_by_text("PUESTA: Remera de algodón (probando) · Mochila camo (probando)").wait_for(timeout=20000)
    check("the guest's look survives a reload", True)
    check("camo pieces say they are not on sale yet", page.get_by_text("PRÓXIMAMENTE EN EL ARCHIVO").count() == 3)

    step["name"] = "home"
    page.goto(SITE + "/")
    page.get_by_text("Prenda de prueba 101").first.wait_for()
    page.wait_for_timeout(2500)
    page.screenshot(path=f"{SHOTS}/1-home.png", full_page=True)

    step["name"] = "garment"
    page.goto(SITE + "/prenda/101")
    page.get_by_role("button", name="CONECTAR BILLETERA").click()
    page.get_by_role("button", name="CONSEGUIR 50 USDT0 DE PRUEBA").click()
    page.get_by_role("button", name="AUTORIZAR 5 USDT0").click(timeout=30000)
    # The buyer taps COMPRAR and then cancels the purchase from the wallet while it is still pending. The network
    # confirms the cancellation, not the purchase: the site must not say that the piece was bought.
    page.get_by_role("button", name="COMPRAR · US$ 5").wait_for(timeout=30000)
    page.evaluate("() => { window.__cancelNextSend = true; }")
    page.get_by_role("button", name="COMPRAR · US$ 5").click()
    page.get_by_text("Tu billetera canceló o cambió la operación: no se hizo.").wait_for(timeout=60000)
    check("a purchase cancelled from the wallet is not shown as done",
          page.get_by_text("¡Listo! La pieza ya está en tu archivo.").count() == 0)
    check("after the cancellation the piece can still be bought",
          page.get_by_role("button", name="COMPRAR · US$ 5").count() == 1)
    page.get_by_role("button", name="COMPRAR · US$ 5").click(timeout=30000)
    page.get_by_text("¡Listo! La pieza ya está en tu archivo.").wait_for(timeout=30000)
    check("buy through the screen: connect, test money, approve, buy", True)
    page.screenshot(path=f"{SHOTS}/2-bought.png", full_page=True)
    see = page.get_by_role("link", name="Ver la operación")
    check("the bought piece offers to see the operation on the explorer", see.count() == 1)
    operation = opened_address(phone, see.click)
    check("it opens the operation's page: " + operation[:40], operation.startswith("https://explorer.invalid/tx/0x"))
    check("no link in the page carries an operation's hash", page.locator("a[href*='/tx/']").count() == 0)

    step["name"] = "to-archive"
    page.get_by_role("link", name="IR A MI ARCHIVO").click()
    page.get_by_role("button", name="MI ARMARIO").click()
    page.get_by_text("Prenda de prueba 101").first.wait_for(timeout=30000)
    page.wait_for_timeout(2500)
    page.screenshot(path=f"{SHOTS}/3-archive.png", full_page=True)
    check("the piece shows in the wardrobe", page.get_by_role("button", name="VESTIR").count() == 1)

    step["name"] = "wear"
    page.get_by_role("button", name="VESTIR").click()
    page.get_by_role("button", name="SACAR").wait_for()
    page.wait_for_timeout(2500)
    page.screenshot(path=f"{SHOTS}/4-wearing.png", full_page=False)
    check("the bought piece replaces the top and keeps the backpack", page.get_by_text("PUESTA: Prenda de prueba 101 · Mochila camo (probando)").count() == 1)

    step["name"] = "profile"
    page.get_by_role("button", name="PERFIL").click()
    page.get_by_placeholder("Elegí tu nick").fill("a")
    check("a 1-letter nick cannot be saved", page.get_by_role("button", name="GUARDAR").is_disabled())
    page.get_by_placeholder("Elegí tu nick").fill("chucho_allka")
    page.get_by_role("button", name="GUARDAR").click()
    check("nick shows as title", page.get_by_role("heading", name="chucho_allka").count() == 1)
    page.screenshot(path=f"{SHOTS}/5-profile.png", full_page=True)
    wallet_page = opened_address(phone, page.get_by_role("link", name="Ver en el explorador").click)
    check("the profile opens the wallet's page on the explorer", wallet_page.lower() == f"https://explorer.invalid/address/{ACCOUNT}".lower())
    hrefs = page.evaluate("() => Array.from(document.querySelectorAll('a[href]'), (a) => a.getAttribute('href'))")
    check("no link in the page carries the wallet's address", not any(ACCOUNT.lower() in href.lower() for href in hrefs))

    step["name"] = "reload"
    page.reload()
    page.get_by_role("heading", name="chucho_allka").wait_for(timeout=20000)
    page.get_by_text("PUESTA: Prenda de prueba 101").wait_for(timeout=20000)

    # Taking everything off is a choice that stays, and the guest's look does not come back.
    step["name"] = "take all off"
    page.get_by_role("button", name="PROBADOR").click()
    for name in ("Prenda de prueba 101", "Mochila camo"):
        page.locator("article", has_text=name).get_by_role("button", name="SACAR").click()
    page.reload()
    page.get_by_text("Muñeco base").first.wait_for(timeout=20000)
    check("an outfit with everything taken off stays that way after a reload", page.get_by_text("PUESTA:").count() == 0)
    check("nick and worn piece survive a reload", True)

    # The stage loads a moment after the rest of the page.
    try:
        page.locator(".avatar-stage canvas").wait_for(state="attached", timeout=10000)
    except Exception:
        pass
    canvas_ok = page.evaluate("() => { const c = document.querySelector('.avatar-stage canvas'); return !!c && c.width > 0; }")
    check("the 3D stage drew a canvas", canvas_ok)

    # A long nick must not make the page wider than the phone.
    step["name"] = "long nick"
    page.get_by_role("button", name="PERFIL").click()
    page.get_by_placeholder("Elegí tu nick").fill("WWWWWWWWWWWWWWWWWWWW")
    page.get_by_role("button", name="GUARDAR").click()
    width = page.evaluate("() => document.documentElement.scrollWidth")
    check(f"a 20-letter nick fits the screen (page width {width})", width <= 390)

    # A swipe up that starts on the doll scrolls the page.
    step["name"] = "swipe"
    page.evaluate("() => window.scrollTo(0, 0)")
    box = page.locator(".avatar-stage").bounding_box()
    cdp = phone.new_cdp_session(page)
    x, y = box["x"] + box["width"] / 2, box["y"] + box["height"] * 0.7
    cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y}]})
    for i in range(1, 11):
        cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": x, "y": y - i * 25}]})
    cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    page.wait_for_timeout(800)
    scrolled = page.evaluate("() => window.scrollY")
    check(f"a swipe up on the doll scrolls the page (scrolled {scrolled}px)", scrolled > 50)

    # Without 3D support the page still works and says so.
    step["name"] = "no webgl"
    blocked = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
    asked_blocked = []
    stand_in_for_google(blocked, asked_blocked)
    blocked.add_init_script(WALLET)
    blocked.add_init_script("""
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
        if (String(kind).startsWith('webgl')) return null;
        return original.call(this, kind, ...rest);
      };
    """)
    other = blocked.new_page()
    other.goto(SITE + "/archivo")
    other.get_by_text("no puede mostrar el muñeco 3D").first.wait_for(timeout=20000)
    other.locator("article", has_text="Mochila camo").get_by_role("button", name="PROBAR").click()
    check("without 3D the fitting room and tabs still work", other.get_by_text("PUESTA: Mochila camo").count() == 1 and other.get_by_role("button", name="PERFIL").count() == 1)
    check("without 3D the move and photo buttons are off", other.get_by_role("button", name="FOTO", exact=True).is_disabled())
    blocked.close()

    if not ANALYTICS:
        check("this build asks Google for nothing and shows no notice",
              len(asked_google) == 0 and len(asked_blocked) == 0 and len(measured) == 0
              and page.get_by_role("button", name="NO MEDIR", exact=True).count() == 0)
    else:
        import re
        entries = [json.loads(payload) for payload in measured]
        names = {entry[1] for entry in entries if entry and entry[0] == "event"}
        expected = {"try_on", "avatar_move", "photo_taken", "view_item", "wallet_connect_click", "wallet_connected",
                    "test_tokens_claimed", "begin_checkout", "add_payment_info", "buy_click", "purchase", "archive_tab",
                    "nick_saved"}
        check("the steps of the journey are measured (missing: %s)" % ", ".join(sorted(expected - names)), expected <= names)
        def sent(name):
            return [entry[2] for entry in entries if entry[:2] == ["event", name]]
        once = {name: len(sent(name)) for name in ("view_item", "begin_checkout", "add_payment_info", "buy_click", "test_tokens_claimed", "nick_saved")}
        # COMPRAR was tapped twice: the first purchase was cancelled from the wallet.
        check("each step of the purchase is counted once: %s" % once,
              all(count == 1 for name, count in once.items() if name not in ("nick_saved", "buy_click"))
              and once["nick_saved"] == 2 and once["buy_click"] == 2)
        check("the cancelled purchase is counted as an error of the wait, not as a purchase: %s" % sent("checkout_error"),
              sent("checkout_error") == [{"step": "wait", "reason": "errorReplaced"}])
        tried = sent("try_on")
        check("putting a piece on counts once and a color change does not: %s" % tried,
              tried == [{"piece": "camo-remera", "slot": "top", "origin": "fitting"},
                        {"piece": "camo-mochila", "slot": "accessory", "origin": "fitting"},
                        {"slot": "top", "origin": "wardrobe"}])
        check("a connected wallet is counted without saying which", sent("wallet_connected") == [{}])
        check("advertising is refused before anything else is said to Google",
              entries[0] == ["consent", "default", {"ad_storage": "denied", "ad_user_data": "denied",
                                                    "ad_personalization": "denied", "analytics_storage": "granted"}])
        purchases = [entry[2] for entry in entries if entry[:2] == ["event", "purchase"]]
        check("one purchase of 5 dollars for piece 101: %s" % purchases,
              len(purchases) == 1 and purchases[0].get("value") == 5 and purchases[0].get("currency") == "USD"
              and purchases[0].get("items") == [{"item_id": "101", "item_name": "Prenda de prueba 101", "price": 5}])
        everything = "\n".join(measured).lower()
        check("the wallet address was never handed to Google",
              ACCOUNT.lower() not in everything and ACCOUNT.lower()[2:] not in everything)
        check("nothing that looks like a wallet or an operation's hash was handed to Google",
              re.search(r"0x[0-9a-f]{4,}|[0-9a-f]{24,}", everything) is None)
        check("the nick was never handed to Google", "chucho" not in everything and "wwwww" not in everything)
        check("Google's script was asked for with the site's own ID, and nothing else from Google, on every phone",
              len(asked_google) > 0 and len(asked_blocked) > 0
              and all("googletagmanager.com/gtag/js?id=G-SMXHSYQ1M1" in url for url in asked_google + asked_blocked))
        config = [entry for entry in entries if entry[:1] == ["config"]]
        settings = [entry[1:] for entry in entries[:7] if entry[:1] == ["set"]]
        check("advertising features are off and the cookies are this address's own: %s" % settings,
              len(config) > 0 and all(entry[2] == {"allow_google_signals": False, "allow_ad_personalization_signals": False} for entry in config)
              and settings == [["cookie_prefix", "archivo"], ["cookie_domain", "127.0.0.1"],
                               ["allow_google_signals", False], ["allow_ad_personalization_signals", False]])

        # "NO MEDIR": measuring stops at once, and the next page asks Google for nothing.
        step["name"] = "no medir"
        quiet = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
        asked_quiet = []
        said_quiet = []
        stand_in_for_google(quiet, asked_quiet)
        quiet.expose_binding("__measured", lambda source, payload: said_quiet.append(json.loads(payload)))
        quiet.add_init_script(MEASURE_TAP)
        visitor = quiet.new_page()
        visitor.goto(SITE + "/")
        visitor.get_by_role("button", name="NO MEDIR", exact=True).click()
        check("after NO MEDIR the notice goes away", visitor.get_by_role("button", name="NO MEDIR", exact=True).count() == 0)
        check("NO MEDIR withdraws the permission", said_quiet[-1] == ["consent", "update", {"analytics_storage": "denied"}])
        said_before = len(said_quiet)
        visitor.get_by_role("button", name="Switch to English").click()
        visitor.get_by_role("button", name="Cambiar a español").click()
        visitor.get_by_role("link", name="Prenda de prueba 102").first.click()
        visitor.get_by_role("heading", name="Prenda de prueba 102").wait_for(timeout=20000)
        visitor.wait_for_timeout(1500)
        check("after NO MEDIR nothing more is handed to Google on the pages that follow", len(said_quiet) == said_before)
        visitor.goto(SITE + "/")
        before = len(asked_quiet)
        visitor.reload()
        visitor.get_by_text("Prenda de prueba 101").first.wait_for(timeout=20000)
        visitor.wait_for_timeout(1500)
        check("after NO MEDIR the next page asks Google for nothing", len(asked_quiet) == before and before > 0)
        check("the footer offers to measure again", visitor.get_by_text("No medimos tus visitas").count() == 1)
        check("and the notice does not come back", visitor.get_by_role("button", name="ENTENDIDO", exact=True).count() == 0)
        visitor.get_by_text("No medimos tus visitas").click()
        visitor.get_by_text("No medir mis visitas").wait_for(timeout=20000)
        check("choosing to be measured again starts it on the next page", len(asked_quiet) > before)
        quiet.close()

        # A browser that sends the Global Privacy Control signal is not measured, and is not asked.
        step["name"] = "privacy signal"
        private = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
        asked_private = []
        stand_in_for_google(private, asked_private)
        private.add_init_script("Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', { get: () => true });")
        careful = private.new_page()
        careful.goto(SITE + "/")
        careful.get_by_text("Prenda de prueba 101").first.wait_for(timeout=20000)
        careful.wait_for_timeout(1500)
        check("with the privacy signal on, Google is asked for nothing and there is no notice",
              len(asked_private) == 0 and careful.get_by_role("button", name="NO MEDIR", exact=True).count() == 0)
        private.close()

    check("no errors in the page: " + "; ".join(errors[:3]), len(errors) == 0)
    browser.close()

print("\nAll checks passed." if not failures else f"\n{len(failures)} failed")
sys.exit(1 if failures else 0)
