import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { network } from "hardhat";
import { getAddress } from "viem";

import ReplaceMarketModule from "../ignition/modules/ReplaceMarket.js";
import TestnetModule from "../ignition/modules/Testnet.js";

// The deployment modules for test networks, run on a simulated network: what they deploy, how they wire the
// contracts together and which values they use when nobody says otherwise.

describe("The deployment module for test networks", async function () {
  it("deploys the four contracts and wires them with its default values", async function () {
    const { ignition, viem } = await network.create();
    const [deployer] = await viem.getWalletClients();
    const me = getAddress(deployer.account.address);

    const { usdt, prenda, venta, mercado } = await ignition.deploy(TestnetModule);

    // The deploying account is the administration, the treasury, the operator and the account of the brand.
    assert.equal(getAddress(await prenda.read.owner()), me);
    assert.equal(getAddress(await prenda.read.treasury()), me);
    assert.equal(getAddress(await venta.read.operator()), me);
    assert.equal(getAddress(await mercado.read.royaltyRecipient()), me);
    assert.equal(await prenda.read.pauser(), "0x0000000000000000000000000000000000000000");

    // The three contracts use the test token and name the same NFT contract.
    assert.equal(getAddress(await prenda.read.paymentToken()), getAddress(usdt.address));
    assert.equal(getAddress(await venta.read.paymentToken()), getAddress(usdt.address));
    assert.equal(getAddress(await mercado.read.paymentToken()), getAddress(usdt.address));
    assert.equal(getAddress(await venta.read.prenda()), getAddress(prenda.address));
    assert.equal(getAddress(await mercado.read.prenda()), getAddress(prenda.address));

    // The sale module can create NFTs and the market can move them; not the other way round.
    assert.equal(await prenda.read.isMinter([venta.address]), true);
    assert.equal(await prenda.read.isMinter([mercado.address]), false);
    assert.equal(await prenda.read.marketStatus([mercado.address]), 1);
    assert.equal(await prenda.read.marketStatus([venta.address]), 0);
    assert.equal(await prenda.read.paused(), false);
    assert.equal(await prenda.read.transfersOpen(), false);

    assert.equal(await prenda.read.name(), "Allka Archivo (testnet)");
    assert.equal(await prenda.read.symbol(), "tALLKA");
    assert.equal(await usdt.read.decimals(), 6);
    // Drops can open ten minutes after they are loaded: a value for testing, never for mainnet.
    assert.equal(await venta.read.openingDelay(), 600);
    assert.equal(await venta.read.minPrice(), 1_000_000n);
    assert.equal(await venta.read.maxStorageFee(), 100_000_000n);
    assert.equal(await mercado.read.minPrice(), 1_000_000n);
    assert.equal(await mercado.read.MAX_LISTING_DURATION(), 30n * 24n * 60n * 60n);
    assert.equal(await mercado.read.MAX_BID_DURATION(), 30n * 24n * 60n * 60n);
    // Of every resale, 3% for the brand and 2% for the treasury.
    assert.equal(await mercado.read.ROYALTY_BPS(), 300n);
    assert.equal(await mercado.read.FEE_BPS(), 200n);
  });

  it("takes the treasury, the operator, the account of the brand and the opening delay from parameters", async function () {
    const { ignition, viem } = await network.create();
    const [deployer, treasury, operator, brand] = await viem.getWalletClients();

    const { prenda, venta, mercado } = await ignition.deploy(TestnetModule, {
      parameters: {
        AllkaArchivoTestnet: {
          treasury: treasury.account.address,
          operator: operator.account.address,
          royaltyRecipient: brand.account.address,
          openingDelay: 3600,
        },
      },
    });

    assert.equal(getAddress(await prenda.read.treasury()), getAddress(treasury.account.address));
    assert.equal(getAddress(await venta.read.operator()), getAddress(operator.account.address));
    assert.equal(getAddress(await mercado.read.royaltyRecipient()), getAddress(brand.account.address));
    assert.equal(await venta.read.openingDelay(), 3600);
    // The administration is always the deploying account: the module has no parameter for it.
    assert.equal(getAddress(await prenda.read.owner()), getAddress(deployer.account.address));
  });

  // The module that replaces the market, run against a deployment that already exists: the way a new market gets
  // next to the NFT contract of the testnet, which stays where it is.
  it("replaces the market of an existing deployment: the new one is authorized and the old one is retired", async function () {
    const { ignition, viem } = await network.create();
    const [deployer, , , brand] = await viem.getWalletClients();
    const existing = await ignition.deploy(TestnetModule);

    const { mercado } = await ignition.deploy(ReplaceMarketModule, {
      parameters: {
        AllkaArchivoReplaceMarket: {
          prenda: existing.prenda.address,
          previousMarket: existing.mercado.address,
          royaltyRecipient: brand.account.address,
        },
      },
    });

    assert.notEqual(getAddress(mercado.address), getAddress(existing.mercado.address));
    assert.equal(getAddress(await mercado.read.prenda()), getAddress(existing.prenda.address));
    assert.equal(getAddress(await mercado.read.paymentToken()), getAddress(existing.usdt.address));
    assert.equal(getAddress(await mercado.read.royaltyRecipient()), getAddress(brand.account.address));
    assert.equal(await mercado.read.minPrice(), 1_000_000n);
    // 1 is authorized and 2 is disabled for good.
    assert.equal(await existing.prenda.read.marketStatus([mercado.address]), 1);
    assert.equal(await existing.prenda.read.marketStatus([existing.mercado.address]), 2);
    // Nothing else moved: same administration, same sale module.
    assert.equal(getAddress(await existing.prenda.read.owner()), getAddress(deployer.account.address));
    assert.equal(await existing.prenda.read.isMinter([existing.venta.address]), true);
  });

  it("the module that replaces the market stops if the account that runs it is not the administration", async function () {
    const { ignition, viem } = await network.create();
    const [, admin, operator, treasury] = await viem.getWalletClients();
    const usdt = await viem.deployContract("TestUSDT0");
    const prenda = await viem.deployContract("Prenda", [
      "Allka Archivo",
      "ALLKA",
      usdt.address,
      treasury.account.address,
      admin.account.address,
      "",
    ]);
    const oldMarket = await viem.deployContract("Mercado", [prenda.address, 1_000_000n, treasury.account.address]);
    await prenda.write.authorizeMarket([oldMarket.address], { account: admin.account });
    void operator;

    await assert.rejects(
      ignition.deploy(ReplaceMarketModule, {
        parameters: {
          AllkaArchivoReplaceMarket: { prenda: prenda.address, previousMarket: oldMarket.address },
        },
      }),
      (error: Error) => {
        assert.match(error.message, /OwnableUnauthorizedAccount/);
        return true;
      },
    );
    // The old market is still the one in force.
    assert.equal(await prenda.read.marketStatus([oldMarket.address]), 1);
  });

  // The test token can only be deployed on the testnet of Conflux eSpace (71) and on the local simulated network
  // (31337). The module starts with it, so on any other network it stops before it creates anything.
  for (const chainId of [1030, 1]) {
    it(`stops at the test token and creates nothing on a network with chain id ${chainId}`, async function () {
      const { ignition, viem } = await network.create({ override: { chainId } });
      const publicClient = await viem.getPublicClient();
      const [deployer] = await viem.getWalletClients();
      assert.equal(await publicClient.getChainId(), chainId);

      await assert.rejects(ignition.deploy(TestnetModule), (error: Error) => {
        assert.match(error.message, /OnlyForTestNetworks/);
        return true;
      });
      assert.equal(await publicClient.getTransactionCount({ address: deployer.account.address }), 0);
      assert.equal(await publicClient.getBlockNumber(), 0n);
    });
  }
});

