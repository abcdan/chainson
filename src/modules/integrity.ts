import { createHash } from 'node:crypto';

export class IntegrityError extends Error {
  readonly code = 'CHAINSON_INTEGRITY';
}

function checksum(text: string) {
  return 'sha256:' + createHash('sha256').update(text).digest('hex');
}

// The codec emits compact JSON. Hash the encoded values, including Map tags and undo history.
export function seal(text: string) {
  return text.slice(0, -1) + ',"checksum":"' + checksum(text) + '"}';
}

export function checkIntegrity(envelope: Record<string, unknown>) {
  const { checksum: stored, ...payload } = envelope;
  if (
    stored === undefined &&
    (payload.version === undefined || payload.version === '1.0.0' || String(payload.version).startsWith('0.0.'))
  )
    return false;
  if (stored !== checksum(JSON.stringify(payload))) throw new IntegrityError('Chainfile checksum missing or incorrect');
  return true;
}
