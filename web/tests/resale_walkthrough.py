"""
Two people resell between them through the site, on phone-sized screens, each with a stand-in wallet wired to a
local Hardhat node: one buys two pieces of a design and lists one, the other leaves an offer for the design, the
first sells the other piece into that offer, the second buys the listed one (after cancelling a first attempt from
the wallet); then a listing and an offer are
withdrawn, an offer loses its approval to a purchase and gets it back, sales are paused and resumed, and the network
stops answering for a while. At every step the money each wallet holds is compared with what the split of each sale
says.

Needs: the local chain with TWO test drops loaded (run scripts/create-test-drop.ts twice) and both open (move the
chain's time 25 minutes ahead), the site built for it with NEXT_PUBLIC_LOCAL_DROPS=2 and running on port 3100,
Python with Playwright, and Google Chrome. Each run needs a fresh local chain: restart it between runs.
Run: python3 web/tests/resale_walkthrough.py   (screenshots go to SHOTS, by default /tmp/allka-resale-shots)
"""
import datetime
import json
import os
import sys
import urllib.request

from playwright.sync_api import sync_playwright

SITE = os.environ.get("SITE", "http://127.0.0.1:3100")
NODE = os.environ.get("NODE", "http://127.0.0.1:8545")
SHOTS = os.environ.get("SHOTS", "/tmp/allka-resale-shots")
CHROME = os.environ.get("CHROME", "/usr/bin/google-chrome")
# Hardhat's public test accounts: #0 deployed and administers, #1 and #2 are the two people. Then the test token
# and the NFT contract of the local deployment.
ADMIN = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266"
SELLER = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8"
BUYER = "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC"
TOKEN = os.environ.get("TOKEN", "0x5FbDB2315678afecb367f032d93F642f64180aa3")
PRENDA = os.environ.get("PRENDA", "0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512")
os.makedirs(SHOTS, exist_ok=True)

WALLET = """
(() => {
  const account = "%s";
  const node = "%s";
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
"""


def rpc(method, params):
    request = urllib.request.Request(NODE, data=json.dumps({"jsonrpc": "2.0", "id": 1, "method": method, "params": params}).encode(),
                                     headers={"content-type": "application/json"})
    return json.load(urllib.request.urlopen(request))["result"]


def send(sender, to, data):
    """An operation sent straight to the node by one of its own accounts, for what the site has no button for."""
    rpc("eth_sendTransaction", [{"from": sender, "to": to, "data": data}])


def balance_of(account):
    """Test USDT0 of a wallet, in units of the token (6 decimals), asked straight to the node."""
    data = "0x70a08231" + account[2:].lower().rjust(64, "0")
    return int(rpc("eth_call", [{"to": TOKEN, "data": data}, "latest"]), 16)


failures = []


def check(label, ok):
    print(("OK   " if ok else "FAIL ") + label)
    if not ok:
        failures.append(label)


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=CHROME, headless=True,
                                args=["--host-resolver-rules=MAP *.google.com ~NOTFOUND, MAP *.googletagmanager.com ~NOTFOUND"])
    # The local chain's clock was moved ahead to open the drops: the phones' clocks go with it.
    block = rpc("eth_getBlockByNumber", ["latest", False])
    chain_now = datetime.datetime.fromtimestamp(int(block["timestamp"], 16) + 5, tz=datetime.timezone.utc)
    errors = []
    # Every question the pages ask the network goes through the site's own /api/rpc: how many, and how they went.
    asked = {"total": 0, "refused": []}
    # The phones whose connection the test itself cut (step 9): their unanswered questions are expected.
    cut = set()

    def note_answer(response, name):
        if "/api/rpc" not in response.url or name in cut:
            return
        asked["total"] += 1
        if response.status != 200:
            asked["refused"].append(response.status)

    def phone(account, name, address):
        # Each phone reaches the site from its own address, as two people would: the site limits how much one
        # visitor can ask per minute, and without multicall on the local chain each page asks a lot.
        context = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True,
                                      extra_http_headers={"x-forwarded-for": address})
        context.add_init_script(WALLET % (account, NODE))
        context.route("**/*explorer.invalid/**", lambda route: route.fulfill(status=200, content_type="text/html", body="explorer"))
        context.clock.install(time=chain_now)
        page = context.new_page()
        page.clock.resume()
        page.on("pageerror", lambda e: errors.append(f"{name} @ {page.url} :: {str(e)[:120]}"))
        page.on("console", lambda m: m.type == "error" and name not in cut and errors.append(f"{name} @ {page.url} :: {m.text[:160]}"))
        page.on("response", lambda response: note_answer(response, name))
        return page

    def shot(page, name):
        page.wait_for_timeout(600)
        page.screenshot(path=f"{SHOTS}/{name}.png", full_page=True)
        width = page.evaluate("() => document.documentElement.scrollWidth")
        check(f"{name}: the page is no wider than the phone ({width}px)", width <= 390)

    def buy_first_sale(page, token_id):
        """Buys a piece of the drop from its own page: connect, test money if needed, approve, buy."""
        page.goto(f"{SITE}/prenda/{token_id}")
        connect = page.get_by_role("button", name="CONECTAR BILLETERA")
        approve = page.get_by_role("button", name="AUTORIZAR 5 USDT0")
        money = page.get_by_role("button", name="CONSEGUIR 50 USDT0 DE PRUEBA")
        connect.or_(approve).or_(money).first.wait_for(timeout=30000)
        if connect.count():
            connect.click()
            approve.or_(money).first.wait_for(timeout=30000)
        if money.count():
            money.click()
        approve.click(timeout=30000)
        page.get_by_role("button", name="COMPRAR · US$ 5").click(timeout=30000)
        page.get_by_text("¡Listo! La pieza ya está en tu archivo.").wait_for(timeout=30000)

    seller = phone(SELLER, "seller", "203.0.113.1")
    buyer = phone(BUYER, "buyer", "203.0.113.2")

    # 1. The seller buys two pieces of design 2A from the drop.
    buy_first_sale(seller, 201)
    buy_first_sale(seller, 202)
    check("the seller bought pieces 201 and 202 from the drop", balance_of(SELLER) == 40_000_000)

    # 2. The design's resale page, seen by its holder: two pieces, nothing listed, nothing offered.
    seller.goto(f"{SITE}/reventa/2a")
    seller.get_by_text("TUS PIEZAS DE ESTE DISEÑO").wait_for(timeout=30000)
    check("the holder sees both pieces, not listed", seller.get_by_text("Sin publicar").count() == 2)
    check("with nothing listed there is nothing to buy now", seller.get_by_role("button", name="COMPRAR YA").is_disabled())
    check("with no offers there is nothing to sell into", seller.get_by_role("button", name="VENDER YA").is_disabled())
    shot(seller, "1-holder-nothing-listed")

    # 3. The seller lists piece 201 at 12 dollars: permission for that piece, then the listing.
    seller.get_by_role("button", name="PUBLICAR LA MÍA").click()
    seller.get_by_text("PUBLICAR LA PIEZA 201").wait_for()
    price = seller.get_by_placeholder("0")
    price.fill("0")
    check("a price of zero offers nothing to sign", seller.get_by_role("button", name="DAR PERMISO AL MERCADO").count() == 0)
    price.fill("12,5")
    check("a price with cents offers nothing to sign", seller.get_by_role("button", name="DAR PERMISO AL MERCADO").count() == 0)
    price.fill("12")
    panel = seller.locator(".panel")
    check("the split of 12 dollars is 11,40 for the seller, 0,36 for the brand and 0,24 for the treasury",
          "US$ 11,40" in panel.inner_text() and "US$ 0,36" in panel.inner_text() and "US$ 0,24" in panel.inner_text())
    shot(seller, "2-list-form")
    seller.get_by_role("button", name="DAR PERMISO AL MERCADO").click()
    seller.get_by_role("button", name="PUBLICAR A US$ 12").click(timeout=30000)
    seller.get_by_text("Publicada. La podés cambiar o retirar cuando quieras.").wait_for(timeout=30000)
    seller.get_by_role("button", name="CERRAR").click()
    seller.get_by_text("Publicada a US$ 12").wait_for(timeout=30000)
    check("the lowest asking price is the seller's own listing", seller.get_by_text("Es tu publicación.").count() == 1)
    check("nobody buys their own listing from the top button", seller.get_by_role("button", name="COMPRAR YA").is_disabled())
    shot(seller, "3-listed")

    # 4. The buyer, who holds nothing, sees the listing and leaves an offer of 8 dollars for the design.
    buyer.goto(f"{SITE}/reventa/2a")
    buyer.get_by_text("MENOR PRECIO PEDIDO").wait_for(timeout=30000)
    buyer.locator(".quote .amount", has_text="12").wait_for(timeout=30000)
    check("somebody without a piece is told what selling needs", buyer.get_by_text("Para vender necesitás una pieza").count() == 1)
    buyer.get_by_role("button", name="HACER UNA OFERTA").click()
    offer = buyer.get_by_placeholder("0")
    offer.fill("15")
    check("an offer over the lowest asking price points to buying now", buyer.get_by_text("Hay una publicada a US$ 12").count() == 1)
    offer.fill("8")
    buyer.get_by_role("button", name="CONECTAR BILLETERA").click()
    buyer.get_by_role("button", name="CONSEGUIR 50 USDT0 DE PRUEBA").click(timeout=30000)
    buyer.get_by_role("button", name="AUTORIZAR 8 USDT0").click(timeout=30000)
    shot(buyer, "4-offer-form")
    buyer.get_by_role("button", name="OFERTAR US$ 8").click(timeout=30000)
    buyer.get_by_text("Tu oferta quedó publicada.").wait_for(timeout=30000)
    buyer.get_by_role("button", name="CERRAR").click()
    buyer.get_by_text("Activa").wait_for(timeout=30000)
    check("making an offer moved no money", balance_of(BUYER) == 50_000_000)
    shot(buyer, "5-offer-made")

    # 5. The seller sees the offer and sells the piece that is not listed (202) into it.
    seller.reload()
    seller.locator(".quote", has_text="MEJOR OFERTA").locator(".amount", has_text="8").wait_for(timeout=30000)
    seller.get_by_role("button", name="PUBLICAR", exact=True).click()
    seller.get_by_text("PUBLICAR LA PIEZA 202").wait_for()
    seller.get_by_placeholder("0").fill("7")
    check("a listing under the best offer points to selling now", seller.get_by_text("Hay una oferta de US$ 8").count() == 1)
    seller.get_by_role("button", name="VENDER YA").click()
    seller.get_by_text("VENDER LA PIEZA 202").wait_for()
    check("selling at 8 dollars leaves 7,60 to the seller", "US$ 7,60" in seller.locator(".panel").inner_text())
    shot(seller, "6-sell-form")
    seller.get_by_role("button", name="DAR PERMISO AL MERCADO").click()
    seller.get_by_role("button", name="VENDER A US$ 8").click(timeout=30000)
    seller.get_by_text("¡Vendida! Recibiste US$ 7,60.").wait_for(timeout=30000)
    check("the seller was paid 7,60 on the spot", balance_of(SELLER) == 47_600_000)
    check("the buyer paid 8", balance_of(BUYER) == 42_000_000)
    # The page refreshes every 10 s: what the seller was told stays on the screen after the piece left.
    seller.get_by_text("Sin ofertas todavía.").first.wait_for(timeout=30000)
    seller.wait_for_timeout(12000)
    check("the seller is still told the piece was sold after the page refreshed",
          seller.get_by_text("¡Vendida! Recibiste US$ 7,60.").count() == 1)
    check("the piece that was sold is no longer among the seller's", seller.get_by_text("PIEZA 202").count() == 0)
    shot(seller, "7-sold")

    # 6. The buyer now holds piece 202, has no offer left, and buys the listed piece 201 at 12.
    buyer.reload()
    buyer.get_by_text("TUS PIEZAS DE ESTE DISEÑO").wait_for(timeout=30000)
    check("the buyer holds piece 202", buyer.get_by_text("PIEZA 202").count() >= 1)
    check("the offer that was taken is gone", buyer.get_by_text("TU OFERTA").count() == 0)
    buyer.get_by_role("button", name="COMPRAR YA").click()
    buyer.get_by_text("COMPRAR LA PIEZA 201").wait_for()
    buyer.get_by_role("button", name="AUTORIZAR 12 USDT0").click(timeout=30000)
    shot(buyer, "8-buy-form")
    # The buyer taps COMPRAR and cancels the purchase from the wallet while it is pending: the network confirms the
    # cancellation, the page says the purchase was not made, and no money moved. Then the buyer buys for good.
    buyer.get_by_role("button", name="COMPRAR · US$ 12").wait_for(timeout=30000)
    buyer.evaluate("() => { window.__cancelNextSend = true; }")
    buyer.get_by_role("button", name="COMPRAR · US$ 12").click()
    buyer.get_by_text("Tu billetera canceló o cambió la operación: no se hizo.").wait_for(timeout=60000)
    check("a purchase cancelled from the wallet is not shown as done",
          buyer.get_by_text("¡Listo! La pieza ya está en tu archivo.").count() == 0)
    check("a cancelled purchase moved no money", balance_of(SELLER) == 47_600_000 and balance_of(BUYER) == 42_000_000)
    buyer.get_by_role("button", name="COMPRAR · US$ 12").click(timeout=30000)
    buyer.get_by_text("¡Listo! La pieza ya está en tu archivo.").wait_for(timeout=30000)
    check("the seller got 11,40 more", balance_of(SELLER) == 59_000_000)
    check("the buyer paid 12 more", balance_of(BUYER) == 30_000_000)
    buyer.get_by_role("button", name="CERRAR").click()
    buyer.get_by_text("Nadie la publicó todavía.").first.wait_for(timeout=30000)
    check("the buyer holds both pieces now", buyer.get_by_text("Sin publicar").count() == 2)
    shot(buyer, "9-bought")

    # 7. A listing is made and withdrawn; an offer for the other design is made and withdrawn.
    buyer.get_by_role("button", name="PUBLICAR LA MÍA").click()
    buyer.get_by_placeholder("0").fill("20")
    buyer.get_by_role("button", name="DAR PERMISO AL MERCADO").click()
    buyer.get_by_role("button", name="PUBLICAR A US$ 20").click(timeout=30000)
    buyer.get_by_text("Publicada. La podés cambiar").wait_for(timeout=30000)
    buyer.get_by_role("button", name="CERRAR").click()
    buyer.get_by_text("Publicada a US$ 20").wait_for(timeout=30000)
    buyer.get_by_role("button", name="RETIRAR").click()
    buyer.get_by_text("Publicada a US$ 20").wait_for(state="detached", timeout=30000)
    check("a withdrawn listing is no longer on the page", buyer.get_by_text("Sin publicar").count() == 2)

    buyer.goto(f"{SITE}/reventa/2b")
    buyer.get_by_role("button", name="HACER UNA OFERTA").click(timeout=30000)
    buyer.get_by_placeholder("0").fill("5")
    buyer.get_by_role("button", name="AUTORIZAR 5 USDT0").click(timeout=30000)
    buyer.get_by_role("button", name="OFERTAR US$ 5").click(timeout=30000)
    buyer.get_by_text("Tu oferta quedó publicada.").wait_for(timeout=30000)
    buyer.get_by_role("button", name="CERRAR").click()
    buyer.get_by_text("Activa").wait_for(timeout=30000)
    best = buyer.locator(".quote", has_text="MEJOR OFERTA")
    best.locator(".amount", has_text="5").wait_for(timeout=30000)
    # The buyer raises it to 6 with the same form: the offer changes in place, it is not a second one. (The market
    # is told which offer the change is for, and refuses if that one is no longer there.)
    buyer.get_by_role("button", name="HACER UNA OFERTA").click()
    buyer.get_by_placeholder("0").fill("6")
    buyer.get_by_role("button", name="AUTORIZAR 6 USDT0").click(timeout=30000)
    buyer.get_by_role("button", name="OFERTAR US$ 6").click(timeout=30000)
    buyer.get_by_text("Tu oferta quedó publicada.").wait_for(timeout=30000)
    buyer.get_by_role("button", name="CERRAR").click()
    best.locator(".amount", has_text="6").wait_for(timeout=30000)
    check("a raised offer takes the place of the one the buyer had", best.get_by_text("TU OFERTA").count() == 1)
    seller.goto(f"{SITE}/reventa")
    seller.get_by_role("heading", name="REVENTA", exact=True).wait_for(timeout=30000)
    card = seller.locator("a.card", has_text="Diseño de prueba 2B")
    card.get_by_text("US$ 6").wait_for(timeout=30000)
    check("the front page shows the offer for design 2B", True)
    shot(seller, "10-front-page")

    # 7b. A purchase uses up the approval the offer stood on: the offer stays open but cannot be taken, and the
    # page says so. The seller buys piece 204 from the drop and lists it at 6; the buyer buys it with the 6
    # dollars already approved for the offer.
    buy_first_sale(seller, 204)
    seller.goto(f"{SITE}/reventa/2b")
    seller.get_by_role("button", name="PUBLICAR LA MÍA").click(timeout=30000)
    seller.get_by_placeholder("0").fill("6")
    check("a listing at the price of the best offer points to selling now", seller.get_by_text("Hay una oferta de US$ 6").count() == 1)
    seller.get_by_role("button", name="DAR PERMISO AL MERCADO").click()
    seller.get_by_role("button", name="PUBLICAR A US$ 6").click(timeout=30000)
    seller.get_by_text("Publicada. La podés cambiar").wait_for(timeout=30000)
    buyer.reload()
    buyer.locator(".quote", has_text="MENOR PRECIO PEDIDO").locator(".amount", has_text="6").wait_for(timeout=30000)
    buyer.get_by_role("button", name="COMPRAR YA").click()
    buyer.get_by_role("button", name="COMPRAR · US$ 6").click(timeout=30000)
    buyer.get_by_text("¡Listo! La pieza ya está en tu archivo.").wait_for(timeout=30000)
    check("the seller got 5,70 for piece 204", balance_of(SELLER) == 59_700_000)
    buyer.get_by_role("button", name="CERRAR").click()
    buyer.get_by_text("No se muestra: falta autorizar el monto.").wait_for(timeout=30000)
    check("an offer without its approval is not counted among the offers", buyer.get_by_text("Sin ofertas todavía.").count() >= 1)
    shot(buyer, "10b-offer-without-approval")

    # Before approving money for something else, the buyer is told that the open offer would come back with it.
    buyer.goto(f"{SITE}/reventa/2a")
    buyer.get_by_role("button", name="HACER UNA OFERTA").click(timeout=30000)
    buyer.get_by_placeholder("0").fill("8")
    buyer.get_by_role("button", name="AUTORIZAR 8 USDT0").wait_for(timeout=30000)
    warning = buyer.get_by_text("Ojo: tenés ofertas abiertas")
    check("the open offer is named before the next approval", warning.count() == 1 and "Diseño de prueba 2B" in warning.inner_text())
    shot(buyer, "10c-warning")

    # One tap approves the offer again, and it is back among the offers.
    buyer.goto(f"{SITE}/reventa/2b")
    buyer.get_by_text("No se muestra: falta autorizar el monto.").wait_for(timeout=30000)
    buyer.get_by_role("button", name="AUTORIZAR", exact=True).click()
    buyer.get_by_text("Activa").wait_for(timeout=30000)
    check("the offer approved again is the best offer", buyer.locator(".quote", has_text="MEJOR OFERTA").get_by_text("TU OFERTA").count() == 1)

    buyer.get_by_role("button", name="RETIRAR").click()
    buyer.get_by_text("TU OFERTA").first.wait_for(state="detached", timeout=30000)
    check("a withdrawn offer is no longer on the page", buyer.get_by_text("Sin ofertas todavía.").count() >= 1)
    check("withdrawing moved no money", balance_of(BUYER) == 24_000_000 and balance_of(SELLER) == 59_700_000)

    # 8. The administration pauses sales: the page says so and offers nothing to sign; then it resumes them.
    buyer.goto(f"{SITE}/reventa/2a")
    buyer.get_by_role("button", name="HACER UNA OFERTA").wait_for(timeout=30000)
    check("before the pause an offer can be started", buyer.get_by_role("button", name="HACER UNA OFERTA").is_enabled())
    send(ADMIN, PRENDA, "0x8456cb59")  # pause()
    buyer.get_by_text("La reventa está pausada por un momento.").wait_for(timeout=30000)
    check("during a pause nothing can be started",
          all(buyer.get_by_role("button", name=name).is_disabled()
              for name in ("COMPRAR YA", "VENDER YA", "HACER UNA OFERTA", "PUBLICAR LA MÍA")))
    shot(buyer, "11-paused")
    send(ADMIN, PRENDA, "0x3f4ba83a")  # unpause()
    buyer.get_by_text("La reventa está pausada por un momento.").wait_for(state="detached", timeout=30000)
    check("after the pause an offer can be started again", buyer.get_by_role("button", name="HACER UNA OFERTA").is_enabled())

    # 9. The network stops answering the seller's phone (the site's limit per visitor, or a bad connection): the page
    # keeps what it showed and says that it could not read again; when the answers are back the notice goes away.
    unread = "No pudimos leer la red. Volvemos a intentar solos en unos segundos."
    seller.goto(f"{SITE}/reventa/2a")
    seller.get_by_role("button", name="HACER UNA OFERTA").wait_for(timeout=30000)
    seller.wait_for_timeout(2000)
    shown = seller.locator("main").inner_text()
    check("while the network answers there is no notice about it", unread not in shown)
    cut.add("seller")
    seller.route("**/api/rpc", lambda route: route.fulfill(
        status=429, content_type="application/json",
        body=json.dumps({"jsonrpc": "2.0", "id": None, "error": {"code": -32005, "message": "Too many requests"}})))
    seller.get_by_text(unread).wait_for(timeout=60000)
    check("without answers from the network the page keeps what it showed and says so",
          seller.locator("main").inner_text().replace(unread, "").split() == shown.split())
    shot(seller, "12-network-silent")
    seller.unroute("**/api/rpc")
    seller.get_by_text(unread).wait_for(state="detached", timeout=60000)
    check("when the network answers again the notice goes away", seller.locator("main").inner_text().split() == shown.split())
    seller.wait_for_timeout(500)
    cut.discard("seller")

    # No link of these pages carries a wallet: the sellers and bidders are never named.
    for page, account in ((seller, SELLER), (buyer, BUYER)):
        html = page.content().lower()
        check("no wallet address is written in the page", SELLER.lower() not in html and BUYER.lower() not in html)

    check(f"the site answered every one of the {asked['total']} questions the pages asked the network: {asked['refused'][:5]}",
          len(asked["refused"]) == 0)
    check("no errors in the pages: " + "; ".join(errors[:3]), len(errors) == 0)
    browser.close()

print("\nAll checks passed." if not failures else f"\n{len(failures)} failed")
sys.exit(1 if failures else 0)
