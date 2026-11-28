# Sitio de Allka Archivo

Next.js 16 (App Router) con wagmi y viem. Muestra el drop actual, la página de cada prenda con su compra en USDT0 y "Mi archivo" con las piezas de la billetera conectada. Lee los contratos desplegados en la testnet de Conflux eSpace (las direcciones están en `src/config/network.ts`).

## Levantarlo

Hace falta Node.js 22.13 o posterior.

```bash
cd web
npm install
npm run dev        # http://localhost:3000, contra la testnet
```

`npx next typegen && npx tsc --noEmit` revisa los tipos y `npm run build` arma la versión final.

## Variables

| Variable | Para qué | Por defecto |
|---|---|---|
| `NEXT_PUBLIC_NETWORK` | `testnet` o `local` | `testnet` |
| `RPC_URL` | Nodo de Conflux que usa el servidor para leer (no llega al navegador) | `https://evmtestnet.confluxrpc.com` |
| `NEXT_PUBLIC_LOCAL_PRENDA`, `NEXT_PUBLIC_LOCAL_VENTA`, `NEXT_PUBLIC_LOCAL_MERCADO`, `NEXT_PUBLIC_LOCAL_TOKEN` | Direcciones en la red local | — |

Las variables `NEXT_PUBLIC_` quedan a la vista de cualquiera en el navegador: nunca van claves ahí.

## Probarlo contra una red local

Desde la raíz del repositorio:

```bash
npx hardhat node                                                   # una terminal, queda abierta
npx hardhat run scripts/create-test-drop.ts --network localhost    # otra terminal
```

El script despliega en la red local y carga un drop que abre en diez minutos. Las direcciones quedan en `ignition/deployments/chain-31337/deployed_addresses.json`; van en `web/.env.local` con `NEXT_PUBLIC_NETWORK=local`.

## Cómo está armado

- `src/app`: páginas (`/`, `/prenda/[tokenId]`, `/archivo`) y `api/rpc`, que reenvía al nodo solo pedidos de lectura.
- `src/catalog`: los datos de cada prenda (nombre, descripción, talles) y su huella, que el sitio compara con la que guarda el contrato.
- `src/abi`: las interfaces de los contratos, copiadas de la compilación con `node scripts/export-abis.mjs` desde la raíz.
- `src/lib/i18n.tsx`: los textos en español y en inglés.
