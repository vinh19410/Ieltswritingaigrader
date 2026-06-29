# Drills Feature — Brainstorm Design Report

## Problem Statement

Current Drills page is a static prototype with 5 hardcoded MCQ questions. No backend, no progress tracking, no connection to grading results. Need to transform into a full adaptive learning system that helps users fix their actual writing weaknesses.

## Agreed Approach

**AI-Generated → Accumulated Bank**: Use the same AI model (Gemini/OpenAI) that grades essays to generate drill exercises based on user's actual errors. Generated content is persisted to MongoDB, building a reusable question bank over time.

## Requirements

### Functional
- AI generates drills per error category detected in grading
- 4 exercise formats: MCQ, Fill-in-the-blank, Error correction, Sentence rewriting
- SM-2 spaced repetition algorithm for review scheduling
- Full gamification: daily streak, XP/levels, badges, leaderboard
- Error-to-Drill auto-linking from grading results
- Category mastery tracking with visual indicators
- Adaptive difficulty (easy → hard based on performance)

### Non-Functional
- Drill generation uses same AI provider as grading (shared prompt infrastructure)
- Generated questions cached in DB to avoid re-generation
- Leaderboard queries must be fast (indexed)
- Offline-friendly: pre-fetch next drill batch

## Architecture

### Data Flow

```
Essay Submit → AI Grading → errors[] extracted
                                ↓
                    Drill Generation Prompt (same AI)
                                ↓
                    Generated exercises saved to MongoDB
                                ↓
                    User opens Drills → fetch by category + SM-2 schedule
                                ↓
                    User answers → update progress + XP + streak
                                ↓
                    SM-2 recalculates next review date
```

### MongoDB Collections

#### `drill_questions`
```json
{
  "_id": ObjectId,
  "category": "Subject-Verb Agreement",
  "type": "mcq" | "fill_blank" | "error_correction" | "rewriting",
  "difficulty": 1-5,
  "question": "...",
  "options": ["..."],           // MCQ only
  "correctAnswer": "..." | 0,  // index for MCQ, string for others
  "explanation": "...",
  "sourceSubmissionId": ObjectId | null,  // which essay triggered generation
  "sourceUserId": ObjectId,
  "isPublic": boolean,          // can other users see this?
  "tags": ["grammar", "articles"],
  "createdAt": Date
}
```

#### `drill_progress`
```json
{
  "_id": ObjectId,
  "userId": ObjectId,
  "questionId": ObjectId,
  "attempts": number,
  "correctCount": number,
  "lastAttemptAt": Date,
  "nextReviewAt": Date,         // SM-2 scheduled
  "easeFactor": 2.5,            // SM-2 ease factor
  "interval": number,           // days until next review
  "repetitions": number,        // SM-2 repetition count
  "mastered": boolean
}
```

#### `drill_user_stats`
```json
{
  "_id": ObjectId,
  "userId": ObjectId,
  "xp": number,
  "level": number,
  "currentStreak": number,
  "longestStreak": number,
  "lastDrillDate": Date,
  "badges": ["first_drill", "streak_7", "master_grammar", ...],
  "categoryMastery": {
    "Subject-Verb Agreement": { "mastered": 12, "total": 20, "percentage": 60 },
    ...
  }
}
```

### API Endpoints

| Method | Path | Purpose |
|--------|------|---------|
| POST | `/drills/generate` | Trigger AI drill generation for given errors |
| GET | `/drills` | Fetch drills (filtered by category, due for review) |
| POST | `/drills/:id/answer` | Submit answer, update progress + XP |
| GET | `/drills/stats` | User stats (XP, level, streak, mastery) |
| GET | `/drills/leaderboard` | Top users by XP |
| GET | `/drills/review-queue` | SM-2 due items for today |

### Exercise Format Specs

**MCQ**: 4 options, 1 correct. Same as current but AI-generated from real errors.

**Fill-in-the-blank**: Sentence with `____`, user types answer. AI validates (exact match or fuzzy).

**Error correction**: Full sentence with 1+ errors highlighted. User identifies and corrects.

**Sentence rewriting**: Given sentence + instruction (e.g., "rewrite in passive voice"). AI evaluates correctness of rewrite.

### SM-2 Algorithm

```
After each review:
- quality = 0-5 (0=complete fail, 5=perfect)
- if quality >= 3: repetitions++, interval grows
- if quality < 3: reset repetitions to 0, interval = 1 day
- easeFactor = max(1.3, EF + (0.1 - (5-q) * (0.08 + (5-q) * 0.02)))
- nextReviewAt = now + interval days
```

### Gamification Rules

| Element | Rule |
|---------|------|
| XP per correct answer | +10 (easy), +20 (medium), +30 (hard) |
| XP bonus streak | +5 per day of streak |
| Level formula | level = floor(sqrt(xp / 100)) |
| Streak | Resets if no drill completed in 24h |
| Badges | Triggered by milestones (see below) |

**Badge Examples:**
- `first_drill` — Complete first drill
- `streak_7` — 7-day streak
- `streak_30` — 30-day streak
- `master_{category}` — 80%+ mastery in a category
- `perfect_session` — 10 correct in a row
- `level_10` — Reach level 10

### AI Prompt Strategy

After grading, extract error categories → build prompt:

```
Given these IELTS writing errors from a student's essay:
- Category: {category}
- Examples: {error examples with corrections}

Generate 5 practice exercises (mix of types: MCQ, fill-blank, error-correction, rewriting).
Each exercise must:
1. Target the same error pattern
2. Use IELTS-appropriate academic vocabulary
3. Include clear explanation for the correct answer
4. Difficulty: {1-5 based on user's current mastery}

Output JSON format: [{ type, question, options?, correctAnswer, explanation, difficulty }]
```

## Implementation Phases

### Phase 1: Core Infrastructure (3-4 days)
- MongoDB collections + indexes
- NestJS drill module (controller, service)
- AI drill generation prompt + integration
- Basic GET/POST endpoints

### Phase 2: Frontend Drill UI (2-3 days)
- Refactor DrillExercises component to fetch from API
- Support all 4 exercise types with proper UI
- Connect grading results → drill categories
- Answer submission + instant feedback

### Phase 3: SM-2 + Progress (2-3 days)
- SM-2 algorithm implementation
- Review queue endpoint
- Progress tracking per question
- Category mastery calculation
- Adaptive difficulty selection

### Phase 4: Gamification (3-4 days)
- XP/Level system
- Daily streak tracking
- Badge system + unlock logic
- Leaderboard (global + friends)
- UI: streak counter, XP bar, badge showcase, leaderboard page

### Phase 5: Polish + Edge Cases (2 days)
- Offline pre-fetch
- Rate limiting drill generation
- Question quality review flow
- Analytics dashboard for drill effectiveness

**Total estimate: ~2 weeks**

## Risks

| Risk | Mitigation |
|------|-----------|
| AI generates low-quality questions | Validate JSON schema, add quality score field, allow user flagging |
| Token cost for generation | Batch generate (5-10 per call), cache aggressively, reuse across users |
| SM-2 cold start (no data) | Default to random selection until 5+ attempts per category |
| Leaderboard gaming | Cap daily XP, require minimum accuracy for XP |
| Sentence rewriting evaluation | Use AI to evaluate (costs tokens) or simplify to keyword matching |

## Success Metrics

- Drill completion rate > 60%
- Average streak > 3 days
- Users who drill show band improvement vs. those who don't
- Question bank grows to 500+ within first month of usage
- < 5% of generated questions flagged as low quality

## Touchpoints (Existing Files)

- `apps/web/src/app/components/DrillExercises.tsx` — refactor completely
- `apps/web/src/routes/_app/drills.tsx` — add data fetching
- `apps/web/src/app/components/GradingResults.tsx` — wire "View Drills" button
- `apps/web/src/app/components/ErrorTracking.tsx` — wire "Start Drill" link
- `apps/api/src/grading/grading.service.ts` — trigger drill generation post-grade
- New: `apps/api/src/drills/` module (controller, service, schemas)

## Unresolved Questions

1. Should generated drills be shared across users (public bank) or kept private per user?
2. For sentence rewriting evaluation — accept AI-based scoring (costs tokens) or use simpler heuristics?
3. Leaderboard scope — global or per target band group?
