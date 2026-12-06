# Uniswap API builder feedback (ETHGlobal Agentic Markets)

Day 1 — 3 Dec 2026, building an autonomous agent on Unichain Sepolia.

## What worked
- Supported-chains docs clearly list testnets (Unichain Sepolia 1301, Base Sepolia
  84532, Ethereum Sepolia 11155111) as API-accessible, with Universal Router 2.1.2
  addresses — this made the testnet-first plan easy to validate before writing code.
- Contract-addresses page for Unichain Sepolia gave every address we needed
  (Router, SwapRouter02, Permit2, PoolManager, WETH, Circle USDC); all verified
  onchain with code present, and WETH/USDC v3 pools exist at all fee tiers.

## Friction
- Every API request needs an API key from the developer dashboard account, so an
  agent cannot self-serve a quote during a hackathon spike without a human first
  creating a dashboard account. A keyless, rate-limited testnet-only quote mode
  would make agent prototyping much smoother. Quote without a key returns
  `401 {"errorCode":"Unauthorized","detail":"Unauthenticated api key or session"}`.
- The official Unichain Sepolia RPC (sepolia.unichain.org) timed out repeatedly
  from our cloud VM on day 1; a public RPC (publicnode) worked immediately.
- Testnet WETH/USDC pool price (~30,104 USDC/WETH at block 69,408,103) is far from
  market, which makes demo PnL numbers meaningless; a seeded pool near market
  price would help agent demos.

## Wishlist
- Testnet sandbox API key issued instantly (or keyless testnet quotes).
- A documented "agent quickstart" showing quote -> Permit2 approval -> swap signing
  with viem for a headless wallet.

## Day 2 — 4 Dec 2026
- Integration guide's Permit2 rules are clear and implementable headlessly
  (sign typed data, send signature + permitData together or omit both), and the
  TransactionRequest validation checklist mapped directly onto agent guards
  (empty-data check, chain/from match, simulate before broadcast).
- Still no way to validate the execution path end-to-end without a dashboard
  API key + faucet funds; a keyless testnet sandbox would have unblocked day 1.

## Day 3 — 5 Dec 2026 (first executed swap)
- With a dashboard API key connected and faucet funds in, the full flow worked
  first try: quote (CLASSIC, 0.0005 ETH -> 14.964395 USDC) -> /swap -> simulate
  -> broadcast -> success at block 69589252.
  Tx: 0x1c0d1868a9a04ca00c06da174a22fa71a2de0302016798265ebf2166df513dfe
- Quote quality data is genuinely useful for an agent: output amount, minimum
  amount after slippage, and price impact (0.12% on a 0.001 ETH quote) let the
  agent decide whether a trade is worth executing before signing anything.
- Remaining friction is unchanged: the key gate. An autonomous agent cannot
  obtain its own key; a human must create the dashboard account first. A
  keyless, rate-limited testnet-only mode would remove the biggest hackathon
  onboarding blocker we hit.
