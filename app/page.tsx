import type { Metadata } from 'next'
import Link from 'next/link'
import Image from 'next/image'
import { ArrowRight, Check, ClipboardList, Globe, MessagesSquare, Phone, Scale } from 'lucide-react'
import { supabase, CATEGORIES } from '@/lib/supabase'
import CategoryIcon from '@/components/CategoryIcon'
import QuickRequest from '@/components/QuickRequest'
import { getFeaturedBusinesses, websiteLabel, type FeaturedBusiness } from '@/lib/public-business'
import { GUIDE_GROUPS, guideLinkLabel } from '@/lib/service-guides'
import { SITE_NAME, absoluteUrl } from '@/lib/site'

export const metadata: Metadata = {
  alternates: { canonical: absoluteUrl('/') },
}

// 관리자 페이지에서 바꾼 우수 업체·광고·사이트 설정이 배포 없이 5분 안에 반영되도록 다시 만듭니다.
export const revalidate = 300

const steps = [
  { title: '한 줄로 요청', desc: '상황을 적으면 필요한 것만 몇 가지 여쭤보고 견적 요청서를 만들어 드립니다.', Icon: ClipboardList },
  { title: '업체가 직접 견적', desc: '작업할 수 있는 등록 업체가 요청서를 보고 견적을 보냅니다.', Icon: MessagesSquare },
  { title: '비교하고 선택', desc: '받은 견적을 비교해 마음에 드는 업체를 고르세요.', Icon: Scale },
]

const promises = ['견적 요청 무료', '앱 설치·회원가입 없이', '전화번호로 견적 확인']

type WebAd = { id: string; title: string; image_url: string | null; link_url: string | null; position: string }

async function getWebContent(): Promise<{ settings: Record<string, string>; ads: WebAd[]; featured: FeaturedBusiness[] }> {
  // ── 사이트 설정 + 광고 (anon key – public 테이블)
  const [settingsResult, adsResult] = await Promise.all([
    supabase.from('web_settings').select('key, value'),
    supabase.from('web_ads').select('id, title, image_url, link_url, position').eq('is_active', true).order('sort_order', { ascending: true }),
  ])
  const settingsData = settingsResult.data ?? null
  const adsData = adsResult.data ?? null
  const settings: Record<string, string> = {}
  ;(settingsData || []).forEach((s: { key: string; value: string }) => { settings[s.key] = s.value })

  // ── 추천 업체(⭐ 광고): 서버에서 공개 컬럼만 조회
  const featured = await getFeaturedBusinesses()

  return { settings, ads: (adsData || []) as WebAd[], featured }
}

export default async function Home() {
  const { settings, ads, featured } = await getWebContent()
  const noticeBannerActive = settings.notice_banner_active === 'true'
  const homeTopAds = ads.filter(a => a.position === 'home_top')
  const homeMiddleAds = ads.filter(a => a.position === 'home_middle')
  const homeBottomAds = ads.filter(a => a.position === 'home_bottom')

  // 실제 후기·평점 데이터가 검증되기 전까지 Review/AggregateRating 은 넣지 않습니다.
  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: SITE_NAME,
      url: absoluteUrl('/'),
      inLanguage: 'ko-KR',
    },
    {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: SITE_NAME,
      url: absoluteUrl('/'),
      logo: absoluteUrl('/app-icon.png'),
      description: '집수리·설비·청소 전문 업체와 고객을 연결하는 견적 매칭 플랫폼',
      areaServed: { '@type': 'Country', name: '대한민국' },
    },
  ]

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      {/* 알림 배너 (관리자 설정 시 표시) */}
      {noticeBannerActive && settings.notice_banner && (
        <div className="bg-brand-800 text-white text-center text-sm py-2 px-4">
          {settings.notice_banner}
        </div>
      )}
      {/* 홈 상단 광고 배너 */}
      {homeTopAds.map(ad => (
        <AdBanner key={ad.id} ad={ad} height={128} />
      ))}

      {/* 첫 화면: 한 줄 입력창 */}
      <section className="bg-white px-4 pt-14 pb-16 md:pt-20 md:pb-20 border-b border-slate-200">
        <div className="max-w-5xl mx-auto"><div className="max-w-3xl">
          <p className="text-sm font-medium text-brand-600 mb-3">집수리·설비·청소 견적 비교</p>
          <h1 className="text-[1.75rem] sm:text-3xl md:text-[2.75rem] font-bold text-slate-900 leading-tight tracking-tight text-balance">
            우리 집 수리 견적,<br />
            전문 업체에 한 번에 받아 보세요
          </h1>
          <p className="text-slate-600 text-base md:text-lg mt-4 mb-8 leading-relaxed text-balance">
            누수·하수구 막힘·보일러부터 입주청소·에어컨 청소까지.
            상황을 한 줄로 적으면 필요한 것만 여쭤보고, 등록된 전문 업체가 직접 견적을 보냅니다.
          </p>
          <QuickRequest />
          <ul className="flex flex-wrap gap-x-6 gap-y-2 mt-8 text-sm text-slate-600">
            {promises.map((p) => (
              <li key={p} className="flex items-center gap-1.5">
                <Check className="w-4 h-4 text-brand-600" aria-hidden="true" />
                {p}
              </li>
            ))}
            <li>
              <Link href="/requests?mode=manual" className="underline underline-offset-4 decoration-slate-300 hover:text-brand-700">
                양식으로 직접 작성하기
              </Link>
            </li>
          </ul>
        </div></div>
      </section>

      {/* 공종 */}
      <section className="py-16 px-4 bg-slate-50">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-2xl font-bold text-slate-900 mb-2">어떤 작업이 필요하신가요?</h2>
          <p className="text-slate-600 mb-8">분야를 고르면 해당 업체에게 견적을 요청할 수 있습니다.</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {CATEGORIES.map((cat) => (
              <Link
                key={cat}
                href={`/requests?category=${encodeURIComponent(cat)}`}
                className="flex items-center gap-3 px-4 py-4 rounded-xl bg-white border border-slate-200 hover:border-brand-600 transition-colors group"
              >
                <span className="w-10 h-10 shrink-0 rounded-lg bg-brand-50 text-brand-600 flex items-center justify-center">
                  <CategoryIcon category={cat} />
                </span>
                <span className="text-[15px] font-medium text-slate-800 group-hover:text-brand-700">{cat}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 이용 방법 */}
      <section className="py-16 px-4 bg-white">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-2xl font-bold text-slate-900 mb-8">이렇게 진행됩니다</h2>
          <ol className="grid md:grid-cols-3 gap-6">
            {steps.map(({ title, desc, Icon }, i) => (
              <li key={title} className="border-t-2 border-slate-900 pt-5">
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-sm font-semibold text-brand-600">{String(i + 1).padStart(2, '0')}</span>
                  <Icon className="w-5 h-5 text-slate-500" strokeWidth={1.75} aria-hidden="true" />
                </div>
                <h3 className="text-lg font-bold text-slate-900 mb-1.5">{title}</h3>
                <p className="text-slate-600 text-[15px] leading-relaxed">{desc}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* 이번 달 우수 업체 (광고) */}
      {featured.length > 0 && (
        <section className="py-16 px-4 bg-slate-50">
          <div className="max-w-5xl mx-auto">
            <div className="flex items-end justify-between gap-4 mb-8">
              <div>
                <h2 className="text-2xl font-bold text-slate-900">이번 달 우수 업체</h2>
                <p className="text-slate-600 mt-1">올수리에 등록된 전문 업체입니다.</p>
              </div>
              <span className="text-xs text-slate-500 border border-slate-300 rounded px-2 py-0.5 shrink-0">광고</span>
            </div>
            <div className="grid md:grid-cols-3 gap-4">
              {featured.map((biz) => (
                <div key={biz.id} className="bg-white rounded-xl border border-slate-200 hover:border-brand-600 p-5 transition-colors flex flex-col group">
                  <Link href={`/business/${biz.userId}`} className="block flex-1">
                    <div className="flex items-center gap-3 mb-3">
                      <div className="w-12 h-12 rounded-lg bg-brand-50 flex items-center justify-center text-brand-700 font-bold text-lg overflow-hidden shrink-0">
                        {biz.avatarUrl
                          ? // eslint-disable-next-line @next/next/no-img-element
                            <img src={biz.avatarUrl} alt={biz.businessName} className="w-full h-full object-cover" />
                          : biz.businessName[0]}
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 truncate group-hover:text-brand-700">
                          {biz.businessName}
                        </div>
                        <div className="text-sm text-slate-500 truncate">{[biz.category, biz.region].filter(Boolean).join(' · ')}</div>
                      </div>
                    </div>
                    <div className="text-sm text-slate-600">
                      {biz.avgRating !== null
                        ? <>평점 <span className="font-semibold text-slate-900">{biz.avgRating.toFixed(1)}</span> <span className="text-slate-400">(리뷰 {biz.reviewCount})</span></>
                        : <span className="text-slate-400">아직 리뷰가 없습니다</span>}
                      {biz.jobsCount > 0 && <span className="text-slate-400"> · 완료 {biz.jobsCount}건</span>}
                    </div>
                  </Link>
                  {(biz.websiteUrl || biz.phonenumber) && (
                    <div className="flex flex-col gap-1.5 mt-4 pt-4 border-t border-slate-100 text-sm">
                      {biz.websiteUrl && (
                        <a href={biz.websiteUrl} target="_blank" rel="noopener" className="flex items-center gap-1.5 text-brand-700 font-medium hover:underline">
                          <Globe className="w-4 h-4" aria-hidden="true" />
                          {websiteLabel(biz.websiteUrl)}
                        </a>
                      )}
                      {biz.phonenumber && (
                        <a href={`tel:${biz.phonenumber}`} className="flex items-center gap-1.5 text-brand-700 font-medium hover:underline">
                          <Phone className="w-4 h-4" aria-hidden="true" />
                          {biz.phonenumber}
                        </a>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 수리 종류별 안내 */}
      <section className="py-16 px-4 bg-white">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-2xl font-bold text-slate-900 mb-2">어떤 작업이 필요한지 모르시겠다면</h2>
          <p className="text-slate-600 mb-8">증상별로 원인과 확인할 점을 정리해 두었습니다.</p>
          {GUIDE_GROUPS.map((group) => (
            <div key={group.kind} className="mb-10 last:mb-0">
              <h3 className="text-sm font-semibold text-slate-500 mb-3">{group.title} 견적</h3>
              <div className="grid sm:grid-cols-2 border-t border-slate-200">
                {group.guides.map((guide) => (
                  <Link
                    key={guide.slug}
                    href={`/services/${guide.slug}`}
                    className="flex items-start justify-between gap-4 py-4 sm:pr-6 border-b border-slate-200 group"
                  >
                    <div>
                      <h4 className="font-semibold text-slate-900 group-hover:text-brand-700">{guideLinkLabel(guide)}</h4>
                      <p className="text-sm text-slate-500 leading-relaxed mt-1">{guide.description}</p>
                    </div>
                    <ArrowRight className="w-4 h-4 mt-1 shrink-0 text-slate-400 group-hover:text-brand-600" aria-hidden="true" />
                  </Link>
                ))}
              </div>
            </div>
          ))}
          <Link href="/services" className="inline-flex items-center gap-1 mt-8 text-brand-700 font-medium hover:underline">
            설비·청소 안내 전체 보기
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>
      </section>

      {/* 홈 중간 광고 */}
      {homeMiddleAds.length > 0 && (
        <div className="py-4 px-4 bg-slate-50">
          <div className="max-w-5xl mx-auto flex flex-col gap-3">
            {homeMiddleAds.map(ad => <AdBanner key={ad.id} ad={ad} height={160} rounded />)}
          </div>
        </div>
      )}

      {/* 마지막 안내 */}
      <section className="py-16 px-4 bg-brand-900 text-white">
        <div className="max-w-5xl mx-auto flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div>
            <h2 className="text-2xl md:text-3xl font-bold">무료로 견적을 받아 보세요</h2>
            <p className="text-brand-200 mt-2">앱 설치와 회원가입 없이, 한 줄이면 시작할 수 있습니다.</p>
          </div>
          <Link
            href="/requests/ai"
            className="inline-flex items-center justify-center gap-1.5 bg-white text-brand-900 font-semibold px-7 py-3.5 rounded-lg hover:bg-brand-50 transition-colors shrink-0"
          >
            견적 요청하기
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>
      </section>

      {/* 홈 하단 광고 */}
      {homeBottomAds.length > 0 && (
        <div className="py-4 px-4 bg-white border-t border-slate-100">
          <div className="max-w-5xl mx-auto flex flex-col gap-3">
            {homeBottomAds.map(ad => <AdBanner key={ad.id} ad={ad} height={128} rounded />)}
          </div>
        </div>
      )}
    </>
  )
}

/** 관리자가 등록한 광고 배너. 이미지가 없으면 제목만 차분하게 보여 줍니다. */
function AdBanner({ ad, height, rounded = false }: { ad: WebAd; height: number; rounded?: boolean }) {
  return (
    <a href={ad.link_url || '#'} target="_blank" rel="noopener" className={`block overflow-hidden ${rounded ? 'rounded-xl' : ''}`}>
      {ad.image_url
        ? <Image src={ad.image_url} alt={ad.title} width={1200} height={height} className="w-full object-cover" style={{ maxHeight: height }} />
        : <div className="bg-slate-100 text-slate-800 text-center py-4 font-medium">{ad.title}</div>}
    </a>
  )
}
