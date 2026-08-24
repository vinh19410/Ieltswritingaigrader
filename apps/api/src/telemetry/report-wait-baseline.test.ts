import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  formatReport,
  leaveStats,
  loadMongoConfig,
  percentile,
  usageText,
} from './report-wait-baseline';
describe('report-wait-baseline helpers', () => {
  it('requires MONGODB_URI and prints usage', () => {
    const missing = loadMongoConfig({});
    assert.deepEqual(missing, { error: usageText });
    assert.match(usageText, /MONGODB_URI=/u);

    const loaded = loadMongoConfig({ MONGODB_URI: 'mongodb://localhost:27017', MONGODB_DB_NAME: 'dev' });
    assert.deepEqual(loaded, { uri: 'mongodb://localhost:27017', dbName: 'dev' });
  });

  it('computes percentiles and a non-NaN leave-rate', () => {
    assert.equal(percentile([], 0.5), null);
    assert.equal(percentile([10, 20, 30, 40, 50], 0.5), 30);
    assert.equal(leaveStats([]).leaveRate, null);
    assert.equal(leaveStats(['grading', 'tab-hidden', 'rewrite']).leaveRate, 2 / 3);

    const markdown = formatReport(
      [{
        type: 'grading',
        count: 0,
        latencyP50: null,
        latencyP90: null,
        completionP50: null,
        completionP90: null,
      }],
      leaveStats([]),
    );
    assert.match(markdown, /n\/a/u);
    assert.doesNotMatch(markdown, /NaN/u);
  });
});
