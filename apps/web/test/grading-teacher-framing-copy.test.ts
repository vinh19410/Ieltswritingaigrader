import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

const viSubmission = readJson('../src/i18n/locales/vi/submission.json')
const enSubmission = readJson('../src/i18n/locales/en/submission.json')
const viCommon = readJson('../src/i18n/locales/vi/common.json')
const enCommon = readJson('../src/i18n/locales/en/common.json')
const viNav = readJson('../src/i18n/locales/vi/nav.json')
const enNav = readJson('../src/i18n/locales/en/nav.json')
const viAuth = readJson('../src/i18n/locales/vi/auth.json')
const enAuth = readJson('../src/i18n/locales/en/auth.json')
const viOnboarding = readJson('../src/i18n/locales/vi/onboarding.json')
const enOnboarding = readJson('../src/i18n/locales/en/onboarding.json')
const indexHtml = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
const readme = readFileSync(new URL('../../../README.md', import.meta.url), 'utf8')

const AI_WORD = /\bAI\b/

describe('teacher-framed grading overlay copy', () => {
  it('sends the essay to the teacher in Vietnamese', () => {
    assert.equal(viSubmission.gradingInProgress, 'Bài viết đang được gửi đến giáo viên')
    assert.match(viSubmission.gradingInProgressHint, /giáo viên/i)
    assert.doesNotMatch(viSubmission.gradingInProgressHint, /tắt màn hình/)
    assert.match(viSubmission.gradingInProgressHint, /30/)
    assert.ok(viSubmission.gradingPhases)
    assert.ok(viSubmission.rewritePhases)
    assert.ok(viSubmission.estimateSeconds)
    assert.ok(viSubmission.gradingPhases.overdue)
    assert.ok(viSubmission.rewritePhases.overdue)
  })

  it('sends the essay to the teacher in English', () => {
    assert.equal(enSubmission.gradingInProgress, 'Your essay is being sent to your teacher')
    assert.match(enSubmission.gradingInProgressHint, /teacher/i)
    assert.doesNotMatch(enSubmission.gradingInProgressHint, /keep this screen open/i)
    assert.match(enSubmission.gradingInProgressHint, /30/)
    assert.ok(enSubmission.gradingPhases)
    assert.ok(enSubmission.rewritePhases)
    assert.ok(enSubmission.estimateSeconds)
    assert.ok(enSubmission.gradingPhases.overdue)
    assert.ok(enSubmission.rewritePhases.overdue)
  })
})

describe('teacher-framed Full Test and custom CTA copy', () => {
  it('unifies the Full Test loading overlay to the single shared teacher hint', () => {
    const fullTestSession = readFileSync(
      new URL('../src/app/components/full-test-session.tsx', import.meta.url),
      'utf8',
    )
    // Full Test reuses the shared overlay instead of its own dual-line markup.
    assert.match(fullTestSession, /GradingInProgressOverlay/)
    assert.doesNotMatch(fullTestSession, /gradingFullTest/)
    // Dead per-task/full-test loading keys are pruned from both locales.
    for (const key of ['gradingTask1', 'gradingTask2', 'gradingFullTest', 'gradingFullTestHint'] as const) {
      assert.equal(viCommon.fullTest.session[key], undefined)
      assert.equal(enCommon.fullTest.session[key], undefined)
    }
  })

  it('frames the custom question grading CTA around the teacher', () => {
    assert.doesNotMatch(viCommon.customQuestion.gradingCta, AI_WORD)
    assert.doesNotMatch(enCommon.customQuestion.gradingCta, AI_WORD)
    assert.match(viCommon.customQuestion.gradingCta, /giáo viên/i)
    assert.match(enCommon.customQuestion.gradingCta, /teacher/i)
  })

  it('removes AI wording from the Full Test no-response description', () => {
    assert.doesNotMatch(viCommon.fullTest.results.noResponseDescription, AI_WORD)
    assert.doesNotMatch(enCommon.fullTest.results.noResponseDescription, AI_WORD)
    assert.match(viCommon.fullTest.results.noResponseDescription, /giáo viên/i)
    assert.match(enCommon.fullTest.results.noResponseDescription, /teacher/i)
  })
})

describe('de-AI marketing surfaces', () => {
  it('removes AI wording from index.html title/meta/og tags', () => {
    assert.doesNotMatch(indexHtml, AI_WORD)
  })

  it('removes AI wording from nav tagline', () => {
    assert.doesNotMatch(viNav.brand.tagline, AI_WORD)
    assert.doesNotMatch(enNav.brand.tagline, AI_WORD)
  })

  it('removes AI wording from auth landing/signup copy', () => {
    assert.doesNotMatch(viAuth.signUp.subtitle, AI_WORD)
    assert.doesNotMatch(enAuth.signUp.subtitle, AI_WORD)
    assert.doesNotMatch(viAuth.landing.headline, AI_WORD)
    assert.doesNotMatch(enAuth.landing.headline, AI_WORD)
    assert.doesNotMatch(viAuth.landing.features.grading.title, AI_WORD)
    assert.doesNotMatch(enAuth.landing.features.grading.title, AI_WORD)
  })

  it('drops the false "30 giây" grading time claim from auth copy', () => {
    assert.doesNotMatch(viAuth.landing.headline, /30 giây/)
    assert.doesNotMatch(viAuth.landing.features.speed.desc, /30 giây/)
    assert.doesNotMatch(enAuth.landing.features.speed.desc, /30 seconds/)
  })

  it('removes AI wording from the onboarding entry-test description', () => {
    assert.doesNotMatch(viOnboarding.choosePath.entryTest.desc, AI_WORD)
    assert.doesNotMatch(enOnboarding.choosePath.entryTest.desc, AI_WORD)
    assert.match(viOnboarding.choosePath.entryTest.desc, /giáo viên/i)
    assert.match(enOnboarding.choosePath.entryTest.desc, /teacher/i)
  })

  it('removes "AI-powered" from the README tagline', () => {
    const taglineLine = readme.split('\n').find((line) => line.startsWith('>'))
    assert.ok(taglineLine, 'README should have a blockquote tagline line')
    assert.doesNotMatch(taglineLine as string, /AI-powered/i)
  })

  it('removes AI wording from logo tagline and app-shell footer', () => {
    const logo = readFileSync(
      new URL('../src/app/components/writebuddy-logo.tsx', import.meta.url),
      'utf8',
    )
    const shell = readFileSync(
      new URL('../src/app/app-shell.tsx', import.meta.url),
      'utf8',
    )
    assert.doesNotMatch(logo, /IELTS Writing AI/)
    assert.doesNotMatch(shell, /AI-powered/)
  })
})

function readJson(path: string): any {
  return JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'))
}
