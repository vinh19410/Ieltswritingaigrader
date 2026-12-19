import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ScheduleModule } from '@nestjs/schedule';
import {
  AppModule,
  buildCronModuleImports,
  isCronJobsEnabled,
} from './app.module';
import { SchedulerModule } from './scheduler/scheduler.module';

describe('AppModule cron toggle (ENABLE_CRON_JOBS)', () => {
  it('defaults to disabled unless ENABLE_CRON_JOBS is strictly "true"', () => {
    const disabledCases: Array<Record<string, string | undefined>> = [
      {},
      { ENABLE_CRON_JOBS: undefined },
      { ENABLE_CRON_JOBS: '' },
      { ENABLE_CRON_JOBS: 'false' },
      { ENABLE_CRON_JOBS: '0' },
      { ENABLE_CRON_JOBS: '1' },
      { ENABLE_CRON_JOBS: 'TRUE' },
      { ENABLE_CRON_JOBS: ' true ' },
    ];

    for (const env of disabledCases) {
      assert.equal(isCronJobsEnabled(env), false);
      assert.deepEqual(buildCronModuleImports(env), []);
    }

    assert.equal(isCronJobsEnabled({ ENABLE_CRON_JOBS: 'true' }), true);
  });

  it('loads ScheduleModule.forRoot() and SchedulerModule only when ENABLE_CRON_JOBS === "true"', () => {
    const enabledImports = buildCronModuleImports({ ENABLE_CRON_JOBS: 'true' });
    assert.equal(enabledImports.length, 2);

    const scheduleImport = enabledImports[0] as { module?: unknown };
    assert.equal(scheduleImport.module, ScheduleModule);
    assert.equal(enabledImports[1], SchedulerModule);
  });

  it('omits ScheduleModule and SchedulerModule from AppModule imports by default', () => {
    if (process.env.ENABLE_CRON_JOBS === 'true') return;

    const imports = (Reflect.getMetadata('imports', AppModule) ?? []) as Array<
      unknown | { module?: unknown }
    >;

    const hasScheduler = imports.includes(SchedulerModule);
    const hasSchedule = imports.some(
      (entry) =>
        entry === ScheduleModule ||
        (typeof entry === 'object' &&
          entry !== null &&
          'module' in entry &&
          (entry as { module?: unknown }).module === ScheduleModule),
    );

    assert.equal(hasScheduler, false);
    assert.equal(hasSchedule, false);
  });
});
