import { useEffect, useState } from "react";
import { ServerChainNameEnum } from "../appstate";
import { resolveZnsAlias } from "../../utils/zns";

/** Where each name points now: an address, null when nobody holds it, absent while it is not known. */
export function useNameAddresses(
  names: string[],
  chain: ServerChainNameEnum | undefined,
): ReadonlyMap<string, string | null> {
  const [found, setFound] = useState<ReadonlyMap<string, string | null>>(new Map());
  // A string, so the same names in a refreshed history ask nothing again.
  const wanted = [...new Set(names)].sort().join(" ");
  useEffect(() => {
    if (!wanted || !chain) return;
    let cancelled = false;
    wanted.split(" ").forEach((name) => {
      resolveZnsAlias(name, chain)
        .then((result) => {
          if (cancelled || (!result.ok && result.reason !== "not-found")) return;
          setFound((previous) => new Map(previous).set(name, result.ok ? result.address : null));
        })
        .catch(() => {});
    });
    return () => {
      cancelled = true;
    };
  }, [wanted, chain]);
  return found;
}
