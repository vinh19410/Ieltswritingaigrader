import { writeFileSync } from 'node:fs';
import { crawlYoupass, youpassTask2Config } from './crawl-youpass';

export async function crawlYoupassTask2(output: string): Promise<void> {
  const records = await crawlYoupass(youpassTask2Config);
  const payload = { records };

  writeFileSync(output, JSON.stringify(payload, null, 2), 'utf-8');
  console.log(`Done. Wrote ${records.length} records to ${output}`);
}
