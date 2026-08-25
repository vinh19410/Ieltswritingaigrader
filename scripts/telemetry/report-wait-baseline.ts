import { main } from '../../apps/api/src/telemetry/report-wait-baseline';

main()
  .then((code) => process.exit(code))
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
