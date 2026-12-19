// The one way out for name lookups, driven with injected transports.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { createNameFetch, MIXNET_TIMEOUT_MS } = require("../../public/nameFetch");

const URL_ME = "https://zcash.me/api/lookup/maria";
const URL_ZNS = "https://light.zcash.me/zns-mainnet";

const direct = (status, ...chunks) => jest.fn().mockResolvedValue({ status, body: chunks.map((c) => Buffer.from(c)) });
const overNym = (status, body) => jest.fn().mockResolvedValue(JSON.stringify({ status, body }));
const setup = (mode, { mixnetFetch = overNym(200, "{}"), directFetch = direct(200, "{}"), secondTryMs = 5 } = {}) => ({
  mixnetFetch,
  directFetch,
  nameFetch: createNameFetch({ mixnetMode: async () => mode, mixnetFetch, directFetch, secondTryMs }),
});

test.each(["unattached", "bootstrapping", "died", undefined])(
  "with the mixnet on but %s it sends nothing, directly or not",
  async (mode) => {
    const { nameFetch, mixnetFetch, directFetch } = setup(mode);
    await expect(nameFetch(URL_ME)).rejects.toThrow("not ready");
    expect(mixnetFetch).not.toHaveBeenCalled();
    expect(directFetch).not.toHaveBeenCalled();
  },
);

test("with the mixnet ready a GET and a POST go through it", async () => {
  const { nameFetch, mixnetFetch, directFetch } = setup("ready", { mixnetFetch: overNym(200, '{"a":1}') });
  const response = await nameFetch(URL_ME);
  expect([response.ok, response.status, await response.json()]).toEqual([true, 200, { a: 1 }]);
  await nameFetch(URL_ZNS, { method: "POST", body: "{}" });
  expect(mixnetFetch.mock.calls).toEqual([
    [URL_ME, null, MIXNET_TIMEOUT_MS],
    [URL_ZNS, "{}", MIXNET_TIMEOUT_MS],
  ]);
  expect(directFetch).not.toHaveBeenCalled();
});

test("a silent Nym exit is not waited for: the request leaves through another one too", async () => {
  const mixnetFetch = jest
    .fn()
    .mockReturnValueOnce(new Promise(() => {}))
    .mockResolvedValueOnce(JSON.stringify({ status: 200, body: '{"a":2}' }));
  const { nameFetch, directFetch } = setup("ready", { mixnetFetch });
  expect(await (await nameFetch(URL_ME)).json()).toEqual({ a: 2 });
  expect(mixnetFetch).toHaveBeenCalledTimes(2);
  expect(directFetch).not.toHaveBeenCalled();
});

test("a quick answer is asked for once", async () => {
  const { nameFetch, mixnetFetch } = setup("ready", { secondTryMs: 20 });
  await nameFetch(URL_ME);
  await new Promise((resolve) => setTimeout(resolve, 40));
  expect(mixnetFetch).toHaveBeenCalledTimes(1);
});

test("a mixnet failure is not retried directly", async () => {
  const { nameFetch, directFetch } = setup("ready", {
    mixnetFetch: jest.fn().mockRejectedValue(new Error("no answer")),
  });
  await expect(nameFetch(URL_ME)).rejects.toThrow("no answer");
  expect(directFetch).not.toHaveBeenCalled();
});

test("with the mixnet off it asks directly, bounded in time and without redirects", async () => {
  const { nameFetch, mixnetFetch, directFetch } = setup("switched_off", { directFetch: direct(404, '{"a"', ":1}") });
  const response = await nameFetch(URL_ZNS, { method: "POST", body: "{}" });
  expect([response.ok, response.status, await response.json()]).toEqual([false, 404, { a: 1 }]);
  expect(directFetch).toHaveBeenCalledWith(
    URL_ZNS,
    expect.objectContaining({ method: "POST", body: "{}", redirect: "error", signal: expect.anything() }),
  );
  expect(mixnetFetch).not.toHaveBeenCalled();
});

test("an oversized direct answer is refused", async () => {
  const { nameFetch } = setup("switched_off", { directFetch: direct(200, "x".repeat(1 << 20), "x") });
  await expect(nameFetch(URL_ME)).rejects.toThrow("too large");
});

test.each([
  "http://zcash.me/",
  "https://zcash.me.evil.com/",
  "https://zcash.me:8443/",
  "https://evil.com/",
  "nonsense",
])("refuses %s in either mode", async (url) => {
  for (const mode of ["ready", "switched_off"]) {
    const { nameFetch, mixnetFetch, directFetch } = setup(mode);
    await expect(nameFetch(url)).rejects.toThrow();
    expect(mixnetFetch).not.toHaveBeenCalled();
    expect(directFetch).not.toHaveBeenCalled();
  }
});
