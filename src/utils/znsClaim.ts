import { ServerChainNameEnum } from "../components/appstate";
import { ipcRenderer } from "../electronBridge";
import { resolveZnsAlias } from "./zns";

/**
 * Registering a Zcash Name: a shielded payment to the mint's treasury, whose
 * memo is the whole request. The formats, prices and addresses come from
 * github.com/zcashme: zns-mint (README, pricing) and zns-resolver (SDK 0.19).
 */

/** Where each network's mint is paid. Built in, so that a lookup server cannot redirect a payment. */
export const TREASURY: Partial<Record<ServerChainNameEnum, string>> = {
  [ServerChainNameEnum.mainChainName]:
    "u1f68wxdxsrswjl04kcc397a9ljedg88rl8dgazrk8l9v8jx6t3gqsktvqyvmc3ypgf4pum03q4ftvy5s0fe803nrxm8kw6dgzlvnv83nv",
  [ServerChainNameEnum.testChainName]:
    "utest1tquw9k9qlsphhf30tau2qh758vfvf7xkvjea3rlc5mj4cjscgzfzgjeafjnl7r8tvv0akq3v2ze5q0azf4lnd4vf7kusrfensdsrr7tsgruvuqk0dv0hepnrk0pzgz3fj0mxc0lr29yf65nkwvw74gzep4792rkqa769lxl0sua09s0r",
};

/** What the mint keeps when it sends a payment back, in ZEC. */
export const REFUND_FEE_ZEC = 0.001;

/** Each term in years of its price; forever is paid once, as four. */
const TERM_YEARS = { "1y": 1, "2y": 2, "5y": 5, forever: 4 } as const;
export type ClaimTerm = keyof typeof TERM_YEARS;
export const CLAIM_TERMS = Object.keys(TERM_YEARS) as ClaimTerm[];

/** US dollars a year for names of 1, 2, 3… characters; the last price holds for longer ones. */
const ANNUAL_USD = [12_480, 2_720, 920, 472, 188, 112, 48, 32, 24, 18];

/** On top of the price: the mint converts dollars at a rate of its own, and returns a payment that falls short. */
const RATE_MARGIN = 1.02;
const ZATS = 10 ** 8;

/**
 * The names worth paying for. The mint sells up to 63 characters, but the
 * registry's resolver finds nothing over 32: those mostly copy addresses.
 */
export const isClaimable = (name: string): boolean => /^[a-z0-9]{1,32}$/.test(name);

export const claimUsd = (name: string, term: ClaimTerm): number =>
  ANNUAL_USD[Math.min(name.length, ANNUAL_USD.length) - 1] * TERM_YEARS[term];

/** The ZEC to send for a price in dollars, 0 while there is no rate. */
export const claimZec = (usd: number, zecPrice: number): number =>
  zecPrice > 0 ? Math.ceil(((usd * RATE_MARGIN) / zecPrice) * ZATS) / ZATS : 0;

export const claimMemo = (name: string, address: string, term: ClaimTerm): string =>
  `ZNS:claim:${term}:${name}:${address}`;

export type ClaimCheck =
  | { ok: true; treasury: string }
  | { ok: false; reason: "taken" | "network" | "treasury-changed" };

/**
 * The last look before paying: the name is still free, and the registry names
 * the treasury built in here. If the mint has moved, this version must not pay.
 */
export async function checkClaim(name: string, chain: ServerChainNameEnum): Promise<ClaimCheck> {
  const [owner, published] = await Promise.all([
    resolveZnsAlias(name, chain, { fresh: true }),
    ipcRenderer.invoke("zns:treasury", chain),
  ]);
  if (owner.ok) return { ok: false, reason: "taken" };
  const treasury = TREASURY[chain];
  if (owner.reason !== "not-found" || !published?.ok || !treasury) return { ok: false, reason: "network" };
  return published.address === treasury ? { ok: true, treasury } : { ok: false, reason: "treasury-changed" };
}
