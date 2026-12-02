import { parseArgs } from 'node:util';
import { GazetteService } from './gazette-service.ts';

const flags = parseArgs({
  options: {
    demo: { type: 'boolean' },
    publish: { type: 'boolean' },
  },
}).values;

process.umask(0o077);
async function main() {
  const gazette = new GazetteService(process.env, flags);
  await gazette.run();
}

main().catch((error: unknown) => {
  const message =
    error instanceof SyntaxError
      ? 'Invalid JSON from a source or the inference endpoint.'
      : error instanceof Error
        ? error.message
        : String(error);
  console.error(`Gazette failed: ${message}`);
  process.exitCode = 1;
});
