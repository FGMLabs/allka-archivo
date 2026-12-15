# Sitio de Allka Archivo

Next.js 16 (App Router) con wagmi y viem. Muestra el drop actual, la página de cada prenda con su compra en USDT0, "Mi archivo" con las piezas de la billetera conectada y la reventa de cada diseño. Lee los contratos desplegados en la testnet de Conflux eSpace (las direcciones están en `src/config/network.ts`).

## Levantarlo

Hace falta Node.js 22.13 o posterior.

```bash
cd web
npm install
npm run dev        # http://localhost:3000, contra la testnet
```

`npx next typegen && npx tsc --noEmit` revisa los tipos, `npm test` corre las pruebas de la medición de visitas, de las reglas del relevo de lecturas y de las cuentas de la reventa, y `npm run build` arma la versión final.

## Variables

| Variable | Para qué | Por defecto |
|---|---|---|
| `NEXT_PUBLIC_NETWORK` | `testnet` o `local` | `testnet` |
| `RPC_URL` | Nodo de Conflux que usa el servidor para leer (no llega al navegador) | `https://evmtestnet.confluxrpc.com` |
| `NEXT_PUBLIC_LOCAL_PRENDA`, `NEXT_PUBLIC_LOCAL_VENTA`, `NEXT_PUBLIC_LOCAL_MERCADO`, `NEXT_PUBLIC_LOCAL_TOKEN` | Direcciones en la red local | — |
| `ALLKA_ANALYTICS` | `on` prende la medición de visitas fuera del sitio público, para probarla (ver "Medición de visitas") | apagada |
| `NEXT_PUBLIC_LOCAL_EXPLORER` | Dirección de un explorador para la red local, que no tiene; la usa el recorrido de prueba | — |
| `NEXT_PUBLIC_LOCAL_MULTICALL` | Dirección del contrato multicall de prueba en la red local (ver "Probarlo contra una red local") | — |
| `NEXT_PUBLIC_LOCAL_DROPS` | Cuántos drops de prueba tiene la red local. Con `2`, el catálogo suma el segundo drop, que trae dos diseños de tres prendas cada uno (lo usa el recorrido de la reventa) | `1` |

Las variables `NEXT_PUBLIC_` quedan a la vista de cualquiera en el navegador: nunca van claves ahí.

## Probarlo contra una red local

Desde la raíz del repositorio:

```bash
npx hardhat node                                                   # una terminal, queda abierta
npx hardhat run scripts/create-test-drop.ts --network localhost    # otra terminal
```

El script despliega en la red local y carga un drop que abre en diez minutos. Las direcciones quedan en `ignition/deployments/chain-31337/deployed_addresses.json`; van en `web/.env.local` con `NEXT_PUBLIC_NETWORK=local`.

Corrido otra vez contra la misma red, el script carga el segundo drop sobre ese mismo despliegue: dos diseños (2A y 2B) con tres prendas cada uno (201 a 203 y 204 a 206). Es el que hace falta para probar la reventa por diseño.

Cada vez que se reinicia `npx hardhat node` hay que borrar antes la carpeta `ignition/deployments/chain-31337`: guarda las direcciones del despliegue anterior, que en la red nueva ya no existen. Si queda, el script lo dice y no hace nada.

Para que el sitio lea de la red local igual que de la testnet, falta un paso. En las redes públicas el sitio junta sus preguntas y las manda de una vez a través de un contrato que ya existe ahí (Multicall3); una red local no lo tiene, y sin él cada pregunta viaja sola y por otro camino del relevo. Esto pone uno de prueba en la misma dirección:

```bash
npx hardhat run scripts/local-multicall.ts --network localhost
```

y en `web/.env.local` va `NEXT_PUBLIC_LOCAL_MULTICALL=0xcA11bde05977b3631167028862bE2a173976CA11`. Hay que repetir el comando cada vez que se reinicia la red local. Conviene probar siempre así: el 06/12/2026, la primera vez que el recorrido corrió de esta forma, apareció una falla que solo se veía en la testnet con una billetera conectada (el relevo rechazaba la pregunta por el saldo para el gas).

## Pruebas

- `npm test`: el filtro de la medición (una billetera, un contrato o el identificador de una operación nunca pasan), las líneas que arrancan la medición corridas contra un navegador simulado (cuándo no se le pide nada a Google), una revisión del código que frena una llamada de medición que nombre la billetera, el nick o un hash, las reglas del relevo de lecturas (qué deja pasar y qué no: `tests/rpcRules.test.mjs`), las cuentas de la reventa (cómo se reparte un precio, qué cuenta como precio, qué publicación u oferta toma cada botón: `tests/resale.test.mjs`) y los tamaños de los pedidos de lectura (`tests/limits.test.mjs`).
- `python3 tests/ui_walkthrough.py`: recorre el sitio como un comprador en pantalla de celular, con una billetera simulada conectada a la red local. Entre otras cosas cancela una compra desde la billetera mientras está pendiente (la billetera manda otra operación con el mismo número, que ocupa su lugar) y comprueba que el sitio no la da por hecha. Necesita la red local con el drop ya abierto (adelantar 15 minutos el reloj de la cadena), el sitio armado para esa red con `NEXT_PUBLIC_LOCAL_EXPLORER=https://explorer.invalid` y levantado en el puerto 3100, Python con Playwright y Google Chrome. Cada corrida compra la pieza 101: entre una corrida y otra hay que reiniciar la red local. No corre en las pruebas automáticas de cada cambio.
- `python3 tests/resale_walkthrough.py`: dos personas revenden entre ellas desde dos celulares, cada una con su billetera simulada. Una compra dos piezas de un diseño y publica una; la otra deja una oferta por el diseño; la primera le vende la otra pieza aceptando esa oferta; la segunda compra la publicada, después de cancelar un primer intento desde la billetera; se retira una publicación; se hace una oferta por el otro diseño, se la sube y se la retira; una compra se lleva la autorización de una oferta, la página lo dice y con un toque vuelve; se pausan y reanudan las ventas; y la red deja de contestar un rato (la página conserva lo que mostraba y avisa). En cada paso compara la plata de cada billetera con lo que dice el reparto (95% vendedor, 3% marca, 2% tesorería). Necesita la red local con los DOS drops cargados y abiertos (adelantar 25 minutos el reloj de la cadena) y el sitio armado con `NEXT_PUBLIC_LOCAL_DROPS=2` en el puerto 3100. Cada corrida necesita una red local recién levantada. Cada celular de la prueba llega al sitio desde su propia dirección IP, como dos personas de verdad: el relevo limita los pedidos por visitante.
- `python3 tests/portada_walkthrough.py`: mira la portada con Bambu como la ven un celular, un celular que pidió menos movimiento, un celular chico, uno de costado y una computadora: el video guarda su lugar desde el primer momento, arranca solo y sin sonido, se repite, se pausa y se reproduce con su botón, y queda quieto para quien pidió menos movimiento. También prueba un navegador que no lo deja arrancar solo, uno que no reproduce WebM, los videos que no se pueden descargar, la página sin JavaScript, y pausarlo, ir a la reventa y volver. Comprueba además lo que pesa la primera visita y que los archivos no traigan anotada la computadora donde se hicieron. Solo necesita el sitio armado y levantado en el puerto 3100, Python con Playwright y Google Chrome: no usa la red local ni una billetera.
- Los dos recorridos pasan con y sin el contrato multicall de prueba. Hay que correrlos con él: es el camino de la testnet.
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

- `src/app`: páginas (`/`, `/prenda/[tokenId]`, `/archivo`, `/reventa` y `/reventa/[design]`) y `api/rpc`, que reenvía al nodo solo pedidos de lectura. Qué lecturas deja pasar está en `src/lib/rpcRules.ts`.
- `src/catalog`: los datos de cada prenda (nombre, descripción, talles) y su huella, que el sitio compara con la que guarda el contrato. También dice qué prendas son el mismo diseño: las que se crearon con la misma huella. Los números de las prendas de un diseño tienen que ser corridos: una oferta dice "de tal número a tal número".
- `src/abi`: las interfaces de los contratos, copiadas de la compilación con `node scripts/export-abis.mjs` desde la raíz.
- `src/lib/i18n.tsx`: los textos en español y en inglés.
- `src/config/analytics.ts`, `src/lib/analytics.ts`, `src/lib/analyticsClean.ts` y `src/lib/analyticsLoader.ts`: la medición de visitas (ver arriba).
- `src/lib/operations.ts`: espera la confirmación de una operación y avisa si la billetera la canceló o la cambió por otra.
- `src/hooks/useOperation.ts`: una operación firmada por la billetera, con sus pasos: primero le pregunta a la red si saldría bien, después abre la billetera, después espera la confirmación.

## La reventa

Se muestra por diseño y no por pieza: el talle se elige al pedir la prenda, así que todas las piezas de un diseño dan el mismo derecho. `/reventa` lista los diseños con el menor precio pedido y la mejor oferta de cada uno. `/reventa/<diseño>` muestra los dos precios lado a lado, con lo que se puede hacer con cada uno (COMPRAR YA, VENDER YA, HACER UNA OFERTA, PUBLICAR LA MÍA), cómo se reparte el precio y, debajo, todas las publicaciones y ofertas.

- **De dónde salen los datos.** Todo se le pregunta al contrato `Mercado` (`src/hooks/useResale.ts`): si la publicación de cada pieza se puede tomar (`isListingLive`) y las ofertas del diseño con si tienen la plata detrás (`bidsOf`). No se leen registros de eventos ni hay un servidor propio en el medio: los nodos públicos de Conflux limitan y podan los registros viejos (verificado en su documentación el 05/12/2026 y de nuevo el 06/12/2026).
- **Pocas preguntas.** Los nodos públicos de Conflux contestan, gratis, menos de 5 lecturas por segundo y menos de 100.000 pedidos por día, para todos los visitantes juntos (documentación de Conflux, 06/12/2026). Por eso la página de un diseño manda todas sus preguntas en un solo pedido cada 10 segundos, la portada de la reventa en tres cada 20, y la hora de la red se pregunta una sola vez (`src/hooks/useChainNow.ts`). Medido con el contrato multicall de prueba: 6 pedidos por minuto la página de un diseño, 9 la portada de la reventa, y 21 la página de un diseño con la billetera conectada y el formulario de oferta abierto. Los tamaños que lo hacen posible están en `src/lib/limits.ts`. Antes de abrir el sitio a mucha gente hace falta un nodo propio o pago (ver ESTADO.md).
- **Si la red no contesta.** La página conserva lo último que leyó y avisa arriba ("No pudimos leer la red"). Lo que se firma lo vuelve a comprobar el contrato. Mientras no se sepa qué ofertas tiene abiertas la billetera, el botón de autorizar plata queda apagado.
- **Solo precios que se pueden tomar.** El menor precio pedido es el de una publicación que se puede comprar ahora, y la mejor oferta es la de alguien que hoy tiene la plata y el permiso, y que acepta al menos una pieza del diseño según el catálogo. El contrato cuenta como "se puede tomar" a una oferta por números que no son del diseño o con un tope de guarda más bajo que el del diseño; el sitio no la muestra (sexta revisión, 06/12/2026). Una oferta que solo acepta piezas ya reclamadas sí se mostraría: el sitio no distingue una pieza reclamada de una que todavía no se vendió. No se muestra "último precio": dos billeteras de una misma persona pueden fabricarlo con una venta entre ellas.
- **Qué acepta una oferta.** Los números de las piezas de ese diseño según el catálogo (por ejemplo, de la 201 a la 203) y una guarda que nunca pueda costar más que el tope del diseño. El contrato no deja llenarla con una pieza de otro número ni con una guarda más cara. El formulario se lo dice a quien oferta.
- **Cambiar una oferta.** Ofertar de nuevo cambia la oferta que la billetera tenía por ese diseño. El sitio le dice al contrato cuál está cambiando (su precio); si en el medio la tomaron o la retiraron, el contrato rechaza el cambio en vez de sumar una oferta nueva.
- **Permisos justos.** Para comprar u ofertar se autoriza el monto exacto en USDT0. Para vender se le da permiso al Mercado sobre esa sola pieza. Antes de cada firma el sitio le pregunta a la red si la operación saldría bien.
- **Aviso antes de autorizar.** Una oferta sigue abierta aunque la billetera se quede sin la autorización (por ejemplo, porque la usó una compra). Si después autoriza plata para otra cosa, esa oferta vuelve a poder tomarse. Antes de autorizar, el sitio nombra las ofertas abiertas que esa autorización reactivaría (`src/hooks/useMyOffers.ts`).
- **Sin direcciones a la vista.** Las páginas no muestran qué billetera publicó ni cuál ofertó; solo marcan lo propio como "TUYA".
- **Precios en dólares enteros.** Así el 3% y el 2% siempre dan centavos enteros.
- **Testnet.** Desde el 06/12/2026 estas páginas leen el Mercado nuevo de la testnet (`0xd722…7DC7`, en `src/config/network.ts`) y el catálogo de la testnet tiene los dos drops de prueba. La vista previa con datos de ejemplo que se usó hasta el despliegue se borró.
- **Sin medición propia.** Estas páginas no mandan eventos a Google Analytics: una publicación o una venta dirían qué tiene cada billetera. Queda a decidir con el dueño qué medir de la reventa.
- **Lista llena.** Un diseño tiene como mucho 100 ofertas. Con la lista llena, una oferta nueva necesita la plata autorizada en ese momento y ocupa el lugar que elige el contrato: el de una que no se puede tomar, si hay alguna; si no, el de la más baja, y solo si la nueva es más alta. El formulario avisa cuánto hay que superar. Ese número puede ser el de ofertas que nadie puede aceptar: es lo que pide el contrato (ver el límite conocido en `ESTADO.md`).
