import { existsSync, readFileSync } from "node:fs";

import { network } from "hardhat";
import { getAddress, keccak256, toHex, type Address, type Hex } from "viem";

import TestnetModule from "../ignition/modules/Testnet.js";

// Loads a small test drop into the system deployed with ignition/modules/Testnet.ts, so that there is something to
// buy while trying the contracts on a test network. Run it with the account that deployed, which is the operator:
//
//   npx hardhat run scripts/create-test-drop.ts --network confluxESpaceTestnet
//
// The first drop of a deployment has three garments of three different designs (101 to 103). From the second drop
// on, a drop has two designs with three garments each (for the second drop: 201 to 203 and 204 to 206). The
// garments of a design are created with the same fingerprint, which is what lets somebody bid for the design on
// the market and any holder of one of its garments take the bid. The website's test catalog
// (web/src/catalog/index.ts) follows the same rule: change both together.
//
// Every garment costs 5 test USDT0. The drop has no early window and opens as soon as the sale contract allows
// (ten minutes after loading, with the default values of the test deployment).

const PRICE = 5_000_000n; // 5 test USDT0: the token has 6 decimals
const DAY = 24 * 60 * 60;
// Free storage for 30 days, then 1 test USDT0 for every 30 days, 3 at most.
const STORAGE = { freePeriod: 30 * DAY, feePerPeriod: 1_000_000n, maxFee: 3_000_000n };
const NO_SNAPSHOT = `0x${"00".repeat(32)}` as const;
const DESIGNS = ["A", "B"];
const GARMENTS_PER_DESIGN = 3;

const { ignition, viem } = await network.create();
const publicClient = await viem.getPublicClient();
const chainId = await publicClient.getChainId();

// On a real network the sale contract is the one of the deployment recorded in ignition/deployments. The test
// module is not run again there: once the code of a contract changes, Ignition refuses to go over a deployment
// made with the old code. On the simulated network there is no deployment yet, so the module makes one.
const recorded = `ignition/deployments/chain-${chainId}/deployed_addresses.json`;
let ventaAddress: Address;
if (existsSync(recorded)) {
  const addresses = JSON.parse(readFileSync(recorded, "utf8")) as Record<string, string>;
  const found = addresses["AllkaArchivoTestnet#Venta"];
  if (found === undefined) {
    throw new Error(`${recorded} names no sale contract: deploy with ignition/modules/Testnet.ts first`);
  }
  ventaAddress = getAddress(found);
} else {
  const deployed = await ignition.deploy(TestnetModule);
  ventaAddress = deployed.venta.address;
}
const venta = await viem.getContractAt("Venta", ventaAddress);

const dropNumber = (await venta.read.dropCount()) + 1;
const openingDelay = await venta.read.openingDelay();
const now = (await publicClient.getBlock()).timestamp;
// Two minutes of margin over the shortest delay allowed, for the time the transaction takes to be included.
const start = Number(now) + Number(openingDelay) + 120;

// Garment numbers that no earlier test drop used: the hundreds are the number of the drop.
const firstId = BigInt(dropNumber) * 100n + 1n;
const items: { tokenId: bigint; price: bigint; contentHash: Hex }[] = [];
const summary: string[] = [];
if (dropNumber === 1) {
  for (let i = 0; i < 3; i++) {
    const tokenId = firstId + BigInt(i);
    items.push({ tokenId, price: PRICE, contentHash: keccak256(toHex(`test garment ${tokenId}`)) });
  }
  summary.push(`three garments of three designs: ${items.map((item) => item.tokenId).join(", ")}`);
} else {
  for (const [d, design] of DESIGNS.entries()) {
    const contentHash = keccak256(toHex(`test design ${dropNumber}${design}`));
    const tokenIds: bigint[] = [];
    for (let i = 0; i < GARMENTS_PER_DESIGN; i++) {
      const tokenId = firstId + BigInt(d * GARMENTS_PER_DESIGN + i);
      tokenIds.push(tokenId);
      items.push({ tokenId, price: PRICE, contentHash });
    }
    summary.push(`design ${design}: garments ${tokenIds.join(", ")}`);
  }
}

const hash = await venta.write.createDrop([start, start, NO_SNAPSHOT, STORAGE, items]);
await publicClient.waitForTransactionReceipt({ hash });

console.log(`Drop ${dropNumber} loaded in the sale contract ${venta.address}`);
for (const line of summary) console.log(`  ${line}`);
console.log(`  price of each: ${PRICE} units (5 test USDT0)`);
const opensAt = new Date(start * 1000);
const buenosAires = opensAt.toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hour12: false });
console.log(`  opens at: ${buenosAires} (Buenos Aires), ${opensAt.toISOString()} (UTC), ${start}`);
console.log(`  transaction: ${hash}`);
