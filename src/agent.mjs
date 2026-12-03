// SignalSwap agent — one decision cycle:
// read onchain price -> EMA signal -> (optional) Uniswap API quote -> log decision with reason.
// Execution is OFF unless EXECUTE=1 AND UNISWAP_API_KEY is set AND the wallet is funded (testnet).
import fs from 'node:fs';
import { parseEther } from 'viem';
import { readPoolPrice } from './price.mjs';
import { evaluateSignal } from './signal.mjs';
import { getQuote } from './uniswap.mjs';
import { UNICHAIN_SEPOLIA as U, NATIVE_ETH } from './config.mjs';

const wallet = JSON.parse(fs.readFileSync(new URL('../../wallet.json', import.meta.url), 'utf8'));
const historyPath = new URL('../../logs/price-history.json', import.meta.url);
let history = [];
try { history = JSON.parse(fs.readFileSync(historyPath, 'utf8')); } catch {}
const price = await readPoolPrice();
history.push({ at: new Date().toISOString(), block: price.block, usdcPerWeth: price.usdcPerWeth });
fs.writeFileSync(historyPath, JSON.stringify(history, null, 2));
const signal = evaluateSignal(history.map(h => h.usdcPerWeth));
const decision = { at: new Date().toISOString(), agent: wallet.address, chain: 'Unichain Sepolia (1301)',
  price, samples: history.length, signal, quote: null, executed: false };
if (signal.action !== 'HOLD' || process.env.FORCE_QUOTE === '1') {
  const q = await getQuote({ tokenIn: NATIVE_ETH, tokenOut: U.usdc, chainId: U.id,
    amountWei: parseEther(process.env.TRADE_ETH || '0.001'), swapper: wallet.address });
  decision.quote = { status: q.status, body: JSON.stringify(q.json).slice(0, 600) };
}
console.log(JSON.stringify(decision, null, 2));
fs.appendFileSync(new URL('../../logs/decisions.jsonl', import.meta.url), JSON.stringify(decision) + '\n');
