import { findJunction, junctionTracker } from '@/services/roadJunction';
import { apiClient } from '@/lib/apiClient';
import { getToken } from '@/services/authService';
import { maskFrom, sendRoad, states, syncRoad, type Pin } from '@/services/roadCloud';
import { useEffect, useState, useMemo, useCallback, useRef, type RefObject } from 'react';
import { Marker } from 'react-map-gl/maplibre';
import type { MotionSample } from '@/services/deviceMotion';
import type { RoadObject } from '@/services/roadObjectDetector';
import {
  transact,
  compare,
  detector,
  proof,
  record,
  labels,
  locate,
  parseExtract,
  type Book,
  type Mark,
  type Source,
} from '@/services/roadMemory';

export function RoadPins({ uid, tripId, motion }: { uid: string; tripId: string; motion: MotionSample | null }) {
  const [pins, showPins] = useState<Pin[]>([]);
  const latest = useRef(motion);
  latest.current = motion;
  useEffect(() => {
    const controller = new AbortController();
    let enabled = false,
      loading = false;
    async function fetchPins() {
      const fix = latest.current?.fix;
      if (!enabled || document.hidden || loading || !fix || fix.accuracy > 50 || Date.now() - fix.timestamp > 15000) {
        if (!enabled || !fix || Date.now() - fix.timestamp > 15000) showPins([]);
        return;
      }
      loading = true;
      try {
        const result = await sendRoad<Pin[]>(
          'nearby',
          { tripId, lat: fix.latitude, lng: fix.longitude },
          controller.signal,
        );
        if (enabled) showPins(result);
      } catch {
        showPins([]);
      } finally {
        loading = false;
      }
    }
    function toggle(event: Event) {
      const d = (event as CustomEvent).detail;
      if (d.tripId !== tripId) return;
      enabled = d.enabled;
      void fetchPins();
    }
    window.addEventListener('road-pins', toggle);
    const id = setInterval(() => void fetchPins(), 20000);
    return () => {
      controller.abort();
      clearInterval(id);
      window.removeEventListener('road-pins', toggle);
    };
  }, [tripId]);
  const [marks, set] = useState<Mark[]>([]);
  useEffect(() => {
    let live = true;
    const load = () => {
      void transact(uid)
        .then((b) => {
          if (live) set(b.marks.filter((m) => m.verified && compare(b, m, m.kind, Date.now()) !== 'known'));
        })
        .catch(() => {
          if (live) set([]);
        });
    };
    load();
    window.addEventListener('road-memory', load);
    const id = setInterval(load, 60000);
    return () => {
      live = false;
      clearInterval(id);
      window.removeEventListener('road-memory', load);
    };
  }, [uid]);
  return (
    <>
      {pins.map((p) => (
        <Marker key={p.id} longitude={p.lng} latitude={p.lat} anchor="bottom">
          <span className="pointer-events-none rounded bg-teal-900 px-1 text-xs text-white">
            ✓ {labels[p.kind]} · Đã xác thực
          </span>
        </Marker>
      ))}
      {marks.map((m) => (
        <Marker key={m.id} latitude={m.lat} longitude={m.lng} anchor="bottom">
          <span
            className="pointer-events-none rounded bg-slate-950 px-1 text-xs text-cyan-100"
            title="Mốc cá nhân · vị trí quan sát"
          >
            ◇ {labels[m.kind]}
          </span>
        </Marker>
      ))}
    </>
  );
}

type Frame = { at: number; objects: RoadObject[]; width: number; height: number };
const button = 'rounded-md border border-cyan-300/40 px-2 py-2 text-cyan-100';
export function RoadMemory({
  onStatus,
  tripId,
  uid,
  motion,
  frame,
  video,
}: {
  onStatus: (text: string) => void;
  uid: string;
  motion: MotionSample | null;
  frame: Frame | null;
  tripId?: string;
  video: RefObject<HTMLVideoElement | null>;
}) {
  const [enabled, enable] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [share, setShare] = useState(false);
  const [nearby, setNearby] = useState(false);
  const [warning, warn] = useState('');
  const [book, set] = useState<Book>();
  const [notice, say] = useState('');
  const [preview, show] = useState<string>();
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const latest = useRef({motion, frame});
  latest.current = {motion, frame};
  const [feedback, signal] = useState('');
  useEffect(() => {
    onStatus(enabled ? feedback || 'Đang ghi mốc' : 'Ghi mốc tắt');
    const id = setTimeout(() => signal(''), 3200);
    return () => { clearTimeout(id); onStatus(''); };
  }, [enabled, feedback, onStatus]);
  const scan = useMemo(() => (enabled ? detector() : null), [enabled]);
  const seenFrame = useRef<number | undefined>(undefined);
  const last = useRef(-Infinity);
  const edit = useCallback(
    async (change?: (b: Book) => string) => {
      let msg = '';
      try {
        const result = await transact(
          uid,
          change
            ? (b) => {
                msg = change(b);
              }
            : undefined,
        );
        set(result);
        say(msg);
        if (change) window.dispatchEvent(new Event('road-memory'));
      } catch {
        say('Không mở được kho hoặc thiết bị đã đầy.');
        signal('Không lưu được mốc');
      }
    },
    [uid],
  );
  const save = useCallback(async (kind: 'stop' | 'light' | 'tjunction', spot: NonNullable<ReturnType<typeof locate>>, image?: string) => {
    const shared = share && tripId ? { ...spot, kind, mask: await maskFrom(image), id: crypto.randomUUID(), state: 'waiting' as const } : undefined;
    await edit((b) => {
      const result = record(b, spot, kind, image, shared);
      const message = labels[kind] + ' · ' + (result === 'saved' ? 'Đã lưu trên máy' : messages[result]);
      signal(message);
      return message;
    });
    if (shared) window.dispatchEvent(new Event('road-upload'));
  }, [share, tripId, edit]);

  useEffect(() => {
    if (!scan || !frame || document.hidden || performance.now() - frame.at > 850 || frame.at - last.current < 6000)
      return;
    if (seenFrame.current === frame.at) return;
    seenFrame.current = frame.at;
    const box = scan(frame.objects, frame.at);
    if (!box) return;
    const spot = locate(motion, Date.now());
    const v = video.current;
    if (!spot) { signal('Đã thấy biển hoặc đèn · Chờ GPS và hướng'); return; }
    if (!v || v.videoWidth !== frame.width || v.videoHeight !== frame.height) return;
    last.current = frame.at;
    void save(box.kind === 'stop sign' ? 'stop' : 'light', spot, proof(v, box, frame.objects));
  }, [scan, frame, video, motion, save]);

  useEffect(() => {
    if (!enabled) return;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', {willReadFrequently: true});
    if (!ctx) return;
    const track = junctionTracker();
    let time = -1, savedAt = -Infinity;
    const id = setInterval(() => {
      const v = video.current, now = performance.now();
      const {motion, frame} = latest.current;
      if (!v || !frame || now-frame.at > 850 || document.hidden || v.paused || v.readyState < 2 ||
          v.currentTime === time || v.videoWidth !== frame.width || v.videoHeight !== frame.height ||
          now-savedAt < 6000) return;
      time = v.currentTime;
      const scale = Math.min(1,640/frame.width,1280/frame.height);
      const w = Math.round(frame.width*scale), h = Math.round(frame.height*scale*.75);
      if (canvas.width !== w || canvas.height !== h) {canvas.width=w;canvas.height=h;track(null,now);}
      try {
        ctx.drawImage(v,0,0,w,frame.height*scale);
        const found = findJunction(ctx.getImageData(0,0,w,h).data,w,h);
        const confirmed = track(found,now);
        if (!found || !confirmed) return;
        const spot = locate(motion,Date.now());
        if (!spot) {signal('Biển chữ T · Chờ GPS và hướng');return;}
        savedAt=now;
        const box = {kind:'tjunction' as const,x:found.x/scale,y:found.y/scale,width:found.width/scale,height:found.height/scale};
        void save('tjunction',spot,proof(v,box,frame.objects));
      } catch { track(null,now); signal('Không đọc được ảnh biển chữ T'); }
    },160);
    return () => { clearInterval(id);canvas.width=canvas.height=0; };
  }, [enabled,save,video]);
  useEffect(() => {
    if (!tripId || !nearby) return;
    const toggle = (enabled: boolean) =>
      window.dispatchEvent(new CustomEvent('road-pins', { detail: { tripId, enabled } }));
    toggle(true);
    return () => {
      toggle(false);
    };
  }, [nearby, tripId]);
  useEffect(() => {
    if (!share || !enabled || !tripId) return;
    const controller = new AbortController();
    let running = false;
    const run = async () => {
      if (running || document.hidden || !navigator.onLine) return;
      running = true;
      setSyncing(true);
      try {
        await syncRoad(uid, tripId, controller.signal);
        if (!controller.signal.aborted) {
          set(await transact(uid));
          warn('');
        }
      } catch {
        if (!controller.signal.aborted) warn('Chưa đồng bộ được. Mốc riêng vẫn lưu trên máy.');
      } finally {
        running = false;
        setSyncing(false);
      }
    };
    void run();
    const timer = setInterval(() => void run(), 30000);
    window.addEventListener('online', run);
    window.addEventListener('road-upload', run);
    return () => {
      controller.abort();
      clearInterval(timer);
      window.removeEventListener('online', run);
      window.removeEventListener('road-upload', run);
    };
  }, [enabled, share, tripId, uid]);
  async function withdraw(m: Mark) {
    try {
      for (const c of m.shared ?? []) await sendRoad('withdraw', { id: c.id });
      await edit((b) => {
        const item = b.marks.find((x) => x.id === m.id);
        if (item) item.shared = item.shared?.filter((c) => !m.shared?.some((t) => t.id === c.id));
        return 'Đã thu hồi đóng góp.';
      });
    } catch {
      say('Chưa thu hồi được. Kiểm tra kết nối và thử lại.');
    }
  }
  async function load(file: File, source: Source) {
    try {
      if (file.size > 3000000) throw Error();
      const data = parseExtract(await file.text(), source, Date.now());
      await edit((b) => {
        b.sources[source] = data;
        return 'Đã đối chiếu lại kho.';
      });
    } catch {
      say('Tệp lỗi, sai nguồn hoặc quá 30 ngày.');
    }
  }
  const stopped = motion?.speedKmh != null && motion.speedKmh <= 1 && !!locate(motion, Date.now(), true);
  return (
    <details
      className="my-2 border-y border-cyan-200/20 py-2"
      onToggle={(e) => {
        e.stopPropagation();
        if (e.currentTarget.open) void edit();
      }}
    >
      <summary className="cursor-pointer text-cyan-200">Mốc đường riêng · {enabled ? 'Đang ghi' : 'Tắt'}</summary>
      <div className="mt-2 max-h-[36dvh] space-y-2 overflow-auto text-xs">
        <p>Lưu trên máy theo tài khoản. Chỉ thao tác khi đã dừng xe.</p>
        <label className="flex gap-2">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => {
              enable(e.target.checked);
              setShare(false);
            }}
          />
          Ghi GPS và ảnh lọc màu của biển STOP, đèn giao thông và biển chữ T (thử nghiệm) trong chuyến này
        </label>
        {tripId && (
          <div className="space-y-2">
            <label className="flex gap-2">
              <input type="checkbox" checked={nearby} onChange={(e) => setNearby(e.target.checked)} />
              Gửi vị trí đến NovaWay để xem mốc đã xác thực trong 1 km
            </label>
            {enabled && (
              <label className="flex gap-2">
                <input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} />
                Đóng góp GPS, thời điểm, hướng và ảnh lọc màu cho NovaWay, gồm lượt chờ gửi trong 24 giờ. Vùng lân cận
                được đối chiếu với OpenStreetMap và Mapillary. Mốc đã xác thực sẽ hiện cho người khác trong tối đa 180
                ngày.
              </label>
            )}
            <p>
              ©{' '}
              <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
                OpenStreetMap contributors
              </a>{' '}
              · Mapillary
            </p>
            <p role="status">{warning}</p>
            <p>
              Mốc mới chỉ hiện công khai khi có 4 tài khoản ghi nhận cùng loại trong 25 m, cùng hướng (±30°). Nếu người
              ghi nhận đầu tiên đạt 80 điểm uy tín, cần 3 tài khoản. Mỗi tài khoản chỉ tính một lần. Uy tín tăng 10 điểm
              mỗi mốc đủ 4 tài khoản, giảm 10 điểm mỗi lượt bị từ chối. Chỉ tính dữ liệu còn hiệu lực.
            </p>
            {stopped && <Reviewer />}
          </div>
        )}
        {enabled && !locate(motion, Date.now()) && <p>Chờ GPS mới, sai số ≤ 15 m và có hướng di chuyển.</p>}
        <p role="status">{notice}</p>
        {stopped && (
          <div className="flex gap-2">
            {(['pothole', 'flood'] as const).map((k) => (
              <button
                key={k}
                type="button"
                className={button}
                onClick={() => {
                  const p = locate(motion, Date.now(), true);
                  if (p) void edit((b) => messages[record(b, p, k)]);
                }}
              >
                + {labels[k]} tại đây
              </button>
            ))}
          </div>
        )}
        {book && (
          <>
            <details>
              <summary>Đối chiếu GeoJSON trên máy</summary>
              {(['osm', 'mapillary'] as const).map((s) => (
                <label key={s} className="block">
                  {s === 'osm' ? 'OpenStreetMap' : 'Mapillary'} · {book.sources[s]?.points.length ?? 'Chưa nhập'}
                  <input
                    className="block w-full"
                    type="file"
                    accept=".geojson,.json"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void load(file, s);
                      e.target.value = '';
                    }}
                  />
                </label>
              ))}
            </details>
            <p>{book.marks.length} mốc · Tọa độ nơi quan sát</p>
            {book.marks.map((m) => {
              const latest = m.shared?.at(-1);
              const status = compare(book, m, m.kind, Date.now());
              return (
                <section key={m.id} className="space-y-1 border-t border-white/20 py-2">
                  {m.shared?.length ? (
                    <div>
                      <p>Kho chung · {states[m.shared.at(-1)!.state]}</p>
                      <p>
                        {latest?.required && latest.required > 1 ? (
                          <>
                            Đồng thuận {latest.votes}/{latest.required} tài khoản ·{' '}
                          </>
                        ) : null}
                        {latest?.trust != null ? (
                          <>
                            Uy tín của bạn {latest.trust}/100
                            <br />
                          </>
                        ) : null}
                        OSM · {checkText(m.shared.at(-1)?.osm)} / Mapillary · {checkText(m.shared.at(-1)?.mapillary)}
                      </p>
                      <button disabled={syncing} type="button" className={button} onClick={() => void withdraw(m)}>
                        Thu hồi đóng góp
                      </button>
                    </div>
                  ) : null}
                  <b>
                    Trên máy · {labels[m.kind]} ·{' '}
                    {
                      { known: 'Đã có trong nguồn', pending: 'Chờ đối chiếu', missing: 'Thiếu trong hai bản trích' }[
                        status
                      ]
                    }
                  </b>
                  <p>
                    {m.lat.toFixed(5)}, {m.lng.toFixed(5)} · ±{Math.ceil(m.accuracy)} m{' '}
                    {m.heading !== null && ' · ' + Math.round(m.heading) + '°'}
                  </p>
                  <p>
                    {new Date(m.last).toLocaleString('vi-VN')} · {m.photos.length} ảnh
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {status !== 'known' && (
                      <button
                        className={button}
                        type="button"
                        onClick={() =>
                          void edit((b) => {
                            const target = b.marks.find((t) => t.id === m.id);
                            if (target) target.verified = !m.verified;
                            return target?.verified ? 'Đã hiện trên bản đồ.' : 'Đã ẩn.';
                          })
                        }
                      >
                        {m.verified ? 'Ẩn mốc' : 'Xác nhận và hiện trên bản đồ'}
                      </button>
                    )}
                    <button
                      type="button"
                      className={button}
                      onClick={() =>
                        void edit((b) => {
                          if (b.marks.find((t) => t.id === m.id)?.shared?.length)
                            return 'Hãy thu hồi đóng góp trước khi xóa.';
                          b.marks = b.marks.filter((t) => t.id !== m.id);
                          return 'Đã xóa mốc và ảnh.';
                        })
                      }
                    >
                      Xóa
                    </button>
                    {m.photos.length > 0 && (
                      <button
                        type="button"
                        className={button}
                        onClick={() => {
                          clearTimeout(timer.current);
                          show(m.id);
                          timer.current = window.setTimeout(() => show(undefined), 3000);
                        }}
                      >
                        Xem ảnh 3 giây
                      </button>
                    )}
                  </div>
                  {preview === m.id && (
                    <div className="flex gap-1">
                      {m.photos.map((p) => (
                        <img
                          key={p.at}
                          alt="Ảnh lọc màu"
                          title={new Date(p.at).toLocaleString()}
                          width={48}
                          height={48}
                          src={p.image}
                        />
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
          </>
        )}
      </div>
    </details>
  );
}
const messages = {
  saved: 'Đã lưu để bạn kiểm tra.',
  known: 'Nguồn đã có mốc gần đây.',
  duplicate: 'Đã ghi gần đây.',
  full: 'Đã đủ 500 mốc.',
};

function checkText(value?: string) {
  return value === 'hit'
    ? 'Có mốc'
    : value === 'miss'
      ? 'Chưa thấy'
      : value === 'unknown'
        ? 'Chưa có phản hồi hợp lệ'
        : 'Chưa gửi';
}

type ReviewItem = Pin & { owner: string; observed_at: string; accuracy: number; mask: string | null };
function Reviewer() {
  const [list, setList] = useState<ReviewItem[]>([]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  async function refresh(item?: ReviewItem, approve?: boolean) {
    const token = getToken();
    if (!token || busy) return;
    setBusy(true);
    try {
      if (item) await sendRoad('review', { id: item.id, owner: item.owner, approve });
      const rows = await apiClient.get<ReviewItem[]>('/road-memory/queue', token);
      if (getToken() !== token) return;
      setList(rows);
      setMsg(rows.length ? 'Chỉ loại quan sát đã kiểm tra và xác định sai.' : 'Không có quan sát cần rà soát.');
    } catch {
      setList([]);
      setMsg('Không thể truy cập hàng duyệt. Cần quyền kiểm duyệt NovaWay.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <details>
      <summary>Kiểm duyệt viên</summary>
      <button type="button" className={button} disabled={busy} onClick={() => void refresh()}>
        Tải hàng duyệt
      </button>
      <p>{msg}</p>
      {list.map((m) => (
        <div key={m.owner + m.id} className="my-2 border-t border-white/20 py-1">
          <b>
            {labels[m.kind]} · {new Date(m.observed_at).toLocaleString('vi-VN')}
          </b>
          <p>
            {m.lat.toFixed(5)}, {m.lng.toFixed(5)} · ±{Math.ceil(m.accuracy)} m · {Math.round(m.heading ?? 0)}°
          </p>
          {m.mask && (
            <svg width="72" height="72" viewBox="0 0 48 48" aria-label="Ảnh lọc màu" className="bg-black">
              <path
                fill="white"
                d={Array.from(m.mask, (h) => parseInt(h, 16).toString(2).padStart(4, '0'))
                  .join('')
                  .split('')
                  .map((bit, i) => (bit === '1' ? 'M' + (i % 48) + ' ' + Math.floor(i / 48) + 'h1v1h-1z' : ''))
                  .join('')}
              />
            </svg>
          )}
          <button className={button} type="button" disabled={busy} onClick={() => void refresh(m, false)}>
            Từ chối
          </button>
        </div>
      ))}
    </details>
  );
}
