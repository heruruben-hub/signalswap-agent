// Minimal Uniswap Trading API client (quote -> swap), per developers.uniswap.org.
// Requires UNISWAP_API_KEY (free, from developers.uniswap.org/dashboard).
import { UNISWAP_API_BASE } from './config.mjs';

async function post(path, body) {
  const key = process.env.UNISWAP_API_KEY;
  const headers = { 'Content-Type': 'application/json', Accept: 'application/json' };
  if (key) headers['x-api-key'] = key;
  const res = await fetch(`${UNISWAP_API_BASE}${path}`, {
    method: 'POST', headers, body: JSON.stringify(body),
  });
  const text = await res.text();
  let json; try { json = JSON.parse(text); } catch { json = { raw: text.slice(0, 500) }; }
  return { status: res.status, ok: res.ok, json };
}

export function getQuote({ tokenIn, tokenOut, chainId, amountWei, swapper }) {
  return post('/quote', {
    type: 'EXACT_INPUT',
    amount: amountWei.toString(),
    tokenIn, tokenOut,
    tokenInChainId: chainId, tokenOutChainId: chainId,
    swapper,
    slippageTolerance: 0.5,
    routingPreference: 'BEST_PRICE',
  });
}

export function buildSwap(quoteResponse) {
  // Per docs: pass the quote object back to /swap to get unsigned calldata.
  return post('/swap', { quote: quoteResponse.quote });
}
