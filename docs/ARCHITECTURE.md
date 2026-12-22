# NovaWay — Architecture v0.1

ENV-WEB02: [build local có bootstrap gate](web/MANAGED_LOCAL_WEB_BUILD.md) cố định gateway tương đối /here và API/WS loopback, smoke Chrome trên dist trước nạp; không nới allowlist hoặc đưa server key vào VITE. Đây là tooling local, không đổi product API/schema.

QA-LANG01: [spec ngôn ngữ](web/HERE_VIETNAMESE_INSTRUCTIONS.md) sửa trong HereNavigationProvider và allowlist gateway: routing lang=vi, xác thực section.language/instruction trước trả NavPlan; UI/voice không tự dịch. Không thêm provider hoặc persistence.

NAV-BUD02/NAV-POI01 (15/11): [gateway v2](maps/HERE_RESERVED_NAVIGATION_BUDGET.md) fixed1000/map950/nav50 giữ counter cũ, [Discover theo context](web/HERE_DESTINATION_SEARCH_REFINEMENT.md) qua NavigationProvider và token gateway. Optionalat chỉ bias, không ghi DB/WS hoặc đổi GPS gate; thay mô tả cap500/20 lịch sử bên dưới cho runtime local hiện tại.

NAV-W02/NAV-W03 (15/11/2026), theo yêu cầu chủ dự án: [đặc tả activation, đúng loại xe và voice ưu tiên](web/GUIDANCE_ACTIVATION_AND_VOICE_SPEC.md) bổ sung trước code. Hai branch/gate riêng; không đổi schema, HTTP/WS hoặc nâng mức phí. Chỉ tiến bước với GPS tốt; preference voice chỉ boolean theo tài khoản, không lưu vị trí/lời đọc.

NAV-W01 (15/11/2026): [spec](web/DESTINATION_NAVIGATION_SPEC.md) thêm NavigationProvider riêng sau JWT/trip/VehicleUseService, gateway loopback có token nội bộ và ledger cap500/20 NAV; không gọi HERE trực tiếp từ business/UI. JourneyWorkspace giữ một canvas/viewer/publisher và route RAM. Engine `/routes/preview` hiện có không đổi, không làm fallback cho chỉ đường thật.

> VEH-ACCESS, 14/11: chủ dự án cho triển khai local theo [contract tích hợp](web/VEHICLE_ACCESS_IMPLEMENTATION_SPEC.md): Connections/VehicleDiscovery/VehicleAccess, authority ở DB, không mock registry. Production feature mặc định tắt; các gate evidence/review không được bypass. Profile/HERE/face dữ liệu cũ giữ nguyên.

> **ACCOUNT-VEH00 (12/11/2026) — DESIGN CANDIDATE, NOT IMPLEMENTED.** [Ứng viên ACCOUNT-VEH00](web/ACCOUNT_VEHICLE_RELATIONSHIP_DESIGN.md) §7 đề xuất Profile/Ownership/AccessRequest/Evidence boundary và một VehicleAccessPolicy dùng chung. Code local-trip-start hiện chỉ nhận owner; borrower/renter cần một bước tích hợp riêng ở enrollment/selection/atomic start. Chưa có adapter nhà nước hay reviewer role được triển khai.

> **ACCOUNT-P01:** AccountProfileModule cung cấp controller riêng GET/PUT/DELETE /account/profile, không mở CRUD user chung. AES-GCM/AAD theo tài khoản+revision, khóa riêng được HKDF từ secret local được bảo vệ; advisory lock và tombstone ngăn lost update/ABA. Chi tiết [ACCOUNT_PERSONAL_PROFILE_SPEC](web/ACCOUNT_PERSONAL_PROFILE_SPEC.md); không đổi module face hoặc quyền xe.

> Step D0.4. Kiến trúc nháp cho MVP, dựa trên `PRD.md`, `SRS.md`, `DATA_REQUIREMENTS.md`, `API_REQUIREMENTS.md` và các quyết định kỹ thuật đã chốt ở `docs/04_TECH_DECISION_RECORD.md`. Vẫn **chưa yêu cầu code** — D0.4 chỉ thiết kế, D0.7 mới chốt Baseline v1.0 để bắt đầu `0.2 chore/repo-foundation`.

## 1. Nguyên tắc kiến trúc

1. **Monorepo, tách rõ theo app** — backend/web/mobile/packages dùng chung type, không trộn lẫn trách nhiệm.
2. **Mock trước, real service sau, cùng một interface** — đúng nguyên tắc Clean Demo Foundation đã áp dụng ở bản demo (`docs/demo/DEMO_TO_PRODUCTION_BRIDGE.md`). Routing, biometric provider, terrain warning data đều phải đi qua một lớp adapter để đổi mock ↔ thật mà không phải sửa logic nghiệp vụ xung quanh.
3. **Realtime và Offline là hai đường dữ liệu tách biệt** — không bao giờ dùng WebSocket để replay dữ liệu offline lớn (TDR-005). Đây là ràng buộc xuyên suốt toàn bộ backend.
4. **AR/Computer Vision nặng tách khỏi app chính** — Unity AR Terrain Mesh là prototype độc lập (R&D), không kéo theo rủi ro hiệu năng/pin vào mobile app chính ở MVP (TDR-003).
5. **Không over-engineer hạ tầng trước khi có tải thật** — không Kafka, không Redis, không multi-region ở MVP (TDR-004).

## 2. Monorepo Structure

```text
novaway/
  apps/
    backend/          # NestJS — API + WebSocket Gateway
    web/               # React — dashboard, live map
    mobile/            # Flutter — driver app
  packages/
    shared-types/      # TypeScript types dùng chung backend <-> web (DTO, enum, event payload)
  docs/                # toàn bộ tài liệu D0.x (đã có)
  demo/                # lịch sử micro-step demo (đã có, giữ nguyên tham khảo)
```

`packages/shared-types` chỉ chia sẻ được với `web` (cùng TypeScript). Mobile (Flutter/Dart) không dùng chung package này — hợp đồng giữa backend và mobile là `API_CONTRACT.md`, không phải code dùng chung.

## 3. Backend (NestJS)

### 3.1. Module breakdown

| Module | Trách nhiệm | Phụ thuộc |
|---|---|---|
| `AuthModule` | Register/login/me, JWT guard | `UsersModule` |
| `UsersModule` | CRUD user cơ bản. *Đính chính 10/2026 (`WEB-00`):* hiện chỉ là service nội bộ cho `AuthModule` (tìm theo email/id, tạo user), không có controller; "CRUD" ở đây **không** có nghĩa đã có API đọc/sửa hồ sơ — endpoint duy nhất trả thông tin user là `GET /api/auth/me` (`API_CONTRACT.md` §1). | — |
| `VehiclesModule` | CRUD vehicle, active vehicle, ownership guard | `UsersModule` |
| `VehicleAuthorizationModule` | Cấp/thu hồi/kiểm tra uỷ quyền borrower (FR-AUTHZ) | `VehiclesModule`, `UsersModule` |
| `BiometricModule` | Gọi biometric provider adapter, ghi `biometric_verifications`, kiểm quyền trước khi verify (FR-BIOMETRIC) | `VehicleAuthorizationModule` |
| `TripsModule` | Vòng đời chuyến đi, `trip_logs` | `VehiclesModule`, `BiometricModule` |
| `RealtimeGatewayModule` | WebSocket Gateway, broadcast vị trí, reconnect policy phía server | `TripsModule` |
| `SyncModule` | REST batch sync `/api/trips/sync`, idempotency | `TripsModule` |
| `MismatchDetectionModule` | Rule phát hiện sai lệch phương tiện, tạo warning | `TripsModule` |
| `TerrainWarningsModule` | CRUD đọc cảnh báo địa hình (seed/mock ở MVP) | — |
| `ObservabilityModule` | Health check, logging, metrics (NFR-OBS-01) | Cross-cutting, load ở `main.ts` |

Mỗi module map trực tiếp tới một hoặc nhiều micro-step trong `NovaWay_COMPLETE_MICRO_STEP_PLAN.md` (`1.1`–`1.6`, `3.1`, `6.1`, `7.1`, `9.1`) — không có module nào không có step tương ứng, và không có step nào thiếu module.

### 3.2. Adapter layer (mock ↔ real)

| Adapter | Interface | MVP implementation | Thay bằng (sau) |
|---|---|---|---|
| `RoutingProvider` | `getRoute(vehicleType, origin, destination)` | Mock theo loại xe (step `5.1`) | OSRM/GraphHopper (step `5.2`) |
| `BiometricProvider` | `verify(userId, vehicleId, payload)` | SDK/dịch vụ bên thứ ba đã chọn ở D0.4 Open Item | Có thể đổi provider mà không sửa `BiometricModule` |
| `TerrainWarningSource` | `getWarningsInBBox(bbox)` | Seed/mock data trong DB | Computer Vision pipeline (Post-MVP/R&D) |
| `StorageAdapter` (offline queue phía mobile, không phải backend) | xem §5.2 | — | — |

Nguyên tắc: `Module` gọi qua interface, không import trực tiếp implementation cụ thể — cùng convention `src/services/` đã dùng ở bản demo.

### 3.3. Vòng đời một chuyến đi (đầu-cuối, tham chiếu FR)

```text
1. User chọn phương tiện (FR-VEHICLE-03)
   -> hệ thống kiểm tra: là chủ xe, hay borrower có uỷ quyền hiệu lực (FR-AUTHZ-02)
2. User xác thực khuôn mặt cho phương tiện đó (FR-BIOMETRIC-01/02)
   -> backend gọi BiometricProvider, ghi biometric_verifications, trả verification_id
3. User bấm "Bắt đầu chuyến đi" kèm verification_id (FR-TRIP-03)
   -> backend kiểm verification_id còn hợp lệ (chưa quá ngưỡng thời gian) và result = success
   -> tạo bản ghi trips (status = active)
4. Mobile gửi GPS liên tục qua WebSocket khi online (FR-REALTIME-01)
   -> RealtimeGatewayModule validate, ghi raw_gps_events, broadcast cho dashboard
   -> song song, MismatchDetectionModule đánh giá tốc độ/hành vi, có thể tạo warning
5. Nếu mất mạng: mobile chuyển sang local queue (FR-SYNC-01)
   -> khi có mạng lại, gọi POST /api/trips/sync theo batch/chunk (FR-SYNC-03/05)
6. User kết thúc chuyến đi (FR-TRIP-04)
   -> trips.status = ended, tạo trip_logs summary, dừng foreground/background tracking
```

**Retention raw GPS (RET-0, 2026-10-21 — thiết kế đã review cho phạm vi tài liệu, chưa triển khai):** bước 4 và 5 ghi GPS qua cùng một write path. Thiết kế đề xuất thêm cửa sổ nhận P-ADM (câu `clock_timestamp()` riêng sau INSERT dedup) và một job retention trong backend:
- K1 DELETE qua bảng cha là đường bảo đảm TTL; K2 DETACH + DROP partition hết hạn hoàn toàn là tối ưu.
- Job tuần tự hoá bằng advisory key chung với maintenance partition.
- Xoá raw GPS **không** xoá `trip_logs.route_geometry`.

Chi tiết và phần OPEN (W/F, index, ngân sách, X_max): `docs/retention/RAW_GPS_RETENTION_SPEC.md`.

## 4. Web Dashboard (React)

**Cập nhật hướng provider 30/10/2026 — MAP-H01:** theo yêu cầu trực tiếp của chủ dự án, web dùng adapter HERE Raster Tile API v3 phía trong TripMap, giữ MapLibre và contract route/position/trail. Metadata bản quyền phải tải/validate trước tile; missing key/error không fallback ngầm sang provider khác. Các ghi nhận Leaflet/Protomaps bên dưới là lịch sử. Không đổi backend routing, Flutter hay schema trong bước web này. `docs/maps/HERE_MAP_INTEGRATION.md` là đặc tả triển khai; key/live-service gate chưa đạt.

Tái sử dụng có chọn lọc từ `feature/quick-demo` theo `docs/demo/DEMO_TO_PRODUCTION_BRIDGE.md` — không viết lại từ đầu phần đã có:

- App shell + sidebar + auth UI (bước `2.1`).
- Component `TripMap` (bọc Leaflet, kế hoạch swap MapLibre GL JS theo TDR-002 — xem `TripMap.tsx` comment `TODO(production)` sẵn có).
- `useTripStore`/`useOfflineStore` pattern (Zustand) — đổi nguồn dữ liệu từ mock sang API thật, giữ nguyên contract state.

**Khác biệt so với demo cần lưu ý khi lên thật:**
- Demo dùng Leaflet + OSM public tile — sản phẩm thật chuyển MapLibre GL JS + Protomaps/Mapbox Free Tier (Open Question OQ-005, xem §8).
- Demo không có backend thật — web thật gọi `API_CONTRACT.md` + kết nối WebSocket gateway thật, không còn mock service trong `src/services/`.
- Cockpit lái xe trên web (`DrivingCockpit`) là **proof-of-concept UX cho mobile**, không phải màn hình chính thức của web dashboard sản phẩm thật (web dashboard là công cụ giám sát cho Fleet Operator, không phải nơi tài xế lái xe — xem `USER_STORIES.md` §3).

**Tài khoản web và responsive (bổ sung `WEB-00` 10/2026, review độc lập PASS; Review Manager phê duyệt 2026-10-10; chờ PR checks và merge tài liệu — chưa triển khai):** bốn màn tài khoản (`/account/profile`, `/account/privacy`, `/settings`, `/help`) và app shell responsive nằm hoàn toàn trong `apps/web`, không thêm module backend, API hay bảng. Hồ sơ đọc từ user đã xác thực qua `GET /api/auth/me`; preference "giảm chuyển động" lưu cục bộ trên trình duyệt theo `user.id`, tách khỏi token (`sessionStorage`) và không đồng bộ qua backend. Kiểm tra phiên dùng timeout riêng 15 giây, không phải timeout chung của `apiClient`. Chi tiết: `docs/web/WEB_ACCOUNT_RWD_SPEC.md`.

## 5. Mobile (Flutter)

### 5.1. Cấu trúc màn hình chính

```text
Login -> Vehicle List -> [chọn xe] -> Biometric Verify -> Trip Cockpit (Map + AR Lite) -> Trip Summary
```

Trip Cockpit tương ứng trực tiếp với "Driving Cockpit" đã proof-of-concept trên web demo — port lại UX, không thiết kế lại từ đầu.

### 5.2. Background Location Service

- Android: Foreground Service riêng (`LocationTrackingService`), start khi trip active, stop khi trip end hoặc consent bị rút — bắt buộc notification liên tục khi chạy (FR-BGLOC-02).
- iOS: `CLLocationManager` với luồng xin quyền 2 bước (When-In-Use trước, nâng cấp Always khi bắt đầu chuyến đi) — theo mitigation ở `RISK_REGISTER.md` R-16.
- Offline queue: SQLite local (không dùng `localStorage`/bộ nhớ tạm như bản demo — xem `docs/future/OFFLINE_SYNC_ARCHITECTURE.md` §Storage Engine để tham khảo lý do).

### 5.3. AR Lite trên mobile

- Camera preview + overlay cảnh báo là một widget riêng, có thể tắt hoàn toàn (feature flag) nếu thiết bị không đủ điều kiện (FR-AR-03).
- Không nhúng Unity/AR Foundation vào app chính — nếu R&D (§7) đạt test gate, tích hợp sau như một module tách biệt, không phải rewrite Trip Cockpit.

## 6. Realtime Layer

```text
Mobile --location:update--> WebSocket Gateway (NestJS) --location:broadcast--> Web Dashboard
                                      |
                                      v
                          MismatchDetectionModule (đánh giá inline)
```

- MVP: một NestJS Gateway instance, in-memory room theo `trip_id`/`vehicle_id` để broadcast đúng client đang theo dõi.
- Scale sau (không làm ở MVP): Redis adapter cho Socket.io khi cần nhiều instance backend (NFR-SCALE-01, TDR-004).
- Idempotency (NFR-SEC-03) nằm ở tầng database qua bảng `gps_event_dedup` riêng (xem `DATA_MODEL.md` §2.7), không phải ở Gateway — Gateway chỉ validate và forward, không tự lọc trùng bằng logic riêng để tránh lệch với đường batch sync.

## 7. Routing & AR/Terrain (R&D tách biệt)

- Routing MVP: `RoutingProvider` mock trả route khác nhau theo `vehicleType` (step `5.1`). Routing thật (OSRM/GraphHopper) là step `5.2`, đổi implementation, không đổi contract gọi từ web/mobile.
- AR Terrain Mesh: dự án Unity/AR Foundation **hoàn toàn tách biệt** khỏi monorepo chính (repo riêng hoặc thư mục riêng ngoài `apps/`), có test gate riêng (FPS, nhiệt, pin, low-light — xem `docs/03_REQUIREMENT_DELTA_V0_2.md` §5.1). Không merge vào `apps/mobile` cho tới khi đạt gate.
- **Cập nhật (08/2026):** thư mục cụ thể đã chốt là `research/ar-terrain-unity/` (ngoài `apps/`, tạo ở step `8.1` — chưa tồn tại tại thời điểm baseline tài liệu `8.0`). Prototype này là AR Terrain Thesis Prototype (báo cáo hội đồng), không có dependency vào `apps/backend`/`apps/web`/`apps/mobile`/`packages/shared-types`, và không gọi bất kỳ API nào của NovaWay. Chi tiết đầy đủ: `docs/research/AR_TERRAIN_THESIS_BASELINE.md`.
- **Cập nhật hướng sản phẩm (09/2026):** tách Survey Mode (LiDAR acquisition/georeference) khỏi Drive Mode (GPS/heading/speed + terrain catalog quét sẵn). Track luận văn vẫn local/offline và độc lập khỏi `apps/*`; integration tương lai phải đi qua adapter/capability boundary, không import LiDAR implementation vào logic cảnh báo. TPP/map overview là view mặc định khi lái, FPP là bổ sung và Second-Person không thuộc runtime. Xem `docs/research/AR_TERRAIN_SURVEY_DRIVE_MODE_ADDENDUM.md` và TDR-013.

## 8. Deployment Topology (mức khái niệm — nhiều điểm còn mở)

```text
[Mobile app] --HTTPS/WSS--> [Load Balancer] --> [Backend instance(s)] --> [PostgreSQL + PostGIS]
[Web dashboard] --HTTPS/WSS--------^
```

- MVP chạy được với **một** backend instance (không cần load balancer thật ở giai đoạn dev/demo nội bộ) — vẽ load balancer ở đây là định hướng cho khi cần nhiều instance, không phải yêu cầu bắt buộc ngay.
- CI/CD cụ thể (nhà cung cấp, môi trường staging/production) là Open Item — xem §9; step `9.2 chore/ci-cd-pipeline` sẽ hiện thực hoá sau khi chọn.

## 9. Open Items for D0.7 (cần chốt trước Requirement Baseline v1.0)

- ~~**Mobile stack (OQ-001)**~~ — **Đã chốt**: Flutter, dùng xuyên suốt `apps/mobile` từ step `0.2` đến `4.3`.
- **Tile provider (OQ-005):** Protomaps vs Mapbox Free Tier — cần technical spike (kiểm tra quota/pricing hiện hành) trước khi `apps/web` phụ thuộc vào một trong hai. **Vẫn mở** sau MVP — xem `docs/roadmap/OPEN_ITEMS_AFTER_MVP.md`.
- **Biometric provider (FR-BIOMETRIC-05, R-17):** chưa chọn SDK/dịch vụ cụ thể — ảnh hưởng trực tiếp `BiometricModule` và việc "không lưu ảnh thô" có thực sự đúng theo chính sách nhà cung cấp hay không. **Vẫn mở** sau MVP — `MockBiometricProvider` vẫn là adapter đang dùng. *Đính chính hiện trạng (10/2026, `WEB-00` review vòng 1, R04):* từ R2-6 đã có thêm `AwsRekognitionBiometricProvider`. Mock là mặc định theo cấu hình; AWS chỉ được chọn khi `BIOMETRIC_PROVIDER=aws-rekognition`. Provider thực tế của bản phát hành cần xác nhận riêng.
- ~~**Hosting/CI-CD provider**~~ — **Đã chốt**: CI (lint/test/build gate cho PR) là GitHub Actions (`.github/workflows/ci.yml`, step `9.2`). Hosting/CD: Railway (backend) + Vercel (web), chốt và triển khai thật từ R1, CD tự động từ R2-7, và chính thức dùng luôn cho production từ R3-6 (không dựng hạ tầng riêng — xem `docs/architecture/TDR-production-hosting.md`, `docs/roadmap/OPEN_ITEMS_AFTER_MVP.md` §6).
- ~~**`packages/shared-types` build tooling`**~~ — **Đã chốt**: pnpm workspaces (`pnpm-workspace.yaml`), dùng từ step `0.2`.

**MAP-H01 refinement (01/11/2026):** browser geolocation is an explicit one-shot map-view concern in `TripMap`, validated by `services/deviceLocation.ts`. It never enters Trip/GPS write adapters. A device marker/accuracy area is separate from vehicle/trail state. Retry stages one candidate raster source above the retained source, bounded to two, promoting only after successful load; no private MapLibre internals. Ended trips no longer unmount an already-shown map in this route visit. Managed local budget gateway remains outside the product backend and source repo.

**TRIP-W01 (01/11/2026, yêu cầu mới của chủ dự án):** UI chuẩn bị chuyến, định vị một lần tự động và lịch bản đồ 06:00/17:30 được đặc tả trước code tại `docs/web/WEB_TRIP_ENTRY_SPEC.md`. AC-ENTRY-01…07. Thay hướng observer-only ở mức entry/preflight; chưa cho phép start thật khi thiếu enrollment/face matching. Không đổi API/schema, không lưu ảnh mặt và không gọi dịch vụ trả phí. Liveness/mock không được tính là nhận diện đúng tài xế. Chính sách ignition/end còn PROPOSED, không suy app close thành tắt máy.


TRIP-LIFE00 (02/11/2026, yêu cầu chủ dự án tiếp tục hoàn thiện chuyến): web được kết thúc một chuyến đang có qua contract hiện hành, xác nhận và đối chiếu kết quả chưa rõ; phân biệt active chưa GPS / lookup lỗi / không có chuyến. Đặc tả trước code tại `docs/web/WEB_TRIP_END_SPEC.md` AC-END-01…08, thay giới hạn observer-only cho thao tác end. Không mở khoá start/nhận diện hay giả tín hiệu tắt máy; không đổi API/schema.


**ID-B01 — owner policy, 2026-11-02:** persistent encrypted derived driver reference, fixed30-day expiry and early deletion are explicitly selected by the owner. `docs/web/DRIVER_FACE_PROFILE_SPEC.md` is the authoritative schema/API/lifecycle and AC-PROFILE-01…07. This narrowly supersedes result-only/all-binary wording for encrypted derived references only; raw face image/video persistence remains prohibited. Enrollment is account-bound self-enrollment, not trusted initial identity vetting; matching/start is a separate dependency. Local presentation only, no paid fallback; backup/WAL erasure and production anti-spoof certification remain OPEN.


GPS-W01 (owner request2026-11-02, hardware deferred): foreground continuous device position/speed/trail with explicit local-only start/stop is specified before code in `docs/web/LIVE_DEVICE_GPS_SPEC.md`, AC-GPSW-01…06. Separate from server trip GPS and verification; no GPS upload/schema/API change or ignition/terrain certification.

ID-B02 (2026-11-02, owner-requested local software completion): docs/web/LOCAL_DRIVER_TRIP_START_SPEC.md AC-LOCALSTART-01…06 specifies atomic local matching/start before code, not production anti-spoof approval. Existing encrypted profile lock/expiry, no raw storage or paid fallback; owners only pending separate borrower track. No reusable matching proof. Partial unique index uniq_trips_active_per_vehicle, request UUID equals trip id; API/errors and idempotence are defined there. Hardware, physical GPS, terrain and independent/device gates remain separate.

TRIP-W02 (2026-11-02): docs/web/WEB_DRIVER_TRIP_START_SPEC.md AC-WSTART-01…06 defines real-profile/active-vehicle/fresh-fix/consent gates, explicit RAM-only camera, atomic local start and exact uncertain-result reconciliation before code. Active ACK alone triggers greeting. No mock/AWS fallback, GPS upload, new schema or production anti-spoof claim.

AUTH-W01 (owner request2026-11-03): docs/web/ACCOUNT_PASSWORD_SPEC.md AC-ACCOUNT-01…07 defines registration UI and authenticated POST /auth/password (current_password/new_password,204/no-store), atomic hash/version replacement, users.auth_version INTEGER default0/check>=0, versioned HTTP/WS authentication and single-process realtime revocation before code. Existing JWT missing ver is accepted only at account version0. No private face/account in shared QA; owner enters/confirms passwords; private local environment is a separate next step. Password change does not end trips or delete face references.

ENV-OWNER01 (2026-11-03): docs/web/PRIVATE_LOCAL_OWNER_SPEC.md AC-OWNERENV-01…07 specifies a separate free loopback Docker/DB/API workspace with DPAPI-protected random secrets and no account/face seed. Operational marker schema is novaway_local_control.workspace_marker(id UUID primary key,purpose TEXT,created_at TIMESTAMPTZ default now()), admin-only. BIND_HOST defaults0.0.0.0; private runtime uses127.0.0.1. REQUIRE_LOCAL_DRIVER_MATCH defaultsfalse; private=true disables legacy provider/start paths with DRIVER_MATCH_REQUIRED before paid/mock calls or writes. Existing500-attempt HERE ledger unchanged, no public/LAN exposure or cloud/billing change. Owner enters their password; no real identity/terrain/device certification.

GPS-W02 (2026-11-03): docs/web/TRIP_GPS_PUBLISHING_SPEC.md AC-GPSPUB-01…06 specifies foreground real device GPS to existing location:update after exact active-trip confirmation and sharing consent. Fresh known-speed samples only, volatile/no offline replay, stop on hidden/end/session/lifetime boundaries. Local presentation scope; raw retention/privacy/physical device/terrain gates remain OPEN. No schema/API change.

RND-PH01 (2026-11-03): docs/research/PHOTO_MESH_PIPELINE_SPEC.md is a local RGB photogrammetry feasibility experiment outside apps. It does not replace LiDAR/RTK8.x or close any physical/metric/terrain product gate. Public-sample evidence is distinct from the owner's three photos; no cloud inference or paid service.
SAF-AHEAD01 mẫu17/11/2026: [contract](web/ROAD_SAFETY_SAMPLE_CONTRACT.md) đặt `RoadSafetySource` giữa adapter và engine thuần. Fixture adapter/preview QA không được import vào chuyến thật; default source unavailable, không network hoặc lưu GPS. Không thay TerrainWarningSource bbox/Unity prototype hiện hành.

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
