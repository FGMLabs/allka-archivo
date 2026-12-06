# Allka Archivo — Hoja de ruta

Estado: propuesta el 02/12/2026, a pedido del dueño, que respondió "ok" ese mismo día. Se tomó como ok a la dirección propia y al orden de las etapas. La versión para leer con el dueño es el documento "JLAG_Hoja de ruta — Allka Archivo".

Siguen valiendo las reglas de [CLAUDE.md](../CLAUDE.md): no se escribe código de una etapa hasta que el dueño aprueba la anterior, todo en testnet hasta que el dueño diga lo contrario, y lo que necesita abogado, contador o auditoría se marca y no se da por resuelto.

## A dónde vamos

El dueño pidió el 02/12/2026 cinco cosas:

1. Vender ropa de allka en este sitio.
2. Que quien compra pueda revender.
3. Que el cliente pague con plata común (pesos, tarjeta) y que FGM cobre en USDT0 en Conflux.
4. Que el cliente entre con su mail y también con su billetera.
5. Que el personaje se use en un mundo virtual para reuniones, pop-ups y eventos.

## Dónde estamos

| Objetivo | Hoy, en testnet | Falta |
|---|---|---|
| Vender ropa | Compra con billetera y USDT0 de prueba | Catálogo real, reclamo, panel, mainnet |
| Reventa | Contrato `Mercado` desplegado y probado | Las pantallas; cómo cobra quien no usa cripto |
| Pago con plata común | Nada | Módulo de venta nuevo, proveedor de pagos, abogado y contador |
| Mail o billetera | Solo billetera | Cuentas con mail; gas a cargo de FGM |
| Mundo virtual | Muñeco 3D base con probador y foto | Personajes y prendas en 3D; la sala |

Problemas conocidos de lo que hay: el aviso de posible estafa de MetaMask en `allka-archivo.vercel.app`, dos firmas y CFX en cada compra, y un catálogo de prueba.

## Etapas

Cada etapa termina con algo que el dueño prueba desde el celular, la lista de lo que se probó y su aprobación.

| Etapa | Qué queda funcionando | Depende de | Fase de la arquitectura |
|---|---|---|---|
| 1. Cerrar lo pendiente | Sitio en `archivo.allka.com.ar` y PR #1 en `main` (hechos el 02/12/2026). Falta: compra probada por el dueño, y pedido de revisión a MetaMask si el aviso sigue en la dirección nueva | Prueba y aprobación del dueño | Cierre de la Fase 2 |
| 2. Ingreso con mail | El cliente entra con mail y código; el sitio le crea una billetera, sin ventanas de firma y sin que compre CFX. La billetera propia sigue funcionando | Cuenta del dueño en el proveedor de billeteras con mail | Nueva (estaba después de la versión 1) |
| 3. Reventa | Publicar, ofertar, comprar y vender desde el sitio, por diseño, con 3% para la marca y 2% para FGM. Adelantada el 05/12/2026 a pedido del dueño: el Mercado nuevo y la pantalla están hechos (ver ESTADO.md, "Reventa (Fase 3)"); falta desplegar el Mercado en la testnet y que el dueño la pruebe | Despliegue del Mercado nuevo por el dueño | Fase 3 |
| 4. Reclamo y panel | El cliente pide la prenda con talle y dirección; el dueño carga un drop sin tocar código. Versión 1 completa en testnet | Base de datos | Fase 4 |
| 5. Pago con tarjeta | El cliente paga en pesos; FGM recibe USDT0 | Proveedor de pagos, abogado, contador | Estaba después de la versión 1; se adelanta para que entre en la auditoría |
| 6. Seguridad, auditoría y mainnet | Revisión interna, auditoría externa, textos legales, primer drop con plata real | Auditor, abogado, contador | Fases 5 y 6 |
| 7. Mundo virtual | Sala 3D en el navegador, con el personaje vestido con las prendas del cliente | Personajes y prendas en 3D | Nueva |

Cambio de orden respecto de la arquitectura, con el ok del dueño del 02/12/2026: el ingreso con mail pasa antes que la reventa. Motivo: sin él, nadie que no use cripto puede probar el sitio, y el aviso de MetaMask espanta a los que sí.

En paralelo desde hoy, porque tardan y no dependen del código:

- Trámites del pago con tarjeta: consultas a proveedores, abogado y contador. Tienen que estar para la etapa 5.
- Catálogo real: fotos, video, descripciones, precios, cantidades y talles. Tiene que estar para la etapa 4.
- Personajes y prendas como modelos 3D. Tienen que estar para la etapa 7.

Las etapas 1 a 4 son trabajo de días cada una para el equipo técnico; el ritmo lo ponen las pruebas y aprobaciones del dueño. Las etapas 5 y 6 dependen de terceros.

## Qué hay que resolver

Entre paréntesis, quién lo resuelve. Abogado, contador y proveedor quieren decir que no está resuelto.

### Vender ropa de allka

- Qué se vende acá: solo piezas limitadas o todos los drops. Se recomienda empezar con piezas limitadas y dejar el resto en allka.com.ar. (Dueño)
- Catálogo real. Hoy está escrito en el código; en la etapa 4 pasa al panel. (Dueño y allka)
- Stock compartido con allka.com.ar: quién lo descuenta y cuándo, para no vender dos veces la misma prenda. (Dueño y equipo técnico)
- Pedido y envío: dirección y talle en una base de datos privada, nunca en la cadena. Falta decidir países, quién paga el envío y qué pasa si un paquete se pierde. (Dueño)
- Cuota de guarda: si se mantiene, ahora que la prenda se puede confeccionar al reclamarla. (Dueño)
- Arrepentimiento: botón obligatorio y 10 días corridos para revocar una compra a distancia. Falta definir cómo se devuelve una compra que es un NFT y si una prenda hecha a pedido tiene excepción. (Abogado)
- Factura: cuándo se factura y quién. La plata entra a la tesorería de FGM y la prenda la hace allka. (Contador)

### Entrar con mail o con billetera

- Proveedor de billeteras con mail. Candidato: Privy. Falta la cuenta del dueño y una prueba contra la testnet. (Dueño y equipo técnico)
- Gas: el cliente no compra CFX. Propuesta inicial: el servidor le manda unos centavos de CFX a cada cuenta en su primera compra, con límites contra el abuso. (Equipo técnico)
- Sin ventanas de firma: la compra se confirma con un botón del sitio. El sitio pasa a cargar con más responsabilidad de seguridad y pide una revisión más dura. (Equipo técnico)
- De quién es la billetera: el cliente tiene que poder recuperarla y exportarla. Confirmar que crearla no convierte a FGM en custodio. (Abogado)
- Datos personales: mails y direcciones. Política de privacidad y ley de datos personales. (Abogado)
- Aviso de MetaMask: dirección propia y pedido de revisión. (Equipo técnico, con el ok del dueño)

### Pagar con plata común y cobrar en USDT0

El contrato siempre cobra en USDT0. Lo que hay que resolver es quién convierte los pesos del cliente en USDT0, y cuándo.

- Módulo de venta nuevo: una billetera autorizada paga en USDT0 y el NFT va al cliente. `Prenda` no cambia. Se propone por escrito y se espera el ok. (Equipo técnico)
- Camino A, un proveedor hace todo: el cliente paga con tarjeta en la pantalla del proveedor y el proveedor entrega el NFT. Candidato: Alchemy Pay. Falta confirmar que su cobro de NFT funciona en Conflux eSpace, que liquida en USDT0 en Conflux, comisiones y tarjetas argentinas. Crossmint no tiene a Conflux en su lista pública de redes. (Proveedor y dueño)
- Camino B, cobrar en pesos y convertir con un servicio local (por ejemplo Manteca o Bitso Business). Falta confirmar si entregan USDT0 en Conflux o hay que traerlo desde otra red. (Proveedor)
- Camino C, cobrar con el mismo cobro de allka.com.ar, con cuotas, y que FGM compre USDT0 aparte y mantenga cargada la billetera que le paga al contrato. (Dueño y contador)
- Recomendación: averiguar el camino A con Alchemy Pay y con el equipo de Conflux, y hacer el módulo de forma que sirva para los tres. En testnet el pago con tarjeta se simula.
- Contracargos: el comprador puede desconocer la compra semanas después y el NFT no vuelve. Propuesta: espera antes de poder revender o reclamar una prenda pagada con tarjeta, límites por cliente y un proveedor que cubra el fraude. (Equipo técnico y proveedor)
- Precio en pesos: mostrar el precio en USDT0 al cambio del momento y decidir quién absorbe la diferencia. (Dueño y contador)
- Registro ante la CNV como proveedor de servicios de activos virtuales: la duda está en la reventa entre clientes y en las billeteras con mail. Tiene que estar respondido antes de mainnet. (Abogado)
- Qué se hace con los USDT0 cobrados: cuánto se guarda, cómo se pasa a pesos y cómo se registra. (Contador)

### Que el cliente revenda

- Las pantallas: publicar con precio y vencimiento, cancelar y comprar. (Equipo técnico)
- Cobrar sin saber de cripto: el vendedor recibe USDT0 y tiene que poder usarlo en otra prenda, mandarlo a otra billetera o pasarlo a pesos. Lo último necesita un proveedor. (Equipo técnico y proveedor)
- Reglas de la reventa: términos y condiciones entre clientes e impuestos de quien revende. (Abogado y contador)
- Colección Genesis (Conflux Arena, 15 al 25/12/2026): pide un mercado aparte, todavía sin aprobar. No llega a mainnet para esa fecha, porque antes va la auditoría. (Dueño y equipo técnico)

### Personaje y mundo virtual

- Personajes: elegir el primer muñeco de la familia y hacerlo como modelo 3D con esqueleto, en un formato estándar de avatares (VRM). (Dueño, Bequer y un modelador 3D)
- Prendas en 3D: cada prenda real necesita su gemela 3D. Decidir si allka diseña en 3D o se paga a un modelador por prenda. (Dueño)
- Plataforma: se propone una sala propia en el navegador con un motor abierto (por ejemplo Hyperfy). Roblox no deja vender artículos del juego por fuera de su plataforma sin un contrato con ellos. (Equipo técnico)
- Que la sala reconozca la ropa: lee la cadena, como hoy hace MI ARMARIO. (Equipo técnico)
- Gente y moderación: servidores para voz y chat, reglas de convivencia y alguien que modere. (Dueño y equipo técnico)
- Empezar chico: una sala para un lanzamiento con fecha y hora, y medir cuánta gente entra. (Dueño)
- Celulares: modelos livianos. (Modelador y equipo técnico)

### Seguridad y salida a mainnet

Se suma a la lista "Antes de mainnet" de [ESTADO.md](../ESTADO.md).

- La auditoría externa incluye el módulo de tarjeta. Hay que pedir presupuesto. (Auditor y dueño)
- Cuatro billeteras de FGM separadas: operador, tesorería, administración y pausa. Las crea el dueño. (Dueño)
- Operación: quién atiende consultas, quién despacha y quién mira los avisos de la cadena. (Dueño)

### Lo que hay que presupuestar

Sin precios confirmados todavía.

- Auditoría externa de los contratos, una vez, antes de mainnet.
- Comisión del proveedor de pagos, en cada venta con tarjeta.
- Abogado y contador, por las consultas de esta hoja y los textos legales.
- Modelado 3D, por personaje y por prenda.
- Servidores de la sala virtual, todos los meses mientras esté abierta.
- Cuentas con mail (el proveedor es gratis para empezar y pasa a ser pago al crecer) y el gas que FGM pague por cada cliente, que son centavos.

## Lo que le toca al dueño para destrabar

Hecho el 02/12/2026: los contratos están en `main` (pull request #1) y el sitio tiene su dirección propia.

1. Probar una compra desde el celular en https://archivo.allka.com.ar y aprobar la Fase 2.
2. Decir si el aviso de MetaMask sigue saliendo en la dirección nueva. Si sigue, mandar el pedido de revisión por el chat de soporte de MetaMask.
3. Con la Fase 2 aprobada, unir el pull request #2 a `main`.

## Datos verificados el 02/12/2026

Volver a verificar antes de usarlos.

- Alchemy Pay vende USDT0 en Conflux con moneda común desde fines de mayo de 2026. https://crypto-economy.com/alchemy-pay-adds-usdt0-fiat-access-on-conflux/
- Alchemy Pay tiene un cobro de NFT con tarjeta y medios locales, para venta primaria y reventa, con entrega en la cadena; su guía dice que no pide verificación de identidad al comprador (confirmar hasta qué monto). No dice si funciona en Conflux eSpace. https://alchemypay.readme.io/docs/alchemy-pay-nft-checkout y https://alchemypay.readme.io/docs/introduction-4
- Medios de pago de Alchemy Pay en Argentina, según su ayuda: Khipu y Rapipago. https://support.alchemypay.org/hc/en-us/articles/23455052460443-What-payment-methods-and-currencies-are-supported-on-Alchemy-Pay
- El producto de cobro en cripto de Alchemy Pay liquida por defecto en USDT de Tron; otras monedas, a pedido. https://alchemypay.readme.io/docs/alchemy-pay-crypto-payment
- Crossmint no tiene a Conflux en su lista de redes; para otras redes pide contactar a ventas. https://docs.crossmint.com/introduction/supported-chains
- Privy acepta cualquier red compatible con EVM por configuración. https://docs.privy.io/basics/react/advanced/configuring-evm-networks Precios: https://www.privy.io/pricing
- Botón de arrepentimiento: Disposición 954/2025 de la Subsecretaría de Defensa del Consumidor y Lealtad Comercial, que derogó la Resolución 424/2020. Tiene excepciones (artículo 1.116 del Código Civil y Comercial, productos ya usados, compras para revender, perecederos). https://www.boletinoficial.gob.ar/detalleAviso/primera/330827/20250904
- Proveedores de servicios de activos virtuales: Resolución General CNV 1058/2025. Entre las actividades alcanzadas están la transferencia y la custodia o administración de activos virtuales; quedan afuera quienes solo proveen billeteras de autocustodia. https://www.boletinoficial.gob.ar/detalleAviso/primera/322539/20250314 y https://www.argentina.gob.ar/normativa/recurso/219405/texact-TituloXIV-CapIII/htm
- Un resumen de un estudio jurídico dice que recibir activos virtuales como pago de productos o servicios queda fuera de ese régimen. No reemplaza al abogado. https://abogados.com.ar/index.php/resolucion-general-cnv-n1058-regulacion-de-proveedores-de-servicios-de-activos-virtuales-psav/36529
- Roblox prohíbe vender artículos de la plataforma con servicios o productos de afuera, salvo contrato con Roblox, y las ventas de contenido virtual en mercados secundarios de afuera. https://en.help.roblox.com/hc/en-us/articles/203313410-Roblox-Rules-of-Conduct
- Hyperfy es un motor abierto para mundos 3D en el navegador, que se puede alojar en un dominio propio y usa avatares VRM. https://github.com/hyperfy-xyz/hyperfy
- En MetaMask para celular, el navegador está en la pestaña Explore de la barra de abajo. https://support.metamask.io/configure/wallet/how-to-use-the-metamask-mobile-browser
- MetaMask clasifica los sitios como verificado, advertencia o malicioso. Un aviso mal puesto sobre una dirección web se reclama por su chat de soporte, con la dirección marcada, la red, capturas y enlaces oficiales. https://support.metamask.io/configure/wallet/security-alerts/
- El dominio `allka.com.ar` tiene en Vercel un registro comodín (`*`) que ya apunta a Vercel: sumar un subdominio a un proyecto no cambia ningún registro. Comprobado al crear `archivo.allka.com.ar`: los siete registros quedaron iguales.

## Sin verificar todavía

- Si el cobro de NFT de Alchemy Pay funciona en Conflux eSpace, si liquida en USDT0 en Conflux, sus comisiones y qué tarjetas argentinas acepta.
- Si Manteca, Bitso Business u otro servicio local entregan USDT0 en Conflux.
- Privy contra la testnet de Conflux eSpace, y los límites de su plan gratis.
- Otros proveedores de billeteras con mail.
- Una billetera de varias firmas para la administración en Conflux eSpace.
- Precio y plazos de una auditoría externa.
- Costo de servidores para una sala 3D con voz.
