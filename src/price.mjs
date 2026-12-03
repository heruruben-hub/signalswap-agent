// Read WETH/USDC spot price from the Uniswap v3 pool on Unichain Sepolia.
import { createPublicClient, http } from 'viem';
import { unichainSepolia } from 'viem/chains';
import { UNICHAIN_SEPOLIA as U } from './config.mjs';

const poolAbi = [
  { type: 'function', name: 'slot0', stateMutability: 'view', inputs: [],
    outputs: [{ type: 'uint160' }, { type: 'int24' }, { type: 'uint16' }, { type: 'uint16' }, { type: 'uint16' }, { type: 'uint8' }, { type: 'bool' }] },
  { type: 'function', name: 'token0', stateMutability: 'view', inputs: [], outputs: [{ type: 'address' }] },
  { type: 'function', name: 'token1', stateMutability: 'view', inputs: [], outputs: [{ type: 'address' }] },
  { type: 'function', name: 'liquidity', stateMutability: 'view', inputs: [], outputs: [{ type: 'uint128' }] },
];
export const WETH_USDC_POOL_FEE500 = '0xBeAD5792bB6C299AB11Eaa425aC3fE11ebA47b3B'; // verified via v3 factory getPool, 3 Dec 2026

export async function readPoolPrice() {
  const client = createPublicClient({ chain: unichainSepolia, transport: http(U.rpc, { timeout: 30000, retryCount: 2 }) });
  const [slot0, token0, liquidity, block] = await Promise.all([
    client.readContract({ address: WETH_USDC_POOL_FEE500, abi: poolAbi, functionName: 'slot0' }),
    client.readContract({ address: WETH_USDC_POOL_FEE500, abi: poolAbi, functionName: 'token0' }),
    client.readContract({ address: WETH_USDC_POOL_FEE500, abi: poolAbi, functionName: 'liquidity' }),
    client.getBlockNumber(),
  ]);
  const sqrtPriceX96 = Number(slot0[0]) / 2 ** 96;
  // price of token1 per token0 in raw units; adjust decimals WETH(18)/USDC(6)
  const raw = sqrtPriceX96 ** 2;
  const wethIsToken0 = token0.toLowerCase() === U.weth.toLowerCase();
  const usdcPerWeth = wethIsToken0 ? raw * 1e12 : (1 / raw) * 1e12;
  return { block: block.toString(), tick: slot0[1], liquidity: liquidity.toString(), token0, usdcPerWeth };
}
