'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight } from 'lucide-react'

const EXAMPLES = ['싱크대 밑에서 물이 새요', '변기가 막혔어요', '보일러 온수가 안 나와요', '30평대 아파트 입주 청소']

/** 첫 화면의 한 줄 입력창. 적은 문장을 들고 AI 견적 요청 화면으로 넘어가 바로 질문을 시작합니다. */
export default function QuickRequest() {
  const router = useRouter()
  const [text, setText] = useState('')
  const [error, setError] = useState('')

  function go(value: string) {
    const t = value.trim()
    if (t.length < 5) {
      setError('상황을 5자 이상 적어 주세요.')
      return
    }
    router.push(`/requests/ai?q=${encodeURIComponent(t.slice(0, 500))}`)
  }

  return (
    <div>
      <form
        onSubmit={(e) => { e.preventDefault(); go(text) }}
        className="flex flex-col sm:flex-row gap-2 bg-white border border-slate-300 rounded-xl p-2 focus-within:border-brand-600 focus-within:ring-2 focus-within:ring-brand-100"
      >
        <label htmlFor="quick-request" className="sr-only">어떤 문제가 있나요?</label>
        <input
          id="quick-request"
          value={text}
          onChange={(e) => { setText(e.target.value.slice(0, 500)); setError('') }}
          placeholder="예: 싱크대 밑에서 물이 새요"
          className="flex-1 min-w-0 px-3 py-3 text-base text-slate-900 placeholder:text-slate-400 outline-none bg-transparent"
        />
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 bg-brand-600 hover:bg-brand-700 text-white font-semibold px-6 py-3 rounded-lg transition-colors"
        >
          무료 견적 요청
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </form>
      {error && <p className="text-sm text-red-600 mt-2">{error}</p>}
      <div className="flex flex-wrap gap-2 mt-3">
        {EXAMPLES.map((ex) => (
          <button
            key={ex}
            type="button"
            onClick={() => { setText(ex); setError('') }}
            className="text-sm text-slate-600 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-full transition-colors"
          >
            {ex}
          </button>
        ))}
      </div>
    </div>
  )
}
