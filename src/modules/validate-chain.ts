import { general } from '../configs/general';
import { Chainfile } from '../models/chainfile';
import { parse } from './codec';

export class VersionError extends Error {}

export function record(value: any) {
  return value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype;
}

function checkVersion(version: string) {
  // Support earlier Chainson alpha patch releases, never silently downgrade newer files.
  const match = typeof version === 'string' && /^0\.0\.(0|[1-9]\d*)-a$/.exec(version);
  if (version !== general.version && (!match || Number(match[1]) > parseInt(general.version.split('.')[2], 10))) {
    throw new VersionError('Unsupported chainfile version: ' + version);
  }
}

function timestamp(value: any) {
  return typeof value === 'string' && Number.isFinite(Date.parse(value)) ? new Date(value) : undefined;
}

export function inspect(text: string) {
  // Validate the envelope before interpreting payloads from a future release.
  const envelope = JSON.parse(text);
  if (!record(envelope)) throw new Error('Invalid chainfile');
  if (envelope.version !== undefined) checkVersion(envelope.version);
  if (envelope.encoding !== undefined && envelope.encoding !== 'maps-v1')
    throw new VersionError('Unknown chainfile encoding');
  const raw = parse(text, envelope);
  if (!record(raw)) throw new Error('Invalid chainfile');
  if (!record(raw.chain)) throw new Error('Invalid chain data');
  if (
    raw.history !== undefined &&
    (!Array.isArray(raw.history) || !raw.history.every((item: any) => typeof item === 'string'))
  ) {
    throw new Error('Invalid undo history');
  }
  const created = timestamp(raw.createdAt);
  const updated = timestamp(raw.updatedAt);
  const data: Chainfile = {
    ...raw,
    version: raw.version || general.version,
    createdAt: created || updated || new Date(),
    updatedAt: updated || created || new Date(),
    chain: new Map(Object.entries(raw.chain)),
  };
  return { data, repaired: !created || !updated || !raw.version };
}
