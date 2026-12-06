"use client";

import { useEffect, useState } from "react";
import { useReadContracts } from "wagmi";

import { prendaAbi } from "@/abi/prenda";
import { ventaAbi } from "@/abi/venta";
import { network } from "@/config/network";
import { saleStatus, type OnChainDrop, type OnChainGarment, type SaleStatus } from "@/lib/sale";

const REFRESH_MS = 10_000;

/** What the contracts say about each garment of the list and about the drops they are in. Refreshed every 10 s. */
export function useGarments(tokenIds: number[]) {
  const garmentReads = useReadContracts({
    contracts: [
      ...tokenIds.flatMap((tokenId) => [
      {
        address: network.contracts.venta,
        abi: ventaAbi,
        functionName: "itemOf",
        args: [BigInt(tokenId)],
        chainId: network.chain.id,
      } as const,
      {
        address: network.contracts.prenda,
        abi: prendaAbi,
        functionName: "isTokenIdUsed",
        args: [BigInt(tokenId)],
        chainId: network.chain.id,
      } as const,
      ]),
      // Last: whether the NFT contract is paused, which stops every purchase.
      {
        address: network.contracts.prenda,
        abi: prendaAbi,
        functionName: "paused",
        chainId: network.chain.id,
      } as const,
    ],
    query: { refetchInterval: REFRESH_MS },
  });
  const pausedRead = garmentReads.data?.[2 * tokenIds.length];
  const paused = pausedRead?.status === "success" ? (pausedRead.result as boolean) : undefined;

  const garments = new Map<number, OnChainGarment>();
  tokenIds.forEach((tokenId, i) => {
    const item = garmentReads.data?.[2 * i];
    const used = garmentReads.data?.[2 * i + 1];
    if (item?.status !== "success" || used?.status !== "success") return;
    const [dropId, price, sold, contentHash] = item.result as readonly [number, bigint, boolean, `0x${string}`];
    garments.set(tokenId, { dropId: Number(dropId), price, sold, contentHash, used: used.result as boolean });
  });

  const dropIds = [...new Set([...garments.values()].map((g) => g.dropId).filter((id) => id > 0))].sort((a, b) => a - b);
  const dropReads = useReadContracts({
    contracts: dropIds.map(
      (dropId) =>
        ({
          address: network.contracts.venta,
          abi: ventaAbi,
          functionName: "dropOf",
          args: [dropId],
          chainId: network.chain.id,
        }) as const,
    ),
    query: { enabled: dropIds.length > 0, refetchInterval: REFRESH_MS },
  });

  const drops = new Map<number, OnChainDrop>();
  dropIds.forEach((dropId, i) => {
    const read = dropReads.data?.[i];
    if (read?.status !== "success") return;
    const drop = read.result as {
      earlyStart: number;
      publicStart: number;
      freePeriod: number;
      feePerPeriod: bigint;
      closed: boolean;
      maxFee: bigint;
      earlyRoot: `0x${string}`;
    };
    drops.set(dropId, {
      earlyStart: Number(drop.earlyStart),
      publicStart: Number(drop.publicStart),
      closed: drop.closed,
      earlyRoot: drop.earlyRoot,
      freePeriod: Number(drop.freePeriod),
      feePerPeriod: drop.feePerPeriod,
      maxFee: drop.maxFee,
    });
  });

  /** The garment's status, or undefined while something it depends on is still loading. */
  const statusOf = (tokenId: number, now: number): SaleStatus | undefined => {
    const garment = garments.get(tokenId);
    if (!garment || now === 0 || paused === undefined) return undefined;
    if (garment.dropId > 0 && !drops.has(garment.dropId)) return undefined;
    return saleStatus(garment, drops.get(garment.dropId), now, paused);
  };

  return {
    garments,
    drops,
    statusOf,
    isLoading: garmentReads.isLoading || dropReads.isLoading,
    // These reads never revert, so any failed one means the network did not answer. With several reads per request,
    // a network failure shows up as failed reads, not as a failed query.
    isError:
      garmentReads.isError ||
      dropReads.isError ||
      Boolean(garmentReads.data?.some((read) => read.status === "failure")) ||
      Boolean(dropReads.data?.some((read) => read.status === "failure")),
    refetch: () => {
      void garmentReads.refetch();
      void dropReads.refetch();
    },
  };
}

/**
 * The current time in seconds, ticking once a second, for countdowns.
 * It is 0 until the page runs in the browser, so the page built on the server never shows a stale time.
 */
export function useNow(): number {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const tick = () => setNow(Math.floor(Date.now() / 1000));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, []);
  return now;
}
