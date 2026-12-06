// What the site's relay lets through to the network when a page asks to read: only the project's contracts, directly
// or in a batch through the network's multicall contract, and the balance of an account. Run: npm test
import assert from "node:assert/strict";
import { test } from "node:test";

import { encodeFunctionData, multicall3Abi, parseAbi } from "viem";

import { allowedCall } from "../src/lib/rpcRules.ts";

const PRENDA = "0xb547516c3e028b9ef74d17da0919dca60c5bb5bf";
const TOKEN = "0x6c9398e39b7db291f360f1dd58e0222247db041b";
const MULTICALL = "0xeff0078910f638cd81996cc117bccd3edf2b072f";
const SOMEBODY_ELSES = "0x00000000000000000000000000000000000000aa";
const ACCOUNT = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8";
const rules = { projectContracts: new Set([PRENDA, TOKEN]), multicall: MULTICALL };

const erc = parseAbi([
  "function ownerOf(uint256) view returns (address)",
  "function balanceOf(address) view returns (uint256)",
  "function transfer(address, uint256) returns (bool)",
]);
const ownerOf = encodeFunctionData({ abi: erc, functionName: "ownerOf", args: [101n] });
const balanceOf = encodeFunctionData({ abi: erc, functionName: "balanceOf", args: [ACCOUNT] });
const coinBalance = encodeFunctionData({ abi: multicall3Abi, functionName: "getEthBalance", args: [ACCOUNT] });

/** A batch of calls for the multicall contract, as viem builds it. */
const batch = (calls) =>
  encodeFunctionData({
    abi: multicall3Abi,
    functionName: "aggregate3",
    args: [calls.map(([target, callData]) => ({ target, allowFailure: true, callData }))],
  });

test("a read of one of the project's contracts goes through, whatever it asks", () => {
  assert.equal(allowedCall(PRENDA, ownerOf, rules), true);
  assert.equal(allowedCall(TOKEN, balanceOf, rules), true);
  assert.equal(allowedCall(PRENDA, "0x", rules), true);
});

test("a read of any other contract does not", () => {
  assert.equal(allowedCall(SOMEBODY_ELSES, balanceOf, rules), false);
  assert.equal(allowedCall(SOMEBODY_ELSES, undefined, rules), false);
});

test("a batch through the multicall contract goes through when every call in it reads the project's contracts", () => {
  assert.equal(allowedCall(MULTICALL, batch([[PRENDA, ownerOf]]), rules), true);
  assert.equal(allowedCall(MULTICALL, batch([[PRENDA, ownerOf], [TOKEN, balanceOf], [PRENDA, ownerOf]]), rules), true);
  // The address inside the batch can come in any letter case.
  assert.equal(allowedCall(MULTICALL, batch([["0xB547516c3E028b9eF74d17Da0919DCa60C5bB5BF", ownerOf]]), rules), true);
});

test("one call to somebody else's contract is enough to refuse the whole batch", () => {
  assert.equal(allowedCall(MULTICALL, batch([[SOMEBODY_ELSES, balanceOf]]), rules), false);
  assert.equal(allowedCall(MULTICALL, batch([[PRENDA, ownerOf], [SOMEBODY_ELSES, balanceOf]]), rules), false);
  assert.equal(allowedCall(MULTICALL, batch([[SOMEBODY_ELSES, balanceOf], [PRENDA, ownerOf]]), rules), false);
});

test("a batch whose call points outside the batch is refused (the real Multicall3 would follow it to another contract)", () => {
  // After the selector: where the list starts, how many calls it has, then where each call starts. The real contract
  // follows a "negative" place too (independent review, 06/12/2026): pointing 0xa0 bytes back can make it call an
  // address of the caller's choice hidden in the request. viem cannot read such a batch, so the relay refuses it.
  const valid = batch([[PRENDA, ownerOf]]);
  assert.equal(allowedCall(MULTICALL, valid, rules), true);
  const placeOfFirstCall = 2 + 8 + 2 * 64;
  const back = ((1n << 256n) - 0xa0n).toString(16);
  const pointingBack = valid.slice(0, placeOfFirstCall) + back + valid.slice(placeOfFirstCall + 64);
  assert.equal(pointingBack.length, valid.length);
  assert.equal(allowedCall(MULTICALL, pointingBack, rules), false);
});

test("an empty batch, or something that is not a batch, is refused", () => {
  assert.equal(allowedCall(MULTICALL, batch([]), rules), false);
  assert.equal(allowedCall(MULTICALL, "0x", rules), false);
  assert.equal(allowedCall(MULTICALL, "0x12345678", rules), false);
  assert.equal(allowedCall(MULTICALL, undefined, rules), false);
  assert.equal(allowedCall(MULTICALL, 7, rules), false);
  // The start of a batch, cut short.
  assert.equal(allowedCall(MULTICALL, batch([[PRENDA, ownerOf]]).slice(0, 80), rules), false);
});

test("the balance of an account in the network's coin can be asked to the multicall contract, alone or in a batch", () => {
  // This is how the site's libraries ask for it when they batch reads: without it, a connected wallet never sees
  // its balance for gas (found on 06/12/2026 by running the site against a local multicall contract).
  assert.equal(allowedCall(MULTICALL, coinBalance, rules), true);
  assert.equal(allowedCall(MULTICALL, batch([[MULTICALL, coinBalance]]), rules), true);
  assert.equal(allowedCall(MULTICALL, batch([[PRENDA, ownerOf], [MULTICALL, coinBalance], [TOKEN, balanceOf]]), rules), true);
});

test("nothing else can be asked to the multicall contract from inside a batch: a batch inside a batch reaches any contract", () => {
  const nested = batch([[SOMEBODY_ELSES, balanceOf]]);
  assert.equal(allowedCall(MULTICALL, batch([[MULTICALL, nested]]), rules), false);
  // Even a nested batch that would be fine on its own: the rule is what the function is, not what it carries.
  assert.equal(allowedCall(MULTICALL, batch([[MULTICALL, batch([[PRENDA, ownerOf]])]]), rules), false);
  // The other functions of the real Multicall3: each of the first four runs calls to contracts the caller names.
  const others = parseAbi([
    "function aggregate((address target, bytes callData)[] calls) payable returns (uint256 blockNumber, bytes[] returnData)",
    "function tryAggregate(bool requireSuccess, (address target, bytes callData)[] calls) payable returns ((bool success, bytes returnData)[] returnData)",
    "function blockAndAggregate((address target, bytes callData)[] calls) payable returns (uint256 blockNumber, bytes32 blockHash, (bool success, bytes returnData)[] returnData)",
    "function aggregate3Value((address target, bool allowFailure, uint256 value, bytes callData)[] calls) payable returns ((bool success, bytes returnData)[] returnData)",
    "function getBlockNumber() view returns (uint256 blockNumber)",
    "function getCurrentBlockTimestamp() view returns (uint256 timestamp)",
  ]);
  const plain = [{ target: SOMEBODY_ELSES, callData: balanceOf }];
  const encoded = [
    encodeFunctionData({ abi: others, functionName: "aggregate", args: [plain] }),
    encodeFunctionData({ abi: others, functionName: "tryAggregate", args: [false, plain] }),
    encodeFunctionData({ abi: others, functionName: "blockAndAggregate", args: [plain] }),
    encodeFunctionData({
      abi: others,
      functionName: "aggregate3Value",
      args: [[{ target: SOMEBODY_ELSES, allowFailure: true, value: 0n, callData: balanceOf }]],
    }),
    encodeFunctionData({ abi: others, functionName: "getBlockNumber" }),
    encodeFunctionData({ abi: others, functionName: "getCurrentBlockTimestamp" }),
  ];
  for (const other of encoded) {
    assert.equal(allowedCall(MULTICALL, other, rules), false, other.slice(0, 10));
    assert.equal(allowedCall(MULTICALL, batch([[MULTICALL, other]]), rules), false, `${other.slice(0, 10)} in a batch`);
  }
  assert.equal(allowedCall(MULTICALL, batch([[MULTICALL, "0x"]]), rules), false);
});

test("the balance question asked to anything but the multicall contract is a call to somebody else's contract", () => {
  assert.equal(allowedCall(SOMEBODY_ELSES, coinBalance, rules), false);
  assert.equal(allowedCall(MULTICALL, batch([[SOMEBODY_ELSES, coinBalance]]), rules), false);
});

test("on a network without a multicall contract only direct reads of the project's contracts go through", () => {
  const withoutMulticall = { projectContracts: new Set([PRENDA, TOKEN]) };
  assert.equal(allowedCall(PRENDA, ownerOf, withoutMulticall), true);
  assert.equal(allowedCall(MULTICALL, batch([[PRENDA, ownerOf]]), withoutMulticall), false);
  assert.equal(allowedCall(MULTICALL, coinBalance, withoutMulticall), false);
});
