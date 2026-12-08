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
 * `prenda` and `previousMarket` have no default: they always come from a parameters file, so that every run says
 * which market it retires. The file for the first replacement on the testnet of Conflux eSpace, the market of
 * 28/11/2026, is ignition/parameters/chain-71-mercado-2.json. `previousMarket` has to be the market in force when the
 * module runs: if it was already disabled, the new market is authorized and the last step fails, leaving the market
 * in force and the new one both authorized (second independent review of the market, 06/12/2026). The guide
 * (docs/DESPLIEGUE.md) says how to check that before and after.
 *
 * A deployment remembers the modules it ran: run each replacement with its own --deployment-id and its own
 * parameters file.
 */
export default buildModule("AllkaArchivoReplaceMarket", (m) => {
  const deployer = m.getAccount(0);

  const prendaAddress = m.getParameter<string>("prenda");
  const previousMarket = m.getParameter<string>("previousMarket");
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
