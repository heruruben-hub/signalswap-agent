// Fallback execution path (no Uniswap API key needed): wrap ETH -> WETH, approve,
// SwapRouter02 exactInputSingle WETH->USDC on Unichain Sepolia.
// The primary path remains the Uniswap API (prize track); this proves onchain
// execution while the API key is pending. Testnet only. Refuses to run unfunded.
import fs from 'node:fs';
import { createPublicClient, createWalletClient, http, parseEther, formatEther, erc20Abi } from 'viem';
import { unichainSepolia } from 'viem/chains';
import { privateKeyToAccount } from 'viem/accounts';
import { UNICHAIN_SEPOLIA as U } from './config.mjs';

const wallet = JSON.parse(fs.readFileSync(new URL('../../wallet.json', import.meta.url), 'utf8'));
const account = privateKeyToAccount(wallet.privateKey);
const transport = http(U.rpc, { timeout: 30000, retryCount: 2 });
const pub = createPublicClient({ chain: unichainSepolia, transport });
const wc = createWalletClient({ account, chain: unichainSepolia, transport });
const amount = parseEther(process.env.TRADE_ETH || '0.001');
const balance = await pub.getBalance({ address: account.address });
console.log(`agent ${account.address} balance ${formatEther(balance)} ETH, swap amount ${formatEther(amount)} ETH`);
if (balance <= amount) { console.log('INSUFFICIENT: faucet funding still pending, nothing sent.'); process.exit(2); }
const wethAbi = [...erc20Abi, { type: 'function', name: 'deposit', stateMutability: 'payable', inputs: [], outputs: [] }];
let hash = await wc.writeContract({ address: U.weth, abi: wethAbi, functionName: 'deposit', value: amount });
console.log('wrap tx', hash); await pub.waitForTransactionReceipt({ hash });
hash = await wc.writeContract({ address: U.weth, abi: erc20Abi, functionName: 'approve', args: [U.swapRouter02, amount] });
console.log('approve tx', hash); await pub.waitForTransactionReceipt({ hash });
const routerAbi = [{ type: 'function', name: 'exactInputSingle', stateMutability: 'payable',
  inputs: [{ type: 'tuple', components: [
    { name: 'tokenIn', type: 'address' }, { name: 'tokenOut', type: 'address' },
    { name: 'fee', type: 'uint24' }, { name: 'recipient', type: 'address' },
    { name: 'amountIn', type: 'uint256' }, { name: 'amountOutMinimum', type: 'uint256' },
    { name: 'sqrtPriceLimitX96', type: 'uint160' }]}],
  outputs: [{ type: 'uint256' }] }];
const usdcBefore = await pub.readContract({ address: U.usdc, abi: erc20Abi, functionName: 'balanceOf', args: [account.address] });
hash = await wc.writeContract({ address: U.swapRouter02, abi: routerAbi, functionName: 'exactInputSingle',
  args: [{ tokenIn: U.weth, tokenOut: U.usdc, fee: 500, recipient: account.address, amountIn: amount, amountOutMinimum: 0n, sqrtPriceLimitX96: 0n }] });
console.log('swap tx', hash);
const receipt = await pub.waitForTransactionReceipt({ hash });
const usdcAfter = await pub.readContract({ address: U.usdc, abi: erc20Abi, functionName: 'balanceOf', args: [account.address] });
console.log(JSON.stringify({ status: receipt.status, block: receipt.blockNumber.toString(),
  usdcBefore: usdcBefore.toString(), usdcAfter: usdcAfter.toString(),
  explorer: `${U.explorer}/tx/${hash}` }, null, 2));
