import { DEMO_META, buildDemoSnapshot } from '../demo';
import { describeSource } from '../sources';
import type { ProviderResult, PulseProvider } from './types';

/** Built-in synthetic seven-day dataset. Never contacts the network. */
export const demoProvider: PulseProvider = {
  id: 'demo',
  label: 'Demo data',
  description: 'Built-in synthetic seven-day snapshot with fixture topology, deployments and incidents.',
  async load(): Promise<ProviderResult> {
    const snapshot = buildDemoSnapshot();
    return {
      ok: true,
      payload: {
        snapshot,
        meta: DEMO_META,
        source: describeSource({ mode: 'demo', snapshot }),
      },
    };
  },
};
