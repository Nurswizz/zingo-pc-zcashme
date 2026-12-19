import { ValueTransferClass, ValueTransferKindEnum, ValueTransferStatusEnum } from "../components/appstate";
import { extractZnsName } from "./zns";
import { isClaimable } from "./znsClaim";

/**
 * Petitions signed by holders of Zcash Names, kept only in shielded memos.
 *
 * The organiser sends a code to the address a name points to; sending the code
 * back signs. Only who reads that address knows the code, apart from the
 * organiser, who could therefore forge an answer: whoever holds the name can
 * see that in the wallet's public viewing key.
 *
 *   ZNS:petition:ask:<name>:<code>:<address to answer>\n<text>
 *   ZNS:petition:sign:<name>:<code>
 */
type Request = { name: string; code: string; replyTo: string; text: string };

const ASK = /^ZNS:petition:ask:([a-z0-9]{1,62}):([0-9a-f]{8}):([a-z0-9]+)\n([\s\S]+)$/;
const SIGN = /^ZNS:petition:sign:([a-z0-9]{1,62}):([0-9a-f]{8})$/;

/** What Send lets a memo hold, and the longest name. */
const MEMO_BYTES = 511;
const NAME_LENGTH = 62;
/** One send pays at most this many recipients. */
export const MAX_NAMES = 10;

export const textBytes = (text: string): number => new TextEncoder().encode(text).length;

export const askMemo = ({ name, code, replyTo, text }: Request): string =>
  `ZNS:petition:ask:${name}:${code}:${replyTo}\n${text}`;
export const signMemo = (name: string, code: string): string => `ZNS:petition:sign:${name}:${code}`;

/** How long a petition's text can be, whatever name is asked. */
export const maxTextBytes = (replyTo: string): number =>
  MEMO_BYTES - textBytes(askMemo({ name: "a".repeat(NAME_LENGTH), code: "00000000", replyTo, text: "" }));

export const newCode = (): string =>
  [...crypto.getRandomValues(new Uint8Array(4))].map((byte) => byte.toString(16).padStart(2, "0")).join("");

/** The names in a list typed by hand, as "alice, bob.zec", each once. */
export function namesIn(list: string): { names: string[]; invalid: string[] } {
  const typed = list
    .toLowerCase()
    .split(/[\s,;]+/)
    .filter(Boolean);
  const bare = typed.map((name) => extractZnsName(name) ?? name);
  return {
    names: [...new Set(bare.filter(isClaimable))],
    invalid: typed.filter((_, i) => !isClaimable(bare[i])),
  };
}

/** Control characters and the ones that reorder text could make a petition read as another. */
const clean = (text: string): string => text.replace(/[^\P{C}\n]/gu, "").trim();

const memoOf = (vt: ValueTransferClass): string => (vt.memos ?? []).join("");
const key = (name: string, code: string): string => `${name}:${code}`;

function requestIn(vt: ValueTransferClass): Request | null {
  const match = memoOf(vt).match(ASK);
  return match && { name: match[1], code: match[2], replyTo: match[3], text: clean(match[4]) };
}

function signatureIn(vt: ValueTransferClass): string | null {
  const match = memoOf(vt).match(SIGN);
  return match && key(match[1], match[2]);
}

export type AskedName = { name: string; /** Where the code was sent. */ address: string; signed: boolean };
export type Petition = { text: string; names: AskedName[] };

/** The petitions this wallet asked to sign, newest first, with each name once. */
export function petitionsIn(transfers: ValueTransferClass[]): Petition[] {
  const answers = new Set(
    transfers
      .filter((vt) => vt.type === ValueTransferKindEnum.received && vt.status === ValueTransferStatusEnum.confirmed)
      .map(signatureIn),
  );
  const petitions = new Map<string, Map<string, AskedName>>();
  const newest = new Map<string, number>();
  for (const vt of transfers) {
    if (vt.type !== ValueTransferKindEnum.sent || vt.status === ValueTransferStatusEnum.failed) continue;
    const request = requestIn(vt);
    if (!request || !vt.address) continue;
    const { name, code, text } = request;
    const names = petitions.get(text) ?? new Map<string, AskedName>();
    const signed = answers.has(key(name, code));
    if (!names.has(name) || signed) names.set(name, { name, address: vt.address, signed });
    petitions.set(text, names);
    newest.set(text, Math.max(newest.get(text) ?? 0, vt.time));
  }
  return [...petitions]
    .sort(([a], [b]) => (newest.get(b) ?? 0) - (newest.get(a) ?? 0))
    .map(([text, names]) => ({ text, names: [...names.values()] }));
}

export type Invite = Request & { signed: boolean };

/** The petitions this wallet was asked to sign, in the order given. */
export function invitesIn(transfers: ValueTransferClass[]): Invite[] {
  const answered = new Set(
    transfers
      .filter((vt) => vt.type === ValueTransferKindEnum.sent && vt.status !== ValueTransferStatusEnum.failed)
      .map((vt) => `${vt.address} ${signatureIn(vt)}`),
  );
  return transfers.flatMap((vt) => {
    const request = vt.type === ValueTransferKindEnum.received ? requestIn(vt) : null;
    return request
      ? [{ ...request, signed: answered.has(`${request.replyTo} ${key(request.name, request.code)}`) }]
      : [];
  });
}
