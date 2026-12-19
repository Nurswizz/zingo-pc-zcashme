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
const MAX_REQUESTS = 200;
const LONGEST_NAME = 63;

/** What a request asks about, read from the request itself: a name, a shortened address, or null for neither. */
function askedIn(url, body) {
  const asked = body ? JSON.parse(body).params?.query : url.pathname.split("/").pop();
  if (typeof asked !== "string") return null;
  return asked.length > LONGEST_NAME ? `${asked.slice(0, 10)}…${asked.slice(-10)}` : asked;
}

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

  // What was asked since the app started, for the user to see. In memory only: never write it to disk or to the log.
  let requests = [];

  const nameFetch = async (url, init = {}) => {
    const parsed = new URL(url);
    const { protocol, host } = parsed;
    if (protocol !== "https:" || !NAME_HOSTS.has(host)) throw new Error(`names: refusing ${protocol}//${host}`);

    const isZcashMe = host === "zcash.me";
    const request = {
      at: Date.now(),
      server: isZcashMe ? "Zcash.me" : "ZNS",
      asked: askedIn(parsed, init.body),
      route: null,
      outcome: "waiting",
    };
    requests = [...requests, request].slice(-MAX_REQUESTS);

    try {
      const mode = await mixnetMode();
      if (mode !== "switched_off" && mode !== "ready") throw new Error("names: Nym is not ready");
      request.route = mode === "ready" ? "nym" : "direct";
      const { status, body } = mode === "ready" ? await overMixnet(url, init.body ?? null) : await direct(url, init);
      const ok = status >= 200 && status < 300;
      request.outcome = ok || (isZcashMe && status === 404) ? "answered" : "failed";
      return { ok, status, json: async () => JSON.parse(body) };
    } catch (error) {
      request.outcome = request.route ? "failed" : "not-sent";
      throw error;
    }
  };
  nameFetch.requests = () => requests;
  nameFetch.clearRequests = () => {
    requests = [];
  };
  return nameFetch;
}

module.exports = { createNameFetch, MAX_REQUESTS, MIXNET_TIMEOUT_MS };
