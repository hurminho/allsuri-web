import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase-server'
import {
  ORDER_SYSTEM_PROMPT,
  buildFinalOrder,
  buildOrderPrompt,
  parseAiOrderNotes,
  type AiOrderNotes,
  type FinalOrderDraft,
  type InterviewAnswer,
  type InterviewResult,
} from '@/lib/ai-order'
import { parseStructuredIntake, type StructuredIntake } from '@/lib/ai-structure'
import {
  estimatePrice,
  fetchPriceCatalog,
  type PriceCatalog,
  type PriceEstimateResponse,
} from '@/lib/price-engine'
import {
  interviewFacts,
  nextScriptQuestion,
  resolveCategory,
  shouldFinalizeInterview,
  MAX_INTERVIEW_QUESTIONS,
  type InterviewFacts,
} from '@/lib/ai-interview-script'
import { openaiConfig } from '@/lib/openai-config'

export const runtime = 'nodejs'

type Body = {
  sessionId?: string
  initialText?: string
  answers?: InterviewAnswer[]
  photoUrls?: string[]
  address?: string
}

/** 클라이언트가 확인 화면에서 바로 쓰는 카탈로그 조각(추가 왕복 없이 select 를 그리기 위함). */
type CatalogPayload = Pick<PriceCatalog, 'trades' | 'questions' | 'enums'>

export async function POST(req: NextRequest) {
  const started = Date.now()
  const body = (await req.json().catch(() => ({}))) as Body
  const initialText = String(body.initialText || '').trim()
  const answers = (Array.isArray(body.answers) ? body.answers : [])
    .filter((a) => a && typeof a.questionId === 'string')
    .slice(0, MAX_INTERVIEW_QUESTIONS)
  const photoUrls = Array.isArray(body.photoUrls) ? body.photoUrls.filter((u) => typeof u === 'string') : []
  const sessionId = body.sessionId || crypto.randomUUID()
  const address = String(body.address || '').trim()

  if (initialText.length < 5 || initialText.length > 500) {
    return NextResponse.json({ error: '한 줄 설명은 5~500자로 입력해 주세요.' }, { status: 400 })
  }

  // 질문은 공종별 대본이 정합니다(AI 호출 없음).
  if (!shouldFinalizeInterview(initialText, answers)) {
    const nextQuestion = nextScriptQuestion(initialText, answers)
    const analysis: InterviewResult = {
      readyToFinalize: false,
      summary: initialText,
      categoryCandidates: [{ category: resolveCategory(initialText, answers), confidence: 0.7 }],
      knownFacts: answers.map((a) => `${a.question} ${a.answer}`),
      missingInformation: nextQuestion ? [nextQuestion.question] : [],
      nextQuestion: nextQuestion || undefined,
    }
    void persistSession(sessionId, initialText, answers, analysis)
    console.log('[ai-order]', {
      session_id: sessionId,
      latency: Date.now() - started,
      question_count: answers.length,
      ready_to_finalize: false,
      source: 'script',
    })
    return NextResponse.json({
      sessionId,
      readyToFinalize: false,
      analysis,
      nextQuestion: nextQuestion || null,
    })
  }

  // ── 마무리 단계 ──────────────────────────────────────────────────────
  // 사실(공종·세부 공종·답변·긴급도)은 대본이 정하고, AI 는 제목·원인·확인 항목만 씁니다.
  const facts = interviewFacts(initialText, answers)
  const [catalog, ai] = await Promise.all([
    fetchPriceCatalog(),
    writeNotes(sessionId, initialText, facts, photoUrls.length),
  ])

  const finalOrder = buildFinalOrder({ initialText, facts, photoCount: photoUrls.length, notes: ai.notes })
  const structured = toStructured(finalOrder, ai.notes, catalog)
  const analysis: InterviewResult = {
    readyToFinalize: true,
    summary: finalOrder.title,
    categoryCandidates: [{ category: finalOrder.category, confidence: finalOrder.confidence }],
    knownFacts: facts.facts.map((f) => `${f.label}: ${f.value}`),
    missingInformation: facts.unknownItems,
    finalOrder,
  }
  return finalizeResponse(sessionId, initialText, started, answers, analysis, ai.source, {
    catalog,
    structured,
    address,
  })
}

/** AI 로 제목·가능한 원인·확인 항목을 씁니다. 키가 없거나 실패하면 notes=null (기본 문구 사용). */
async function writeNotes(
  sessionId: string,
  initialText: string,
  facts: InterviewFacts,
  photoCount: number,
): Promise<{ notes: AiOrderNotes | null; source: string }> {
  const { apiKey, model, configured } = openaiConfig()
  if (!configured) return { notes: null, source: 'local_no_key' }
  try {
    const resp = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_tokens: 700,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: ORDER_SYSTEM_PROMPT },
          { role: 'user', content: buildOrderPrompt({ initialText, facts, photoCount }) },
        ],
      }),
      signal: AbortSignal.timeout(20000),
    })
    if (!resp.ok) {
      const detail = await resp.text()
      console.warn('[ai-order] openai error', { session_id: sessionId, model, status: resp.status, detail: detail.slice(0, 200) })
      return { notes: null, source: 'local_openai_error' }
    }
    const json = (await resp.json()) as { choices?: { message?: { content?: string } }[] }
    const notes = parseAiOrderNotes(json.choices?.[0]?.message?.content || '{}', {
      category: facts.category,
      initialText,
      facts,
    })
    return { notes, source: model }
  } catch (e: unknown) {
    console.warn('[ai-order] exception', { session_id: sessionId, error: e instanceof Error ? e.message : String(e) })
    return { notes: null, source: 'local_exception' }
  }
}

/** 가격 엔진·저장용 구조화 정보. 공종·세부 공종은 대본 값을 그대로 씁니다. */
function toStructured(order: FinalOrderDraft, notes: AiOrderNotes | null, catalog: PriceCatalog | null): StructuredIntake | null {
  try {
    return parseStructuredIntake(
      {
        category: order.category,
        subcategory: order.subcategory || null,
        symptomTags: notes?.symptomTags ?? [],
        missingFields: order.unknownItems,
        suggestedQuestions: notes?.customerQuestions ?? [],
        confidence: order.confidence,
      },
      catalog,
    )
  } catch {
    return null
  }
}

/** 접수서의 긴급도를 가격 엔진 urgency 로 옮깁니다. */
function toEngineUrgency(urgency: string | undefined): 'today' | 'normal' {
  if (urgency === 'high') return 'today'
  return 'normal'
}

/**
 * 가격은 전적으로 가격 엔진이 계산합니다. 여기서는 입력만 전달합니다.
 * 실패하면 null 이며, 접수 흐름은 그대로 진행됩니다.
 */
async function priceForFinalize(
  sessionId: string,
  initialText: string,
  answers: InterviewAnswer[],
  analysis: InterviewResult,
  structured: StructuredIntake | null,
  address: string,
): Promise<PriceEstimateResponse | null> {
  const tradeId = structured?.tradeId || null
  const category = structured?.category || analysis.finalOrder?.category || null
  if (!tradeId && !category) return null

  const answerMap: Record<string, string> = {}
  for (const a of answers) {
    if (a?.questionId && a?.answer) answerMap[String(a.questionId)] = String(a.answer)
  }
  const urgency = toEngineUrgency(analysis.finalOrder?.urgency)
  answerMap.urgency = answerMap.urgency || urgency

  return estimatePrice({
    tradeId,
    category,
    subcategory: structured?.subcategory || analysis.finalOrder?.subcategory || null,
    text: [initialText, analysis.finalOrder?.description || ''].filter(Boolean).join('\n').slice(0, 2000),
    address: address || null,
    urgency,
    answers: answerMap,
    sessionId,
  })
}

async function finalizeResponse(
  sessionId: string,
  initialText: string,
  started: number,
  answers: InterviewAnswer[],
  analysis: InterviewResult,
  source: string,
  extra?: { catalog: PriceCatalog | null; structured: StructuredIntake | null; address?: string },
) {
  const catalog = extra?.catalog ?? null
  const structured = extra?.structured ?? null

  let price: PriceEstimateResponse | null = null
  try {
    price = await priceForFinalize(
      sessionId,
      initialText,
      answers,
      analysis,
      structured,
      extra?.address || '',
    )
  } catch (e: unknown) {
    console.warn('[ai-order] price 조회 실패', {
      session_id: sessionId,
      error: e instanceof Error ? e.message : String(e),
    })
    price = null
  }

  void persistSession(sessionId, initialText, answers, analysis)
  console.log('[ai-order]', {
    session_id: sessionId,
    latency: Date.now() - started,
    question_count: answers.length,
    ready_to_finalize: true,
    source,
    price_state: price?.priceState ?? null,
    trade_id: structured?.tradeId ?? price?.trade?.id ?? null,
  })

  const catalogPayload: CatalogPayload | null = catalog
    ? { trades: catalog.trades, questions: catalog.questions, enums: catalog.enums }
    : null

  return NextResponse.json({
    sessionId,
    readyToFinalize: true,
    analysis,
    nextQuestion: null,
    structured,
    price,
    catalog: catalogPayload,
  })
}

async function persistSession(
  id: string,
  initialText: string,
  answers: InterviewAnswer[],
  analysis: unknown,
) {
  const now = new Date().toISOString()
  const row = {
    id,
    initial_text: initialText,
    conversation_data: answers,
    analysis_data: analysis,
    status: (analysis as { readyToFinalize?: boolean }).readyToFinalize ? 'ready' : 'interviewing',
    updated_at: now,
    expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
  }
  const { error } = await supabaseAdmin.from('ai_order_sessions').upsert(row, { onConflict: 'id' })
  if (error) console.warn('[ai-order] session persist skipped:', error.message)
}
