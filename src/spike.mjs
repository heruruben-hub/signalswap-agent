// Day-1 spike (3 Dec 2026): verify testnet plumbing end to end, read-only except
// the Uniswap API quote attempt. Prints a JSON report; exits non-zero only on RPC failure.
import { createPublicClient, http, formatEther, parseEther, erc20Abi } from 'viem';
import { unichainSepolia, sepolia } from 'viem/chains';
import { UNICHAIN_SEPOLIA as U, ETHEREUM_SEPOLIA as S, NATIVE_ETH } from './config.mjs';
import { getQuote } from './uniswap.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { loadWallet, logDir } from './paths.mjs';

const wallet = loadWallet();
const report = { at: new Date().toISOString(), agentWallet: wallet.address, checks: {} };

const uni = createPublicClient({ chain: unichainSepolia, transport: http(U.rpc, { timeout: 30000, retryCount: 2 }) });
const sep = createPublicClient({ chain: sepolia, transport: http(S.rpc, { timeout: 30000, retryCount: 2 }) });

report.checks.unichainSepolia = {
  chainId: await uni.getChainId(),
  block: (await uni.getBlockNumber()).toString(),
  agentBalanceEth: formatEther(await uni.getBalance({ address: wallet.address })),
};
for (const [name, addr] of Object.entries({
  universalRouter: U.universalRouter, swapRouter02: U.swapRouter02,
  permit2: U.permit2, poolManager: U.poolManager, weth: U.weth, usdc: U.usdc,
})) {
  const code = await uni.getCode({ address: addr });
  report.checks.unichainSepolia[name] = { address: addr, hasCode: !!code && code !== '0x', codeBytes: code ? (code.length - 2) / 2 : 0 };
}
for (const [name, addr] of [['weth', U.weth], ['usdc', U.usdc]]) {
  const [symbol, decimals] = await Promise.all([
    uni.readContract({ address: addr, abi: erc20Abi, functionName: 'symbol' }),
    uni.readContract({ address: addr, abi: erc20Abi, functionName: 'decimals' }),
  ]);
  report.checks.unichainSepolia[name].symbol = symbol;
  report.checks.unichainSepolia[name].decimals = decimals;
}
// v3 pool existence WETH/USDC at common fee tiers
const factoryAbi = [{ type: 'function', name: 'getPool', stateMutability: 'view',
  inputs: [{ type: 'address' }, { type: 'address' }, { type: 'uint24' }], outputs: [{ type: 'address' }] }];
report.checks.v3Pools = {};
for (const fee of [100, 500, 3000, 10000]) {
  const pool = await uni.readContract({ address: U.v3Factory, abi: factoryAbi, functionName: 'getPool', args: [U.weth, U.usdc, fee] });
  report.checks.v3Pools[`fee${fee}`] = pool;
}
// ENS on Ethereum Sepolia (identity layer read check)
report.checks.ensSepolia = { chainId: await sep.getChainId() };
try { report.checks.ensSepolia['vitalik.eth'] = await sep.getEnsAddress({ name: 'vitalik.eth' }); }
catch (e) { report.checks.ensSepolia['vitalik.eth'] = `error: ${e.shortMessage || e.message}`; }
try { report.checks.ensSepolia.agentReverseName = await sep.getEnsName({ address: wallet.address }); }
catch (e) { report.checks.ensSepolia.agentReverseName = `error: ${e.shortMessage || e.message}`; }
report.checks.ethereumSepoliaBalanceEth = formatEther(await sep.getBalance({ address: wallet.address }));
// Uniswap API quote attempt: 0.001 ETH -> USDC on Unichain Sepolia
report.checks.uniswapApiQuote = { hasApiKey: !!process.env.UNISWAP_API_KEY };
try {
  const q = await getQuote({ tokenIn: NATIVE_ETH, tokenOut: U.usdc, chainId: U.id, amountWei: parseEther('0.001'), swapper: wallet.address });
  report.checks.uniswapApiQuote.status = q.status;
  report.checks.uniswapApiQuote.body = JSON.stringify(q.json).slice(0, 800);
} catch (e) { report.checks.uniswapApiQuote.error = e.message; }

console.log(JSON.stringify(report, null, 2));
fs.mkdirSync(logDir(), { recursive: true });
fs.writeFileSync(path.join(logDir(), 'spike-2026-12-03.json'), JSON.stringify(report, null, 2));
