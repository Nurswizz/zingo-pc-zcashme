import { ServerChainNameEnum } from "../components/appstate";
import { checkClaim, claimMemo, claimUsd, claimZec, isClaimable, TREASURY } from "./znsClaim";
import { _clearZnsCacheForTests } from "./zns";

jest.mock("../electronBridge");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { ipcRenderer } = require("../electronBridge");

const test = ServerChainNameEnum.testChainName;
const main = ServerChainNameEnum.mainChainName;

describe("the price of a name", () => {
  it("Tests that it follows the mint's table by length, forever being four years", () => {
    expect(claimUsd("a", "1y")).toBe(12480);
    expect(claimUsd("alice", "1y")).toBe(188);
    expect(claimUsd("alicealice", "1y")).toBe(18);
    expect(claimUsd("alicealicealice", "5y")).toBe(90);
    expect(claimUsd("alicealice", "forever")).toBe(72);
  });

  it("Tests that the ZEC amount has 2% on top, is rounded up and fits 8 decimals", () => {
    expect(claimZec(18, 600)).toBe(0.0306);
    expect(claimZec(18, 670)).toBe(0.02740299);
  });

  it("Tests that without a price there is no amount", () => {
    expect(claimZec(18, 0)).toBe(0);
    expect(claimZec(18, NaN)).toBe(0);
  });
});

describe("claimMemo", () => {
  it("Tests that it is the sentence the mint reads", () => {
    expect(claimMemo("alice", "u1abc", "1y")).toBe("ZNS:claim:1y:alice:u1abc");
    expect(claimMemo("alice", "u1abc", "forever")).toBe("ZNS:claim:forever:alice:u1abc");
  });
});

describe("isClaimable", () => {
  it("Tests that a name nobody could look up is not sold: the registry answers for 32 characters at most", () => {
    expect(isClaimable("a".repeat(32))).toBe(true);
    expect(isClaimable("a".repeat(33))).toBe(false);
    expect(isClaimable("0xdac17f958d2ee523a2206206994597c13d831ec7")).toBe(false);
  });

  it("Tests that only lowercase letters and digits make a name", () => {
    expect(isClaimable("alice1")).toBe(true);
    for (const bad of ["", "Alice", "a-b", "a.zec", "a b", "a:forever", "a".repeat(63)]) {
      expect(isClaimable(bad)).toBe(false);
    }
  });
});

describe("checkClaim", () => {
  const answer = (resolve: unknown, treasury: unknown) =>
    (ipcRenderer.invoke as jest.Mock).mockImplementation(async (channel: string) =>
      channel === "zns:resolve" ? resolve : treasury,
    );
  const free = { ok: false, reason: "not-found" };
  beforeEach(() => _clearZnsCacheForTests());

  it("Tests that a free name is paid for at the published treasury", async () => {
    answer(free, { ok: true, address: TREASURY[test] });
    expect(await checkClaim("alice", test)).toEqual({ ok: true, treasury: TREASURY[test] });
    expect(ipcRenderer.invoke).toHaveBeenCalledWith("zns:treasury", test);
  });

  it("Tests that a registry that names another treasury stops the payment", async () => {
    answer(free, { ok: true, address: "utest1somebodyelse" });
    expect(await checkClaim("alice", test)).toEqual({ ok: false, reason: "treasury-changed" });
  });

  it("Tests that a taken name and a silent registry are told apart", async () => {
    answer({ ok: true, address: "u1owner" }, { ok: true, address: TREASURY[main] });
    expect(await checkClaim("alice", main)).toEqual({ ok: false, reason: "taken" });
    answer({ ok: false, reason: "network" }, { ok: true, address: TREASURY[main] });
    expect(await checkClaim("bob", main)).toEqual({ ok: false, reason: "network" });
    answer(free, { ok: false, reason: "network" });
    expect(await checkClaim("carol", main)).toEqual({ ok: false, reason: "network" });
  });
});
