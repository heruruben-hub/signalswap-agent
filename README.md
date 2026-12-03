# SignalSwap Agent

Autonomous trading agent with an ENS identity, swapping via the **Uniswap API**
on **Unichain Sepolia testnet** (chain 1301). Built for ETHGlobal Agentic
Markets (3–10 Dec 2026), track: Best Uniswap API integration + ENS for AI agents.

Testnet only — no real funds are ever touched.

## How it works
1. Reads the WETH/USDC spot price from the Uniswap v3 pool on Unichain Sepolia (`src/price.mjs`).
2. Evaluates an EMA(15)/EMA(90) trend signal, cash-by-default (`src/signal.mjs`).
3. On a signal, requests a quote from the Uniswap Trading API and builds the swap
   transaction (`src/uniswap.mjs`); the agent wallet signs and broadcasts.
4. Every decision is logged with its reason (`logs/decisions.jsonl`) — transparent by design.
5. The agent's identity is an ENS name on Ethereum Sepolia resolving to its wallet.

Agent wallet (testnet): `0xdF0617Bc22F3f00CDD147CA9FDBa0F2b7DF30914`

## Run
```bash
npm install
node src/spike.mjs          # verify testnet plumbing (RPC, contracts, pools, ENS, API)
FORCE_QUOTE=1 node src/agent.mjs   # one decision cycle
```
Swap execution requires `UNISWAP_API_KEY` (free from developers.uniswap.org/dashboard)
and testnet ETH in the agent wallet (faucet).

## Status (3 Dec 2026, day 1)
- Unichain Sepolia RPC, Universal Router 2.1.2, SwapRouter02, Permit2, PoolManager,
  WETH and Circle USDC contracts verified onchain; WETH/USDC v3 pools exist at all fee tiers.
- ENS resolution on Ethereum Sepolia verified; agent reverse name not set yet.
- Uniswap API quote returns 401 without an API key — key creation pending (dashboard account).
- Agent wallet balance 0 — faucet funding pending.
