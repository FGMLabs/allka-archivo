"""
Clicks through the site like a buyer on a phone-sized screen, with a stand-in wallet wired to a local Hardhat node:
connect, get test money, approve, buy, open Mi archivo, wear the piece, set a nick, reload.

Needs: the local chain and test drop from web/README.md (with the drop already open: move the chain's time 15 minutes
ahead), the site built for it and running on port 3100, Python with Playwright, and Google Chrome.
Run: python3 web/tests/ui_walkthrough.py   (screenshots go to SHOTS, by default /tmp/allka-shots)
"""
import os
import sys
from playwright.sync_api import sync_playwright, expect

SITE = os.environ.get("SITE", "http://127.0.0.1:3100")
ACCOUNT = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8"  # Hardhat's public test account #1
SHOTS = os.environ.get("SHOTS", "/tmp/allka-shots")
CHROME = os.environ.get("CHROME", "/usr/bin/google-chrome")
os.makedirs(SHOTS, exist_ok=True)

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
      return forward(method, params);
    },
    on(event, fn) { (listeners[event] = listeners[event] || []).push(fn); },
    removeListener(event, fn) { listeners[event] = (listeners[event] || []).filter((f) => f !== fn); },
  };
})();
""" % ACCOUNT

failures = []
def check(label, ok):
    print(("OK   " if ok else "FAIL ") + label)
    if not ok:
        failures.append(label)

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=CHROME, headless=True,
                                args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
    phone = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    phone.add_init_script(WALLET)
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
    page.get_by_role("button", name="COMPRAR · US$ 5").click(timeout=30000)
    page.get_by_text("¡Listo! La pieza ya está en tu archivo.").wait_for(timeout=30000)
    check("buy through the screen: connect, test money, approve, buy", True)
    page.screenshot(path=f"{SHOTS}/2-bought.png", full_page=True)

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
    check("no errors in the page: " + "; ".join(errors[:3]), len(errors) == 0)
    browser.close()

print("\nAll checks passed." if not failures else f"\n{len(failures)} failed")
sys.exit(1 if failures else 0)
