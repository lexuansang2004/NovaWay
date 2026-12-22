# NovaWay — Data Model v0.1

NAV-POI01 (15/11): optionalat làm ngữ cảnh [tìm địa điểm](web/HERE_DESTINATION_SEARCH_REFINEMENT.md), không có schema mới; query/context/results ở RAM và không lưu vào trip/GPS/DB/log. Ledger local giữ counter, không chứa vị trí.

NAV-W02/NAV-W03 (15/11/2026), theo yêu cầu chủ dự án: [đặc tả activation, đúng loại xe và voice ưu tiên](web/GUIDANCE_ACTIVATION_AND_VOICE_SPEC.md) bổ sung trước code. Hai branch/gate riêng; không đổi schema, HTTP/WS hoặc nâng mức phí. Chỉ tiến bước với GPS tốt; preference voice chỉ boolean theo tài khoản, không lưu vị trí/lời đọc.

NAV-W01/JRN-MINI01 (15/11/2026): [spec](web/DESTINATION_NAVIGATION_SPEC.md) không thêm migration. Chỉ đọc trips/vehicles/quyền hiện có; điểm tìm kiếm/tuyến/tiến độ ở RAM theo phiên, không thêm lịch sử tìm kiếm/tọa độ vào DB/storage. Ledger ngoài Git chỉ giữ counter/budget/identity key-hash, không chứa truy vấn hoặc geometry; chính sách lưu GPS hiện hành không đổi.

> VEH-ACCESS, 14/11: schema bổ sung cho các step mới tại [implementation spec](web/VEHICLE_ACCESS_IMPLEMENTATION_SPEC.md) §2–§5 phải có trước migration. Không reset bảng cũ. Chủ dự án chọn chung 3 năm sau kết thúc và trả xe cho cả mượn/thuê; không suy TTL từ điều luật. Các bảng stage sau chưa migrate cho tới khi stage đó có contract/test.

> **ACCOUNT-VEH00 (12/11/2026) — DESIGN CANDIDATE, NOT IMPLEMENTED.** [Ứng viên ACCOUNT-VEH00](web/ACCOUNT_VEHICLE_RELATIONSHIP_DESIGN.md) §7 mô tả schema cần review, chưa là DDL được duyệt. `vehicles.user_id` hiện là tài khoản tạo/quản lý xe, không phải kết quả đối chiếu giấy đăng ký; `is_active` và `authorization_status` không biểu diễn quan hệ sở hữu/mượn/thuê. Không migration hoặc lưu ảnh căn cước trong bước tài liệu này.

> **ACCOUNT-P01:** schema account_profiles và tombstone revision ở [ACCOUNT_PERSONAL_PROFILE_SPEC](web/ACCOUNT_PERSONAL_PROFILE_SPEC.md) §4 có trước migration. Mã hóa thông tin tự khai, không ảnh; xóa payload giữ counter để ngăn ABA. Không thay schema mặt/xe/quyền mượn.

> Step D0.4. Cụ thể hoá `DATA_REQUIREMENTS.md` (D0.2) thành schema gần với DDL thật — kiểu dữ liệu, khoá, index, ràng buộc. Vẫn là **thiết kế**, không phải migration thật (migration thật trải qua nhiều step, bắt đầu từ `1.2 feat/database-schema` — xem §3 Migration Order). PostgreSQL + PostGIS (TDR-001).

## 1. Quy ước chung

- Khoá chính: `UUID DEFAULT gen_random_uuid()` cho hầu hết bảng (dùng extension `pgcrypto` hoặc `uuid-ossp`), trừ `raw_gps_events` có thể cân nhắc `BIGSERIAL` nếu insert rate cao (quyết định ở step migrate bảng này — xem §3).
- Toạ độ: `GEOGRAPHY(Point, 4326)` cho điểm đơn (tính khoảng cách chính xác trên mặt cầu); `GEOMETRY(LineString, 4326)` cho `route_geometry` (hiển thị, không cần tính khoảng cách chính xác cao).
- Mọi bảng có `created_at TIMESTAMPTZ DEFAULT now()`. Bảng có vòng đời thay đổi trạng thái có thêm `updated_at`.
- Dùng `TIMESTAMPTZ`, không dùng `TIMESTAMP` trần, để tránh nhầm timezone.

## 2. Bảng chính

### 2.1. `users`

```sql
CREATE TABLE users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email         VARCHAR(255) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

### 2.2. `vehicles`

```sql
CREATE TYPE vehicle_type AS ENUM ('motorbike', 'car');

CREATE TABLE vehicles (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type          vehicle_type NOT NULL,
  license_plate VARCHAR(20) NOT NULL,
  brand_model   VARCHAR(100),
  is_active     BOOLEAN NOT NULL DEFAULT false,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_vehicles_user_id ON vehicles(user_id);
-- Chỉ 1 xe active tại 1 thời điểm cho mỗi user (FR-VEHICLE-03):
CREATE UNIQUE INDEX uniq_vehicles_active_per_user
  ON vehicles(user_id) WHERE is_active = true;
```

### 2.3. `vehicle_authorizations`

```sql
CREATE TYPE authorization_status AS ENUM ('active', 'expired', 'revoked');

CREATE TABLE vehicle_authorizations (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_id  UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  owner_id    UUID NOT NULL REFERENCES users(id),
  borrower_id UUID NOT NULL REFERENCES users(id),
  granted_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at  TIMESTAMPTZ NOT NULL,
  revoked_at  TIMESTAMPTZ,
  status      authorization_status NOT NULL DEFAULT 'active',
  CHECK (expires_at > granted_at),
  CHECK (owner_id <> borrower_id)
);

CREATE INDEX idx_vehicle_authorizations_vehicle_id ON vehicle_authorizations(vehicle_id);
CREATE INDEX idx_vehicle_authorizations_borrower_id ON vehicle_authorizations(borrower_id);
```

*Ràng buộc "không chồng thời gian giữa 2 borrower cho cùng 1 xe" (EDGE_CASES.md §2.1) đề xuất dùng PostgreSQL exclusion constraint (cần extension `btree_gist`):*

```sql
ALTER TABLE vehicle_authorizations ADD CONSTRAINT no_overlapping_active_authz
  EXCLUDE USING gist (
    vehicle_id WITH =,
    tstzrange(granted_at, expires_at) WITH &&
  ) WHERE (status = 'active');
```

*(Xác nhận tính khả thi/hiệu năng constraint này ở step `1.5` — nếu phức tạp, fallback: enforce ở application layer trong `VehicleAuthorizationModule`.)*

### 2.4. `biometric_verifications`

```sql
CREATE TYPE verification_result AS ENUM ('success', 'failed');

CREATE TABLE biometric_verifications (
  id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                   UUID NOT NULL REFERENCES users(id),
  vehicle_id                UUID NOT NULL REFERENCES vehicles(id),
  vehicle_authorization_id  UUID REFERENCES vehicle_authorizations(id),
  result                    verification_result NOT NULL,
  provider                  VARCHAR(50) NOT NULL,
  verified_at               TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_biometric_verifications_user_vehicle ON biometric_verifications(user_id, vehicle_id);
```

**Không có cột lưu ảnh/binary khuôn mặt trong bảng này hoặc bất kỳ bảng nào khác** (NFR-PRIVACY-03, FR-BIOMETRIC-04) — đây là ràng buộc thiết kế, không chỉ quy ước code.

### 2.5. `trips`

```sql
CREATE TYPE trip_status AS ENUM ('active', 'ended');

CREATE TABLE trips (
  id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                     UUID NOT NULL REFERENCES users(id),
  vehicle_id                  UUID NOT NULL REFERENCES vehicles(id),
  biometric_verification_id   UUID NOT NULL REFERENCES biometric_verifications(id),
  status                      trip_status NOT NULL DEFAULT 'active',
  consent_at                  TIMESTAMPTZ NOT NULL,
  started_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at                    TIMESTAMPTZ
);

CREATE INDEX idx_trips_user_id ON trips(user_id);
CREATE INDEX idx_trips_vehicle_id ON trips(vehicle_id);
-- Chỉ 1 trip active tại 1 thời điểm cho mỗi user (Edge Case §2 — 2 phiên cùng lúc):
CREATE UNIQUE INDEX uniq_trips_active_per_user
  ON trips(user_id) WHERE status = 'active';
```

### 2.6. `trip_logs` (Trip Summary)

```sql
CREATE TABLE trip_logs (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id               UUID NOT NULL UNIQUE REFERENCES trips(id),
  user_id               UUID NOT NULL REFERENCES users(id),
  vehicle_id            UUID NOT NULL REFERENCES vehicles(id),
  distance_km           DOUBLE PRECISION NOT NULL DEFAULT 0,
  duration_minutes      INTEGER NOT NULL DEFAULT 0,
  route_geometry        GEOMETRY(LineString, 4326),
  mismatch_warning_count INTEGER NOT NULL DEFAULT 0,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_trip_logs_user_id ON trip_logs(user_id);
CREATE INDEX idx_trip_logs_vehicle_id ON trip_logs(vehicle_id);
```

### 2.7. `raw_gps_events` (partitioned)

```sql
CREATE TYPE gps_source AS ENUM ('gps');
CREATE TYPE sync_channel AS ENUM ('realtime', 'batch');

CREATE TABLE raw_gps_events (
  id               BIGSERIAL,
  trip_id          UUID NOT NULL REFERENCES trips(id),
  vehicle_id       UUID NOT NULL,
  user_id          UUID NOT NULL,
  client_event_id  UUID NOT NULL,
  location         GEOGRAPHY(Point, 4326) NOT NULL,
  speed_kmh        REAL,
  accuracy_m       REAL,
  source           gps_source NOT NULL DEFAULT 'gps',
  sync_channel     sync_channel NOT NULL,
  event_timestamp  TIMESTAMPTZ NOT NULL,
  received_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (id, received_at)
) PARTITION BY RANGE (received_at);

CREATE INDEX idx_raw_gps_trip_id ON raw_gps_events(trip_id, received_at);

-- Idempotency (NFR-SEC-03) — KHÔNG dùng unique index trực tiếp trên raw_gps_events:
-- PostgreSQL bắt buộc partition key (received_at) phải nằm trong mọi unique index của
-- bảng partitioned, nên "UNIQUE(user_id, client_event_id, received_at)" KHÔNG chặn được
-- trùng lặp thật (2 lần gửi cùng client_event_id nhưng received_at khác nhau, do retry
-- cách nhau vài giây/phút, vẫn được coi là 2 dòng khác nhau — phát hiện ở D0.5 self-review).
--
-- Giải pháp: bảng dedup riêng, KHÔNG partition, chỉ giữ khoá để chặn trùng:
CREATE TABLE gps_event_dedup (
  user_id          UUID NOT NULL,
  client_event_id  UUID NOT NULL,
  raw_gps_event_id BIGINT NOT NULL,
  PRIMARY KEY (user_id, client_event_id)
);

-- Insert 1 GPS event = 2 thao tác trong cùng transaction.
-- Đính chính RET-0 (2026-10-21) theo code thật (apps/backend/src/realtime/gps-events.service.ts):
-- thứ tự là RAW TRƯỚC, DEDUP SAU, vì gps_event_dedup.raw_gps_event_id NOT NULL cần id của raw:
--   1. INSERT INTO raw_gps_events (...) RETURNING id;
--   2. INSERT INTO gps_event_dedup (...) ON CONFLICT (user_id, client_event_id) DO NOTHING RETURNING ...;
--      Không trả dòng (đã tồn tại) -> ROLLBACK cả transaction (raw của bước 1 không còn), tính duplicate.
-- (Bản trước ghi "dedup trước, raw sau" — không khớp code; migration cũ không bị sửa.)
-- Thiết kế P-ADM (cửa sổ nhận sau bước 2) và thời hạn tombstone dedup (T1/T2, D-12 OPEN):
-- docs/retention/RAW_GPS_RETENTION_SPEC.md §3. Câu "TTL cùng nhịp 30 ngày, xoá theo
-- raw_gps_event_id khi partition bị DROP" của bản trước bị thay bởi đặc tả đó.

-- Ví dụ partition theo tháng (job tạo partition mới + xoá partition cũ >30 ngày chạy định kỳ):
CREATE TABLE raw_gps_events_2026_07 PARTITION OF raw_gps_events
  FOR VALUES FROM ('2026-07-01') TO ('2026-08-01');
```

*Lưu ý:* `gps_event_dedup` là bảng riêng, không partition — đây là nơi enforce idempotency thật (NFR-SEC-03), không phải một index trên `raw_gps_events`. Cách này tránh được giới hạn của PostgreSQL (partition key bắt buộc có trong mọi unique index của bảng partitioned) mà không cần Redis (giữ đúng TDR-004 — không thêm hạ tầng cache ở MVP). Cần benchmark ở step migrate bảng này (xem §3 — chưa chốt) xem việc thêm 1 write phụ (`gps_event_dedup`) mỗi GPS event có ảnh hưởng throughput ở mức chấp nhận được không, đặc biệt qua đường realtime (tần suất cao hơn batch).

### 2.8. `vehicle_mismatch_warnings`

```sql
CREATE TYPE mismatch_response AS ENUM ('confirmed', 'changed_vehicle', 'no_response');

CREATE TABLE vehicle_mismatch_warnings (
  id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id                   UUID NOT NULL REFERENCES trips(id),
  detected_at                TIMESTAMPTZ NOT NULL DEFAULT now(),
  declared_vehicle_type      vehicle_type NOT NULL,
  observed_behavior_summary  TEXT NOT NULL,
  user_response               mismatch_response NOT NULL DEFAULT 'no_response',
  resolved_at                 TIMESTAMPTZ
);

CREATE INDEX idx_mismatch_warnings_trip_id ON vehicle_mismatch_warnings(trip_id);
```

### 2.9. `terrain_warnings`

```sql
CREATE TYPE warning_severity AS ENUM ('warning', 'danger');
CREATE TYPE warning_source AS ENUM ('mock_seed', 'computer_vision');

CREATE TABLE terrain_warnings (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reported_by_trip_id   UUID REFERENCES trips(id),
  location              GEOGRAPHY(Point, 4326) NOT NULL,
  severity              warning_severity NOT NULL,
  description           TEXT,
  source                warning_source NOT NULL DEFAULT 'mock_seed',
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_terrain_warnings_location ON terrain_warnings USING GIST(location);
```

> **Không nhầm với AR Terrain Thesis Prototype (cập nhật 09/2026):** prototype Unity/ARKit LiDAR ở `docs/research/AR_TERRAIN_THESIS_BASELINE.md` hiện không có backend/API dependency — không đọc/ghi bảng `terrain_warnings` này hay bất kỳ bảng nào khác trong schema. Mesh, toạ độ RTK và terrain catalog pilot ở lại local/offline. Nếu Post-MVP đưa dữ liệu Survey Mode vào Drive Mode của NovaWay, schema/migration phải được thiết kế và duyệt ở micro-step integration riêng; addendum Survey/Drive không tự thay đổi bảng này.

## 3. Migration Order

Thứ tự phụ thuộc FK giữa các bảng (dưới đây) không migrate hết trong 1 step — mỗi step trong `NovaWay_COMPLETE_MICRO_STEP_PLAN.md` chỉ migrate bảng nó thực sự cần, đúng nguyên tắc "một branch = một nghiệp vụ nhỏ" (`AGENTS.md`). Ánh xạ đã chốt:

```text
1. users                      — step 1.2 feat/database-schema
2. vehicles                   — step 1.2 feat/database-schema
3. vehicle_authorizations     — step 1.5 feat/vehicle-authorization-api
4. biometric_verifications    — step 1.6 feat/biometric-verification-api
5. trips (FK tới biometric_verifications) — step 3.1 feat/realtime-location-gateway
6. raw_gps_events (+ gps_event_dedup, partition đầu tiên) — step 3.1 feat/realtime-location-gateway
7. trip_logs                  — step 7.1 feat/trip-logs-api
8. vehicle_mismatch_warnings  — step 6.1 feat/telematics-vehicle-mismatch (đã chốt 07/2026 — bảng này không có ứng viên nào khác trong plan, và FK `trip_id` tới `trips` đã thoả từ step 3.1)
9. terrain_warnings (+ seed data mock ban đầu) — R3-5 (docs/roadmap/SPRINT_R3_VERIFICATION_CD_HARDENING.md) feat/terrain-warnings-api, không phụ thuộc bảng nào khác ngoài FK optional tới trips (đã tồn tại từ step 3.1)
```

*Sửa 07/2026 (lần 1):* bản gốc ghi cả 9 bảng migrate ở step `1.2`, gây lỗi — `trip_logs` có FK NOT NULL tới `trips`, nhưng `trips` lại phụ thuộc `biometric_verifications` (step `1.6`), nên không thể tồn tại trước `1.2`. Đã tách theo đúng step nghiệp vụ cần bảng đó.

*Sửa 07/2026 (lần 2):* dòng `raw_gps_events` từng để "chưa chốt, ứng viên 3.1 hoặc 4.3" — nhưng `raw_gps_events.trip_id` là `NOT NULL REFERENCES trips(id)`, và bản kế hoạch gốc đặt `trips` ở step `7.1` (sau cả `3.1`), nên nếu triển khai `raw_gps_events` ở `3.1` như dự kiến sẽ tạo FK trỏ tới bảng chưa tồn tại — cùng loại lỗi đã gặp ở lần sửa 1. Vì `trips` chỉ phụ thuộc `biometric_verifications` (đã có từ `1.6`), không phụ thuộc `trip_logs`, nên tách `trips` ra khỏi `trip_logs`: migrate `trips` ngay ở `3.1` (chỉ schema, phục vụ `raw_gps_events` — chưa có Trip API thật, vẫn tạo trip test qua SQL trực tiếp cho tới khi `7.1` xây `TripsModule`), giữ `trip_logs` ở `7.1` như cũ. Người dùng đã xác nhận hướng sửa này trước khi code step `3.1`.

## 4. TTL / Cleanup Job (liên quan step migrate `raw_gps_events` — xem §3, và `9.1`)

```text
Job "raw_gps_cleanup" (chạy daily):
  - Tạo partition tháng tiếp theo nếu chưa có.
  - DROP các partition có upper bound < now() - 30 ngày.
  - Xoá khỏi gps_event_dedup các dòng có raw_gps_event_id thuộc partition vừa DROP
    (batch DELETE theo id range, không phải full-table scan).
  - Log số dòng/partition đã xoá vào observability (NFR-OBS-01).
```

Dùng `DROP PARTITION` thay vì `DELETE ... WHERE`, đúng khuyến nghị ở `DATA_REQUIREMENTS.md` để tránh khoá bảng lớn. `gps_event_dedup` không partition được (khoá chính là `(user_id, client_event_id)`, không phải theo thời gian), nên dọn dẹp nó là `DELETE` thường — chấp nhận được vì đã giới hạn qua `raw_gps_event_id` range, không phải toàn bảng.

> **⚠️ Đính chính trạng thái thật (08/2026, step `9.3 fix/raw-gps-partition-availability`):** job "raw_gps_cleanup" mô tả ở trên **chưa từng được implement** trong `apps/backend` — đây luôn chỉ là mô tả thiết kế/tài liệu, không phải code đang chạy. Migration gốc (`1721260000006-CreateRawGpsEventsTable.ts`, step `3.1`) chỉ tạo **đúng một** partition tĩnh, `raw_gps_events_2026_07` (`2026-07-01` → `2026-08-01`). Hậu quả thật đã xác nhận: mọi insert GPS có `received_at` từ `2026-08-01` trở đi (bao gồm CI thật, PR #73, 24/08/2026) đều lỗi `no partition of relation "raw_gps_events" found for row` — xem `docs/REVIEW_NOTES.md` §17 cho log/bằng chứng đầy đủ. Step `9.3` bổ sung migration mới + `PartitionMaintenanceService` để **chỉ đảm bảo partition tháng hiện tại + kế tiếp luôn tồn tại** (phần "tạo partition" của job mô tả ở trên) — **không** implement phần "DROP partition cũ >30 ngày" / dọn `gps_event_dedup` ở step này; hai việc đó vẫn hoàn toàn chưa có code, tiếp tục được theo dõi riêng (không được coi là đã xong). Do đó: **chưa thể tuyên bố TTL 30 ngày/retention policy (FR-RETENTION-02, TDR-006) đã "implemented"** cho tới khi phần dọn dẹp/DROP partition thật sự được xây và verify — step `9.3` chỉ đóng phần "partition availability", không đóng toàn bộ mục 4 này.

> **Thay thế thiết kế job ở trên (RET-0, 2026-10-21 — thiết kế đã review cho phạm vi tài liệu, chưa triển khai):** khối `raw_gps_cleanup` ở đầu mục này được giữ làm lịch sử nhưng **không còn là thiết kế hiệu lực**. Chỉ DROP partition có upper bound < now − 30 ngày không đáp ứng FR-RETENTION-02: với partition theo tháng, dòng có thể sống khoảng 61–62 ngày, và đó chưa phải trần vì còn cộng độ trễ lịch.
>
> Thiết kế hiệu lực: `docs/retention/RAW_GPS_RETENTION_SPEC.md` §5–§7.
> - **K1** DELETE theo dòng `received_at ≤ C` qua bảng cha đã xác minh, gồm partition biên và tháng hiện tại; đây là đường bảo đảm TTL.
> - **K2** DETACH + DROP trong một transaction, chỉ cho partition hết hạn hoàn toàn; fallback K1 trong cùng lượt.
> - Allowlist qua catalog; successful coverage; đo lường L/U; G-TTL/G-OBS.
>
> Index, ngân sách, `lock_timeout`/retry và X_max còn **OPEN** (`docs/retention/RETENTION_DECISIONS.md`).

## 5. Open Items for D0.7

- Xác nhận extension `btree_gist` khả dụng trên môi trường hosting đã chọn (ảnh hưởng constraint ở §2.3).
- Xác nhận chiến lược partition `raw_gps_events`: theo tháng (đề xuất ở đây) hay theo tuần nếu ước tính insert rate cao hơn dự kiến.
- Benchmark chi phí ghi phụ vào `gps_event_dedup` cho mỗi GPS event (đặc biệt qua đường realtime tần suất cao) — nếu quá tốn, cân nhắc phương án khác ở step migrate `raw_gps_events` (vd. batch dedup theo cửa sổ thời gian ngắn thay vì mọi write).
- Cách xử lý race condition idempotency ở biên partition (§2.7) — cần benchmark trước khi coi là "đã giải quyết".
- (RET-0, 2026-10-21) Index cho batch DELETE theo `received_at` (D-26), ngân sách cleanup B/P/D_max và L/N (D-14a) — OPEN, đo trước khi chốt; không tự chọn schema khi code.
- (RET-0, 2026-10-21) X_max (D-20) — OPEN, chưa established. Commit timestamp **không** dùng để thiết lập X_max. Khi chưa có X_max thì không chứng nhận PASS cho TTL.


**ID-B01 — owner policy, 2026-11-02:** persistent encrypted derived driver reference, fixed30-day expiry and early deletion are explicitly selected by the owner. `docs/web/DRIVER_FACE_PROFILE_SPEC.md` is the authoritative schema/API/lifecycle and AC-PROFILE-01…07. This narrowly supersedes result-only/all-binary wording for encrypted derived references only; raw face image/video persistence remains prohibited. Enrollment is account-bound self-enrollment, not trusted initial identity vetting; matching/start is a separate dependency. Local presentation only, no paid fallback; backup/WAL erasure and production anti-spoof certification remain OPEN.


GPS-W01 (owner request2026-11-02, hardware deferred): foreground continuous device position/speed/trail with explicit local-only start/stop is specified before code in `docs/web/LIVE_DEVICE_GPS_SPEC.md`, AC-GPSW-01…06. Separate from server trip GPS and verification; no GPS upload/schema/API change or ignition/terrain certification.

ID-B02 (2026-11-02, owner-requested local software completion): docs/web/LOCAL_DRIVER_TRIP_START_SPEC.md AC-LOCALSTART-01…06 specifies atomic local matching/start before code, not production anti-spoof approval. Existing encrypted profile lock/expiry, no raw storage or paid fallback; owners only pending separate borrower track. No reusable matching proof. Partial unique index uniq_trips_active_per_vehicle, request UUID equals trip id; API/errors and idempotence are defined there. Hardware, physical GPS, terrain and independent/device gates remain separate.

TRIP-W02 (2026-11-02): docs/web/WEB_DRIVER_TRIP_START_SPEC.md AC-WSTART-01…06 defines real-profile/active-vehicle/fresh-fix/consent gates, explicit RAM-only camera, atomic local start and exact uncertain-result reconciliation before code. Active ACK alone triggers greeting. No mock/AWS fallback, GPS upload, new schema or production anti-spoof claim.

AUTH-W01 (owner request2026-11-03): docs/web/ACCOUNT_PASSWORD_SPEC.md AC-ACCOUNT-01…07 defines registration UI and authenticated POST /auth/password (current_password/new_password,204/no-store), atomic hash/version replacement, users.auth_version INTEGER default0/check>=0, versioned HTTP/WS authentication and single-process realtime revocation before code. Existing JWT missing ver is accepted only at account version0. No private face/account in shared QA; owner enters/confirms passwords; private local environment is a separate next step. Password change does not end trips or delete face references.

ENV-OWNER01 (2026-11-03): docs/web/PRIVATE_LOCAL_OWNER_SPEC.md AC-OWNERENV-01…07 specifies a separate free loopback Docker/DB/API workspace with DPAPI-protected random secrets and no account/face seed. Operational marker schema is novaway_local_control.workspace_marker(id UUID primary key,purpose TEXT,created_at TIMESTAMPTZ default now()), admin-only. BIND_HOST defaults0.0.0.0; private runtime uses127.0.0.1. REQUIRE_LOCAL_DRIVER_MATCH defaultsfalse; private=true disables legacy provider/start paths with DRIVER_MATCH_REQUIRED before paid/mock calls or writes. Existing500-attempt HERE ledger unchanged, no public/LAN exposure or cloud/billing change. Owner enters their password; no real identity/terrain/device certification.

GPS-W02 (2026-11-03): docs/web/TRIP_GPS_PUBLISHING_SPEC.md AC-GPSPUB-01…06 specifies foreground real device GPS to existing location:update after exact active-trip confirmation and sharing consent. Fresh known-speed samples only, volatile/no offline replay, stop on hidden/end/session/lifetime boundaries. Local presentation scope; raw retention/privacy/physical device/terrain gates remain OPEN. No schema/API change.
SAF-AHEAD01 mẫu17/11/2026: [contract RAM](web/ROAD_SAFETY_SAMPLE_CONTRACT.md) cho route/catalog/event/position chỉ là TypeScript trong bộ tính và QA; không thêm bảng/cột/migration hoặc dữ liệu pilot thật.

SAF-DATA03: [candidate import contract](web/ROAD_SAFETY_IMPORT_CONTRACT.md) defines normalization/QA bounds and tests before code; no DB/HTTP/WS schema, raw owner data or live-source promotion.

SAF-VOICE01 user-approved17/11: [traffic sign voice contract](web/TRAFFIC_SIGN_VOICE_CONTRACT.md) specifies input/filter precedence, QCVN dictionary, shared local audio, RAM cooldown and five-case native acceptance before code; no DB/HTTP/WS changes.

SAF-VOICE02 user-approved17/11: [journey sign integration](web/JOURNEY_SIGN_INTEGRATION.md) defines source/context gate, LiveMap HUD, independent safety voice preference and shared arbiter before implementation; RAM only, no DB/HTTP/WS or fee changes.

SIGN-01…13 — [Kho mốc và ảnh đường bộ, phạm vi pilot và điều kiện phát hành](web/SIGN_PILOT.md).

SIGN-N — [Quyền, hợp đồng và kiểm thử chia sẻ mốc thực địa](web/SIGN_PILOT.md#sign-n--chia-sẻ-quan-sát-đã-xác-minh-trên-đoạn-thí-điểm).

GPS-R — [Xác nhận tiến độ sau gián đoạn GPS, chỉ ở máy khách](web/GPS_RECOVERY.md).

SIGN-C — [Đo độ phủ biển tại trang thử nghiệm cục bộ](web/SIGN_PILOT.md#sign-c--đo-độ-phủ-tại-trang-thử-nghiệm).

NANO-Q — [Lượt thoại và trạng thái chờ Nano](web/NANO_HANDS_FREE.md#nano-q--hiển-thị-theo-lượt-nói).

NI-A, NI-W — [Nano Intelligence, lượt hỏi có đồng ý và bộ nhớ theo tài khoản](web/NANO_INTELLIGENCE.md).

SIGN-M · [Kho mốc camera theo tài khoản trên thiết bị](web/SIGN_PILOT.md#sign-m)

NANO-P · [Mèo Nano khi trò chuyện](web/NANO_INTELLIGENCE.md#nano-p)

SIGN-CL · [Đóng góp mốc camera và đối chiếu trực tuyến](web/SIGN_PILOT.md#sign-cl)

GPS-G · Xem [quy trình đánh giá khoảng trống GPS](web/GPS_RECOVERY.md). Ngắt vệt hiển thị khi dữ liệu mất tin cậy. Giữ nguyên API và dữ liệu đo, tách mô hình thử nghiệm khỏi đồng bộ.

N8 · [Phiên thoại cục bộ](web/NANO_HANDS_FREE.md). Micro tùy chọn, không lưu hoặc gửi âm thanh. Giữ API máy chủ và cơ sở dữ liệu.

SIGN-N · [Đồng thuận mốc camera và điểm uy tín, thay duyệt tay cho mốc mới](web/SIGN_PILOT.md#sign-n)

[CAM-R và SIGN-T · Theo dõi TTC và mốc giao chữ T](web/SIGN_PILOT.md#cam-r-và-sign-t)

NANO-V · [Giọng Việt, API gói âm thanh, kiểm thử và dự phòng](web/NANO_HANDS_FREE.md#nano-v).

NANO-C · [Hội thoại tiếng Việt giới hạn trong chuyến đi](web/NANO_HANDS_FREE.md#nano-c).

NANO-R · [Nhận câu hỏi đã thu và phục hồi lượt thoại](web/NANO_HANDS_FREE.md#nano-r).
