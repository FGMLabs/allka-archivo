import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { network } from "hardhat";
import { encodeFunctionData, getAddress, keccak256, toHex, type Address } from "viem";

// A design holds a hundred bids. When the list is full, the market itself looks for the bid that gives way, which
// means reading the hundred bids and asking the payment token about each bidder. This test fills a list with real
// transactions, one account per bid, and measures what the bid that has to make room costs in the worst case:
// every one of the hundred bids can be taken, so the market reads them all before it finds the lowest.

const usdt0 = (amount: number) => BigInt(amount) * 10n ** 6n;
const DAY = 24 * 60 * 60;
const MAX_BIDS = 100;
/**
 * Conflux's documentation gives 30 million gas for all the eSpace transactions of a block, and older copies of it gave
 * 15 million. The bid that makes room has to be far from both.
 */
const GAS_CEILING = 3_000_000n;

describe("A full list of bids for a design", async function () {
  const { viem, networkHelpers } = await network.create();
  const publicClient = await viem.getPublicClient();
  const [, admin, treasury, brand, newcomer] = await viem.getWalletClients();

  const usdt = await viem.deployContract("TestUSDT0");
  const prenda = await viem.deployContract("Prenda", [
    "Allka Archivo",
    "ALLKA",
    usdt.address,
    treasury.account.address,
    admin.account.address,
    "",
  ]);
  const mercado = await viem.deployContract("Mercado", [prenda.address, usdt0(1), brand.account.address]);
  await prenda.write.authorizeMarket([mercado.address], { account: admin.account });

  const design = keccak256(toHex("a design many people want"));
  const bidders: Address[] = Array.from({ length: MAX_BIDS }, (_, i) =>
    getAddress(`0x${(0xb1d0000 + i).toString(16).padStart(40, "0")}`),
  );
  const priceOf = (i: number) => usdt0(100) + BigInt(i);

  it("fills with a hundred bids that have their money behind them", async function () {
    const expiresAt = (await networkHelpers.time.latest()) + 7 * DAY;
    for (const [i, bidder] of bidders.entries()) {
      await networkHelpers.impersonateAccount(bidder);
      await networkHelpers.setBalance(bidder, 10n ** 18n);
      await usdt.write.mint([priceOf(i)], { account: bidder });
      await usdt.write.approve([mercado.address, priceOf(i)], { account: bidder });
      await mercado.write.bid([design, priceOf(i), expiresAt, 0n, 0n, 2n ** 256n - 1n, 0n], { account: bidder });
    }

    assert.equal(await mercado.read.bidCountOf([design]), BigInt(MAX_BIDS));
    const listed = await mercado.read.bidsOf([design, 0n, BigInt(MAX_BIDS)]);
    assert.equal(listed.length, MAX_BIDS);
    assert.ok(listed.every((bid) => bid.funded));
  });

  it("a higher bid takes the place of the lowest one, and making room fits comfortably in a transaction", async function () {
    const expiresAt = (await networkHelpers.time.latest()) + 7 * DAY;
    const price = usdt0(500);
    await usdt.write.mint([price], { account: newcomer.account });
    await usdt.write.approve([mercado.address, price], { account: newcomer.account });

    const hash = await mercado.write.bid([design, price, expiresAt, 0n, 0n, 2n ** 256n - 1n, 0n], {
      account: newcomer.account,
    });
    const receipt = await publicClient.getTransactionReceipt({ hash });

    // The lowest bid, the first account's, is the one that left; the list still has a hundred.
    assert.equal((await mercado.read.bidOf([design, bidders[0]])).price, 0n);
    assert.equal((await mercado.read.bidOf([design, newcomer.account.address])).price, price);
    assert.equal(await mercado.read.bidCountOf([design]), BigInt(MAX_BIDS));
    for (const i of [1, 50, 99]) {
      assert.equal((await mercado.read.bidOf([design, bidders[i]])).price, priceOf(i));
    }

    console.log(`      gas used by the bid that makes room in a full list of funded bids: ${receipt.gasUsed}`);
    assert.ok(receipt.gasUsed < GAS_CEILING, `${receipt.gasUsed} gas`);
  });

  it("reading the whole list in one question fits in a call too", async function () {
    const gas = await publicClient.estimateGas({
      to: mercado.address,
      data: encodeFunctionData({ abi: mercado.abi, functionName: "bidsOf", args: [design, 0n, BigInt(MAX_BIDS)] }),
    });
    console.log(`      gas of reading the hundred bids of a design: ${gas}`);
    assert.ok(gas < GAS_CEILING, `${gas} gas`);
  });

  it("a bid without its money behind it does not get into a full list, whatever its price", async function () {
    const expiresAt = (await networkHelpers.time.latest()) + 7 * DAY;
    await viem.assertions.revertWithCustomErrorWithArgs(
      mercado.write.bid([design, usdt0(10_000), expiresAt, 0n, 0n, 2n ** 256n - 1n, 0n], { account: admin.account }),
      mercado,
      "BidNotFunded",
      [design, getAddress(admin.account.address)],
    );
    assert.equal(await mercado.read.bidCountOf([design]), BigInt(MAX_BIDS));
  });
});
