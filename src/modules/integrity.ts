import { createHash, hash } from 'node:crypto';

export class IntegrityError extends Error {
  readonly code = 'CHAINSON_INTEGRITY';
}

export function checksum(text: string) {
  // Use the one-shot API for complete records, retaining the same digest on older runtimes.
  const digest =
    typeof hash === 'function' ? hash('sha256', text, 'hex') : createHash('sha256').update(text).digest('hex');
  return 'sha256:' + digest;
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
