// Price sampler: appends one WETH/USDC pool sample per interval so the
// EMA(15)/EMA(90) signal gets real history. Read-only; no wallet, no funds.
// Usage: SAMPLE_SECONDS=60 SAMPLE_COUNT=90 node src/sampler.mjs
import fs from 'node:fs';
import { readPoolPrice } from './price.mjs';
import { logDir } from './paths.mjs';
import path from 'node:path';

fs.mkdirSync(logDir(), { recursive: true });
const historyPath = path.join(logDir(), 'price-history.json');
const intervalMs = Number(process.env.SAMPLE_SECONDS || '60') * 1000;
const count = Number(process.env.SAMPLE_COUNT || '90');

function load() {
  try { return JSON.parse(fs.readFileSync(historyPath, 'utf8')); } catch { return []; }
}

for (let i = 0; i < count; i++) {
  const history = load();
  try {
    const price = await readPoolPrice();
    if (history.at(-1)?.block === price.block) {
      console.log(`sample ${i + 1}/${count}: block ${price.block} already recorded, skipping`);
    } else {
      history.push({ at: new Date().toISOString(), block: price.block, usdcPerWeth: price.usdcPerWeth });
      fs.writeFileSync(historyPath, JSON.stringify(history.slice(-500), null, 2));
      console.log(`sample ${i + 1}/${count}: block ${price.block} price ${price.usdcPerWeth.toFixed(2)} USDC/WETH (${history.length} total)`);
    }
  } catch (err) {
    console.log(`sample ${i + 1}/${count}: RPC error ${String(err?.message ?? err).slice(0, 200)}`);
  }
  if (i < count - 1) await new Promise(r => setTimeout(r, intervalMs));
}
