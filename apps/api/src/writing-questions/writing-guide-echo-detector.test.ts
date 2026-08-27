import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { GuideSection } from '@writebuddy/contracts'
import { detectTask2TemplateEcho } from './writing-guide-echo-detector.js'
import { TASK2_TEMPLATE_LEGACY_ECHO_ANCHORS } from './writing-guide-task2-template-example.js'

const { hintStrings, chainStrings } = TASK2_TEMPLATE_LEGACY_ECHO_ANCHORS

const TOPIC_SPECIFIC_TASK2: GuideSection[] = [
  {
    kind: 'intro',
    paraphraseHint: 'Nhiều gia đình thành thị hiện sống trong căn hộ chật hẹp.',
    thesisHint: 'Hoàn toàn đồng ý rằng các đô thị cần prioritise không gian xanh.',
  },
  {
    kind: 'body',
    title: 'Body 1',
    topicSentence: 'Thiếu mảng xanh ảnh hưởng trực tiếp sức khỏe thể chất.',
    ideas: [
      {
        idea: 'Ô nhiễm không khí tăng khi loss cây cối',
        explain: 'Cây hấp thụ bụi mịn và sinh oxygen',
        example: 'Nghiên cứu tại Hà Nội về bụi PM2.5',
        effect: 'Tăng bệnh hô hấp ở trẻ em',
      },
    ],
    collocations: [],
  },
  {
    kind: 'body',
    title: 'Body 2',
    topicSentence: 'Không gian xanh còn gắn kết cộng đồng.',
    ideas: [
      {
        idea: 'Công viên là nơi gặp gỡ miễn phí',
        explain: 'Mọi người tập thể dục cùng nhau mỗi sáng',
        example: 'Vườn hoa Tao Đàn cuối tuần',
        effect: 'Giảm cảm giác cô lập đô thị',
      },
    ],
    collocations: [],
  },
  {
    kind: 'conclusion',
    summary: 'Mảng xanh quyết định sức khỏe và kết nối xã hội.',
    restate: 'Ủng hộ mạnh mỗi đô thị dành đất cho công viên.',
  },
  {
    kind: 'paraphrasing',
    chains: [
      ['Green space improves urban health', 'City dwellers stay healthier'],
    ],
  },
]

/** Echo kiểu 80c: nhiều field hint copy nguyên văn placeholder cũ. */
function echoedHintFields(): GuideSection[] {
  return [
    {
      kind: 'intro',
      paraphraseHint: 'Đổi đề bằng 1 câu; có thể mở "It is widely acknowledged that...".',
      thesisHint: 'Nêu lập trường rõ trong 1 câu.',
    },
    {
      kind: 'body',
      title: 'Body 1',
      topicSentence: 'Nêu ý chính của đoạn bằng giọng formal.',
      ideas: [
        {
          idea: 'Nêu luận điểm chính bằng 1 cụm.',
          explain: 'Giải thích vì sao ý này đúng.',
          example: 'Gợi 1 ví dụ học thuật ngắn.',
          effect: 'Nêu hệ quả logic của ý.',
        },
    ],
    collocations: [],
  },
    {
      kind: 'body',
      title: 'Body 2',
      topicSentence: 'Nêu ý chính của đoạn bằng giọng formal.',
      ideas: [
        {
          idea: 'Nêu luận điểm chính bằng 1 cụm.',
          explain: 'Giải thích vì sao ý này đúng.',
          example: 'Gợi 1 ví dụ học thuật ngắn.',
          effect: 'Nêu hệ quả logic của ý.',
        },
    ],
    collocations: [],
  },
    { kind: 'conclusion', summary: 'Tóm 2 ý chính đã bàn.', restate: 'Khẳng định lại lập trường.' },
    {
      kind: 'paraphrasing',
      chains: [
        ['Noise levels rise sharply', 'Concentration becomes difficult', 'Readers lose focus'],
        ['X', 'Y', 'Z'],
      ],
    },
  ]
}

describe('detectTask2TemplateEcho', () => {
  it('passes a fully topic-specific Task 2 guide', () => {
    assert.equal(detectTask2TemplateEcho(TOPIC_SPECIFIC_TASK2), false)
  })

  it('flags the verbatim multi-field echo (legacy placeholder copied character-for-character)', () => {
    assert.equal(detectTask2TemplateEcho(echoedHintFields()), true)
  })

  it('flags an echo whose hint fields were lightly rephrased but conclusions stayed verbatim', () => {
    const partiallyRephrased = echoedHintFields()
    const intro = partiallyRephrased[0] as Extract<GuideSection, { kind: 'intro' }>
    intro.paraphraseHint = 'Diễn đạt lại đề trong một câu duy nhất.'
    intro.thesisHint = 'Đưa lập trường của bạn ngay từ đầu.'
    const body1 = partiallyRephrased[1] as Extract<GuideSection, { kind: 'body' }>
    body1.topicSentence = 'Mở đoạn bằng luận điểm lớn nhất.'
    // Conclusion fields still carry two distinct legacy anchors verbatim.
    assert.equal(detectTask2TemplateEcho(partiallyRephrased), true)
  })

  it('flags a guide whose chains contain the full legacy template chain', () => {
    const fullChainEcho = structuredClone(TOPIC_SPECIFIC_TASK2)
    fullChainEcho[4] = {
      kind: 'paraphrasing',
      chains: [[...chainStrings]],
    }
    assert.equal(detectTask2TemplateEcho(fullChainEcho), true)
  })

  it('passes a legitimate noise-topic guide whose chain repeats only 2 template steps', () => {
    // The canonical paraphrase for a noise-pollution essay naturally reuses
    // two template steps; only the full 3/3 chain is an echo signal.
    const noiseTopic = structuredClone(TOPIC_SPECIFIC_TASK2)
    noiseTopic[4] = {
      kind: 'paraphrasing',
      chains: [
        [chainStrings[0], chainStrings[1]],
        ['Excessive noise harms city residents', 'It disrupts daily life'],
      ],
    }
    assert.equal(detectTask2TemplateEcho(noiseTopic), false)
  })

  it('passes a guide with a single legacy hint anchor in one field', () => {
    const singleCoincidence = structuredClone(TOPIC_SPECIFIC_TASK2)
    const conclusion = singleCoincidence[3] as Extract<GuideSection, { kind: 'conclusion' }>
    conclusion.restate = 'Khẳng định lại lập trường: ưu tiên công viên trong quy hoạch.'
    assert.equal(detectTask2TemplateEcho(singleCoincidence), false)
  })

  it('flags a guide with one hint field plus one chain step (combined rule fires)', () => {
    // Mixed rule = ≥1 chain + ≥1 hint. One hint field + one chain step IS an
    // echo by the combined rule, so this case asserts the combined rule fires.
    const mixed = structuredClone(TOPIC_SPECIFIC_TASK2)
    const conclusion = mixed[3] as Extract<GuideSection, { kind: 'conclusion' }>
    conclusion.restate = 'Khẳng định lại lập trường của bài: city needs parks.'
    mixed[4] = {
      kind: 'paraphrasing',
      chains: [[chainStrings[0], 'Urban life improves with parks']],
    }
    assert.equal(detectTask2TemplateEcho(mixed), true)
  })

  it('flags a guide echoing the CURRENT neutral example hint values', () => {
    const neutralEcho = structuredClone(TOPIC_SPECIFIC_TASK2)
    neutralEcho[0] = {
      kind: 'intro',
      paraphraseHint: '(viết lại đề bài này thành 1 câu)',
      thesisHint: '(nêu rõ quan điểm trước đề bài này trong 1 câu)',
    }
    assert.equal(detectTask2TemplateEcho(neutralEcho), true)
  })

  it('flags a guide echoing the CURRENT neutral example chain placeholders', () => {
    const neutralChainEcho = structuredClone(TOPIC_SPECIFIC_TASK2)
    neutralChainEcho[4] = {
      kind: 'paraphrasing',
      chains: [
        [
          '(restate key claim 1 of the prompt)',
          '(restate key claim 2 of the prompt)',
          '(restate key claim 3 of the prompt)',
        ],
      ],
    }
    assert.equal(detectTask2TemplateEcho(neutralChainEcho), true)
  })

  it('matches hint anchors case-insensitively with collapsed whitespace and no trailing punctuation', () => {
    const messy = structuredClone(TOPIC_SPECIFIC_TASK2)
    const intro = messy[0] as Extract<GuideSection, { kind: 'intro' }>
    intro.paraphraseHint = '  đổi ĐỀ  bằng 1 câu   '
    intro.thesisHint = 'NÊU LẬP TRƯỜNG RÕ TRONG 1 CÂU'
    assert.equal(detectTask2TemplateEcho(messy), true)
  })

  it('ignores Task 1 scaffold fields (anchors are Task 2 example prose)', () => {
    const task1Shape = [
      { kind: 't1-introduction', paraphraseHint: hintStrings[0] },
      { kind: 't1-overview', visualType: 'no-change', overviewHint: hintStrings[1] },
      { kind: 't1-body', title: 'Body 1', dataGrouping: chainStrings[0], comparisonFocus: chainStrings[1] },
      { kind: 't1-body', title: 'Body 2', dataGrouping: 'd', comparisonFocus: 'c' },
    ]
    assert.equal(detectTask2TemplateEcho(task1Shape), false)
  })

  it('returns false and never throws on malformed input', () => {
    assert.equal(detectTask2TemplateEcho(undefined), false)
    assert.equal(detectTask2TemplateEcho(null), false)
    assert.equal(detectTask2TemplateEcho('not an array'), false)
    assert.equal(detectTask2TemplateEcho(42), false)
    assert.equal(detectTask2TemplateEcho([null, 7, 'x']), false)
    assert.equal(detectTask2TemplateEcho([{ kind: 'intro' }]), false)
    assert.equal(detectTask2TemplateEcho([{ kind: 'body', ideas: 'nope' }]), false)
    assert.equal(
      detectTask2TemplateEcho([{ kind: 'paraphrasing', chains: [42, [null, 1n, {}]] }]),
      false,
    )
    assert.equal(detectTask2TemplateEcho([{ kind: 'conclusion', summary: {}, restate: [] }]), false)
  })

  it('returns false for an empty or non-Task-2 section list', () => {
    assert.equal(detectTask2TemplateEcho([]), false)
    assert.equal(detectTask2TemplateEcho([{ kind: 'generic', title: 't', content: 'c' }]), false)
  })
})
