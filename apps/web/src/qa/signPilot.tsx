import { SignCoveragePanel } from './SignCoveragePanel';
import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  anchor,
  bearing,
  end,
  inspect,
  labels,
  meters,
  pilotSource,
  prune,
  route,
  record,
  transact,
  type Ledger,
  type Observation,
} from './signLedger';
import {
  evaluateRoadSafety,
  type SafetyAlert,
  type SafetyVehicle,
} from '@/services/roadSafety';
import { crop, start } from './signCamera';
import './signPilot.css';

if (
  !import.meta.env.DEV ||
  !['localhost', '127.0.0.1'].includes(location.hostname)
)
  throw Error('Local pilot only');
function point(at: number) {
  const { edgeIndex: i, fraction: f } = anchor(at);
  const [lat, lng] = route.points[i],
    b = route.points[i + 1];
  return [
    32 + (lng - 106.6854315 + (b[1] - lng) * f) * 360000,
    254 - (lat - 10.8190534 + (b[0] - lat) * f) * 360000,
  ];
}
function Pilot() {
  const [data, set] = useState<Ledger>({ markers: [], images: [] });
  const [message, notify] = useState('Chỉ khảo sát khi đã dừng an toàn.');
  const [batch, show] = useState<ReturnType<typeof inspect>>();
  const [source, choose] = useState('Khảo sát thủ công');
  const [kind, select] = useState<Observation['kind']>('stop');
  const [at, place] = useState(55),
    [progress, move] = useState(0);
  const [vehicle, drive] = useState<SafetyVehicle>('scooter');
  const [time, date] = useState(''),
    [photo, attach] = useState(false);
  const [alert, cue] = useState<SafetyAlert>();
  const [active, run] = useState(false);
  const video = useRef<HTMLVideoElement>(null),
    canvas = useRef<HTMLCanvasElement>(null);
  const camera = useRef<AbortController | null>(null),
    seen = useRef(new Set<string>());
  const confirmed = useRef<HTMLInputElement>(null);
  function stop() {
    camera.current?.abort();
    camera.current = null;
  }
  function clear() {
    canvas.current!.width = 0;
    attach(false);
    confirmed.current!.checked = false;
  }
  function fail(e: unknown) {
    notify(e instanceof Error ? e.message : 'Lỗi lưu dữ liệu');
  }
  useEffect(() => {
    function clean() {
      void transact((d) => prune(d, Date.now()))
        .then(set)
        .catch(fail);
    }
    clean();
    const id = setInterval(clean, 60000);
    function hide() {
      if (document.hidden) {
        stop();
        clear();
        run(false);
        cue(undefined);
      }
    }
    document.addEventListener('visibilitychange', hide);
    return () => {
      stop();
      clearInterval(id);
      document.removeEventListener('visibilitychange', hide);
    };
  }, []);
  function capture(box?: Parameters<typeof crop>[2]) {
    try {
      crop(video.current!, canvas.current!, box);
      stop();
      attach(true);
      confirmed.current!.checked = false;
      if (box) select('stop');
      choose(box ? 'Camera · STOP' : 'Camera · thủ công');
      date(new Date().toISOString());
      notify('Chạm để che từng vùng riêng tư trước khi duyệt.');
    } catch (e) {
      fail(e);
    }
  }
  function open() {
    stop();
    clear();
    const c = new AbortController();
    camera.current = c;
    void start(video.current!, c.signal, capture, () =>
      notify('Không mở được bộ nhận diện'),
    ).catch(fail);
  }
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => move((v) => Math.min(end, v + 1)), 200);
    return () => clearInterval(timer);
  }, [active]);
  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    void pilotSource(data)
      .load(route, controller.signal)
      .then((c) => {
        if (controller.signal.aborted) return;
        const edge = route.edges[anchor(progress).edgeIndex],
          now = Date.now();
        const result = evaluateRoadSafety(
          route,
          c,
          {
            routeDistanceM: progress,
            timestamp: now,
            accuracyM: 3,
            heading: bearing(progress),
            roadLinkId: edge.roadLinkId,
            layer: edge.layer,
            confidence: 1,
          },
          vehicle,
          now,
          'fixture',
        );
        const valid = result.alerts.filter(
          (a) => a.distanceM > 0 && a.distanceM <= 100,
        );
        if (progress >= end) {
          run(false);
          cue(undefined);
          return;
        }
        if (alert && valid.some((a) => a.event.id === alert.event.id)) return;
        const next = valid.find((a) => !seen.current.has(a.event.id));
        if (next) seen.current.add(next.event.id);
        cue(next);
      });
    return () => controller.abort();
  }, [progress, data, vehicle, active, alert]);
  useEffect(() => {
    if (!alert) return;
    const timer = setTimeout(() => cue(undefined), 3000);
    return () => clearTimeout(timer);
  }, [alert]);
  const proof = data.images.find(
    (p) => p.markerId === alert?.event.id && p.until > Date.now(),
  );
  const visible = data.markers.filter(
    (m) => m.vehicle === vehicle && m.until > Date.now(),
  );
  return (
    <>
      <header>NovaWay　/　SIGN　·　Thử nghiệm cục bộ</header>
      <h1>Kho mốc và ảnh đường bộ</h1>
      <div className="grid">
        <section>
          <h2>Đường Lê Lợi · TP.HCM</h2>
          <small>Phát lại mô phỏng · Hướng đông bắc · Tầng mặt đường</small>
          <div className="map">
            <svg viewBox="0 0 260 290" aria-label="Sơ đồ tuyến khảo sát">
              <polyline
                points={meters.map((m) => point(m).join(',')).join(' ')}
                stroke="#268197"
                strokeWidth="12"
                fill="none"
              />
              {visible.map((m) => (
                <g key={m.id} transform={'translate(' + point(m.at) + ')'}>
                  <circle r="7" fill="#ffbd52" />
                  <text x="-10" textAnchor="end" fill="white" fontSize="10">
                    {labels[m.kind]}
                  </text>
                </g>
              ))}
              <circle
                cx={point(progress)[0]}
                cy={point(progress)[1]}
                r="6"
                fill="#18f2de"
                stroke="white"
              />
            </svg>
            {alert && (
              <aside role="status">
                {proof && <img src={proof.jpeg} alt="Ảnh ghi nhận trước đó" />}
                <b>
                  {alert.event.label} ·{' '}
                  {Math.ceil(
                    meters[alert.event.anchor.edgeIndex] +
                      alert.event.anchor.fraction *
                        (meters[alert.event.anchor.edgeIndex + 1] -
                          meters[alert.event.anchor.edgeIndex]) -
                      progress,
                  )}{' '}
                  m
                </b>
                {proof && (
                  <small>
                    Ảnh ghi nhận trước đó ·{' '}
                    {new Date(proof.time).toLocaleString('vi')}
                  </small>
                )}
              </aside>
            )}
          </div>
          <small>
            ©{' '}
            <a href="https://www.openstreetmap.org/copyright">
              OpenStreetMap contributors · ODbL
            </a>{' '}
            · {progress.toFixed(0)} / {end.toFixed(0)} m
          </small>
          <button
            disabled={active}
            onClick={() => {
              seen.current.clear();
              move(0);
              run(true);
            }}
          >
            Phát lại tuyến
          </button>
          <button
            onClick={() => {
              run(false);
              cue(undefined);
              move(0);
            }}
          >
            Dừng
          </button>
          <h2>Mốc đã duyệt · {visible.length}</h2>
          {visible.map((m) => (
            <article key={m.id}>
              <b>
                {labels[m.kind]} {m.kind === 'speed' ? m.speed + ' km/h' : ''} ·{' '}
                {m.at} m
              </b>
              <small>
                {m.sources.join(', ')} · Hết hạn{' '}
                {new Date(m.until).toLocaleString('vi')}
              </small>
              {data.images
                .filter((p) => p.markerId === m.id)
                .map((p) => (
                  <img
                    key={p.id}
                    src={p.jpeg}
                    alt={new Date(p.time).toLocaleString('vi')}
                  />
                ))}
              <button
                disabled={active}
                onClick={() =>
                  void transact((d) =>
                    prune(
                      { ...d, markers: d.markers.filter((x) => x.id !== m.id) },
                      Date.now(),
                    ),
                  )
                    .then(set)
                    .catch(fail)
                }
              >
                Xóa mốc và ảnh
              </button>
            </article>
          ))}
        </section>
        <section>
          <SignCoveragePanel key={vehicle} markers={visible} />
          <h2>Đối chiếu nguồn</h2>
          <label>
            OSM JSON hoặc Mapillary GeoJSON
            <input
              type="file"
              accept=".json,.geojson"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                try {
                  if (file.size > 5000000) throw Error('Tệp quá 5 MB');
                  show(inspect(JSON.parse(await file.text())));
                  choose('Khảo sát thủ công');
                } catch (err) {
                  show(undefined);
                  fail(err);
                }
              }}
            />
          </label>
          {batch && (
            <>
              <small>
                {batch.attribution} ·{' '}
                {batch.candidates.filter((c) => c.geometry.length === 1).length}{' '}
                điểm ·{' '}
                {batch.candidates.filter((c) => c.geometry.length > 1).length}{' '}
                đoạn · {batch.rejected} bị loại{' '}
                {batch.truncated ? '· Chưa đủ dữ liệu' : ''}
              </small>
              <select
                disabled={photo}
                value={source}
                onChange={(e) => {
                  choose(e.target.value);
                  confirmed.current!.checked = false;
                }}
              >
                <option>Khảo sát thủ công</option>
                {batch.candidates.map((c) => (
                  <option
                    key={c.sourceId}
                    value={c.sourceId}
                    disabled={c.geometry.length !== 1}
                  >
                    {c.sourceId} · {c.description} · {c.geometry[0].join(', ')}
                  </option>
                ))}
              </select>
            </>
          )}
          <h2>Ghi nhận tại chỗ</h2>
          <video ref={video} muted playsInline />
          <button onClick={open}>Quét STOP</button>
          <button onClick={() => capture()}>Chụp vùng giữa</button>
          <button onClick={stop}>Tắt</button>
          <canvas
            ref={canvas}
            hidden={!photo}
            onPointerDown={(e) => {
              const c = e.currentTarget,
                r = c.getBoundingClientRect(),
                ctx = c.getContext('2d')!;
              ctx.fillStyle = '#101826';
              ctx.fillRect(
                ((e.clientX - r.left) * c.width) / r.width - 25,
                ((e.clientY - r.top) * c.height) / r.height - 25,
                50,
                50,
              );
            }}
          />
          {photo && (
            <button
              onClick={() => {
                clear();
                date('');
                choose('Khảo sát thủ công');
              }}
            >
              Bỏ ảnh
            </button>
          )}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              try {
                const o = {
                  kind,
                  at,
                  vehicle,
                  source,
                  speed: Number(form.get('speed')),
                  time: Date.parse(time),
                };
                const jpeg = photo
                  ? canvas.current!.toDataURL('image/jpeg', 0.8)
                  : undefined;
                set(await transact((d) => record(d, o, Date.now(), jpeg)));
                clear();
                date('');
                choose('Khảo sát thủ công');
                notify('Đã lưu trên trình duyệt này.');
              } catch (err) {
                fail(err);
              }
            }}
          >
            <label>
              Loại mốc
              <select
                value={kind}
                disabled={photo && source === 'Camera · STOP'}
                onChange={(e) => select(e.target.value as Observation['kind'])}
              >
                {Object.entries(labels).map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            {kind === 'speed' && (
              <label>
                Giá trị trên biển (km/h)
                <input required name="speed" type="number" min="1" max="200" />
              </label>
            )}
            <label>
              Xe áp dụng
              <select
                value={vehicle}
                disabled={active}
                onChange={(e) => drive(e.target.value as SafetyVehicle)}
              >
                <option value="scooter">Xe máy</option>
                <option value="car">Ô tô</option>
              </select>
            </label>
            <label>
              Vị trí từ đầu tuyến (m)
              <input
                type="number"
                required
                min="0"
                max={Math.floor(end)}
                value={at}
                onChange={(e) => place(Number(e.target.value))}
              />
            </label>
            <label>
              Lúc quan sát
              <input
                required
                readOnly={photo}
                type={photo ? 'text' : 'datetime-local'}
                value={time}
                onChange={(e) => date(e.target.value)}
              />
            </label>
            <label>
              <input type="checkbox" ref={confirmed} required /> Tôi đã kiểm tra
              vị trí, hướng, tầng, xe, quyền sử dụng và che hết mặt người, biển
              số.
            </label>
            <button disabled={active}>Lưu mốc thử</button>
          </form>
          <p role="alert">{message}</p>
        </section>
      </div>
    </>
  );
}
createRoot(document.getElementById('root')!).render(<Pilot />);
