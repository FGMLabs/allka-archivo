import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

/**
 * Puts a new market next to an NFT contract that is already deployed on a TEST network, and retires the market it
 * replaces. It deploys the market, has the administration authorize it and then has the administration disable
 * the previous one. Disabling a market cannot be undone: holders who approved the old market approve the new one
 * the next time they sell, and listings left in the old market can never be taken.
 *
 * The deploying account has to be the administration of the NFT contract, as it is in the deployments made with
 * Testnet.ts. Never use this module on mainnet: there the administration is a separate account kept offline, and
 * replacing a market goes through its own procedure.
 *
 * The defaults are the contracts of the deployment of 28/11/2026 on the testnet of Conflux eSpace (see ESTADO.md):
 * on that network the module needs no parameters. Anywhere else, give `prenda` and `previousMarket`.
 *
 * A deployment remembers the modules it ran. To replace the market a second time on the same network, copy this
 * module under another name: running it again as it is does nothing.
 */
export default buildModule("AllkaArchivoReplaceMarket", (m) => {
  const deployer = m.getAccount(0);

  const prendaAddress = m.getParameter("prenda", "0xB547516c3E028b9eF74d17Da0919DCa60C5bB5BF");
  const previousMarket = m.getParameter("previousMarket", "0xeD6Db0aF1F92d437D0d4dD2080bC5f9c9FEEB7A0");
  // Amounts are in units of the payment token, which has 6 decimals: 1_000_000 is 1 USDT0.
  const marketMinPrice = m.getParameter("marketMinPrice", 1_000_000n);
  // The account of the brand, which receives 3% of every resale. On a test network, the deploying account.
  const royaltyRecipient = m.getParameter("royaltyRecipient", deployer);

  const prenda = m.contractAt("Prenda", prendaAddress);
  const mercado = m.contract("Mercado", [prenda, marketMinPrice, royaltyRecipient]);

  // First the new market can move the NFTs its holders approve; only then the old one stops for good.
  const authorized = m.call(prenda, "authorizeMarket", [mercado], { from: deployer });
  m.call(prenda, "disableMarket", [previousMarket], { from: deployer, after: [authorized] });

  return { prenda, mercado };
});
