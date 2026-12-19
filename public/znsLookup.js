// Zcash Names Service (ZNS) resolver.
// Lives in the main process for three reasons that all apply on every platform:
//   1. The renderer's CSP `connect-src 'self'` blocks fetch() to external hosts.
//   2. CORS from a file:// origin breaks cross-origin requests.
//   3. MAS / Flatpak sandboxes grant network access at the app level — main is
//      the natural place to consume it.
// The SDK picks the endpoint and checks names and addresses; only its transport
// is replaced, because it calls the global fetch and takes no other.

const NETWORKS = { main: "mainnet", test: "testnet" };

function createZnsLookup({ fetchImpl }) {
  // Cached per chain so we don't reconstruct on every keystroke.
  const clients = new Map();
  const clientFor = (chain) => {
    if (clients.has(chain)) return clients.get(chain);
    if (!Object.hasOwn(NETWORKS, chain)) return null;
    const { ZNS } = require("zcashname-sdk");
    class Client extends ZNS {
      async rpc(method, params = {}) {
        const response = await fetchImpl(this.url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          // A fixed id: a counter would link requests that leave by different Nym exits.
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        });
        if (!response.ok) throw new Error(`ZNS HTTP ${response.status}`);
        const json = await response.json();
        if (json.error) throw new Error(`ZNS RPC error ${json.error.code}: ${json.error.message}`);
        return json.result;
      }
    }
    const client = new Client({ network: NETWORKS[chain] });
    clients.set(chain, client);
    return client;
  };

  return {
    async resolve(name, chain) {
      if (typeof name !== "string" || !/^[a-z0-9]{1,62}$/.test(name)) {
        return { ok: false, reason: "invalid-name" };
      }
      const client = clientFor(chain);
      if (!client) return { ok: false, reason: "unsupported-chain" };
      try {
        const reg = await client.resolveName(name);
        if (!reg || typeof reg.address !== "string") return { ok: false, reason: "not-found" };
        return { ok: true, address: reg.address };
      } catch {
        return { ok: false, reason: "network" };
      }
    },

    // Names registered to an address, for the history. The indexer learns which
    // address is asked about, so the renderer only calls this when names are on.
    async reverse(address, chain) {
      const client = clientFor(chain);
      if (!client) return { ok: false, reason: "unsupported-chain" };
      if (typeof address !== "string" || !client.isValidUnifiedAddress(address)) {
        return { ok: false, reason: "invalid-address" };
      }
      try {
        const regs = await client.resolveAddress(address);
        return { ok: true, names: regs.map((reg) => reg.name) };
      } catch {
        return { ok: false, reason: "network" };
      }
    },

    // Where a new name is paid for, as the registry publishes it now.
    async treasury(chain) {
      const client = clientFor(chain);
      if (!client) return { ok: false, reason: "unsupported-chain" };
      try {
        const { treasury_address: address } = await client.rpc("status");
        return typeof address === "string" ? { ok: true, address } : { ok: false, reason: "network" };
      } catch {
        return { ok: false, reason: "network" };
      }
    },
  };
}

module.exports = { createZnsLookup };
