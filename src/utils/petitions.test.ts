import { ValueTransferClass, ValueTransferKindEnum, ValueTransferStatusEnum } from "../components/appstate";
import { askMemo, invitesIn, maxTextBytes, namesIn, newCode, petitionsIn, signMemo, textBytes } from "./petitions";

jest.mock("../electronBridge");

const { sent, received } = ValueTransferKindEnum;
const { confirmed, failed, mempool } = ValueTransferStatusEnum;
let time = 0;
const vt = (type: ValueTransferKindEnum, memo: string, address?: string, status = confirmed) =>
  Object.assign(new ValueTransferClass(type, 3, 1, status, `tx${++time}`, time, 0, address), { memos: [memo] });
const ask = (name: string, code: string, address = `u1${name}`, text = "More bike lanes") =>
  vt(sent, askMemo({ name, code, replyTo: "u1organiser", text }), address);

describe("petitionsIn", () => {
  it("Tests that a signature counts when the code sent to that name comes back", () => {
    const [petition] = petitionsIn([
      ask("alice", "0000000a"),
      ask("bob", "0000000b"),
      vt(received, signMemo("alice", "0000000a")),
    ]);
    expect(petition.text).toBe("More bike lanes");
    expect(petition.names).toEqual([
      { name: "alice", address: "u1alice", signed: true },
      { name: "bob", address: "u1bob", signed: false },
    ]);
  });

  it("Tests that a name counts once, however often it was asked or signed", () => {
    const [petition] = petitionsIn([
      ask("alice", "0000000a"),
      ask("alice", "0000000c"),
      vt(received, signMemo("alice", "0000000a")),
      vt(received, signMemo("alice", "0000000a")),
      vt(received, signMemo("alice", "0000000c")),
    ]);
    expect(petition.names).toEqual([{ name: "alice", address: "u1alice", signed: true }]);
  });

  it("Tests that another name's code, a wrong code, and a payment that is not in a block do not sign", () => {
    const [petition] = petitionsIn([
      ask("alice", "0000000a"),
      ask("bob", "0000000b"),
      vt(received, signMemo("alice", "0000000b")),
      vt(received, signMemo("bob", "ffffffff")),
      vt(received, signMemo("bob", "0000000b"), undefined, mempool),
      vt(sent, signMemo("alice", "0000000a"), "u1organiser"),
    ]);
    expect(petition.names.filter((n) => n.signed)).toEqual([]);
  });

  it("Tests that a request that failed was never made, and texts make separate petitions", () => {
    const lost = ask("carol", "0000000d");
    lost.status = failed;
    const petitions = petitionsIn([
      ask("alice", "0000000a"),
      ask("alice", "0000000e", "u1alice", "Longer park hours"),
      lost,
    ]);
    expect(petitions.map((p) => [p.text, p.names.length])).toEqual([
      ["Longer park hours", 1],
      ["More bike lanes", 1],
    ]);
  });
});

describe("invitesIn", () => {
  const memo = askMemo({ name: "alice", code: "0000000a", replyTo: "u1organiser", text: "More bike lanes" });

  it("Tests that a received request shows what to sign and where to", () => {
    expect(invitesIn([vt(received, memo)])).toEqual([
      { name: "alice", code: "0000000a", replyTo: "u1organiser", text: "More bike lanes", signed: false },
    ]);
  });

  it("Tests that it is signed once the code went back to the one who asked", () => {
    const signature = signMemo("alice", "0000000a");
    expect(invitesIn([vt(received, memo), vt(sent, signature, "u1organiser")])[0].signed).toBe(true);
    expect(invitesIn([vt(received, memo), vt(sent, signature, "u1other")])[0].signed).toBe(false);
  });

  it("Tests that other memos are not requests, and hidden characters are dropped from the text", () => {
    expect(invitesIn([vt(received, "ZNS:petition:ask:alice"), vt(received, "hello")])).toEqual([]);
    const tricky = askMemo({ name: "alice", code: "0000000a", replyTo: "u1x", text: "Pay\u202e less\u0007" });
    expect(invitesIn([vt(received, tricky)])[0].text).toBe("Pay less");
  });
});

it("Tests that the longest text still fits a memo, in bytes", () => {
  const request = { name: "alice", code: newCode(), replyTo: "u1organiser" };
  const max = maxTextBytes(request.replyTo);
  expect(request.code).toMatch(/^[0-9a-f]{8}$/);
  expect(textBytes("ё")).toBe(2);
  expect(textBytes(askMemo({ ...request, name: "a".repeat(62), text: "x".repeat(max) }))).toBe(511);
});

it("Tests that names are read with or without a suffix, each once", () => {
  expect(namesIn("Alice, bob.zec  alice.zcash\ncarol")).toEqual({ names: ["alice", "bob", "carol"], invalid: [] });
  expect(namesIn("a-b, dan")).toEqual({ names: ["dan"], invalid: ["a-b"] });
});
