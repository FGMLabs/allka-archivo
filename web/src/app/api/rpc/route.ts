import { network } from "@/config/network";

/**
 * Forwards the browser's read requests to the blockchain's JSON-RPC endpoint, so that reading does not depend on
 * that endpoint accepting requests from other sites. Only methods that read are let through: transactions are
 * signed and sent by the user's own wallet, never through here.
 */
const ALLOWED = new Set([
  "eth_chainId",
  "eth_blockNumber",
  "eth_call",
  "eth_getBalance",
  "eth_getBlockByNumber",
  "eth_getTransactionByHash",
  "eth_getTransactionReceipt",
  "eth_getCode",
  "eth_gasPrice",
  "eth_estimateGas",
  "eth_maxPriorityFeePerGas",
  "eth_feeHistory",
  "net_version",
]);
const MAX_BATCH = 50;
const MAX_BODY = 64 * 1024;

interface RpcRequest {
  jsonrpc?: string;
  id?: unknown;
  method?: unknown;
}

function refusal(id: unknown, message: string) {
  return { jsonrpc: "2.0", id: id ?? null, error: { code: -32601, message } };
}

export async function POST(request: Request) {
  const text = await request.text();
  if (text.length > MAX_BODY) return Response.json(refusal(null, "Request too large"), { status: 413 });

  let body: RpcRequest | RpcRequest[];
  try {
    body = JSON.parse(text);
  } catch {
    return Response.json(refusal(null, "Invalid JSON"), { status: 400 });
  }

  const requests = Array.isArray(body) ? body : [body];
  if (requests.length === 0 || requests.length > MAX_BATCH) {
    return Response.json(refusal(null, "Invalid batch size"), { status: 400 });
  }
  const refused = requests.find((r) => typeof r?.method !== "string" || !ALLOWED.has(r.method));
  if (refused) {
    return Response.json(refusal(refused?.id, "Method not allowed"), { status: 403 });
  }

  const upstream = await fetch(network.rpcUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: text,
    cache: "no-store",
  });
  return new Response(upstream.body, {
    status: upstream.status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}
