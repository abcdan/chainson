import { seal } from './integrity';
import { general } from '../configs/general';

export function createChainfile(includeSuccess = true): string {
  const now = new Date();
  return seal(
    JSON.stringify({
      version: general.version,
      createdAt: now,
      updatedAt: now,
      chain: includeSuccess ? { chainsuccess: true } : {},
    }),
  );
}
