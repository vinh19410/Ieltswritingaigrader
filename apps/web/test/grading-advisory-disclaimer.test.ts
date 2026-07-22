import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

const viCommon = readJson('../src/i18n/locales/vi/common.json')
const enCommon = readJson('../src/i18n/locales/en/common.json')
const terms = readFileSync(new URL('../src/routes/terms.tsx', import.meta.url), 'utf8')
const approvedVi = 'Điểm số và phản hồi chỉ mang tính chất tham khảo. Kết quả IELTS chính thức có thể khác.'
const approvedEn = 'Scores and feedback are for reference only. Official IELTS results may differ.'

describe('advisory disclaimer copy', () => {
  it('uses approved Vietnamese wording in score and PDF surfaces', () => {
    assert.equal(viCommon.grading.overallBandDisclaimer, approvedVi)
    assert.equal(viCommon.grading.exportPdf.disclaimer, approvedVi)
    assert.match(terms, new RegExp(approvedVi.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&'), 'u'))
  })

  it('uses advisory-only English fallback and removes AI wording', () => {
    assert.equal(enCommon.grading.exportPdf.disclaimer, approvedEn)
    assert.equal(enCommon.grading.overallBandDisclaimer, approvedEn)
    assert.doesNotMatch(enCommon.grading.exportPdf.disclaimer, /AI/i)
    assert.doesNotMatch(viCommon.grading.exportPdf.disclaimer, /AI/i)
    assert.doesNotMatch(terms, /do AI cung cấp|Feedback do AI tạo/iu)
  })
})

function readJson(path: string): any {
  return JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'))
}
