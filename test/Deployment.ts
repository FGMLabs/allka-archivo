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
  it("replaces the market of an existing deployment: the new one sells and the old one never does again", async function () {
    const { ignition, viem, networkHelpers } = await network.create();
    const [deployer, seller, buyer, brand] = await viem.getWalletClients();
    const existing = await ignition.deploy(TestnetModule);
    const { usdt, prenda, venta } = existing;
    const oldMarket = existing.mercado;
    const usdt0 = (amount: number) => BigInt(amount) * 10n ** 6n;
    const holder = getAddress(seller.account.address);

    // Before the change: a drop with two garments, both bought by the seller, who lists number 1 on the old market.
    const opening = (await networkHelpers.time.latest()) + 600 + 60;
    await venta.write.createDrop([
      opening,
      opening,
      `0x${"00".repeat(32)}`,
      { freePeriod: 0, feePerPeriod: 0n, maxFee: 0n },
      [
        { tokenId: 1n, price: usdt0(10), contentHash: `0x${"11".repeat(32)}` },
        { tokenId: 2n, price: usdt0(10), contentHash: `0x${"11".repeat(32)}` },
      ],
    ]);
    await networkHelpers.time.increaseTo(opening);
    await usdt.write.mint([usdt0(20)], { account: seller.account });
    await usdt.write.approve([venta.address, usdt0(20)], { account: seller.account });
    await venta.write.buy([1n, 1, usdt0(10), []], { account: seller.account });
    await venta.write.buy([2n, 1, usdt0(10), []], { account: seller.account });
    const expiresAt = (await networkHelpers.time.latest()) + 7 * 24 * 60 * 60;
    await prenda.write.setApprovalForAll([oldMarket.address, true], { account: seller.account });
    await oldMarket.write.list([1n, usdt0(50), expiresAt], { account: seller.account });

    const { mercado } = await ignition.deploy(ReplaceMarketModule, {
      parameters: {
        AllkaArchivoReplaceMarket: {
          prenda: prenda.address,
          previousMarket: oldMarket.address,
          royaltyRecipient: brand.account.address,
        },
      },
    });

    assert.notEqual(getAddress(mercado.address), getAddress(oldMarket.address));
    assert.equal(getAddress(await mercado.read.prenda()), getAddress(prenda.address));
    assert.equal(getAddress(await mercado.read.paymentToken()), getAddress(usdt.address));
    assert.equal(getAddress(await mercado.read.royaltyRecipient()), getAddress(brand.account.address));
    assert.equal(await mercado.read.minPrice(), 1_000_000n);
    // 1 is authorized and 2 is disabled for good.
    assert.equal(await prenda.read.marketStatus([mercado.address]), 1);
    assert.equal(await prenda.read.marketStatus([oldMarket.address]), 2);
    // Nothing else moved: same administration, same sale module.
    assert.equal(getAddress(await prenda.read.owner()), getAddress(deployer.account.address));
    assert.equal(await prenda.read.isMinter([venta.address]), true);

    // The listing left on the old market can never be taken: the NFT contract no longer lets that market move
    // anything, even with the buyer's money approved and the seller's approval still recorded.
    await usdt.write.mint([usdt0(100)], { account: buyer.account });
    await usdt.write.approve([oldMarket.address, usdt0(50)], { account: buyer.account });
    await viem.assertions.revertWithCustomError(
      oldMarket.write.buy([1n, usdt0(50)], { account: buyer.account }),
      prenda,
      "TransferNotAllowed",
    );
    assert.equal(getAddress(await prenda.read.ownerOf([1n])), holder);

    // On the new market the same seller approves, lists and sells: 95% for the seller, 3% for the brand and 2% for
    // the treasury, which the old market did not split that way.
    const treasury = getAddress(await prenda.read.treasury());
    const before = {
      seller: await usdt.read.balanceOf([holder]),
      brand: await usdt.read.balanceOf([brand.account.address]),
      treasury: await usdt.read.balanceOf([treasury]),
    };
    await prenda.write.setApprovalForAll([mercado.address, true], { account: seller.account });
    await mercado.write.list([1n, usdt0(50), expiresAt], { account: seller.account });
    assert.equal(await mercado.read.isListingLive([1n]), true);
    await usdt.write.approve([mercado.address, usdt0(50)], { account: buyer.account });
    await mercado.write.buy([1n, usdt0(50)], { account: buyer.account });
    assert.equal(getAddress(await prenda.read.ownerOf([1n])), getAddress(buyer.account.address));
    assert.equal(await usdt.read.balanceOf([holder]), before.seller + 47_500_000n);
    assert.equal(await usdt.read.balanceOf([brand.account.address]), before.brand + 1_500_000n);
    assert.equal(await usdt.read.balanceOf([treasury]), before.treasury + 1_000_000n);

    // And a bid for the design is taken there with the other garment.
    const design = await prenda.read.contentHashOf([2n]);
    await usdt.write.approve([mercado.address, usdt0(40)], { account: buyer.account });
    await mercado.write.bid([design, usdt0(40), expiresAt, 0n, 1n, 2n, 0n], { account: buyer.account });
    await mercado.write.acceptBid([2n, buyer.account.address, usdt0(40)], { account: seller.account });
    assert.equal(getAddress(await prenda.read.ownerOf([2n])), getAddress(buyer.account.address));
    assert.equal(await usdt.read.balanceOf([mercado.address]), 0n);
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

  it("does not replace a market without being told, in its parameters, which market it retires", async function () {
    const { ignition } = await network.create();
    await assert.rejects(ignition.deploy(ReplaceMarketModule), (error: Error) => {
      assert.match(error.message, /prenda|previousMarket/);
      return true;
    });
    await assert.rejects(
      ignition.deploy(ReplaceMarketModule, {
        parameters: { AllkaArchivoReplaceMarket: { prenda: "0xB547516c3E028b9eF74d17Da0919DCa60C5bB5BF" } },
      }),
      (error: Error) => {
        assert.match(error.message, /previousMarket/);
        return true;
      },
    );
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

