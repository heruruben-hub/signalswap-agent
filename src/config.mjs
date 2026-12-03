// SignalSwap agent config — testnet only. No mainnet funds are ever touched.
export const UNICHAIN_SEPOLIA = {
  id: 1301,
  name: 'Unichain Sepolia',
  rpc: process.env.UNICHAIN_SEPOLIA_RPC || 'https://unichain-sepolia-rpc.publicnode.com',
  explorer: 'https://sepolia.uniscan.xyz',
  // Official addresses: developers.uniswap.org/docs/unichain/technical-information/contract-addresses
  // and .../trading/swapping-api/supported-chains (Universal Router 2.1.2)
  universalRouter: '0xDf38F24fE153761634Be942F9d859f3DBA857E95',
  swapRouter02: '0xd1aae39293221b77b0c71fbd6dcb7ea29bb5b166',
  permit2: '0x000000000022D473030F116dDEE9F6B43aC78BA3',
  poolManager: '0x00b036b58a818b1bc34d502d3fe730db729e62ac',
  v3Factory: '0x1f98431c8ad98523631ae4a59f267346ea31f984',
  weth: '0x4200000000000000000000000000000000000006',
  usdc: '0x31d0220469e10c4e71834a79b1f276d740d3768f', // Circle USDC, Unichain Sepolia
};
export const ETHEREUM_SEPOLIA = {
  id: 11155111,
  name: 'Ethereum Sepolia',
  rpc: process.env.SEPOLIA_RPC || 'https://1rpc.io/sepolia',
  universalRouter: '0x7E4f6c5e954Da5c61B3423D81E2277431Ac043f3',
};
export const UNISWAP_API_BASE = 'https://trade-api.gateway.uniswap.org/v1';
export const NATIVE_ETH = '0x0000000000000000000000000000000000000000';
