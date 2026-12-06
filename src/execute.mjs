// Execute one swap through the Uniswap Trading API on Unichain Sepolia testnet.
// Flow (official integration guide, read 4 Dec 2026):
//   check_approval -> (approval tx if needed) -> quote -> sign Permit2 if
//   permitData present -> /swap -> validate tx -> simulate -> broadcast -> receipt.
// Guards: testnet chain allowlist only, API key required, balance must cover
// amount + gas reserve, hard per-trade cap, non-CLASSIC routing aborts.
// This module never touches mainnet and never runs without an explicit caller.
import { createPublicClient, createWalletClient, http, formatEther } from 'viem';
import { unichainSepolia } from 'viem/chains';
import { UNICHAIN_SEPOLIA as U, NATIVE_ETH } from './config.mjs';
import { checkApproval, getQuote, buildSwap } from './uniswap.mjs';

const TESTNET_CHAIN_IDS = new Set([1301, 84532, 11155111]); // Unichain/Base/Ethereum Sepolia
const MAX_TRADE_WEI = 5_000_000_000_000_000n; // 0.005 ETH hard cap per trade (testnet demo)
const GAS_RESERVE_WEI = 200_000_000_000_000n; // keep 0.0002 ETH for gas (Unichain Sepolia gas is tiny; faucet drip is 0.001)

function toTxRequest(tx, account) {
  // Validate the API-built transaction before signing (official guide rules:
  // data non-empty, never modify calldata, chain/from must match the agent).
  if (!tx || typeof tx !== 'object') throw new Error('missing transaction object');
  if (!tx.data || tx.data === '0x') throw new Error('invalid tx: empty data field');
  if (Number(tx.chainId) !== U.id) throw new Error(`invalid tx: chainId ${tx.chainId} != ${U.id}`);
  if (tx.from && tx.from.toLowerCase() !== account.address.toLowerCase()) {
    throw new Error('invalid tx: from does not match agent wallet');
  }
  return {
    to: tx.to,
    data: tx.data,
    value: BigInt(tx.value ?? '0'),
    ...(tx.gasLimit ? { gas: BigInt(tx.gasLimit) } : {}),
    ...(tx.maxFeePerGas ? { maxFeePerGas: BigInt(tx.maxFeePerGas) } : {}),
    ...(tx.maxPriorityFeePerGas ? { maxPriorityFeePerGas: BigInt(tx.maxPriorityFeePerGas) } : {}),
  };
}

export async function executeSwapViaApi({ account, tokenIn, tokenOut, amountWei, slippageTolerance = 0.5 }) {
  if (!TESTNET_CHAIN_IDS.has(U.id)) throw new Error(`refusing non-testnet chain ${U.id}`);
  if (amountWei <= 0n) throw new Error('amount must be positive');
  if (tokenIn === NATIVE_ETH && amountWei > MAX_TRADE_WEI) {
    throw new Error(`amount ${formatEther(amountWei)} ETH exceeds per-trade cap ${formatEther(MAX_TRADE_WEI)} ETH`);
  }
  const transport = http(U.rpc, { timeout: 30000, retryCount: 2 });
  const pub = createPublicClient({ chain: unichainSepolia, transport });
  const wc = createWalletClient({ account, chain: unichainSepolia, transport });

  const balance = await pub.getBalance({ address: account.address });
  const needed = (tokenIn === NATIVE_ETH ? amountWei : 0n) + GAS_RESERVE_WEI;
  if (balance <= needed) {
    throw new Error(`insufficient testnet ETH: balance ${formatEther(balance)}, need > ${formatEther(needed)} (faucet pending?)`);
  }

  const steps = [];
  // 1) Permit2 approval (skipped for native ETH input).
  if (tokenIn !== NATIVE_ETH) {
    const approvalRes = await checkApproval({
      walletAddress: account.address, token: tokenIn, amountWei, chainId: U.id, tokenOut,
    });
    if (!approvalRes.ok) throw new Error(`check_approval failed ${approvalRes.status}: ${JSON.stringify(approvalRes.json).slice(0, 300)}`);
    if (approvalRes.json.approval) {
      const hash = await wc.sendTransaction(toTxRequest(approvalRes.json.approval, account));
      const receipt = await pub.waitForTransactionReceipt({ hash });
      steps.push({ step: 'approval', hash, status: receipt.status });
      if (receipt.status !== 'success') throw new Error(`approval tx reverted: ${hash}`);
    } else {
      steps.push({ step: 'approval', skipped: 'already approved' });
    }
  }

  // 2) Quote.
  const quoteRes = await getQuote({ tokenIn, tokenOut, chainId: U.id, amountWei, swapper: account.address, slippageTolerance });
  if (!quoteRes.ok) throw new Error(`quote failed ${quoteRes.status}: ${JSON.stringify(quoteRes.json).slice(0, 300)}`);
  const { routing, quote, permitData } = quoteRes.json;
  steps.push({ step: 'quote', routing, outputAmount: quote?.output?.amount ?? null });
  if (!['CLASSIC', 'WRAP', 'UNWRAP', 'BRIDGE'].includes(routing)) {
    throw new Error(`routing ${routing} needs /order (UniswapX), not implemented for testnet demo — aborting, nothing sent`);
  }

  // 3) Sign Permit2 typed data if the quote requires it.
  let signature;
  if (permitData) {
    signature = await account.signTypedData({
      domain: permitData.domain,
      types: permitData.types,
      primaryType: 'PermitSingle',
      message: permitData.values,
    });
    steps.push({ step: 'permit2-signed' });
  }

  // 4) Build, validate, simulate, broadcast.
  const swapRes = await buildSwap({ quote, permitData, signature });
  if (!swapRes.ok) throw new Error(`swap build failed ${swapRes.status}: ${JSON.stringify(swapRes.json).slice(0, 300)}`);
  const tx = toTxRequest(swapRes.json.swap, account);
  await pub.call({ account: account.address, ...tx }); // simulation; throws on revert
  steps.push({ step: 'simulated-ok' });
  const hash = await wc.sendTransaction(tx);
  const receipt = await pub.waitForTransactionReceipt({ hash });
  steps.push({ step: 'swap', hash, status: receipt.status, block: receipt.blockNumber.toString() });
  if (receipt.status !== 'success') throw new Error(`swap tx reverted: ${hash}`);
  return { hash, explorer: `${U.explorer}/tx/${hash}`, routing, steps };
}
