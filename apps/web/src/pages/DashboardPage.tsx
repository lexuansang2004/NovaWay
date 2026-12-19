import { getToken } from '@/services/authService';
import { apiClient } from '@/lib/apiClient';
import { useLocale } from '@/contexts/locale';
import { Link, useNavigate } from 'react-router-dom';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { observeOfflineGps, offlineGpsCounts } from '@/services/offlineTripSync';
import { MapPin, Route, Car, CloudUpload, TriangleAlert, History, Users } from 'lucide-react';
import { MapGridBackdrop } from '@/components/common/MapGridBackdrop';
import { Entrance } from '@/components/common/Entrance';
import { NearbyServices } from '@/components/dashboard/NearbyServices';
import { StatCard } from '@/components/dashboard/StatCard';
import { Button } from '@/components/ui/button';
import { vehicleAccessEnabled } from '@/services/vehicleAccess';
import '@/components/dashboard/holidayLights.css';

type DashboardSummary = {
  trips_today: number;
  logged_km_today: number;
  active_owned_vehicles: number;
  mismatch_warnings_today: number;
};

const holidayStart = Date.parse('2026-12-18T00:00:00+07:00');
const holidayEnd = Date.parse('2027-01-01T00:00:00+07:00');
const holidayIsActive = () => Date.now() >= holidayStart && Date.now() < holidayEnd;
const holidayLights = ['9%', '23%', '37%', '51%', '65%', '79%', '91%'];

export default function DashboardPage() {
  const { t, language } = useLocale();
  const navigate = useNavigate();
  const owner = useAuth().user?.id;
  const connected = useSyncExternalStore(observeOfflineGps, () => navigator.onLine);
  const [dashboard, setDashboard] = useState<{ owner: string; value: DashboardSummary | null } | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [holiday, setHoliday] = useState(holidayIsActive);
  useEffect(() => {
    let timer = 0;
    function refreshHoliday() {
      const now = Date.now();
      setHoliday(holidayIsActive());
      window.clearTimeout(timer);
      const next = now < holidayStart ? holidayStart : holidayEnd;
      if (next > now) timer = window.setTimeout(refreshHoliday, Math.min(next - now, 2_147_483_647));
    }
    refreshHoliday();
    document.addEventListener('visibilitychange', refreshHoliday);
    return () => { window.clearTimeout(timer); document.removeEventListener('visibilitychange', refreshHoliday); };
  }, []);
  useEffect(() => {
    const token = getToken();
    if (!owner || !token || !connected) return;
    const controller = new AbortController();
    let request = false;
    const load = () => {
      if (request || document.hidden) return;
      request = true;
      void apiClient.get<DashboardSummary>('/trips/dashboard-summary', token, {
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
      }).then(value => {
        if (!Object.values(value).length || !['trips_today', 'logged_km_today', 'active_owned_vehicles', 'mismatch_warnings_today']
          .every(key => Number.isFinite(value[key as keyof DashboardSummary]))) throw new Error('Invalid dashboard summary');
        if (!controller.signal.aborted && getToken() === token) setDashboard({ owner, value });
      }).catch(() => {
        if (!controller.signal.aborted && getToken() === token) setDashboard({ owner, value: null });
      }).finally(() => { request = false; });
    };
    load();
    const timer = window.setInterval(load, 45_000);
    window.addEventListener('focus', load);
    document.addEventListener('visibilitychange', load);
    return () => {
      controller.abort(); window.clearInterval(timer);
      window.removeEventListener('focus', load); document.removeEventListener('visibilitychange', load);
    };
  }, [connected, owner, refresh]);
  const [queue, setQueue] = useState<{ owner: string; count: number } | null>(null);
  useEffect(() => {
    if (!owner) return;
    let live = true;
    const update = () => void offlineGpsCounts(owner).then(({ queued }) => {
      if (live) setQueue({ owner, count: queued });
    }).catch(() => { if (live) setQueue(null); });
    update();
    const release = observeOfflineGps(update);
    return () => { live = false; release(); };
  }, [owner]);

  const summary = dashboard && dashboard.owner === owner ? dashboard.value : undefined;
  const number = Intl.NumberFormat(language === 'vi' ? 'vi-VN' : 'en', { maximumFractionDigits: 1 });
  const stat = (value: number | undefined) => value === undefined ? '—' : number.format(value);
  const metrics = [
    { title: t('Chuyến đi hôm nay', 'Trips today'), value: stat(summary?.trips_today), icon: Route, href: '/trip-history',
      detail: summary ? t('Quãng đường đã ghi', 'Logged distance') + ' · ' + number.format(summary.logged_km_today) + ' km' : '' },
    { title: t('Xe của tôi đang hoạt động', 'Active vehicles I own'), value: stat(summary?.active_owned_vehicles), icon: Car, href: '/vehicles' },
    { title: t('Cảnh báo sai lệch hôm nay', 'Vehicle mismatch alerts today'), value: stat(summary?.mismatch_warnings_today), icon: TriangleAlert, href: '/trip-history' },
    { title: t('Điểm GPS chờ đồng bộ', 'GPS points waiting to sync'), value: queue?.owner === owner ? stat(queue?.count) : '—', icon: CloudUpload, href: '/offline-sync' },
  ];
  const networkStatus = !connected ? t('Thiết bị ngoại tuyến', 'Device offline') :
    summary ? t('Có mạng · Đã kết nối API', 'Network and API connected') :
    summary === null ? t('Có mạng · API chưa phản hồi', 'Network available · API unavailable') :
    t('Có mạng · Đang kiểm tra API', 'Network available · Checking API');
  const shortcuts = [
    { to: '/vehicles', label: t('Phương tiện', 'Vehicles'), Icon: Car },
    { to: '/trip-history', label: t('Lịch sử', 'History'), Icon: History },
    ...(vehicleAccessEnabled ? [{ to: '/connections', label: t('Danh bạ', 'Contacts'), Icon: Users }] : []),
  ];

  return (
    <div className="relative min-h-full w-full min-w-0">
      <MapGridBackdrop className="opacity-70" withRadar={false} />

      <div className="@container relative z-10 mx-auto flex w-full min-w-0 max-w-5xl flex-col gap-6 px-3 py-6 [overflow-wrap:anywhere] sm:px-6 lg:px-8">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1 basis-64">
            <h1 className="text-2xl font-semibold text-white">Dashboard</h1>
            <p className="mt-1 text-sm text-slate-400">{t("Sẵn sàng cho hành trình thông minh tiếp theo.", "Ready for your next journey.")}</p>
          </div>
          <p role="status" className={'rounded-full border px-3 py-1 text-xs font-medium ' +
            (connected && summary ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200' : 'border-amber-300/30 text-amber-100')}>
            {networkStatus}
          </p>
        </div>

        {/* Hero: Chuyến đi */}
        <Entrance
          className={'relative min-w-0 overflow-hidden rounded-2xl border border-cyan-400/20 bg-slate-900/50 p-4 backdrop-blur-xl sm:p-6 ' + (holiday ? 'dashboard-holiday-hero' : '')}
          from={{ opacity: 0, y: 14 }}
          duration={0.4}
        >
          {holiday && <div data-testid="dashboard-holiday-lights" className="dashboard-holiday-wire md:hidden" aria-hidden="true">
            {holidayLights.map(left => <span key={left} style={{ left }} />)}
          </div>}
          <div className="relative z-10 min-w-0 max-w-md">
            <h2 className="text-xl font-semibold text-white">
              {holiday && <span className="dashboard-holiday-heading md:hidden">{t('Chuyến đi mùa lễ', 'Holiday journeys')}</span>}
              <span className={holiday ? 'hidden md:inline' : ''}>{t('Chuyến đi', 'Journey')}</span>
            </h2>
            {holiday && <p className="dashboard-holiday-message mt-2 text-sm md:hidden">{t('Chúc bạn lên đường bình an.', 'Wishing you a safe journey.')}</p>}
            <p className={'mt-2 text-sm text-cyan-100/60 ' + (holiday ? 'hidden md:block' : '')}>
              {t("Theo dõi hành trình, phương tiện và cảnh báo an toàn theo thời gian thực.", "Follow your trip, vehicle and safety alerts in real time.")}
            </p>
            <Button
              onClick={() => navigate('/start-trip?start=1')}
              className="dashboard-trip-action mt-5 h-auto min-h-11 w-full max-w-full whitespace-normal border-0 bg-gradient-to-r from-cyan-400 to-emerald-400 font-semibold text-slate-950 shadow-[0_0_20px_rgba(34,211,238,0.35)] [overflow-wrap:anywhere] hover:from-cyan-300 hover:to-emerald-300 sm:w-auto"
            >
              <MapPin aria-hidden="true" className="h-4 w-4" /> {t('Bắt đầu chuyến đi', 'Start a trip')}
            </Button>
          </div>

          {/* Visual route/radar bên phải */}
          <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-1/2 md:block">
            <MapGridBackdrop />
          </div>
        </Entrance>

        {holiday && <nav aria-label={t('Truy cập nhanh', 'Quick links')} className="md:hidden">
          <ul className="grid auto-cols-fr grid-flow-col gap-2">
            {shortcuts.map(({ to, label, Icon }) => <li key={to} className="min-w-0">
              <Link to={to} className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl border border-slate-600/70 bg-slate-900 px-1 py-2 text-center text-xs font-medium text-slate-100 hover:border-cyan-300/60 focus-visible:outline-2 focus-visible:outline-cyan-300">
                <Icon aria-hidden="true" className="size-4 shrink-0 text-cyan-200" />{label}
              </Link>
            </li>)}
          </ul>
        </nav>}

        <NearbyServices />

        {/* Stat cards */}
        <div className="grid min-w-0 grid-cols-1 gap-4 @min-[28rem]:grid-cols-2 @min-[56rem]:grid-cols-4">
          {metrics.map(item => <Link key={item.title} to={item.href} className="rounded-xl focus-visible:outline-2 focus-visible:outline-cyan-300">
            <StatCard label={item.title} value={item.value} Icon={item.icon} detail={item.detail} />
          </Link>)}
        </div>
        {connected && summary === null && <p className="text-sm text-slate-300">
          {t('Chưa tải được số liệu máy chủ.', 'Server metrics are unavailable.')}{' '}
          <button type="button" className="min-h-11 text-cyan-100 underline" onClick={() => setRefresh(value => value + 1)}>{t('Tải lại', 'Retry')}</button>
        </p>}
        {!connected && dashboard?.value && <p className="text-xs text-slate-300">{t('Số liệu máy chủ từ lần tải gần nhất.', 'Showing the last server metrics received.')}</p>}
      </div>
    </div>
  );
}
