import { ipcRenderer } from "../electronBridge";
import { extractZnsName } from "./zns";

export type ZcashMeProfile = {
  username: string;
  displayName: string | null;
  address: string;
  addressVerified: boolean;
  links: { label: string; url: string }[];
};

export type ZcashMeResult =
  | { ok: true; profile: ZcashMeProfile }
  | { ok: false; reason: "not-found" | "network" | "invalid-name" };

export type ProfileTrust = "verified" | "unverified" | "mismatch";

/**
 * Whether a profile vouches for the address being paid. ZNS and Zcash.me are
 * separate registries, so a mismatch is not proof of fraud: it only means the
 * profile says nothing about this address.
 */
export function profileTrust(profile: ZcashMeProfile, payingTo: string): ProfileTrust {
  if (profile.address !== payingTo) return "mismatch";
  return profile.addressVerified ? "verified" : "unverified";
}

// Over Nym a lookup takes seconds, and the review shows the profile the recipient field just asked for.
const CACHE_TTL_MS = 5 * 60 * 1000;
const cache: Map<string, { answer: Promise<ZcashMeResult>; expiresAt: number }> = new Map();

/** Looks up the Zcash.me profile for a name or a ZNS alias such as "maria.zec". Only found profiles are kept. */
export async function resolveZcashMeProfile(nameOrAlias: string): Promise<ZcashMeResult> {
  const name = extractZnsName(nameOrAlias) ?? nameOrAlias.trim().toLowerCase();
  const cached = cache.get(name);
  if (cached && cached.expiresAt > Date.now()) return cached.answer;

  const answer: Promise<ZcashMeResult> = ipcRenderer.invoke("zcashme:lookup", name);
  cache.set(name, { answer, expiresAt: Date.now() + CACHE_TTL_MS });
  try {
    const result = await answer;
    if (!result?.ok) cache.delete(name);
    return result;
  } catch (error) {
    cache.delete(name);
    throw error;
  }
}

/** Test-only: drop all cached entries. */
export function _clearProfilesForTests(): void {
  cache.clear();
}
