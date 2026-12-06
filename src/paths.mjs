// Resolve local state files. Defaults keep secrets out of the repo:
// wallet.json and logs/ live in the repo root locally (both gitignored),
// with a legacy fallback to the parent workspace layout used during the build.
// Override with AGENT_WALLET_PATH / AGENT_LOG_DIR.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function walletPath() {
  if (process.env.AGENT_WALLET_PATH) return process.env.AGENT_WALLET_PATH;
  const inRepo = path.join(repoRoot, 'wallet.json');
  if (fs.existsSync(inRepo)) return inRepo;
  return path.resolve(repoRoot, '..', 'wallet.json'); // legacy build layout
}

export function logDir() {
  if (process.env.AGENT_LOG_DIR) return process.env.AGENT_LOG_DIR;
  const legacy = path.resolve(repoRoot, '..', 'logs');
  if (fs.existsSync(legacy)) return legacy;
  return path.join(repoRoot, 'logs');
}

export function loadWallet() {
  return JSON.parse(fs.readFileSync(walletPath(), 'utf8'));
}
