import type { Db, Filter, UpdateFilter } from 'mongodb';
import type { SampleEssayFrameworkConfigDoc } from './sample-essay-types';

export const SAMPLE_ESSAY_FRAMEWORK_CONFIG_COLLECTION = 'sample_essay_framework_config';

export async function activateSampleEssayFramework(db: Db, version: string): Promise<boolean> {
  const collection = db.collection<SampleEssayFrameworkConfigDoc>(SAMPLE_ESSAY_FRAMEWORK_CONFIG_COLLECTION);
  const current = await collection.findOne({ _id: 'active' });
  if (current?.activeVersion === version) return false;

  const result = await collection.updateOne(
    current ? activeConfigFilter(current) : { _id: 'active', activeVersion: { $exists: false } },
    {
      $set: {
        activeVersion: version,
        ...(current?.activeVersion ? { previousVersion: current.activeVersion } : {}),
        updatedAt: new Date(),
      },
      ...(!current?.activeVersion ? { $unset: { previousVersion: 1 } } : {}),
    },
    { upsert: !current },
  );
  if (result.matchedCount !== 1 && result.upsertedCount !== 1) {
    throw new Error('Sample essay framework activation conflict');
  }
  return true;
}

export async function rollbackSampleEssayFramework(db: Db): Promise<string | null> {
  const collection = db.collection<SampleEssayFrameworkConfigDoc>(SAMPLE_ESSAY_FRAMEWORK_CONFIG_COLLECTION);
  const current = await collection.findOne({ _id: 'active' });
  if (!current) return null;

  const nextVersion = current.previousVersion;
  const update: UpdateFilter<SampleEssayFrameworkConfigDoc> = nextVersion
    ? { $set: { activeVersion: nextVersion, previousVersion: current.activeVersion, updatedAt: new Date() } }
    : {
        $set: { updatedAt: new Date() },
        $unset: { activeVersion: 1, previousVersion: 1 },
      };
  const result = await collection.updateOne(activeConfigFilter(current), update);
  if (result.matchedCount !== 1) throw new Error('Sample essay framework rollback conflict');
  return nextVersion ?? null;
}

function activeConfigFilter(current: SampleEssayFrameworkConfigDoc): Filter<SampleEssayFrameworkConfigDoc> {
  return current.activeVersion
    ? { _id: 'active', activeVersion: current.activeVersion }
    : { _id: 'active', activeVersion: { $exists: false } };
}
