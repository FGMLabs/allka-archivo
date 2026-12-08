"use client";

import { keepPreviousData } from "@tanstack/react-query";
import { useState } from "react";
import type { Abi, Address, ContractFunctionArgs, ContractFunctionName } from "viem";
import { useReadContracts } from "wagmi";

import { mercadoAbi } from "@/abi/mercado";
import { prendaAbi } from "@/abi/prenda";
import { testUsdt0Abi } from "@/abi/testUsdt0";
import { ventaAbi } from "@/abi/venta";
import type { Design } from "@/catalog";
import { network } from "@/config/network";
import { useChainNow } from "@/hooks/useChainNow";
import { BID_LISTS_BATCH_BYTES, BID_LISTS_PER_REQUEST, READ_BATCH_BYTES } from "@/lib/limits";
import { accepts, type Ask, type DesignBook, type Holding, type Offer } from "@/lib/resale";
import { useWallet } from "@/lib/wallet";

/** How often a page asks again, unless told otherwise. */
const REFRESH_MS = 10_000;
/** The most bids the market keeps for a design (MAX_BIDS_PER_DESIGN in the contract): one question reads them all. */
const MAX_BIDS = 100;

interface ListedBid {
  bidder: Address;
  price: bigint;
  expiresAt: number;
  maxStorageFee: bigint;
  firstTokenId: bigint;
  lastTokenId: bigint;
  funded: boolean;
}

interface Listing {
  seller: Address;
  expiresAt: number;
  price: bigint;
}

type Reads = "pure" | "view";

/** One question to a contract. Its name and its arguments are checked here; the answer is read as what it is. */
interface Question {
  address: Address;
  abi: Abi;
  functionName: string;
  args?: readonly unknown[];
  chainId: number;
}

function ask<const abi extends Abi, name extends ContractFunctionName<abi, Reads>>(
  address: Address,
  abi: abi,
  functionName: name,
  ...args: ContractFunctionArgs<abi, Reads, name> extends readonly []
    ? []
    : [args: ContractFunctionArgs<abi, Reads, name>]
): Question {
  return { address, abi, functionName, args: args[0] as readonly unknown[] | undefined, chainId: network.chain.id };
}

const same = (a: string | undefined, b: string | undefined) =>
  a !== undefined && b !== undefined && a.toLowerCase() === b.toLowerCase();

/**
 * The resale of each design of the list, as the market contract tells it: which listings can be taken, the bids of
 * the design with the money behind them, and what the connected wallet holds, listed and offered. Everything comes
 * from questions to the contracts, asked again every `refreshMs`; nothing is read from logs or from a server of
 * ours. The questions travel in as few requests as fit: the public nodes of the network answer a limited number
 * per second and per day, for all the visitors together.
 */
export function useResale(designs: Design[], refreshMs: number = REFRESH_MS) {
  const { address } = useWallet();
  const { prenda, venta, mercado, paymentToken } = network.contracts;
  const chainId = network.chain.id;

  // The questions, in a fixed order: two for everybody, then the wallet's, then each design's and each garment's,
  // and last the list of bids of each design. A list is by far the heaviest thing a page asks, so a request carries
  // a few of them at most: when the page shows more designs than that, the lists travel in requests of their own.
  const tokenIds = designs.flatMap((design) => design.tokenIds);
  const listsApart = designs.length > BID_LISTS_PER_REQUEST;
  const lists = designs.map((design) => ask(mercado, mercadoAbi, "bidsOf", [design.contentHash, 0n, BigInt(MAX_BIDS)]));
  const perToken = 5;
  const perDesign = 2;
  // Without a wallet the wallet's questions are still asked, about an account that holds and offers nothing.
  const who = address ?? mercado;
  const general = [ask(prenda, prendaAbi, "paused"), ask(mercado, mercadoAbi, "minPrice")];
  const wallet = [
    ask(prenda, prendaAbi, "isApprovedForAll", [who, mercado]),
    ask(paymentToken, testUsdt0Abi, "balanceOf", [who]),
    ask(paymentToken, testUsdt0Abi, "allowance", [who, mercado]),
  ];
  const designStart = general.length + wallet.length;
  const tokenStart = designStart + perDesign * designs.length;
  const listStart = tokenStart + perToken * tokenIds.length;

  const reads = useReadContracts({
    contracts: [
      ...general,
      ...wallet,
      ...designs.flatMap((design) => [
        ask(mercado, mercadoAbi, "bidOf", [design.contentHash, who]),
        // Every garment of a design is sold in one drop, with the storage rules of that drop.
        ask(venta, ventaAbi, "dropOf", [design.dropId]),
      ]),
      ...tokenIds.flatMap((tokenId) => [
        ask(mercado, mercadoAbi, "listingOf", [BigInt(tokenId)]),
        ask(mercado, mercadoAbi, "isListingLive", [BigInt(tokenId)]),
        // These three fail for a garment that has no NFT: not sold yet, or already claimed.
        ask(prenda, prendaAbi, "ownerOf", [BigInt(tokenId)]),
        ask(prenda, prendaAbi, "storageFeeOf", [BigInt(tokenId)]),
        ask(prenda, prendaAbi, "getApproved", [BigInt(tokenId)]),
      ]),
      ...(listsApart ? [] : lists),
    ],
    // Where the network has a multicall contract, the questions of a page travel together in one request.
    batchSize: READ_BATCH_BYTES,
    // When the wallet connects the questions change: the previous answers stay on the page until the new ones
    // arrive, so a form somebody is filling in does not disappear in between.
    query: { refetchInterval: refreshMs, placeholderData: keepPreviousData },
  });
  const bidReads = useReadContracts({
    contracts: listsApart ? lists : [],
    batchSize: BID_LISTS_BATCH_BYTES,
    query: { enabled: listsApart, refetchInterval: refreshMs, placeholderData: keepPreviousData },
  });

  // A refresh the network refused or lost comes back with every question unanswered. The questions that never fail
  // when it does answer are all but the three about a garment's NFT: with any of them missing, the page keeps the
  // answers of the last full refresh and says it could not read again, instead of emptying a market somebody may be
  // in the middle of using. Whatever is signed from the page is checked again by the contract.
  const neverFails = (index: number) =>
    index < tokenStart || index >= listStart || (index - tokenStart) % perToken < 2;
  const fresh = reads.data;
  // The lists that travelled apart; nothing when they travelled with the rest.
  const freshLists = listsApart ? bidReads.data : undefined;
  const bothArrived = fresh !== undefined && (!listsApart || freshLists !== undefined);
  const answeredInFull =
    bothArrived &&
    fresh.every((read, index) => read.status === "success" || !neverFails(index)) &&
    (freshLists === undefined || freshLists.every((read) => read.status === "success"));
  const previousAnswers = reads.isPlaceholderData || (listsApart && bidReads.isPlaceholderData);
  const asked = `${who}|${designs.map((design) => design.slug).join(",")}`;
  const [kept, setKept] = useState<{
    asked: string;
    data: NonNullable<typeof fresh>;
    lists: typeof freshLists;
  }>();
  // Compared by identity: wagmi hands back the same answers object while nothing in them changed.
  if (answeredInFull && !previousAnswers && (kept?.asked !== asked || kept.data !== fresh || kept.lists !== freshLists)) {
    setKept({ asked, data: fresh, lists: freshLists });
  }
  const useKept = !answeredInFull && kept?.asked === asked;
  const data = useKept ? kept.data : fresh;
  const listsData = useKept ? kept.lists : freshLists;
  const answer = <T,>(index: number): T | undefined => {
    const read = data?.[index];
    return read?.status === "success" ? (read.result as T) : undefined;
  };
  /** The list of bids of the design at position `d`, wherever it travelled. */
  const listOf = (d: number): readonly ListedBid[] | undefined => {
    if (!listsApart) return answer<readonly ListedBid[]>(listStart + d);
    const read = listsData?.[d];
    return read?.status === "success" ? (read.result as readonly ListedBid[]) : undefined;
  };
  // While the answers on the page are still those of the previous wallet (or of nobody), what they say about the
  // wallet is not about this one.
  const aboutThisWallet = address !== undefined && !previousAnswers;

  // Whether a listing or a bid ran out is told with the network's clock; the phone's is the fallback.
  const now = useChainNow();

  const paused = answer<boolean>(0);
  const minPrice = answer<bigint>(1);
  const approvedForAll = aboutThisWallet ? answer<boolean>(general.length) : false;
  const balance = aboutThisWallet ? answer<bigint>(general.length + 1) : undefined;
  const allowance = aboutThisWallet ? answer<bigint>(general.length + 2) : undefined;

  const books = new Map<string, DesignBook>();
  let tokenIndex = 0;
  designs.forEach((design, d) => {
    const at = designStart + perDesign * d;
    const listed = listOf(d);
    const ownBid = aboutThisWallet
      ? answer<{
          price: bigint;
          expiresAt: number;
          maxStorageFee: bigint;
          firstTokenId: bigint;
          lastTokenId: bigint;
        }>(at)
      : undefined;
    const drop = answer<{ maxFee: bigint }>(at + 1);
    const ceiling = drop?.maxFee ?? 0n;

    const asks: Ask[] = [];
    const holdings: Holding[] = [];
    let complete = true;
    for (const tokenId of design.tokenIds) {
      const t = tokenStart + perToken * tokenIndex++;
      const listing = answer<Listing>(t);
      const live = answer<boolean>(t + 1);
      if (listing === undefined || live === undefined) {
        complete = false;
        continue;
      }
      const holder = answer<Address>(t + 2);
      const storageFee = answer<bigint>(t + 3) ?? 0n;
      const approvedTo = answer<Address>(t + 4);
      const ask: Ask | undefined = live
        ? { tokenId, price: listing.price, expiresAt: listing.expiresAt, storageFee, mine: same(listing.seller, address) }
        : undefined;
      if (ask) asks.push(ask);
      if (same(holder, address)) {
        holdings.push({
          tokenId,
          storageFee,
          storageCeiling: ceiling,
          approved: approvedForAll === true || same(approvedTo, mercado),
          ask,
        });
      }
    }

    // Offers of others that can be taken right now: with the money behind them, with time left, and that accept
    // at least one garment of this design as the catalog has it (its number and what its storage can cost). An
    // offer for numbers outside the catalog, or with a storage limit below that of the design, is never shown: the
    // market counts it as one that can be taken (independent review, 06/12/2026).
    const canBeTaken = (bid: ListedBid) => bid.funded && bid.expiresAt >= now;
    const offers: Offer[] = (listed ?? [])
      .filter((bid) => canBeTaken(bid) && !same(bid.bidder, address))
      .map((bid) => ({
        bidder: bid.bidder,
        price: bid.price,
        expiresAt: bid.expiresAt,
        maxStorageFee: bid.maxStorageFee,
        firstTokenId: bid.firstTokenId,
        lastTokenId: bid.lastTokenId,
        mine: false,
        ready: true,
      }))
      .filter((offer) => design.tokenIds.some((tokenId) => accepts(offer, tokenId, ceiling)))
      .sort((a, b) => (a.price < b.price ? 1 : a.price > b.price ? -1 : a.expiresAt - b.expiresAt));

    let myOffer: Offer | undefined;
    if (address && ownBid && ownBid.price > 0n) {
      const missing =
        ownBid.expiresAt < now
          ? "time"
          : balance !== undefined && balance < ownBid.price
            ? "balance"
            : allowance !== undefined && allowance < ownBid.price
              ? "allowance"
              : undefined;
      myOffer = {
        bidder: address,
        price: ownBid.price,
        expiresAt: ownBid.expiresAt,
        maxStorageFee: ownBid.maxStorageFee,
        firstTokenId: ownBid.firstTokenId,
        lastTokenId: ownBid.lastTokenId,
        mine: true,
        ready: missing === undefined && balance !== undefined && allowance !== undefined,
        missing,
      };
    }

    // The market keeps a fixed number of offers for a design. When they are all there, a new one takes the place of
    // another, which the market picks: one that cannot be taken, if there is any; otherwise the lowest, and then the
    // new one has to be higher.
    let full: DesignBook["full"];
    if (listed && listed.length >= MAX_BIDS && !myOffer) {
      const lowest = listed.reduce((low, bid) => (bid.price < low ? bid.price : low), listed[0].price);
      full = listed.every(canBeTaken) ? { beat: lowest } : {};
    }

    // The book of a design shows only once everything that never fails was answered.
    if (!complete || paused === undefined || minPrice === undefined || listed === undefined || drop === undefined) return;
    books.set(design.slug, {
      asks: asks.sort((a, b) => (a.price < b.price ? -1 : a.price > b.price ? 1 : a.tokenId - b.tokenId)),
      offers,
      myOffer,
      holdings,
      minPrice,
      storageCeiling: ceiling,
      full,
      paused,
    });
  });

  return {
    books,
    /** The network did not answer the last time it was asked: the pages say so, over what they last knew if anything. */
    isError:
      reads.isError ||
      (listsApart && bidReads.isError) ||
      (bothArrived && !answeredInFull) ||
      (data !== undefined && (!listsApart || listsData !== undefined) && books.size < designs.length),
    refetch: () => {
      void reads.refetch();
      if (listsApart) void bidReads.refetch();
    },
  };
}
