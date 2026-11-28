import { network } from "@/config/network";

/**
 * Forwards the site's own read requests to the blockchain's JSON-RPC endpoint, so that reading does not depend on
 * that endpoint accepting requests from other sites. It is not a general-purpose node:
 *
 * - only the methods the site uses to read are let through; transactions are signed and sent by the user's own
 *   wallet, never through here;
 * - `eth_call` only reaches the project's contracts and the multicall contract the site reads them with;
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

const CALL_TARGETS = new Set(
  [
    network.contracts.prenda,
    network.contracts.venta,
    network.contracts.mercado,
    network.contracts.paymentToken,
    network.chain.contracts?.multicall3?.address,
  ]
    .filter((address): address is `0x${string}` => typeof address === "string")
    .map((address) => address.toLowerCase()),
);

const MAX_BATCH = 50;
const MAX_BODY = 64 * 1024;
const UPSTREAM_TIMEOUT_MS = 10_000;
const PER_MINUTE = 600;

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
    const call = params[0];
    const to = isPlainObject(call) && typeof call.to === "string" ? call.to.toLowerCase() : undefined;
    if (!to || !CALL_TARGETS.has(to)) return { error: rpcError(id, -32602, "Call target not allowed"), status: 403 };
  }
  return { request: { jsonrpc: "2.0", id, method, params } };
}

// Requests per visitor in the current minute, in this server instance.
const recent = new Map<string, { windowStart: number; count: number }>();

function overLimit(visitor: string, now: number): boolean {
  if (recent.size > 10_000) recent.clear();
  const entry = recent.get(visitor);
  if (!entry || now - entry.windowStart >= 60_000) {
    recent.set(visitor, { windowStart: now, count: 1 });
    return false;
  }
  entry.count += 1;
  return entry.count > PER_MINUTE;
}

export async function POST(request: Request) {
  const visitor = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (overLimit(visitor, Date.now())) return reply(rpcError(null, -32005, "Too many requests"), 429);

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
