import {
  AddressBookEntryClass,
  type ContactCheckType,
  ValueTransferClass,
  ValueTransferKindEnum,
  ValueTransferStatusEnum,
} from "../components/appstate";
import { LANGUAGES, type Language, makeI18n } from "../i18n/i18n";

/**
 * Whether the person the user talks to holds a contact's address: a code goes
 * there in a memo and comes back by phone or in person. The code is kept
 * nowhere but in the memo sent, and is read back from the wallet's history.
 */

/** In ZEC. Worth more than the fee to spend it, so no wallet takes it for dust. */
export const CHECK_AMOUNT = 0.0001;
export const MAX_TRIES = 3;
/** How much of the address the memo names. */
const ENDING = 8;

const CODES = 1_000_000;
/** Numbers from here up are drawn again: they would make the low codes likelier. */
const DRAW_LIMIT = Math.floor(2 ** 32 / CODES) * CODES;

const i18n = makeI18n();

export const newCheckCode = (): string => {
  const random = new Uint32Array(1);
  do crypto.getRandomValues(random);
  while (random[0] >= DRAW_LIMIT);
  return String(random[0] % CODES).padStart(6, "0");
};

export const addressEnding = (address: string): string => address.slice(-ENDING);

export const checkMemo = (language: Language, code: string, address: string): string =>
  i18n.t("addressbook.code-memo", {
    locale: language,
    code: `${code.slice(0, 3)} ${code.slice(3)}`,
    ending: addressEnding(address),
  });

/** The code in a memo, when the memo is word for word the one written for this address. */
const codeIn = (memo: string, address: string): string | undefined => {
  const code = memo.match(/\d{3} \d{3}/)?.[0].replace(" ", "");
  return code && LANGUAGES.some((language) => memo.startsWith(checkMemo(language, code, address))) ? code : undefined;
};

export type SentCheck = { txid: string; time: number; code: string };

/** The latest code this wallet sent to exactly this address. */
export const sentCheck = (address: string, transfers: ValueTransferClass[]): SentCheck | undefined =>
  transfers
    .filter(
      (vt) =>
        vt.type === ValueTransferKindEnum.sent &&
        vt.status !== ValueTransferStatusEnum.failed &&
        vt.address === address,
    )
    .flatMap((vt) => {
      const code = codeIn((vt.memos ?? []).join(""), address);
      return code ? [{ txid: vt.txid, time: vt.time, code }] : [];
    })
    .sort((a, b) => b.time - a.time)[0];

/** Wrong codes entered so far for one code sent. */
export const wrongTries = (contact: AddressBookEntryClass, sent: SentCheck): number =>
  contact.check?.address === contact.address && contact.check.txid === sent.txid ? contact.check.wrong : 0;

/** What to save on the contact after a code is typed. */
export const enterCode = (
  contact: AddressBookEntryClass,
  sent: SentCheck,
  typed: string,
  now: number,
): ContactCheckType => {
  const wrong = wrongTries(contact, sent);
  const base = { address: contact.address, txid: sent.txid };
  if (wrong >= MAX_TRIES) return { ...base, wrong };
  return typed === sent.code ? { ...base, wrong, confirmedAt: now } : { ...base, wrong: wrong + 1 };
};

/** When the contact's present address was confirmed, in seconds. */
export const confirmedAt = (contact: AddressBookEntryClass | undefined): number | undefined =>
  contact?.check?.address === contact?.address ? contact?.check?.confirmedAt : undefined;
