// The one way out for name lookups (Zcash.me and ZNS), in the shape of `fetch`.
// With Mixnet Mode on they go through Nym or fail: a direct request would show
// the server the user's IP address.

const NAME_HOSTS = new Set(["zcash.me", "light.zcash.me"]);
const DIRECT_TIMEOUT_MS = 5000;
const MIXNET_TIMEOUT_MS = 30000;
// Some Nym exits never answer. Most answers arrive within 3 s, so a later one is asked for again, through another exit.
const SECOND_TRY_MS = 4000;
// What zingolib allows over the mixnet too.
const MAX_BODY_BYTES = 1 << 20;

/**
 * @param mixnetMode  resolves to the RPCMixnetStatusType mode
 * @param mixnetFetch  native.mixnet_fetch: (url, json or null, timeoutMs) => '{"status","body"}'
 * @param directFetch  defaults to the global fetch
 */
function createNameFetch({ mixnetMode, mixnetFetch, directFetch = fetch, secondTryMs = SECOND_TRY_MS }) {
  const overMixnet = async (url, json) => {
    const ask = () => mixnetFetch(url, json, MIXNET_TIMEOUT_MS);
    let timer;
    const second = new Promise((resolve, reject) => {
      timer = setTimeout(() => ask().then(resolve, reject), secondTryMs);
    });
    try {
      return JSON.parse(await Promise.any([ask(), second]));
    } catch (error) {
      throw error instanceof AggregateError ? error.errors[0] : error;
    } finally {
      clearTimeout(timer);
    }
  };

  const direct = async (url, init) => {
    const signal = AbortSignal.timeout(DIRECT_TIMEOUT_MS);
    const response = await directFetch(url, { ...init, redirect: "error", signal });
    const chunks = [];
    let size = 0;
    for await (const chunk of response.body) {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) throw new Error("names: the answer is too large");
      chunks.push(chunk);
    }
    return { status: response.status, body: Buffer.concat(chunks).toString("utf8") };
  };

  return async (url, init = {}) => {
    const { protocol, host } = new URL(url);
    if (protocol !== "https:" || !NAME_HOSTS.has(host)) throw new Error(`names: refusing ${protocol}//${host}`);

    const mode = await mixnetMode();
    if (mode !== "switched_off" && mode !== "ready") throw new Error("names: Nym is not ready");
    const { status, body } =
      mode === "ready"
        ? await overMixnet(url, init.body ?? null)
        : await direct(url, init);
    return { ok: status >= 200 && status < 300, status, json: async () => JSON.parse(body) };
  };
}

module.exports = { createNameFetch, MIXNET_TIMEOUT_MS };
