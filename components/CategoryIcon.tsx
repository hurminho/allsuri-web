import {
  AirVent, Bath, Building2, Droplets, Flame, House, ShieldCheck, ShowerHead, Waves, WashingMachine, Wrench, Zap,
  type LucideIcon,
} from 'lucide-react'

/** 공종(대분류)별 선 아이콘. 이모지 대신 씁니다. */
const ICONS: Record<string, LucideIcon> = {
  '하수구·막힘': Waves,
  '누수·방수': Droplets,
  '수도·급수': ShowerHead,
  '보일러·난방': Flame,
  '에어컨·공조': AirVent,
  전기: Zap,
  '주방·욕실 설비': Bath,
  '입주·이사 청소': House,
  '상가·건물 청소': Building2,
  '가전·설비 청소': WashingMachine,
  '위생·특수 청소': ShieldCheck,
  기타: Wrench,
}

export default function CategoryIcon({ category, className = 'w-5 h-5' }: { category: string; className?: string }) {
  const Icon = ICONS[category] ?? Wrench
  return <Icon className={className} strokeWidth={1.75} aria-hidden="true" />
}
