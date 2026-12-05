import { decodeFunctionData, multicall3Abi, type Hex } from "viem";

import { network } from "@/config/network";

/**
 * Forwards the site's own read requests to the blockchain's JSON-RPC endpoint, so that reading does not depend on
 * that endpoint accepting requests from other sites. It is not a general-purpose node:
 *
 * - only the methods the site uses to read are let through; transactions are signed and sent by the user's own
 *   wallet, never through here;
 * - `eth_call` only reaches the project's contracts, directly or through the multicall contract the site reads them
 *   with, and without state overrides (which would let a caller run code of their own at our addresses);
 * - each request is rebuilt from its parts before it is forwarded, so nothing else in the body reaches the node;
 * - bodies, batches and the time to answer are capped, and each visitor gets a number of requests per minute.
 *
 * The per-visitor limit lives in the memory of each server instance, so it is a brake, not a wall. Before mainnet
 * this needs a limit at the hosting provider and a node of our own or a paid one (see ESTADO.md).
 */
const ALLOWED = new Set([
  "eth_chainId",
  "eth_blockNumber",
  "eth_call",
  "eth_getBalance",
  "eth_getBlockByNumber",
  "eth_getTransactionByHash",
  "eth_getTransactionReceipt",
]);

const PROJECT_CONTRACTS = new Set(
  [network.contracts.prenda, network.contracts.venta, network.contracts.mercado, network.contracts.paymentToken].map(
    (address) => address.toLowerCase(),
  ),
);
const MULTICALL = network.chain.contracts?.multicall3?.address?.toLowerCase();

/** Whether a read only touches the project's contracts: directly, or as a batch of reads through multicall3. */
function allowedCall(to: string, data: unknown): boolean {
  if (PROJECT_CONTRACTS.has(to)) return true;
  if (to !== MULTICALL || typeof data !== "string") return false;
  try {
    const call = decodeFunctionData({ abi: multicall3Abi, data: data as Hex });
    if (call.functionName !== "aggregate3") return false;
    const [inner] = call.args as readonly [readonly { target: string }[]];
    return inner.length > 0 && inner.every(({ target }) => PROJECT_CONTRACTS.has(target.toLowerCase()));
  } catch {
    return false;
  }
}

const MAX_BATCH = 50;
const MAX_BODY = 64 * 1024;
const UPSTREAM_TIMEOUT_MS = 10_000;
/** Requests per visitor per minute; each request of a batch counts. A phone on a carrier network may share its IP. */
const PER_MINUTE = 1200;

type Id = string | number | null;
interface RpcRequest {
  jsonrpc: "2.0";
  id: Id;
  method: string;
  params: unknown[];
}

function rpcError(id: Id, code: number, message: string) {
  return { jsonrpc: "2.0", id, error: { code, message } };
}

function reply(body: unknown, status: number) {
  return Response.json(body, { status, headers: { "cache-control": "no-store" } });
}

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Rebuilds one request from its parts, or says why it is refused. */
function check(raw: unknown): { request: RpcRequest } | { error: ReturnType<typeof rpcError>; status: number } {
  if (!isPlainObject(raw)) return { error: rpcError(null, -32600, "Invalid request"), status: 400 };
  const id = raw.id === undefined ? null : raw.id;
  if (id !== null && typeof id !== "string" && typeof id !== "number") {
    return { error: rpcError(null, -32600, "Invalid id"), status: 400 };
  }
  const { method } = raw;
  const params = raw.params === undefined ? [] : raw.params;
  if (raw.jsonrpc !== "2.0" || typeof method !== "string" || !Array.isArray(params)) {
    return { error: rpcError(id, -32600, "Invalid request"), status: 400 };
  }
  if (!ALLOWED.has(method)) return { error: rpcError(id, -32601, "Method not allowed"), status: 403 };
  if (method === "eth_call") {
    // Only the call and the block: a third parameter would be a state override.
    const call = params[0];
    const to = isPlainObject(call) && typeof call.to === "string" ? call.to.toLowerCase() : undefined;
    const data = isPlainObject(call) ? call.data : undefined;
    const input = isPlainObject(call) ? call.input : undefined;
    // `data` and `input` are two names for the same thing: if both come, they must say the same.
    const bothDiffer = data !== undefined && input !== undefined && data !== input;
    if (params.length > 2 || !to || bothDiffer || !allowedCall(to, data ?? input)) {
      return { error: rpcError(id, -32602, "Call not allowed"), status: 403 };
    }
  }
  return { request: { jsonrpc: "2.0", id, method, params } };
}

// Requests per visitor in the current minute, in this server instance.
const recent = new Map<string, { windowStart: number; count: number }>();

function overLimit(visitor: string, requests: number, now: number): boolean {
  if (recent.size > 10_000) recent.clear();
  const entry = recent.get(visitor);
  if (!entry || now - entry.windowStart >= 60_000) {
    recent.set(visitor, { windowStart: now, count: requests });
    return requests > PER_MINUTE;
  }
  entry.count += requests;
  return entry.count > PER_MINUTE;
}

/**
 * The visitor's IP as the hosting provider saw it. On Vercel these headers are set by Vercel, which does not pass on
 * a value sent by the visitor. Run elsewhere (`next start`) a visitor could send their own, so there the limit is
 * easier to dodge.
 */
function visitorOf(request: Request): string {
  const header =
    request.headers.get("x-vercel-forwarded-for") ??
    request.headers.get("x-real-ip") ??
    request.headers.get("x-forwarded-for");
  return header?.split(",")[0]?.trim() || "unknown";
}

export async function POST(request: Request) {
  const declared = Number(request.headers.get("content-length"));
  if (!Number.isFinite(declared) || declared <= 0 || declared > MAX_BODY) {
    return reply(rpcError(null, -32600, "Request too large or without length"), 413);
  }
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength > MAX_BODY) return reply(rpcError(null, -32600, "Request too large"), 413);

  let body: unknown;
  try {
    body = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return reply(rpcError(null, -32700, "Invalid JSON"), 400);
  }

  const batch = Array.isArray(body);
  const raws: unknown[] = batch ? (body as unknown[]) : [body];
  if (raws.length === 0 || raws.length > MAX_BATCH) return reply(rpcError(null, -32600, "Invalid batch size"), 400);
  if (overLimit(visitorOf(request), raws.length, Date.now())) {
    return reply(rpcError(null, -32005, "Too many requests"), 429);
  }

  const requests: RpcRequest[] = [];
  for (const raw of raws) {
    const result = check(raw);
    if ("error" in result) return reply(result.error, result.status);
    requests.push(result.request);
  }

  try {
    const upstream = await fetch(network.rpcUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(batch ? requests : requests[0]),
      cache: "no-store",
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
    if (!upstream.ok) return reply(rpcError(null, -32603, "The network did not answer"), 502);
    return new Response(upstream.body, {
      status: 200,
      headers: { "content-type": "application/json", "cache-control": "no-store" },
    });
  } catch {
    return reply(rpcError(null, -32603, "The network did not answer"), 502);
  }
}
