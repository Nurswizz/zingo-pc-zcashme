import { useContext, useEffect, useMemo, useState } from "react";
import { ServerChainNameEnum, ValueTransferClass, ValueTransferKindEnum } from "../components/appstate";
import { claimedSender } from "../components/history/transferText";
import { ContextApp } from "../context/ContextAppState";
import { ipcRenderer } from "../electronBridge";
import { useNameProfiles } from "./useNameProfiles";
import { resolveZnsAlias } from "./zns";

const CACHE_TTL_MS = 60 * 60 * 1000;
const CONCURRENCY = 4;
const NO_NAMES: ReadonlyMap<string, string> = new Map();

const cache: Map<string, { name: string | null; expiresAt: number }> = new Map();

type ReverseResult =
  | { ok: true; names: string[] }
  | { ok: false; reason: "unsupported-chain" | "invalid-address" | "network" };

/** The first name, alphabetically, that resolves back to exactly this address. */
async function nameOf(address: string, chain: ServerChainNameEnum, signal: AbortSignal): Promise<string | null> {
  const key = `${chain}:${address}`;
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.name;

  const reverse: ReverseResult = await ipcRenderer.invoke("zns:reverse", address, chain);
  if (!reverse.ok && reverse.reason === "network") return null;

  let name: string | null = null;
  for (const bare of reverse.ok ? [...reverse.names].sort() : []) {
    if (signal.aborted) return null;
    const alias = `${bare}.zec`;
    const forward = await resolveZnsAlias(alias, chain, { fresh: true });
    if (forward.ok && forward.address === address) {
      name = alias;
      break;
    }
    if (!forward.ok && forward.reason === "network") return null;
  }
  cache.set(key, { name, expiresAt: Date.now() + CACHE_TTL_MS });
  return name;
}

/** The name of an address a screen already looked up, as "maria.zec", without asking again. */
export const cachedName = (address: string, chain: ServerChainNameEnum): string =>
  cache.get(`${chain}:${address}`)?.name ?? "";

/** Reports each address that has a name, as "maria.zec", until `signal` stops it. */
export async function resolveNames(
  addresses: string[],
  chain: ServerChainNameEnum,
  onName: (address: string, name: string) => void,
  signal: AbortSignal,
): Promise<void> {
  const queue = [...new Set(addresses)];
  const worker = async () => {
    while (queue.length > 0 && !signal.aborted) {
      const address = queue.shift()!;
      const name = await nameOf(address, chain, signal).catch(() => null);
      if (name && !signal.aborted) onName(address, name);
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
}

/** ZNS names by address. Asks nothing unless the user turned names on. */
export function useReverseNames(
  addresses: string[],
  chain: ServerChainNameEnum | undefined,
): ReadonlyMap<string, string> {
  const { enabled } = useNameProfiles();
  // Lookups fail until Nym is ready, so a change of its state asks again. Found names are cached.
  const mixnetStatus = useContext(ContextApp).mixnetView.statusKey;
  const [names, setNames] = useState(NO_NAMES);
  // A string, so a refreshed history with the same addresses asks nothing again.
  const wanted = enabled ? [...new Set(addresses)].join(" ") : "";

  useEffect(() => {
    setNames(NO_NAMES);
    if (!wanted || !chain) return;
    const abort = new AbortController();
    resolveNames(
      wanted.split(" "),
      chain,
      (address, name) => setNames((prev) => new Map(prev).set(address, name)),
      abort.signal,
    );
    return () => abort.abort();
  }, [wanted, chain, mixnetStatus]);

  return names;
}

/**
 * ZNS names for who was paid, and for the reply addresses of received memos.
 * Contacts and the wallet's own addresses are not asked about: the fewer the
 * indexer learns, the better.
 */
export function useRecipientNames(
  transfers: ValueTransferClass[],
  contactOf: ReadonlyMap<string, string>,
  chain: ServerChainNameEnum | undefined,
): ReadonlyMap<string, string> {
  const { addressesUnified, addressesTransparent } = useContext(ContextApp);
  const unnamed = useMemo(() => {
    const own = new Set([...addressesUnified, ...addressesTransparent].map((a) => a.encoded_address));
    return transfers.flatMap((vt) => {
      const address = vt.type === ValueTransferKindEnum.sent ? vt.address : claimedSender(vt);
      return address && !contactOf.get(address) && !own.has(address) ? [address] : [];
    });
  }, [transfers, contactOf, addressesUnified, addressesTransparent]);
  return useReverseNames(unnamed, chain);
}

/** Test-only: drop all cached entries. */
export function _clearReverseNamesForTests(): void {
  cache.clear();
}
