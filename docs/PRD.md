# NovaWay — Product Requirements Document (PRD) v0.1

NAV-W02/NAV-W03 (15/11/2026), theo yêu cầu chủ dự án: [đặc tả activation, đúng loại xe và voice ưu tiên](web/GUIDANCE_ACTIVATION_AND_VOICE_SPEC.md) bổ sung trước code. Hai branch/gate riêng; không đổi schema, HTTP/WS hoặc nâng mức phí. Chỉ tiến bước với GPS tốt; preference voice chỉ boolean theo tài khoản, không lưu vị trí/lời đọc.

NAV-W01/JRN-MINI01 (owner15/11/2026): [chọn điểm đến/chỉ đường](web/DESTINATION_NAVIGATION_SPEC.md) và [bản đồ nổi](web/PERSISTENT_JOURNEY_MAP.md) bổ sung trải nghiệm chuyến local. Giữ cờ production tắt, không thay Privacy/device/terrain gates; không tự tính phí hoặc dùng mock như tuyến thật.

> **ACCOUNT-VEH00 (12/11/2026) — DESIGN CANDIDATE, NOT IMPLEMENTED.** Phạm vi mới do chủ dự án yêu cầu: hồ sơ nhận diện, xe chính chủ/mượn/thuê và giấy tờ thuê. [ACCOUNT_VEHICLE_RELATIONSHIP_DESIGN](web/ACCOUNT_VEHICLE_RELATIONSHIP_DESIGN.md) là ứng viên chưa duyệt; chưa thay phạm vi chỉ đọc của WEB-09 hoặc chứng nhận chủ xe hiện tại.

> **ACCOUNT-P01:** chủ dự án đã cho triển khai hồ sơ cá nhân trước theo [ACCOUNT_PERSONAL_PROFILE_SPEC](web/ACCOUNT_PERSONAL_PROFILE_SPEC.md). Thông tin do chủ tài khoản khai báo, mã hóa và xóa riêng; không tự xác minh căn cước hoặc chủ xe, không mở upload/cam kết thuê còn chưa chốt.

> Step D0.2. Nguồn: `docs/00_SOURCE_SUMMARY.md` → `docs/06_NEXT_STEP_D0_2_INPUT.md` (D0.1 v0.5). Tài liệu này **chưa yêu cầu code** — là draft PRD để D0.3 (Claude Opus + Gemini) review logic/risk/edge case trước khi chốt Requirement Baseline v1.0 ở D0.7.

## 0. Document Info

| | |
|---|---|
| Product | NovaWay |
| Doc | PRD |
| Version | v0.1 (D0.2 draft) |
| Status | Draft — chưa duyệt |
| Input | D0.1 v0.5 (`docs/00`–`docs/06`) |
| Companion docs | `SRS.md`, `USER_STORIES.md`, `ACCEPTANCE_CRITERIA.md`, `RISK_REGISTER.md`, `EDGE_CASES.md`, `DATA_REQUIREMENTS.md`, `API_REQUIREMENTS.md`, `TEST_STRATEGY.md` |

## 1. Vision

NovaWay là hệ thống định tuyến vị trí, quản lý phương tiện cá nhân hóa và cảnh báo địa hình thời gian thực cho người lái xe. Sản phẩm xác thực đúng người đang cầm lái gắn với đúng phương tiện, theo dõi hành trình theo thời gian thực, và tự động ghi nhận — không kết tội — mọi bất thường phát sinh trong chuyến đi, tạo thành một lớp dữ liệu tin cậy và minh bạch cho cả người dùng lẫn nền tảng vận hành.

Về lâu dài, NovaWay hướng tới việc cộng đồng người dùng cùng đóng góp dữ liệu địa hình (ổ gà, vật cản, điều kiện đường) để cải thiện độ an toàn chung của mạng lưới di chuyển.

## 2. Problem Statement

Các nền tảng có phương tiện được chia sẻ hoặc cho mượn (gọi xe công nghệ, cho thuê xe tự lái, đội xe doanh nghiệp/giao hàng) hiện xác thực **tài khoản**, không xác thực **người đang thực sự cầm lái** và **phương tiện đang thực sự được sử dụng**. Hệ quả:

- Không có cách đáng tin cậy để biết ai đang lái, đang lái xe gì, đi tuyến nào, tốc độ ra sao tại một thời điểm cụ thể.
- Khi có sự cố (tai nạn, tranh chấp, khiếu nại), không có dữ liệu hành trình để đối chiếu.
- Người dùng di chuyển trong khu vực mất mạng hoặc gặp địa hình nguy hiểm không có cảnh báo hoặc bằng chứng ghi nhận.
- Việc đối chiếu loại phương tiện đăng ký với hành vi di chuyển thực tế hiện không tồn tại như một cơ chế tự động, thân thiện với người lái.

## 3. Target Users

| Persona | Mô tả | Nhu cầu chính |
|---|---|---|
| **Driver (Tài xế)** | Người trực tiếp lái phương tiện đã đăng ký/được uỷ quyền | Bắt đầu/kết thúc chuyến đi nhanh, nhận cảnh báo an toàn rõ ràng không gây mất tập trung, không bị gián đoạn khi mất mạng |
| **Vehicle Owner (Chủ phương tiện)** | Người sở hữu xe, có thể cho người khác mượn | Biết ai đang dùng xe của mình, trong bao lâu |
| **Dashboard User / Fleet Operator** | Người quản lý vận hành (nền tảng gọi xe, đội xe doanh nghiệp) | Theo dõi vị trí realtime, xem lịch sử chuyến đi, nhận cảnh báo sai lệch phương tiện |

Ngoài phạm vi MVP: hành khách/người nhận hàng, admin toàn quyền, đơn vị bảo hiểm (xem §6, §7).

## 4. Goals & Success Metrics

Mục tiêu MVP là **chứng minh luồng nghiệp vụ cốt lõi hoạt động ổn định**, không phải tối ưu tăng trưởng người dùng. Success metrics ở giai đoạn MVP mang tính kỹ thuật/vận hành, không phải kinh doanh:

| Mục tiêu | Chỉ số | Ngưỡng đạt MVP |
|---|---|---|
| Luồng chuyến đi hoàn chỉnh chạy được đầu-cuối | % lần chạy thử pass MVP Test Gate (`docs/05_MVP_SCOPE_DRAFT.md` §6) | 100% trên môi trường dev/staging |
| Vị trí realtime tới đúng dashboard | Độ trễ marker cập nhật trên web khi online | ≤ 5 giây |
| Không mất dữ liệu khi mất mạng | % GPS event queued offline được đồng bộ thành công khi có mạng lại | 100% (trừ event thật sự invalid) |
| Cảnh báo sai lệch phương tiện không làm phiền quá mức | Tỉ lệ cảnh báo tự ẩn đúng 10 giây, không chặn thao tác khác | 100% theo Acceptance Criteria |
| Ổn định khi test lặp lại | App/backend không crash sau nhiều vòng test bằng Developer Mode | 0 crash trong test suite mô phỏng mất mạng/thermal/low-light |

Các chỉ số kinh doanh (số chuyến đi thật, tỉ lệ giữ chân người dùng, doanh thu) nằm ngoài phạm vi PRD MVP này — sẽ bổ sung khi có bản pilot với người dùng thật.

## 5. MVP Scope (Product View)

Chi tiết kỹ thuật đầy đủ nằm ở `SRS.md`; đây là tóm tắt ở góc nhìn sản phẩm.

1. **Đăng nhập & tài khoản** — đăng ký/đăng nhập, JWT session.
2. **Quản lý phương tiện** — thêm/sửa/xoá xe, chọn xe đang hoạt động; phải có xe mới bắt đầu được chuyến đi.
3. **Chuyến đi (Trip)** — bắt đầu/kết thúc chuyến đi trên mobile, có sự đồng ý (consent) chia sẻ vị trí trước khi tracking.
4. **Theo dõi realtime** — mobile gửi GPS qua WebSocket khi online; web dashboard thấy marker cập nhật theo thời gian thực.
5. **Hoạt động khi mất mạng** — mobile lưu hàng đợi cục bộ, đồng bộ lại qua REST batch (`POST /api/trips/sync`) khi có mạng, không trùng lặp dữ liệu.
6. **Cảnh báo sai lệch phương tiện (Vehicle Mismatch Detection)** — phát hiện mềm khi hành vi di chuyển không khớp loại xe đã đăng ký; chỉ nhắc nhở, không khoá tài khoản.
7. **Cảnh báo địa hình / AR Lite** — overlay cảnh báo trực quan trên màn hình sử dụng phương tiện, có fallback khi thiết bị không đủ điều kiện (nóng, pin yếu, thiếu sáng).
8. **Nhật ký chuyến đi (Trip Logs)** — lưu lại lịch sử chuyến đi dài hạn; dữ liệu GPS thô chỉ lưu có thời hạn.
9. **Xác thực khuôn mặt gắn phương tiện (Biometric Vehicle Binding)** — trước khi bắt đầu chuyến đi, người dùng xác thực khuôn mặt để xác nhận đúng người đang được phép sử dụng phương tiện đã chọn. Đây là tính năng trọng tâm đã trình bày ở bản demo, chính thức đưa vào MVP theo quyết định ở `REVIEW_NOTES.md` §1.
10. **Uỷ quyền phương tiện / xe mượn (Vehicle Authorization)** — chủ xe có thể cấp quyền sử dụng xe cho người khác trong một khoảng thời gian xác định; người mượn chỉ xác thực và bắt đầu chuyến đi được khi uỷ quyền còn hiệu lực.
11. **Developer Mode / Simulator** — chế độ ẩn dành cho dev/test, không hiển thị cho người dùng thường.

## 5.1. Implementation Priority (thứ tự triển khai trong MVP)

MVP đưa mục 9–10 (Biometric Vehicle Binding, Vehicle Authorization) vào phạm vi chính thức, nhưng **thứ tự xây dựng ưu tiên nền tảng lõi trước**, theo đúng quyết định của người dùng ở D0.6:

1. **Nền tảng trước:** Auth cơ bản, Vehicle CRUD, Trip lifecycle, Realtime location, Offline sync — đây là xương sống mọi tính năng khác đều phụ thuộc vào.
2. **Sau đó:** Vehicle Mismatch Detection, Driver-friendly Warning UI, AR Lite — các lớp cảnh báo dựa trên dữ liệu GPS đã ổn định.
3. **Tiếp theo:** Biometric Vehicle Binding + Vehicle Authorization — cần Auth và Vehicle Management đã vững để gắn vào đúng chỗ, không xây trước khi nền tảng chưa ổn định.

Chi tiết vị trí trong micro-step plan: xem `NovaWay_COMPLETE_MICRO_STEP_PLAN.md` các step mới `1.5`–`1.6` (chèn sau `1.4 feat/vehicle-management-api`, trước khi sang `2.1 feat/web-foundation`).

## 5.2. Tài khoản web và responsive (bổ sung sau Baseline — `WEB-00`, review độc lập PASS; Review Manager phê duyệt 2026-10-10; chờ PR checks và merge tài liệu)

> Bổ sung 10/2026 theo micro-step `WEB-00`. Chủ dự án đã đồng ý **hướng** triển khai; nội dung: review độc lập PASS; Review Manager phê duyệt 2026-10-10; chờ PR checks và merge tài liệu (`docs/REVIEW_NOTES.md` §35–§37). Chưa có phần nào được triển khai — các màn `/account/profile`, `/account/privacy`, `/settings`, `/help` hiện vẫn là placeholder. Đặc tả đầy đủ: `docs/web/WEB_ACCOUNT_RWD_SPEC.md`; yêu cầu: `SRS.md` §1.15/§2.1.

Mở rộng mục 1 "Đăng nhập & tài khoản" ở phía web, giữ web là công cụ quản lý/giám sát (bắt đầu/kết thúc chuyến vẫn chỉ trên mobile):

- **Phiên đăng nhập web** phục hồi được khi kiểm tra phiên lỗi mạng/máy chủ: có trạng thái lỗi, thử lại, timeout 15 giây chỉ cho bước kiểm tra phiên; lỗi khác `401` không tự đăng xuất.
- **Hồ sơ cá nhân** chỉ đọc email của tài khoản đang đăng nhập.
- **Quyền riêng tư** là trang thông tin có nguồn, phát hành sau gate nội dung riêng về thời hạn lưu dữ liệu và chính sách nhà cung cấp.
- **Cài đặt ứng dụng** chỉ có lựa chọn hiệu ứng "Theo hệ thống" / "Giảm chuyển động", lưu trên trình duyệt theo tài khoản.
- **Trợ giúp** theo các flow và route có thật.
- **Responsive**: drawer dưới 1024 CSS px, sidebar từ 1024; dùng được trong ma trận viewport/zoom đã xác định. Không hứa hỗ trợ mọi thiết bị.

Không thuộc đợt này (cần vòng đặc tả riêng nếu muốn làm): sửa hồ sơ/avatar/số điện thoại, đổi email/mật khẩu, quên mật khẩu, xoá/export tài khoản, quản lý phiên toàn thiết bị, điều khiển consent/GPS từ web, theme sáng/tối, ngôn ngữ, đồng bộ cài đặt đa thiết bị, kênh hỗ trợ/ticket, dashboard metric mới, start/stop trip trên web, backend retention job. Không thêm API hay bảng dữ liệu.

## 6. Out of Scope (MVP)

- Full Unity AR Mesh Grid nhúng vào app chính (xem R&D, §8).
- Kafka/NATS hoặc hạ tầng realtime quy mô lớn.
- Gamification (điểm thưởng, huy hiệu).
- Crowdsourced Trust Verification ở mức production (xác thực chéo nhiều nguồn).
- Nhận diện vật cản bằng AI camera ở mức production.
- Cổng quản trị (admin portal) đầy đủ.
- Tải bản đồ offline.
- Tự vận hành (self-host) tile server.
- App Attestation / Play Integrity / DeviceCheck.
- Thanh toán / gói thuê bao.
- Routing engine thật (MVP dùng route mock theo loại phương tiện).

## 7. Post-MVP

- Crowdsourced Trust Verification (xác thực cảnh báo địa hình qua nhiều nguồn).
- Gamification cho người đóng góp dữ liệu.
- Redis adapter cho realtime scale.
- Trip analytics nâng cao.
- Tích hợp routing engine thật (OSRM/GraphHopper).
- Push notification.
- Kiểm duyệt nội dung (admin moderation).
- App Attestation / device trust score.
- Tự vận hành tile server/vector tiles nếu cần kiểm soát chi phí.

## 8. R&D Track

- Unity AR Terrain Mesh prototype (tách biệt hoàn toàn khỏi mobile app chính cho tới khi đạt test gate riêng: FPS, nhiệt độ, pin, độ ổn định, fallback ánh sáng yếu). **Baseline cụ thể (08/2026):** đây là một prototype nghiên cứu độc lập cho báo cáo hội đồng, không phải tính năng NovaWay MVP — phạm vi/thiết bị/timeline đầy đủ ở `docs/research/AR_TERRAIN_THESIS_BASELINE.md`. **Hướng sản phẩm làm rõ 09/2026:** Survey Mode thu thập địa hình bằng LiDAR; Drive Mode trên thiết bị phổ thông dùng bản đồ quét sẵn để cảnh báo sớm, TPP mặc định/FPP bổ sung; xem addendum Survey/Drive. Chưa thêm hướng này vào MVP.
- Thuật toán phát hiện ổ gà/vật cản bằng camera AI.

## 9. Assumptions & Dependencies

- Backend MVP: NestJS + TypeScript, PostgreSQL + PostGIS (xem `docs/04_TECH_DECISION_RECORD.md`).
- Mobile: Flutter (cần xác nhận cuối tại D0.2/D0.3 — xem Open Questions).
- Web: React, bản đồ ưu tiên MapLibre GL JS.
- Tile provider: hướng mới do chủ dự án yêu cầu 30/10/2026 là HERE. MAP-H01 tích hợp web qua Raster Tile API v3, giữ MapLibre; Flutter là bước riêng. Chưa có account/key, chưa xác minh gói dịch vụ hoặc live rendering. Chi tiết/phạm vi: `docs/maps/HERE_MAP_INTEGRATION.md`. Quyết định Protomaps trước đó được giữ trong TDR làm lịch sử.
- Có kết nối Internet không ổn định là điều kiện vận hành bình thường, không phải ngoại lệ — toàn bộ thiết kế phải giả định mất mạng có thể xảy ra bất kỳ lúc nào trong chuyến đi.

## 10. Open Questions Carried Into MVP Design

Danh sách đầy đủ + mức độ ưu tiên: `docs/01_OPEN_QUESTIONS.md` §2 (OQ-001 → OQ-014). Các câu hỏi có ảnh hưởng trực tiếp tới PRD/SRS đã được trả lời tạm thời trong tài liệu này và `SRS.md`; câu hỏi còn treo được liệt kê lại ở cuối `SRS.md` §7.

## 11. Terminology Rules

- Luôn dùng **NovaWay**, không dùng "NovaPay".
- Không dùng "gian lận", "chống gian lận", "phạt nguội", "camera phạt nguội".
- Dùng **"sai lệch phương tiện"** / **"Vehicle Mismatch Detection"**, **"xác nhận lại phương tiện"**, **"cảnh báo an toàn"**, **"cảnh báo địa hình"**.

**Cập nhật MAP-H01 (01/11/2026):** chủ dự án yêu cầu sửa vị trí cá nhân. Bản đồ có thao tác tìm vị trí thiết bị rõ ràng, báo sai số do trình duyệt cung cấp, tách khỏi marker phương tiện; không ghi GPS chuyến đi. Có thể chủ động mở bản đồ khi chưa có chuyến. AC-MAPH-09…11 trong `docs/maps/HERE_MAP_INTEGRATION.md`; không thay quy tắc consent/start trip cho upload GPS.

**TRIP-W01 (01/11/2026, yêu cầu mới của chủ dự án):** UI chuẩn bị chuyến, định vị một lần tự động và lịch bản đồ 06:00/17:30 được đặc tả trước code tại `docs/web/WEB_TRIP_ENTRY_SPEC.md`. AC-ENTRY-01…07. Thay hướng observer-only ở mức entry/preflight; chưa cho phép start thật khi thiếu enrollment/face matching. Không đổi API/schema, không lưu ảnh mặt và không gọi dịch vụ trả phí. Liveness/mock không được tính là nhận diện đúng tài xế. Chính sách ignition/end còn PROPOSED, không suy app close thành tắt máy.


TRIP-LIFE00 (02/11/2026, yêu cầu chủ dự án tiếp tục hoàn thiện chuyến): web được kết thúc một chuyến đang có qua contract hiện hành, xác nhận và đối chiếu kết quả chưa rõ; phân biệt active chưa GPS / lookup lỗi / không có chuyến. Đặc tả trước code tại `docs/web/WEB_TRIP_END_SPEC.md` AC-END-01…08, thay giới hạn observer-only cho thao tác end. Không mở khoá start/nhận diện hay giả tín hiệu tắt máy; không đổi API/schema.


**ID-B01 — owner policy, 2026-11-02:** persistent encrypted derived driver reference, fixed30-day expiry and early deletion are explicitly selected by the owner. `docs/web/DRIVER_FACE_PROFILE_SPEC.md` is the authoritative schema/API/lifecycle and AC-PROFILE-01…07. This narrowly supersedes result-only/all-binary wording for encrypted derived references only; raw face image/video persistence remains prohibited. Enrollment is account-bound self-enrollment, not trusted initial identity vetting; matching/start is a separate dependency. Local presentation only, no paid fallback; backup/WAL erasure and production anti-spoof certification remain OPEN.


GPS-W01 (owner request2026-11-02, hardware deferred): foreground continuous device position/speed/trail with explicit local-only start/stop is specified before code in `docs/web/LIVE_DEVICE_GPS_SPEC.md`, AC-GPSW-01…06. Separate from server trip GPS and verification; no GPS upload/schema/API change or ignition/terrain certification.

ID-B02 (2026-11-02, owner-requested local software completion): docs/web/LOCAL_DRIVER_TRIP_START_SPEC.md AC-LOCALSTART-01…06 specifies atomic local matching/start before code, not production anti-spoof approval. Existing encrypted profile lock/expiry, no raw storage or paid fallback; owners only pending separate borrower track. No reusable matching proof. Partial unique index uniq_trips_active_per_vehicle, request UUID equals trip id; API/errors and idempotence are defined there. Hardware, physical GPS, terrain and independent/device gates remain separate.

TRIP-W02 (2026-11-02): docs/web/WEB_DRIVER_TRIP_START_SPEC.md AC-WSTART-01…06 defines real-profile/active-vehicle/fresh-fix/consent gates, explicit RAM-only camera, atomic local start and exact uncertain-result reconciliation before code. Active ACK alone triggers greeting. No mock/AWS fallback, GPS upload, new schema or production anti-spoof claim.

AUTH-W01 (owner request2026-11-03): docs/web/ACCOUNT_PASSWORD_SPEC.md AC-ACCOUNT-01…07 defines registration UI and authenticated POST /auth/password (current_password/new_password,204/no-store), atomic hash/version replacement, users.auth_version INTEGER default0/check>=0, versioned HTTP/WS authentication and single-process realtime revocation before code. Existing JWT missing ver is accepted only at account version0. No private face/account in shared QA; owner enters/confirms passwords; private local environment is a separate next step. Password change does not end trips or delete face references.

ENV-OWNER01 (2026-11-03): docs/web/PRIVATE_LOCAL_OWNER_SPEC.md AC-OWNERENV-01…07 specifies a separate free loopback Docker/DB/API workspace with DPAPI-protected random secrets and no account/face seed. Operational marker schema is novaway_local_control.workspace_marker(id UUID primary key,purpose TEXT,created_at TIMESTAMPTZ default now()), admin-only. BIND_HOST defaults0.0.0.0; private runtime uses127.0.0.1. REQUIRE_LOCAL_DRIVER_MATCH defaultsfalse; private=true disables legacy provider/start paths with DRIVER_MATCH_REQUIRED before paid/mock calls or writes. Existing500-attempt HERE ledger unchanged, no public/LAN exposure or cloud/billing change. Owner enters their password; no real identity/terrain/device certification.

GPS-W02 (2026-11-03): docs/web/TRIP_GPS_PUBLISHING_SPEC.md AC-GPSPUB-01…06 specifies foreground real device GPS to existing location:update after exact active-trip confirmation and sharing consent. Fresh known-speed samples only, volatile/no offline replay, stop on hidden/end/session/lifetime boundaries. Local presentation scope; raw retention/privacy/physical device/terrain gates remain OPEN. No schema/API change.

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
