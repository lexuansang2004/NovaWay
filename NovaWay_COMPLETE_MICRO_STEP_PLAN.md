# NovaWay Complete Micro-Step Plan — AI + Skills + Test Gate

Nguyên tắc: không code khi tài liệu chưa đạt Requirement Baseline v1.0; mỗi branch chỉ làm một nghiệp vụ nhỏ; test pass mới sang bước tiếp theo.

| Step bổ sung | Branch | Phạm vi / gate | Commit |
|---|---|---|---|
| SAF-VOICE02 LOCAL CHECKED + nạp local — catalog thật chưa có | feat/journey-traffic-sign-integration | JOURNEY_SIGN_INTEGRATION/VERIFICATION; LiveMap adapter/HUD/shared voice/2setting; root438/357,59Chrome+15guard/1artifact, native1km/mute/terrain/sai tầng; giữ fee/data | feat: integrate traffic sign alerts into journeys |
| SAF-VOICE01 LOCAL CHECKED — real sign source chưa tích hợp | feat/traffic-sign-voice-alerts | TRAFFIC_SIGN_VOICE_CONTRACT/VERIFICATION;68mapping + P127 động, lọc/cooldown45s/shared arbiter; root430/357,34unit mới,6Chrome +3voice regression; native5/5 một lượt,3start/end/0error, không fee | feat: add traffic sign voice alerts |
| SAF-DATA03 TESTED_WITH_FIXTURE — snapshot thật chưa lấy được | feat/road-safety-source-import | ROAD_SAFETY_IMPORT_CONTRACT/VERIFICATION; OSM/Mapillary candidate không nâng verified; QA replay50km/h/nguồn, root396/357,26unit mới,18Chrome; native replay/pause/reset/limits/error/retry, chưa có real catalog | feat: import road safety source candidates |
| SAF-DATA02 RESEARCH RECORDED — chưa chọn nguồn phát hành | docs/road-safety-source-evaluation | ROAD_SAFETY_SOURCE_EVALUATION; đối chiếu nguồn chính thức Mapillary/OSM/Overpass/Vietmap, phí/quyền/coverage và đổi web sang Flutter; không token/API mới hoặc dữ liệu owner | docs: evaluate road safety data sources |
| SAF-AHEAD01 TESTED_WITH_FIXTURE — chuyến thật chưa tích hợp | feat/route-safety-lookahead | ROAD_SAFETY_SAMPLE_CONTRACT/VERIFICATION; engine qua source interface, catalog tổng hợp, khoảng cách polyline/chiều/xe/tầng/hiệu lực và current/upcoming; root370/357,31unit mới,12Chrome và native; preview riêng không build vào app owner | feat: add route safety lookahead |
| QA-SAF02 AUDIT RECORDED — thiếu feature và regression chưa đạt | docs/road-safety-checklist-recheck | docs/web/ROAD_SAFETY_RECHECK_20261116.md; root339/357,Chrome112/120, native mẫu17/11 tái hiện mini che password; biển1km/giới hạn khu vực chưa có; GPS điện thoại HTTPS làm sau | docs: record road safety checklist recheck |
| NAV-HUD01 LOCAL CHECKED — chạy đường NOT_RUN | feat/journey-guidance-hud | docs/web/JOURNEY_GUIDANCE_HUD.md; root339/357,Chrome38; native GPS mô phỏng/zoom110%, owner HERE scooter và chờ GPS76m; thao tác/khoảng cách, voice/full-map/PiP/reflow, không thêm nguồn lane/biển hoặc nâng cap | feat: add journey guidance header |
| ENV-WEB02 LOCAL CHECKED — màn hình đăng nhập đã dựng được | fix/managed-local-web-build | docs/web/MANAGED_LOCAL_WEB_BUILD.md; /here, đúng API/WS, Chrome production artifact smoke và native form/map, real login200/read-only13ghi nhận; root326/357; không thay budget/DB | fix: validate managed local web builds before use |
| QA-LANG01 LOCAL CHECKED — chạy đường NOT_RUN | fix/here-vietnamese-instructions | HERE_VIETNAMESE_INSTRUCTIONS; exact vi + guards, root326/357 và Chrome29; native HERE38chặng Việt/two scooter routes/start chờ GPS70m, local voice thử; không đổi budget/mode/DB | fix: request Vietnamese HERE route instructions |
| SAF-PLAN01 DOCS — checklist bổ sung, chưa triển khai | docs/road-safety-implementation-checklist | docs/web/ROAD_SAFETY_IMPLEMENTATION_CHECKLIST.md; thứ tự, phụ thuộc, đầu ra, gate và trạng thái theo SAF-00/01; giữ riêng lỗi QA hiện có; không sửa code/runtime/fee | docs: plan road safety implementation steps |
| QA-CUR01 AUDIT RECORDED — regression CHƯA ĐẠT | docs/current-feature-verification | CURRENT_FEATURE_VERIFICATION_20261116; root325/335,Chrome381/461 +access16/16; native32ghi nhận;80lỗi triage, English instructions/mini overlap còn mở; integrity21bảng/2keys khớp, cap không đổi | docs: record current feature verification checklist |
| SAF-01 PROPOSED — đối chiếu nghiên cứu, chưa code | docs/road-safety-evidence-refinement | ROAD_SAFETY_EVIDENCE_REFINEMENT; confidence/map matching, kiểm chứng cộng đồng/AI, không suy FCD thành giới hạn, DR có nhãn; backlog LOC-MM01/SAF-COM01/LOC-DR01/SAF-FCD01 có điều kiện, không fee | docs: refine road safety evidence requirements |
| SAF-00 PROPOSED — chờ chủ dự án chốt scope mới | docs/road-safety-guidance-scope | docs/web/ROAD_SAFETY_GUIDANCE_PROPOSAL.md; F1–F6 và backlog NAV-HUD01/SAF-DATA01/SAF-AHEAD01/SAF-HUD01/NAV-JCT01/CV-SIGN01; dữ liệu1km khác camera, không bật thêm API/fee/code | docs: propose road safety guidance scope |
| NAV-LOC01 LOCAL CHECKED — chạy đường NOT_RUN | fix/reuse-journey-device-location | REUSE_JOURNEY_LOCATION_VERIFICATION; root325/335,Chrome62; native một bấm tự cập nhật GPS73m→HERE scooter4,1km/10phút; giữ cap và gate GPS | fix: reuse journey location for route planning |
| NAV-LOC01-R1 WEB QA PASS — iPhone pending | fix/web-iphone-journey-controls | Recover route origin and Journey controls on narrow Web screens | Codex Web | NAV-LOC01 / NAV-HUD01 | One stale-origin refresh, destination focus, visible GPS lookup and non-overlapping full-map controls. | Web 1726/1726, lint/build pass; Journey Chrome fixtures 44/44; new local HTTPS bundle verified, iPhone pending | fix(web): recover iphone journey controls |
| NAV-POI01 LOCAL CHECKED — chạy đường còn NOT_RUN | fix/here-destination-place-search | HERE_DESTINATION_SEARCH_VERIFICATION; root325/335,Chrome52; native tên trường/địa chỉ phân biệt/2 tuyến scooter4,1–4,3km/38 bước/đổi tuyến/start/voice test đạt; GPS69m giữ chờ; budget50 không nâng lại | fix: search HERE places with location context |
| NAV-BUD02 LOCAL CHECKED — thực địa chưa nghiệm thu | fix/reserve-here-navigation-budget | HERE_RESERVED_NAVIGATION_BUDGET; root324/331,Chrome160; native geocode/address+scooter4,1km/43 bước và start/watch local đạt; giữ số cũ,1000/map950/nav50; tên POI còn lỗi riêng | fix: reserve a bounded HERE navigation allowance |
| MAP-LOC02 LOCAL CHECKED | fix/device-location-loading-feedback | DEVICE_LOCATION_LOADING; root324/325,Chrome160/160; spinner/busy/disabled, reduced-motion/fallback/deadline và native mũi tên chờ→xong đạt; đã nạp local | fix: show device location lookup progress |
| NAV-W04 LOCAL CHECKED — nghe thực/chạy đường chưa nghiệm thu | fix/guidance-test-feedback | GUIDANCE_ACTIVATION_AND_VOICE_SPEC §NAV-W04; hint audio, cap local rõ, khóa request sau budget, voice thử độc lập; root324/325 và Chrome156/156; native owner API/voice, QA chặng tổng hợp đạt; không nâng/reset trần | fix: clarify guidance voice and budget feedback |
| NAV-W02 LOCAL CHECKED — thực địa chưa nghiệm thu | fix/guidance-start-and-vehicle-routing | GUIDANCE_ACTIVATION_AND_VOICE_VERIFICATION; tự watch local, giữ gate GPS/quyền chia sẻ, kiểm mode/notices; root cuối323/325, Chrome154/154 cùng W03; native GPS tổng hợp đạt, HERE mới và chạy đường NOT_RUN | fix: start guidance tracking and validate vehicle routes |
| NAV-W03 LOCAL CHECKED — real terrain chưa nghiệm thu | feat/journey-guidance-voice | GUIDANCE_ACTIVATION_AND_VOICE_VERIFICATION; voice local theo bước, ưu tiên terrain qua adapter, setting riêng; root323/325, Chrome154/154, Computer Use local TTS/GPS tổng hợp đạt; real terrain/chạy đường NOT_RUN | feat: add prioritized journey guidance voice |
| DRIVER-W03 ✅ | fix/driver-verification-retry-feedback | docs/web/DRIVER_RETRY_FEEDBACK.md; phản hồi429, chờ có kiểm soát; root gates PASS web294/backend306, Chrome fixture22/22; đã nạp runtime cùng GPS-W03 | fix: clarify driver verification retry feedback |
| GPS-W03 ✅ | fix/trip-realtime-endpoint | docs/web/TRIP_REALTIME_RECOVERY.md; endpoint chung, ready xác thực, chú thích định vị; root gates PASS web303/backend306, Chrome fixture109/109 và native kết nối thật PASS; chưa nghiệm thu tốc độ/GNSS khi di chuyển | fix: align trip realtime endpoint with api |
| JRN-MINI01 ✅ desktop local | feat/persistent-journey-map | docs/web/PERSISTENT_JOURNEY_MAP.md; root/Chrome gate và native menu/bubble/PiP trên Paint/return PASS cùng NAV-W01; không nghiệm thu mobile/background khóa màn hình | feat: keep active journey map visible |
| NAV-W01 code/preview ✅; thực địa chưa chạy | feat/destination-navigation | docs/web/DESTINATION_NAVIGATION_SPEC.md và DESTINATION_NAVIGATION_VERIFICATION.md; root web312/backend321, Chrome151/151, HERE thật/Chrome search và xem tuyến PASS; GPS laptop69m chưa đủ nghiệm thu chỉ dẫn khi di chuyển | feat: add destination navigation |

> **Demo Bridge (07/2026)**: Bản demo trên branch `feature/quick-demo` (chi tiết tại `/demo/step-00..12` và `docs/demo/DEMO_TO_PRODUCTION_BRIDGE.md`) được xây theo nguyên tắc Clean Demo Foundation — KHÔNG phải throwaway. Khi vào các step 2.1–2.3 (web foundation/auth/vehicle UI), 3.2 (web live map) và 7.2 (analytics), ưu tiên tái sử dụng có chọn lọc từ demo: app shell + sidebar, auth flow UI, component `FaceScanner`, `TripMap`, store `useTripStore`/`useOfflineStore`, mock services trong `src/services/` (thay bằng real API) và mock data trong `src/mocks/` (thay bằng backend). Cockpit lái xe trên web là proof-of-concept UX cho mobile app (Flutter) ở các step 4.x.
>
> **Bổ sung D0.6 (Biometric + Vehicle Authorization)**: Review D0.5 (`docs/REVIEW_NOTES.md` §1) phát hiện tính năng đầu tàu của demo — xác thực khuôn mặt gắn phương tiện + chủ xe uỷ quyền người mượn có thời hạn — chưa có trong bản plan gốc. Người dùng đã quyết định đưa vào MVP, ưu tiên triển khai **sau** nền tảng lõi. Đã chèn step `1.5` và `1.6` bên dưới, đặt sau `1.4` (Vehicle API) và trước `2.1` (Web foundation) — đúng thứ tự ưu tiên đã chốt (`PRD.md` §5.1).
>
> **Sửa lỗi sequencing 1.2 (07/2026)**: Trước khi code step `1.2`, phát hiện Target của dòng `1.2` từng ghi "Migration users, vehicles, trip_logs draft" — nhưng `trip_logs.trip_id` REFERENCES `trips(id)` (`DATA_MODEL.md` §2.6), mà bảng `trips` chưa được migrate ở step nào trước `7.1` (vì `trips` phụ thuộc `biometric_verifications` của step `1.6`). Migrate `trip_logs` ở `1.2` sẽ tạo FK trỏ tới bảng chưa tồn tại. Đã sửa: `1.2` chỉ còn `users` + `vehicles` (khớp đúng commit message sẵn có "add database schema for users and vehicles"); `trips` + `trip_logs` dời sang migrate chung ở `7.1` — đúng lúc `trips` lần đầu được tạo. Xem `docs/DATA_MODEL.md` §3.
>
> **Sửa lỗi sequencing 3.1 (07/2026)**: Trước khi code step `3.1`, phát hiện `raw_gps_events.trip_id` cũng REFERENCES `trips(id)` (`DATA_MODEL.md` §2.7) — cùng loại lỗi như trên, vì kế hoạch trước đó đặt `trips` ở `7.1`, sau cả `3.1`. Do `trips` chỉ phụ thuộc `biometric_verifications` (đã có từ `1.6`), không phụ thuộc `trip_logs`, nên tách `trips` ra khỏi `trip_logs`: migrate `trips` ngay ở `3.1` (chỉ schema, phục vụ `raw_gps_events` — Trip API thật vẫn xây ở `7.1`), giữ `trip_logs` ở `7.1` như cũ. Xem `docs/DATA_MODEL.md` §3.
>
> **⏸️ Hoãn step 8.1 (07/2026)**: `feat/ar-terrain-prototype` cần Unity + AR Foundation, với test gate bắt buộc đo trên thiết bị AR thật (FPS/nhiệt/pin/ánh sáng yếu). Môi trường triển khai hiện tại không có Unity/Unity Hub lẫn thiết bị AR thật. Đã hoãn cho tới khi có đủ công cụ, không scaffold code Unity chưa kiểm chứng được. Đây là nhánh R&D tách biệt hoàn toàn khỏi `apps/mobile` (xem `03_REQUIREMENT_DELTA_V0_2.md` §5.1, TDR-003) nên không chặn phần còn lại của MVP — các step `9.1`/`9.2` đã hoàn tất bình thường sau đó. Xem `docs/REVIEW_NOTES.md` §15.
>
> **✅ Baseline AR Terrain Thesis Prototype — step `8.0` APPROVED (2026-08-24):** prototype nghiên cứu độc lập cho báo cáo hội đồng, không thuộc MVP/Sprint R8, không chặn roadmap sản phẩm chính. Baseline: `docs/research/AR_TERRAIN_THESIS_BASELINE.md`; lịch sử phê duyệt ở `docs/REVIEW_NOTES.md` §16. **Trạng thái cập nhật 2026-09-23:** `8.1a` Windows Editor đã COMPLETED/merge qua PR #76 (commit `9b8a692fb7284c9e84382319f527c344ca57dfd9`; §24); `8.1c` Drive Visual Mock đã COMPLETED/merge qua PR #79 (commit `29db6b8f3b27a7194f8c65e10846db70e780abce`; §26). MacBook Air M3 đã xác minh macOS 15.3.1, Xcode 16.4 build `16F6` và active developer directory đúng; iPhone 11 Pro/iOS 18.3.1 có sẵn. Data volume chỉ còn `15Gi` khả dụng, đã dùng 92%, nên cài Unity đang BLOCKED cho tới khi chủ máy đồng ý giải phóng dung lượng và kiểm tra lại. `8.1b` vẫn PENDING cho tới khi Unity Mac import và build/ký/cài/chạy thật PASS. iPhone 16 Pro chưa có nên `8.2`/LiDAR vẫn BLOCKED và timeline AT RISK. Hướng sản phẩm được làm rõ ở `8.0b`: Survey Mode dùng LiDAR thu thập cục bộ; Drive Mode trên thiết bị phổ thông dùng bản đồ đã quét sẵn để cảnh báo sớm, TPP mặc định/FPP bổ sung/không dùng Second-Person runtime. Phạm vi đo 10×10 m, 5 control + 3 checkpoint, rigid scale=1 + `C_AXIS`, RMSE, PLY/GLB và code freeze 15/11 giữ nguyên.

> **Cập nhật 2026-09-27:** `8.1b` đã COMPLETED sau PR #80 merge (`3f6e5e6`); cùng `8.1a`, nhóm toolchain smoke `8.1` đã xong. Đoạn trạng thái 23/09 ở trên được giữ như lịch sử. `8.2` vẫn BLOCKED cho tới khi có iPhone 16 Pro vật lý, smoke cài/khởi chạy trên chính thiết bị và runtime Scene Reconstruction capability check (REVIEW_NOTES §39).

> **Chuỗi WEB-00…WEB-13 — trạng thái 2026-10-21:** WEB-00 đã được agent điều phối phê duyệt độc lập và merge qua PR #87; tự phê duyệt của tác giả tại REVIEW_NOTES §38 không được tính là độc lập. WEB-01 đã qua review độc lập cuối và merge qua PR #88 (`4be69b8`). Hồ sơ cùng nguồn CI/review: `docs/REVIEW_NOTES.md` §43. WEB-02 đã merge PR #89, WEB-03 đã merge PR #90 tại `20b9bc5`, WEB-04 đã merge PR #91 tại `d5c6d46`, WEB-05 đã merge PR #92 tại `1041e37`, WEB-06 đã merge PR #93 tại `d70bb83`, WEB-07 đã merge PR #94 tại `f3052d4`, WEB-08 đã merge PR #95 tại `1fc5517` (§59), gate Windows PASS. WEB-09 đã merge PR #96 tại `fbed872` (§62). WEB-10 đã merge PR #97 tại `aaaa398` (§65). WEB-12 READY FOR INDEPENDENT REVIEW — đã triển khai theo thiết kế được duyệt (WEB-D12/WEB-D13, §66–§67), chưa approved/merge; WEB-11 NOT STARTED (Privacy Content Gate), WEB-13 NOT STARTED (REVIEW_NOTES §45–§67). Quan sát focus khi reader bật ở WEB-05 và diagnostic native WEB-07 vẫn OPEN, nguyên nhân NOT_VERIFIED; không claim full Narrator/WCAG. Đặc tả: `docs/web/WEB_ACCOUNT_RWD_SPEC.md`; SRS §1.15/§2.1; AC §12. Gate merge Windows và gate công bố hỗ trợ thiết bị tách riêng (spec §4.7): WEB-VH1/VH2 vẫn NOT_RUN, không tính PASS, không chặn merge Windows nhưng chặn công bố hỗ trợ. Không thêm API/bảng hoặc sửa Flutter/Unity. Cột Skills chưa gán mã; gate chung: lint/test/build, test mục tiêu và required PR checks.

| Step | Branch | Micro-step | AI áp dụng | Skills | Target phải đạt | Output | Test gate | Commit |
|---|---|---|---|---|---|---|---|---|
| VEH-API02 LOCAL CHECKED — chưa review/merge | fix/vehicle-agreement-response-state | Đồng bộ phản hồi đóng hồ sơ với timestamps đã lưu trong cùng transaction | Codex | computer-use | VEHICLE_ACCESS_IMPLEMENTATION_SPEC §9 | First response khớp GET/DB; không đổi schema, thời hạn hoặc quyền | Trước FAIL/sau44 SQL-HTTP PASS; root exit0 web286/backend306;6 smoke thật PASS;9 bảng/khóa owner nguyên vẹn | fix: return persisted agreement closure state |
| VEH-APP02 LOCAL CHECKED — chưa review/merge | fix/vehicle-access-dialog-navigation | Giữ điều hướng wizard mượn/thuê luôn hiện khi viewport thấp hoặc zoom lớn | Codex | computer-use | VEHICLE_ACCESS_IMPLEMENTATION_SPEC §8 | Footer riêng ngoài vùng cuộn; không đổi API/quyền/dữ liệu | Geometry trước FAIL/sau16 PASS; root exit0 web286/backend306; native110% xác nhận cả mời mượn/thuê và chọn friend | fix: keep agreement navigation visible |
| VEH-CON01 LOCAL CHECKED — chưa review/merge | feat/novaway-connections | Registry QR tài khoản, tên công khai, email lookup, bạn bè/block server | Codex | computer-use | VEHICLE_ACCESS_IMPLEMENTATION_SPEC §2 | Không đọc contact OS/profile phone hoặc dịch vụ phí | unit + root lint/build/test; API/DB QA cô lập | feat: add NovaWay account connections |
| VEH-DISC01 LOCAL CHECKED — chưa review/merge | feat/vehicle-discovery-api | QR xe/mã/link, receipt theo user và expiry/revoke ở DB | Codex | computer-use | VEHICLE_ACCESS_IMPLEMENTATION_SPEC §3 | Không cấp quyền từ mã | parser + SQL/API ACL/expiry/concurrency + root | feat: add authenticated vehicle discovery |
| VEH-AGR01 LOCAL CHECKED — chưa review/merge | feat/vehicle-access-agreements | Phiên bản/biên bản/ký/review/retention 3 năm hai loại quan hệ | Codex | computer-use | VEHICLE_ACCESS_IMPLEMENTATION_SPEC §4 | Không ảnh mặt thô, không tự duyệt hoặc payment | crypto + command/state + real DB concurrency + root | feat: add vehicle access agreements |
| VEH-APP01 LOCAL CHECKED — chưa review/merge | feat/vehicle-access-integration | UI thật, borrowed selection/enrollment/atomic start | Codex | computer-use | VEHICLE_ACCESS_IMPLEMENTATION_SPEC §5 | Không lách quyền hoặc thay mẫu/xe chủ | full UI + isolated API/browser + root + Computer Use QA | feat: integrate vehicle access workflows |
| VEH-UX03 PROTOTYPE READY — author QA đạt, review pending | docs/vehicle-discovery-ux | Giới thiệu xe qua lời mời, QR xe, liên kết/mã; tách Đề nghị/Đang dùng/Lịch sử | Codex UX/BA + QA | computer-use | VEHICLE_DISCOVERY_UX_SPEC; AC-AV-28…35 | Prototype ngoài Git, không API/schema/quyền hay tài liệu thật | 28/28 discovery + 38/38 UX02 regression; root lint/build/test exit0, web283/backend297; Computer Use trên dữ liệu tổng hợp; production NOT_RUN | docs: define vehicle discovery and request entry |
| VEH-UX02 DESIGN CANDIDATE — author QA đạt, review pending | docs/vehicle-rental-partner-consent | Đối tác qua danh bạ email/số điện thoại hoặc QR, lịch và ký xác nhận hai bên cho mượn/thuê | Codex UX/BA + QA | computer-use | VEHICLE_PARTNER_CONSENT_UX_SPEC; AC-AV-22…27 / UX-VR09…13 | Prototype ngoài Git, không business API/schema, không giấy tờ thật | 35/35 browser prototype; camera bằng QR video tổng hợp và late-stream regression; docs verification riêng; API/DB/thiết bị thật NOT_RUN | docs: refine partner and agreement consent flows |
| VEH-UX01 DESIGN CANDIDATE — review pending | docs/vehicle-rental-ux | Thiết kế tương tác phương tiện, mượn/thuê, reviewer và bản lưu 3 năm | Codex UX/BA và QA; chủ dự án chọn policy | chưa gán | VEHICLE_RENTAL_UX_SPEC; AC-AV-04…21 và UX-VR01…08 | Prototype dữ liệu giả theo bước, không API/schema/upload/quyền thật | Profile recheck 429 UI + root 283/297 + 16 real QA DB/API/UI đạt; prototype 19/19 sau sửa lựa chọn theo actor; Chrome Computer Use ba góc nhìn đã kiểm, không thay test rental API/storage; VEHICLE_RENTAL_UX_VERIFICATION | docs: design vehicle and rental workflows |
| ACCOUNT-PUI01 LOCAL QA PASS — đã nạp local; review độc lập/CI pending | style/web-profile-calendar-actions | Lịch chọn ngày tiếng Việt và card/nút điều hướng tài khoản | Codex triển khai/QA | computer-use | ACCOUNT_PERSONAL_PROFILE_SPEC §7 AC-PUI-01…06 | Calendar có bàn phím; card lối tắt/nút quay lại đồng bộ; không đổi policy dữ liệu | Root exit0 web283/backend297;429 fixture/hook trước bổ sung links phụ,98 affected sau bổ sung; built Chrome với dữ liệu giả đạt. ACCOUNT_PROFILE_UI_VERIFICATION; native URL guard dừng lượt cuối, không lưu hộ chủ tài khoản | style: refine profile date picker and account actions |
| ACCOUNT-P01 LOCAL QA PASS — đã nạp local; review độc lập/CI pending | feat/web-account-personal-profile | Hồ sơ tự khai theo bước và API mã hóa, không lưu ảnh giấy tờ | Codex triển khai/QA; review độc lập pending | chưa gán | docs/web/ACCOUNT_PERSONAL_PROFILE_SPEC.md AC-PERSONAL-01…08 | GET/PUT/DELETE profile riêng; revision/tombstone, consent và no-store; không tự verified | Lint/build/test exit0 web278/backend297;38 target fixtures và410 full fixtures retries0;15 DB/HTTP,16 gồm UI nối API thật; local additive schema và bundle nạp, dữ liệu cũ giữ số lượng; Chrome trực tiếp bị người dùng dừng bằng Escape, chưa xác nhận UI cuối. ACCOUNT_PERSONAL_PROFILE_VERIFICATION; không mở hợp đồng/duyệt chủ xe | feat: add encrypted personal account profiles |
| ACCOUNT-VEH00 DESIGN CANDIDATE — review pending | docs/account-vehicle-relationship-baseline | Đặc tả hồ sơ nhận diện, quyền sở hữu và quan hệ xe mượn/thuê | Codex khảo sát/soạn; chủ dự án chọn policy; review độc lập chưa chạy | chưa gán | docs/web/ACCOUNT_VEHICLE_RELATIONSHIP_DESIGN.md; phân biệt khai báo, duyệt nội bộ và nguồn chính thức | Đặc tả và AC-AV-01…21; không sửa app/schema, không thu giấy tờ thật | AV-D04/08/09 có lựa chọn rõ 13/11; ACL/audit/retention kỹ thuật và quyền dữ liệu còn cần baseline. Profile đã tách triển khai; test xe mượn/thuê mới NOT_RUN | docs: define account and vehicle relationship requirements |
| MAP-H01 IN PROGRESS | feat/here-web-map | HERE basemap adapter và giao diện bản đồ web theo yêu cầu chủ dự án 30/10/2026 | Codex implementation + QA; independent review pending | computer-use | AC-MAPH-01…12 trong docs/maps/HERE_MAP_INTEGRATION.md | HERE street/night/satellite, attribution, controls, device lookup có sai số và unavailable/retry; không đổi Trip API | Unit + fixture UI/reflow/realtime regression + lint/build/test + required checks; HERE live copyright + 3 styles HTTP 200 (01/11); device lookup Chrome ~68 m reported accuracy, ground truth NOT_VERIFIED, IAB timeout; independent review/required checks pending | feat: integrate here web maps |
| TRIP-W01 LOCAL AUTOMATED QA PASS — runtime limits/review pending | feat/web-trip-entry | Vào chuyến, tự định vị, HERE theo giờ Việt Nam và preflight có gate nhận diện tài xế | Codex; review độc lập pending | computer-use | docs/web/WEB_TRIP_ENTRY_SPEC.md AC-ENTRY-01…07; local parent 8ea9352, chưa merge | Không xe dẫn đăng ký; có xe tự lookup; giữ gate face matching, chuẩn bị lời chào VI→EN; không giả khởi động/tắt máy thật | Root lint/build/test exit 0; web189/backend174; full302/302 retries0; actual IAB HERE + bundled greeting completed, location timeout; §73. Full biometric/engine gate BLOCKED bởi enrollment + matching chưa có | feat: add guided journey entry |
| TRIP-ID00 POLICY SELECTED — review pending | docs/driver-identity-contract | Đặc tả đăng ký/đối chiếu tài xế thật và vòng đời mẫu dẫn xuất | Codex BA/Backend; owner policy + independent review pending | chưa gán | docs/web/REGISTERED_DRIVER_IDENTITY_DESIGN.md AC-ID-01…08 | Không lưu ảnh thô; local free provider proposed; không code biometric trước khi chốt ID-D01 | Docs/source consistency; no schema/runtime change | docs: specify registered driver verification |
| TRIP-LIFE00 LOCAL QA PASS — review pending | feat/web-trip-end-recovery | Kết thúc chuyến hiện có và đối chiếu kết quả chưa rõ | Codex implementation + QA; independent review pending | computer-use | docs/web/WEB_TRIP_END_SPEC.md AC-END-01…08 | Không tạo chuyến/xác thực/GPS; không coi app close là engine-off | Root lint/build/test exit0 web202/backend174; full315/315 retries0; actual Chrome UI end + API summary; §74; first-run profile flake preserved. ID policy độc lập | feat: add web trip end recovery |
| ID-B01 LOCAL QA PASS — review pending | feat/driver-face-profiles | Encrypted derived driver reference lifecycle | Codex implementation/QA; independent review pending | computer-use | docs/web/DRIVER_FACE_PROFILE_SPEC.md AC-PROFILE-01…07 | Owner B,30d,early delete; local-only enrollment, no start proof | Root lint/build/test web202/backend193; full329/329 retries0;19 unit/14 fixture/9 DB/7 HTTP/5 worker checks. DRIVER_FACE_PROFILE_VERIFICATION.md; real owner enrollment/matching/independent review pending | feat: add encrypted driver face profiles |
| GPS-W01 LOCAL QA PASS — review pending | feat/web-live-device-gps | Real foreground device movement/speed check | Codex implementation/QA; independent review pending | computer-use | docs/web/LIVE_DEVICE_GPS_SPEC.md AC-GPSW-01…06 | RAM-only watch, honest speed/accuracy, map follow; no trip write | Root217/193; full341/341 before final timer guard; final target26/26. LIVE_DEVICE_GPS_VERIFICATION.md; real motion NOT_RUN | feat: add live device gps testing |
| ID-B01F LOCAL QA PASS — review pending | fix/driver-profile-vehicle-contract | Correct enrollment vehicle response | Codex implementation/QA; review pending | computer-use | DRIVER_FACE_PROFILE_SPEC.md AC-PROFILE-F01/02 | Actual wrapper, abort/token guard, no API change | Root228/193;11 contract/16 fixture; actual IAB load/refresh/synthetic delete | fix: read driver profile vehicle response |
| ID-B02 LOCAL QA PASS — review pending | feat/local-driver-trip-start | Atomic local matching/start, no reusable face proof | Codex backend/QA; review pending | chưa gán | docs/web/LOCAL_DRIVER_TRIP_START_SPEC.md AC-LOCALSTART-01…06 | Owner local presentation only; profile lock/expiry/vehicle conflict/idempotence | Root228/219; full344/344;12 DB/10 HTTP sanity; physical/anti-spoof separate | feat: start local trips with driver matching |
| WEB-RMF01 LOCAL QA PASS — review pending | fix/os-motion-entrance | Fix baseline OS-reduce entrance visibility | Codex fix/QA; review pending | chưa gán | docs/web/MOTION_ENTRANCE_FIX_SPEC.md AC-RMF-01…03 | Existing WEB-D13, no new feature/test relaxation | Unchanged mid-flight20/20 + settings50/50 + root228/219 | fix: stop entrance motion before paint |
| TRIP-W02 LOCAL QA PASS — review pending | feat/web-driver-trip-start | Web camera/consent to atomic local start + greeting | Codex web/QA; review pending | computer-use | docs/web/WEB_DRIVER_TRIP_START_SPEC.md AC-WSTART-01…06 | No raw persistence/mock fallback; exact uncertain reconciliation | Root242/219; full363/363; actual built UI/API/worker sanity1/1; physical identity separate | feat: connect web driver trip start |
| AUTH-W01 LOCAL QA PASS — review pending | feat/account-password-management | Registration/password change + local session revocation | Codex backend/web/QA; review pending | computer-use | docs/web/ACCOUNT_PASSWORD_SPEC.md AC-ACCOUNT-01…07 | Owner-entered secrets; no real face in QA; versioned tokens + WS revocation | Root252/245; full379/379;53 target;9 actual HTTP/WS/DB;1 real UI; private environment next | feat: add account password management |
| ENV-OWNER01 LOCAL QA PASS — owner input/review pending | chore/private-local-owner | Dedicated loopback owner workspace and private matching mode | Codex infrastructure/QA; review pending | computer-use | docs/web/PRIVATE_LOCAL_OWNER_SPEC.md AC-OWNERENV-01…07 | Manifest before create; DPAPI; no real face/password in QA; no paid/public exposure | Root252/248; actual guarded setup/loopback/privileges/empty state; PRIVATE_LOCAL_OWNER_VERIFICATION.md; owner input pending | chore: prepare private local owner workspace |
| GPS-W02 LOCAL QA PASS — review/device pending | feat/web-trip-gps-publishing | Foreground GPS to confirmed trip | Codex web/QA; review pending | computer-use | docs/web/TRIP_GPS_PUBLISHING_SPEC.md AC-GPSPUB-01…06 | No unknown-speed zero, buffered replay or implicit consent | Root274/248; full393/393 retries0;22 service/14 UI/1 actual QA socket-DB run; TRIP_GPS_PUBLISHING_VERIFICATION.md; physical motion NOT_RUN | feat: publish foreground trip gps |
| ID-B01Q LOCAL QA PASS — owner retry/review pending | fix/driver-capture-guidance | Actionable quality rejection for actual owner enrollment | Codex backend/web/QA; review pending | computer-use | docs/web/DRIVER_CAPTURE_GUIDANCE_SPEC.md AC-CAPGUIDE-01…04 | Unchanged thresholds, reason allowlist, RAM-only | Python10 + backend14; root274/262;35 affected UI;2 actual worker sanity; DRIVER_CAPTURE_GUIDANCE_VERIFICATION.md | fix: explain driver capture quality failures |
| ID-CAM01 LOCAL QA PASS — review/owner visual pending | fix/driver-camera-preview | Correct front-camera preview orientation | Codex implementation/QA; review pending | computer-use | docs/web/DRIVER_CAMERA_PREVIEW_SPEC.md AC-CAM-01…04 | Shared mirror preview + accessible flip; raw capture unchanged, existing encrypted reference retained | 40/40 browser + root274/262; original quadrant pixels retained; DRIVER_CAMERA_PREVIEW_VERIFICATION.md; no private face recording | fix: mirror driver camera preview |
| TRIP-W03 | feat/web-guided-journey | Thiết lập thiết bị và mở chuyến từng bước trên web — LOCAL QA PASS | Codex | computer-use | docs/web/WEB_GUIDED_JOURNEY_SPEC.md | Quyền trước, chọn xe, đối chiếu tự động, mở bản đồ và lời chào sau xác nhận | Lint/build/test và 380 ca fixture web đạt; GPS di chuyển và tài xế thật NOT_RUN | feat: guide web journey start |
| WEB-PERM01 | fix/web-device-setup-status | Giữ kết quả kiểm quyền khi chuyển cửa sổ — LOCAL QA PASS | Codex | computer-use | docs/web/WEB_GUIDED_JOURNEY_SPEC.md | Chỉ hủy thao tác đang chờ; không ghi đè kết quả hoàn tất; dừng callback muộn | Chrome thực lấy vị trí ±72 m và mở/đóng camera; 60 fixture, lint/test/build đạt | fix: preserve completed device permission checks |
| MAP-W02 | feat/web-immersive-trip-map | Bản đồ chuyến đi toàn vùng và sửa mã gateway HERE — LOCAL QA PASS | Codex | computer-use | docs/web/WEB_IMMERSIVE_TRIP_MAP.md | Menu ẩn, điều khiển nổi, canvas toàn vùng, gateway đúng mã | 391 fixture; lint/test/build đạt; HERE thật 200; gate thiết bị không đổi | feat: make journey map immersive |
| RND-PH01 EXPERIMENT REPORTED — independent review pending | feat/terrain-photo-mesh-spike | Local RGB mesh feasibility using official free tools | Codex R&D/QA; review pending | computer-use | docs/research/PHOTO_MESH_PIPELINE_SPEC.md AC-PHOTO-01…05 | Outside apps, no raw-face capture or fake metric mesh | 15/15 Python + root274/262; final public177349 vertices/353137 faces PASS; owner no sparse model; PHOTO_MESH_PIPELINE_VERIFICATION.md;8.x unchanged | feat: add local photo mesh reconstruction spike |
| QA-DEVICE01 EVIDENCE READY — accuracy/physical travel pending | test/local-device-stationary | Real laptop GPS/camera validation | Codex device QA; review pending | computer-use | docs/research/LOCAL_DEVICE_VALIDATION_SPEC.md AC-DEVICE-01…06 | Loopback diagnostics, RAM-only location, face-screened environment images | 10 Node/UI +5 Python; root274/262; Chrome4 fixes/60s at65–73m,0 at50m gate/no usable speed; native WiFi69m,3 screened environment images; LOCAL_DEVICE_VALIDATION_VERIFICATION.md; no travel PASS | test: add local device validation lab |
| ROAD-CAM01 INLINE LAYOUT LOCAL QA PASS | feat/web-road-camera | Camera sau trong chuyến với tốc độ thiết bị và khoảng cách thử đến mốc QR | Codex | — | RC-01…05 docs/web/ROAD_CAMERA_SPEC.md | Kiểm tra quyền, hiển thị và giải phóng luồng, không có cảnh báo tự động | Unit, Chrome fixture, root lint/build/test | feat: add journey road camera |
| ROAD-CAM02 | feat/web-road-perception | Ảnh xe, hướng và nhận diện thử trong chuyến | Codex | — | RP-01…11 docs/web/ROAD_PERCEPTION_SPEC.md | Ảnh xe đúng chủ, nhận diện từ khung camera Web local | Root lint/build/test, Chrome fixture và thử webcam | feat: add experimental road perception |
| SAF-HERE01 | feat/here-route-signs | HERE tốc độ theo đoạn và adapter biển phía trước | Codex | — | docs/web/HERE_ROUTE_SIGNS.md | Tốc độ ưu tiên trên Web và iPhone, nguồn đúng và fail-closed | Root lint/build/test, Chrome fixture và LAN HTTPS | feat: add HERE route speed and sign data |
| GPS-W02-R1 | fix/web-journey-gps-screen | Màn thông tin chuyến trên iPhone và thử lại GPS trong chuyến | Codex | GPS-W02, NAV-LOC01-R1 | docs/web/JOURNEY_GPS_SCREEN.md | Toàn màn hình hẹp; trở về camera/bản đồ và đo GPS tại chỗ | Root lint/test/build, fixture hẹp và LAN HTTPS | fix(web): recover journey gps on iphone |
| NAV-HUD01-R1 | fix/web-iphone-guidance-layout | Bố cục điều khiển bản đồ khi chỉ dẫn trên iPhone | Codex | NAV-HUD01, GPS-W02-R1 | docs/web/IPHONE_GUIDANCE_LAYOUT.md | Chi tiết Ban ngày đủ khung, lựa chọn ẩn chỉ dẫn, thẻ rẽ gọn | Root lint/test/build, fixture điện thoại và LAN HTTPS | fix(web): make iphone guidance layout readable |
| D0.1 | docs/project-requirements | Gom nguồn & câu hỏi mở | NotebookLM + ChatGPT 5.5 | 01,10 | Tổng hợp source, tách known/unknown | docs/00_SOURCE_SUMMARY.md + docs/01_OPEN_QUESTIONS.md đầy đủ | Người dùng xác nhận không còn thiếu nguồn lớn | docs: add source summary and open questions |
| D0.2 | docs/project-requirements | PRD nháp | ChatGPT 5.5 + ChatPRD | 02,10,29 | Viết product vision, MVP scope, user stories | docs/PRD.md + USER_STORIES + ACCEPTANCE_CRITERIA | ChatPRD review: không còn feature mơ hồ trong MVP | docs: add initial product requirements |
| D0.3 | docs/project-requirements | SRS nháp | ChatGPT 5.5 + Claude Opus + Gemini | 06,07,13,20,30 | Viết functional/non-functional requirements | docs/SRS.md + API/DATA requirements | Claude/Gemini kiểm tra: role, data, realtime, mobile rõ | docs: add system requirements specification |
| D0.4 | docs/project-requirements | Architecture nháp | ChatGPT 5.5 + Claude Opus | 05,06,07,12,22,23,24,25,27,28 | Thiết kế monorepo, backend, web, mobile, realtime, routing, AR tách riêng | docs/ARCHITECTURE.md + DATA_MODEL + API_CONTRACT + AGENTS.md | Architecture review pass: không có dependency sai thứ tự | docs: add architecture and ai agent instructions |
| D0.5 | docs/project-requirements | Review vòng 1 | Claude Opus + Gemini + ChatPRD | 09,12,13,14,16,20,29,30 | Bắt lỗi logic, edge cases, risk, scope creep | docs/REVIEW_NOTES.md + RISK_REGISTER + EDGE_CASES | Tất cả critical risks có mitigation hoặc open question | docs: add requirement review notes |
| D0.6 | docs/project-requirements | Người dùng duyệt & bổ sung | User + ChatGPT 5.5 | 01,02,09 | Người dùng đọc, bổ sung, chỉnh scope | Cập nhật open questions/decision notes | Không còn câu hỏi lớn chưa trả lời | docs: update requirement decisions |
| D0.7 | docs/project-requirements | Final Requirement Baseline v1.0 | ChatGPT 5.5 + ChatPRD + Claude Opus | 02,03,07,12,14,15,17 | Đồng bộ PRD/SRS/Architecture/Roadmap/Phases/Tests | Requirement Baseline v1.0 | Docs pass checklist: goal, MVP, API, data, test, AI rules | docs: finalize NovaWay requirements baseline |
| 0.2 | chore/repo-foundation | Khởi tạo monorepo | Codex + Claude Code | 15,17,21,28 | Tạo apps/backend, apps/web, apps/mobile, packages/shared-types | Repo structure chạy được | npm install, lint/build cơ bản pass | chore: add monorepo foundation |
| 1.1 | feat/backend-foundation | Backend health + config | Codex + Claude Sonnet | 07,12,13,14,21,28 | Backend app, env validation, GET /health | /health trả OK, config rõ | lint/test/build + curl /health pass | feat: add backend foundation |
| 1.2 | feat/database-schema | Database PostgreSQL/PostGIS | Codex + Claude Sonnet | 06,13,16,20,22,30 | Migration users, vehicles draft | Schema ownership, index, PostGIS ready | migration run + tests + build pass | feat: add database schema for users and vehicles |
| 1.3 | feat/auth-api | Auth API | Codex + Claude Sonnet | 07,13,14,20 | Register/login/me, JWT guard, password hashing | Auth hoạt động và phân quyền cơ bản | register/login/me, no-token 401, test/build pass | feat: add authentication api |
| 1.4 | feat/vehicle-management-api | Vehicle API | Codex + Claude Sonnet | 06,07,13,14,22 | CRUD vehicles, active vehicle, ownership | User chỉ quản lý xe của mình | User B không sửa xe User A, test/build pass | feat: add vehicle management api |
| 1.5 | feat/vehicle-authorization-api | Vehicle Authorization API | Codex + Claude Sonnet | 06,07,13,14,20 | Owner cấp/thu hồi uỷ quyền có thời hạn cho borrower (FR-AUTHZ-01→06) | Borrower chỉ dùng được xe đúng trong thời hạn được cấp | Tạo/thu hồi/hết hạn đúng, không chồng thời gian 2 borrower, ownership check pass, test/build pass | feat: add vehicle authorization api |
| 1.6 | feat/biometric-verification-api | Biometric Verification API | Codex + Claude Sonnet | 07,13,14,20,30 | Xác thực khuôn mặt gắn phương tiện trước khi start trip, kiểm quyền trước khi verify, không lưu ảnh thô (FR-BIOMETRIC-01→05) | Chỉ owner/borrower hợp lệ mới xác thực và bắt đầu chuyến đi được | Verify pass/fail đúng quyền, không có nơi nào lưu raw image, verification_id hết hạn bị từ chối, test/build pass | feat: add biometric verification api |
| 2.1 | feat/web-foundation | Web dashboard foundation | Codex + Claude Code | 05,14,17,21,29 | React web, layout, routing, login UI mock | Web chạy, layout ổn | lint/test/build/dev pass | feat: add web dashboard foundation |
| 2.2 | feat/web-auth-integration | Web auth integration | Codex + Claude Code | 07,13,14,29 | Login API, token, protected route, logout | Web auth hoạt động với backend | Login sai/đúng, reload session, logout pass | feat: connect web auth to backend api |
| 2.3 | feat/web-vehicle-management | Vehicle UI | Codex + Claude Code | 07,14,22,29 | List/create/edit/delete/set active vehicle | UI quản lý xe đúng API | CRUD xe, reload vẫn đúng, test/build pass | feat: add web vehicle management |
| 3.1 | feat/realtime-location-gateway | Realtime WebSocket Gateway | Codex + Claude Sonnet | 07,13,14,20,23,27 | Migration trips + raw_gps_events/gps_event_dedup, socket server, validate payload, ghi + broadcast location | Location event đi qua backend đúng | connect/emit/receive/reject invalid payload pass | feat: add realtime location gateway |
| 3.2 | feat/web-live-map | Web live map mock | Codex + Claude Code | 05,14,22,23,26,29 | Map 2D, marker, mock sender | Marker di chuyển realtime bằng mock | mock route chạy, marker update, reload no crash | feat: add web live map tracking |
| 4.1 | feat/mobile-foundation | Mobile foundation | Claude Code + Codex | 14,17,21,24,29 | Flutter app, navigation, login/register UI | Mobile app chạy local | flutter analyze/test/run pass | feat: add mobile app foundation |
| 4.2 | feat/mobile-auth-vehicle-selection | Mobile auth + chọn xe | Claude Code + Codex | 07,14,24,29,30 | Login API, lấy xe, chọn xe trước lộ trình | Không có xe thì không bắt đầu được | Login, no vehicle flow, select vehicle flow pass | feat: add mobile auth and vehicle selection |
| 4.3 | feat/mobile-realtime-location | Mobile gửi GPS realtime | Claude Code + Codex | 14,23,24,27,30 | Permission location, gửi GPS qua socket | Web dashboard thấy vị trí mobile | permission, start/stop, socket disconnect pass | feat: send mobile realtime location |
| 4.3b QA LOCAL PASS — thiết bị và review còn mở | feat/mobile-confirmed-trip | Flutter tiếp tục và kết thúc chuyến đã xác nhận | Codex | 14,23,24,27,30 | docs/mobile/MOBILE_CONFIRMED_TRIP_SPEC.md AC-MTRIP-01…06 | Tra chuyến theo xe, đồng ý chia sẻ, theo dõi foreground, đối chiếu kết thúc | Root lint/test/build đạt, Flutter analyze và 57/57 test, flutter run qua trình duyệt với API mẫu; socket backend thật và GPS/native chưa kiểm chứng | feat: connect mobile tracking to confirmed trips |
| 5.1 | feat/routing-service-mock | Routing mock theo phương tiện | Codex + Claude Opus review | 07,14,22,26 | POST /routes/preview mock route motorcycle/car | Route khác nhau theo loại xe | vehicle_id missing/forbidden, mock route pass | feat: add vehicle-specific routing mock |
| 5.2 | feat/routing-engine-integration | Routing engine thật | Codex + Claude Opus + Gemini | 16,22,27,28 | Tích hợp OSRM/GraphHopper/Map provider theo quyết định | Routing engine có fallback | route motorcycle/car, timeout fallback, build pass | feat: integrate routing engine |
| 6.1 | feat/telematics-vehicle-mismatch | Rule phát hiện sai phương tiện | Codex + Claude Opus | 14,20,22,23,26,30 | Rule speed/route mismatch tạo warning | Cảnh báo chứ không khóa user | mock speed > threshold 3 phút sinh warning pass | feat: detect vehicle mismatch from telematics |
| 7.1 | feat/trip-logs-api | Trip logs API | Codex + Claude Sonnet | 06,07,14,23,27,30 | Migration trip_logs, start/end/list/summary trips (bảng trips đã có từ step 3.1) | Trip gắn user + vehicle đúng | start/end/filter by vehicle pass | feat: add trip logs api |
| 7.2 | feat/web-trip-analytics | Web analytics chart | Codex + Claude Code | 05,14,27,29 | Biểu đồ distance/time/warnings filter vehicle | Dashboard analytics đọc được dữ liệu trip | filter motorcycle/car, chart update pass | feat: add web trip analytics dashboard |
| 8.0 ✅ APPROVED | docs/ar-terrain-thesis-baseline | Baseline tài liệu cho AR Terrain Thesis Prototype | Claude Code | 01,02,03,07,12,14,17 | `docs/research/AR_TERRAIN_THESIS_BASELINE.md` đồng bộ với toàn bộ `docs/*` liên quan, không còn contradiction | `docs/research/AR_TERRAIN_THESIS_BASELINE.md` + cross-reference cập nhật ở các doc liên quan | Review Manager approved 2026-08-24 sau hai vòng rework; chưa viết Unity/C#, chưa sửa `apps/*` (đúng phạm vi docs-only của step này) | docs: define ar terrain thesis baseline |
| 8.0b ✅ APPROVED | docs/ar-terrain-wide-area-baseline | Làm rõ Survey Mode ↔ Drive Mode, bản đồ quét sẵn/cảnh báo sớm và FPP/TPP | Codex + người dùng duyệt | 01,02,03,07,12,14,17 | Giữ 10×10 m làm gate đo khoa học; tách sensing range khỏi warning horizon; Drive Mode không phụ thuộc LiDAR; TPP mặc định, FPP bổ sung, Second-Person không dùng khi lái; cập nhật đúng Mac M3/iOS hiện có | Addendum Survey/Drive + baseline/TDR/plan/risk/handoff/test references nhất quán; không sửa `apps/*`/Unity source | Người dùng duyệt hướng ngày 2026-09-22; docs/scope/link/device consistency và `git diff --check` PASS; implementation và iOS/LiDAR test đều NOT RUN | docs: define terrain survey and drive modes |
| 8.1a | chore/ar-terrain-toolchain | Windows Unity Editor bootstrap/smoke — Lenovo; không-AR | Người dùng (Windows) + agent hỗ trợ cấu hình/tài liệu | 05,14,17,21,28 | Student license hợp lệ trong Hub; Unity 6.3 LTS exact patch được ghi lại; project thật tại `research/ar-terrain-unity/`, scene camera/light/cube/nhãn smoke; chưa AR Foundation/ARKit | Editor import/compile không lỗi, Play Mode ≥60 giây, đóng/mở lại được; đủ assets/.meta/ProjectSettings/package lock, evidence Windows đúng nhãn | Review source-control và evidence Windows PASS; required PR checks xanh; không xác nhận iOS/LiDAR/RTK. `8.1a` đã hoàn tất; `8.1b` vẫn NOT RUN dù Mac đã có | chore: add ar terrain unity windows toolchain smoke test |
| 8.1b ✅ COMPLETED | chore/ar-terrain-ios-toolchain | Mac/Xcode/iPhone toolchain smoke — Windows sinh Xcode project PASS (AGENT-EXECUTED, 24/09, §29); Mac Xcode build + ký Personal Team + cài/chạy >60 giây + mở lại độc lập trên iPhone 11 Pro: PASS theo USER-REPORTED (báo 26/09, REVIEW_NOTES §31; ảnh gốc chưa che, chỉ bản cắt/che lưu ngoài Git); install/launch trên iPhone 16 Pro **NOT RUN** — là tiền đề của `8.2`, không thuộc gate merge PR #80 theo cách hiểu chủ dự án chốt 26/09 (REVIEW_NOTES §33, Review Manager đã xác nhận 26/09 — §34); **8.1b COMPLETED** — PR #80 đã merge vào `develop` ngày 2026-09-26 (`3f6e5e6`); đây là smoke không-AR | Người dùng (Mac) + agent hỗ trợ cấu hình/tài liệu | 05,14,17,21,28 | Sau `8.1a` merge: cùng project, exact Editor patch/package lock, iOS Build Support; MacBook Air M3/macOS 15.3.1 + Xcode 16.4 build `16F6` + iPhone 11 Pro/iOS 18.3.1; build/ký/cài bằng Personal Team | App không-AR chạy trên iPhone 11 Pro ≥60 giây, không crash. *(Đính chính 26/09: câu "thêm install/launch trên thiết bị LiDAR thật trước `8.2`" ở bản gốc là tiền đề của `8.2`, đã nằm ở cột Target của dòng `8.2`; không thuộc gate merge `8.1b` — REVIEW_NOTES §33.)* | `xcode-select`/`xcodebuild` PASS; Windows: batch compile + EditMode 16/16 + PlayMode 1/1 + sinh Xcode project PASS (AGENT-EXECUTED, source `3c12a31`). Mac/iPhone 11 Pro (USER-EXECUTED/USER-REPORTED, §31): Xcode 16.4 Build Succeeded, ký Personal Team, cài, chạy >60 giây không tự thoát, mở lại độc lập từ icon — PASS. Evidence (version/source commit) xét từ record ngoài Git, checksum, lệnh đã báo và ảnh đã che — không yêu cầu nằm trong một ảnh; Review Manager đã xác nhận (26/09, §34) evidence nhiều nguồn có provenance là đủ cho smoke `8.1b`. Review Manager review cuối và merge PR #80 đã xong (2026-09-26). iPhone 16 Pro install/launch vẫn NOT RUN (tiền đề `8.2`, không chặn PR #80). ~105 cảnh báo Xcode (gồm linker `lib_burst_generated.a` "no platform load command") cần theo dõi, chưa sửa. Data volume Mac (đều USER-REPORTED): `15Gi` (23/09) → `23 GiB` (24/09) → `14Gi`/93% sau build; không biến storage gate cài Unity trên Mac thành PASS. Required PR checks xanh; đây là Non-AR smoke, không chứng minh ARKit/LiDAR/GPS/RTK; `8.1` toolchain smoke đã hoàn tất qua `8.1a`/`8.1b`; `8.2` vẫn BLOCKED nếu chưa có iPhone 16 Pro, smoke trên máy đó và runtime capability check | chore: add ar terrain unity ios toolchain smoke test |
| 8.1b-close | docs/ar-terrain-8-1b-post-merge-status | Đồng bộ trạng thái toolchain smoke sau merge PR #80 | Codex | 07,14,17 | Chỉ cập nhật status/evidence provenance; giữ cảnh báo Xcode và storage Mac là mục theo dõi, không đổi gate LiDAR | Plan, runbook, baseline và open-items khớp: `8.1b` đã hoàn tất; `8.2` còn phụ thuộc thiết bị thật | PR #80 merged, docs diff/scope check sạch; không tuyên bố ARKit/LiDAR/GPS/RTK PASS | docs: record 8.1b post-merge status |
| 8.1c ✅ COMPLETED | feat/ar-terrain-drive-visual-mock | Drive Mode trực quan bằng terrain catalog fixture trên Lenovo — không AR/LiDAR | Codex + người dùng chạy Play Mode | 05,12,14,17,21,28,29 | Sau `8.0b` merge và `8.1a` COMPLETED; dùng project Unity hiện có; fixture local/offline phải gắn nhãn `SYNTHETIC/FIXTURE`; không thêm AR Foundation/ARKit, không sửa `apps/*`, không phụ thuộc `8.1b` | Scene/mock flow có tuyến xe, ≥3 cảnh báo địa hình phía trước, TPP mặc định, FPP map-simulation bổ sung, khoảng cách/lead time/severity rõ; chuyển view không làm mất trạng thái cảnh báo; Second-Person không có trong runtime | EditMode 9/9 + PlayMode 1/1 + batch compile PASS; người dùng chạy Windows ≥60 giây, các nút hoạt động, Console không lỗi đỏ; responsive layout rework được replay trước khi đóng Unity; PR #79 squash-merge commit `29db6b8f3b27a7194f8c65e10846db70e780abce` | feat: add ar terrain drive visual mock |
| 8.2 | feat/ar-terrain-lidar-mesh | LiDAR mesh capture (ARKit Scene Reconstruction), thiết bị: **iPhone 16 Pro** (bắt buộc — tạm thời không có sẵn, xem baseline §4/§13) | Người dùng (Mac) + Claude Code hỗ trợ code | 05,14,24,25,26,29 | **Tiền đề bắt buộc trước khi bắt đầu:** `8.1b` PASS và (1) có iPhone 16 Pro vật lý; (2) chạy lại smoke test cài đặt/khởi chạy ngắn trên chính thiết bị đó; (3) thực hiện runtime Scene Reconstruction capability check. Không bắt đầu triển khai/kiểm chứng LiDAR nếu chưa có thiết bị. Sau tiền đề: ARKit Scene Reconstruction tạo mesh thật, thử trên khu vực nhỏ rồi 10×10 m | Video quét mesh thật đầu tiên + mesh hiển thị trong app | Mesh thật tạo được trên 10×10 m trên iPhone 16 Pro; tracking state hiển thị đúng; không giả vờ tạo mesh trên thiết bị không LiDAR; các mốc 06–07/09 đã trễ, timeline AT RISK; khi chưa có thiết bị LiDAR phải giữ BLOCKED và báo Review Manager, không tự dời deadline | feat: add ar terrain lidar mesh capture |
| 8.3 | feat/ar-terrain-ply-export | PLY export (AR-local, chưa georeference) | Người dùng (Mac) + Claude Code hỗ trợ code | 05,14,25,26,29 | Export mesh geometry-only (vertices/faces/normals) ra `mesh_ar_local.ply` — hệ toạ độ AR-local, **chưa** áp transform ENU | File `mesh_ar_local.ply` mở được bằng công cụ độc lập (Blender/MeshLab/CloudCompare) | Mesh mở lại đúng hình học, đúng trục và đơn vị mét (hệ AR-local) — không gọi đây là "PLY ENU" | feat: add ar terrain ply export |
| 8.4 | feat/ar-terrain-georeference | Georeference: RTK WGS84→ENU + Unity AR-local→ENU (hai giai đoạn, pipeline hai bước C_AXIS→rigid) | Người dùng (Mac + RTK) + Claude Code hỗ trợ code/phân tích | 06,07,14,20,26 | **(a) 05–18/10:** khoá phương pháp chọn tâm marker (decision gate) → khoá `C_AXIS` (axis/handedness conversion, kể cả khi identity) → code hoá pipeline `p_AR_CANONICAL = C_AXIS × p_UNITY_AR` rồi `p_ENU = R_AR_TO_ENU × p_AR_CANONICAL + t_AR_TO_ENU` (rigid, scale=1, `R_AR_TO_ENU` determinant +1) → test bằng fixture/synthetic data (chưa RTK thật). **(b) 19–25/10 (= RTK field test lần 1):** dùng RTK thật đo 5 control point → tạo `mesh_enu.ply` + sidecar `transform_ar_to_enu.json` thật đầu tiên | (a) code pipeline chạy đúng trên synthetic data; (b) `mesh_enu.ply` georeferenced thật + `transform_ar_to_enu.json` đầy đủ (schema_version, source/target frame + axis convention, handedness, `axis_conversion` [matrix_3x3, matrix_layout, determinant, applied_before_rotation], matrix layout của rotation, transform direction, rotation, translation_m, scale_policy, wgs84_origin, height_type, units, created_at, source_commit) | Giai đoạn (a) KHÔNG được tuyên bố đã hoàn thành georeference thực địa; test gate thực địa thật của `8.4` chỉ đạt ở giai đoạn (b) — đồng thời là pilot của `8.5`. Transform áp dụng đúng cho 5 control points; không giả định trùng hệ toạ độ/handedness; axis-flip (nếu có) chỉ nằm trong `C_AXIS`, không lẫn vào `R_AR_TO_ENU`; similarity/scale-tự-do (nếu có) chỉ là diagnostic phụ, không thay primary | feat: add ar terrain rtk georeference |
| 8.5 | test/ar-terrain-rtk-validation | Independent accuracy validation (pilot ở RTK lần 1, chính thức ở RTK lần 2, 09–15/11) | Người dùng (Mac + RTK) + Claude Code hỗ trợ phân tích | 06,14,20,26,30 | 3 checkpoint độc lập (không dùng để tính transform); tính RMSE 3D + sai số East/North/Up | Measurement Gate PASS/FAIL + Accuracy KPI đúng một trong ba trạng thái loại trừ nhau: STRETCH PASS (≤5cm) / PASS (5–10cm) / FAIL (>10cm) — báo cáo sai số đầy đủ từng checkpoint | Measurement Gate và Accuracy KPI là hai tiêu chí tách biệt (xem baseline §8) — Accuracy KPI FAIL không làm step này fail nếu Measurement Gate PASS và dữ liệu trung thực, không loại điểm | test: add ar terrain rtk accuracy validation |
| 8.6 mandatory | test/ar-terrain-performance-validation | Performance & compatibility validation (26/10–08/11, sau RTK lần 1) | Người dùng (Mac) + Claude Code hỗ trợ phân tích | 05,14,25,26,29 | FPS/pin/nhiệt/low-light/mất tracking trên iPhone 16 Pro; iPhone 11 Pro compatibility-only (phát hiện đúng thiết bị không LiDAR, không giả vờ tạo mesh); demo regression; evidence package. **Không bao gồm bug-fix implementation** — bug phát hiện từ RTK lần 1 sửa trên branch `fix/ar-terrain-<slug>` riêng, pass test riêng, merge xong rồi mới chạy `8.6` (xem baseline §11 "Quy tắc branch-scope") | Báo cáo performance/compatibility đầy đủ + evidence package + release candidate | Bắt buộc (không phải optional) — không gộp chung với GLB stretch goal (8.7); **không trộn bug-fix implementation vào branch này** | test: validate ar terrain performance and compatibility |
| 8.7 stretch | feat/ar-terrain-glb-export | GLB export + demo hardening | Người dùng (Mac) + Claude Code hỗ trợ code | 05,14,25,26,29 | Export `mesh_enu.glb` (từ mesh đã georeferenced), GLB viewing/demo | File `mesh_enu.glb` (nếu kịp) | Optional — có thể bỏ nếu ảnh hưởng PLY/RTK validation hoặc code freeze 15/11 | feat: add ar terrain glb export |
| 9.1 | chore/observability-baseline | Observability baseline | Codex + Claude Sonnet | 18,27,28 | Logging, metrics, health, debug checklist | Debug realtime/location dễ hơn | health/log/metrics smoke test pass | chore: add observability baseline |
| 9.2 | chore/ci-cd-pipeline | CI/CD test gate | Codex + Claude Sonnet | 14,15,16,28 | GitHub Actions lint/test/build cho PR | PR fail nếu test fail | CI chạy trên PR develop/main pass | chore: add ci cd pipeline |
| 9.3 | fix/raw-gps-partition-availability | Đảm bảo partition `raw_gps_events` cho tháng hiện tại + tháng kế tiếp | Claude Code | 06,13,14,20,27,28 | Migration mới (không sửa migration cũ `1721260000006`) chạy một routine idempotent, an toàn với concurrency (advisory lock), tạo partition tháng UTC hiện tại + kế tiếp nếu chưa có; thêm `PartitionMaintenanceService` (NestJS lifecycle) gọi routine lúc khởi động + định kỳ ~hàng ngày | Insert GPS với `received_at` thuộc tháng hiện tại/kế tiếp không còn lỗi `no partition of relation "raw_gps_events" found for row`; không đổi contract GPS API | Migration chạy trên DB mới hoàn toàn pass; test routine idempotent + concurrency-safe; test current/next-month partition tồn tại; backend test/build pass; E2E `golden-path.spec.ts` cũ (chưa có fix `9.4`) không còn fail vì thiếu partition | fix: ensure raw gps partitions |
| 9.4 | fix/e2e-golden-path-stability | Đồng bộ hoá golden-path E2E theo tín hiệu server thật (khắc phục điểm yếu observability/synchronization, không phải nguyên nhân độc lập đã xác nhận của các lần fail CI trước — nguyên nhân chính đã xác nhận là thiếu partition, xem 9.3) | Claude Code | 14,20,27,28 | `apps/web/e2e/golden-path.spec.ts` chờ xác nhận thật (`location:broadcast`/`location:rejected`) cho từng GPS event thay vì `setTimeout` cố định 300ms, có timeout giới hạn + cleanup listener; đổi locator sang `page.getByText('Đang hoạt động', { exact: true })` để tránh strict-mode violation với đoạn mô tả trang tĩnh chứa cùng cụm từ | Test đồng bộ đúng theo tín hiệu server thật thay vì sleep cố định; không đổi hành vi backend; `distance_km > 0` giữ nguyên | Chạy tối thiểu 3 lần liên tiếp cùng môi trường local (rate-limit-safe, mỗi lần isolate test user) đều pass; toàn bộ required check trên PR (lint/test/build/E2E) xanh | fix: stabilize e2e golden path |
| R8-1 | fix/r8-1-mutating-rate-limit | Giới hạn tần suất endpoint ghi dữ liệu của Vehicles, Trips và VehicleAuthorization | Codex | 07,13,14,20,28 | Áp `ThrottlerGuard` cho các `POST/PATCH/DELETE` còn thiếu theo backlog R8; giữ JWT, ownership và hợp đồng API hiện có | Request vượt ngưỡng trả 429, không đổi xử lý request hợp lệ | Đo lại baseline HTTP trước sửa; sau sửa 15 request liên tiếp cùng JWT có 429; test guard/ownership pass; backend lint/test/build, E2E và required PR checks xanh | fix: rate limit mutating vehicle and trip endpoints |
| RET-0 🔎 Docs PR IN PROGRESS — design review (phạm vi tài liệu) PASS; chờ independent PR review + merge | docs/raw-gps-retention-spec | Tích hợp đặc tả retention raw GPS (FR-RETENTION-02, TDR-006) vào repo: P-ADM, cleanup K1/K2, coverage, đo lường và gate công bố; phần OPEN tách riêng | Agent Claude phía chủ dự án (R22 BA/Technical Writer + Backend/Data); review/tích hợp: Lead Codex | chưa gán | `docs/retention/*` tự chứa (spec, quyết định, AC/test, evidence summary) + đồng bộ SRS/DATA_MODEL/ARCHITECTURE/API_CONTRACT/AC/EDGE/TEST_STRATEGY/REVIEW_NOTES; FR-RETENTION-02 không đổi; không code | Thiết kế ở repo đọc được độc lập; mọi giá trị chưa chốt ghi OPEN | Docs QA (bảng, link, ID, thuật ngữ, không PII/secret, `git diff --check`); lint/build/test pass; required PR checks xanh đúng head; Lead review độc lập. Lead design review: `PASS_FOR_RET0_DOCS_PR_SCOPE` (không phải implementation baseline). Provenance REVIEW_NOTES §68. X_max (D-20) OPEN | docs: specify raw gps retention cleanup |
| RET-1 ⏸️ NOT STARTED — BLOCKED | feat/raw-gps-admission-window (đề xuất) | Write path P-ADM cho realtime + sync và ánh xạ lỗi theo từng event | Chưa giao | chưa gán | `docs/retention/RAW_GPS_RETENTION_SPEC.md` §3–§4 | Cửa sổ nhận sau unique check; không hỏng cả batch sync vì lỗi một event | AC-RETENTION-02; T-ADM-*-APP, T-ADM-06, T-R1-02 (NOT_RUN). Chặn bởi: RET-0 merged, W/F (D-11b), T1/T2 (D-12), tên mã/field/status (D-23b), timeout kết nối ghi | feat: enforce raw gps admission window (đề xuất) |
| RET-2a ⏸️ NOT STARTED — có điều kiện | feat/gps-dedup-tombstone-expiry (đề xuất) | Tombstone `admitted_at` + expiry (chỉ khi D-12 chọn T1) | Chưa giao | chưa gán | Spec §3.2 | Expiry `admitted_at < c_exp − T_tomb`, `T_tomb ≥ W + F` | AC-RETENTION-03 (NOT_RUN). Chặn bởi RET-1, D-12 | feat: add expiry to gps dedup tombstones (đề xuất) |
| RET-2b ⏸️ NOT STARTED — BLOCKED | feat/raw-gps-retention-cleanup (đề xuất) | Cleanup K1/K2, successful coverage, bản ghi đo/gauge | Chưa giao | chưa gán | Spec §5–§7 | K1 đường TTL, K2 tối ưu; allowlist catalog; lượt chỉ successful khi không còn dòng `≤ C` | AC-RETENTION-04/05 (NOT_RUN). Chặn bởi RET-1 (+ RET-2a nếu T1), ngân sách/L/N (D-14a), index (D-26) | feat: clean up raw gps after retention window (đề xuất) |
| RET-3 ⏸️ NOT STARTED — BLOCKED | docs/raw-gps-retention-evidence (đề xuất) | Bằng chứng vận hành G-TTL/G-OBS trên môi trường phát hành | Chưa giao | chưa gán | Spec §7.6 | Điều kiện công bố đạt cho cùng phạm vi/cửa sổ/provenance | AC-RETENTION-06 (NOT_RUN). Chặn bởi RET-2b, môi trường phát hành đang chạy, X_max (D-20), cửa sổ quan sát lại (D-14b), backup (D-03), PostgreSQL bản phát hành (D-22) | docs: record raw gps retention evidence (đề xuất) |
| R8-2 | test/r8-2-mobile-api-error-paths | Kiểm thử UI lỗi API ở VehicleListScreen và RegisterScreen | Codex | 07,14,20,24,29 | Test `ApiException` và lỗi mạng chung, gồm thông báo lỗi, retry và `EMAIL_ALREADY_EXISTS`; không đổi hành vi sản phẩm | Widget tests phủ các nhánh lỗi thật của hai màn hình | Đo lại coverage baseline; test UI lỗi/retry pass; `flutter analyze`, `flutter test`, `flutter run` và required PR checks xanh; ghi rõ nhánh chưa phủ nếu không đạt gần 100% | test: cover mobile api error paths |
| R8-3 | test/r8-3-realtime-rejected-state | Kiểm thử TripCockpitScreen khi kết nối realtime bị từ chối | Codex | 07,14,20,24,27 | Mở rộng fake realtime theo pattern hiện có để phát `RealtimeConnectionState.rejected`; không refactor MapController | Widget test xác nhận phase và thông báo đúng khi bị từ chối | Test `rejected` pass; `flutter analyze`, `flutter test`, `flutter run` và required PR checks xanh; mục P3 có thể hoãn sang R9 theo sprint DoD | test: cover realtime rejected state |
| R8-close | docs/r8-sprint-closure | Đối chiếu và ghi nhận kết quả cuối Sprint R8 sau merge | Codex | 07,14,17 | Chỉ cập nhật trạng thái DoD từ bằng chứng PR #81/#83/#84 và test sau merge; không sửa sản phẩm hoặc đổi gate | Checklist Sprint R8 khớp kết quả thật, nêu rõ R8-3 optional đã làm và phần R&D riêng còn phụ thuộc thiết bị | PR checks của các mục R8 xanh, test trên `develop` pass, docs diff/scope check sạch | docs: close Sprint R8 after merged gates |
| WEB-00 ✅ MERGED — PR #87 | docs/web-account-rwd-baseline | Chốt yêu cầu tài khoản web + responsive; trace AC/test; đính chính cách hiểu `UsersModule` CRUD; ghi rõ API/DB không đổi | Đề xuất: R22 BA + R02 Product, tham vấn R20 UX; review: Lead/Review Manager + chủ dự án | chưa gán | PRD/SRS/USER_STORIES/AC/EDGE_CASES/TEST_STRATEGY/ARCHITECTURE/plan/REVIEW_NOTES thống nhất; không biến đề xuất thành implemented; privacy dependency rõ | `docs/web/WEB_ACCOUNT_RWD_SPEC.md` + cập nhật các tài liệu baseline liên quan | Docs QA: `git diff --check`, link/ID/traceability/bảng Markdown nhất quán; reviewer độc lập (không phải người viết) duyệt. Vòng 1: CHANGES_REQUESTED (R01–R05, N01) — đã sửa; vòng 2: review độc lập PASS (§37). Phê duyệt độc lập cuối và merge đã xác nhận tại §43; §38 là tự phê duyệt của tác giả, không tính độc lập. PR #87 merged `f563a0d`; gate tài liệu đã đóng | docs: define web account and responsive requirements |
| WEB-01 ✅ MERGED — PR #88 | fix/web-session-check-recovery | Phục hồi UI khi kiểm tra phiên lỗi/timeout (WEB-G05) | Chưa giao (đề xuất Frontend Engineer; review độc lập + QA, Security xét semantics token) | chưa gán | FR-WEBSESSION-01→04 | AppLayout/LoginPage có trạng thái lỗi + retry + timeout 15 giây chỉ cho kiểm tra phiên | Tái hiện network/500 ở AppLayout/Login bằng test UI trước khi sửa; AC-WEBSESSION-01→09, gồm "Đăng nhập lại" chủ động và kết quả `/me` của phiên A về sau khi B đăng nhập (assertion ở service/storage/context, không chỉ DOM); test service giữ token với lỗi khác 401; UI retry/late response/401 pass; lint/test/build + required PR checks xanh. Phụ thuộc WEB-00. Bằng chứng local của người triển khai: `docs/REVIEW_NOTES.md` §40; review vòng 1 CHANGES_REQUESTED (R01 cleanup của hook không huỷ retry, R02 `/login` thiếu trạng thái đang retry) và bản sửa: §41. Re-review vòng 2 xác nhận R01/R02 đã sửa ở code sản phẩm, còn R03 (regression test của hook không chờ unmount/cleanup; CI tại `43f10f0` là 44 passed + 1 flaky) — bản sửa test: §42. Review độc lập cuối PASS tại `cdd6967`, required CI PASS với 45/45 E2E không flaky; merge `4be69b8`, provenance §43 | fix: handle web session verification failures |
| WEB-02 ✅ MERGED — gate Windows PASS; thiết bị NOT_RUN | feat/web-responsive-navigation | App shell và navigation drawer responsive (WEB-U01/U02/U09) | Agent Frontend triển khai; agent UX/QA review độc lập; Lead tích hợp | chưa gán | NFR-RWD-01/03/04/05; drawer dưới 1024, sidebar từ 1024 | Shell dùng được trong ma trận | Gate merge Windows: AC-RWD-01→04, 09, 10 trên WEB-V01/V05/V07/V08 + WEB-VB3 + zoom; AC-RWD-11 thuộc gate công bố hỗ trợ thiết bị (nhóm H/WEB-VH1/VH2) ghi riêng — NOT_RUN không tính PASS, không chặn merge, chặn công bố hỗ trợ (spec §4.7); regression logout/deep link/404 (WEB-T02, WEB-T12); lint/test/build + required PR checks xanh. Phụ thuộc WEB-00, WEB-01 (đã merge). Review kỹ thuật độc lập PASS, local 15/15 fixture + browser/text zoom + Narrator selected-name spot-check PASS (§44); required CI PASS60/60E2E sạch tại `2906d75`, PR #89 merged `1c02617`; provenance §45 | feat: add responsive web navigation |
| WEB-03 ✅ MERGED — gate Windows PASS; thiết bị NOT_RUN | style/web-login-responsive | Login vừa màn hình nhỏ/bàn phím/zoom (WEB-U06) | Frontend agent triển khai; QA/UX review độc lập; Lead tích hợp | chưa gán | NFR-RWD-02/05 cho `/login` | Login dùng được trong ma trận | Gate merge Windows: AC-RWD-01/04 và nguyên tắc form/layout của AC-RWD-06 cho login (§46; toàn bộ form xe ở WEB-06), trừ bàn phím ảo thật, trên nhóm C/V05/VB3/Z của WEB-T01; nhóm H của WEB-T01 thuộc gate công bố hỗ trợ thiết bị (nhóm H/WEB-VH1/VH2) ghi riêng — NOT_RUN không tính PASS, không chặn merge, chặn công bố hỗ trợ (spec §4.7); không đổi auth contract, không thêm ghi nhớ đăng nhập. Review độc lập PASS, local lint/build + web100/backend174 + fixture/regression73/73 không retry + native browser/text zoom PASS (§47); required CI PASS tại `c845e74`, E2E78/78 sạch, PR #90 merged `20b9bc5` (§48). Phụ thuộc WEB-00, WEB-01 | style: improve responsive login layout |
| WEB-04 ✅ MERGED — gate Windows PASS; thiết bị NOT_RUN | style/web-dashboard-responsive | Dashboard reflow, text/card/action vừa (WEB-U03) | Frontend agent triển khai; QA/UX review độc lập; Lead tích hợp | chưa gán | NFR-RWD-02/07 cho `/dashboard` | Dashboard một cột khi hẹp | WEB-T03; 320px + biên md/lg + zoom; số liệu tĩnh giữ đúng hiện trạng, không thêm metric API (AC-RWD-01/12). Review độc lập PASS, local lint/build + web100/backend174 + fixture/hook86/86 không retry + native browser/text zoom PASS (§49); required CI PASS tại `ae83093`, E2E91/91 sạch, PR #91 merged `d5c6d46` (§50). Phụ thuộc WEB-02 | style: improve responsive dashboard layout |
| WEB-05 ✅ MERGED — gate Windows PASS; thiết bị NOT_RUN | fix/web-vehicle-list-responsive | Danh sách xe + action/confirm delete responsive, nút icon có tên truy cập (WEB-U04/U09) | Frontend agent triển khai; QA/UX review độc lập; Lead tích hợp | chưa gán | NFR-RWD-02/03/04 cho `/vehicles` | Action và tên xe tiếp cận được | WEB-T04; AC-RWD-05/09/10; nhiều xe/tên dài/active/delete; CRUD regression; lint/test/build PASS. Review độc lập cuối và required CI tại `72e0aa5` PASS, E2E 110/110 sạch, PR #92 merged `1041e37` (§53). Evidence/đối chứng ở REVIEW_NOTES §51–§53; reader-ON focus vẫn OPEN, không claim full Narrator/WCAG. Phụ thuộc WEB-02 | fix: make vehicle list actions accessible on small screens |
| WEB-06 ✅ MERGED — gate Windows PASS; thiết bị NOT_RUN | style/web-vehicle-form-responsive | Form xe đáp ứng container nhỏ và bàn phím (WEB-U05) | Frontend agent triển khai; QA/UX review độc lập; Lead tích hợp | chưa gán | NFR-RWD-02/05 cho form xe | Form không mất dữ liệu do layout | Gate merge Windows: WEB-T05 nhóm C/B/Z, AC-RWD-06 trừ bàn phím ảo thật; WEB-V01/V05/V07 + biên sm, text 200%; bàn phím ảo thật và nhóm H thuộc gate công bố hỗ trợ thiết bị (nhóm H/WEB-VH1/VH2) ghi riêng — NOT_RUN không tính PASS, không chặn merge, chặn công bố hỗ trợ (spec §4.7); create/edit/error/submitting/cancel; lint/test/build PASS. Review độc lập và required CI tại `7ac0bb5` PASS, E2E131/131 sạch, PR #93 merged `d70bb83`; local/native evidence §54, final provenance §55. Phụ thuộc WEB-02, WEB-05 | style: improve responsive vehicle forms |
| WEB-07 ✅ MERGED — gate Windows PASS; thiết bị NOT_RUN | fix/web-live-map-responsive | Live map và overlay phù hợp width/height nhỏ (WEB-U07) | Frontend agent triển khai; QA/UX review độc lập; Lead tích hợp | chưa gán | NFR-RWD-02/05 cho `/start-trip` | Overlay/attribution không đè, canvas vừa container | Gate merge Windows: WEB-T06 nhóm C/V05/V07/VB3/Z, AC-RWD-07; nhóm H thuộc gate công bố hỗ trợ thiết bị (nhóm H/WEB-VH1/VH2) ghi riêng — NOT_RUN không tính PASS, không chặn merge, chặn công bố hỗ trợ (spec §4.7); connected/disconnected, resize canvas, attribution, layout empty state; không thêm start/stop trên web; không sửa state machine map (WEB-G07 là backlog riêng). Local lint/build/test, full146/146 và backend-real map smoke1/1 PASS (§56). Final independent approval/required CI tại `6a52985` PASS, E2E146/146 sạch; PR #94 merged `f3052d4` (§57). Native diagnostic chưa xác minh giữ OPEN. Phụ thuộc WEB-02 | fix: adapt live map layout to small viewports |
| WEB-08 ✅ MERGED — gate Windows PASS; thiết bị NOT_RUN | fix/web-analytics-responsive | Analytics/filter/chart đọc và tương tác được ở viewport nhỏ (WEB-U08) | Frontend agent triển khai; QA/UX review độc lập; Lead tích hợp | chưa gán | NFR-RWD-02/07 cho `/trip-history` | Filter wrap, số liệu đọc được không chỉ qua hover | WEB-T07; AC-RWD-08; empty/error/nhiều dữ liệu/tooltip/touch/zoom; không đổi công thức/tổng. Local lint/build/test, full164/164 và backend-real Analytics3filter PASS; native Chrome6/6 và Firefox6/6 (§58). Final independent approval/required CI tại `1313a01` PASS, E2E164/164 sạch (2 worker, không retry); PR #95 merged `1fc5517` (§59). Base `f3052d4`, provenance §57–§58. Thiết bị NOT_RUN. Phụ thuộc WEB-02 | fix: improve analytics usability on small screens |
| WEB-09 ✅ MERGED — gate Windows PASS; thiết bị NOT_RUN | feat/web-account-profile-readonly | Trang hồ sơ chỉ đọc từ phiên `/me` (WEB-G01/G02) | Agent Claude phía chủ dự án (Frontend Engineer); review/tích hợp: Lead Codex | chưa gán | FR-WEBPROFILE-01→03 | `/account/profile` thay placeholder | AC-WEBPROFILE-01→04; WEB-T08; user A/B, email dài, không field/request ghi mới. Tác giả19/19×5,full183; Lead lint/build/test100web/174backend,full183/183,Firefox native6/6,valid-boundary backend-real1/1 PASS; chú thích fixture đính chính, không đổi hành vi (§60–§61). Final independent approval đúng head `96306b9`, required CI SUCCESS (E2E 183/183, 2 worker, không retry); PR #96 merged `fbed872` (§62). Thiết bị thật NOT_RUN. Phụ thuộc WEB-00, WEB-01, WEB-02 | feat: add read-only web account profile |
| WEB-10 ✅ MERGED — gate Windows PASS; thiết bị NOT_RUN | feat/web-help-center | Trang trợ giúp theo flow thật (WEB-G01/G07) | Agent Claude phía chủ dự án (Frontend Engineer + góc nhìn Technical Writer); review/tích hợp: Lead Codex | chưa gán | FR-WEBHELP-01→03 | `/help` thay placeholder, nội dung có nguồn | AC-WEBHELP-01→05; WEB-T11; source cho từng hướng dẫn, link đúng route, không contact/ticket giả; nội dung đã review; lint/test/build + required PR checks xanh. Content map `docs/web/WEB_HELP_CONTENT_MAP.md`. Local của tác giả: spec mới 37/37 (×5 = 185/185, retries0), base 34 fail đúng lý do, độ nhạy 8/8, full 220/220 có backend thật, Chrome native zoom 200/400 + font32 PASS, Firefox native text-only200 PASS ở 1280 và 500 CSS px (320/390 NOT_RUN); GAP-H1 chờ chủ dự án (§63). Vòng 1 CHANGES REQUIRED (R01 fragment hỏng làm rơi vào ErrorBoundary; R02/R03 copy phiên; R04 literal thuật ngữ trong test; N01 copy privacy) đã sửa: spec 42/42 (×5 = 210/210), độ nhạy 13/13, full 225/225 backend thật, Chrome native 200/400/font32 và Firefox native text-only200 ở CSS 320/390/1280 PASS (§64). Final independent approval đúng head `2b60086`, required CI run `39277158894` SUCCESS (raw E2E 225 passed theo hồ sơ Lead); PR #97 merged `aaaa398` (§65). GAP-H1/F1/Privacy Content Gate vẫn OPEN. Phụ thuộc WEB-00, WEB-02 | feat: add web product help |
| WEB-11 ⏸️ NOT STARTED — chờ Privacy Content Gate | feat/web-privacy-information | Trang thông tin quyền riêng tư theo bản phát hành đã duyệt (WEB-G03/G04) | Chưa giao (đề xuất Product/Technical Writer soạn nội dung, Frontend render; review privacy/technical) | chưa gán | FR-WEBPRIVACY-01→04 | `/account/privacy` thay placeholder | AC-WEBPRIVACY-01→06; WEB-T09; cam kết retention/provider đã đối chiếu qua Privacy Content Gate; không tạo API/toggle consent; không gọi đó là chứng nhận pháp lý; lint/test/build + required PR checks xanh. Phụ thuộc WEB-00, WEB-02, WEB-10 + gate nội dung riêng | feat: add reviewed web privacy information |
| WEB-12 🔎 READY FOR INDEPENDENT REVIEW — chưa approved/merge | feat/web-reduced-motion-preference | Preference giảm chuyển động cho web, tích hợp nơi có motion (WEB-G08/U10) | Agent Claude phía chủ dự án (Frontend Engineer, phối hợp UI/UX + QA); review/tích hợp: Lead Codex | chưa gán | FR-WEBSETTINGS-01→05 | `/settings` thay placeholder; motion tôn trọng OS + preference | AC-WEBSETTINGS-01→08; WEB-T10; OS reduce motion, reload, A/B (app không áp dụng lựa chọn của A cho B), ba ca storage riêng: đọc lỗi / ghi lỗi-quota / giá trị hỏng; cảnh báo/realtime không đổi; lint/test/build + required PR checks xanh. Quyết định WEB-D12/WEB-D13 (§66). Local của tác giả (§67): unit 37/37; spec mới 50/50 (×5 = 250/250, retries0), trước khi sửa 43 fail đúng lý do; độ nhạy 15/15; full 275/275 có backend thật; golden path backend thật với reduced motion 1/1; Chrome native zoom 200/400 + font32 và Firefox native text-only200 ở CSS 320/390/1280 PASS. OS reduce thật của Windows, thiết bị thật và screen reader NOT_RUN. Review độc lập và CI đúng head PENDING. Phụ thuộc WEB-00, WEB-02; nên làm sau các PR sửa layout có motion | feat: add local reduced motion preference |
| WEB-13 ⏸️ NOT STARTED | docs/web-account-rwd-verification | Tổng hợp bằng chứng responsive/account regression và đóng đợt (WEB-G09) | Chưa giao (đề xuất Lead/Integration; review QA/Review Manager, người viết không là người duyệt cuối duy nhất) | chưa gán | NFR-RWD-06; evidence record theo spec §7.3 | Bản ghi commit/browser/viewport/actual/evidence thật | Ghi kết quả theo từng phạm vi: gate merge Windows của từng step, và gate thiết bị theo từng WEB-VH1/WEB-VH2. Không dùng một COMPLETED chung khi gate thiết bị còn NOT_RUN; viewport/thiết bị chưa chạy ghi NOT_RUN; lỗi còn mở không được đóng bằng docs; Safari iPhone/Android thật là gate riêng. Phụ thuộc các step được chọn đã merge và pass gate | docs: record web account responsive verification |


## RDR-01B — Browser fixture recovery (owner-approved scope)

| Step | Branch | Scope / gate | Commit if separately requested |
|---|---|---|---|
| RDR-01B FAIL — browser recovered; regression not accepted | test/rdr-01b-browser-fixture | docs/web/RADAR_BASELINE_VERIFICATION.md; isolated system Chrome config, explicit safe suite allowlist, fixture guard/network isolation, sequential regression; only three approved files; no Radar or application/test changes | test: add isolated Chrome fixture baseline |


## RDR-01C — targeted browser stabilization

| Step | Branch | Scope / gate | Commit if separately requested |
|---|---|---|---|
| RDR-01C IN PROGRESS | test/rdr-01c-baseline-stabilization | RADAR_BASELINE_VERIFICATION RDR-01C; two identified E2E files only plus docs/plan; keyboard/unmount/mock analysis, 10 repeats, 106 fixtures and Node gates; application focus-restoration finding stays protected | test: stabilize targeted browser baseline |

### RDR-01C final gate — 2026-11-18

**BLOCKED** — full fixtures actually ran: 103 PASS / 3 FAIL, retries0/skips0.
All three failures expose PiP return-focus loss after the corrected Safety Tab
sequence. Actual unmount and Dashboard persistence each passed 10 independent
runs. Backend357 + Web438 passed; lint/TS/build passed. Console errors39->13
(12 intentional negative responses; one QA favicon404 remains); pageErrors0.
Network isolation and all protected tracked-file hashes verified. No application
source, default config, Backend/API/schema, Flutter or Unity changes; no Radar.
See `docs/web/RADAR_BASELINE_VERIFICATION.md` RDR-01C final results and the external
evidence root. Proposed RDR-01D application-focus/QA-icon scope needs owner
approval; do not begin RDR-02 or any further implementation automatically.
## RDR-01D — PiP focus restoration

| Step | Branch | Scope / gate | Commit only if separately requested |
|---|---|---|---|
| RDR-01D IN PROGRESS | fix/rdr-01d-pip-focus | approved focus-only JourneyWorkspace change, directly related trip-gps E2E, append docs/plan; original106 + focus regressions, Backend357/Web438, lint/TS/build, native Computer Use320/390/1280 and isolation audit; favicon LOW remains outside edit allowlist | fix: restore focus after journey PiP closes |
### RDR-01D final gate — 2026-11-18

**PASS WITH LIMITATIONS** — original106/106 plus8 focus cases =114/114 Browser
E2E, no retry/skip; keyboard30/30 repeats; Backend357/Web438; lint/TS/build PASS.
Native Computer Use verified Tab/Enter, native keyboard/mouse close, returned
focus and subsequent Tab at CSS320/390/1280; mouse/app restore and Full/Mini/PiP
also verified. Both native sessions kept the same canvas, page errors0/POST0.
Full audit:114 traces,122 PNGs,0 page errors;12 expected HTTP console errors plus
one LOW QA favicon404 explicitly allowed to remain. Network isolation verified.
RDR-01D delta only JourneyWorkspace focus, trip-gps focus assertions/cases and
append docs/plan; B/C protected files/hashes retained. No Radar, dependency,
Backend/API/schema, GPS/navigation/warning/voice, Flutter/Unity change. No commit,
merge or push. Detailed evidence and limitations: RADAR_BASELINE_VERIFICATION.md
RDR-01D report. Browser baseline ready for RDR-02 review; separate owner approval
required before starting RDR-02. **STOPPED after RDR-01D.**

## RDR-02 — Heading & motion quality (owner approval 2026-11-18)

| Step | Branch | Scope / gate | Commit only if separately requested |
|---|---|---|---|
| RDR-02 IN PROGRESS | feat/rdr-02-heading-quality | Extend DeviceMotion output from the existing Geolocation sample; heading service/unit test only, append baseline report/plan. Preserve speed, position, watcher, uploads, navigation, warnings and lifecycle. All114 fixture E2E, Backend357, Web438 plus added cases, lint/TS/build, native Computer Use with synthetic data and isolation audit. | feat: expose geolocation heading quality |

Base is local checkpoint `ebf5255bd7e61f63398a04edf8f95f372fd9d1c8` of the six
accepted B/C/D files. Implementation is not authorized for commit/push/merge.
Change control, contract, protection, rollback and evidence are specified before
code in `docs/web/RADAR_BASELINE_VERIFICATION.md` RDR-02 section. No Radar,
FOV/TTC/Emergency, new priority, Backend/API/schema/shared types, Flutter or Unity.

### RDR-02 final gate — 2026-11-18

**PASS WITH LIMITATIONS** — checkpointebf5255 (six accepted B/C/D paths), clean
entry onfeat/rdr-02-heading-quality; additive local MotionHeading from the same
Geolocation sample. No numeric heading is falsely certified reliable. Native0
valid; unavailable/missing/invalid/stationary/quality reasons explicit.
Motion62/62 (16 old +46 new); Backend357/Web484; original Browser114/114 with
retries0/skips0; lint/TypeScript/build PASS. Native Computer Use:14 input clicks,
13 read attempts,18 evidence checks, one watch/one clear, stale/duplicate/jump/
stop/late callback verified. Payload still seven old keys; no new upload field.
Hash938-file audit permits only motion service/test and append docs/plan.
Network isolation verified; expected negatives/favicon LOW and pre-existing
warnings recorded. Physical GPS/audio/mobile/road tests NOT VERIFIED.
No Radar/FOV/TTC/Emergency/priority, Backend/API/schema/shared types, Flutter,
Unity or dependency change; no RDR-02 commit/push/merge. Detailed commands and
local evidence in RADAR_BASELINE_VERIFICATION.md RDR-02 report. RDR-03A requires
separate owner approval. **STOPPED after RDR-02.**
## RDR-03A — Forward Radar Core

| Step | Branch | Scope and gate | Commit only if separately requested |
|---|---|---|---|
| RDR-03A IN PROGRESS | feat/rdr-03a-forward-radar-core | Pure services/forwardRadar.ts + spec; reuse geometry; simulation-only FOV/threshold/range/quality, sign geometry-only; append docs/plan. Backend357/Web484+new, original114 Browser fixtures, lint/TS/build, native existing QA, benchmark and preservation audit. | feat(web): add forward radar geometry core |

Owner-approved RDR-02 local checkpointd44e7f0 created after explicit four-path
review. Contract, numerical tolerances, scope/protection, rollback and evidence
recorded before code in RADAR_BASELINE_VERIFICATION.md RDR-03A. No live Radar,
new simulator/UI, route matching, TTC/Emergency/voice/anti-spam, Backend/API/schema,
Flutter/Unity or dependency change. RDR-03A implementation stays uncommitted.
### RDR-03A final gate — 2026-11-18

**PASS WITH LIMITATIONS** — local RDR-02 checkpointd44e7f0, new branch from clean
entry; pure TypeScript forwardRadar core/spec only. Reuses geographic distance
and bearing; explicit Simulator source/quality and clock/policy. FOV30/20/15deg,
independent range, exact speed bands including60=30deg/250m/120m; no sign alert
duplication or default north/trusted unknown heading. No live integration.
Radar156/156; Backend357/Web640; original Browser114/114 without retry/skip;
lint/TypeScript/build PASS. Benchmarks10/100/500/1000 measured and documented.
Native Computer Use of existing safety UI:15 evidence checks, two finalized
traces/78 snapshots,0 page/console/network errors; first external capture-helper
teardown failure retained and excluded, fixed outside repo and rechecked.
Tracked938 hashes/protected source preserved; only two new untracked files and
append docs/plan. No GPS/Navigation/Voice/1km-sign/API/schema/dependency/Flutter/
Unity changes. No Radar UI/simulator, TTC/Emergency/anti-spam or voice emission.
No RDR-03A commit/push/merge. Detailed evidence/limitations in baseline report.
RDR-03B requires separate owner approval. **STOPPED after RDR-03A.**
## RDR-03B — Collision Risk & TTC (approved 2026-11-18)

| Step | Branch | Scope / gate | Commit only if separately requested |
|---|---|---|---|
| RDR-03B IN PROGRESS | feat/rdr-03b-collision-risk | Pure radarCollisionRisk.ts/spec; synthetic relative motion, circle first-contact TTC and gated eligibility only. Original Radar156/Web640/Backend357/Browser114, lint/TS/build, native existing QA, benchmark and preservation. | feat(web): add simulation collision risk and TTC core |

RDR-03A checkpoint b63f55f created with the owner-requested message after explicit
four-file review and staging; clean entry. All other files protected. No UI,
voice, encounter/anti-spam, live warning, Backend/API/schema, Flutter/Unity or
dependency changes. Contract and rollback recorded before code below in the
baseline report. RDR-03B implementation must remain uncommitted. STOP after03B.

### RDR-03B final gate — 2026-11-18

**PASS WITH LIMITATIONS** — checkpoint b63f55f; pure simulation-only Collision/TTC
service/spec. First-contact relative-motion circle model, explicit geometry and
quality/freshness/alignment/local-domain policy; strict independent30m/2.5s gates,
no same-speed/parallel/receding proximity Emergency, no fake TTC0/nonfinite output.
Collision184 + original Radar156; full Backend357/Web824, Browser114/114 with0
retry/skip/flaky; lint/TS/build PASS with prior warnings. Actual native Computer
Use19 evidence conditions/74 screenshots/complete trace,0 page/console/network
failures. Full/browser closed-proxy audits isolated, known negative fixtures and
LOW favicon classified. Bench10/100/500/1000 measured.940 tracked paths protected,
only two new service/spec and append docs; authorized wrong-directory plan-file
cleanup recorded. No GPS/Navigation/Voice/1km sign/UI/Backend/API/schema/dependency/
Flutter/Unity change. No live Emergency, encounter/anti-spam, voice or new simulator.
No03B commit/push/merge. Full report/evidence in baseline document. **STOP03B**;
03C needs separate approval.

## RDR-03C — Hazard Encounter / Anti-Spam / Emergency State (approved2026-11-18)

| Step | Branch | Scope and gate | Commit only if separately requested |
|---|---|---|---|
| RDR-03C IN PROGRESS | feat/rdr-03c-hazard-encounter | Pure radarEncounter.ts/spec, namespace/result adapter, lifecycle/candidates/episodes/expiry. Preserve03A/B and live features. Core156+184, Web824+new/Backend357/Browser114, lint/TS/build, native existing QA, performance/retention and hash/network audits. | feat(web): add radar encounter and emergency state machine |

RDR-03B checkpoint95df6a6 created after exact four-file review/staging with owner
requested message. No other scope. Contract/change control below in baseline
report written before code. No03C commit/push/merge; STOP after03C, no04/UI/voice/live.

### RDR-03C final gate — 2026-11-18

**PASS WITH LIMITATIONS** — local03B checkpoint95df6a6, branch03C. Pure stateless
namespaced encounter/normal candidate/Emergency episode transition with explicit
clock, policy, ACKs, uncertainty, hysteresis, stable pass/reentry, bounded retention
and capacity degradation. No geometry/TTC recomputation or production integration.
125 new tests +old Radar156/Collision184; Web949/Backend357; Browser114/114 with0
retry/skip/flaky; lint/TS/build PASS. Initial reset chronology/TS narrowing failures
fixed only in new module and final gates rerun; current TTC after reentry/time-unit
guards and real speed-band eligibility crossings tested. Native Computer Use19
conditions/172 page images/complete trace, pause374m stable8506ms, no page/console/
network failures. Cold/steady10/100/500/1000 benchmarks and2000 retention cycles
measured(max8 retained,1993 cleaned), no leak/FPS certification.942 tracked paths
protected, only new radarEncounter.ts/spec and append docs; hash/network audits
PASS. Existing1km signs/GPS/Navigation/Voice/PiP/API/schema/Flutter/Unity unchanged.
No new UI/Simulator, audio/live or04 work. Capacity signals/ACKs need future adapter.
No03C commit/push/merge. Full report/evidence in baseline document. **STOP03C**.

Owner-requested monitor2 follow-up: isolatedQA5197 restarted; native mouse and
keyboard sign/regression checks repeated in upper screen at(80,-1040),1600x1000.
Eight PNG states/trace, zero page/console/request failures; wire-network isolation
verified. Capture stopped; unrecorded review Chrome and QA left open on monitor2.
No source/test/config change, no04; see baseline report addendum and monitor2 evidence.

## RDR-04 — Integrated Web Radar Simulator (owner approved2026-11-18)

| Step | Branch | Scope / test gate | Commit only if separately requested |
|---|---|---|---|
| RDR-04 IN PROGRESS | feat/rdr-04-radar-simulator | Existing road-safety QA third tab; pure clock/orchestrator real03A/B/C; labelled synthetic SVG/monitors/ACK/replay;465+new units/Web949+new/Backend357/Browser114+new; lint/TS/build/native monitor2/responsive/network/preservation/performance | feat(web): integrate isolated radar QA simulator |

03C checkpoint05220ce created with exact owner-requested message after four-file
review; fresh465/465 baseline. Final nine-path change plan and fixture contract
written in baseline report before code. Existing journeySafetyPreview, App/GPS/
Voice and all three Core files protected. No04 commit/push/merge; STOP after04.

### RDR-04 final gate — 2026-11-18

**PASS WITH LIMITATIONS** — checkpoint05220ce, branchfeat/rdr-04-radar-simulator.
Existing road-safety QA third tab, guarded simulation-only real03A/B/C pipeline,
fixed clock/actions/pause/reset/replay, synthetic scenarios A–J, SVG +text monitors,
explicit UNKNOWN, simulated ACK, bounded200event/2000action recording, entity edit/
load10/100/500/1000. No Core/GPS/Voice/Navigation/main UI changes.78new integrations
+old465 =543 targeted; Web1027/Backend357; full151 Browser(114old+37new), no retry/
skip/flaky; lint/TS/build PASS,3 old lint/chunk warnings retained. Native @oai/sky
on NEW Radar upper-monitor2 window:21 evidence checks/130PNG/trace/Core sidecars,
Dynamic2.37s/Static1.85s, episode dedupe/replay exact, Pause47502ms stable, reset2
old candidates, Tab/ShiftTab/Space/Enter1280/390/320; page/console/request errors0.
Wire full13688/native23 HTTP onlyQA5197, closed-proxy isolation confirmed. Actual
50warmup/200trial per-size staged benchmark and cleanup0encounters;1000 mean2.4253ms/
P953.2285ms core+wrapper, observedUI commit27.5ms/click+snapshot821.6ms (includesIPC),
no FPS/leak/road claim.944tracked protected with exact nine-path allowlist; docs
append only, D unchanged. Earlier integration/label failures retained and fixed
only in04 QA. Review Chrome/server left on monitor2, recording stopped. No04
commit/push/merge; full17-section report/evidence in baseline doc. **STOP04; no05.**

### RDR-04 final UIv2 confirmation — 2026-11-19

Display-only QA clarification: actual Collision center/effective distances and
TTC reason now explicit; Radar tab uses simulation banner, old tabs unchanged.
All gates rerun after change:543 targeted, Web1027, Backend357, Browser151/151,
zero retry/skip/flaky, lint/TS/build PASS. Final v2 benchmark1000 mean2.58777ms/
P953.26960ms; observed subtree commit28.4ms, click+snapshot810.37ms includingIPC.
Main21/21 native checks/130PNG retained; final @oai/sky retest on monitor2 adds
5/5 checks/10PNG: banner, Static60->20m/TTC5.97->1.85s, same-tick Emergency,
simulated delivered ACK without clock advance. Zero page/console/request errors;
wire23 HTTP sends onlyQA5197. No audio/live/GPS or field claim. Source preservation
and exact nine-path allowlist unchanged. Report addendum and external artifacts
record actual results; earlier v1 rows remain historical. Capture stopped; fresh
unrecorded review window and QA server on monitor2. **PASS WITH LIMITATIONS; STOP04**.
No04 commit/push/merge, no05 started.

## RDR-05 — Journey Radar HUD (owner approved 2026-11-19)

| Step | Branch | Scope / test gate | Commit only if separately requested |
|---|---|---|---|
| RDR-05 IN PROGRESS | feat/rdr-05-journey-radar-hud | Presentation-only source-gated Journey slot, same RDR04 snapshot; Full dock200px/Mini64px/PiP no HUD; new real-Core component/E2E +1027Web/357Backend/151Browser, lint/TS/build, native monitor2, network/hash/performance audit | feat(web): add QA-gated journey radar HUD |

RDR04 checkpoint24930c390af57509aa566862de41034908ebfb3d created after exact
nine-file/hash/evidence/index review, owner-requested commit message. No push or
merge; new05 branch from clean tree. Final nine-file allowlist/contract below in
RADAR_BASELINE_VERIFICATION.md written before implementation. No LiveMap, Core,
GPS, Voice, signs, lifecycle, backend/API/schema, Flutter/Unity changes. STOP05.

## RDR-06B — controlled Radar Voice integration (owner directive 2026-11-19)

| Step | Branch | Scope / gate | Commit only if separately requested |
|---|---|---|---|
| RDR-06B IN PROGRESS | feat/rdr-06b-radar-voice-integration | QA-only Radar adapter into existing Arbiter; E>Terrain>Sign urgent>Sign>Hazard>Navigation>Test; strict completion ACK/expiry/source/mute/clock fences; controlled Speech/end fixtures, default HUD discovery and isolated CI; full units/browser/static/native gates | feat(web): integrate QA radar voice arbitration |

RDR05 checkpoint b390cc01356588f54eaf49d6d78905560d61eb2b: exactly nine accepted
files, old HEAD24930c3, all hashes matched05/06A evidence; diff reviewed, no secret
or out-of-scope file, no staged deletion, clean tree before new06B branch. No push
or merge. Detailed pre-code allowlist/contract appended in baseline document.
Protected: three Cores, GPS/motion, Sign rules/cooldown, navigation business logic,
backend/API/database/shared types/Flutter/Unity/dependencies/default Playwright.
Stop after06B. New06B implementation remains uncommitted unless separately asked.

## RDR-06B-F1 — owner-approved QA Info obstruction fix (2026-11-19)

| Requirement / step | Branch / base | Exact scope and gates | Commit |
|---|---|---|---|
| F1-INFO / RDR-06B-F1 IN PROGRESS | fix/rdr-06b-f1-qa-overlay / b390cc01356588f54eaf49d6d78905560d61eb2b | Only QA collapsed overlay in journeySafetyPreview.tsx, appended radar-voice.fixture.spec.ts Info/mute/accessibility regression and these two docs; measured317x792/320x800/390x844/1280x800, full browser/unit/lint/TS/build and actual Computer Use; protected sixteen06B changes | NOT AUTHORIZED; no commit/push/merge |

Detailed pre-code change plan, risk, rollback and evidence gates appended in
docs/web/RADAR_BASELINE_VERIFICATION.md. No Voice/Core/GPS/Journey lifecycle,
Navigation, sign policy, Backend/API/database, Flutter/Unity or dependency change.
Stop after F1; full06B acceptance remains separate. No RDR07.


### RDR-06B-F1 verified closure — 2026-11-20

PASS WITH LIMITATIONS in Chrome QA only. Minimal closed-QA32px edge tab fixes
Info44x29px obstruction at317/320; Info unchanged. Exact4file F1 allowlist;
16previous06B edits preserved. New4tests fail2before/pass4after; full205/205
Browser(201old+4new),0retry/skip/flaky; Web1132,Backend357,lint6oldwarnings,TS/build
PASS. Native Computer Use: measured317x792/320x800/390x844/1280x800, Info pointer,
both mute states, QA toggle, Tab/ShiftTab/Enter/Space/focus, Full/Mini/nativePiP
Close andAltF4 return focus andTab toExpand; returned canvas identity retained.
App fixture network traces/automated finalized wire checked; native browser-wide
wire remains NOT_VERIFIED, review Chrome left open. Physical audio not verified.
Detailed18-section report/evidence appended to RADAR_BASELINE_VERIFICATION.md.
F1 does not close pending06B logout/normal/replay/native-wire/remoteCI gates.
No commit/push/merge, no RDR07, no Voice/Core/GPS/backend/mobile changes. STOP F1.

## RDR-07B — Source Trust Contract & Offline Validation (owner approved 2026-11-20)

| Step | Branch / baseline | Exact scope / gates | Commit |
|---|---|---|---|
| RDR-07B IN PROGRESS | feat/rdr-07b-offline-source-trust / f3b1444f43d4d0b65605f168f79fdc607b1e675d | New radarDataSource.ts + radarDataSource.spec.ts only, append this plan and RADAR_BASELINE_VERIFICATION.md; pure offline contract/validator and independent deterministic tests; full Web1132+n/Backend357/Browser205, lint/TS/build, benchmark and hash preservation | NOT AUTHORIZED; no commit/push/merge |

RDR-07A checkpoint safely contains the accepted 16 RDR-06B/F1 files; clean955-file
baseline verified again before this branch. Read-only 07A report remains external.
Owner's new directive authorizes offline validation only: schema/measurement/
approval are separate; all live safety/voice/emergency eligibility is false.
Exact pre-code four-file plan and contract recorded in RADAR_BASELINE_VERIFICATION.md.
No separate helper/document or runtime integration. Protected: existing Cores,
Simulator/HUD/Voice, GPS/motion, Navigation/Sign policy, Backend/API/database,
shared types, Flutter/Unity/dependencies/config/fixtures. Computer Use not applicable
to the offline module, no fabricated native PASS. STOP07B, do not begin07C.

### RDR-07B verified closure — 2026-11-20

PASS WITH LIMITATIONS, offline contract/diagnostics only. Exactly4 approved paths;
new pure radarDataSource contract/validator +165 unit/offline integration tests;
source approval NOT_APPROVED and live/Voice/Emergency eligibility always false,
no Core admission or runtime consumer. Web1297=1132+165, Backend357, Browser205
(11 suites,0retry/skip/flaky), lint0errors/6oldwarnings, TS/build exit0. All18 named
failure signal cases mapped; physical detection/authentication/fusion/license
proof NOT_IMPLEMENTED_BY_DESIGN. Benchmark valid1000 P95 1.683ms, malformed7.465ms,
100warmup/200runs, no frame-rate claim. Completed Browser traces/NetLog audited;
incomplete resource records preserved, no external HTTP transmission, favicon404
local baseline. 953 protected tracked files unchanged, two docs append only and
two new untracked TS files; no staged/deleted files. No new native Computer Use:
COMPUTER_USE_NOT_APPLICABLE_TO_OFFLINE_VALIDATOR. Details/coverage/evidence appended
to RADAR_BASELINE_VERIFICATION.md; full external25-section report. No commit/push/
merge; no live source/voice/GPS/Core/Backend/API/DB/Flutter/Unity change. STOP07B.

## RDR-07C — Deterministic Offline Source Adapter (owner approved 2026-11-20)

| Step | Branch / baseline | Scope / required gate | Commit |
|---|---|---|---|
| RDR-07C IN PROGRESS | feat/rdr-07c-offline-source-adapter / aaf37a05db476474faafc9ade663e4890c5c01b9 | New radarOfflineAdapter.ts + unit/integration specs, append two existing docs only; current-input revalidation, provenance/clock/diagnostics preserved, literal no-live/Voice/Emergency, mixed batches and deterministic replay; full Web1297+n/Backend357/Browser205, static/build/performance/hash audit | NOT AUTHORIZED for07C; no commit/push/merge |

RDR-07B checkpoint authorized by this owner directive: exact4acceptedfiles,
source/evidence hashes match, no unknown edits/secrets/artifacts, staged diff and
canonical blobs reviewed. Clean957tracked tree before new07C branch. Parentf3b1444,
checkpoint aaf37a05db476474faafc9ade663e4890c5c01b9. No push/merge or checkoutD edit.
Pre-code exact5path/architecture/normalization contract in RADAR_BASELINE_VERIFICATION.
Protect RDR07B Validator, all Cores/Simulator/HUD/Voice/Journey/GPS/Navigation/Sign,
Backend/API/DB/shared-types/Flutter/Unity/dependencies/config/fixtures. No runtime
adapter/serializer/client/subscription or inferred metadata. Computer Use not
applicable to offline module. STOP07C, do not begin07D.

### RDR-07C verified closure — 2026-11-20

PASS WITH LIMITATIONS — OFFLINE IN-MEMORY ONLY. Same branch/HEAD above; exactly
five approved paths. Adapter55unit+26real-Validator integration tests=81new;
full default Web1378=1297+81, protected Validator165/Core156/Collision184/Encounter125,
RadarVoice49/HUD37/Simulator78; Backend357(47suites); Browser205(11suites),0retry/
skip/flaky; lint exit0/6oldwarnings; final TS/build exit0. Root test evidence
1375Web+357Backend preceded three new guard tests; final full Web rerun1378.
955protected tracked files unchanged, two append-only docs, three new TS files;
no staged/deleted/unmerged paths, no dependency/config/fixture changes. Actual
snapshot/revalidation/comparison/normalization measured at10/100/500/1000entities,
30warmup/100runs per valid/invalid/mixed/stage.1000entity entry P95 valid65.318ms,
invalid132.660ms,mixed93.696ms; synchronous offline cost, no FPS/runtime claim.
Full samples, A-L/negative coverage,205traces and completed network audit in
external rdr07c-20261120 evidence; details in RADAR_BASELINE_VERIFICATION.md.
Current-input semantic equivalence is not cryptographic provenance proof;
no JSON/wire serializer or live consumer. Approval NOT_APPROVED, live/Voice/
Emergency false, coreAdmission NOT_CONNECTED. COMPUTER_USE_NOT_APPLICABLE_TO_
OFFLINE_ADAPTER; no CU PASS claimed. No07C commit/push/merge. STOP07C; no07D.

## RDR-07D-B1 — Offline adapter diagnostic performance

| Step | Branch and baseline | Scope and gate | Commit |
|---|---|---|---|
| RDR-07D-B1 | feat/rdr-07d-b1-adapter-performance at 829db608 | Diagnostic snapshot and exact verdict comparison. Preserve the RDR-07C adapter contract. Verify full output against the checkpoint, time both versions on the same fixtures, and rerun Web, Backend, Browser, lint, TypeScript and build. | Keep uncommitted for review |

The owner addendum requires a separate, direct Computer Use QA regression after
the automated gates, including Journey, Simulator, HUD, Voice and source
isolation. See the B1 report for the observed result of each gate.

## RDR-07D-B2B — Duplicate sort-key performance

| Step | Branch and baseline | Scope and gates | Commit |
|---|---|---|---|
| RDR-07D-B2B | feat/rdr-07d-b2b-sort-key-optimization at d3c67f7 | Reuse canonical assessment-reference sort fragments in the offline adapter. Prove exact B1 output and limits at k=1/10/100/447/448, benchmark both versions, rerun all automated gates and verify Chrome QA through Computer Use. | Keep uncommitted for review |

See RADAR_BASELINE_VERIFICATION.md for the verified allowlist and the pre-code
comparison plan.

B2B passed the offline and Chrome QA smoke gates within the documented scope.
Reference ordering and identity matched B1 in 104 cases. The k=100 Adapter
entry P95 decreased 54.01%. The known Start-fixture Navigation status 500 and
realtime proxy block remain documented. The next Radar micro-step is outside
this step's approval.

## Bản thử web an toàn và độ tin cậy trong chuyến (02/12/2026)

| Step | Branch triển khai | Phạm vi | Test gate | Commit |
| --- | --- | --- | --- | --- |
| WEB-LOCAL-RELIABILITY | feat/web-trip-reliability | Bản thử quyền an toàn theo liên hệ, GPS ngoại tuyến, lựa chọn ngôn ngữ và biển báo liền kề theo docs/web/LOCAL_JOURNEY_RELIABILITY.md | npm lint/test/build và kiểm thử web desktop + viewport điện thoại; thiết bị thật ghi riêng | feat(web): add local journey reliability |

## Bản thử hồ sơ xe và bạn bè an toàn (02/12/2026)

| Step | Branch | Phạm vi | Gate | Commit |
| --- | --- | --- | --- | --- |
| WEB-LOCAL-PROFILES | feat/web-friends-vehicle-profile | Danh bạ an toàn, hồ sơ và ảnh xe, tra cứu catalog, ước tính camera có điều kiện. Xem docs/web/FRIENDS_VEHICLE_PROFILE.md. | npm lint/test/build, quyền truy cập và fixture web | feat(web): add safety friends and vehicle profiles |

## Bản thử trạng thái bạn bè, Dashboard và ảnh xe (02/12/2026)

| Step | Branch | Scope | Gate | Commit |
| --- | --- | --- | --- | --- |
| WEB-LOCAL-PRESENCE | feat/web-presence-dashboard-vehicle-cutout | Xem docs/web/PRESENCE_DASHBOARD_VEHICLE_CUTOUT.md | npm lint/test/build, nhiều tài khoản và thử ảnh xe | feat(web): add private presence and vehicle cutout |
| WEB-LOCAL-PRESENCE-MINUTES | feat/web-friend-presence-minutes | Nhãn trạng thái bạn bè và số phút ngoại tuyến theo quyền đã chọn | npm lint/test/build, kiểm tra API nhiều tài khoản và viewport điện thoại | feat(web): show last active minutes for friends |
| WEB-LOCAL-PRESENCE-LIVE | feat/web-friend-presence-live | Chế độ hiện Offline chủ động và cập nhật Danh bạ ngay giữa các phiên | npm lint/test/build, kiểm tra WebSocket và hai trình duyệt | feat(web): sync friend presence changes live |

## Giao diện mùa lễ trên điện thoại

| Step | Branch | Phạm vi | Test gate | Commit |
| --- | --- | --- | --- | --- |
| HOLIDAY-01 | style/web-holiday-lights | Ánh đèn mùa lễ trên Dashboard điện thoại từ 18 đến hết 31/12/2026 giờ Việt Nam. Dây đèn tĩnh, nút bắt đầu và lối tắt dùng điều hướng hiện có. | npm lint/test/build, kiểm tra hiển thị điện thoại nhỏ, biên ngày, liên kết và nút bắt đầu | style(web): add holiday lights to the mobile dashboard |

## Bản phát hành Web/API 1.1.10

| Step | Branch | Phạm vi | Test gate | Commit |
| --- | --- | --- | --- | --- |
| NANO-01W | chore/web-release-1.1.10 | Đưa HOLIDAY-01 và client [Hey Nano](docs/web/NANO_HANDS_FREE.md) lên Railway. Bản iOS có cầu nối mới do Mac ký và nghiệm thu riêng. | npm lint/test/build, fixture Nano và Dashboard, ba kiểm tra bắt buộc GitHub, đối chiếu `/version.json` và `/health` Railway | chore(release): ship holiday lights and Nano web client |

## Tra cứu dịch vụ trước chuyến đi (19/12/2026)

| Bước | Nhánh | Phạm vi | Kiểm thử | Commit |
|---|---|---|---|---|
| WEB-PLACES | feat/web-google-maps-explore | [Tìm dịch vụ trên Dashboard](docs/web/GOOGLE_MAPS_EXPLORE.md) | npm lint/test/build, Playwright, kiểm tra Railway sau phát hành | feat(web): add vehicle-aware Google Maps service search |

| Step | Branch | Scope | Gate | Commit |
|---|---|---|---|---|
| SIGN-D | docs/sign-pilot | Contract SIGN-01…13 | diff check | docs(sign): define evidence pilot |
| SIGN-P | feat/sign-pilot | One local road observation review and replay flow per docs/web/SIGN_PILOT.md | root lint/test/build | feat(sign): review and replay local road evidence |
| SIGN-ND | docs/sign-network | SIGN-N contract | diff check | docs(sign): specify reviewed marker sharing |
| SIGN-N | feat/sign-network | Share one verified observation on the pilot corridor per SIGN-N | npm run lint/test/build | feat(sign): share reviewed observations on pilot corridor |

## GPS-R · Phục hồi chỉ dẫn sau gián đoạn (KLTN §7.3)
| Step | Branch | Scope | Gate | Commit |
|---|---|---|---|---|
| GPS-RD | docs/gps-recovery-defense | Điều kiện xác nhận lại vị trí | git diff --check | docs(web): specify GPS recovery after signal loss |
| GPS-R | feat/gps-recovery-defense | Xác nhận tiến độ và phát lại kiểm chứng theo GPS-R | npm run lint/test/build | feat(web): confirm route progress after GPS gaps |

## SIGN-C · Đo độ phủ (KLTN §7.3)
| Step | Branch | Scope | Gate | Commit |
|---|---|---|---|---|
| SIGN-CD | docs/sign-coverage-defense | Quy tắc đối chiếu biển | git diff --check | docs(sign): define corridor coverage measurement |
| SIGN-C | feat/sign-coverage-defense | Đối chiếu kiểm kê độc lập tại trang pilot | npm run lint/test/build | feat(sign): measure reviewed sign coverage |

## NANO-Q · Giao tiếp rảnh tay trong chuyến
| Step | Branch | Scope | Gate | Commit |
|---|---|---|---|---|
| NANO-QD | docs/nano-quiet-defense | Trạng thái chờ và lượt hỏi tiếng Việt | git diff --check | docs(web): specify compact Nano voice sessions |
| NANO-Q | feat/nano-quiet-defense | Ẩn tên Nano khi chờ gọi, giới hạn lượt hỏi tiếng Việt | npm run lint/test/build + fixture | feat(web): surface Nano only during voice conversations |

## Nano Intelligence 1.0
| Step | Branch | Scope | Gate | Commit |
|---|---|---|---|---|
| NI-D | docs/nano-intelligence | Hợp đồng lượt hỏi và bộ nhớ | git diff --check | docs(nano): specify consented agent turns |
| NI-A | feat/nano-intelligence-api | Một lượt chọn công cụ cá nhân hóa | npm run lint/test/build | feat(nano): select verified trip tools with confirmed preferences |
| NI-W | feat/nano-intelligence-web | Tích hợp lượt hỏi vào chuyến đi | npm run lint/test/build + fixture | feat(web): connect Nano voice and text to trip tools |

| SIGN-MD | docs/road-memory | Đặc tả kho quan sát riêng | git diff --check | docs(sign): specify private road memory |
| SIGN-M | feat/road-memory | Ghi và xem lại mốc từ camera trong hành trình | npm run lint/test/build và kiểm thử IndexedDB | feat(sign): remember private roadside observations across trips |

| NANO-PD | docs/nano-pet | Đặc tả mèo Nano | git diff --check | docs(nano): define conversation mascot |
| NANO-P | feat/nano-pet | Linh vật trong lượt thoại | npm run lint/test/build và kiểm thử Hey Nano | feat(web): show Nano kitten during conversation |

| SIGN-CD | docs/sign-cloud | Hợp đồng đóng góp mốc | git diff --check | docs(sign): specify shared camera observations |
| SIGN-CL | feat/sign-cloud | Luồng đối chiếu và lưu mốc camera dùng chung | npm run lint/test/build, PostGIS và trình duyệt | feat(sign): reconcile camera observations against OSM and Mapillary |

| Step | Branch | Scope | Gate | Commit |
|---|---|---|---|---|
| GPS-GD | docs/gps-gap-lab | Định nghĩa phép thử GPS gián đoạn | git diff --check | docs(gps): define gap evaluation and recovery gates |
| GPS-G | feat/gps-gap-lab | Ngắt vệt qua khoảng trống và kiểm chứng ước lượng | npm run lint, npm run test, npm run build và replay | feat(gps): break stale trails and evaluate gap predictors |

| Step | Branch | Scope | Gate | Commit |
|---|---|---|---|---|
| N8D | docs/nano-local-vi | Quyền micro và nhận dạng cục bộ | git diff --check | docs(nano): specify local Vietnamese voice fallback |
| N8 | feat/nano-local-vi | Phiên thoại Nano trên thiết bị thiếu vi-VN | lint test build, fixture, bàn giao iOS riêng | feat(nano): expose microphone permission and support offline Vietnamese decoding |
| SIGN-N | feat/sign-consensus | Đồng thuận theo tài khoản cho mốc camera | npm run lint/test/build, PostGIS và trình duyệt | feat(sign): verify camera landmarks by independent account consensus |

| CAM-R | fix/road-camera-tracking | TTC quang học và trạng thái theo dõi | npm run lint/test/build | fix(camera): recover optical tracking after transient noise |
| SIGN-T | feat/road-t-junction | Nhận diện thử và lưu mốc biển chữ T | npm run lint/test/build, replay | feat(sign): record candidate T junction signs |

| GPS-RT | test/gps-gap-reroute | Lệch đường sau mất GPS | Chrome fixture | test(gps): confirm recovery before counting off-route fixes |

| NANO-T | fix/nano-turn-deadline | Một đáp án mỗi câu, gợi ý trong 10 giây | npm run lint/test/build | fix(nano): bound follow-up prompts to one ten-second turn |

| NANO-V | feat/nano-natural-voice | Giọng Việt Nano theo ngữ cảnh | npm run lint/test/build | feat(nano): play natural Vietnamese voice with local fallback |

| NANO-G | fix/nano-voice-gateway | Phục vụ đúng gói âm thanh tĩnh qua Railway | node --test scripts/railway-private/server.test.cjs và npm run lint/test/build | fix(nano): allow fixed voice pack through Railway gateway |

| NANO-C | feat/nano-conversation | Hội thoại Nano theo ngữ cảnh, giới hạn dữ liệu và phản hồi mèo | npm run lint/test/build | feat(nano): understand Vietnamese trip questions with scoped data and animated feedback |

| NANO-R | fix/nano-local-turns | Phản hồi xe và phục hồi lượt nghe trên build 8 | npm run lint/test/build | fix(nano): preserve captured questions and recover interrupted turns |
