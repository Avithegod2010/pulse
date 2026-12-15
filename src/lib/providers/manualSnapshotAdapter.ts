import { parseSnapshot } from '../snapshot';
import { describeSource } from '../sources';
import type { ProviderResult } from './types';

export interface ManualSnapshotOptions {
  fileName?: string | null;
  importedAt?: string | null;
  now?: Date;
}

/**
 * Manual snapshot adapter: validates an imported Pulse JSON snapshot and wraps
 * it as a local data source. Persistence is handled by the caller only after
 * validation succeeds, so an invalid file never overwrites saved data.
 */
export function loadManualSnapshot(raw: unknown, options: ManualSnapshotOptions = {}): ProviderResult {
  const parsed = parseSnapshot(raw);
  if (!parsed.ok || !parsed.snapshot) {
    return {
      ok: false,
      error: {
        code: 'invalid',
        message: 'This file is not a valid Pulse snapshot. Your current data was not changed.',
        details: parsed.errors.map((e) => `${e.path}: ${e.message}`),
      },
    };
  }
  const now = options.now ?? new Date();
  const snapshot = parsed.snapshot;
  return {
    ok: true,
    payload: {
      snapshot,
      meta: null,
      source: describeSource({
        mode: 'snapshot',
        snapshot,
        fileName: options.fileName ?? null,
        importedAt: options.importedAt ?? now.toISOString(),
        now,
      }),
    },
  };
}
