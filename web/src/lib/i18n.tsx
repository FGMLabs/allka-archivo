"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type Language = "es" | "en";

const dictionary = {
  es: {
    login: "INGRESAR",
    myArchive: "MI ARCHIVO",
    fittingRoom: "PROBADOR",
    fittingNote: "Probale al muñeco cualquier prenda y armá tu look. Las del drop camo son una vista previa: todavía no se venden acá.",
    slotTop: "ARRIBA",
    slotBottom: "ABAJO",
    slotAccessory: "ACCESORIO",
    tryOn: "PROBAR",
    yours: "TUYA",
    comingSoon: "PRÓXIMAMENTE EN EL ARCHIVO",
    wave: "SALUDAR",
    spin: "GIRAR",
    jump: "SALTAR",
    photo: "FOTO",
    share: "COMPARTIR",
    download: "GUARDAR",
    close: "CERRAR",
    guest: "INVITADO",
    trying: "probando",
    profile: "PERFIL",
    wardrobe: "MI ARMARIO",
    nick: "NICK",
    noNick: "SIN NICK",
    nickPlaceholder: "Elegí tu nick",
    saveNick: "GUARDAR",
    nickRules: "De 3 a 20 caracteres: letras, números, punto o guion bajo.",
    nickLocal: "Por ahora tu nick se guarda solo en este celular.",
    mintNick: "ACUÑAR MI NICK GRATIS",
    wear: "VESTIR",
    wearing: "PUESTA",
    takeOff: "SACAR",
    avatarHint: "Girá el muñeco con el dedo",
    baseDoll: "Muñeco base. Pronto llegan los personajes de allka.",
    wardrobeEmpty: "Tu armario está vacío.",
    loadingAvatar: "Cargando el muñeco…",
    avatarUnsupported: "Este celular o navegador no puede mostrar el muñeco 3D. Lo demás funciona igual.",
    pageError: "Algo falló al mostrar esta parte.",
    retry: "VOLVER A INTENTAR",
    onSale: "EN VENTA",
    opensIn: "ABRE EN",
    soldOut: "AGOTADO",
    closed: "CERRADO",
    sold: "VENDIDA",
    pieces: "PIEZAS",
    payWith: "Pagás con billetera cripto (USDT0). Pronto, también con tarjeta.",
    heroText:
      "Lo más único de allka. Cada pieza viene con su certificado digital: la prenda es tuya desde que la comprás y la pedís cuando quieras.",
    seePieces: "VER LAS PIEZAS",
    howItWorks: "CÓMO FUNCIONA",
    step1Title: "Comprá",
    step1Text: "Con tu billetera cripto. Muy pronto, también con tarjeta, como en cualquier tienda.",
    step2Title: "Queda en tu archivo",
    step2Text: "Tu pieza aparece en tu perfil. Podés guardarla o revenderla acá mismo.",
    step3Title: "Pedila",
    step3Text: "Elegís talle y dirección. Te llega en hasta 20 días.",
    earlyAccess: "ACCESO ANTICIPADO",
    earlyAccessText: "Los holders de $FGM van a poder comprar antes que nadie en los próximos drops.",
    footer: "Hecho por allka · Tecnología FGM Labs · Red Conflux",
    testnetBanner: "RED DE PRUEBA · la plata y las prendas de esta página no son reales",
    size: "TALLE",
    sizeGuide: "Guía de talles",
    sizeNote: "Lo podés cambiar cuando pidas la prenda.",
    buy: "COMPRAR",
    thePiece: "LA PIEZA",
    delivery: "ENTREGA",
    deliveryText: "La pedís cuando quieras desde tu archivo. Te llega en hasta 20 días.",
    certificate: "CERTIFICADO",
    certificateText:
      "Cada pieza tiene un certificado digital único en la red Conflux. Es la prueba de que es tuya y lo que te permite revenderla.",
    verified: "Datos de la pieza verificados contra la red.",
    notVerified: "Los datos de esta pieza no coinciden con los de la red. No la compres y avisanos.",
    seeContract: "Ver el contrato de venta",
    back: "< VOLVER",
    loading: "Cargando…",
    unknownPiece: "Esta pieza no existe.",
    connectWallet: "CONECTAR BILLETERA",
    noWallet:
      "No encontramos una billetera en este navegador. En el celular, abrí esta página desde el navegador de MetaMask o de Fluent.",
    switchNetwork: "CAMBIAR A LA RED CONFLUX",
    getTestTokens: "CONSEGUIR 50 USDT0 DE PRUEBA",
    balance: "Tu saldo",
    notEnough: "No te alcanza el saldo.",
    approve: "AUTORIZAR",
    approveNote: "Primero autorizás el monto exacto; después comprás. Son dos firmas en tu billetera.",
    waiting: "Esperando la confirmación de la red…",
    bought: "¡Listo! La pieza ya está en tu archivo.",
    seeTransaction: "Ver la operación",
    seeOnExplorer: "Ver en el explorador",
    goToArchive: "IR A MI ARCHIVO",
    notOpenYet: "Todavía no abrió.",
    earlyWindow: "Ahora compran solo los holders de $FGM de la foto.",
    soldOrClosed: "Esta pieza ya no está a la venta.",
    connectToSee: "Conectá tu billetera para ver tus piezas.",
    noPieces: "Todavía no tenés piezas.",
    stored: "Guardada en el archivo",
    order: "PEDIR",
    resell: "REVENDER",
    soon: "Pronto",
    yourWallet: "TU BILLETERA",
    disconnect: "Salir",
    analyticsTitle: "Medición de visitas",
    analyticsNotice:
      "Medimos las visitas y las compras (qué pieza se compró) con Google Analytics para mejorar el sitio. No enviamos la dirección de tu billetera ni tu nick.",
    analyticsOk: "ENTENDIDO",
    analyticsOff: "NO MEDIR",
    analyticsStop: "No medir mis visitas",
    analyticsResume: "No medimos tus visitas. Volver a medir",
    piecesCount: "piezas",
    pieceOne: "pieza",
    errorRejected: "Cancelaste la operación en tu billetera.",
    errorReplaced: "Tu billetera canceló o cambió la operación: no se hizo.",
    errorGeneric: "No se pudo completar. Probá de nuevo en un momento.",
    errorPriceChanged: "El precio cambió. Recargá la página antes de comprar.",
    errorAlreadySold: "Alguien la compró antes. Ya no está disponible.",
    errorNotOpen: "El drop todavía no abrió.",
    errorNotInSnapshot: "Tu billetera no está en la foto de holders de este drop.",
    errorEarlyAlreadyMade: "Ya usaste tu compra anticipada en este drop.",
    errorNoBalance: "No te alcanza el saldo de USDT0.",
    errorNoAllowance: "Falta autorizar el monto. Tocá AUTORIZAR.",
    errorNoGas: "Te falta CFX para pagar la red (gas).",
    readError: "No pudimos leer la red. Volvemos a intentar solos en unos segundos.",
    paused: "PAUSADA",
    pausedNote: "Las compras están pausadas por un momento. Volvé a intentar más tarde.",
    errorPaused: "Las compras están pausadas por un momento. Volvé a intentar más tarde.",
    storageTitle: "GUARDA",
    storageFree: "Guarda gratis, sin cuota, hasta que la pidas.",
    storageTermsNoFree:
      "Desde la compra, {fee} USDT0 por cada 30 días completos, hasta {max} USDT0 en total. Se paga al pedir la prenda.",
    storageTerms:
      "Gratis los primeros {days} días desde la compra. Después, {fee} USDT0 por cada 30 días completos, hasta {max} USDT0 en total. Se paga al pedir la prenda.",
    noGas: "Te falta CFX de prueba para pagar la comisión de la red (gas).",
    faucet: "Pedilo gratis en el faucet de Conflux",
    alreadyYours: "Esta pieza ya es tuya.",
    slowTx: "La red está tardando más de lo normal. Mirá la operación en el explorador: si se confirma, la pieza aparece en tu archivo.",
    waitingWallet: "Confirmá en tu billetera…",
    checkAgain: "REVISAR DE NUEVO",
    errorPending: "Tu billetera ya tiene un pedido abierto: abrila y respondé ahí.",
    edition: "PIEZA",
  },
  en: {
    login: "LOG IN",
    myArchive: "MY ARCHIVE",
    fittingRoom: "FITTING ROOM",
    fittingNote: "Try any piece on the doll and build your look. The camo drop pieces are a preview: not on sale here yet.",
    slotTop: "TOP",
    slotBottom: "BOTTOM",
    slotAccessory: "ACCESSORY",
    tryOn: "TRY ON",
    yours: "YOURS",
    comingSoon: "COMING SOON TO THE ARCHIVE",
    wave: "WAVE",
    spin: "SPIN",
    jump: "JUMP",
    photo: "PHOTO",
    share: "SHARE",
    download: "SAVE",
    close: "CLOSE",
    guest: "GUEST",
    trying: "trying on",
    profile: "PROFILE",
    wardrobe: "MY WARDROBE",
    nick: "NICK",
    noNick: "NO NICK",
    nickPlaceholder: "Choose your nick",
    saveNick: "SAVE",
    nickRules: "3 to 20 characters: letters, numbers, dot or underscore.",
    nickLocal: "For now your nick is kept only on this phone.",
    mintNick: "MINT MY NICK FOR FREE",
    wear: "WEAR",
    wearing: "WEARING",
    takeOff: "TAKE OFF",
    avatarHint: "Turn the doll with your finger",
    baseDoll: "Base doll. allka's characters are coming soon.",
    wardrobeEmpty: "Your wardrobe is empty.",
    loadingAvatar: "Loading the doll…",
    avatarUnsupported: "This phone or browser cannot show the 3D doll. Everything else works the same.",
    pageError: "Something failed while showing this part.",
    retry: "TRY AGAIN",
    onSale: "ON SALE",
    opensIn: "OPENS IN",
    soldOut: "SOLD OUT",
    closed: "CLOSED",
    sold: "SOLD",
    pieces: "PIECES",
    payWith: "Pay with a crypto wallet (USDT0). Card payments coming soon.",
    heroText:
      "The most unique of allka. Every piece comes with its digital certificate: the garment is yours from the moment you buy it, and you request it whenever you want.",
    seePieces: "SEE THE PIECES",
    howItWorks: "HOW IT WORKS",
    step1Title: "Buy",
    step1Text: "With your crypto wallet. Soon also by card, like in any shop.",
    step2Title: "It stays in your archive",
    step2Text: "Your piece shows up in your profile. Keep it or resell it right here.",
    step3Title: "Request it",
    step3Text: "Choose size and address. It arrives within 20 days.",
    earlyAccess: "EARLY ACCESS",
    earlyAccessText: "$FGM holders will be able to buy before anyone else in upcoming drops.",
    footer: "Made by allka · Technology by FGM Labs · Conflux network",
    testnetBanner: "TEST NETWORK · the money and garments on this page are not real",
    size: "SIZE",
    sizeGuide: "Size guide",
    sizeNote: "You can change it when you request the garment.",
    buy: "BUY",
    thePiece: "THE PIECE",
    delivery: "DELIVERY",
    deliveryText: "Request it whenever you want from your archive. It arrives within 20 days.",
    certificate: "CERTIFICATE",
    certificateText:
      "Every piece has a unique digital certificate on the Conflux network. It proves the piece is yours and lets you resell it.",
    verified: "Piece data verified against the network.",
    notVerified: "This piece's data does not match the network. Do not buy it and let us know.",
    seeContract: "See the sale contract",
    back: "< BACK",
    loading: "Loading…",
    unknownPiece: "This piece does not exist.",
    connectWallet: "CONNECT WALLET",
    noWallet:
      "We could not find a wallet in this browser. On a phone, open this page from the MetaMask or Fluent browser.",
    switchNetwork: "SWITCH TO CONFLUX",
    getTestTokens: "GET 50 TEST USDT0",
    balance: "Your balance",
    notEnough: "Your balance is not enough.",
    approve: "APPROVE",
    approveNote: "First you approve the exact amount, then you buy. Two signatures in your wallet.",
    waiting: "Waiting for the network to confirm…",
    bought: "Done! The piece is in your archive.",
    seeTransaction: "See the transaction",
    seeOnExplorer: "See on the explorer",
    goToArchive: "GO TO MY ARCHIVE",
    notOpenYet: "It has not opened yet.",
    earlyWindow: "Right now only the $FGM holders of the snapshot can buy.",
    soldOrClosed: "This piece is no longer for sale.",
    connectToSee: "Connect your wallet to see your pieces.",
    noPieces: "You have no pieces yet.",
    stored: "Stored in the archive",
    order: "REQUEST",
    resell: "RESELL",
    soon: "Soon",
    yourWallet: "YOUR WALLET",
    disconnect: "Log out",
    analyticsTitle: "Visit measurement",
    analyticsNotice:
      "We measure visits and purchases (which piece was bought) with Google Analytics to improve the site. We do not send your wallet address or your nick.",
    analyticsOk: "GOT IT",
    analyticsOff: "DON'T MEASURE",
    analyticsStop: "Don't measure my visits",
    analyticsResume: "Your visits are not measured. Measure again",
    piecesCount: "pieces",
    pieceOne: "piece",
    errorRejected: "You cancelled the operation in your wallet.",
    errorReplaced: "Your wallet cancelled or changed the operation: it was not done.",
    errorGeneric: "It could not be completed. Try again in a moment.",
    errorPriceChanged: "The price changed. Reload the page before buying.",
    errorAlreadySold: "Someone bought it first. It is no longer available.",
    errorNotOpen: "The drop has not opened yet.",
    errorNotInSnapshot: "Your wallet is not in this drop's holder snapshot.",
    errorEarlyAlreadyMade: "You already used your early purchase in this drop.",
    errorNoBalance: "Your USDT0 balance is not enough.",
    errorNoAllowance: "The amount is not approved yet. Tap APPROVE.",
    errorNoGas: "You need CFX to pay the network fee (gas).",
    readError: "We could not read the network. Retrying on our own in a few seconds.",
    paused: "PAUSED",
    pausedNote: "Purchases are paused for a moment. Try again later.",
    errorPaused: "Purchases are paused for a moment. Try again later.",
    storageTitle: "STORAGE",
    storageFree: "Free storage, no fee, until you order it.",
    storageTermsNoFree:
      "From the purchase, {fee} USDT0 for every full 30 days, up to {max} USDT0 in total. Paid when you order the garment.",
    storageTerms:
      "Free for the first {days} days after the purchase. Then {fee} USDT0 for every full 30 days, up to {max} USDT0 in total. Paid when you order the garment.",
    noGas: "You need some test CFX to pay the network fee (gas).",
    faucet: "Get it free from the Conflux faucet",
    alreadyYours: "This piece is already yours.",
    slowTx: "The network is taking longer than usual. Check the transaction on the explorer: once it is confirmed, the piece shows up in your archive.",
    waitingWallet: "Confirm in your wallet…",
    checkAgain: "CHECK AGAIN",
    errorPending: "Your wallet already has a request open: open it and answer there.",
    edition: "PIECE",
  },
} as const;

export type TextKey = keyof (typeof dictionary)["es"];

// Every Spanish text has its English one: a missing key fails the type check.
const englishIsComplete: Record<TextKey, string> = dictionary.en;
void englishIsComplete;

/** Puts values into a text: fill("Abre en {time}", { time: "02:00" }). */
export function fill(text: string, values: Record<string, string>): string {
  return text.replace(/\{(\w+)\}/g, (match, name: string) => values[name] ?? match);
}

interface LanguageContextValue {
  language: Language;
  setLanguage: (language: Language) => void;
  t: (key: TextKey) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);
const STORAGE_KEY = "allka-archivo-language";

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>("es");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "es" || saved === "en") setLanguageState(saved);
    } catch {
      // Storage can be unavailable (private mode): Spanish stays.
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const setLanguage = (next: Language) => {
    setLanguageState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Not remembered, but the change still applies.
    }
  };

  const t = (key: TextKey) => dictionary[language][key];
  return <LanguageContext.Provider value={{ language, setLanguage, t }}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  const value = useContext(LanguageContext);
  if (!value) throw new Error("useLanguage must be used inside LanguageProvider");
  return value;
}
