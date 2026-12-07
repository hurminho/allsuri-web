import { TRADE_GROUP_NAMES, tradeGroup } from '@/lib/trade-categories'
import { looksLikePrice } from './ai-structure'
import type { InterviewFacts } from './ai-interview-script'

// AI 가 고를 수 있는 공종(대분류). 앱·웹과 같은 목록입니다.
export const CATEGORIES = TRADE_GROUP_NAMES

export type QuestionType =
  | 'single_choice'
  | 'multi_choice'
  | 'yes_no'
  | 'short_text'
  | 'photo_optional'

export type InterviewAnswer = {
  questionId: string
  question: string
  answer: string
}

export type NextQuestion = {
  id: string
  question: string
  type: QuestionType
  options?: { value: string; label: string }[]
}

export type FinalOrderDraft = {
  title: string
  category: string
  subcategory: string
  workLocation: string
  description: string
  urgency: 'low' | 'normal' | 'high'
  symptoms: string[]
  contractorCheckpoints: string[]
  unknownItems: string[]
  confidence: number
}

export type InterviewResult = {
  readyToFinalize: boolean
  summary: string
  categoryCandidates: { category: string; confidence: number }[]
  knownFacts: string[]
  missingInformation: string[]
  nextQuestion?: NextQuestion
  finalOrder?: FinalOrderDraft
}

// -----------------------------------------------------------------------------
// AI 프롬프트
//
// 사실(공종·세부 공종·답변·긴급도)은 문답 대본(lib/ai-interview-script.ts)이 정합니다.
// AI 는 그 사실을 읽고 제목·가능한 원인·사업자 확인 항목·추가 질문만 만듭니다.
// 접수서 본문은 아래 composeOrderDescription 이 고정 형식으로 조립합니다.
// -----------------------------------------------------------------------------

export const ORDER_SYSTEM_PROMPT = `너는 집수리·설비·청소 견적 요청을 사업자가 읽을 접수 메모로 정리하는 도우미다.
고객이 확인해 준 사실은 이미 정리되어 있다. 너는 그 사실에 맞춰 아래 JSON 객체 하나만 반환한다.

{
  "title": 사업자가 오더 목록에서 보고 바로 알 수 있는 제목. 8~30자. "위치/대상 + 작업" 형태.
           예: "주방 LED 방등 교체", "욕실 변기 막힘", "30평대 아파트 입주 청소". 고객 문장을 그대로 베끼지 않는다.
  "hypotheses": 가능한 원인 0~3개. 고장·증상이 있을 때만 쓴다. 각 항목은 "~일 가능성" 한 문장.
                교체·설치·청소처럼 원인이 필요 없는 요청이면 빈 배열.
  "checkpoints": 사업자가 방문 전·현장에서 확인할 구체적인 항목 3~5개. 고객 답변 내용에 맞춘다.
                 준비할 자재·규격, 작업 조건(높이·장비·단수·주차), 작업 범위를 우선한다.
                 "상태 확인", "현장 위치 확인"처럼 막연한 말은 쓰지 않는다.
  "customerQuestions": 고객에게 더 물으면 견적이 정확해지는 짧은 질문 0~3개. 이미 확인된 것은 묻지 않는다.
  "symptomTags": 고객이 말한 증상 낱말 0~5개
}

절대 지킬 것:
- 확인된 사실과 다른 공종의 내용을 쓰지 않는다. 예: 전기·청소 요청에 누수·배관 항목을 넣지 않는다.
- 확정 진단을 하지 않는다. 원인은 가능성으로만 쓴다.
- 금액·가격·비용·단가·"○원" 같은 숫자 금액을 어떤 값에도 쓰지 않는다.
- 고객 이름·전화번호·주소를 쓰지 않는다.
- 마크다운, 설명 문장 없이 JSON 만 반환한다.`

export function buildOrderPrompt(input: {
  initialText: string
  facts: InterviewFacts
  photoCount: number
}): string {
  const { facts } = input
  const items = tradeGroup(facts.category)?.items ?? []
  const lines = [
    `공종: ${facts.category}${facts.subcategory ? ` > ${facts.subcategory}` : ''}`,
    `고객 요청 원문: ${input.initialText}`,
    '확인된 사실:',
    ...(facts.facts.length ? facts.facts.map((f) => `- ${f.label}: ${f.value}`) : ['- (없음)']),
  ]
  if (facts.unknownItems.length) lines.push(`고객이 모르는 항목: ${facts.unknownItems.join(', ')}`)
  if (input.photoCount > 0) lines.push(`첨부 사진: ${input.photoCount}장 (내용은 보지 못함)`)
  lines.push(
    `요청 성격: ${facts.planned ? '계획된 교체·설치·청소 (원인 추정 불필요)' : '고장·증상 해결'}`,
    items.length ? `이 공종의 세부 작업 예: ${items.join(', ')}` : '',
    'JSON 키: title, hypotheses, checkpoints, customerQuestions, symptomTags',
  )
  return lines.filter(Boolean).join('\n')
}

export type AiOrderNotes = {
  title: string | null
  hypotheses: string[]
  checkpoints: string[]
  customerQuestions: string[]
  symptomTags: string[]
}

const WATER_GROUPS = new Set(['하수구·막힘', '누수·방수', '수도·급수', '보일러·난방', '주방·욕실 설비', '에어컨·공조'])
const WATER_WORDS = /누수|물\s*이?\s*새|배관|배수|급수|방수|수도/
/** 고객에게 금액을 묻는 질문 (금액은 가격 엔진만 다룹니다) */
const MONEY_QUESTION = /예산|얼마|비용|가격/

function cleanList(v: unknown, max: number, maxLen = 80): string[] {
  if (!Array.isArray(v)) return []
  const out: string[] = []
  for (const item of v) {
    if (item === null || typeof item === 'object') continue
    const s = String(item).replace(/\s+/g, ' ').replace(/^[-•*\d.)\s]+/, '').trim()
    if (!s || s.length > maxLen || looksLikePrice(s) || out.includes(s)) continue
    out.push(s)
    if (out.length >= max) break
  }
  return out
}

/** AI JSON → 검증된 메모. 금액처럼 보이는 값, 공종과 맞지 않는 물·배관 항목은 버립니다. */
export function parseAiOrderNotes(raw: unknown, context: { category: string; initialText: string; facts: InterviewFacts }): AiOrderNotes {
  let o: Record<string, unknown> = {}
  if (typeof raw === 'string') {
    try { o = JSON.parse(raw) } catch { o = {} }
  } else if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    o = raw as Record<string, unknown>
  }

  const said = [context.initialText, ...context.facts.facts.map((f) => f.value)].join(' ')
  const offTopic = (s: string) => !WATER_GROUPS.has(context.category) && WATER_WORDS.test(s) && !WATER_WORDS.test(said)
  const keep = (list: string[]) => list.filter((s) => !offTopic(s))

  const rawTitle = String(o.title ?? '').replace(/\s+/g, ' ').trim()
  const title = rawTitle && rawTitle.length <= 40 && !looksLikePrice(rawTitle) && !offTopic(rawTitle) ? rawTitle : null

  return {
    title,
    hypotheses: context.facts.planned ? [] : keep(cleanList(o.hypotheses, 3)),
    checkpoints: keep(cleanList(o.checkpoints ?? o.contractorCheckpoints, 5)),
    customerQuestions: keep(cleanList(o.customerQuestions ?? o.suggestedQuestions, 3, 60)).filter((s) => !MONEY_QUESTION.test(s)),
    symptomTags: cleanList(o.symptomTags, 5, 20),
  }
}

// -----------------------------------------------------------------------------
// AI 가 없거나 실패했을 때 쓰는 기본 내용
// -----------------------------------------------------------------------------

const DEFAULT_CHECKPOINTS: Record<string, string[]> = {
  '하수구·막힘': ['막힌 위치(기구 안쪽 / 가지 배관 / 공용 배관)', '이전 막힘 이력과 약품 사용 여부', '스프링·고압세척 장비가 필요한지', '배관 재질과 노후 상태'],
  '누수·방수': ['누수 지점이 급수·배수·난방 배관인지 외부 유입인지', '수도를 잠갔을 때 누수가 멈추는지', '아래층·이웃집 피해 여부', '마감재 철거·복구 범위와 탐지 장비 필요 여부'],
  '수도·급수': ['기존 제품 규격과 연결 방식', '새 제품을 고객과 업체 중 누가 준비하는지', '앵글밸브·연결 배관 노후 상태', '작업 중 단수가 필요한지'],
  '보일러·난방': ['보일러 제조사·모델과 사용 연수', '표시되는 에러 코드', '난방수 압력과 분배기 상태', '수리와 교체 중 무엇이 나은지'],
  '에어컨·공조': ['에어컨 종류·모델과 대수', '실외기 위치와 배관 길이', '타공·앵글·사다리차 등 추가 작업 여부', '냉매 누설 여부(수리일 때)'],
  전기: ['교체·수리할 기구 종류와 규격(소켓·크기·와트)', '천장 높이와 사다리·장비 필요 여부', '스위치·배선·차단기 이상 여부', '전구·등기구를 누가 준비하는지'],
  '주방·욕실 설비': ['작업 범위(부분 / 전체)와 철거 여부', '기존 제품 규격과 배관 위치', '자재를 누가 준비하는지', '공사 중 사용 못 하는 기간'],
  '입주·이사 청소': ['정확한 평수와 방·욕실 개수', '오염 정도(곰팡이·스티커·공사 먼지)', '베란다·창틀·새시 포함 여부', '주차·엘리베이터 사용 가능 여부'],
  '상가·건물 청소': ['면적과 층수', '작업 가능한 시간(영업 전후·주말)', '한 번인지 정기 계약인지'],
  '가전·설비 청소': ['제품 종류·모델과 대수', '설치 위치와 높이(분해 가능 여부)', '마지막 청소 시기와 오염 정도'],
  '위생·특수 청소': ['작업 범위(면적·공간 수)', '오염·피해 정도', '재발 원인(환기·누수 등)이 있는지'],
  기타: ['정확한 작업 대상과 범위', '사진으로 미리 확인할 수 있는 부분', '자재를 누가 준비하는지'],
}

const DEFAULT_HYPOTHESES: Record<string, string[]> = {
  '하수구·막힘': ['이물질·기름때가 쌓여 막혔을 가능성', '기구 트랩이나 가지 배관이 막혔을 가능성'],
  '누수·방수': ['급수·배수 배관 연결부에서 샐 가능성', '방수층·실리콘이 낡아 물이 스며들 가능성'],
  '수도·급수': ['수전 카트리지·패킹이 닳았을 가능성', '연결 호스나 앵글밸브가 낡았을 가능성'],
  '보일러·난방': ['보일러 부품(점화·순환펌프 등) 고장 가능성', '난방수가 부족하거나 배관에 공기가 찼을 가능성'],
  '에어컨·공조': ['냉매가 부족할 가능성', '필터·열교환기가 오염됐을 가능성'],
  전기: ['전구·LED 모듈이나 안정기(컨버터) 수명이 다했을 가능성', '소켓·스위치 접촉 불량 가능성'],
}

export function defaultCheckpoints(category: string): string[] {
  return DEFAULT_CHECKPOINTS[category] ?? DEFAULT_CHECKPOINTS.기타
}

// -----------------------------------------------------------------------------
// 접수서 조립
// -----------------------------------------------------------------------------

export function composeOrderDescription(input: {
  initialText: string
  facts: InterviewFacts
  hypotheses: string[]
  checkpoints: string[]
  photoCount: number
}): string {
  const { facts } = input
  const known = [
    `- 공종: ${facts.category}${facts.subcategory ? ` > ${facts.subcategory}` : ''}`,
    ...facts.facts.map((f) => `- ${f.label}: ${f.value}`),
    ...(input.photoCount > 0 ? [`- 사진: ${input.photoCount}장 첨부`] : []),
  ]
  const sections = [
    ['[고객 요청]', input.initialText.trim()],
    ['[확인된 내용]', ...known],
  ]
  if (input.hypotheses.length) {
    sections.push(['[가능한 원인 (현장 확인 전 추정)]', ...input.hypotheses.map((h) => `- ${h}`)])
  }
  if (input.checkpoints.length) {
    sections.push(['[사업자 확인 항목]', ...input.checkpoints.map((c) => `- ${c}`)])
  }
  if (facts.unknownItems.length) {
    sections.push(['[고객이 잘 모르는 항목]', ...facts.unknownItems.map((u) => `- ${u}`)])
  }
  return sections.map((s) => s.join('\n')).join('\n\n')
}

function fallbackTitle(facts: InterviewFacts): string {
  const subject = facts.subcategory || facts.facts[0]?.value || facts.category
  const where = facts.workLocation && !subject.includes(facts.workLocation) ? `${facts.workLocation} ` : ''
  return `${where}${subject} 요청`.slice(0, 40)
}

/** 문답 사실 + (있으면) AI 메모 → 최종 접수서 */
export function buildFinalOrder(input: {
  initialText: string
  facts: InterviewFacts
  photoCount: number
  notes: AiOrderNotes | null
}): FinalOrderDraft {
  const { facts, notes } = input
  const hypotheses = facts.planned
    ? []
    : notes?.hypotheses.length
      ? notes.hypotheses
      : (DEFAULT_HYPOTHESES[facts.category] ?? [])
  const checkpoints = notes && notes.checkpoints.length >= 2 ? notes.checkpoints : defaultCheckpoints(facts.category)

  return {
    title: notes?.title || fallbackTitle(facts),
    category: facts.category,
    subcategory: facts.subcategory || '',
    workLocation: facts.workLocation,
    description: composeOrderDescription({ initialText: input.initialText, facts, hypotheses, checkpoints, photoCount: input.photoCount }),
    urgency: facts.urgency,
    symptoms: notes?.symptomTags.length ? notes.symptomTags : facts.facts.filter((f) => /증상|상태|상황/.test(f.label)).map((f) => f.value),
    contractorCheckpoints: checkpoints,
    unknownItems: facts.unknownItems,
    confidence: facts.subcategory ? (facts.unknownItems.length ? 0.6 : 0.8) : 0.5,
  }
}
