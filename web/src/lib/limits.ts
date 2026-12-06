/**
 * Sizes that have to agree with each other and with what the network's public nodes take: how much the pages put in
 * one request, how large a request the site's relay (/api/rpc) lets through, and how many lists of offers a request
 * carries. The pages ask in as few requests as these sizes allow, because the public nodes answer a limited number
 * of questions per second and per day for all the visitors together (see ESTADO.md, "Datos técnicos verificados").
 */

/** The largest request body the relay accepts, in bytes. */
export const RPC_MAX_BODY = 64 * 1024;

/**
 * Bytes of questions per request, counted as viem's multicall counts them: the call data of each read. With the
 * shortest questions (36 bytes, such as "who holds NFT 12") a request carries 113 of them and weighs about 50 KB
 * once wrapped for the multicall contract and written as JSON, under what the relay accepts. A page with more to
 * ask sends several requests; one request larger than the relay accepts would be refused whole.
 */
export const READ_BATCH_BYTES = 4_096;

/**
 * How many whole lists of offers travel in one request. Reading the hundred offers a design can have costs the node
 * about 1.7 million gas (measured in test/FullList.ts), and a node refuses a call that needs more gas or more time
 * than it allows: four lists are under 7 million.
 */
export const BID_LISTS_PER_REQUEST = 4;

/** The same in bytes of questions: each of those questions is 100 bytes, so a request of this size carries four. */
export const BID_LISTS_BATCH_BYTES = 448;
