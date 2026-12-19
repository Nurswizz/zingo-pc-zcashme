import {
  AddressBookEntryClass,
  ServerChainNameEnum,
  ValueTransferClass,
  ValueTransferKindEnum,
  ValueTransferStatusEnum,
} from "../appstate";
import { petitionsIn } from "../../utils/petitions";
import { cachedName } from "../../utils/reverseNames";
import { extractZnsName } from "../../utils/zns";

/** The ends of an address people compare by eye, its "u1" or "zs1" included in the start. */
const HEAD = 6;
const TAIL = 4;

const isPayment = (vt: ValueTransferClass): boolean =>
  vt.type === ValueTransferKindEnum.sent && vt.status !== ValueTransferStatusEnum.failed && !!vt.address;

/** Every address this wallet has paid, each once. */
export const paidAddresses = (transfers: ValueTransferClass[]): string[] => [
  ...new Set(transfers.filter(isPayment).map((vt) => vt.address as string)),
];

/** How many transactions paid exactly this address, and when the first and the latest did, in seconds. */
export const paymentsTo = (
  address: string,
  transfers: ValueTransferClass[],
): { count: number; first: number; last: number } => {
  const times = new Map(
    transfers.filter((vt) => isPayment(vt) && vt.address === address).map((vt) => [vt.txid, vt.time] as const),
  );
  return {
    count: times.size,
    first: times.size > 0 ? Math.min(...times.values()) : 0,
    last: Math.max(0, ...times.values()),
  };
};

/**
 * The known address this one can be mistaken for: another address with the same
 * start and end. Two unified addresses match so by chance about once in 10^12,
 * so it is nearly always an address made to be confused with the known one.
 */
export const lookalikeOf = (address: string, known: string[]): string | undefined =>
  address.length > HEAD + TAIL
    ? known.find(
        (other) =>
          other !== address &&
          other.slice(0, HEAD) === address.slice(0, HEAD) &&
          other.slice(-TAIL) === address.slice(-TAIL),
      )
    : undefined;

export type KnownName = { /** Without the suffix. */ name: string; address: string; contact: boolean };

/**
 * The Zcash Names this computer already ties to an address: those of contacts first, then those of
 * addresses paid, from petitions and from what History looked up since the app started.
 */
export const knownNames = (
  addressBook: AddressBookEntryClass[],
  transfers: ValueTransferClass[],
  chain: ServerChainNameEnum,
): KnownName[] =>
  [
    ...addressBook
      .filter((entry) => !entry.own && entry.chain === chain)
      .map(({ znsAlias, address }) => ({ name: extractZnsName(znsAlias ?? address) ?? "", address, contact: true })),
    ...petitionsIn(transfers).flatMap(({ names }) =>
      names.map(({ name, address }) => ({ name, address, contact: false })),
    ),
    ...paidAddresses(transfers).map((address) => ({
      name: extractZnsName(cachedName(address, chain)) ?? "",
      address,
      contact: false,
    })),
  ].filter(({ name }) => !!name);
