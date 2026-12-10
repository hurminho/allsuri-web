import { Clock, Lock, MapPin } from 'lucide-react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import {
  acceptsNewOrders,
  findPersonalOrderLinkBySlug,
  getContractorPublicProfile,
} from '@/lib/personal-order-link'
import PersonalLinkRequestForm from './PersonalLinkRequestForm'

// 공유 직후 바로 열리는 페이지이므로 캐시를 두지 않습니다(일시중지 반영 지연 방지).
export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const link = await findPersonalOrderLinkBySlug(slug)
  if (!link) return { title: '올수리' }

  const name = link.display_name || '올수리 사업자'
  // 공유 미리보기에는 상호·전문분야만 노출합니다(연락처 등 개인정보 금지).
  const description =
    link.headline ||
    `${name}에게 바로 견적을 요청하세요. 앱 설치 없이, 무료로 접수됩니다.`

  return {
    title: `${name} | 올수리 견적 요청`,
    description,
    openGraph: {
      title: `${name} | 올수리 견적 요청`,
      description,
      siteName: '올수리',
      locale: 'ko_KR',
      type: 'website',
    },
    robots: { index: false, follow: false },
  }
}

export default async function PersonalOrderLinkPage({ params }: Props) {
  const { slug } = await params
  const link = await findPersonalOrderLinkBySlug(slug)
  if (!link) notFound()

  const contractor = await getContractorPublicProfile(link.contractor_id)
  const displayName = link.display_name || contractor?.displayName || '사업자'
  const open = acceptsNewOrders(link)

  const specialties =
    link.supported_categories && link.supported_categories.length > 0
      ? link.supported_categories
      : contractor?.specialties ?? []
  const regions =
    link.service_regions && link.service_regions.length > 0
      ? link.service_regions
      : contractor?.serviceAreas ?? []
  const avatar = link.profile_image_url || contractor?.avatarUrl || null
  const intro = link.introduction || contractor?.bio || null

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="max-w-2xl mx-auto px-4 py-6">

        {/* ── 사업자 소개 ── */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden mb-4">
          <div className="h-20 bg-brand-800" />
          <div className="px-5 pb-5">
            <div className="relative -mt-10 mb-3">
              <div className="w-20 h-20 rounded-2xl bg-white border-4 border-white shadow-md overflow-hidden flex items-center justify-center text-brand-600 font-bold text-3xl">
                {avatar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={avatar} alt={displayName} className="w-full h-full object-cover" />
                ) : (
                  displayName[0]
                )}
              </div>
            </div>

            <h1 className="text-xl font-bold text-slate-900">{displayName}</h1>
            {link.headline && (
              <p className="text-sm text-slate-500 mt-1">{link.headline}</p>
            )}

            {link.verification_status === 'verified' && (
              <span className="inline-flex items-center gap-1 mt-2 bg-green-50 text-green-700 text-xs px-2.5 py-1 rounded-full border border-green-100 font-medium">
                ✓ 확인된 사업자
              </span>
            )}

            {intro && (
              <p className="mt-3 text-sm text-slate-600 leading-relaxed border-t border-slate-50 pt-3">
                {intro}
              </p>
            )}

            {specialties.length > 0 && (
              <div className="mt-4">
                <p className="text-xs font-semibold text-slate-400 mb-1.5">전문 분야</p>
                <div className="flex flex-wrap gap-1.5">
                  {specialties.map((s) => (
                    <span
                      key={s}
                      className="bg-brand-50 text-brand-700 text-sm px-3 py-1 rounded-full font-medium border border-brand-100"
                    >
                      {s}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {regions.length > 0 && (
              <div className="mt-3">
                <p className="text-xs font-semibold text-slate-400 mb-1.5">서비스 지역</p>
                <div className="flex flex-wrap gap-1.5">
                  {regions.map((r) => (
                    <span
                      key={r}
                      className="bg-slate-50 text-slate-600 text-xs px-2.5 py-1 rounded-full border border-slate-200"
                    >
                      <MapPin className="inline w-3 h-3 mr-1 -mt-0.5" aria-hidden="true" />{r}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ── 직접 배정 안내 ── */}
        <div className="bg-brand-600 text-white rounded-2xl p-4 mb-4 flex items-start gap-3 shadow-sm">
          <Lock className="w-5 h-5 mt-0.5 shrink-0 text-slate-500" aria-hidden="true" />
          <div>
            <p className="font-bold">이 요청은 {displayName} 사장님에게만 전달됩니다</p>
            <p className="text-brand-100 text-sm mt-1 leading-relaxed">
              다른 업체에게 공개되거나 여러 곳에서 연락이 오지 않습니다.
              로그인이나 앱 설치 없이 바로 접수할 수 있어요.
            </p>
          </div>
        </div>

        {/* ── 접수 폼 / 중단 안내 ── */}
        {open ? (
          <PersonalLinkRequestForm
            slug={link.slug}
            contractorName={displayName}
            categories={specialties}
          />
        ) : (
          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-8 text-center">
            <div className="w-14 h-14 mx-auto mb-4 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center"><Clock className="w-7 h-7" aria-hidden="true" /></div>
            <p className="font-bold text-slate-800">지금은 새로운 요청을 받고 있지 않습니다</p>
            <p className="text-sm text-slate-500 mt-2 leading-relaxed">
              {displayName} 사장님이 접수를 잠시 멈춰두었습니다.
              <br />
              급한 공사라면 올수리에서 다른 업체 견적을 받아보실 수 있습니다.
            </p>
            <a
              href="/requests"
              className="inline-block mt-5 bg-slate-100 text-slate-700 font-semibold px-6 py-3 rounded-xl hover:bg-slate-200 transition-colors text-sm"
            >
              다른 업체 견적 비교하기
            </a>
          </div>
        )}
      </div>
    </div>
  )
}
