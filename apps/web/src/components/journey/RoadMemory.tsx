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

export function RoadPins({ uid }: { uid: string }) {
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
  uid,
  motion,
  frame,
  video,
}: {
  uid: string;
  motion: MotionSample | null;
  frame: Frame | null;
  video: RefObject<HTMLVideoElement | null>;
}) {
  const [enabled, enable] = useState(false);
  const [book, set] = useState<Book>();
  const [notice, say] = useState('');
  const [preview, show] = useState<string>();
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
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
      }
    },
    [uid],
  );
  useEffect(() => {
    if (!scan || !frame || document.hidden || performance.now() - frame.at > 850 || frame.at - last.current < 6000)
      return;
    if (seenFrame.current === frame.at) return;
    seenFrame.current = frame.at;
    const box = scan(frame.objects, frame.at);
    if (!box) return;
    const spot = locate(motion, Date.now());
    const v = video.current;
    if (!spot || !v || v.videoWidth !== frame.width || v.videoHeight !== frame.height) return;
    last.current = frame.at;
    const image = proof(v, box, frame.objects);
    void edit((b) => messages[record(b, spot, box.kind === 'stop sign' ? 'stop' : 'light', image)]);
  }, [scan, frame, video, edit, motion]);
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
          <input type="checkbox" checked={enabled} onChange={(e) => enable(e.target.checked)} />
          Ghi GPS và ảnh lọc màu của biển STOP, đèn giao thông trong chuyến này
        </label>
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
              const status = compare(book, m, m.kind, Date.now());
              return (
                <section key={m.id} className="space-y-1 border-t border-white/20 py-2">
                  <b>
                    {labels[m.kind]} ·{' '}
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
