import React, { useEffect, useState } from "react";
import cstyles from "../../common/Common.module.css";
import Utils from "../../../utils/utils";
import type { Translate } from "../../../i18n/i18n";
import { lookAlikes } from "../../../utils/lookAlikes";
import { isZnsAlias, resolveZnsAlias } from "../../../utils/zns";
import { useNameProfiles } from "../../../utils/useNameProfiles";
import { resolveZcashMeProfile } from "../../../utils/zcashMe";
import { ServerChainNameEnum } from "../../appstate";

/** How long the field waits after the last keystroke before it looks a name up. */
export const NAME_LOOKUP_MS = 700;

/** Text that starts like a Zcash address or URI, never a name. */
const ADDRESS_LIKE = /^(u1|utest1|uregtest1|zs1|ztestsapling|zregtestsapling|t1|t3|tm|tex|zcash:)/i;
/** A name the protocol allows, typed without its suffix. */
const BARE_NAME = /^[a-z0-9]{1,62}$/;

/** Which characters of `text` only look like those of a name, in words. Empty when it has none, or is an address. */
export const lookAlikeWarning = (text: string, t: Translate): string => {
  if (ADDRESS_LIKE.test(text.trim())) return "";
  const { letters, invisible } = lookAlikes(text);
  return [
    letters.length > 0 ? t("send.name-lookalike", { letters: letters.join(", ") }) : "",
    invisible.length > 0 ? t("send.name-invisible", { codes: invisible.join(", ") }) : "",
  ]
    .filter(Boolean)
    .join(" ");
};

/** The Zcash Name `text` would be: "maria" reads "maria.zec". Empty when it is no name. */
export const nameQueryOf = (text: string): string => {
  const { letters, invisible } = lookAlikes(text);
  if (letters.length > 0 || invisible.length > 0) return "";
  const typed = text.trim().toLowerCase();
  if (!typed || ADDRESS_LIKE.test(typed)) return "";
  if (isZnsAlias(typed)) return typed;
  return BARE_NAME.test(typed) ? `${typed}.zec` : "";
};

export type NameLookup =
  | { kind: "none" }
  | { kind: "loading"; name: string }
  | { kind: "found"; name: string; address: string }
  | { kind: "missing"; name: string }
  | { kind: "failed"; name: string };

/** The name a finished lookup was about, whatever it answered. */
export const lookedUpName = (lookup: NameLookup): string =>
  lookup.kind === "none" || lookup.kind === "loading" ? "" : lookup.name;

type NameResultProps = {
  lookup: Exclude<NameLookup, { kind: "none" }>;
  /** The label of the contact that holds the address the name points to. */
  contact?: string;
  onPick: (name: string, address: string) => void;
};

/** The name being looked up under the recipient field, which a found one lets the user pick. */
const NameResult: React.FC<NameResultProps> = ({ lookup, contact, onPick }) => {
  const line =
    lookup.kind === "loading"
      ? "Looking it up…"
      : lookup.kind === "missing"
        ? "No one has this name yet. Check the spelling."
        : lookup.kind === "failed"
          ? "Could not look the name up right now. Try again in a moment."
          : `${contact ? `Your contact ${contact}` : "Not in your contacts"} · ${Utils.trimToSmall(lookup.address, 6)}`;
  const tone = lookup.kind === "missing" || lookup.kind === "failed" ? cstyles.red : cstyles.sublight;
  const body = (
    <>
      <div>{lookup.name}</div>
      <div className={`${tone} ${cstyles.small}`}>{line}</div>
    </>
  );
  return lookup.kind === "found" ? (
    <button
      type="button"
      aria-label={`Pay ${lookup.name}`}
      onClick={() => onPick(lookup.name, lookup.address)}
      style={{
        display: "block",
        width: "100%",
        padding: "8px 4px",
        background: "none",
        border: "none",
        color: "inherit",
        cursor: "pointer",
        textAlign: "left",
      }}
    >
      {body}
    </button>
  ) : (
    <div role="status" style={{ padding: "8px 4px" }}>
      {body}
    </div>
  );
};

export default NameResult;

/**
 * Looks up the name being typed, a moment after the typing stops: found,
 * missing, or not reachable. Empty `nameQuery` (an address, or a name already
 * picked) asks nothing. With names on, the Zcash.me profile is asked for at the same
 * time: the card that follows finds it in the cache.
 */
export function useNameLookup(nameQuery: string, chain: ServerChainNameEnum | ""): NameLookup {
  const { enabled } = useNameProfiles();
  const withProfile = enabled && chain === ServerChainNameEnum.mainChainName;
  const [lookup, setLookup] = useState<NameLookup>({ kind: "none" });
  useEffect(() => {
    if (!nameQuery) {
      setLookup({ kind: "none" });
      return;
    }
    setLookup({ kind: "loading", name: nameQuery });
    let cancelled = false;
    const id = setTimeout(async () => {
      if (withProfile) resolveZcashMeProfile(nameQuery).catch(() => {});
      const result = await resolveZnsAlias(nameQuery, chain);
      if (cancelled) return;
      setLookup(
        result.ok
          ? { kind: "found", name: nameQuery, address: result.address }
          : result.reason === "network"
            ? { kind: "failed", name: nameQuery }
            : { kind: "missing", name: nameQuery },
      );
    }, NAME_LOOKUP_MS);
    return () => {
      cancelled = true;
      clearTimeout(id);
    };
  }, [nameQuery, chain, withProfile]);
  return lookup;
}
