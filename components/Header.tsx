'use client'

import Link from 'next/link'
import Image from 'next/image'
import { useState } from 'react'

export default function Header() {
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <header className="sticky top-0 z-50 bg-white/95 backdrop-blur border-b border-slate-200">
      <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-1.5">
          <Image src="/app-icon.png" alt="올수리" width={36} height={36} className="rounded-lg" />
          <span className="text-xl font-bold text-brand-800 tracking-tight">올수리</span>
        </Link>

        {/* Desktop nav */}
        <nav className="hidden md:flex items-center gap-7 text-[15px] font-medium text-slate-600">
          <Link href="/services" className="hover:text-brand-700 transition-colors">설비·청소 안내</Link>
          <Link href="/requests" className="hover:text-brand-700 transition-colors">견적 요청</Link>
          <Link href="/my-order" className="hover:text-brand-700 transition-colors">내 견적</Link>
          <Link
            href="/requests/ai"
            className="bg-brand-600 text-white px-4 py-2 rounded-lg hover:bg-brand-700 transition-colors"
          >
            견적 요청하기
          </Link>
        </nav>

        {/* Mobile menu button */}
        <button
          className="md:hidden p-2 text-slate-500 hover:text-slate-800"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label="메뉴 열기"
        >
          {menuOpen ? (
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          ) : (
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          )}
        </button>
      </div>

      {/* Mobile menu */}
      {menuOpen && (
        <div className="md:hidden border-t border-slate-100 bg-white px-4 py-3 flex flex-col gap-3 text-[15px] font-medium text-slate-700">
          <Link href="/services" className="py-2 hover:text-brand-700" onClick={() => setMenuOpen(false)}>설비·청소 안내</Link>
          <Link href="/requests" className="py-2 hover:text-brand-700" onClick={() => setMenuOpen(false)}>견적 요청</Link>
          <Link href="/my-order" className="py-2 hover:text-brand-700" onClick={() => setMenuOpen(false)}>내 견적</Link>
          <Link
            href="/requests/ai"
            className="bg-brand-600 text-white text-center py-2.5 rounded-lg hover:bg-brand-700"
            onClick={() => setMenuOpen(false)}
          >
            견적 요청하기
          </Link>
        </div>
      )}
    </header>
  )
}
