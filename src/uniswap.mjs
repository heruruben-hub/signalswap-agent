// Minimal Uniswap Trading API client (check_approval -> quote -> swap),
// per developers.uniswap.org/docs/trading/swapping-api/start-building/integration-guide
// (read 4 Dec 2026). Every request needs a Uniswap API key (free, dashboard).
//
// Key handling, in order:
// 1. UNISWAP_API_KEY env var -> direct HTTPS to trade-api.gateway.uniswap.org
//    with the x-api-key header. This is the portable path for anyone cloning
//    the repo: `UNISWAP_API_KEY=... node src/agent.mjs`.
// 2. Local Secure Vault helper (build environment only): the helper attaches
//    a surrogate credential, so no key ever enters this process/env. Used
//    automatically when the helper file exists and no env key is set.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { UNISWAP_API_BASE } from './config.mjs';

const HELPER = path.join(os.homedir(), 'workspace/custom-connectors/custom.uniswap/bin/api_post.py');

async function post(apiPath, body) {
  if (process.env.UNISWAP_API_KEY) {
    const res = await fetch(`${UNISWAP_API_BASE}${apiPath}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': process.env.UNISWAP_API_KEY },
      body: JSON.stringify(body),
      redirect: 'error',
    });
    const json = await res.json().catch(() => ({}));
    return { status: res.status, ok: res.ok, json };
  }
  if (fs.existsSync(HELPER)) {
    const r = spawnSync('python3', [HELPER, apiPath], { input: JSON.stringify(body), encoding: 'utf8', timeout: 60000 });
    if (r.error) throw r.error;
    const out = JSON.parse(r.stdout);
    return { status: out.status, ok: out.status >= 200 && out.status < 300, json: out.body };
  }
  throw new Error('No Uniswap API key: set UNISWAP_API_KEY (free at developers.uniswap.org/dashboard)');
}

// Step 1: is a Permit2 approval tx needed before swapping tokenIn?
// Response: { approval: TransactionRequest | null, cancel: ... | null }
export function checkApproval({ walletAddress, token, amountWei, chainId, tokenOut }) {
  return post('/check_approval', {
    walletAddress,
    token,
    amount: amountWei.toString(),
    chainId,
    ...(tokenOut ? { tokenOut, tokenOutChainId: chainId } : {}),
  });
}

// Step 2: quote. Response: { routing, quote, permitData | null }
export function getQuote({ tokenIn, tokenOut, chainId, amountWei, swapper, slippageTolerance = 0.5 }) {
  return post('/quote', {
    type: 'EXACT_INPUT',
    amount: amountWei.toString(),
    tokenIn, tokenOut,
    tokenInChainId: chainId, tokenOutChainId: chainId,
    swapper,
    slippageTolerance,
    routingPreference: 'BEST_PRICE',
  });
}

// Step 3 (CLASSIC/WRAP/UNWRAP/BRIDGE routing only): build unsigned swap tx.
// If quote returned permitData, BOTH signature and permitData must be sent;
// if permitData was null, both fields are omitted entirely (official guide).
export function buildSwap({ quote, permitData, signature }) {
  const body = { quote };
  if (permitData) { body.permitData = permitData; body.signature = signature; }
  return post('/swap', body);
}
