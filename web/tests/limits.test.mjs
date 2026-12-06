// The pages ask the network many questions in one request; the site's relay refuses a request that is too large.
// Run: npm test
import assert from "node:assert/strict";
import { test } from "node:test";

import { encodeFunctionData, multicall3Abi, parseAbi } from "viem";

import { BID_LISTS_BATCH_BYTES, BID_LISTS_PER_REQUEST, READ_BATCH_BYTES, RPC_MAX_BODY } from "../src/lib/limits.ts";

const MULTICALL = "0xEFf0078910f638cd81996cc117bccD3eDf2B072F";
const CONTRACT = "0xB547516c3E028b9eF74d17Da0919DCa60C5bB5BF";
const abi = parseAbi([
  "function ownerOf(uint256) view returns (address)",
  "function bidsOf(bytes32 design, uint256 start, uint256 count) view returns (uint256)",
]);

/** How many copies of one question viem puts in a request of `batchBytes`: it adds while the total does not pass it. */
function perRequest(question, batchBytes) {
  const size = (question.length - 2) / 2;
  return Math.max(1, Math.floor(batchBytes / size));
}

/** The body of the request that carries as many copies of one question as viem puts in a batch of that size. */
function fullestRequest(question) {
  const count = perRequest(question, READ_BATCH_BYTES);
  const calls = Array.from({ length: count }, () => ({ target: CONTRACT, allowFailure: true, callData: question }));
  const data = encodeFunctionData({ abi: multicall3Abi, functionName: "aggregate3", args: [calls] });
  return JSON.stringify({ jsonrpc: "2.0", id: 1_000_000, method: "eth_call", params: [{ to: MULTICALL, data }, "latest"] });
}

test("the fullest request a page can send is under what the relay accepts", () => {
  // What a request weighs is mostly the wrapping of each question, so short questions make the heaviest request.
  // The shortest the pages ask in numbers that grow with the catalog carry one number (36 bytes): who holds an NFT,
  // what its listing says. The two without arguments are asked once per page.
  const aboutOneGarment = encodeFunctionData({ abi, functionName: "ownerOf", args: [2n ** 255n] });
  const body = fullestRequest(aboutOneGarment);
  // With room to spare: a tenth of the limit.
  assert.ok(body.length < RPC_MAX_BODY * 0.9, `${body.length} bytes against a limit of ${RPC_MAX_BODY}`);
});

test("a request of lists of offers carries exactly as many lists as agreed", () => {
  const design = `0x${"ab".repeat(32)}`;
  const wholeList = encodeFunctionData({ abi, functionName: "bidsOf", args: [design, 0n, 100n] });
  assert.equal((wholeList.length - 2) / 2, 100);
  assert.equal(perRequest(wholeList, BID_LISTS_BATCH_BYTES), BID_LISTS_PER_REQUEST);
  // And when the lists travel with the other questions of a page, a request never has more of them than that:
  // the pages put them there only while the page shows that many designs or fewer (src/hooks/useResale.ts).
  assert.ok(BID_LISTS_PER_REQUEST * 100 < READ_BATCH_BYTES);
});
