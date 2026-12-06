import hre from "hardhat";

// Puts the test multicall contract (contracts/mocks/Multicall3Mock.sol) on a LOCAL node, at the address Multicall3
// has on public networks, so that the website reads from the local node in batches, as it does from those networks:
//
//   npx hardhat run scripts/local-multicall.ts --network localhost
//
// The site uses it when it is built with NEXT_PUBLIC_LOCAL_MULTICALL set to that address (see web/README.md). It
// writes the code straight into the node, which only a local node allows; on any other network it stops.

const MULTICALL3 = "0xcA11bde05977b3631167028862bE2a173976CA11";
const LOCAL_CHAIN = 31337;

const connection = await hre.network.create();
const chainId = Number(await connection.provider.request({ method: "eth_chainId" }));
if (chainId !== LOCAL_CHAIN) {
  throw new Error(`This script is only for a local node (chain ${LOCAL_CHAIN}); this is chain ${chainId}`);
}
const artifact = await hre.artifacts.readArtifact("Multicall3Mock");
await connection.provider.request({ method: "hardhat_setCode", params: [MULTICALL3, artifact.deployedBytecode] });
console.log(`Test multicall contract in place at ${MULTICALL3}`);
