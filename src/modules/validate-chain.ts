import { checkIntegrity } from './integrity';
import { general } from '../configs/general';
import { ChainDocument } from '../models/chainfile';
import { parse } from './codec';

export class VersionError extends Error {}

export function record(value: any) {
  return value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype;
}

function checkVersion(version: string) {
  // The supported alpha range must not depend on the stable package's patch number.
  if (
    typeof version === 'string' &&
    (/^0\.0\.([1-9]|1[0-8])-a$/.test(version) ||
      version === '1.0.0' ||
      version === '1.1.0' ||
      version === '1.2.0' ||
      version === general.version)
  )
    return;
  throw new VersionError('Unsupported chainfile version: ' + version);
}

function timestamp(value: any) {
  return typeof value === 'string' && Number.isFinite(Date.parse(value)) ? new Date(value) : undefined;
}

export function inspect(text: string, legacy = false) {
  const { data, ...checks } = inspectDocument(text, legacy);
  return { ...checks, data: { ...data, chain: new Map(Object.entries(data.chain)) } };
}

export function inspectDocument(text: string, legacy = false) {
  // Validate the envelope before interpreting payloads from a future release.
  const envelope = JSON.parse(text);
  if (!record(envelope)) throw new Error('Invalid chainfile');
  if (envelope.version !== undefined) checkVersion(envelope.version);
  if (envelope.encoding !== undefined && envelope.encoding !== 'maps-v1')
    throw new VersionError('Unknown chainfile encoding');
  if (legacy && (!envelope.version || !/^(0|1)\./.test(envelope.version)))
    throw new VersionError('Expected a versioned Chainson 0.x or 1.x JSON file');
  const verified = checkIntegrity(envelope);
  if (envelope.paths !== undefined && typeof envelope.paths !== 'boolean') throw new Error('Invalid paths setting');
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
  if (legacy && !verified && !created && !updated && !raw.encoding && raw.chain.chainsuccess !== true)
    throw new Error('Missing Chainson metadata. Check the original JSON before upgrading.');
  const data: ChainDocument = {
    ...raw,
    // Decide the legacy mode before repair can add an encoding marker.
    paths: raw.paths ?? (/^0\.0\.([1-9]|1[0-3])-a$/.test(raw.version) ? raw.encoding === 'maps-v1' : undefined),
    version: raw.version || general.version,
    createdAt: created || updated || new Date(),
    updatedAt: updated || created || new Date(),
    chain: raw.chain,
  };
  return { data, verified, repaired: !created || !updated || !raw.version };
}
