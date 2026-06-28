---
phase: 3
title: "Execute and Monitor"
status: pending
effort: "1h"
priority: P2
dependencies: [2]
---

# Phase 3: Execute and Monitor

## Overview

Run the seed script, monitor progress, handle failures, and verify the final cache state.

## Implementation Steps

1. **Pre-flight checks:**
   - Verify MONGODB_URI and OPENAI_API_KEY are set
   - Confirm gpt-4o-mini access: send 1 test request
   - Check vocabulary_cache collection exists and has unique index on `{ word, direction }`

2. **Create unique index (if not exists):**
   ```ts
   await collection.createIndex({ word: 1, direction: 1 }, { unique: true });
   ```

3. **Execute:**
   ```bash
   cd apps/api && pnpm seed:vocabulary
   ```

4. **Monitor during execution:**
   - Watch terminal output for error rate
   - If fail rate > 5%: stop and investigate prompt/validation issues
   - Expected runtime: ~15-25 minutes at 50 concurrency

5. **Post-execution validation:**
   ```js
   // Check total documents
   db.vocabulary_cache.countDocuments({ direction: 'en-vi' })
   // Expected: ~4900-5000

   // Check for missing fields
   db.vocabulary_cache.find({ ipa: { $exists: false } }).count()
   // Expected: 0

   // Sample spot-check
   db.vocabulary_cache.findOne({ word: 'environment' })
   ```

6. **Retry failures:**
   - Review `seed-progress.json` for failed words
   - Optionally re-run script (it will skip completed, retry failed)

7. **Cleanup:**
   - Delete `seed-progress.json` after successful completion
   - Keep `ielts-word-list.json` as reference

## Success Criteria

- [ ] vocabulary_cache has 4800+ documents with direction 'en-vi'
- [ ] All documents pass vocabularyResultSchema validation
- [ ] Failure rate < 2% (< 100 words failed)
- [ ] No documents with missing/null fields
- [ ] Spot-check 10 random entries for quality (correct IPA, relevant examples, proper Vietnamese)

## Risk Assessment

- Risk: OpenAI outage during batch → mitigation: resume capability, retry next day
- Risk: Poor quality on some obscure words → mitigation: acceptable, users can trigger re-lookup later
- Risk: Cost overrun → mitigation: script logs token usage, can stop early if needed (~$0.66 total budget)
