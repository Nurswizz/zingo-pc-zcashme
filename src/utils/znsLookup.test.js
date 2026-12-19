// The main-process half of the ZNS lookups, driven with an injected fetch.
// The SDK's signature library ships as ESM only and no lookup uses it.
jest.mock("@noble/ed25519", () => ({}));
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { createZnsLookup } = require("../../public/znsLookup");

const MAINNET = "https://light.zcash.me/zns-mainnet";
const respond = (payload, ok = true) => jest.fn().mockResolvedValue({ ok, status: 200, json: async () => payload });
const sent = (fetchImpl) => {
  const [url, init] = fetchImpl.mock.calls[0];
  return { url, ...JSON.parse(init.body) };
};

test("resolves a name through the given fetch", async () => {
  const fetchImpl = respond({ result: { name: "maria", address: "u1maria" } });
  expect(await createZnsLookup({ fetchImpl }).resolve("maria", "main")).toEqual({ ok: true, address: "u1maria" });
  expect(sent(fetchImpl)).toMatchObject({ url: MAINNET, method: "resolve", params: { query: "maria" } });
});

test("lists the names of an address, on the chain asked", async () => {
  const fetchImpl = respond({ result: [{ name: "maria" }, { name: "anna" }] });
  expect(await createZnsLookup({ fetchImpl }).reverse("utest1x", "test")).toEqual({
    ok: true,
    names: ["maria", "anna"],
  });
  expect(sent(fetchImpl)).toMatchObject({ url: "https://light.zcash.me/zns-testnet", params: { query: "utest1x" } });
});

test("a name nobody holds is not-found", async () => {
  const fetchImpl = respond({ result: null });
  expect(await createZnsLookup({ fetchImpl }).resolve("ghost", "main")).toEqual({ ok: false, reason: "not-found" });
});

test.each([
  ["an HTTP error", respond({}, false)],
  ["an RPC error", respond({ error: { code: -1, message: "bad" } })],
  ["a failed request", jest.fn().mockRejectedValue(new Error("names: Nym is not ready"))],
])("%s is network, both ways", async (_label, fetchImpl) => {
  const zns = createZnsLookup({ fetchImpl });
  expect(await zns.resolve("maria", "main")).toEqual({ ok: false, reason: "network" });
  expect(await zns.reverse("u1maria", "main")).toEqual({ ok: false, reason: "network" });
});

test("asks nothing for a bad name, address or chain", async () => {
  const fetchImpl = respond({ result: null });
  const zns = createZnsLookup({ fetchImpl });
  expect(await zns.resolve("../x", "main")).toEqual({ ok: false, reason: "invalid-name" });
  expect(await zns.reverse("t1maria", "main")).toEqual({ ok: false, reason: "invalid-address" });
  expect(await zns.resolve("maria", "regtest")).toEqual({ ok: false, reason: "unsupported-chain" });
  expect(await zns.reverse("u1maria", "regtest")).toEqual({ ok: false, reason: "unsupported-chain" });
  expect(fetchImpl).not.toHaveBeenCalled();
});

test("reads the treasury a name is paid for at", async () => {
  const fetchImpl = respond({ result: { synced_height: 1, treasury_address: "utest1treasury" } });
  expect(await createZnsLookup({ fetchImpl }).treasury("test")).toEqual({ ok: true, address: "utest1treasury" });
  expect(sent(fetchImpl)).toMatchObject({ url: "https://light.zcash.me/zns-testnet", method: "status" });
  expect(await createZnsLookup({ fetchImpl }).treasury("regtest")).toEqual({ ok: false, reason: "unsupported-chain" });
  expect(await createZnsLookup({ fetchImpl: respond({ result: {} }) }).treasury("test")).toEqual({
    ok: false,
    reason: "network",
  });
});
