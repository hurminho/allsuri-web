import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  inferCategory,
  interviewFacts,
  nextScriptQuestion,
  shouldFinalizeInterview,
  MAX_INTERVIEW_QUESTIONS,
} from '../lib/ai-interview-script'
import { buildFinalOrder, parseAiOrderNotes } from '../lib/ai-order'
import { TRADE_GROUP_NAMES } from '../lib/trade-categories'

type Answer = { questionId: string; question: string; answer: string }

/** 질문마다 pick(질문) 이 고른 답(라벨)으로 끝까지 진행합니다. */
function run(text: string, pick: (q: NonNullable<ReturnType<typeof nextScriptQuestion>>) => string) {
  const answers: Answer[] = []
  const asked: string[] = []
  for (let i = 0; i < 10; i++) {
    if (shouldFinalizeInterview(text, answers)) break
    const q = nextScriptQuestion(text, answers)
    assert.ok(q, `${text}: 마무리 전인데 다음 질문이 없음`)
    asked.push(q.question)
    answers.push({ questionId: q.id, question: q.question, answer: pick(q) })
  }
  assert.ok(shouldFinalizeInterview(text, answers), `${text}: 끝나지 않음`)
  return { answers, asked }
}

const first = (q: { options?: { label: string }[] }) => q.options![0].label
const choose = (labels: Record<string, string>) => (q: { id: string; options?: { label: string }[] }) =>
  labels[q.id] ?? first(q)

test('첫 문장으로 공종을 고릅니다', () => {
  assert.equal(inferCategory('전구.고장'), '전기')
  assert.equal(inferCategory('전구 교환'), '전기')
  assert.equal(inferCategory('입주 청소'), '입주·이사 청소')
  assert.equal(inferCategory('싱크대 밑에서 물이 새요'), '누수·방수')
  assert.equal(inferCategory('변기가 막혔어요'), '하수구·막힘')
  assert.equal(inferCategory('보일러 온수가 안 나와요'), '보일러·난방')
  assert.equal(inferCategory('에어컨 청소 해주세요'), '가전·설비 청소')
  assert.equal(inferCategory('에어컨 이전 설치'), '에어컨·공조')
  assert.equal(inferCategory('욕실 곰팡이 제거'), '위생·특수 청소')
  assert.equal(inferCategory('주방 수전 교체'), '수도·급수')
  assert.equal(inferCategory('화장실 고민'), '주방·욕실 설비')
  assert.equal(inferCategory('집 좀 봐주세요'), '기타')
})

test('전구 고장(12/7 실제 접수): 물 관련 질문 없이 조명 정보를 묻고 긴급으로 접수', () => {
  const text = '전구.고장'
  const { answers, asked } = run(text, choose({
    light_type: 'LED 방등·거실등(넓적한 등)',
    count: '1개',
    product: '업체에서 준비해 주세요',
    usage: '지금은 쓰기 어려워요',
  }))
  assert.ok(!asked.some((q) => /물이|새요|새거나|막혔/.test(q)), asked.join(' / '))
  assert.ok(asked.includes('어떤 조명인가요?'))
  assert.ok(answers.length <= MAX_INTERVIEW_QUESTIONS)

  const facts = interviewFacts(text, answers)
  assert.equal(facts.category, '전기')
  assert.equal(facts.subcategory, '조명 교체·설치')
  assert.equal(facts.urgency, 'high')

  const order = buildFinalOrder({ initialText: text, facts, photoCount: 0, notes: null })
  assert.match(order.description, /^\[고객 요청\]\n전구\.고장\n/)
  assert.match(order.description, /- 조명 종류: LED 방등·거실등/)
  assert.match(order.description, /- 자재: 업체에서 준비해 주세요/)
  assert.match(order.description, /\[사업자 확인 항목\]/)
  assert.doesNotMatch(order.description, /누수|배관/)
  assert.equal(order.urgency, 'high')
})

test('전구 교환: 교체 요청이면 원인 추정을 쓰지 않습니다', () => {
  const text = '전구 교환'
  const { answers, asked } = run(text, first)
  assert.ok(!asked.some((q) => /물이 새/.test(q)))
  const facts = interviewFacts(text, answers)
  assert.equal(facts.planned, true)
  const order = buildFinalOrder({ initialText: text, facts, photoCount: 0, notes: null })
  assert.doesNotMatch(order.description, /가능한 원인/)
})

test('입주 청소: 증상·시작 시점 대신 건물·평수·추가 요청을 묻습니다', () => {
  const text = '입주 청소'
  const { answers, asked } = run(text, first)
  assert.deepEqual(asked, ['어떤 건물인가요?', '평수(공급면적)는 어떻게 되나요?', '특별히 신경 써야 할 것이 있나요?'])
  const facts = interviewFacts(text, answers)
  assert.equal(facts.subcategory, '입주 청소')
  const order = buildFinalOrder({ initialText: text, facts, photoCount: 2, notes: null })
  assert.match(order.description, /- 청소 종류: 입주 청소\(빈집\)/)
  assert.match(order.description, /- 사진: 2장 첨부/)
  assert.doesNotMatch(order.description, /가능한 원인/)
})

test('공종을 모르면 분야부터 묻고, 고른 분야의 질문으로 이어 갑니다', () => {
  const text = '집 좀 봐주세요'
  const q1 = nextScriptQuestion(text, [])
  assert.equal(q1?.id, 'kind')
  const answers: Answer[] = [{ questionId: 'kind', question: q1!.question, answer: '전기·조명·콘센트·도어락' }]
  assert.equal(nextScriptQuestion(text, answers)?.question, '어떤 부분인가요?')

  const other = run(text, choose({ kind: '그 외' }))
  assert.equal(interviewFacts(text, other.answers).category, '기타')
})

test('"잘 모르겠어요"는 고객이 모르는 항목으로 남깁니다', () => {
  const text = '천장에서 물이 떨어져요'
  const { answers } = run(text, () => '잘 모르겠어요')
  const facts = interviewFacts(text, answers)
  assert.equal(facts.subcategory, '누수 탐지')
  assert.ok(facts.unknownItems.length > 0)
  const order = buildFinalOrder({ initialText: text, facts, photoCount: 0, notes: null })
  assert.match(order.description, /\[고객이 잘 모르는 항목\]/)
})

test('어떤 공종·어떤 답이든 최대 질문 수 안에서 끝나고, 질문은 JSON 으로 보낼 수 있습니다', () => {
  const samples: Record<string, string> = {
    '하수구·막힘': '배수구가 막혔어요', '누수·방수': '누수가 있어요', '수도·급수': '수도가 이상해요',
    '보일러·난방': '보일러 문제', '에어컨·공조': '에어컨 문제', 전기: '전기 문제',
    '주방·욕실 설비': '싱크대 공사', '입주·이사 청소': '청소 부탁', '상가·건물 청소': '사무실 청소',
    '가전·설비 청소': '세탁기 청소', '위생·특수 청소': '방역 부탁', 기타: '집 좀 봐주세요',
  }
  for (const group of TRADE_GROUP_NAMES) {
    const text = samples[group]
    assert.equal(inferCategory(text), group, text)
    for (const pick of [first, (q: { options?: { label: string }[] }) => q.options!.at(-1)!.label, (q: { options?: { label: string }[] }) => q.options![1].label]) {
      const { answers } = run(text, (q) => {
        assert.deepEqual(JSON.parse(JSON.stringify(q)), q)
        return pick(q)
      })
      assert.ok(answers.length <= MAX_INTERVIEW_QUESTIONS, `${group}: ${answers.length}개`)
      const order = buildFinalOrder({ initialText: text, facts: interviewFacts(text, answers), photoCount: 0, notes: null })
      assert.ok(order.title.length > 0 && order.title.length <= 40)
      assert.ok(order.contractorCheckpoints.length >= 2)
    }
  }
})

test('AI 메모: 금액·다른 공종 내용은 버리고 쓸 만한 것만 씁니다', () => {
  const text = '전구.고장'
  const facts = interviewFacts(text, [
    { questionId: 'light_type', question: '', answer: '형광등' },
    { questionId: 'count', question: '', answer: '1개' },
    { questionId: 'product', question: '', answer: '업체에서 준비해 주세요' },
    { questionId: 'usage', question: '', answer: '지금은 쓰기 어려워요' },
  ])
  const notes = parseAiOrderNotes(JSON.stringify({
    title: '주방 형광등 교체',
    hypotheses: ['형광등 수명이 다했을 가능성', '안정기 고장 가능성', '배관 누수 가능성'],
    checkpoints: ['형광등 길이·와트(32W 등)', '누수 원인 확인', '출장비 30,000원', '안정기 교체 필요 여부', '천장 높이와 사다리 필요 여부'],
    customerQuestions: ['등기구 사진을 보내 주실 수 있나요?', '예산은 얼마인가요?'],
    symptomTags: ['불 안 켜짐'],
  }), { category: facts.category, initialText: text, facts })

  assert.equal(notes.title, '주방 형광등 교체')
  assert.deepEqual(notes.hypotheses, ['형광등 수명이 다했을 가능성', '안정기 고장 가능성'])
  assert.deepEqual(notes.checkpoints, ['형광등 길이·와트(32W 등)', '안정기 교체 필요 여부', '천장 높이와 사다리 필요 여부'])
  assert.deepEqual(notes.customerQuestions, ['등기구 사진을 보내 주실 수 있나요?'])

  const order = buildFinalOrder({ initialText: text, facts, photoCount: 0, notes })
  assert.equal(order.title, '주방 형광등 교체')
  assert.match(order.description, /- 형광등 수명이 다했을 가능성/)

  // 깨진 응답이면 기본 문구로 접수서를 만듭니다.
  const broken = parseAiOrderNotes('not json', { category: facts.category, initialText: text, facts })
  const fallback = buildFinalOrder({ initialText: text, facts, photoCount: 0, notes: broken })
  assert.ok(fallback.title.includes('조명'))
  assert.ok(fallback.contractorCheckpoints.length >= 3)
})
