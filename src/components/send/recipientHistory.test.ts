import {
  AddressBookEntryClass,
  ServerChainNameEnum,
  ValueTransferClass,
  ValueTransferKindEnum,
  ValueTransferStatusEnum,
} from "../appstate";
import { askMemo } from "../../utils/petitions";
import { _clearReverseNamesForTests, resolveNames } from "../../utils/reverseNames";
import { knownNames, lookalikeOf, paymentsTo } from "./recipientHistory";

jest.mock("../../electronBridge");

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { ipcRenderer } = require("../../electronBridge");

const transfer = (
  address: string,
  time: number,
  { type = ValueTransferKindEnum.sent, status = ValueTransferStatusEnum.confirmed, txid = `tx${time}` } = {},
) => new ValueTransferClass(type, 10, 1, status, txid, time, 1, address);

describe("paymentsTo", () => {
  it("Tests that only payments sent to exactly this address count, with the first and the latest time", () => {
    const transfers = [
      transfer("u1alice", 300),
      transfer("u1alice", 100),
      transfer("u1bob", 900),
      transfer("u1alice", 800, { type: ValueTransferKindEnum.received }),
    ];
    expect(paymentsTo("u1alice", transfers)).toEqual({ count: 2, first: 100, last: 300 });
  });

  it("Tests that a failed payment does not count, and two outputs of one transaction count once", () => {
    const transfers = [
      transfer("u1alice", 900, { status: ValueTransferStatusEnum.failed }),
      transfer("u1alice", 100, { txid: "same" }),
      transfer("u1alice", 100, { txid: "same" }),
    ];
    expect(paymentsTo("u1alice", transfers)).toEqual({ count: 1, first: 100, last: 100 });
    expect(paymentsTo("u1carol", transfers)).toEqual({ count: 0, first: 0, last: 0 });
  });
});

describe("lookalikeOf", () => {
  const known = "u1abcdMIDDLEONEwxyz";

  it("Tests that an address with the same start and end but another middle is found", () => {
    expect(lookalikeOf("u1abcdMIDDLETWOwxyz", ["u1other000000000", known])).toBe(known);
  });

  it("Tests that the known address itself is not a lookalike", () => {
    expect(lookalikeOf(known, [known])).toBeUndefined();
  });

  it("Tests that a match at one side only is not a lookalike", () => {
    expect(lookalikeOf("u1abcdMIDDLETWOwxyq", [known])).toBeUndefined();
    expect(lookalikeOf("u1abceMIDDLETWOwxyz", [known])).toBeUndefined();
  });

  it("Tests that text too short to be an address matches nothing", () => {
    expect(lookalikeOf("u1abcd", ["u1abcdwxyz"])).toBeUndefined();
    expect(lookalikeOf("", [""])).toBeUndefined();
  });
});

describe("knownNames", () => {
  const main = ServerChainNameEnum.mainChainName;
  beforeEach(() => {
    _clearReverseNamesForTests();
    ipcRenderer.invoke.mockReset();
  });

  it("Tests that the names of contacts on this network are known, and asks no server", () => {
    const own = Object.assign(new AddressBookEntryClass("Me", "u1me", main, "ZEC", "me.zec"), { own: true });
    const book = [
      new AddressBookEntryClass("Maria", "u1maria", main, "ZEC", "maria.zec"),
      new AddressBookEntryClass("Old", "pepe.zcash", main, "ZEC"),
      new AddressBookEntryClass("Plain", "u1plain", main, "ZEC"),
      new AddressBookEntryClass("Test", "utest1", ServerChainNameEnum.testChainName, "ZEC", "tess.zec"),
      own,
    ];
    expect(knownNames(book, [], main)).toEqual([
      { name: "maria", address: "u1maria", contact: true },
      { name: "pepe", address: "pepe.zcash", contact: true },
    ]);
    expect(ipcRenderer.invoke).not.toHaveBeenCalled();
  });

  it("Tests that a name asked to sign a petition is known at the address paid, and a received memo names nobody", () => {
    const ask = (name: string) => [askMemo({ name, code: "00000000", replyTo: "u1me", text: "Text" })];
    const sent = Object.assign(transfer("u1alice", 100), { memos: ask("alice") });
    const received = Object.assign(transfer("u1evil", 200, { type: ValueTransferKindEnum.received }), {
      memos: ask("maria"),
    });
    expect(knownNames([], [sent, received], main)).toEqual([{ name: "alice", address: "u1alice", contact: false }]);
  });

  it("Tests that a name History already found is known for an address paid, not for one that only wrote", async () => {
    ipcRenderer.invoke.mockImplementation(async (channel: string, asked: string) =>
      channel === "zns:reverse" ? { ok: true, names: [asked.slice(2)] } : { ok: true, address: `u1${asked}` },
    );
    await resolveNames(["u1maria", "u1stranger"], main, jest.fn(), new AbortController().signal);
    ipcRenderer.invoke.mockClear();
    expect(knownNames([], [transfer("u1maria", 100)], main)).toEqual([
      { name: "maria", address: "u1maria", contact: false },
    ]);
    expect(knownNames([], [transfer("u1maria", 100)], ServerChainNameEnum.testChainName)).toEqual([]);
    expect(ipcRenderer.invoke).not.toHaveBeenCalled();
  });
});
