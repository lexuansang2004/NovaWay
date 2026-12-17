import { useJourney } from '@/contexts/journeyContext';
export default function JourneyRoute() {
  const { floating, restore } = useJourney();
  return <div className="flex h-full items-center justify-center p-6 text-center text-slate-300">
    {floating && <div className="space-y-4"><p>Bản đồ chuyến đi đang ở cửa sổ nổi.</p><button type="button" onClick={restore} className="min-h-11 rounded-xl border border-cyan-300/40 px-4 py-3 text-cyan-100">Đưa bản đồ về đây</button></div>}
  </div>;
}
