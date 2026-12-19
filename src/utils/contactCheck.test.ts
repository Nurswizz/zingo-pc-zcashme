import {
  AddressBookEntryClass,
  ServerChainNameEnum,
  ValueTransferClass,
  ValueTransferKindEnum,
  ValueTransferStatusEnum,
} from "../components/appstate";
import { LANGUAGES } from "../i18n/i18n";
import { checkMemo, confirmedAt, enterCode, newCheckCode, sentCheck } from "./contactCheck";

const ADDRESS = "u1alicexxxxxxxxxxxx123456wxyz9876";
const sent = (memo: string, time = 1, over: Partial<ValueTransferClass> = {}): ValueTransferClass =>
  Object.assign(
    new ValueTransferClass(
      ValueTransferKindEnum.sent,
      1,
      1,
      ValueTransferStatusEnum.confirmed,
      `tx${time}`,
      time,
      0.0001,
      ADDRESS,
    ),
    { memos: [memo] },
    over,
  );

describe("newCheckCode", () => {
  const random = jest.spyOn(window.crypto, "getRandomValues");
  const next = (...values: number[]) =>
    random.mockImplementation((array) => {
      (array as Uint32Array)[0] = values.shift() as number;
      return array;
    });
  afterAll(() => random.mockRestore());

  it("Tests that a code always has six digits", () => {
    next(42);
    expect(newCheckCode()).toBe("000042");
  });

  it("Tests that a number past the last whole million is drawn again, so no code is likelier", () => {
    next(4_294_967_295, 4_294_000_000, 4_293_999_999);
    expect(newCheckCode()).toBe("999999");
  });
});

describe("checkMemo", () => {
  it.each(LANGUAGES)("Tests that the %s memo is read back and leaves room for a reply address", (language) => {
    const memo = checkMemo(language, "482193", ADDRESS);
    expect(memo).toContain("482 193");
    expect(memo).toContain("...wxyz9876");
    expect(new TextEncoder().encode(memo).length).toBeLessThanOrEqual(285);
    expect(sentCheck(ADDRESS, [sent(memo)])?.code).toBe("482193");
    expect(sentCheck(ADDRESS, [sent(`${memo}\nReply to: \nu1me`)])?.code).toBe("482193");
  });
});

describe("sentCheck", () => {
  const memo = checkMemo("en", "482193", ADDRESS);

  it("Tests that only the newest code sent to exactly this address counts", () => {
    const transfers = [sent(checkMemo("en", "111111", ADDRESS), 5), sent(checkMemo("ru", "222222", ADDRESS), 9)];
    expect(sentCheck(ADDRESS, transfers)).toEqual({ txid: "tx9", time: 9, code: "222222" });
    expect(sentCheck("u1bob", transfers)).toBeUndefined();
  });

  it("Tests that a received memo, a failed send, a changed text and another address ending do not count", () => {
    expect(sentCheck(ADDRESS, [sent(memo, 1, { type: ValueTransferKindEnum.received })])).toBeUndefined();
    expect(sentCheck(ADDRESS, [sent(memo, 1, { status: ValueTransferStatusEnum.failed })])).toBeUndefined();
    expect(sentCheck(ADDRESS, [sent(`Hi! ${memo}`)])).toBeUndefined();
    expect(sentCheck(ADDRESS, [sent(checkMemo("en", "482193", "u1someoneelse"))])).toBeUndefined();
    expect(sentCheck(ADDRESS, [sent("482 193")])).toBeUndefined();
    expect(sentCheck(ADDRESS, [sent("", 1, { memos: undefined })])).toBeUndefined();
  });
});

describe("enterCode", () => {
  const alice = new AddressBookEntryClass("Alice", ADDRESS, ServerChainNameEnum.mainChainName, "ZEC");
  const check = { txid: "tx1", time: 1, code: "482193" };

  it("Tests that the right code confirms the address, and only that address", () => {
    const confirmed = Object.assign({}, alice, { check: enterCode(alice, check, "482193", 1000) });
    expect(confirmedAt(confirmed)).toBe(1000);
    expect(confirmedAt({ ...confirmed, address: "u1other" })).toBeUndefined();
  });

  it("Tests that wrong codes add up for one sent code and start again with a new one", () => {
    const once = { ...alice, check: enterCode(alice, check, "000000", 1000) };
    expect(once.check).toEqual({ address: ADDRESS, txid: "tx1", wrong: 1 });
    expect(enterCode(once, check, "000000", 1000).wrong).toBe(2);
    expect(enterCode(once, { ...check, txid: "tx2" }, "000000", 1000).wrong).toBe(1);
  });

  it("Tests that the right code does nothing once the tries are used up", () => {
    const used = { ...alice, check: { address: ADDRESS, txid: "tx1", wrong: 3 } };
    expect(confirmedAt({ ...used, check: enterCode(used, check, "482193", 1000) })).toBeUndefined();
  });

  it("Tests that a wrong code takes an earlier confirmation away", () => {
    const before = { ...alice, check: { address: ADDRESS, txid: "tx0", wrong: 0, confirmedAt: 5 } };
    expect(confirmedAt({ ...before, check: enterCode(before, check, "000000", 1000) })).toBeUndefined();
  });
});
