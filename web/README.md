# Sitio de Allka Archivo

Next.js 16 (App Router) con wagmi y viem. Muestra el drop actual, la página de cada prenda con su compra en USDT0 y "Mi archivo" con las piezas de la billetera conectada. Lee los contratos desplegados en la testnet de Conflux eSpace (las direcciones están en `src/config/network.ts`).

## Levantarlo

Hace falta Node.js 22.13 o posterior.

```bash
cd web
npm install
npm run dev        # http://localhost:3000, contra la testnet
```

`npx next typegen && npx tsc --noEmit` revisa los tipos, `npm test` corre las pruebas de la medición de visitas y de las reglas del relevo de lecturas, y `npm run build` arma la versión final.

## Variables

| Variable | Para qué | Por defecto |
|---|---|---|
| `NEXT_PUBLIC_NETWORK` | `testnet` o `local` | `testnet` |
| `RPC_URL` | Nodo de Conflux que usa el servidor para leer (no llega al navegador) | `https://evmtestnet.confluxrpc.com` |
| `NEXT_PUBLIC_LOCAL_PRENDA`, `NEXT_PUBLIC_LOCAL_VENTA`, `NEXT_PUBLIC_LOCAL_MERCADO`, `NEXT_PUBLIC_LOCAL_TOKEN` | Direcciones en la red local | — |
| `ALLKA_ANALYTICS` | `on` prende la medición de visitas fuera del sitio público, para probarla (ver "Medición de visitas") | apagada |
| `NEXT_PUBLIC_LOCAL_EXPLORER` | Dirección de un explorador para la red local, que no tiene; la usa el recorrido de prueba | — |
| `NEXT_PUBLIC_LOCAL_MULTICALL` | Dirección del contrato multicall de prueba en la red local (ver "Probarlo contra una red local") | — |

Las variables `NEXT_PUBLIC_` quedan a la vista de cualquiera en el navegador: nunca van claves ahí.

## Probarlo contra una red local

Desde la raíz del repositorio:

```bash
npx hardhat node                                                   # una terminal, queda abierta
npx hardhat run scripts/create-test-drop.ts --network localhost    # otra terminal
```

El script despliega en la red local y carga un drop que abre en diez minutos. Las direcciones quedan en `ignition/deployments/chain-31337/deployed_addresses.json`; van en `web/.env.local` con `NEXT_PUBLIC_NETWORK=local`.

Para que el sitio lea de la red local igual que de la testnet, falta un paso. En las redes públicas el sitio junta sus preguntas y las manda de una vez a través de un contrato que ya existe ahí (Multicall3); una red local no lo tiene, y sin él cada pregunta viaja sola y por otro camino del relevo. Esto pone uno de prueba en la misma dirección:

```bash
npx hardhat run scripts/local-multicall.ts --network localhost
```

y en `web/.env.local` va `NEXT_PUBLIC_LOCAL_MULTICALL=0xcA11bde05977b3631167028862bE2a173976CA11`. Hay que repetir el comando cada vez que se reinicia la red local. Conviene probar siempre así: el 06/12/2026, la primera vez que el recorrido corrió de esta forma, apareció una falla que solo se veía en la testnet con una billetera conectada (el relevo rechazaba la pregunta por el saldo para el gas).

## Pruebas

- `npm test`: el filtro de la medición (una billetera, un contrato o el identificador de una operación nunca pasan), las líneas que arrancan la medición corridas contra un navegador simulado (cuándo no se le pide nada a Google), una revisión del código que frena una llamada de medición que nombre la billetera, el nick o un hash, y las reglas del relevo de lecturas (qué deja pasar y qué no: `tests/rpcRules.test.mjs`).
- `python3 tests/ui_walkthrough.py`: recorre el sitio como un comprador en pantalla de celular, con una billetera simulada conectada a la red local. Entre otras cosas cancela una compra desde la billetera mientras está pendiente (la billetera manda otra operación con el mismo número, que ocupa su lugar) y comprueba que el sitio no la da por hecha. Necesita la red local con el drop ya abierto (adelantar 15 minutos el reloj de la cadena), el sitio armado para esa red con `NEXT_PUBLIC_LOCAL_EXPLORER=https://explorer.invalid` y levantado en el puerto 3100, Python con Playwright y Google Chrome. Cada corrida compra la pieza 101: entre una corrida y otra hay que reiniciar la red local. No corre en las pruebas automáticas de cada cambio.
- Armado como siempre, el recorrido comprueba además que el sitio no le pide nada a Google. Armado y levantado con `ALLKA_ANALYTICS=on` y corrido con `ANALYTICS=1`, reemplaza el script de Google por uno vacío (el navegador de la prueba no puede llegar a Google) y comprueba qué se le entrega: cada paso del recorrido una sola vez y nunca la billetera, el nick ni el identificador de una operación; también el aviso, NO MEDIR y la señal Global Privacy Control.

## Medición de visitas

El sitio público mide las visitas y los pasos de una compra con Google Analytics 4, en la propiedad "Allka Archivo" (ID de medición `G-SMXHSYQ1M1`), aparte de la de allka.com.ar.

- **Dónde mide.** Solo en el sitio público: cuando Vercel lo arma como producción (`VERCEL_ENV=production`). Las vistas previas, `npm run dev` y las pruebas no le piden nada a Google.
- **Qué no se manda.** La dirección de la billetera, el nick y el identificador de una operación. Cada evento tiene sus campos fijos en `AnalyticsEvents` (`src/lib/analytics.ts`) y, antes de salir, `cleanParams` (`src/lib/analyticsClean.ts`) descarta lo que no sea un valor corto y simple o se parezca a una dirección. Las direcciones de las páginas (`/`, `/prenda/101`, `/archivo`) y el título tampoco los llevan. Los dos enlaces al explorador que nombran una billetera o una operación son botones (`src/components/PrivateLink.tsx`): la dirección no queda escrita en la página.
- **Límite que hay que conocer.** Una compra medida dice qué pieza se compró. Cada pieza es única y su compra es pública en la red, así que quien lea los datos de Analytics (el dueño, quien él autorice y Google) puede saber qué billetera la compró. El aviso al visitante lo dice ("qué pieza se compró"). Desde el armario no se manda qué pieza se pone el muñeco, porque diría qué tiene esa billetera.
- **Sin Google Tag Manager.** El script de Google (`gtag.js`) se carga directo; las líneas que lo arrancan están en `src/lib/analyticsLoader.ts`. Con Tag Manager, cualquiera con acceso a esa cuenta podría poner código en las páginas donde se firma.
- **Sin publicidad.** Google signals y la personalización de anuncios van apagados, y el permiso para cookies de anuncios va negado.
- **Cookies propias.** Se llaman `archivo_ga` y `archivo_ga_SMXHSYQ1M1` y valen solo para la dirección del Archivo. Así la tienda de allka.com.ar y el Archivo no comparten el número de visitante. Estos ajustes se mandan como comandos `set` antes de `js`: dentro de `config`, el script real de Google los ignoró (comprobado el 03/12/2026 en el sitio público). Si se cambia el arranque, hay que volver a mirar las cookies en el sitio público, porque las pruebas usan un script de reemplazo.
- **El visitante decide.** Ve un aviso con ENTENDIDO y NO MEDIR (`src/components/AnalyticsNotice.tsx`). NO MEDIR corta la medición en el momento, borra esas dos cookies y vale para las próximas visitas (queda guardado en ese navegador); desde el pie de página se vuelve a prender. No se mide ni se carga el script si el navegador manda la señal Global Privacy Control o si no deja guardar la respuesta del visitante.
- **En la propiedad de Google Analytics.** La medición mejorada deja prendidos solo páginas vistas, desplazamientos y video. Clics de salida, búsqueda en el sitio, formularios y descargas van apagados y no hay que prenderlos. Tampoco hay que prender Google signals ni la recolección de datos provistos por el usuario, ni vincular la propiedad con Google Ads, sin revisarlo antes.

Eventos, además de las páginas vistas: `view_item`, `select_size`, `wallet_connect_click`, `wallet_connected`, `network_switched`, `test_tokens_claimed`, `begin_checkout`, `add_payment_info` (la autorización quedó confirmada), `buy_click`, `purchase`, `checkout_error` (en qué paso y el nombre del mensaje, nunca el texto del error), `try_on`, `avatar_move`, `photo_taken`, `photo_share`, `archive_tab`, `nick_saved` (que se guardó, no cuál) y `language_change`.

Para sumar un evento: agregarlo a `AnalyticsEvents` con sus campos y llamarlo con `track(...)`. Los campos de cada evento son la regla; `npm test` es una segunda barrera, no la única.

## Cómo está armado

- `src/app`: páginas (`/`, `/prenda/[tokenId]`, `/archivo`) y `api/rpc`, que reenvía al nodo solo pedidos de lectura. Qué lecturas deja pasar está en `src/lib/rpcRules.ts`.
- `src/catalog`: los datos de cada prenda (nombre, descripción, talles) y su huella, que el sitio compara con la que guarda el contrato.
- `src/abi`: las interfaces de los contratos, copiadas de la compilación con `node scripts/export-abis.mjs` desde la raíz.
- `src/lib/i18n.tsx`: los textos en español y en inglés.
- `src/config/analytics.ts`, `src/lib/analytics.ts`, `src/lib/analyticsClean.ts` y `src/lib/analyticsLoader.ts`: la medición de visitas (ver arriba).
- `src/lib/operations.ts`: espera la confirmación de una operación y avisa si la billetera la canceló o la cambió por otra.
