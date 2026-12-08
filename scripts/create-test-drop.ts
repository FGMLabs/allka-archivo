import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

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

// Where the sale contract is. This script never deploys on a network that outlives it: a missing folder must not
// end in a second system on a public network (independent review of the market, 06/12/2026).
// - If ignition/deployments has a deployment for this chain, the sale contract is the one recorded there. The test
//   module is not run again: once the code of a contract changes, Ignition refuses to go over a deployment made
//   with the old code.
// - Without that folder, on the test network of Conflux eSpace it is the sale contract deployed on 28/11/2026.
// - Without that folder, on the simulated network (and on a local node, which shares its chain id) the module
//   makes a deployment. On any other network the script stops.
const SIMULATED_CHAIN = 31337;
const TESTNET_CHAIN = 71;
// Test drops go only to the test network of Conflux eSpace or to a simulated or local one: never anywhere else,
// even with a deployment recorded for it (second independent review of the market, 06/12/2026).
if (chainId !== SIMULATED_CHAIN && chainId !== TESTNET_CHAIN) {
  throw new Error(`This script loads test drops only on chain ${TESTNET_CHAIN} or ${SIMULATED_CHAIN}, not on chain ${chainId}`);
}
const KNOWN_SALE_CONTRACTS: Record<number, Address> = {
  [TESTNET_CHAIN]: "0x5eC50edaa37B336dF0C5b609c8a1Bd68FC3B0a8B",
};
// The folder is looked for from the root of the project, wherever the command was run from.
const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const recorded = path.join(projectRoot, "ignition", "deployments", `chain-${chainId}`, "deployed_addresses.json");
let ventaAddress: Address;
if (existsSync(recorded)) {
  const addresses = JSON.parse(readFileSync(recorded, "utf8")) as Record<string, string>;
  const found = addresses["AllkaArchivoTestnet#Venta"];
  if (found === undefined) {
    throw new Error(`${recorded} names no sale contract: deploy with ignition/modules/Testnet.ts first`);
  }
  ventaAddress = getAddress(found);
} else if (chainId === SIMULATED_CHAIN) {
  const deployed = await ignition.deploy(TestnetModule);
  ventaAddress = deployed.venta.address;
} else if (KNOWN_SALE_CONTRACTS[chainId] !== undefined) {
  ventaAddress = KNOWN_SALE_CONTRACTS[chainId];
} else {
  throw new Error(
    `No deployment is recorded for chain ${chainId} (${recorded} is missing) and this script does not deploy on a ` +
      `live network: deploy first with ignition/modules/Testnet.ts`,
  );
}
// A local node that was restarted has none of what the folder of its previous run recorded.
const code = await publicClient.getCode({ address: ventaAddress });
if (code === undefined || code === "0x") {
  throw new Error(
    `There is no contract at ${ventaAddress} on chain ${chainId}. If this is a local node that was restarted, ` +
      `delete the folder ${path.dirname(recorded)} and run this script again`,
  );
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
