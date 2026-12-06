# SignalSwap Agent

Autonomous trading agent that reads an onchain price, evaluates a transparent
EMA trend signal, and executes swaps through the **Uniswap Trading API** on
**Unichain Sepolia testnet** (chain 1301) — with every decision logged with its
reason. Built solo for **ETHGlobal Agentic Markets** (3–10 Dec 2026),
track: Best Uniswap API Integration (primary) + ENS for AI Agents (secondary).

**Testnet only — no real funds are ever touched.** The execution path refuses
non-testnet chains by allowlist.

## Proof of execution

First end-to-end testnet swap through the Uniswap API, 5 Dec 2026:

- **0.0005 ETH → 14.964395 USDC**, CLASSIC routing, block 69589252, status success
- Tx: [`0x1c0d1868a9a04ca00c06da174a22fa71a2de0302016798265ebf2166df513dfe`](https://sepolia.uniscan.xyz/tx/0x1c0d1868a9a04ca00c06da174a22fa71a2de0302016798265ebf2166df513dfe)
- Agent wallet (testnet): `0xdF0617Bc22F3f00CDD147CA9FDBa0F2b7DF30914`
- Quote check the same day: 0.001 ETH → 29.920785 USDC quoted (min 29.771181
  after slippage), price impact 0.12%

## How it works

1. **Price** — reads the WETH/USDC spot price from the Uniswap v3 pool
   (fee 500, `0xBeAD5792bB6C299AB11Eaa425aC3fE11ebA47b3B`) on Unichain Sepolia
   (`src/price.mjs`); a read-only sampler builds price history (`src/sampler.mjs`).
2. **Signal** — EMA(15)/EMA(90) trend with a ±30 bps dead band, cash-by-default:
   insufficient history or a flat market means HOLD, always with a stated reason
   (`src/signal.mjs`, unit-tested in `test/signal.test.mjs`).
3. **Plan** — position-aware: SELL_TO_STABLE spends ETH above a protected gas
   reserve, BUY_RISK spends USDC; per-trade caps keep demo trades tiny
   (`src/agent.mjs`).
4. **Execute** — full Uniswap Trading API flow (`src/uniswap.mjs` +
   `src/execute.mjs`): `check_approval` → approval tx if needed → `quote` →
   Permit2 typed-data signature if `permitData` is returned (signature and
   permitData are sent together or omitted together, per the official guide) →
   `/swap` → transaction validation (non-empty data, chain/from match, calldata
   never modified) → `eth_call` simulation → broadcast → receipt.
   Non-CLASSIC/WRAP/UNWRAP/BRIDGE routing (UniswapX) aborts safely.
5. **Log** — every cycle appends a JSON decision record (price, signal, reason,
   balances, plan, quote, execution result) to `logs/decisions.jsonl`.
   Transparent by design: the agent can always explain why it did or didn't trade.
6. **Identity (ENS)** — ENS resolution on Ethereum Sepolia is verified in the
   spike (`src/spike.mjs` resolves names and checks the agent's reverse name).
   Honest status: the agent's own ENS reverse name is **not registered yet**
   (Sepolia faucet funding for that step did not land during the build window);
   the identity layer is read-verified and ready to register, not claimed live.

A direct SwapRouter02 fallback (`src/swap-direct.mjs`) is included for
comparison; the primary, prize-track path is the Uniswap API.

## Safety guards

- Testnet chain allowlist only (1301 / 84532 / 11155111); anything else refuses.
- Hard per-trade cap 0.005 ETH; gas reserve is never spent.
- API-built transactions are validated and simulated before broadcast.
- No keys in the repo: the Uniswap API key comes from `UNISWAP_API_KEY`
  (or a local Secure Vault helper in the build environment), the agent wallet
  file is gitignored. See `.env.example`.

## Run

```bash
npm install
npm test                                   # signal unit tests (pure logic, 5 tests)
node src/spike.mjs                         # verify testnet plumbing (RPC, contracts, pools, ENS, API)
node src/sampler.mjs                       # collect price history for the EMA signal (read-only)
FORCE_QUOTE=1 node src/agent.mjs           # one decision cycle, quote only
EXECUTE=1 FORCE_QUOTE=1 TRADE_ETH=0.0005 node src/agent.mjs   # one cycle incl. real testnet swap
```

Requirements: a free Uniswap API key (developers.uniswap.org/dashboard) in
`UNISWAP_API_KEY`, a testnet wallet file (`wallet.json` in the repo root,
gitignored, or `AGENT_WALLET_PATH`), and testnet ETH from a faucet.

## Builder feedback

See [`FEEDBACK.md`](FEEDBACK.md) for day-by-day Uniswap API builder feedback
(what worked, friction, wishlist), as requested for the Uniswap track.

## Build log

- **3 Dec (day 1)** — Unichain Sepolia plumbing verified onchain (Universal
  Router 2.1.2, SwapRouter02, Permit2, PoolManager, WETH, Circle USDC;
  WETH/USDC v3 pools at all fee tiers); ENS resolution verified on Ethereum
  Sepolia; EMA signal agent skeleton; quote returned 401 without an API key.
- **4 Dec (day 2)** — core loop completed: price sampler, position-aware trade
  planning, full API execution path with Permit2 handling and pre-broadcast
  simulation, signal unit tests.
- **5 Dec (day 3)** — API key connected, faucet funded, first end-to-end
  testnet swap executed through the Uniswap API (tx above).
- **6 Dec (day 4)** — polish: portable API-key handling, README/feedback
  finalised, demo video recorded, submission package prepared.

## License

MIT
