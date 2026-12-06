// SignalSwap agent — one decision cycle:
// read onchain price -> EMA signal -> plan trade from actual balances ->
// quote (and execute only if EXECUTE=1 + API key + funded testnet wallet) ->
// log decision with its reason. Testnet only (Unichain Sepolia, chain 1301).
import fs from 'node:fs';
import { createPublicClient, http, parseEther, formatEther, erc20Abi } from 'viem';
import { unichainSepolia } from 'viem/chains';
import { privateKeyToAccount } from 'viem/accounts';
import { readPoolPrice } from './price.mjs';
import { evaluateSignal } from './signal.mjs';
import { getQuote } from './uniswap.mjs';
import { executeSwapViaApi } from './execute.mjs';
import { UNICHAIN_SEPOLIA as U, NATIVE_ETH } from './config.mjs';
import { loadWallet, logDir } from './paths.mjs';
import path from 'node:path';

const wallet = loadWallet();
const account = privateKeyToAccount(wallet.privateKey);
fs.mkdirSync(logDir(), { recursive: true });
const historyPath = path.join(logDir(), 'price-history.json');
let history = [];
try { history = JSON.parse(fs.readFileSync(historyPath, 'utf8')); } catch {}

const price = await readPoolPrice();
if (history.at(-1)?.block !== price.block) {
  history.push({ at: new Date().toISOString(), block: price.block, usdcPerWeth: price.usdcPerWeth });
  fs.writeFileSync(historyPath, JSON.stringify(history.slice(-500), null, 2));
}
const signal = evaluateSignal(history.map(h => h.usdcPerWeth));

const pub = createPublicClient({ chain: unichainSepolia, transport: http(U.rpc, { timeout: 30000, retryCount: 2 }) });
const [ethWei, usdcUnits] = await Promise.all([
  pub.getBalance({ address: account.address }),
  pub.readContract({ address: U.usdc, abi: erc20Abi, functionName: 'balanceOf', args: [account.address] }),
]);

// Plan from position, not just signal: SELL_TO_STABLE spends ETH, BUY_RISK
// spends USDC. Caps keep the demo trade tiny; gas reserve is never spent.
const GAS_RESERVE = parseEther(process.env.GAS_RESERVE_ETH || '0.0002');
const TRADE_ETH = parseEther(process.env.TRADE_ETH || '0.001');
const TRADE_USDC = BigInt(process.env.TRADE_USDC_UNITS || '30000000'); // 30 USDC (6dp)
function planTrade() {
  if (signal.action === 'SELL_TO_STABLE' || process.env.FORCE_QUOTE === '1') {
    const spendable = ethWei > GAS_RESERVE ? ethWei - GAS_RESERVE : 0n;
    const amountWei = TRADE_ETH < spendable ? TRADE_ETH : spendable;
    if (amountWei <= 0n) return { action: 'HOLD', reason: 'no spendable testnet ETH above gas reserve (faucet pending)' };
    return { action: 'SELL_TO_STABLE', tokenIn: NATIVE_ETH, tokenOut: U.usdc, amountWei,
      reason: process.env.FORCE_QUOTE === '1' && signal.action === 'HOLD' ? 'forced demo quote' : signal.reason };
  }
  if (signal.action === 'BUY_RISK') {
    const amountWei = TRADE_USDC < usdcUnits ? TRADE_USDC : usdcUnits;
    if (amountWei <= 0n) return { action: 'HOLD', reason: 'BUY_RISK signal but agent holds no USDC yet' };
    return { action: 'BUY_RISK', tokenIn: U.usdc, tokenOut: NATIVE_ETH, amountWei, reason: signal.reason };
  }
  return { action: 'HOLD', reason: signal.reason };
}
const plan = planTrade();

const decision = {
  at: new Date().toISOString(), agent: account.address, chain: 'Unichain Sepolia (1301)',
  price, samples: history.length, signal,
  balances: { eth: formatEther(ethWei), usdcUnits: usdcUnits.toString() },
  plan: { action: plan.action, reason: plan.reason,
    ...(plan.tokenIn ? { tokenIn: plan.tokenIn, tokenOut: plan.tokenOut, amount: plan.amountWei.toString() } : {}) },
  quote: null, executed: false, execution: null,
};

if (plan.tokenIn) {
  if (process.env.EXECUTE === '1') {
    try {
      const result = await executeSwapViaApi({ account, tokenIn: plan.tokenIn, tokenOut: plan.tokenOut, amountWei: plan.amountWei });
      decision.executed = true;
      decision.execution = result;
    } catch (err) {
      decision.execution = { error: String(err?.message ?? err) };
    }
  } else {
    const q = await getQuote({ tokenIn: plan.tokenIn, tokenOut: plan.tokenOut, chainId: U.id,
      amountWei: plan.amountWei, swapper: account.address });
    decision.quote = { status: q.status, routing: q.json?.routing ?? null,
      body: JSON.stringify(q.json).slice(0, 600) };
  }
}
console.log(JSON.stringify(decision, null, 2));
fs.appendFileSync(path.join(logDir(), 'decisions.jsonl'), JSON.stringify(decision) + '\n');
