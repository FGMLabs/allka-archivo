# ESTADO — Allka Archivo

Última actualización: 15/12/2026

Bitácora del proyecto: decisiones, avance y pendientes. Se lee al empezar cada sesión de trabajo, junto con [CLAUDE.md](CLAUDE.md) y [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md).

## Dónde estamos

- Fase 0 terminada. La arquitectura se aprobó el 26/11/2026, ya corregida tras una revisión de seguridad independiente.
- Fase 1 terminada (contratos). El dueño la aprobó el 28/11/2026 y el 02/12/2026 pasó el código a la rama principal (pull request #1).
  - Hecho: proyecto Hardhat 3, pruebas automáticas en cada cambio (CI), el token de prueba `TestUSDT0` y los tres contratos (`Prenda`, `Venta` y `Mercado`) con sus tests. Cuatro revisiones independientes: una de `Prenda`, otra de `Venta`, `Mercado` y los tres juntos, una tercera de lo que cambió después y una cuarta de las correcciones de la tercera. Ninguna encontró fallas críticas ni altas; lo que encontraron está corregido o anotado como límite conocido. También están escritas las decisiones que el dueño aprobó el 26/11/2026.
  - Desplegado en la testnet de Conflux eSpace el 28/11/2026, desde la computadora del dueño, con el código publicado en ConfluxScan y un drop de prueba cargado (ver abajo).
- Fase 2 en curso (sitio), en la rama `fase-2/sitio`. Hay una primera versión que lee los contratos de la testnet: el drop, la página de cada prenda con la compra en USDT0 y "Mi archivo". Falta que el dueño la pruebe desde el celular (ver "Sitio (Fase 2)").
- Reventa (Fase 3) adelantada a pedido del dueño. El 05/12/2026 eligió la opción A del consejo sobre el mercado de reventa (regalía para la marca y ofertas de compra por diseño, juntas en un Mercado nuevo) y pidió avanzar con el código y ver cómo quedaría en la página, sin esperar a aprobar la Fase 2. Se hizo en una rama aparte, `fase-3/reventa`, para no mezclarlo con la Fase 2, que sigue pendiente de su prueba. Hecho: el Mercado nuevo con sus tests y dos revisiones independientes (la quinta y la sexta), y la pantalla de reventa del sitio. El 06/12/2026 el dueño desplegó el Mercado nuevo en la testnet y cargó el drop de prueba 2, y la pantalla ya lee ese Mercado. Falta: que el dueño la pruebe desde el celular con dos billeteras (ver "Reventa (Fase 3)").
- Portada con Bambu (15/12/2026), a pedido del dueño: la página principal abre con un video corto de Bambu saludando desde su taller. Rama `mejora/portada-bambu`, que sale de `fase-3/reventa`. Con el ok del dueño, está publicada en archivo.allka.com.ar desde el 15/12/2026 (ver "Portada con Bambu").
- Hoja de ruta propuesta el 02/12/2026, a pedido del dueño: [docs/HOJA_DE_RUTA.md](docs/HOJA_DE_RUTA.md). Siete etapas: cerrar lo pendiente, ingreso con mail, reventa, reclamo y panel, pago con tarjeta, seguridad con auditoría y mainnet, y mundo virtual. El dueño respondió "ok" el 02/12/2026, justo después de pasar la Fase 1 a `main`. Se tomó como ok a la dirección propia y al orden propuesto, con el ingreso con mail antes que la reventa. El código de la etapa siguiente espera a que apruebe la Fase 2. El pull request #2 (el sitio) apunta ahora a `main`.

## Decisiones tomadas

1. Se empieza de cero en este repositorio.
2. Versión 1: se cobra solo en la stablecoin USDT0. El pago con tarjeta y el acceso con mail pasan a la Etapa 2.
   - Propuesta del dueño el 28/11/2026, en definición: la mayoría de los clientes no conoce cripto. Se registran con su mail, el sitio les crea una billetera atada a su perfil y pagan con tarjeta; el paso en USDT0 y el minteo los hace FGM por detrás. Para los contratos: `Prenda` no cambia; hace falta un módulo de venta que compre a nombre de la billetera del cliente (pagado desde una billetera del servidor con poco saldo) y que FGM pague el gas. Abiertos: proveedor de billetera con mail compatible con Conflux eSpace (a verificar), procesador de pagos, cómo cobra en la reventa un vendedor que no usa cripto, contracargos, y si guardar billeteras o fondos de clientes exige registro ante la CNV como proveedor de servicios de activos virtuales (abogado y contador).
   - Pedido del dueño el 02/12/2026: que el cliente pague con plata común y FGM cobre en USDT0 en Conflux, que entre con mail o con billetera, y que el personaje sirva en un mundo virtual para reuniones, pop-ups y eventos. Lo que hay que resolver, el orden propuesto y lo que se verificó ese día están en [docs/HOJA_DE_RUTA.md](docs/HOJA_DE_RUTA.md). Nada de eso está aprobado ni programado todavía.
3. Reventa: solo en USDT0.
4. Cada NFT es una prenda física concreta, con talle fijo. Toda prenda está terminada, etiquetada y guardada antes de que su drop salga a la venta.
   - Cambio del dueño el 28/11/2026: cada NFT es un diseño, no una pieza ya hecha. Hay un stock chico, compartido con allka.com.ar, y si hace falta la prenda se confecciona cuando se reclama, con un plazo de entrega de hasta 20 días. La foto del NFT es la real, con producción de foto y video, y la página muestra descripción y guía de talles como cualquier tienda de ropa. El talle se elige al reclamar (el sitio puede guardar el que se eligió al comprar como preferencia). No cambia los contratos: el talle viaja con el pedido de reclamo, fuera de la cadena.
   - Queda por definir: si se mantiene la cuota de guarda. El plazo de 20 días va en los términos de uso (abogado).
5. Guarda: unos meses gratis y después una cuota en USDT0 que paga quien reclama. El derecho a la prenda no vence.
6. Transferencias: el NFT solo se mueve a través del Mercado del sitio. Interruptor de una sola vía para liberarlas más adelante.
7. Comisión de reventa: 5% en total, fija en el Mercado nuevo: 3% para la marca (allka) y 2% para FGM. El vendedor recibe 95%. No se puede subir. Lo decidió el dueño el 05/12/2026 (opción A), junto con las ofertas de compra por diseño.
   - Cómo se llegó: una evaluación financiera que pidió el dueño propuso el 03/12/2026 sumar la regalía de la marca. El 05/12/2026, a pedido del dueño, se aconsejó mostrar la reventa por diseño y no por pieza (el talle se elige al reclamar y todos los NFT de un diseño dan el mismo derecho), con el menor precio pedido y la mejor oferta de cada diseño, y para eso sumar ofertas de compra. El dueño eligió hacer las dos cosas juntas.
   - Qué es una oferta de compra: el comprador deja un precio por un diseño y el dueño de una de esas prendas la acepta en un paso. Sigue sin custodia: la oferta vale mientras el comprador tenga el saldo y el permiso en USDT0.
   - El Mercado que está en la testnet desde el 28/11/2026 es el anterior (2%, sin ofertas) hasta que el dueño despliegue el nuevo.
   - Sin decidir: que allka deje una oferta de recompra en cada diseño con este mismo mecanismo (decisión comercial: necesita números y abogado, y nunca se presenta como garantizada); una regla escrita para repartir cada venta primaria (reserva para confeccionar y enviar la prenda, impuestos, 2% de FGM); y quién paga la auditoría.
   - Se descartó proponer subastas, topes de precio, órdenes firmadas fuera de la cadena y abrir las transferencias a mercados de afuera. También mostrar un "último precio": dos billeteras de una misma persona lo pueden fabricar con una venta entre ellas, así que el sitio muestra solo precios que se pueden tomar.
8. Entrada anticipada a los drops para holders de $FGM (`0x630427E7241cB373F508D3b0c653d57280e5De81`): por foto de saldos tomada antes del drop, una prenda por billetera durante la ventana anticipada. El token no reparte ganancias.
9. Red Conflux eSpace. Todo en testnet hasta nuevo aviso. Sin escrow. Datos de envío y de factura solo al reclamar.
10. Sitio en inglés y español, primero celular, con Next.js sobre Vercel.
11. Repositorio público en la organización FGM Labs, con licencia MIT.
12. `Prenda` suma cuatro protecciones: perdón de guarda para todas las prendas a la vez, cambio de tesorería que la billetera nueva tiene que confirmar, una llave que solo puede pausar, y un reclamo que lleva el número del pedido.
13. Un drop que ya abrió se puede cerrar para dejar de vender lo que queda.
14. Una publicación de reventa dura como máximo 30 días. Una oferta de compra, también.

Las decisiones 12 a 14 son del 26/11/2026. El dueño las aprobó aclarando que, mientras todo esté en testnet, se pueden corregir.

Sobre las palabras: hasta el 05/12/2026 este archivo decía "oferta" cuando un dueño ponía su prenda en venta. Desde que existen las ofertas de compra, eso se llama **publicación** (la hace quien vende) y **oferta** es la de quien quiere comprar. Las revisiones anteriores al 06/12/2026 quedaron escritas con la palabra de antes.
- Lista llena de ofertas del Mercado nuevo (06/12/2026, el dueño eligió la opción A, la recomendada): se deja como está y se vigila. Si alguna vez alguien la bloquea con ofertas que nadie puede aceptar, se reemplaza el Mercado, como ahora. La auditoría externa lo mira antes de mainnet. Las otras opciones eran guardar la plata de las ofertas en el contrato o armar la lista en un servicio propio. La versión del Mercado para mainnet suma igual el número de versión por oferta (sexta revisión).

## Números por definir

Se cargan por drop. En testnet se usan valores de prueba.

- Meses de guarda gratis, valor de la cuota y máximo acumulado.
- Cuántas horas dura la ventana anticipada y cuánto $FGM hace falta para entrar en la foto.
- Direcciones de operador, tesorería, administración y pausa. La tesorería tiene que ser una billetera propia y no la dirección de depósito de un exchange: para cambiarla, la billetera nueva tiene que confirmar.

Se fijan al desplegar cada módulo y después no se pueden cambiar (para cambiarlos se despliega un módulo nuevo):

- `Venta`: precio mínimo de una prenda, tope máximo de guarda que puede poner un drop y demora mínima entre cargar un drop y que abra. El contrato no acepta menos de 24 horas, salvo en la testnet de Conflux eSpace y en la red simulada de las pruebas.
- `Mercado`: precio mínimo de una publicación o de una oferta, y la cuenta de la marca, que recibe el 3% (después solo esa misma cuenta puede pasarle el lugar a otra). La duración máxima de publicaciones y ofertas (30 días), los dos porcentajes y el máximo de 100 ofertas por diseño están escritos como constantes en el contrato.

Para la Fase 4:

- Quién paga el envío y los impuestos de aduana, y cómo.
- A qué países se envía.
- Qué pasa si un paquete se pierde después de quemar el NFT.
- Dominio donde va a vivir el sitio: `archivo.allka.com.ar`, creado el 02/12/2026. Por ahora muestra la versión de testnet.

## Diseño acordado para los contratos

- `Prenda` es el contrato permanente: guarda las reglas de guarda por drop, la lista de quién puede crear NFT (`Venta`) y la lista de Mercados autorizados, y hace el reclamo.
- El Mercado no es operador universal. Hace falta la aprobación normal del dueño (ERC-721); `Prenda` solo limita quién puede ejecutar transferencias. Un Mercado nuevo arranca sin poder sobre ningún NFT. Un Mercado apagado queda bloqueado para siempre, también si después se liberan las transferencias.
- Cuatro direcciones: operador (crea drops, no fija destinatarios de plata), tesorería (recibe; para cambiarla, la nueva tiene que confirmar), administración (interruptores; cambia de manos en dos pasos) y pausa (solo puede pausar).
- Drops: precio mínimo y guarda máxima en el contrato; apertura al menos 24 horas después de crear (el contrato lo exige fuera de la testnet); se puede cerrar en cualquier momento, antes o después de abrir; un número de NFT se vende una sola vez y un número quemado no se vuelve a crear.
- Entrada anticipada: la foto de saldos se publica como una raíz de Merkle por drop; cada billetera de la lista compra una prenda en la ventana anticipada.
- Compra con precio esperado y nombrando el drop; reclamo con guarda máxima aceptada; aprobaciones por el monto exacto; los contratos cobran solo de quien llama y nunca tienen saldo.
- Publicaciones: al comprar se verifica que el vendedor siga siendo el dueño; una publicación deja de valer si el NFT cambió de manos, si venció, si el vendedor le quitó al Mercado el permiso sobre todos sus NFT o si se le quitó el permiso de ese NFT; no revive; precio mínimo; comisión constante (2% en el primer Mercado; 3% para la marca y 2% para la tesorería en el nuevo).
- Guarda: período gratis desde la venta original; una cuota por cada 30 días cumplidos después; máximo obligatorio por drop; la administración solo puede bajarla, a una prenda o a todas a la vez, y cada perdón llega como mucho a dos años desde ese momento. Si la guarda es cero, el reclamo no llama al token.
- Reclamo: antes de la quema el sitio valida el país y guarda los datos de envío con un número de pedido; la quema nombra ese número; el pedido se confirma solo desde el evento de quema en la cadena; los datos se pueden corregir hasta el despacho, con la firma de la billetera que quemó; se despacha con el bloque finalizado.
- La pausa frena compras y reventa. Los reclamos no se pausan. Pausar lo pueden hacer la administración y la llave de pausa; reanudar, solo la administración.
- No se usa EIP-3009 en la versión 1. Para la Etapa 2 se usaría la variante que solo puede ejecutar quien recibe (`receiveWithAuthorization`).
- No hay publicaciones reservadas para un comprador.
- Datos del NFT sellados con una huella al crear el drop.
- Datos personales: mínimos, cifrados, panel con doble factor, borrado después de la entrega, nada en la cadena.

Límites conocidos, sin agregar maquinaria: el candado de transferencias no impide vender la billetera entera ni usar una billetera-contrato como envoltorio; quien tenga la billetera comprometida no puede mover el NFT a otra; con un derecho que no vence, la prenda de quien perdió su billetera queda guardada para siempre.

## Cómo quedó `Prenda`

Decisiones tomadas al escribirlo. Las que dicen "a confirmar" son propuestas del equipo técnico que el dueño todavía no vio una por una; se repasan con él antes de mainnet.

- Reclama solo el dueño del NFT. Ni un Mercado con permiso, ni la administración, ni el módulo de venta pueden reclamar por él.
- La guarda de cada NFT (tiempo gratis, cuota y tope) se fija al venderlo y queda guardada en `Prenda`. El tiempo gratis corre desde ese momento.
- Perdonar guarda es dar más tiempo gratis: la fecha solo puede avanzar. Se puede perdonar a una prenda o a todas a la vez; el perdón para todas alcanza también a las prendas que se vendan después. Es la salida si USDT0 dejara de funcionar para este contrato, porque con la guarda en cero el reclamo no toca el token. Como cada perdón llega como mucho a dos años (ver abajo), mientras dure el problema hay que renovarlo antes de que venza.
- A confirmar: cada perdón llega como mucho a dos años desde el momento en que se da. Se puede renovar cuantas veces haga falta. El tope está para que una fecha mal escrita (por ejemplo, en milisegundos en vez de segundos) no regale la guarda para siempre, cosa que no se podría deshacer.
- La moneda de la guarda queda fija al desplegar. La tesorería vive en `Prenda` y los módulos `Venta` y `Mercado` la leen de ahí: un solo cambio alcanza a todo.
- La tesorería cambia en dos pasos: la administración propone y la billetera nueva confirma. Hasta que confirme, la plata sigue yendo a la tesorería anterior. Una dirección que nadie controla nunca llega a ser tesorería, porque nadie puede confirmar por ella. Si la dirección está mal escrita pero es de alguien (otra billetera propia, por ejemplo), esa persona sí podría confirmar: hay que revisarla antes.
- La llave de pausa solo puede pausar. No puede reanudar ni usar ningún otro interruptor. La nombra y la quita la administración.
- El reclamo lleva el número del pedido y lo deja escrito en el aviso de la quema. El contrato no lo revisa: lo usa el servidor para unir la quema con los datos de envío. Queda público para siempre, así que tiene que ser un número sin significado, nunca datos personales ni algo calculado a partir de ellos.
- Cada NFT cuenta cuántas veces cambió de manos. El Mercado lo va a usar para descartar publicaciones hechas por un dueño anterior.
- El NFT se crea sin pasarle el control al comprador en medio de la compra (`_mint` y no `_safeMint`).
- Un NFT no se puede crear ni enviar a la dirección del propio contrato: ahí quedaría perdido.
- Cada módulo de venta y cada Mercado tiene que declarar que fue hecho para este contrato. Es una traba contra registrar por error otra dirección, y hace que la administración no pueda registrar (y después bloquear) billeteras o contratos ajenos.
- El aviso que deja cada NFT al crearse dice qué módulo lo creó.
- `Prenda` lleva dos cuentas de permisos quitados: cuántas veces un dueño le quitó a alguien el permiso sobre todos sus NFT, y cuántas veces se le quitó a alguien el permiso de un NFT puntual (al borrarlo o al dárselo a otro). El Mercado guarda las dos con cada oferta y la descarta si alguna cambió. Quitarle al Mercado el permiso general retira para siempre todas las ofertas de ese dueño en ese Mercado; quitarle el permiso de un NFT retira solo la oferta de ese NFT.
- A confirmar: permisos más estrictos que en un NFT común. Solo los da el dueño, solo a quien puede mover NFT (con las transferencias cerradas, solo a un Mercado autorizado), y un Mercado apagado pierde los que tenía, también a la vista de quien consulte el contrato.
- A confirmar: la dirección web de los datos de los NFT se puede cambiar; lo que no se puede cambiar es la huella de los datos de cada NFT.
- A confirmar: la administración no se puede abandonar, para que el contrato nunca quede sin nadie que pueda pausar o cambiar la tesorería.

Cómo se probó:

- Tests de cada función, incluidos los caminos que deben fallar, con valores al azar para la guarda y el reclamo.
- Dueños que son contratos en vez de billeteras comunes, un token de pago que bloquea cuentas (como puede hacer el emisor de USDT0) y otro que intenta colarse en medio de un reclamo.
- Secuencias al azar de miles de operaciones (ventas, reventas, permisos dados y quitados, reclamos, pausas, perdones, cambios de tesorería) que comparan el contrato contra una contabilidad aparte después de cada paso. Esa contabilidad no le pregunta nada al contrato para decidir qué tiene que pasar.
- Además se rompe el contrato a propósito, una regla por vez, para comprobar que algún test lo nota.

### Revisión independiente de `Prenda` (26/11/2026)

La hizo un revisor aparte, que no vio cómo se escribió el contrato. No encontró fallas críticas ni altas. Encontró una media y varias menores. No reemplaza a la auditoría externa.

Corregido:

- Media: un Mercado con permiso podía pasarle ese permiso a otra dirección, y un Mercado apagado seguía pudiendo hacerlo. Si ese Mercado fallaba o era malicioso, alcanzaba para mover NFT ajenos. Ahora los permisos los da solo el dueño y un Mercado apagado pierde los que tenía.
- Un NFT enviado al propio contrato quedaba perdido. Ahora ese envío se rechaza.
- El aviso de creación de cada NFT no decía qué módulo lo creó. Ahora lo dice.
- Pedir solo que un módulo "sea un contrato" era una traba débil, y dejaba a la administración registrar y bloquear cualquier contrato. Ahora cada módulo declara para qué contrato fue hecho.
- Tests: el revisor mostró 14 cambios al contrato que los tests originales no notaban. Se sumaron tests para todos, más los de la lista de arriba.

Protecciones que propuso el revisor. El dueño las aprobó el 26/11/2026 y ya están en el contrato, con sus tests:

1. Perdón general de guarda. Si el emisor de USDT0 bloqueara la dirección de `Prenda`, o si USDT0 dejara de funcionar, los reclamos con guarda quedan frenados. Antes la única salida era perdonar prenda por prenda; ahora hay un perdón para todas a la vez. Desde la tercera revisión ese perdón llega como mucho a dos años y hay que renovarlo mientras dure el problema.
2. Cambio de tesorería en dos pasos: la billetera nueva tiene que confirmar. Evita mandar la plata a una dirección mal escrita. Pide que la tesorería sea una billetera propia y no la dirección de depósito de un exchange.
3. Una llave que solo puede pausar, para no depender de la llave guardada en una emergencia.
4. El reclamo lleva el número del pedido. Ata la quema a los datos de envío sin depender de una firma, que algunas billeteras-contrato no pueden dar.

Decisiones que quedan abiertas. Ninguna frena la versión 1 en testnet, pero hay que tomarlas antes de mainnet porque `Prenda` después no se puede cambiar:

1. Un tope de guarda fijo dentro de `Prenda`, además del que tenga `Venta`.
2. Qué cubre exactamente la huella de cada NFT. Se define junto con el catálogo, en la Fase 2.
3. Extras opcionales: aviso de cambio de datos (ERC-4906), datos de la colección y cantidad total de NFT.
4. Un rescate para tokens enviados por error al contrato.

Límites conocidos que se suman:

- Que un módulo declare para qué contrato fue hecho no prueba que sea seguro. Cada módulo necesita su propia revisión. Tampoco dice si es un módulo de venta o un Mercado: la administración podría registrar uno en el lugar del otro.
- Un módulo de venta retirado se puede volver a habilitar, y entonces sus drops abiertos vuelven a vender. Antes de retirar un módulo conviene cerrar sus drops.
- El contador de cambios de manos también cuenta un movimiento que deja el NFT en el mismo dueño.
- Un perdón de guarda con la fecha mal escrita no se puede deshacer, aunque desde la tercera revisión no puede pasar de dos años. El error siempre queda a favor de quien tiene la prenda. En el perdón para todas pesa más, porque alcanza también a las prendas que se vendan después: el panel de administración tiene que armar la fecha y mostrarla antes de firmar.
- Quien tenga la llave de pausa puede pausar una y otra vez. Si se pierde o la roban, la administración la quita.
- El número de pedido no prueba nada por sí solo: cualquiera puede copiar el de otra persona en su propia quema. El servidor tiene que comprobar a la vez el número, el NFT y la billetera que quemó.
- Si compra un contrato que después no puede operar, su NFT queda trabado. Es responsabilidad de ese comprador.
- La llave de administración también es la llave del stock sin vender: quien la tenga puede sumar un módulo de venta falso, crear NFT y reclamarlos.

Para tener en cuenta en la Etapa 2 (tarjeta): no hay forma de quitar un NFT después de un contracargo, y pagar la guarda con tarjeta implica que FGM la perdone en la cadena. Además, `Venta.buy` le entrega el NFT a quien paga, y mientras las transferencias estén cerradas el NFT no se puede pasar después a otra billetera. Un proveedor de checkout que paga con su propia billetera necesitaría comprar a nombre del cliente: eso pide un módulo de venta nuevo (se puede sumar sin tocar `Prenda`), según cómo llame al contrato el proveedor que elija Conflux.

Pendientes que salieron al escribirlo:

- Fase 4: antes de despachar, el servidor tiene que comprobar que el NFT quemado nació de una venta oficial (el aviso de creación dice qué módulo lo creó), además de que la quema esté finalizada.
- Fase 4: el servidor une cada quema con su pedido comprobando a la vez el número de pedido, el NFT y la billetera. Una quema hecha por fuera del sitio llega sin número de pedido: tiene que poder completarse después, con la firma de esa billetera.
- Fase 4: el panel de administración arma las fechas de los perdones de guarda y muestra en claro qué se va a firmar.
- Antes de mainnet: la dirección de administración debería ser una billetera de varias firmas, y hay que vigilar los avisos de cambios de administración (tesorería, módulos de venta y Mercados nuevos).

## Cómo quedaron `Venta` y `Mercado`

`Venta` (la venta primaria):

- Un drop es una lista de prendas, cada una con su número, su precio y la huella de sus datos, más las fechas y las reglas de guarda. Una vez cargado no se puede cambiar.
- Un drop se puede cerrar en cualquier momento, antes o después de abrir. Lo cierran el operador o la administración. Lo que ya vendió queda vendido; lo que no vendió deja de estar en venta y puede ir a un drop nuevo, que espera la demora mínima como cualquier otro. Una prenda que vuelve a salir puede hacerlo con otro precio, otra guarda y otra huella, y con turnos anticipados nuevos.
- Comprar cobra y crea el NFT en la misma operación: el precio va directo de la billetera del comprador a la tesorería. Si algo falla, no pasa nada de las dos cosas.
- Quien compra dice el número del drop en el que vio la prenda y el precio que vio. Si la prenda ahora está en otro drop, la compra no se hace: así nadie compra con una guarda o unos datos distintos de los que tenía a la vista.
- Entrada anticipada: durante esa ventana compra solo quien esté en la foto, una prenda por billetera y por drop. Una compra que falla no gasta el turno.
- No tiene administración propia: sigue a la de `Prenda`, que solo nombra al operador. La tesorería, la moneda y la pausa son las de `Prenda`.
- El contrato rechaza un drop que abra antes de la demora mínima, precios por debajo del mínimo, guardas por encima del tope y números ya usados o que estén en otro drop.
- La demora mínima se fija al desplegar. El contrato no acepta menos de 24 horas, salvo en la testnet de Conflux eSpace y en la red simulada de las pruebas, donde se usa una corta para probar.
- Una prenda que este módulo vendió no puede volver a un drop, ni siquiera mientras se la está cobrando.

`Mercado` (la reventa), como quedó el 06/12/2026. El que está en la testnet desde el 28/11/2026 es el anterior: 98% al vendedor y 2% a la tesorería, sin ofertas de compra.

- El NFT se queda en la billetera de su dueño hasta que se vende, y la plata de quien ofrece se queda en la suya. El contrato nunca tiene plata ni NFT.
- Hay dos formas de acordar un precio. Publicar: el dueño pide un precio y quien lo paga se lleva el NFT. Ofertar: un comprador ofrece un precio por un diseño (cualquiera de las prendas creadas con la misma huella) y el dueño de una de esas prendas lo acepta.
- Para publicar o para aceptar una oferta hay que haberle dado permiso al Mercado antes. Publicar de nuevo cambia la publicación. Publicaciones y ofertas duran como máximo 30 días.
- Cada venta reparte el pago en el momento: 95% al vendedor, 3% a la cuenta de la marca y 2% a la tesorería. Los dos porcentajes están escritos como constantes y no hay nadie que administre el contrato: no se pueden cambiar. Si un precio no da porcentajes exactos, se redondea a favor del vendedor. Cada parte va a la cuenta que esté vigente en el momento en que se paga.
- La cuenta de la marca solo la puede pasar a otra la propia cuenta, en dos pasos: propone y la nueva acepta. Sirve si el emisor de USDT0 bloqueara esa cuenta: se cambia sin tener que reemplazar el Mercado. No puede ser el propio Mercado, el contrato de las prendas ni el token de pago.
- Una publicación deja de valer si el NFT cambió de manos (aunque después vuelva al vendedor), si venció, si el vendedor la retira, si el vendedor le quitó al Mercado el permiso sobre todos sus NFT o si se le quitó al Mercado el permiso de ese NFT. Una publicación que dejó de valer no revive: hay que publicar de nuevo.
- Una oferta dice el precio, hasta cuándo vale, qué números de prenda acepta (de tal a tal) y lo máximo que puede llegar a costar la guarda de la prenda: el tope de sus reglas de guarda, no lo que debe ese día. Cada billetera tiene como mucho una oferta por diseño. Una oferta compra una sola prenda.
- Los números de prenda no se repiten nunca. Una oferta por números de prendas que ya existen no se puede llenar con una prenda creada después, ni aunque tenga la misma huella. Y con el tope de guarda, quien oferta sabe lo máximo que le puede costar pedir la prenda. Es la respuesta a lo más importante que encontró la quinta revisión (ver abajo).
- Para cambiar una oferta, la billetera dice el precio de la que tiene puesta. Si ya no es esa (la tomaron, la retiró o la cambió desde otro lado), el cambio no se hace. Sin esto, un cambio mandado justo cuando alguien aceptaba la oferta anterior quedaba como una oferta nueva, y esa billetera podía terminar comprando dos prendas.
- Solo el dueño de la prenda puede aceptar una oferta, indicando el precio que vio: si quien ofertó lo cambió, la venta no se hace. Si esa prenda estaba publicada, la publicación se va con la venta.
- Cada diseño tiene como máximo 100 ofertas a la vez. Mientras hay lugar, entra cualquiera. Con la lista llena, una oferta nueva tiene que tener la plata y el permiso en ese momento, y ocupa el lugar que elige el contrato, nunca quien llama: el de una oferta que no se puede tomar (vencida, o sin saldo o sin permiso), si hay alguna; si no, el de la más baja, y solo si la nueva es más alta. "Que no se puede tomar" mira solo el vencimiento, el saldo y el permiso: ver el límite conocido de la lista llena, más abajo.
- El contrato deja consultar sin otro servicio: si la publicación de una prenda se puede tomar ahora (`isListingLive`, que no mira la pausa) y las ofertas de un diseño, con si cada una tiene la plata detrás (`bidsOf`). El sitio arma la pantalla de reventa con esas consultas, sin leer registros de eventos: los nodos públicos de Conflux los limitan y los podan.
- Cuánto cuesta, medido con operaciones de verdad en la red simulada (`test/FullList.ts`): la oferta que tiene que hacerse lugar en una lista de 100 ofertas con plata usa 1,23 millones de gas, y leer las 100 ofertas de un diseño, 1,67 millones. Es poco al lado del cupo de la red (ver "Datos técnicos verificados"). El contrato compilado pesa 11.583 bytes, de un máximo de 24.576.
- Límite conocido: una oferta sigue abierta hasta que vence o se retira, aunque en el medio la billetera se haya quedado sin saldo o sin permiso. Si esa billetera vuelve a autorizar USDT0 para otra cosa (por ejemplo, otra compra), la oferta vieja se puede volver a aceptar. El sitio avisa antes de autorizar y muestra cada oferta propia con su estado y un botón para retirarla. No se resuelve en el contrato sin custodiar la plata.
- Límite conocido: una oferta sin la plata detrás solo conserva su lugar mientras la lista tenga lugar. Quien autoriza montos exactos se queda sin permiso después de cada compra, así que en una lista llena sus otras ofertas pueden perder el lugar. Tiene que volver a ofertar.
- Límite conocido, de la sexta revisión: el contrato no sabe si existe una prenda que una oferta acepte, y no guarda la plata. Por eso alguien con mucha plata puede llenar la lista de un diseño con ofertas que nadie puede aceptar (por números de prenda que no existen, o con un tope de guarda más bajo que el de todas las prendas): esas ofertas cuentan como que "se pueden tomar", sacan a las reales más bajas y no dejan entrar ofertas por debajo de las suyas. Necesita 100 veces el precio, sin gastarlo, y con la misma plata bloquea todos los diseños. Con plata prestada por un instante (un préstamo que se devuelve en la misma operación) puede además sacar las ofertas más bajas de una lista llena. Nadie pierde plata: se pierden lugares en la lista, y quien quedó afuera vuelve a ofertar. El sitio no muestra las ofertas que ninguna prenda del catálogo de ese diseño puede llenar. El dueño decidió el 06/12/2026 dejarlo así y vigilar (ver "Decisiones tomadas").
- Límite conocido, de la sexta revisión: decir el precio de la oferta puesta protege un cambio, no una oferta nueva. Si una billetera manda dos veces la misma primera oferta y en el medio alguien acepta la primera, la segunda vale como otra oferta y esa billetera puede terminar comprando dos prendas. Hace falta firmar dos veces en la billetera. Se corrige con un número de versión por oferta en la próxima versión del contrato (ver "Reventa (Fase 3)").
- Límite conocido: los porcentajes se calculan sobre el precio declarado. Dos personas que se pongan de acuerdo por fuera pueden declarar el precio mínimo y pagarse el resto aparte; con una oferta lo pueden hacer sin que un tercero se meta. Pasa en cualquier mercado. Lo mínimo que paga una venta es el 5% del precio mínimo. Conviene mirar las ventas hechas justo al precio mínimo.
- Límite conocido: entre las prendas que una oferta acepta, quien vende elige cuál entrega, y le conviene entregar la que más guarda debe. Quien oferta paga como mucho el tope de guarda que aceptó. Propuesta sin decidir: que la oferta pueda pedir además "guarda gratis hasta tal fecha" (ver "Reventa (Fase 3)").
- Límite conocido: que una oferta figure con la plata detrás no garantiza que se pueda cobrar si el emisor de USDT0 bloqueó a quien ofertó.
- Límite conocido: si el emisor de USDT0 bloqueara la dirección de `Venta` o de `Mercado`, ese módulo deja de poder cobrar. La salida es desplegar uno nuevo.
- Límite conocido: la pausa no detiene el reloj. Una pausa que cubra la ventana anticipada de un drop la consume, y las ofertas de reventa siguen venciendo.
- Límite conocido: el turno anticipado es una prenda por billetera y por drop. Si una colección se parte en varios drops, cada billetera de la foto tiene un turno en cada uno.
- Límite conocido: las fechas de un drop no tienen tope. Un drop con la fecha pública mal escrita queda abierto solo para la foto; se arregla cerrándolo y cargándolo de nuevo.

Cómo se probaron: tests de cada función con sus caminos de falla, un token de pago que bloquea cuentas, otro que responde "no" en vez de fallar y otro que le pasa el control al comprador, al vendedor y a la tesorería en medio de una compra, y secuencias al azar sobre los tres contratos juntos que siguen cada peso: qué tiene que tener cada billetera y qué tiene que haber recibido la tesorería. Además, en TypeScript: el recorrido completo (dos personas compran, se revenden un NFT, una reclama, se carga un drop nuevo, se cierra un drop abierto, y lo que no debe poder hacerse falla), una foto de saldos armada con la librería real de OpenZeppelin y el módulo de despliegue.

Los tres contratos también se rompieron a propósito, una regla por vez, con variantes propias y de los revisores. Con el código de la Fase 1, después de la cuarta revisión: 396 variantes (187 de `Prenda`, 119 de `Venta` y 90 de `Mercado`). Los tests detectan 394. Las dos que quedan no cambian nada: en `Mercado` se comprueba dos veces que el NFT siga en manos del vendedor, y sacar una de las dos comprobaciones da el mismo resultado; en `Venta`, leer los datos de la prenda después de cobrar en vez de antes da el mismo resultado mientras siga la otra protección (no volver a cargar una prenda vendida), y sacar las dos a la vez sí lo detectan los tests.

Al cierre de la Fase 1 había 378 tests: 362 en Solidity y 16 en TypeScript.

Con el Mercado nuevo (06/12/2026) hay 559 tests: 535 en Solidity y 24 en TypeScript. Lo que se sumó:

- Tests de cada regla nueva con sus caminos de falla: el reparto en tres, el traspaso de la cuenta de la marca, las ofertas (hacerlas, cambiarlas, retirarlas, aceptarlas), los números que acepta una oferta, el tope de guarda, la lista de ofertas y la lista llena, y las consultas.
- El token de pago que le pasa el control a una de las partes en medio de un cobro, ahora también con una cuenta "a guion" que hace lo que se le indique en el momento elegido: el vendedor que intenta vender la misma prenda por los dos caminos a la vez, la cuenta de la marca y la tesorería actuando mientras cobran, quien ofertó actuando en cada uno de sus tres pagos, y quien reclama una prenda con guarda e intenta venderla ya quemada.
- Las secuencias al azar sobre los tres contratos ahora hacen ofertas (con números y topes de guarda variados, un mismo diseño repartido en dos drops, cambios de oferta que nombran un precio equivocado), las aceptan o las ven rechazar, y comparan el motivo exacto de cada rechazo, la lista completa de ofertas y si cada publicación se puede tomar contra una contabilidad aparte. También dejan propuestas de cambio de la cuenta de la marca esperando mientras siguen las ventas.
- En TypeScript: el recorrido completo suma una oferta que se sube y se acepta; el reemplazo del Mercado con una venta real por el Mercado nuevo y la comprobación de que el viejo ya no vende; y una lista llena armada con 100 billeteras para medir el gas.
- Variantes rotas a propósito del Mercado nuevo: las 70 del quinto revisor (los tests detectaban 66; de las 4 restantes, 3 ahora se detectan con tests nuevos y la otra era igual al código original) y 17 propias sobre la lista llena y el cambio de oferta, todas detectadas. Las del sexto revisor están en su sección.

La corrida larga de tests (`--test-profile deep`), con muchos más casos al azar, también pasa con el Mercado nuevo (06/12/2026, unos 13 minutos). Los cambios de la sexta revisión en el contrato son solo comentarios; la parte de las secuencias al azar, que sí cambió, se volvió a correr en largo sobre el código final y pasa.

El despliegue de los cuatro contratos (con el token de prueba) se probó en una red simulada.

### Segunda revisión independiente (26/11/2026)

La hizo otro revisor aparte, sobre `Venta`, `Mercado`, las correcciones de `Prenda` y los tres contratos juntos. No encontró fallas críticas ni altas, ni ninguna forma de robar o trabar plata o NFT. Encontró dos problemas medios y varios menores. No reemplaza a la auditoría externa.

Corregido:

- Medio: una oferta de reventa podía revivir. Si el vendedor le quitaba el permiso al Mercado creyendo que así retiraba la oferta, y semanas después se lo volvía a dar (por ejemplo, para vender otra prenda), la oferta vieja volvía a poder tomarse al precio viejo. Ahora quitarle un permiso al Mercado mata para siempre las ofertas hechas con ese permiso. Para eso `Prenda` lleva la cuenta de los permisos quitados (desde la tercera revisión, en dos cuentas: ver más abajo).
- Medio: un drop abierto no se podía frenar. Con la llave del operador robada, alguien podía cargar prendas reales al precio mínimo, con una ventana anticipada solo para sus billeteras, y si nadie lo notaba antes de abrir ya no había forma de pararlo. Ahora el operador y la administración pueden cerrar un drop en cualquier momento (era además la decisión 13 del dueño).
- Menor: la compra fijaba solo el precio. Ahora también nombra el drop.
- Menor: la duración máxima de una oferta se podía desplegar con cualquier valor. Ahora son 30 días fijos en el contrato.
- Menor: un Mercado apagado seguía figurando con el permiso de un NFT puntual. Ya no figura, y no acepta ofertas nuevas.
- El módulo de despliegue de prueba no estaba atado a una red de prueba. Ahora el token de prueba se niega a desplegarse fuera de la testnet de Conflux eSpace y de la red simulada (al principio solo se negaba a la mainnet; se ajustó después de la tercera revisión), y la mainnet se quitó de la configuración hasta que el dueño decida ir.
- Tests: el revisor mostró 19 cambios a `Venta` y `Mercado` que los tests no notaban. Se sumaron tests para todos. Las secuencias al azar ahora mueven NFT por un segundo Mercado, reutilizan números de prendas, dan y quitan permisos y llevan su propia cuenta de permisos y pausas. Las caminatas largas se partieron en varias cortas, porque una caminata larga que fallaba se quedaba sin memoria antes de decir qué había fallado.

Lo que la revisión señaló y no se cambió, con su motivo:

- Fechas de un drop sin tope: con el cierre de drops, una fecha mal escrita ya tiene arreglo. Queda como límite conocido.
- Demora mínima de apertura sin piso en el contrato: en testnet hace falta una demora corta. (Cambió después de la tercera revisión: el contrato ahora exige 24 horas fuera de la testnet.)
- Tamaño de un drop: cargar cada prenda cuesta gas. Según la estimación del revisor, unas 100 prendas rondan los 9,3 millones de gas en eSpace. El panel tiene que limitar cuántas prendas entran en un drop, y el número se mide en testnet.

Para la Fase 2 y la Fase 3 (sitio):

- El sitio tiene que mostrarle al vendedor qué ofertas suyas siguen valiendo. Propuesta a decidir en la Fase 3: una consulta en `Mercado` que diga si una oferta se puede tomar ahora.
- El servidor tiene que comparar cada drop nuevo con el catálogo, no solo mirar qué módulo creó el NFT: con la llave del operador robada, un drop falso sale del módulo oficial.
- El sitio no tiene que mostrar en venta una prenda cuyo número ya está usado (cuarta revisión).

Sin verificar todavía, porque hace falta la red real: el gas por transacción y las reglas de eSpace, y el comportamiento del USDT0 real.

### Tercera revisión independiente (27/11/2026)

La hizo un tercer revisor aparte, sobre todo lo que cambió después de las dos primeras: las cuatro protecciones de `Prenda`, la cuenta de permisos quitados, el cierre de drops y las demás correcciones. No encontró fallas críticas, altas ni medias. Encontró tres menores y varias observaciones. No reemplaza a la auditoría externa.

Corregido:

- Menor: si la tesorería y el operador fueran la misma cuenta, y si alguna vez USDT0 le pasara el control a quien recibe en medio de un pago, esa cuenta podía cerrar el drop durante la compra y cargar la misma prenda en un drop nuevo con otros datos. El comprador pagaba lo del drop que vio y el NFT salía con la huella de otro. Ahora `Venta` lee todo lo de la prenda antes de cobrar y no deja volver a cargar una prenda que ya vendió, ni siquiera mientras se la está cobrando. Hay un test que hace exactamente ese ataque.
- Menor: un perdón de guarda no tenía tope, y una fecha mal escrita no se puede deshacer. Ahora cada perdón llega como mucho a dos años desde que se da, y se puede renovar (a confirmar con el dueño).
- Menor: la demora mínima de apertura no tenía piso en el contrato. Ahora el contrato no acepta menos de 24 horas, salvo en la testnet de Conflux eSpace y en la red simulada de las pruebas.
- Observación: la cuenta de permisos quitados era una sola por dueño y Mercado, así que quitar el permiso de UN NFT mataba todas las ofertas de ese dueño. Ahora son dos cuentas: la del permiso general, que mata todas las ofertas del dueño en ese Mercado, y la de cada NFT, que mata solo la oferta de ese NFT.
- Observación: algunos textos decían más de lo que hace el código (que una tesorería mal escrita "nunca" recibe la plata, cómo se cuentan los permisos, las 24 horas). Corregidos aquí, en la arquitectura y en `SECURITY.md`.
- Observación: el aviso de creación de cada NFT (`Minted`) muestra la fecha de guarda gratis propia de la prenda, no la del perdón para todas; la que vale es la que devuelve `storageTermsOf`. Quedó escrito en el contrato. La forma de los avisos de creación y de reclamo, que va a leer el servidor, ahora está fijada por tests.
- Observación: el token de prueba solo se negaba a la mainnet de Conflux. Ahora solo acepta la testnet de Conflux eSpace y la red simulada, y hay un test de que el módulo de despliegue se frena en cualquier otra red sin crear nada.
- Tests: el revisor mostró 20 cambios al contrato que los tests no notaban. Se sumaron sus tests, adaptados a las dos cuentas, y otros propios. Las secuencias al azar ahora llevan su propia cuenta de fechas de guarda, cuotas y tesorería, en vez de leerlas del contrato, y prueban ofertas hechas con el permiso de un solo NFT.

Lo que la revisión señaló y no se cambió:

- Un módulo de venta retirado se puede volver a habilitar. Queda como decisión abierta antes de mainnet.
- Quien tenga la llave de pausa puede volver a pausar después de cada reanudación. Límite conocido: si pasa, la administración le quita la llave. Hay un test que lo deja escrito.

Las correcciones de esta revisión las revisó a su vez un cuarto revisor aparte.

### Cuarta revisión independiente (27/11/2026)

La hizo un cuarto revisor aparte, sobre las correcciones de la tercera revisión. No encontró fallas críticas, altas ni medias, ni ninguna forma de robar o trabar plata o NFT, de revivir una oferta, de que un tercero mate la oferta de otro, o de que un comprador reciba algo distinto de lo que tenía el drop que nombró. Revisó las cinco correcciones contra el código de OpenZeppelin y las dio por correctas. Encontró dos puntos menores, que son decisiones de diseño, y varias observaciones. No reemplaza a la auditoría externa.

Decisiones para el dueño, antes de mainnet (no frenan la testnet):

1. El tiempo gratis de un drop no tiene tope. El operador puede, por error de tipeo, dar 49 años de guarda gratis (180 días con dos ceros de más), más de lo que la administración podría dar con un perdón. Favorece a quien tiene la prenda y no se puede deshacer una vez vendida; se ataja mirando el drop en las 24 horas antes de que abra y cerrándolo. Opciones: un tope de tiempo gratis en `Venta` (es barato, porque `Venta` se puede reemplazar) o dejarlo como límite conocido. Hay un test que deja escrito cómo se comporta hoy.
2. Con el tope de dos años, el perdón para todas ya no es una salida permanente si USDT0 dejara de funcionar para `Prenda`: hay que renovarlo antes de que venza, y si se pierde la llave de administración los reclamos con guarda quedan frenados. Opciones: aceptarlo con un recordatorio fijo; sumar una salida permanente aparte, sin fecha (para que no se pueda tipear mal); o un tope más largo solo para el perdón para todas. Hay un test que deja escrito cómo se comporta hoy.

Observaciones:

- Un módulo de venta sabe lo que vendió él, pero no lo que vende otro. Con dos módulos de venta y una tesorería que opera los dos, la prenda que se está cobrando en uno puede aparecer en un drop del otro. Nadie la puede comprar ahí (la compra falla y el comprador no paga), pero queda figurando en venta. El sitio tiene que ocultar toda prenda cuyo número ya está usado. Hay un test.
- Que `Venta` lea los datos de la prenda antes de cobrar no se puede ver en ningún test, porque con la otra corrección (no volver a cargar una prenda vendida) ya nada los puede cambiar durante el cobro. Queda como doble protección.
- Qué error devuelve un perdón para una prenda cuya fecha propia ya está más allá del tope no estaba fijado por ningún test. Se sumó.
- Una oferta también cae si se quita un permiso con el que no se había hecho (por ejemplo, se da y se quita el permiso del NFT sobre una oferta hecha con el permiso general). Es a propósito y falla del lado seguro; el sitio tiene que mostrar qué ofertas siguen valiendo.
- Las secuencias al azar de los tres contratos no abren las transferencias ni apagan el Mercado. Se sumó un test que compara una oferta, paso a paso, contra un modelo simple, también con transferencias abiertas, permisos a billeteras, terceros y el Mercado apagado; corre 256 secuencias en la corrida normal y 2.000 en la larga.
- Textos desactualizados: corregidos.

El revisor hizo 21 variantes propias del código: los tests detectaron 19, una más con el test nuevo, y la que queda es la de leer los datos antes de cobrar (ver arriba).

### Quinta revisión independiente (06/12/2026)

La hizo un quinto revisor aparte, que no vio cómo se escribió el código, sobre la primera versión del Mercado nuevo (regalía y ofertas de compra, commit `018df80`). No encontró fallas críticas ni altas. Encontró una media, cuatro menores y cuatro observaciones, y mostró cuatro variantes rotas a propósito que los tests no notaban. No reemplaza a la auditoría externa.

Corregido:

- Media: una oferta era "por una huella", y nada ata una huella a un drop, a unas reglas de guarda ni a una cantidad de prendas. Quien pudiera cargar un drop (el operador, o alguien con su llave) podía crear prendas nuevas con la misma huella, al precio mínimo y con la peor guarda, y vendérselas a todas las ofertas abiertas. En el ejemplo del revisor: 20 USDT0 de costo contra 275,50 cobrados a dos personas que habían ofertado por el diseño original. También podía pasar sin mala intención, con una reedición más barata del mismo diseño. Ahora la oferta dice qué números de prenda acepta y cuánto puede llegar a costar su guarda.
- Menor: el tope de guarda de una oferta miraba solo lo que la prenda debía en ese instante, así que se podía entregar una prenda un segundo antes de que empezara a deber. Ahora mira el tope de las reglas de guarda de la prenda.
- Menor (la parte que tiene arreglo): cambiar una oferta justo cuando alguien aceptaba la anterior podía terminar en dos compras. Ahora el cambio nombra la oferta que cambia. La otra parte, la oferta "dormida" que vuelve a valer cuando vuelve la autorización, no tiene arreglo sin custodiar la plata: queda como límite conocido, con el aviso del sitio.
- Menor, de operación: `scripts/create-test-drop.ts` desplegaba un sistema entero nuevo cuando no encontraba la carpeta del despliegue, también en una red pública. Ahora nunca despliega fuera de la red simulada o local: usa la carpeta, o la dirección conocida de la testnet, o se frena. Busca la carpeta desde la raíz del proyecto, se corra desde donde se corra.
- Observación: la cuenta de la marca podía ser el token de pago (por un error al desplegar), y ahí el 3% quedaba perdido para siempre. Ahora se rechaza.
- Tests: las variantes que no se notaban ahora tienen test (una billetera con permiso del dueño que vende su prenda a una oferta; la cuenta propuesta para la marca que propone antes de aceptar; cuál cuenta cobra si cambia en medio de una venta). Lo que el revisor marcó como débil se reforzó: el motivo de cada rechazo se compara con el del contrato; las secuencias al azar prueban el tope de guarda en cero, un diseño repartido en dos drops y una propuesta de cuenta de la marca que queda esperando; el ataque de quien ofertó desde adentro de su propio pago ahora falla por una sola razón, que no es el dueño; y el reemplazo del Mercado se prueba con una venta de verdad.

Lo que la revisión señaló y no se cambió, con su motivo:

- Los porcentajes se calculan sobre el precio declarado: ningún mercado lo evita del todo. Límite conocido.
- Los avisos de la cadena: el aviso de venta no dice el diseño, y una venta por oferta borra la publicación de esa prenda sin un aviso propio. Quien arme un índice necesita también los avisos de `Prenda`. El sitio no lee avisos. Se revisa cuando haga falta un índice.
- `ReplaceMarket.ts` puede dejar dos Mercados autorizados si falla su último paso (por ejemplo, si el Mercado anterior ya estaba apagado). El orden no se cambia, porque al revés habría un momento sin ningún Mercado. La guía ahora pide mirar el estado de los dos al terminar. La sexta revisión mostró cómo pasaba (correrlo de nuevo con las direcciones por defecto): ahora el módulo no tiene direcciones por defecto (ver su sección).
- Un NFT enviado a la dirección del Mercado después de liberar las transferencias queda perdido. Solo importa el día en que se liberen: queda anotado para ese día.
- Una propuesta de cambio de la cuenta de la marca no vence. Quien la hizo la puede retirar.
- El revisor propuso que una oferta pueda exigir además "guarda gratis hasta tal fecha", para que no le entreguen justo la prenda que más debe. Es una opción nueva para quien oferta: queda propuesta al dueño (ver "Reventa (Fase 3)").

Sobre la lista de ofertas, que el revisor no había visto escrita, opinó cómo tenía que ser: que el lugar que se pierde lo elija el contrato y no quien llama, que quien entra a una lista llena tenga la plata, y que la oferta que sale se borre con un aviso que nombre a su dueño. Así se hizo, y lo miró la sexta revisión.

### Sexta revisión independiente (06/12/2026)

La hizo un sexto revisor aparte, que no vio cómo se escribió el código, sobre lo que cambió en el Mercado nuevo después de la quinta (commit `9ab9119`: la lista llena, el cambio de oferta que nombra la oferta puesta y las consultas para el sitio) y sobre las reglas del relevo del sitio. No encontró fallas críticas ni altas, ni una forma de sacarle plata a nadie. Encontró dos medias, tres menores y cuatro observaciones, y armó un test para cada una. Se cortó una vez por un límite de uso y siguió desde donde estaba. No reemplaza a la auditoría externa.

Lo que encontró y qué se hizo:

- Media: ofertas que nadie puede aceptar, con la plata detrás, ocupan una lista llena y sacan a las reales (ver el límite conocido en "Cómo quedaron `Venta` y `Mercado`"). En su prueba, 100 billeteras con 100,0001 cada una sacaron 100 ofertas reales de entre 100 y 100,000099, y con la misma plata bloquearon otros dos diseños. El contrato no puede saber qué números de prenda existen, así que no hay un arreglo chico. Queda como límite conocido: el dueño decidió dejarlo así y vigilar (06/12/2026). Se corrigió lo que el contrato y los documentos prometían de más ("nadie la puede llenar de ofertas vacías"). El sitio ya no mostraba las ofertas por números fuera del catálogo del diseño ni las de un tope de guarda más bajo que el del diseño; una que solo acepte piezas ya reclamadas sí se mostraría.
- Media, de la misma raíz: el saldo se mira en un instante. Con plata prestada dentro de una sola operación, cinco cuentas de paso entraron a una lista llena, se fueron y devolvieron el préstamo: las cinco ofertas más bajas quedaron afuera aunque tenían su plata. Misma decisión que la anterior.
- Menor: una primera oferta mandada dos veces, con la primera aceptada en el medio, compra dos prendas (ver el límite conocido). Se corrige con un número de versión por oferta en la próxima versión del contrato; si el dueño elige cambiar la lista, va en el mismo cambio.
- Menor: `ReplaceMarket.ts`, corrido otra vez con sus direcciones por defecto, publicaba y autorizaba un tercer Mercado y después fallaba: quedaban dos autorizados. Corregido: el módulo ya no tiene direcciones por defecto y las de este cambio están en `ignition/parameters/chain-71-mercado-2.json`. Sin ese archivo se frena antes de hacer nada (test nuevo).
- Menor, leyendo el código: `scripts/create-test-drop.ts` cargaba un drop de prueba en cualquier red que tuviera un despliegue anotado; el día que exista mainnet, también ahí. Corregido: solo en la testnet (71) o en una red simulada o local.
- Observaciones: entre ofertas al mismo precio sale la primera de la lista, que no siempre es la más vieja, porque los lugares se reacomodan (comentario corregido). Un token de pago que fallara al consultar un saldo rompería la lectura de la página de la lista donde está esa oferta; con USDT0 no pasa. Quien ofertó puede aceptar su propia oferta con el 95% del precio, porque se paga a sí mismo; no le cuesta nada a nadie (comentario corregido). Y el relevo del sitio: mandó 90.000 pedidos agrupados torcidos a propósito contra el Multicall3 real y ninguno llegó a un contrato que no fuera del proyecto. Uno que apunta "hacia atrás" sí llevaría al Multicall3 a otro contrato, pero la librería del sitio no lo puede leer y el relevo lo rechaza: quedó fijado con un test, por si una versión nueva de la librería lo cambiara.

Variantes rotas a propósito: 96, todas en el código que cambió. Corrió 85: los tests detectaron 81 y las 4 restantes no cambian nada (por ejemplo, la lista nunca pasa de 100, así que preguntar "llegó a 100" o "es 100" da lo mismo). Las otras 11 las clasificó leyendo: 10 las detectan tests que ya existen y 1 no cambia nada.

Sobre los tests de secuencias al azar: no llegan a una lista llena (tienen cinco billeteras), ven siempre las ofertas sin permiso (ponen el permiso en cero después de cada operación) y leían la lista solo desde el principio. Ahora también la leen por páginas. La lista llena está cubierta por los tests con 100 billeteras, uno de ellos al azar; sumar más billeteras y ofertas con permiso a las secuencias queda pendiente.

También confirmó el gas de la lista llena (1,23 y 1,67 millones), que la lista nunca repite ni pierde una oferta, que `isListingLive` y la compra nunca discrepan (400 historias contadas) y que la lista se puede rearmar solo con los avisos de la cadena.

## Tecnologías

- Contratos: Solidity 0.8.38 con OpenZeppelin Contracts 5.6.1. Compilador, objetivo de EVM (`cancun`) y optimizador fijos en `hardhat.config.ts`.
- Herramienta: Hardhat 3. Tests en Solidity (unitarios y con valores al azar) y, cuando haga falta, en TypeScript con viem. Despliegue con Ignition. Claves en el almacén cifrado de Hardhat (`hardhat-keystore`), fuera del repositorio.
- Sitio (Fase 2): Next.js con TypeScript en Vercel; billeteras con wagmi y viem.
- Datos (Fase 2): Postgres y almacenamiento de archivos; proveedor a elegir verificando antes su documentación.

## Datos técnicos verificados

Volver a verificar antes de usarlos. Fecha de la verificación entre paréntesis.

- Conflux eSpace es compatible con EVM y funciona con Hardhat, Foundry, ethers y viem (19/11/2026). https://doc.confluxnetwork.org/docs/espace/Overview
- Testnet: chain ID 71, RPC `https://evmtestnet.confluxrpc.com`, explorador https://evmtestnet.confluxscan.org. Mainnet: chain ID 1030, RPC `https://evm.confluxrpc.com` (19/11/2026). https://doc.confluxnetwork.org/docs/espace/network-endpoints
- Finalidad: la etiqueta `finalized` corresponde a bloques finalizados por la cadena PoS y tarda unas 400 confirmaciones (19/11/2026). https://doc.confluxnetwork.org/docs/espace/build/transaction
- Diferencias de eSpace con Ethereum que tocan a este proyecto (26/11/2026): el número de bloque no sirve para medir tiempo (los contratos usan la hora del bloque); guardar un dato nuevo cuesta 40.000 de gas, el doble que en Ethereum; de una transacción se devuelve como máximo un cuarto del gas límite, así que el sitio tiene que calcular el gas ajustado; las transacciones de eSpace entran solo en algunos bloques y comparten un cupo de gas, lo que limita cuántas prendas entran en un drop cargado en una sola transacción; acepta transacciones EIP-1559 y EIP-7702. https://doc.confluxnetwork.org/docs/espace/build/evm-compatibility
- La actualización v3.0 de Conflux incluyó CIP-645, que alinea eSpace con el EVM (MCOPY, almacenamiento transitorio), y CIP-7702 (26/11/2026). https://github.com/Conflux-Chain/conflux-rust/releases/tag/v3.0.0
- USDT0 en eSpace mainnet: `0xAf37E8B6c9ED7F6318979F56Fc287d76C30847FF`, 6 decimales, acepta pagos autorizados por firma (EIP-3009). La página no da direcciones de testnet (19/11/2026). https://doc.confluxnetwork.org/docs/espace/tutorials/x402/
- USDT0, según la auditoría de OpenZeppelin del 29/01/2025: actualizable (no dice quién controla las actualizaciones); su dueño puede bloquear cuentas y quemar los fondos de una cuenta bloqueada; una cuenta bloqueada puede recibir, pero no puede enviar ni ejecutar transferencias por cuenta de otros; el rol del puente puede quemar cualquier saldo. La auditoría cubre la versión de Arbitrum y el contrato pensado para cadenas nuevas, y no menciona a Conflux: confirmar contra el contrato real (releída el 26/11/2026). https://www.openzeppelin.com/news/usdt0-audit
- Verificación del código en ConfluxScan desde Hardhat: API de testnet `https://evmapi-testnet.confluxscan.org/api/` y de mainnet `https://evmapi.confluxscan.org/api/` (26/11/2026). https://doc.confluxnetwork.org/docs/espace/tutorials/VerifyContracts
- Solidity: se eligió la 0.8.38 (publicada el 22/10/2026) con pragma exacto; un repaso de seguridad del 06/11/2026 la da como la única versión sin errores conocidos (26/11/2026). https://guardian.security/blog/which-solidity-version-to-use/
- OpenZeppelin Contracts: la versión auditada que instala npm es la 5.6.1 (26/11/2026). https://docs.openzeppelin.com/contracts/5.x
- Librería `@openzeppelin/merkle-tree` 1.0.8, para armar la foto de saldos: las hojas llevan doble hash y van ordenadas, que es lo que espera `Venta`. Comprobado con un test que arma la foto con la librería y compra con sus pruebas (26/11/2026). https://github.com/OpenZeppelin/merkle-tree
- Hardhat 3 es estable; versión instalada 3.23.0; pide Node.js 22.13 o posterior (26/11/2026). https://hardhat.org/docs/getting-started
- Nodos públicos de Conflux (Confura), nivel gratuito (06/12/2026): menos de 50 pedidos por segundo y menos de 100.000 por día en total; menos de 5 por segundo de lecturas a contratos (`eth_call`), y lo mismo de consultas de registros (`eth_getLogs`), de bloques y de operaciones; un pedido que tarda más de 3 segundos se corta; `eth_getLogs` devuelve como mucho 10.000 registros y los registros viejos pueden estar podados. El nivel pago admite menos de 50 lecturas por segundo y un millón de pedidos por día. La página no dice si el límite se cuenta por dirección IP ni cuánto gas admite una lectura. https://doc.confluxnetwork.org/docs/espace/network-endpoints
- Cupo de gas de eSpace (06/12/2026): la documentación vigente de Conflux da 30 millones de gas para todas las operaciones de eSpace de un bloque (la mitad del cupo del bloque, que subió de 30 a 60 millones con la versión 2.4). Copias anteriores de la misma documentación daban 15 millones. No se midió en la red cuánto puede pedir una operación sola: confirmarlo antes de apoyarse en el número. La operación más cara del Mercado nuevo usa 1,23 millones. https://doc.confluxnetwork.org/docs/espace/build/evm-compatibility y https://doc.confluxnetwork.org/docs/general/hardforks/v2.4
- Las librerías del sitio, viem 2.58.8 y wagmi 3.7.11 (06/12/2026, leído en el código instalado): wagmi junta las lecturas y las manda por el contrato Multicall3 de la red, y viem le pregunta a ese mismo contrato el saldo en la moneda de la red (`getEthBalance`). En eSpace, viem lo ubica en `0xEFf0078910f638cd81996cc117bccD3eDf2B072F`, en testnet y en mainnet; en testnet el sitio publicado ya lee a través de él.
- Proveedores de pago con tarjeta, billeteras con mail, normas de consumo y de la CNV, y plataformas de mundo virtual (02/12/2026): la lista, con sus fuentes y con lo que quedó sin verificar, está en [docs/HOJA_DE_RUTA.md](docs/HOJA_DE_RUTA.md).

## Antes de mainnet

- Auditoría externa de los contratos. Punto central: que ningún Mercado pueda mover un NFT sin permiso de su dueño.
- Probar todo contra el USDT0 real en una copia de la red, incluido qué pasa si el emisor bloquea a un comprador, a la tesorería o a los contratos.
- Tomar las decisiones abiertas de la revisión independiente de `Prenda` y repasar con el dueño las que dicen "a confirmar", incluido el tope de dos años de cada perdón de guarda.
- Confirmar el objetivo de EVM con un despliegue de prueba en la testnet de eSpace.
- Escribir el módulo de despliegue de mainnet, con su propia llave: USDT0 real, administración aparte, demora de apertura de 24 horas (el contrato ya no acepta menos fuera de la testnet) y direcciones de tesorería, operador y pausa definidas.
- Vigilar los avisos de la cadena: drops nuevos (para compararlos con el catálogo), cambios de administración, de tesorería, de módulos y de Mercados. Con la llave de pausa a mano para frenar todo mientras la administración cierra un drop.
- Decidir si retirar un módulo de venta tiene que ser para siempre, como apagar un Mercado.
- Tomar las dos decisiones de la cuarta revisión: un tope de tiempo gratis por drop y una salida permanente si USDT0 dejara de funcionar.
- Decidir tres propuestas del 05/12/2026. Salieron de una investigación de proyectos parecidos que pidió el dueño (Nike con RTFKT, StockX, Courtyard, Nifty Gateway y otros). Ninguna está aprobada:
  - Que el certificado siga existiendo después del reclamo. Hoy el NFT se quema y la prenda entregada queda sin certificado. La idea: un chip en la prenda y un certificado de prenda entregada que cambie de dueño junto con ella. Toca los contratos: se propone por escrito antes de escribirlo y, si se aprueba, tiene que estar antes de la auditoría externa.
  - Guardar las fotos y los datos de cada drop en un almacenamiento permanente, además del servidor propio. No toca los contratos: la dirección desde donde se sirven ya se puede cambiar y la huella sellada en cada drop permite comprobar que nada cambió. El servicio se elige verificando su documentación vigente.
  - Escribir y publicar qué pasa si Allka Archivo cierra: plazo para reclamar, liberar las transferencias con el interruptor que ya existe y el código abierto para que otro pueda seguir. Necesita abogado.
  - Fuera del código, la misma investigación propone una guía de comunicación (no prometer que el NFT va a valer más) y que los términos de uso los escriba un abogado.
- Mercado nuevo: que la auditoría externa mire la lista llena de ofertas (el dueño decidió dejarla así y vigilar) y sumar el número de versión por oferta (sexta revisión); decidir si una oferta puede pedir "guarda gratis hasta tal fecha"; definir qué billetera recibe el 3% de la marca (en mainnet conviene desplegar con una cuenta y pasarle el lugar a la definitiva con proponer y aceptar, así esa billetera demuestra que puede operar antes de cobrar); mirar las ventas hechas justo al precio mínimo; confirmar en la red real cuánto gas admite una lectura (leer las 100 ofertas de un diseño cuesta 1,67 millones); y el día que se liberen las transferencias, avisar que un NFT enviado a la dirección del Mercado se pierde.
- Reventa, para abogado y contador: los términos de la reventa entre usuarios; si operar un mercado con comisión y ofertas de compra exige algún registro (por ejemplo, como proveedor de servicios de activos virtuales ante la CNV); la oferta de recompra de allka, si se decide hacerla; y cómo se facturan el 3% de la marca y el 2% de FGM.
- Revisión legal y contable del modelo, términos y condiciones y política de privacidad.
- Sitio: un límite de pedidos en el proveedor de hosting y un nodo propio o pago para las lecturas (el límite actual vive en la memoria de cada servidor). **Hace falta antes de abrir el sitio a mucha gente, no solo antes de mainnet:** el nodo público gratuito contesta menos de 5 lecturas por segundo y menos de 100.000 pedidos por día para todos los visitantes juntos. Con lo que hoy pide cada página (ver "Reventa (Fase 3)") eso alcanza, según lo que cada uno esté haciendo, para entre 14 y 50 personas a la vez y entre 80 y 280 horas de página abierta por día. Además conviene que el relevo guarde por unos segundos las respuestas que son iguales para todos; una política de seguridad de contenido completa; el texto de las condiciones de guarda revisado por un abogado.
- Medición de visitas: **que un abogado revise el aviso de medición y la política de privacidad** (hoy el sitio avisa y deja elegir que no se mida; en Europa y en otros países, medir con cookies pide permiso antes; y una compra medida permite saber qué billetera compró); sumar los dominios de Google a la política de seguridad de contenido completa; y decidir si el script de Google sigue cargándose en las páginas donde se firma con plata de verdad o si la medición pasa al servidor (un script de otra empresa en esas páginas es un riesgo más, y entra en lo que mira la auditoría).

## Reglas técnicas de este proyecto

- Las claves privadas y frases semilla nunca van dentro del repositorio ni se le pasan al asistente.
- Compilador, objetivo de EVM y optimizador se fijan de forma explícita. Cambiarlos es un cambio de código y pide correr todos los tests.
- En testnet se usa `TestUSDT0`, que solo copia los 6 decimales de USDT0, no su comportamiento.
- Antes de usar una librería, un servicio o una dirección de contrato se verifica su documentación oficial vigente.

## Cómo levantar el proyecto

Hace falta Node.js 22.13 o posterior.

```bash
npm install
npx hardhat test
```

`npx hardhat build` compila los contratos y `npx tsc --noEmit` revisa los tipos. `npx hardhat test solidity --test-profile deep` es la corrida larga de tests, con muchos más casos al azar.

En una máquina con poca memoria (8 GB o menos) conviene correr los tests de Solidity de a un archivo, por ejemplo `npx hardhat test solidity contracts/Prenda.t.sol`: si una secuencia al azar falla, el informe de la falla puede ocupar mucha memoria.

Si una corrida de tests se queda sin memoria, `npx hardhat clean` antes de repetirla: los archivos viejos de compilaciones anteriores le hacen usar varias veces más memoria (lo midió la quinta revisión).

Para probar el despliegue en una red simulada: `npx hardhat ignition deploy ignition/modules/Testnet.ts`. Ese módulo es solo para redes de prueba: despliega un token de prueba y deja a la cuenta que despliega como administración. La única red configurada es la testnet de Conflux eSpace (`--network confluxESpaceTestnet`).

Si la máquina no puede descargar el compilador de Solidity, se puede indicar uno local con la variable `ALLKA_SOLC_PATH` (binario nativo o `soljson.js` de la versión 0.8.38).

Para desplegar en la testnet de Conflux eSpace, paso a paso: [docs/DESPLIEGUE.md](docs/DESPLIEGUE.md). Después del despliegue, `npx hardhat ignition verify chain-71 --network confluxESpaceTestnet` publica el código en ConfluxScan y `npx hardhat run scripts/create-test-drop.ts --network confluxESpaceTestnet` carga un drop de prueba. Los tres pasos ya se corrieron contra la testnet real (ver abajo).

Para cambiar el Mercado de un despliegue que ya existe: `ignition/modules/ReplaceMarket.ts` (publica el nuevo, lo autoriza y apaga el anterior). Los pasos para la testnet están en [docs/DESPLIEGUE.md](docs/DESPLIEGUE.md), "Cambiar el Mercado por el nuevo". En una red local, `npx hardhat run scripts/local-multicall.ts --network localhost` pone un contrato de prueba igual al Multicall3 de las redes públicas, para que el sitio lea de la red local por el mismo camino que de la testnet.

El sitio está en `web/`, con sus propias dependencias: `cd web && npm install && npm run dev`. Cómo probarlo contra una red local y qué variables usa: [web/README.md](web/README.md). Si cambian los contratos, `node scripts/export-abis.mjs` (desde la raíz, después de compilar) copia sus interfaces al sitio.

## Sitio (Fase 2)

Next.js 16 en `web/`, con wagmi y viem, fondo negro y letra pixel según la maqueta que aprobó el dueño. Español e inglés. Lee los contratos de la testnet a través de un relevo propio (`/api/rpc`) que solo deja pasar lecturas a nuestros contratos; las firmas las hace siempre la billetera del comprador.

Qué hay:

- Inicio: el drop actual, con el estado que dice el contrato (cuenta regresiva, en venta, acceso anticipado, pausada, vendida, cerrada) y el precio de cada pieza.
- Página de cada prenda (`/prenda/101`): fotos (por ahora un recuadro), talle elegido (se guarda solo en ese navegador), precio, condiciones de guarda que fija el contrato, y la compra: conectar billetera, cambiar a la red Conflux, conseguir 50 USDT0 de prueba, autorizar el monto exacto y comprar. Antes de cada firma el sitio le pregunta a la red si la operación pasaría, así la billetera solo se abre para algo que puede funcionar. Si los datos de la página no coinciden con la huella que guarda el contrato, no ofrece comprar.
- Mi archivo (`/archivo`): las piezas de la billetera conectada, el saldo en USDT0 y en CFX, y los botones PEDIR y REVENDER todavía desactivados (fases 3 y 4).

Revisión independiente del sitio (28/11/2026), por un agente que no había visto el código. Encontró una falla alta y cinco medias; todas corregidas:

1. Alta: el relevo de lecturas se podía saltear poniendo un valor vacío al principio de un pedido múltiple, y así mandar cualquier pedido al nodo. Ahora revisa cada pedido, lo arma de nuevo antes de reenviarlo, solo deja leer nuestros contratos, limita tamaño, tiempo de respuesta y cantidad de pedidos por minuto.
2. Mientras cargaba, una prenda aparecía un instante como "cerrada" y el inicio como "agotado". Ahora muestra "cargando" y, si la red no responde, un aviso.
3. Con la huella distinta el sitio avisaba "no la compres" pero dejaba comprar. Ahora no ofrece la compra.
4. El comprador no veía las condiciones de guarda (en el drop de prueba: 30 días gratis, después 1 USDT0 cada 30 días, hasta 3). Ahora se muestran junto a la compra. **El texto final lo tiene que revisar un abogado.**
5. Las firmas se pedían sin revisar antes; sin CFX para el gas el error parecía una cancelación. Ahora simula antes de firmar, avisa si falta CFX y enlaza al faucet de Conflux.
6. Bajas: una compra en curso no se recuperaba al recargar la página, la espera no tenía límite, los precios se redondeaban a dos decimales, faltaban cabeceras de seguridad. Corregidas.

El mismo revisor miró después las correcciones. Confirmó que funcionan y encontró cinco cosas más, corregidas: el aviso de "no pudimos leer la red" nunca aparecía (ahora cualquier lectura fallida lo muestra, también en Mi archivo); el filtro de lecturas se podía saltear con una "sobreescritura de estado" o pasando por el contrato multicall (ahora se rechazan y se revisa cada lectura dentro del multicall); el límite por visitante se podía esquivar (ahora usa la IP que pone Vercel y cuenta cada pedido de un lote); una compra lenta se podía mandar dos veces (ahora queda en pantalla con un botón para revisar de nuevo); el botón de USDT0 de prueba no simulaba antes ni tenía límite de espera.

Qué se probó en el equipo técnico, con una red local de Hardhat y el sitio armado para esa red: las páginas responden; un recorrido completo de compra por el relevo del sitio (cuenta regresiva antes de abrir, "todavía no abrió", saldo cero, USDT0 de prueba, autorizar el monto exacto, precio cambiado, compra, la pieza queda en el archivo de quien compró, se pagó exactamente el precio, no queda autorización sobrante, la pieza pasa a "vendida", una segunda persona ve "alguien la compró antes" y compra otra); y los intentos de abuso del relevo, incluido el que encontró la revisión. El sitio también se armó para la testnet real.

Publicado en Vercel el 28/11/2026: https://allka-archivo.vercel.app (proyecto `allka-archivo` en la cuenta del dueño, aparte de `allka-web`, que no se tocó). Carpeta `web`, Node 22, rama `fase-2/sitio`. La dirección `allka-archivo.vercel.app` queda abierta a cualquiera; las vistas previas de otras ramas siguen pidiendo sesión de Vercel. La rama principal de Vercel sigue siendo `main`: cada cambio en `fase-2/sitio` arma una vista previa, y para pasarlo a la dirección pública hay que publicarlo como producción (lo hace el equipo técnico desde la conexión con Vercel).

Revisado en el Chrome del dueño contra la testnet real: el inicio muestra el drop 1 en venta con las tres piezas a US$ 5, y la página de la 101 muestra la guarda (30 días gratis, después 1 USDT0 cada 30 días, hasta 3), "datos verificados contra la red" y el botón para conectar la billetera.

Dirección propia desde el 02/12/2026, con el ok del dueño: https://archivo.allka.com.ar, sumada al proyecto `allka-archivo` de Vercel. No se tocó ningún registro del dominio `allka.com.ar` (ya tenía un comodín que apunta a Vercel) ni el proyecto `allka-web`. La dirección `allka-archivo.vercel.app` sigue funcionando. Revisado ese día en el Chrome del dueño: el inicio muestra el drop leyendo la testnet (101 vendida, 102 y 103 en venta), la página de la 102 muestra la guarda y "datos de la pieza verificados contra la red", Mi archivo muestra el muñeco, las lecturas por `/api/rpc` responden y no hay errores en la consola. allka.com.ar sigue igual.

Al pasar la Fase 1 a `main`, Vercel intentó publicar `main` y falló con "The specified Root Directory "web" does not exist": `main` todavía no tiene el sitio. La dirección pública no se cayó, siguió mostrando el último despliegue bueno. Va a fallar igual con cada cambio en `main` hasta que se una el pull request #2; después `main` publica sola. Publicado como producción el commit `955f6b8` de `fase-2/sitio`.

Qué falta probar: tocar los botones con una billetera de verdad en un celular. Eso lo prueba el dueño.

Cambios pedidos por el dueño el 30/11/2026, en la misma Fase 2:

- Estilo: deja la letra pixel. Ahora es "streetwear": fondo negro, letra Archivo gruesa y angosta en mayúsculas para títulos y botones, y letra monoespaciada chica para los detalles.
- Mi archivo pasa a tener arriba el avatar y el nick, y dos pestañas: MI ARMARIO (las piezas de la billetera, con VESTIR / SACAR, y PEDIR y REVENDER todavía apagados) y PERFIL (nick, acuñar el nick gratis todavía apagado, y la billetera). El avatar es un muñeco 3D base hecho con formas simples (three.js) que se gira con el dedo y se pone la pieza elegida; lo reemplazan los personajes de allka cuando estén. Cada prenda del catálogo tiene un "look" para el avatar (tipo y colores) hasta que tenga su modelo 3D.
- El nick y la pieza puesta se guardan solo en ese celular (decisión del dueño para esta prueba); con las cuentas con mail pasan a la cuenta.
- Se corrigió una falla que existía desde antes: al abrir una página con la billetera ya conectada, partes de la página no coincidían con lo que mandaba el servidor (error de React). Ahora todo lo que depende de la billetera espera a ese momento.

Revisión independiente de estos cambios (30/11/2026): una falla alta y tres medias, corregidas. Alta: en un celular sin 3D (WebGL) toda la página dejaba de funcionar; ahora solo el recuadro del muñeco muestra un aviso y lo demás sigue, y hay una pantalla de error propia en vez de la de Next. Medias: deslizar hacia arriba sobre el muñeco no bajaba la página; un nick largo ensanchaba la página; cada visita dejaba un contexto 3D abierto. Bajas: el muñeco ya no se dibuja cuando no está a la vista ni cuando está quieto, el campo del nick no hace zoom en iPhone, los nicks con tilde escrita aparte se aceptan, la estampa se redibuja cuando carga la letra. Antes de "acuñar el nick" hace falta: normalizar letras, rechazar letras que imitan a otras (por ejemplo la "а" cirílica) y reservar nombres como allka o admin.

Prueba nueva: `web/tests/ui_walkthrough.py` recorre el sitio como un comprador en pantalla de celular, con una billetera simulada conectada a la red local: conectar, USDT0 de prueba, autorizar, comprar, ver la pieza en el armario, vestir al muñeco, poner un nick, recargar, un nick de 20 letras, deslizar sobre el muñeco y un navegador sin 3D. Pasa entera y sin errores en la página.

Pedido del dueño del 02/12/2026, perfil más interactivo con el drop camo:

- Mi archivo tiene ahora tres pestañas: PROBADOR, MI ARMARIO y PERFIL. El probador funciona sin billetera, para cualquier visitante.
- Probador: se le prueban al muñeco las prendas del drop camo (remera de algodón blanca o negra, musculosa de rib negra, mochila camuflada) y las piezas del archivo. Se combina arriba, abajo y accesorio a la vez; las del drop camo dicen "próximamente en el archivo" porque todavía no son NFT; las del archivo llevan a COMPRAR o dicen TUYA. El drop camo no tiene prendas de abajo: el lugar queda listo para cuando haya (por ejemplo el short BRB).
- El muñeco saluda, gira y salta, y cambia de pose según la prenda de arriba. Arranca de tres cuartos para que se vea la mochila.
- FOTO arma una imagen de 1080×1350 con el muñeco vestido, el nick y las prendas, lista para compartir (en el celular abre el menú de compartir) o guardar.
- El look se guarda en el celular; si un visitante después conecta su billetera, se queda con el look que armó.
- Las prendas son una versión simple (forma, color y estampa) hasta que haya modelos 3D y fotos reales.
- Revisión independiente (02/12/2026): sin fallas altas. Corregido: sacarse todo volvía a poner el look del invitado; la foto podía mostrar como propia una pieza solo probada (ahora dice "probando" y la foto lleva PROBADOR); memoria de fotos sin liberar; nick largo cortado en la foto; foto borrosa (ahora se dibuja más nítida); la hoja de la foto no se cerraba con Escape ni tomaba el foco; botones de color de 32 px (ahora 44); los botones de movimiento quedaban activos sin 3D; una pieza vendida seguía diciendo COMPRAR (ahora VENDIDA).

Aviso de MetaMask: al conectar en `allka-archivo.vercel.app`, MetaMask muestra "Continúa bajo tu propio riesgo" (posible phishing). El sitio no está en la lista pública de MetaMask; es su detección automática. Desde el 02/12/2026 el sitio tiene dirección propia, `archivo.allka.com.ar`. Falta que el dueño conecte su billetera ahí y diga si el aviso sigue saliendo. Si sigue, la ayuda de MetaMask indica reclamar un aviso sobre una dirección web por su chat de soporte, con la dirección marcada, la red, capturas y enlaces oficiales (https://support.metamask.io/configure/wallet/security-alerts/). El mensaje está redactado en la hoja de ruta del dueño. No se anuncia el sitio mientras salga el aviso. 08/12/2026: el dueño dice que el aviso sigue saliendo al conectar la billetera. Ese día se le volvió a redactar el pedido para el chat de soporte de MetaMask, por archivo.allka.com.ar (red Conflux eSpace testnet, código en GitHub, contratos verificados en ConfluxScan); lo manda él con la captura del aviso. La ayuda de MetaMask dice que la revisión puede tardar varios días hábiles. El asistente del chat de MetaMask indicó además el repositorio de su lista de bloqueo: el reclamo quedó publicado ese día desde la cuenta de GitHub del dueño, con su ok, en https://github.com/MetaMask/eth-phishing-detect/issues/320882. Ese mismo día el dueño comprobó que en https://archivo.allka.com.ar MetaMask no muestra el aviso: salía en el link de vista previa de vercel.app. Para probar y para difundir se usa solo archivo.allka.com.ar. Para probar se usa solo archivo.allka.com.ar, no los links de vista previa de vercel.app.

Medición de visitas (02/12/2026), a pedido del dueño ("seguir las interacciones con Google Analytics de ese dominio"):

- Propiedad nueva de Google Analytics 4, "Allka Archivo", en la cuenta AllkaStudio del dueño, con un flujo web para `https://archivo.allka.com.ar` (ID de medición `G-SMXHSYQ1M1`). El dueño eligió propiedad aparte para que estas visitas de prueba no se mezclen con los números de la tienda. La creó el equipo técnico desde el Chrome del dueño (sesión jhassiel); zona horaria de Argentina, moneda dólar. La propiedad de allka.com.ar no se tocó.
- En esa propiedad, la medición mejorada quedó solo con páginas vistas, desplazamientos y video. Se apagaron clics de salida, búsqueda en el sitio, formularios y descargas. No hay que volver a prenderlos.
- El sitio carga el script de Google directo, sin Google Tag Manager. Google ofrecía instalarlo con un contenedor de Tag Manager y no se usó: con Tag Manager, cualquiera con acceso a esa cuenta podría poner código en las páginas donde se firma.
- Solo mide el sitio público (producción en Vercel). Vistas previas, pruebas y máquinas locales no le piden nada a Google.
- Qué se mide: páginas vistas, ver una prenda, elegir talle, tocar conectar, billetera conectada (sin decir cuál), cambio de red, USDT0 de prueba, empezar la compra, autorización confirmada, tocar comprar, compra confirmada (pieza y precio), errores de compra (en qué paso y cuál mensaje), probarse una prenda, movimientos del muñeco, foto, compartir o guardar la foto, pestañas de Mi archivo, nick guardado (no cuál) y cambio de idioma.
- Qué no se manda: la dirección de la billetera, el nick y el identificador de una operación. Cada evento tiene sus campos fijos y un filtro final descarta lo que se parezca a una dirección. Los enlaces al explorador que nombran una billetera o una operación pasaron a ser botones, para que la dirección no quede escrita en la página. Sin publicidad: Google signals y personalización de anuncios apagados, permiso de cookies de anuncios negado.
- **Límite que el dueño tiene que conocer:** una compra medida dice qué pieza se compró. Cada pieza es única y su compra es pública en la red, así que quien lea los datos de Analytics (el dueño, quien él autorice y Google) puede saber qué billetera la compró. El aviso al visitante lo dice. **Decisión del dueño:** seguir midiendo las compras en Analytics (recomendado mientras dure la prueba, para ver en qué paso se cae la gente) o no medirlas ahí y contar las ventas desde la red. **Para abogado**, junto con el aviso.
- Cookies propias del Archivo (`archivo_ga…`), que valen solo para su dirección: la tienda de allka.com.ar y el Archivo no comparten el número de visitante.
- El visitante ve abajo un aviso con ENTENDIDO y NO MEDIR. NO MEDIR corta la medición en el momento, borra esas cookies y queda guardado en ese navegador; desde el pie de página se vuelve a prender. No se mide ni se carga el script si el navegador manda la señal Global Privacy Control o no deja guardar la respuesta.
- Detalle para quien programe: [web/README.md](web/README.md), "Medición de visitas".

Revisión independiente de la medición (02/12/2026), por un agente que no había visto el código. Dos fallas altas y varias medias, corregidas antes de publicar:

1. Alta: el aviso decía "la dirección de tu billetera nunca se envía", pero una compra medida permite saber la billetera por la red (el límite de arriba). Se corrigió el texto del aviso y quedó como decisión del dueño y punto para el abogado. Desde el armario ya no se manda qué pieza se pone el muñeco.
2. Alta: en el recorrido de prueba, uno de los navegadores simulados no tenía reemplazado el script de Google. Se comprobó que el navegador de las pruebas no llega a Google desde este entorno, así que no salió ningún dato; ahora todos los navegadores de la prueba lo tienen reemplazado y además no pueden resolver las direcciones de Google.
3. Una compra o una autorización cancelada o reemplazada desde la billetera se contaba como hecha. Ahora solo se cuenta si la red confirmó esa misma operación.
4. Las cookies se compartían con la tienda (mismo número de visitante en las dos propiedades). Ahora son propias del Archivo y se borran con NO MEDIR.
5. Un navegador que no deja guardar datos se medía igual y no podía decir que no. Ahora no se mide.
6. Dos nombres de campos coincidían con nombres que usa Google (`source`, `language`): cambiados. "Billetera conectada" mandaba siempre el mismo valor: se sacó.
7. El aviso no se anunciaba a los lectores de pantalla y dejaba el teclado sin lugar al cerrarse: corregido.
8. Bajas: "empezar la compra" podía contarse dos veces; tocar la pestaña ya abierta contaba; un nombre de prenda con medidas ("30x180cm") se descartaba como si fuera una dirección; pruebas nuevas del arranque de la medición.

Qué se probó de la medición: las pruebas automáticas (16, en cada cambio) y el recorrido en navegador en sus dos formas, con todo en verde: armado como siempre, el sitio no le pide nada a Google; armado con la medición, cada paso se cuenta una vez, una sola compra de 5 dólares de la pieza 101, nada que se parezca a una billetera, un hash o el nick llega a Google, el aviso, NO MEDIR (en la misma página y en las siguientes) y Global Privacy Control.

Comprobado en el sitio público con el script real de Google, en el Chrome del dueño y sin conectar billetera (03/12/2026, commit `f966026` publicado como producción):

- El aviso aparece abajo. Las visitas llegan a la propiedad "Allka Archivo": en Tiempo real se vieron `page_view`, `view_item`, `select_size`, `avatar_move` y los automáticos de Google. Los 7 "usuarios" de esa mañana son las pruebas del equipo técnico (cada vez que se borraron las cookies contó como visitante nuevo).
- Cada pedido a Google lleva solo la dirección de la página (`/`, `/prenda/102`, `/archivo`), el título, el evento y sus campos. Publicidad negada (`gcs=G101`, `npa=1`).
- **Lo que se corrigió gracias a esta prueba:** con los ajustes de cookies escritos dentro del comando `config`, como también muestra la documentación de Google, el script real los ignoraba: las cookies salían como `_ga…` en `allka.com.ar` y las visitas llevaban el número de visitante de la tienda. Como comandos `set` antes de `js` sí los obedece. Ahora las cookies son `archivo_ga` y `archivo_ga_SMXHSYQ1M1` en `archivo.allka.com.ar`, con número de visitante propio, y las de la tienda quedan como estaban. Lo mismo pasaba con el ajuste que apaga la personalización de anuncios (la publicidad igual quedaba negada por el permiso). La primera publicación (commit `2e5d967`) estuvo unas nueve horas con ese defecto.
- NO MEDIR con el script real: después de tocarlo no salió ningún pedido más a Google al mover el muñeco, bajar hasta el final ni cambiar de página; las dos cookies se borraron y el pie de página ofrece volver a medir. "Volver a medir" recarga y vuelve a medir.
- Con la respuesta "no" guardada, la página siguiente no carga el script de Google.

Pendiente de la medición:

- **Falla que ya existía y encontró esta revisión, corregida el 06/12/2026 y publicada en el sitio público el mismo día, con el ok del dueño:** si el comprador cancelaba o reemplazaba la compra desde su billetera mientras estaba pendiente, el sitio mostraba "¡Listo! La pieza ya está en tu archivo" aunque no había comprado nada (después la pieza no aparecía en su archivo; no se movía plata). Ahora dice "Tu billetera canceló o cambió la operación: no se hizo" y deja comprar de nuevo; lo mismo al autorizar y al pedir USDT0 de prueba. El recorrido de compra ahora cancela una compra desde la billetera simulada, como hace una billetera de verdad (otra operación con el mismo número ocupa su lugar): sin el arreglo falla en ese paso y con el arreglo pasa.
- El recorrido en navegador no corre en las pruebas automáticas de cada cambio.
- La dirección `allka-archivo.vercel.app` también mide (es el mismo sitio público).
- No se pudo probar con una billetera de verdad en el sitio público: lo que pasa después de conectar (compra, armario) lo mide el recorrido local, no una visita real. Tampoco se probó en un celular de verdad ni con Global Privacy Control en el sitio público (sí en las pruebas).
- Para ver el detalle de cada evento en los informes (qué pieza, qué talle, qué paso falló) falta registrar esos campos como "dimensiones personalizadas" en la propiedad. Propuesto al dueño, sin hacer.

Falla encontrada y corregida el 06/12/2026 y publicada en el sitio público el mismo día, con el ok del dueño: con una billetera conectada, el sitio no podía leer el saldo en CFX. En la testnet, las librerías del sitio le hacen esa pregunta al contrato Multicall3 de la red, y el relevo de lecturas (`/api/rpc`) la rechazaba porque solo dejaba pasar preguntas a nuestros contratos. La compra funcionaba igual, pero Mi archivo no mostraba el saldo en CFX, a quien no tenía CFX no le aparecía el aviso con el enlace al faucet, y la consola del navegador mostraba un error cada 15 segundos.

- Por qué no se vio antes: las pruebas corrían contra una red local, que no tiene ese contrato, y ahí la pregunta viaja por otro camino. En el Chrome del dueño se revisó sin conectar billetera.
- Arreglo: el relevo deja pasar esa única pregunta al contrato Multicall3 (el saldo de una cuenta, lo mismo que ya dejaba preguntar por el otro camino) y sigue rechazando cualquier otra cosa que se le pida a ese contrato, incluido un lote dentro de otro lote. Las reglas pasaron a un archivo propio, `web/src/lib/rpcRules.ts`, con 9 pruebas automáticas.
- Para que no vuelva a pasar: la red local ahora puede tener un contrato de prueba igual a Multicall3 (`scripts/local-multicall.ts`), y el recorrido de compra se corre así. Con el arreglo pasa entero en sus dos formas (25 y 46 comprobaciones, contando las de la compra cancelada); sin el arreglo, falla por los errores en la página.
- Falta: publicarlo en https://archivo.allka.com.ar. Lo hace el equipo técnico cuando el dueño dé el ok, junto con el arreglo de la compra cancelada (ver "Pendiente de la medición").

Pendiente del sitio: fotos, videos, descripciones y tabla de talles reales (los carga allka); el catálogo hoy está en el código y en la Fase 4 pasa al panel de administración; ingreso con mail y pago con tarjeta (propuesta del dueño, a aprobar); acceso anticipado con la foto de holders de $FGM; ícono de la pestaña con el logo de allka.

## Reventa (Fase 3)

Adelantada a pedido del dueño el 05/12/2026, en la rama `fase-3/reventa`. La Fase 2 sigue sin aprobar: esto no la reemplaza. El 08/12/2026 el dueño pidió publicarla ("sí, pasalo"): desde ese día https://archivo.allka.com.ar sirve esta rama (commit `6460a8b`), con la reventa y el drop de prueba 2, para que la gente pruebe en una sola dirección.

Qué hay en el sitio:

- REVENTA en el menú. La portada (`/reventa`) lista los diseños con el menor precio pedido y la mejor oferta de cada uno. La página de cada diseño (por ejemplo `/reventa/2a`) muestra los dos precios lado a lado y cuatro acciones: COMPRAR YA (la publicación más barata), VENDER YA (aceptar la mejor oferta que sirva para una pieza propia), HACER UNA OFERTA y PUBLICAR LA MÍA. Abajo, todas las publicaciones y ofertas, y lo propio (tus piezas, tu oferta) con sus botones para cambiar o retirar.
- Desde Mi archivo, REVENDER lleva a la página del diseño de esa pieza. Desde una prenda agotada, un enlace invita a mirar si alguien la revende.
- Se muestra por diseño y no por pieza, porque el talle se elige al pedir la prenda.
- Cómo cuida a quien la usa: precios en dólares enteros; solo precios que se pueden tomar ahora (publicaciones vigentes, ofertas con la plata detrás), sin "último precio"; ninguna dirección de billetera a la vista; el reparto 95 / 3 / 2 escrito antes de firmar; autorización por el monto exacto y permiso al Mercado sobre esa sola pieza; antes de cada firma le pregunta a la red si la operación saldría bien; el formulario de oferta dice qué piezas acepta y cuánto puede costar la guarda como máximo; antes de autorizar plata avisa si hay ofertas abiertas que esa autorización volvería a activar; y si la red no contesta, conserva lo que mostraba y lo avisa.
- Desde el 06/12/2026 lee el Mercado nuevo de la testnet y muestra los dos drops de prueba. La vista previa con datos de ejemplo se borró.
- Estas páginas no mandan eventos propios a Google Analytics.

Cómo lee: todo se le pregunta al contrato `Mercado`, sin registros de eventos ni servidor propio. Como el nodo público contesta pocas preguntas (ver "Datos técnicos verificados"), cada página junta las suyas: medido en una red local con un contrato igual al Multicall3 de la testnet, la página de un diseño manda 6 pedidos por minuto, la portada de la reventa 9, y la página de un diseño con la billetera conectada y el formulario de oferta abierto, 21. La portada del sitio (Fase 2) manda 12.

Qué se probó, en el equipo técnico, con una red local y el sitio armado para esa red:

- `web/tests/resale_walkthrough.py`: dos personas revenden entre ellas desde dos pantallas de celular, cada una con su billetera simulada, y después de cada paso se compara la plata de cada billetera con el reparto. 59 comprobaciones, todas bien, leyendo por multicall (el camino de la testnet) y también sin él. Recorre: comprar dos piezas del drop; ver el diseño sin nada publicado; un precio en cero o con centavos no ofrece firmar; publicar a 12 (11,40 / 0,36 / 0,24); la otra persona oferta 8 sin que se mueva plata; vender la pieza no publicada aceptando esa oferta (7,60 al vendedor); comprar la publicada a 12, después de cancelar un primer intento desde la billetera (la página dice que no se hizo y no se mueve plata); publicar y retirar; ofertar 5, subirla a 6 y verla en la portada; una compra se lleva la autorización de la oferta y la página lo dice; el aviso antes de volver a autorizar; autorizar de nuevo con un toque; retirar la oferta; pausar y reanudar las ventas; y la red sin contestar. Ninguna dirección de billetera queda escrita en las páginas y ningún pedido al relevo falló.
- El recorrido de compra de la Fase 2 (`ui_walkthrough.py`) sigue pasando en sus dos formas: 25 y 46 comprobaciones.
- Con la medición prendida y la billetera conectada, las páginas de reventa no le entregan a Google ningún evento propio ni nada que nombre la billetera.
- Pruebas automáticas del sitio: 36, en verde (entre ellas, qué preguntas deja pasar el relevo y el tamaño de los pedidos agrupados).
- El sitio armado para la testnet, ya con el Mercado nuevo y el drop 2, se construye bien (06/12/2026). La vista previa con datos de ejemplo que hubo antes se revisó en capturas de pantalla de 390 px de ancho.
- Los pasos del dueño, ensayados en una red local que se comporta como la testnet (ver [docs/DESPLIEGUE.md](docs/DESPLIEGUE.md)).

Qué no se probó:

- La pantalla leyendo la testnet real y comprando o revendiendo en ella: la prueba el dueño desde el celular. El despliegue y la publicación del código en el explorador ya se hicieron (ver "Despliegue en la testnet").
- Con una billetera de verdad ni en un celular de verdad.
- Con el USDT0 real.
- Una lista llena (100 ofertas) desde el sitio. Está probada en el contrato; en el sitio solo se probó la cuenta de cuánto hay que superar.
- Cuánto gas admite una lectura en el nodo público. Solo importa con listas de ofertas muy largas.
- Los recorridos en navegador no corren en las pruebas automáticas de cada cambio.

Falla que apareció en estas pruebas y era de la Fase 2: el saldo en CFX de una billetera conectada (ver "Sitio (Fase 2)"). Y una del propio recorrido: los dos celulares de la prueba compartían dirección IP y, sin multicall, juntos pasaban el límite de pedidos por minuto del relevo; la página se quedaba sin leer sin decir nada. Ahora cada celular de la prueba tiene su dirección, y la página avisa cuando no puede leer.

Pasos del dueño: hechos el 06/12/2026 (ver "Despliegue en la testnet de Conflux eSpace", más abajo). El equipo técnico puso la dirección nueva en `web/src/config/network.ts`, sumó el segundo drop al catálogo de la testnet, borró la vista previa con datos de ejemplo, comprobó en ConfluxScan que el Mercado nuevo quedó autorizado y el anterior apagado, y armó una vista previa del sitio para que el dueño pruebe la reventa desde el celular, con dos billeteras.

Decisiones pendientes del dueño sobre la reventa:

- Si una oferta puede pedir "solo piezas con guarda gratis hasta tal fecha". Hoy quien oferta acepta cualquier pieza del diseño y paga, como mucho, el tope de guarda; quien vende elige cuál entrega. Se recomienda sumarlo como una casilla opcional antes de mainnet. Toca el contrato: si se aprueba, va en una versión nueva del Mercado.
- Qué medir de la reventa en Google Analytics (hoy, nada propio).
- Si allka deja una oferta de recompra en cada diseño (necesita números y abogado).
- Qué billetera recibe el 3% de la marca.

Necesita abogado o contador: ver "Antes de mainnet" (términos de la reventa entre usuarios, si hace falta algún registro, la oferta de recompra y cómo se facturan los porcentajes).

## Allka Archivo Genesis (Conflux Arena)

FGM Labs va a lanzar con Conflux Arena, del 15 al 25/12/2026, la colección Allka Archivo Genesis: un ERC-721 del contrato "NFT v2" de Arena, sin prenda física. El dueño quiere que se pueda revender en Allka Archivo cuando se lance. Brief: JLAG_Brief_NFT_Genesis_Allka_Archivo (documento del dueño).

- No cambia `Prenda` ni frena el despliegue de la Fase 1.
- El `Mercado` actual solo mueve NFT de `Prenda` y se apoya en sus protecciones (cuenta de transferencias, permisos quitados, pausa). Para el Genesis hace falta un mercado aparte, propuesto para la Fase 3: se propone un contrato chico solo para esa colección antes que un mercado de varias colecciones. Se propone y se espera el ok del dueño.
- Hace falta de Arena: dirección del contrato (y una copia en testnet), código verificado o ABI, bloque de despliegue y confirmación de que es un ERC-721 estándar.
- Límite: el Genesis también se puede vender fuera del sitio, porque el contrato es de Arena.

## Despliegue en la testnet de Conflux eSpace (28/11/2026)

Lo hizo el dueño desde su computadora con Windows, siguiendo [docs/DESPLIEGUE.md](docs/DESPLIEGUE.md), con una cuenta que usa solo en testnet. Código desplegado: el de la rama `fase-1/contratos` desde el commit `b49023f` (los commits que siguen solo cambian este archivo). Red: Conflux eSpace testnet, ID de cadena 71.

| Contrato | Dirección |
|---|---|
| `TestUSDT0` | [`0x6c9398E39B7db291f360f1dd58E0222247DB041B`](https://evmtestnet.confluxscan.org/address/0x6c9398E39B7db291f360f1dd58E0222247DB041B) |
| `Prenda` | [`0xB547516c3E028b9eF74d17Da0919DCa60C5bB5BF`](https://evmtestnet.confluxscan.org/address/0xB547516c3E028b9eF74d17Da0919DCa60C5bB5BF) |
| `Venta` | [`0x5eC50edaa37B336dF0C5b609c8a1Bd68FC3B0a8B`](https://evmtestnet.confluxscan.org/address/0x5eC50edaa37B336dF0C5b609c8a1Bd68FC3B0a8B) |
| `Mercado` | [`0xeD6Db0aF1F92d437D0d4dD2080bC5f9c9FEEB7A0`](https://evmtestnet.confluxscan.org/address/0xeD6Db0aF1F92d437D0d4dD2080bC5f9c9FEEB7A0) |

Ignition terminó con `successfully deployed`, incluidos los dos pasos de configuración (`Prenda.setMinter` para `Venta` y `Prenda.authorizeMarket` para `Mercado`). Las direcciones se copiaron de la captura de pantalla del dueño y coinciden con su suma de control. Todavía no se miraron en ConfluxScan desde el equipo técnico.

Código publicado en ConfluxScan con `npx hardhat ignition verify chain-71 --network confluxESpaceTestnet` (la captura del dueño muestra `Mercado` y `Venta` verificados; `TestUSDT0` y `Prenda` quedaron fuera de la captura). El primer intento sin `--network` falló con `HHE80000`; la guía ya está corregida.

Drop de prueba 1 cargado con `scripts/create-test-drop.ts`: prendas 101, 102 y 103 a 5 USDT0 de prueba cada una, abre el 28/11/2026 a las 16:17:25 de Buenos Aires (19:17:25 UTC). Transacción `0x62dd74f25512ff92af4f831ad23cf7ca0553f250b8b4fd0c2d01d12cfbef046f`. El script mostraba la hora en el formato regional de la computadora (salió "04:17:25" sin "p. m."); ahora la muestra en hora de Buenos Aires y en UTC.

### Mercado nuevo y drop de prueba 2 (06/12/2026)

Lo hizo el dueño desde su computadora con Windows, con los pasos de [docs/DESPLIEGUE.md](docs/DESPLIEGUE.md), "Cambiar el Mercado por el nuevo", y la misma cuenta de testnet (`0x9c794D65a3775eF20D9efEAD2eA280836625d939`). Código: la rama `fase-3/reventa` en el commit `ddba452`.

| Contrato | Dirección |
|---|---|
| `Mercado` (nuevo: 95 / 3 / 2 y ofertas de compra por diseño) | [`0xd72223E4305057B26EBCc95a580B8672b7857DC7`](https://evmtestnet.confluxscan.org/address/0xd72223E4305057B26EBCc95a580B8672b7857DC7) |
| `Mercado` del 28/11 | apagado (`0xeD6Db0aF1F92d437D0d4dD2080bC5f9c9FEEB7A0`, arriba) |

- Ignition terminó con `successfully deployed` y los cuatro pasos: leer `Prenda`, publicar `Mercado`, `Prenda.authorizeMarket` y `Prenda.disableMarket`. La dirección se copió de la captura de pantalla del dueño.
- Comprobado en la lista de transacciones de `Prenda` en ConfluxScan (API pública, 06/12/2026): `authorizeMarket` con la dirección nueva (transacción `0x1b33ddf83fde6bf4a70735e3628e4102c4d610b044f041075721dbc06f69cc93`) y, 11 segundos después, `disableMarket` con la del 28/11 (transacción `0x02da597ac2ecac97b665b0c21d8fb9ee604f01609bcea1dcb3840e7557603643`). Las dos salieron bien y las mandó la cuenta de testnet del dueño.
- Código publicado en ConfluxScan con `npx hardhat ignition verify chain-71-mercado-2 --network confluxESpaceTestnet` ("Contract verified successfully", en la captura del dueño). Según ConfluxScan: compilador 0.8.38, optimizador con 200 pasadas, objetivo de EVM `osaka`; el contrato de prendas es `0xB547…B5BF`, el precio mínimo es 1 USDT0 de prueba y el 3% de la marca va a la cuenta de testnet del dueño. Qué cuenta recibe el 3% en mainnet sigue pendiente.
- Drop de prueba 2 cargado con `scripts/create-test-drop.ts`: diseño A, prendas 201 a 203; diseño B, prendas 204 a 206; 5 USDT0 de prueba cada una. Abre el 06/12/2026 a las 21:45:36 de Buenos Aires (00:45:36 UTC del 07/12). Transacción `0x0e453ccce999a00b34dbdab2c06857875fa283375e2779311128f6afa5b7dcaa`.

## Portada con Bambu (15/12/2026)

**Reemplazada el mismo día por la tienda de Bambu** (ver "Prueba de la tienda virtual"): el dueño eligió que la portada abra con el taller para tocar en lugar del video. Los archivos del video ya no están en el sitio; quedan en la historia del repositorio y en la computadora del dueño. Lo que sigue describe cómo era y cómo se hizo el video, por si se vuelve a usar.

El dueño pidió subir a la página principal a Bambu en su taller, con una animación. La página principal ahora abre con ese video, arriba del drop. Rama `mejora/portada-bambu`: sale de `fase-3/reventa`, que es lo publicado, y no trae el probador nuevo (pull request #4), que sigue esperando la prueba del dueño.

Decisiones del dueño:

- 13/12/2026: el fondo de Bambu es un taller (entre taller, tienda, fondo liso con logos y vitrina).
- 15/12/2026: Bambu ya es público. Puede estar en el sitio y en GitHub. Hasta ese día valía "no se sube hasta el video 3".
- 15/12/2026: en la página va como video corto en bucle (entre video, 3D en vivo e imagen fija), y Bambu saluda (entre saludar, quedarse tranquilo y bailar).

Qué se hizo:

- `web/src/components/BambuHero.tsx` y sus estilos (`.bambu…` en `globals.css`). En el celular el video ocupa el ancho de la pantalla; en la computadora, media página, con las palabras al lado. En un celular de costado o una ventana baja, el cuadro se achica para entrar en la pantalla.
- Los archivos están en `web/public/bambu/`: `taller-saludo.webm` (VP9, 689 KB), `taller-saludo.mp4` (H.264, 840 KB) y `taller-saludo.webp` (la imagen que guarda el lugar, 69 KB). 1080 × 1350, 6 segundos, 24 cuadros por segundo, sin sonido. El último cuadro empalma con el primero.
- El video arranca solo y en silencio, y tiene un botón para pausar. Quien pidió menos movimiento en su celular ve la imagen quieta, con el botón para reproducir. Si el navegador no lo deja arrancar (un iPhone en ahorro de batería, o el navegador de una billetera), pasa lo mismo.
- El video se descarga recién cuando va a reproducirse. Quien pidió menos movimiento, o navega sin JavaScript, solo descarga la imagen. En un celular la primera visita suma unos 760 KB (el WebM y la imagen).
- Si el visitante lo pausa, va a otra página del sitio y vuelve, sigue pausado. Mientras está en otra página, el video no se reproduce escondido.
- Si no se puede descargar ningún video, queda la imagen y el botón desaparece.
- Palabras, en castellano y en inglés: "PROJECT 001" (como en el arte de Bequer), "BAMBU" y "Nació en una pintura. Ahora vive en el taller de allka." Son una propuesta: las confirma el dueño.
- En un celular, la primera pantalla es entera de Bambu: el drop empieza más abajo, al deslizar.
- Licencia: el código del repositorio es MIT. Los dos README aclaran que Bambu y los archivos de `web/public/bambu/` son de allka y FGM Labs, con todos los derechos reservados, y que no entran en esa licencia. **Necesita la confirmación del dueño y, si quiere dejarlo formal, de un abogado.** Falta saber también de quién son los derechos de la pintura original y del arte digital de Bequer, que aparecen en el taller.

Cómo se hace el video, para repetirlo:

- La escena vive en la computadora del dueño, en Documentos > allka 3D: `JLAG_bambu_digital.blend` (el personaje), `JLAG_bambu_taller.blend` (el personaje en el taller) y `JLAG_bambu_taller_saludo.blend` (con la animación). Los arman tres scripts de la carpeta `scripts` de ahí: `JLAG_bambu_digital.py`, `JLAG_bambu_taller.py` y `JLAG_bambu_saludo.py`. No están en este repositorio.
- Blender 5.3 con EEVEE saca los 144 cuadros en JPEG con la cámara `Camara_vertical` (unos 4 segundos por cuadro, 10 minutos en total).
- ffmpeg los une. Los cuadros JPEG vienen en rango completo y con los colores de BT.601; el video sale en BT.709, que es lo que esperan los navegadores. Estos son los ajustes con que salieron los archivos publicados:

  ```
  VF="scale=in_color_matrix=bt601:in_range=full:out_color_matrix=bt709:out_range=tv,format=yuv420p"
  TAGS="-colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv"
  ffmpeg -framerate 24 -i JLAG_saludo_%04d.jpg -vf "$VF" $TAGS -c:v libx264 -profile:v high -preset veryfast -crf 20 -movflags +faststart -an taller-saludo.mp4
  ffmpeg -framerate 24 -i JLAG_saludo_%04d.jpg -vf "$VF" $TAGS -c:v libvpx-vp9 -crf 32 -b:v 0 -row-mt 1 -deadline good -cpu-used 1 -an taller-saludo.webm
  ```

  Con `-preset slow -crf 23` el MP4 pesaría alrededor de un 20% menos, con la misma calidad a la vista; tarda más en armarse. Solo lo usan los navegadores que no reproducen WebM.
- La imagen es el primer cuadro, guardada en WebP con calidad 80 a partir de sus píxeles (Pillow).
- El logo de allka en el cartel (15/12/2026). El dueño mandó el logo (un PNG de 220 × 220) cuando los 144 cuadros ya estaban hechos con letras provisorias, y su computadora con Blender no estaba conectada. Así que no se volvió a renderizar todo:
  - El cartel no se mueve en todo el video y Bambu nunca pasa por delante. Por eso se arregla una vez y se pega igual en los 144 cuadros.
  - Se sacaron del PNG los contornos del logo (uno de afuera y tres huecos), y se armaron como tubos de neón con el mismo material, el mismo grosor y en el mismo lugar que las letras (1,02 m de ancho).
  - Se renderizaron solo esos tubos, desde la misma cámara, en Cycles. Para comprobar, también se renderizaron las letras viejas: caen en el mismo lugar del cuadro original y con el mismo color.
  - En la placa se borraron las letras viejas (se rellenó con el degradé de la propia placa) y encima se pusieron los tubos del logo.
  - El script que pone el logo en la escena de Blender es `JLAG_bambu_cartel_logo.py`, y los contornos están en `JLAG_logo_allka.json`. Se le mandaron al dueño por el chat. Falta copiarlos a la carpeta scripts de allka 3D, en su computadora, para que el próximo render ya salga con el logo.
  - Como ahora los cuadros salen en PNG (RGB) y no en JPEG, el filtro de ffmpeg queda `scale=out_color_matrix=bt709:out_range=tv,format=yuv420p`, con los mismos ajustes de VP9 y H.264. Los colores quedaron más cerca de los cuadros originales que en la primera versión.
- Cuidado: Blender anota en cada cuadro la ruta completa del archivo `.blend`, con el nombre de usuario de la computadora. Los videos no heredan esas notas, y la imagen se guarda solo con sus píxeles. El recorrido de prueba comprueba que ninguno de los tres archivos las traiga.

Probado el 15/12/2026:

- Revisión de tipos, las 36 pruebas automáticas y el armado final.
- `web/tests/portada_walkthrough.py` con Google Chrome: celular, celular con menos movimiento, celular chico, celular de costado, computadora, sin JavaScript, un navegador que no lo deja arrancar solo, uno que no reproduce WebM (usa el MP4), los videos que no se pueden descargar, y pausar, ir a la reventa y volver.
- La vista previa de Vercel, en el navegador integrado de la app de Claude (tamaño celular y computadora): elige el WebM, arranca solo y sin sonido, el botón pausa y reproduce, se repite, y el MP4 solo también se reproduce.
- Una revisión independiente (tester y seguridad), sin fallas graves ni altas. Lo que encontró está corregido arriba, salvo lo que queda en "Pendiente".

Publicado el 15/12/2026, con el ok del dueño: el despliegue `dpl_8JTLC6u5yBZJRNkezPSDcnHnofcj` (rama `mejora/portada-bambu`, commit d6a9052) atiende archivo.allka.com.ar. Lo que había antes (`fase-3/reventa`, 6460a8b) está dentro de esta rama: lo único nuevo es la portada. Comprobado en el sitio público: la página trae a Bambu, el video arranca solo, el drop lee la red ("EN VENTA · 6 piezas") y la medición sigue puesta. Si hubiera que volver atrás, el despliegue anterior es `dpl_9st8m2a54S6kU5CvVwBLZTA16u5N`. El mismo día, también con el ok del dueño, se publicó la versión con el logo de allka en el cartel: despliegue `dpl_8zHehWvj1ULNjUaCjyTnBMaz4E5Y` (commit 97a13bb). El sitio público sirve el MP4 nuevo (840 268 bytes). Los pull requests siguen abiertos para que el dueño los una cuando quiera.

No se pudo probar: un iPhone de verdad. Qué archivo elige un iPhone depende de la versión de iOS: los más viejos usan el MP4, y los nuevos pueden elegir cualquiera de los dos. Tampoco el navegador de MetaMask en un iPhone (puede no dejarlo arrancar solo; en ese caso queda la imagen y el botón) ni una conexión lenta de verdad.

Pendiente:

- Probarlo en un iPhone de verdad (Safari y el navegador de MetaMask).
- En el probador (pull request #4) Bambu sigue figurando como "próximamente".
- Cuando la computadora del dueño esté conectada: copiar `JLAG_bambu_cartel_logo.py` y `JLAG_logo_allka.json` a Documentos > allka 3D > scripts y correrlo en `JLAG_bambu_taller_saludo.blend`.
- Si hace falta, un video ancho para la computadora: hoy se usa el mismo video vertical, al lado de las palabras.
- Los archivos de `web/public/bambu/` se vuelven a pedir en cada visita (el navegador pregunta si cambiaron y el servidor contesta que no). Si se quiere evitar, hay que ponerles la versión en el nombre y guardarlos en caché por un año.

## Prueba de la tienda virtual (15/12/2026)

Idea del dueño: que Bambu atienda la tienda y que los percheros tengan ropa de allka, como una interfaz donde se toca una prenda y se ve en detalle. Pidió primero una prueba rápida con el taller que ya existe. Rama `prueba/tienda-bambu`, que sale de `mejora/portada-bambu`. Primero fue solo un link de prueba. El 15/12/2026, después de probarla, el dueño pidió subirla: ahora la portada tiene un botón "ENTRÁ A SU TIENDA" debajo de Bambu, que lleva a `/tienda`, y la página ya no dice que es una prueba ni pide quedar afuera de los buscadores.

- Página `/tienda` (`web/src/app/tienda/page.tsx` y `web/src/components/StoreScene.tsx`).
- La imagen es el render ancho del taller (1920 × 1080, de la computadora del dueño), con el logo de allka puesto en el cartel igual que en el video: `web/public/tienda/taller.webp`, 73 KB.
- Tres puntos para tocar, ubicados con la cámara de la escena en Blender:
  - El perchero abre las prendas de allka.com.ar (las cinco del probador: remera y short BRB, remera y short MYDAWG, mochila N.U.A). Cada una se ve en detalle, con todas sus fotos, el precio en dólares a 1500 y en pesos, y el botón para comprarla en la tienda. El link lleva `utm_source=allka_archivo&utm_medium=tienda`.
  - El maniquí lleva a las piezas únicas del Archivo.
  - Bambu saluda con un globito.
- En el celular, el taller es más ancho que la pantalla: arranca con Bambu en el medio y se recorre deslizando. En la computadora entra entero.
- Los datos de las prendas salen de las páginas públicas de allka.com.ar, como en el probador. Se copiaron `web/src/catalog/store.ts`, `web/src/lib/storeFacts.ts` y `web/tests/store.test.mjs` de la rama `mejora/probador-tienda` (pull request #4), sin cambios. No se usa ninguna clave.
- Lo que falta para la versión de verdad: las prendas del perchero en el render son las genéricas del taller, y Bambu está quieto. Hay que modelar en 3D las prendas reales, poner a Bambu detrás de un mostrador y volver a renderizar en la computadora del dueño. También hay que decidir si esto reemplaza la sección "De la tienda" del probador.
- 15/12/2026, más tarde: el dueño pidió que la tienda no esté en /tienda sino en la página principal, y eligió que reemplace al video de Bambu saludando. La portada abre ahora con el taller para tocar (arriba del drop), con "PROJECT 001" y "LA TIENDA DE BAMBU" debajo. La dirección /tienda lleva a la portada (redirección temporal). Se sacaron el video, su componente y sus textos. El próximo paso que el dueño aceptó: renderizar en su computadora el taller ancho con Bambu saludando, para que se mueva dentro de la tienda. Publicado el 15/12/2026: despliegue `dpl_4ZrCKfEhtmJnybkAokBCuCRjC5Bz` (commit 4265262). Comprobado en el sitio público: la portada abre con el taller y los datos reales de allka.com.ar, y /tienda lleva a la portada. Para volver atrás: `dpl_3qNVyWGhtci7oD3CrEFCMkvC5DML`.
- Antes, ese mismo día, había quedado publicada en /tienda, con el ok del dueño: despliegue `dpl_3qNVyWGhtci7oD3CrEFCMkvC5DML` (rama `prueba/tienda-bambu`, commit 5c7bdea) en archivo.allka.com.ar/tienda, con los datos y fotos reales de allka.com.ar. Incluye todo lo publicado antes (portada con el logo). Para volver atrás: `dpl_8zHehWvj1ULNjUaCjyTnBMaz4E5Y`.
- Revisión independiente antes de publicar (tester y seguridad): sin fallas críticas. Lo que encontró ya está corregido:
  - Las fotos de una prenda se veían recortadas y agrandadas: ahora cada foto es cuadrada y entera, y no pasa de la mitad de la pantalla.
  - Al pasar de la lista a una prenda, la hoja empieza arriba y el foco va a donde está la persona.
  - Si alguien se va de la tienda con la hoja abierta, la hoja se cierra. Next guarda la página escondida, y en algunos iPhone una hoja abierta podía trabar la portada.
  - Otros arreglos: el aviso entra en un celular chico; el taller se vuelve a centrar si se gira el celular; la página de atrás no se mueve con la hoja abierta; un lector de pantalla anuncia el saludo de Bambu; en inglés los pesos dicen ARS; no se repiten fotos.
- Probado: revisión de tipos, las 53 pruebas automáticas, el armado, `web/tests/tienda_walkthrough.py` y `web/tests/portada_walkthrough.py`, que ahora también recorre el botón de la portada hasta la tienda. La tienda se probó en celular, celular chico, celular de costado y computadora; las fotos de la tienda se reemplazan por cuadrados de prueba. También se probó irse a la portada con la hoja abierta y volver. Las fotos de la tienda no se pudieron ver en la computadora de prueba, que no llega a allka.com.ar. Sí se ven desde el celular.

## Próximos pasos

El orden completo está en [docs/HOJA_DE_RUTA.md](docs/HOJA_DE_RUTA.md). Lo inmediato:

1. El dueño prueba https://archivo.allka.com.ar desde el celular con MetaMask (pestaña Explorar de la barra de abajo) o Fluent: comprar una prenda de prueba (la 102 o la 103; la 101 figura vendida) y verla en Mi archivo; una segunda persona compra otra. Con eso decide si aprueba la Fase 2 y dice si el aviso de MetaMask sigue saliendo en la dirección nueva.
2. Si el aviso sigue: el dueño manda el pedido de revisión por el chat de soporte de MetaMask.
   Los dos arreglos del 06/12/2026 (el saldo en CFX y la compra cancelada desde la billetera) ya están en el sitio público desde ese día, con el ok del dueño: su prueba se hace con el sitio corregido. Antes de aprobar la Fase 2, el dueño decide si Analytics sigue midiendo las compras.
3. Con la Fase 2 aprobada: el dueño une el pull request #2 a `main` (botones **Ready for review**, **Merge pull request** y **Confirm merge**).
4. Reventa: el Mercado nuevo está en la testnet desde el 06/12/2026 y la pantalla ya lo lee. El dueño prueba la reventa desde el celular con dos billeteras, en la vista previa de la rama `fase-3/reventa`: una compra una pieza del drop 2, la publica o acepta una oferta de la otra, y las dos miran la plata y las piezas en Mi archivo.
5. Después, la etapa siguiente de la hoja de ruta: el ingreso con mail. Antes de programar: cuenta del dueño en el proveedor y propuesta escrita de cómo se paga el gas.
6. En paralelo, a cargo del dueño: consulta a Conflux y a Alchemy Pay por el pago con tarjeta, preguntas al abogado y al contador (ahora también las de la reventa), elegir el primer muñeco y juntar el catálogo del primer drop real.
7. Antes de programar el pago con tarjeta: propuesta escrita del módulo de venta que compra a nombre del cliente, para que el dueño la apruebe.
