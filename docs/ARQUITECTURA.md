# Allka Archivo — Arquitectura de la versión 1

Estado: aprobada el 26/11/2026. En construcción (Fase 1: contratos). [English version](ARCHITECTURE.md)

## En una frase

Una tienda con mercado de reventa donde cada prenda única de allka es un NFT en Conflux eSpace. Todo se paga en USDT0. La prenda física ya está hecha y guardada, y se entrega cuando el dueño del NFT la reclama.

## Las piezas

| Pieza | Qué hace |
|---|---|
| Contrato Prenda (NFT) | Es el contrato permanente. Un NFT por cada prenda física, con su talle. Guarda las reglas de guarda de cada drop y hace el reclamo: al reclamar, el NFT se quema. |
| Contrato Venta | Los drops: cada prenda con su precio en USDT0, fecha de apertura y entrada anticipada para holders de $FGM. Cobra y entrega el NFT en el mismo paso. |
| Contrato Mercado | La reventa, con dos formas de acordar un precio: el dueño publica un precio y otro usuario compra, o un comprador deja una oferta por un diseño y el dueño de cualquiera de sus prendas la acepta. Reparte el pago en el momento: 95% al vendedor, 3% a la marca (allka) y 2% a FGM. Publicaciones y ofertas vencen. Nadie lo administra. |
| Sitio web | Next.js en Vercel, en inglés y español, pensado primero para celular. Pantallas: drops, prenda, mercado, mi colección, reclamar. |
| Servidor y base de datos | Guarda el catálogo (fotos, talles) y los datos de envío y de factura, que se piden recién al reclamar. |
| Panel de administración | Cargar drops sin tocar código, ver los reclamos por despachar y marcar los envíos. |

Venta y Mercado son módulos que se pueden sumar o reemplazar. Prenda no se reemplaza nunca.

## Cómo se mueve la plata

- Venta primaria: el USDT0 va directo de la billetera del comprador a la tesorería de FGM. No hay escrow y ningún contrato retiene fondos.
- Reventa: el USDT0 va directo del comprador al vendedor (95%), a la cuenta de la marca (3%) y a la tesorería (2%). Los dos porcentajes son fijos en este Mercado: nadie puede subirlos. Si un precio no da porcentajes exactos, se redondea a favor del vendedor. La cuenta de la marca solo la puede pasar a otra la propia cuenta, y la nueva tiene que aceptar.
- Guarda: el período gratis se cuenta desde la venta original. Después se suma una cuota por cada 30 días cumplidos, hasta un máximo fijado en el drop. La paga quien reclama. Ejemplo: con 6 meses gratis, quien reclama cuando se cumplen 8 meses paga 2 cuotas; a los 7 meses y medio paga 1. El derecho a la prenda no vence.
- FGM puede perdonar guarda dándole más tiempo gratis a una prenda. Nunca puede subirla ni acortar el tiempo gratis.
- La guarda se cobra siempre en la misma moneda (USDT0). No se puede cambiar por otra.

## Entrada anticipada para holders de $FGM

Antes de cada drop se toma una foto de quién tiene $FGM. Durante la ventana anticipada, cada billetera de esa foto puede comprar una prenda. Después el drop abre para todos. La foto evita que el mismo $FGM pase de billetera en billetera para entrar varias veces.

## Prendas físicas

Toda prenda está terminada, etiquetada con el número de su NFT y guardada antes de que su drop salga a la venta.

## Los cuatro recorridos

1. Comprar: conectar la billetera, autorizar el monto exacto en USDT0 y comprar. El comprador indica el drop en el que vio la prenda y el precio que espera pagar; si algo cambió, la compra no se hace.
2. Revender: el dueño le da permiso al Mercado sobre su NFT; después publica un precio y hasta cuándo vale la publicación (30 días como máximo). Cuando otro usuario paga, el NFT cambia de dueño. El comprador indica el precio que espera pagar; si el vendedor lo cambió, la compra no se hace. Una publicación deja de valer si vence, si el NFT cambia de manos, si el dueño le quita al Mercado el permiso sobre todos sus NFT (caen todas sus publicaciones en ese Mercado) o si le quita el permiso de ese NFT (cae solo esa publicación). No revive: para volver a vender hay que publicar de nuevo.
   - También se vende sin publicar, aceptando una oferta de compra. Un comprador ofrece un precio por un diseño, es decir, por cualquiera de las prendas creadas con los mismos datos: el talle se elige al reclamar, así que todas dan el mismo derecho. La oferta dice hasta cuándo vale (30 días como máximo), qué números de prenda acepta y lo máximo que puede llegar a costar la guarda de la prenda. No se mueve plata al ofertar: la oferta vale mientras el comprador tenga el saldo y el permiso en USDT0. El dueño de una prenda que la oferta acepte la toma en un paso, indicando el precio que vio, y cobra en el momento. Cada oferta compra una sola prenda.
   - Los números de prenda no se repiten nunca. Una oferta solo se puede llenar con una prenda de los números que nombra y cuya guarda no pueda costar más que el tope que acepta. Así nadie puede crear después prendas nuevas con la misma huella para vendérselas a las ofertas abiertas, ni siquiera quien carga los drops, y quien oferta sabe lo máximo que le puede costar pedir la prenda. Si una oferta nombra un número que todavía no se vendió, vale también para esa prenda el día que se venda, siempre con ese tope de guarda.
   - Cada billetera tiene una sola oferta por diseño. Para cambiarla dice cuál está cambiando; si en el medio alguien la aceptó, el cambio no se hace. Así un cambio que llega tarde no termina en una segunda compra.
   - Cada diseño tiene como máximo 100 ofertas a la vez. Mientras hay lugar, entra cualquiera. Con la lista llena, una oferta nueva tiene que tener los fondos en ese momento y ocupa el lugar que elige el contrato: el de una que no se puede tomar (vencida o sin fondos), si hay alguna; si no, el de la más baja, y solo si la nueva es más alta. Así la lista siempre es corta, no se llena de ofertas sin plata y quien entra no elige a quién saca. Límite conocido (segunda revisión del Mercado nuevo, 06/12/2026): el contrato no sabe si existe una prenda que una oferta acepte, ni guarda la plata. Alguien con mucha plata (100 veces el precio, sin gastarla) puede llenar la lista con ofertas que nadie puede aceptar y dejar afuera ofertas reales más bajas que las suyas, y con plata prestada por un instante puede sacar las ofertas más bajas. Nadie pierde plata así; se pierden lugares en la lista. El sitio no muestra las ofertas que ninguna prenda del catálogo de ese diseño puede llenar. El dueño decidió dejarlo así y vigilar; si alguna vez pasa, se reemplaza el Mercado (ver ESTADO.md).
   - El contrato deja consultar, sin otro servicio, si una publicación se puede tomar y las ofertas de un diseño con si tienen la plata detrás. El sitio muestra la reventa por diseño con esos datos: el menor precio pedido y la mejor oferta.
3. Reclamar: el sitio revisa antes que se pueda enviar a ese país y toma los datos de envío, que quedan guardados con un número de pedido. El dueño paga la guarda si corresponde y el NFT se quema nombrando ese número de pedido. El pedido se confirma solo a partir de esa quema en la cadena. Los datos se pueden corregir hasta el despacho, con la firma de la misma billetera que quemó.
4. Cargar un drop: completar el formulario del panel, revisar los valores que el panel muestra de vuelta y firmar. El drop abre como mínimo 24 horas después: el contrato no acepta menos, salvo en la testnet, donde se usa una demora corta para probar. Una vez cargado no se puede cambiar, pero se puede cerrar en cualquier momento, antes o después de abrir: lo que ya se vendió queda vendido y lo que no se vendió deja de estar en venta y puede ir a un drop nuevo.

## Transferencias

El NFT solo cambia de dueño a través de un Mercado autorizado, y siempre con permiso de su dueño: ningún Mercado, ni actual ni futuro, puede mover un NFT que su dueño no le haya autorizado. Hay un interruptor de una sola vía para liberar las transferencias más adelante.

Los permisos son más estrictos que en un NFT común, para que estas reglas no dependan de cómo esté hecho cada Mercado:

- Solo el dueño da permisos. Un Mercado no puede pasarle a otro el permiso que recibió.
- Mientras las transferencias estén cerradas, solo se le puede dar permiso a un Mercado autorizado. Así no se juntan permisos a terceros que empezarían a valer el día que se liberen.
- Un Mercado apagado pierde todos los permisos que tenía.
- El contrato cuenta los permisos que se quitan, en dos cuentas: cuántas veces un dueño le quitó a alguien el permiso sobre todos sus NFT, y cuántas veces se le quitó a alguien el permiso de un NFT puntual. Con esas cuentas, el Mercado descarta las ofertas que quedaron sin el permiso con el que se hicieron, aunque después se vuelva a dar.

Límites que conviene saber: el candado no impide que alguien venda su billetera entera, y quien tenga la billetera comprometida no puede pasar el NFT a otra (solo venderlo o reclamar la prenda).

## Qué puede hacer FGM después de vender

- Pausar compras y reventa en una emergencia. Los reclamos no se pausan. También puede pausar una llave de uso diario que no puede hacer nada más; reanudar lo hace solo la administración.
- Cerrar un drop, antes o después de que abra. No toca lo que ya se vendió.
- Sumar un módulo de Venta nuevo o retirar uno.
- Autorizar un Mercado nuevo o apagar para siempre uno que falle.
- Liberar las transferencias (no se puede deshacer).
- Proponer una tesorería nueva. El cambio vale recién cuando la tesorería nueva lo confirma desde su propia billetera, así una dirección que nadie controla nunca recibe la plata. Si la dirección está mal escrita pero es de alguien, esa persona sí podría confirmarla: antes de confirmar hay que revisarla.
- Perdonar guarda, a una prenda o a todas a la vez, hasta dos años hacia adelante cada vez. Se puede renovar.
- Cambiar la dirección web desde donde se sirven las fotos y los datos de los NFT. El contenido no cambia sin que se note: queda sellado con su huella.

Lo que no puede: cambiar el precio de un drop ya creado, subirle la guarda, cambiar la moneda en que se cobra, mover un NFT ajeno, reclamar la prenda de otro, ni volver a vender un número de NFT ya usado.

## Seguridad

- Cuatro direcciones de FGM: operador (carga drops; no puede cambiar a dónde va la plata), tesorería (recibe los USDT0), administración (los interruptores de la lista anterior; guardada y sin uso diario) y pausa (solo puede pausar).
- El contrato rechaza precios por debajo de un mínimo y guardas por encima de un máximo, para que un error de carga no regale un drop.
- Los contratos solo cobran de quien hace la operación y nunca tienen saldo.
- USDT0 lo controla su emisor, que puede bloquear direcciones y actualizar el token. Por eso la tesorería se puede cambiar y un reclamo sin guarda no toca el token. Límite conocido: si el emisor bloqueara la dirección del contrato de las prendas, los reclamos con guarda quedan frenados hasta que FGM la perdone, cosa que puede hacer para todas las prendas en un solo paso; los reclamos sin guarda siguen funcionando. Como cada perdón llega como mucho a dos años, mientras dure el bloqueo hay que renovarlo antes de que venza (decisión abierta antes de mainnet: si conviene una salida permanente). Antes de mainnet se prueba todo contra el USDT0 real en una copia de la red.
- Solo se pueden sumar módulos de Venta y Mercados hechos para este contrato. La administración no puede registrar otra dirección por error, ni usar el apagado de Mercados para bloquear billeteras o contratos ajenos.
- El servidor despacha solo cuando la quema quedó firme en la cadena (finalizada).
- Datos personales: los mínimos, cifrados, panel con doble factor, se borran después de la entrega y nada va a la cadena.
- Las fotos y los datos de cada NFT quedan sellados con una huella al crear el drop.
- Las claves privadas nunca viven dentro del repositorio.

## Qué necesita el usuario en la versión 1

Una billetera compatible con Conflux eSpace (por ejemplo MetaMask, Fluent u OKX), USDT0 para pagar y unos centavos de CFX para el gas.

## Etapa 2 (después de la versión 1)

Pago con tarjeta a través de un proveedor de checkout para NFT, y acceso con mail, sin que el usuario necesite CFX.

## Lo que falta antes de mainnet

- Auditoría externa de los contratos.
- Revisión legal y contable del modelo, términos y condiciones y política de privacidad.

Una consecuencia del diseño que conviene tener presente: como el derecho a la prenda no vence, la de alguien que pierda su billetera queda guardada para siempre.

## Fases

1. Contratos con sus tests, incluidos los caminos que deben fallar, y despliegue en testnet.
2. Sitio: drops y compra con USDT0.
3. Reventa.
4. Reclamo y panel de administración.
5. Revisión de seguridad interna y lista de control.
6. Auditoría externa de los contratos. Recién después, mainnet.

## Cuándo está terminada la versión 1

En testnet y desde el celular: dos personas compran con USDT0, se revenden un NFT entre ellas, una reclama la prenda, y se carga un drop nuevo sin tocar código. Además pasan los tests de lo que no debe poder hacerse: comprar a otro precio, reclamar un NFT ajeno, mover un NFT por fuera del Mercado.
