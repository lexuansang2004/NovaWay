# NovaWay — Edge Cases v0.1

NAV-HUD01: [spec](web/JOURNEY_GUIDANCE_HUD.md) xử lý instruction dài/action lạ, step cùng offset/xa trên150m, GPS cũ/kém/off-route và arrived; ẩn header full ở mini/PiP, không để voice control che instruction hay footer khi viewport thấp.

QA-LANG01: [spec](web/HERE_VIETNAMESE_INSTRUCTIONS.md) kiểm English/missing/unknown section language, instruction trống/HTML-only, alternative lẫn ngôn ngữ, tham số lang trùng/cũ và không retry; không suy rẽ từ câu thiếu hoặc làm mới route RAM tự động.

NAV-POI01: [spec](web/HERE_DESTINATION_SEARCH_REFINEMENT.md) xử lý context thiếu/cũ/coarse, low-score partial locality, access invalid, ngoài country/duplicate, null/extra/NaN point, budget hết và callback trễ; không tự gọi thêm provider hoặc thay GPS của owner để test.

NAV-W02/NAV-W03 (15/11/2026), theo yêu cầu chủ dự án: [đặc tả activation, đúng loại xe và voice ưu tiên](web/GUIDANCE_ACTIVATION_AND_VOICE_SPEC.md) bổ sung trước code. Hai branch/gate riêng; không đổi schema, HTTP/WS hoặc nâng mức phí. Chỉ tiến bước với GPS tốt; preference voice chỉ boolean theo tài khoản, không lưu vị trí/lời đọc.

NAV-W01/JRN-MINI01 (15/11/2026): [spec](web/DESTINATION_NAVIGATION_SPEC.md) xử lý không có tuyến/critical notice, hết budget, timeout vẫn trừ lượt đã reserve, vị trí stale/xấu, route response muộn sau đổi đích/trip/session, quyền xe hết hạn, PiP bị chặn/không hỗ trợ/đóng khi trang ẩn. Không chuyển fallback mock/traffic, tự gửi lại hoặc tự kết thúc chuyến.

> **VEH-ACCESS:** contract §4.1 khóa revision/actor, stale signature, worker portrait/unavailable fail closed, hai review đồng thời, borrowed cooldown cả hai hướng, thông báo kết thúc không phải trả xe/thu hồi thuê, dispute không xóa xác nhận bên kia, logical expiry trước batch purge. TypeORM PostgreSQL UPDATE RETURNING trả [rows,count]; phải kiểm nội dung response, không chỉ status/timestamp undefined bằng nhau.

> **VEH-UX03:** [Giới thiệu xe](web/VEHICLE_DISCOVERY_UX_SPEC.md) §3–§4: QR sai namespace dù code tồn tại, tự quét xe mình, block, mã đổi/thu hồi/hết hạn giữa preview/hash/send, lịch sử không cấp lại quyền, pending trùng và storage bị chặn. Thu hồi mã không tự thu hồi hợp đồng/chuyến đang có. Các kiểm server tương ứng còn NOT_RUN.

> **ACCOUNT-VEH00 (12/11/2026) — DESIGN CANDIDATE, NOT IMPLEMENTED.** [Ứng viên ACCOUNT-VEH00](web/ACCOUNT_VEHICLE_RELATIONSHIP_DESIGN.md) §4–§8 bổ sung tranh chấp biển số, tự duyệt, thu hồi/cooldown 24h, thay phiên bản hợp đồng, hết hạn giữa capture/start, portrait trong giấy tờ và file mồ côi. Các policy OPEN chưa được áp thành hành vi sản phẩm; thu hồi không tự ngắt động cơ hoặc kết luận đã trả xe.

> MAP-H01 (30/10/2026): key trống không gọi HERE; copyright metadata lỗi/hỏng chặn tile; supplier labels được escape; pan tắt follow, recenter dùng fix mới nhất; đổi style không mất marker/trail; tile lỗi/retry và reduced motion kiểm riêng theo `docs/maps/HERE_MAP_INTEGRATION.md`.

> Step D0.2. Mở rộng từ `docs/06_NEXT_STEP_D0_2_INPUT.md` §7. Mỗi case ghi rõ hành vi kỳ vọng để `TEST_STRATEGY.md` và `ACCEPTANCE_CRITERIA.md` có thể trace. Case nào chưa có hành vi kỳ vọng rõ ràng được đánh dấu **[OPEN]** — cần chốt ở D0.3.

## 1. Permission & Consent

| Case | Hành vi kỳ vọng |
|---|---|
| Người dùng từ chối quyền vị trí | Không thể bắt đầu chuyến đi; hiển thị màn hình giải thích + nút mở lại cài đặt quyền |
| Người dùng từ chối quyền vị trí nền/always (iOS) | Vẫn cho tracking foreground; hiển thị cảnh báo rõ về giới hạn khi app xuống nền |
| App xin quyền vị trí nền/always ngay lần đầu mở app, trước khi người dùng hiểu vì sao cần | Không làm — luồng xin quyền phải 2 bước: "While Using" trước, chỉ nâng cấp "Always" khi người dùng thực sự bắt đầu chuyến đi, kèm giải thích rõ (R-16, tránh rủi ro bị App Store/Play Store từ chối) |
| Người dùng thu hồi quyền vị trí giữa chuyến đi | **[OPEN]** — cần chốt: dừng trip ngay hay cảnh báo trước rồi mới dừng |

## 2. Vehicle & Trip State

| Case | Hành vi kỳ vọng |
|---|---|
| Người dùng bắt đầu chuyến đi khi chưa có xe active | Bị chặn, yêu cầu chọn xe trước (AC-VEHICLE-02) |
| Người dùng đổi phương tiện đang hoạt động giữa chuyến đi | **[OPEN]** — MVP có cho đổi xe giữa chuyến hay bắt buộc kết thúc chuyến trước? Đề xuất: không cho đổi giữa chuyến ở MVP, chỉ đổi được lúc idle |
| Người dùng mở hai phiên (hai thiết bị) cùng một tài khoản và cùng bắt đầu chuyến đi | **[OPEN]** — cần quyết định: chặn phiên thứ hai, hay cho phép và coi là hai trip độc lập |

## 2.1. Vehicle Authorization & Biometric (mới — theo quyết định D0.6)

| Case | Hành vi kỳ vọng |
|---|---|
| Chủ xe thu hồi uỷ quyền TRONG LÚC borrower đang có chuyến đi active | **[OPEN]** — MVP có dừng chuyến đi đang chạy ngay không, hay chỉ chặn chuyến đi *tiếp theo*? Đề xuất: không ngắt chuyến đang chạy đột ngột (rủi ro an toàn khi đang lái) — chỉ chặn `POST /api/trips/start` lần sau; cần chủ xe xác nhận hiểu rõ điều này khi thu hồi |
| Uỷ quyền hết hạn (`expires_at` đã qua) TRONG LÚC borrower đang có chuyến đi active | **[OPEN]** — tương tự trên: đề xuất không ngắt chuyến đang chạy, chỉ chặn chuyến tiếp theo |
| Xác thực khuôn mặt thất bại nhiều lần liên tiếp | Chặn thử lại theo giới hạn (AC-BIOMETRIC-03); **[OPEN]** — số lần cụ thể và có khoá tạm thời/yêu cầu hỗ trợ sau khi vượt giới hạn hay không, cần chốt ở D0.4 |
| Người dùng xác thực thành công nhưng trì hoãn rất lâu mới bấm "Bắt đầu chuyến đi" | Server từ chối nếu `verification_id` đã quá cũ so với ngưỡng thời gian cho phép (xem `API_REQUIREMENTS.md` §9); người dùng phải xác thực lại |
| Chủ xe cấp uỷ quyền cho chính bản thân mình (tự uỷ quyền) | **[OPEN]** — nên chặn ở validation (không cần thiết vì FR-AUTHZ-05 đã cho chủ xe toàn quyền), tránh dữ liệu vô nghĩa trong `vehicle_authorizations` |
| Hai uỷ quyền cùng xe, cùng khoảng thời gian, cho hai borrower khác nhau | Bị chặn ở tầng tạo uỷ quyền (AC-AUTHZ liên quan) — xem ràng buộc ở `DATA_REQUIREMENTS.md` §2.3a |
| Dịch vụ xác thực khuôn mặt bên thứ ba bị lỗi/timeout | **[OPEN]** — cần fallback rõ ràng: chặn hoàn toàn bắt đầu chuyến đi, hay cho phép fallback thủ công (vd. xác minh qua kênh khác)? Đề xuất mặc định chặn ở MVP, không làm fallback phức tạp |

## 3. Network & Realtime

| Case | Hành vi kỳ vọng |
|---|---|
| Mobile mất mạng giữa chuyến đi | Không crash; chuyển sang lưu local queue (AC-SYNC-01) |
| Mobile app bị đưa xuống nền hoặc khoá màn hình khi đang active trip | Tracking tiếp tục theo quyền đã cấp; không mất trạng thái chuyến đi ngay lập tức (AC-BGLOC-02) |
| Mobile reconnect với local queue lớn (>500 events) | Queue được chia thành nhiều chunk, gửi tuần tự (AC-SYNC-04) |
| Nhiều thiết bị cùng mất sóng trong cùng khu vực rồi có mạng lại đồng thời | Mỗi thiết bị reconnect với delay khác nhau nhờ jitter, tránh thundering herd (AC-REALTIME-04) |
| WebSocket bị ngắt kết nối bất ngờ | Mobile chuyển trạng thái "disconnected", chuyển sang lưu queue (AC-REALTIME-03) |
| GPS payload không hợp lệ (toạ độ ngoài phạm vi, thiếu field) | Server từ chối, không lưu, không broadcast (AC-REALTIME-02) |
| GPS event gửi quá dày (spam) | Bị rate limit ở cả client và server (NFR-PERF-01) |

## 4. Offline Sync

| Case | Hành vi kỳ vọng |
|---|---|
| Cùng một `client_event_id` được gửi lại nhiều lần | Không tạo bản ghi trùng; tính vào `duplicate_count` (AC-SYNC-03) |
| Batch sync thất bại một phần (một số event lỗi, một số hợp lệ) | Server xử lý phần hợp lệ, trả rõ danh sách event lỗi kèm `error_code` (AC-SYNC-05) |
| Response partial success không rõ ràng | Không được chấp nhận — bắt buộc theo đúng format ở TDR-005, tránh client phải đoán |
| Local queue vượt quá dung lượng lưu trữ cho phép trên thiết bị | **[OPEN]** — cần chốt chính sách: xoá event cũ nhất trước (FIFO) hay chặn tracking mới |

## 5. Device Condition (AR Lite)

| Case | Hành vi kỳ vọng |
|---|---|
| Thiết bị quá nóng (thermal state cao) | Chuyển sang fallback: chỉ hiển thị cảnh báo trên bản đồ, tắt camera/AR (AC-AR-01) |
| Ánh sáng quá yếu (ban đêm/trời mưa) khiến AR không đáng tin cậy | Chuyển sang fallback tương tự thermal (AC-AR-01) |
| Pin yếu | **[OPEN]** — cần chốt ngưỡng % pin để tự tắt AR/camera phòng ngừa |
| Camera không khả dụng (bị chiếm bởi app khác, lỗi phần cứng) | App không crash, chuyển fallback bản đồ (FR-AR-04) |

> **R&D note (08/2026):** các edge case của AR Terrain Thesis Prototype (mất tracking ARKit giữa phiên quét, thiết bị không có LiDAR Scene Reconstruction, RTK FLOAT thay vì FIX, RMSE 3D vượt ngưỡng...) là edge case của một prototype nghiên cứu độc lập, không phải của tính năng AR Lite trong MVP ở bảng trên — xem `docs/research/AR_TERRAIN_THESIS_BASELINE.md` §4, §8, §13.

## 6. Vehicle Mismatch Detection

| Case | Hành vi kỳ vọng |
|---|---|
| Tốc độ vượt ngưỡng chỉ trong thời gian ngắn (vd. vài giây, do xuống dốc) | Không tạo cảnh báo — chỉ kích hoạt khi vượt ngưỡng liên tục "đủ dài" (AC-MISMATCH-01); ngưỡng thời gian chính xác **[OPEN]**, cần chốt ở D0.3 |
| Người dùng nhận cảnh báo Vehicle Mismatch trong lúc đang lái ở tốc độ cao | Cảnh báo hiển thị dạng driver-friendly overlay, không yêu cầu thao tác phức tạp (AC-WARNUI-01) |
| Người dùng báo cáo sai vật cản/địa hình (false positive) | Ngoài phạm vi MVP theo mô tả hiện tại — xử lý qua Crowdsourced Trust Verification ở Post-MVP |

## 7. Data & Storage

| Case | Hành vi kỳ vọng |
|---|---|
| Bảng raw GPS events phát triển quá nhanh | Cần partitioning theo thời gian + TTL cleanup job 30 ngày (AC-RETENTION-01) |
| Event offline được gửi lại sau khi tombstone dedup hết hạn (RET-0) | Cửa sổ nhận P-ADM từ chối bản phát lại cùng payload; không tạo raw mới (AC-RETENTION-02; `docs/retention/RAW_GPS_RETENTION_SPEC.md` §3) |
| Writer bị chờ qua mốc expiry tombstone (RET-0) | Điểm nhận dùng `clock_timestamp()` sau unique check; kiểm theo `now()` cũ không được dùng (AC-RETENTION-02) |
| Mất kết nối trong lúc COMMIT (RET-0) | Kết quả không xác định; client gửi lại cùng `client_event_id`, dedup chống trùng. Không coi client timeout là đã rollback |
| Đồng hồ client lệch hoặc `event_timestamp` ở tương lai (RET-0) | Chỉ nhận trong `[c_adm − W, now + F]`; W/F **[OPEN]** (D-11b) |
| Partition tháng hiện tại có dòng quá hạn (RET-0) | K1 vẫn xoá theo dòng; K2 không được DETACH/DROP partition đó (AC-RETENTION-04) |
| K2 bị khoá kéo dài (RET-0) | `lock_timeout`, retry ≤ N, fallback K1 trong cùng lượt; lượt không xoá hết thì không successful |
| Phép đo tuổi trễ sau COMMIT hoặc lấy mẫu lâu (RET-0) | Chỉ cận trên vượt TTL → bất định đo lường (không phải breach đã xác nhận), vẫn chặn công bố (AC-RETENTION-05) |
| Tile provider (Protomaps/Mapbox Free Tier) vượt quota | **[OPEN]** — cần chốt phương án dự phòng (fallback provider hoặc giới hạn tính năng bản đồ) trước khi chọn final ở D0.3 |
| Developer Mode vô tình bị bật trên bản production | Phải được ngăn bằng build flag/env, không expose qua UI thường (AC-DEVMODE-03) |

## 8. Terminology & Compliance

| Case | Hành vi kỳ vọng |
|---|---|
| Nội dung cảnh báo/UI vô tình dùng từ bị cấm ("gian lận", "phạt nguội", "NovaPay") | Phải được bắt ở review nội dung trước khi release — xem Terminology Rules trong `PRD.md`/`SRS.md` |

## 9. Web Account & Responsive (bổ sung `WEB-00`, review độc lập PASS; Review Manager phê duyệt 2026-10-10; chờ PR checks và merge tài liệu)

> Bổ sung 10/2026 sau Baseline v1.0; sửa sau review độc lập vòng 1 (`docs/REVIEW_NOTES.md` §36). Hành vi kỳ vọng dưới đây là đặc tả cho `WEB-01`…`WEB-13`, chưa triển khai. Hiện trạng có nguồn và ma trận kiểm thử: `docs/web/WEB_ACCOUNT_RWD_SPEC.md`.

| Case | Hành vi kỳ vọng |
|---|---|
| `/me` lỗi mạng hoặc `500` khi mở route bảo vệ | Trạng thái lỗi có thử lại, giữ token, không kẹt màn hình chờ (AC-WEBSESSION-02). Hiện trạng: suy luận tĩnh cho thấy có thể kẹt — chưa tái hiện runtime |
| `/me` trả `403` hoặc `429` | Trạng thái lỗi với thông báo riêng, giữ token, không hiển thị như sai mật khẩu, không tự retry dồn dập (AC-WEBSESSION-02) |
| `/me` treo quá 15 giây | Huỷ request, sang trạng thái lỗi có thử lại (AC-WEBSESSION-03); timeout không áp cho API khác |
| Response `/me` về muộn sau khi đã retry, timeout, logout hoặc sau khi rời trang | Bị bỏ qua ở mọi tầng (service/storage, context, component): không ghi/xoá token, không đổi user, không điều hướng (AC-WEBSESSION-03, AC-WEBSESSION-09) |
| Trên `/login` còn token cũ của A, `/me` của A đang chờ thì người dùng đăng nhập B; sau đó A trả `401` hoặc `200` | Token, user và route của B giữ nguyên; `401` của A không xoá token B; `200` của A không đặt user A, không điều hướng (AC-WEBSESSION-08) |
| Người dùng bấm "Đăng nhập lại" khi đang lỗi phiên, dù token thực ra còn hợp lệ hoặc mạng vừa phục hồi | Xoá token và user cục bộ, vô hiệu hoá kiểm tra đang chờ, về `/login` với form dùng được, không tự quay về dashboard; Browser Back không hiện nội dung cũ; không revoke server, không ảnh hưởng chuyến mobile (AC-WEBSESSION-07) |
| Người dùng bấm "Thử lại" liên tục | Chỉ một lần thử còn hiệu lực, có trạng thái đang thử (AC-WEBSESSION-04) |
| Đăng xuất rồi đăng nhập tài khoản khác, hoặc bấm Back sau khi đăng xuất | Không hiển thị dữ liệu tài khoản trước; route bảo vệ vẫn qua auth guard (AC-WEBSESSION-06, AC-WEBPROFILE-04) |
| Người dùng nghĩ đăng xuất web sẽ dừng theo dõi vị trí trên điện thoại | Nội dung quyền riêng tư/trợ giúp nói rõ: dừng bằng kết thúc chuyến trên mobile; đăng xuất web không dừng chuyến (AC-WEBPRIVACY-04) |
| Người dùng thu hồi quyền vị trí giữa chuyến (đã **[OPEN]** ở §1) | Trang web không quyết định thay; không có công tắc thu hồi từ xa. Vẫn **[OPEN]** |
| Nội dung quyền riêng tư muốn ghi "GPS tự xoá sau 30 ngày" khi cleanup chưa có bằng chứng | Bị chặn ở Privacy Content Gate (AC-WEBPRIVACY-02); FR-RETENTION-02 giữ nguyên |
| Chính sách lưu dữ liệu của nhà cung cấp sinh trắc chưa được xác nhận | **[OPEN]** — trang chỉ mô tả giới hạn tại NovaWay, không hứa thay nhà cung cấp (AC-WEBPRIVACY-05) |
| Chưa có kênh liên hệ hỗ trợ được xác nhận | **[OPEN]** — trợ giúp chỉ có hướng dẫn tự xử lý và điều hướng, không form/ticket giả (AC-WEBHELP-04) |
| Trợ giúp nhắc tới `/offline-sync` | Không mô tả là chức năng web đầy đủ khi route còn placeholder (FR-WEBHELP-02) |
| Bản đồ không có vị trí | Trợ giúp không khẳng định chắc chắn là không có chuyến — hiện trang gộp "không có chuyến" với "chưa nhận vị trí" |
| Email rất dài | Đọc được toàn bộ bằng reflow ở 320 CSS px/text 200% (AC-WEBPROFILE-02) |
| Storage bị chặn khi **đọc** lúc khởi tạo | Không có giá trị hợp lệ → "Theo hệ thống", thông báo, không crash, không đụng token (AC-WEBSETTINGS-04) |
| Người dùng đã chọn "Giảm chuyển động" nhưng **ghi** thất bại (hết quota/bị chặn) | Giữ và áp dụng lựa chọn trong phiên trang đang mở, không bật lại animation, thông báo không lưu được (AC-WEBSETTINGS-07) |
| Giá trị preference đã lưu hỏng, enum lạ hoặc `version` không hỗ trợ | "Theo hệ thống", thông báo, lần lưu hợp lệ kế tiếp ghi đè (AC-WEBSETTINGS-08) |
| Hai tài khoản dùng chung một trình duyệt | App chỉ áp dụng preference của tài khoản đang đăng nhập (AC-WEBSETTINGS-03). Namespace theo `user.id`, dù raw hay băm, **không** phải ranh giới quyền truy cập: ai dùng chung browser profile đều đọc được storage cùng origin. Vì vậy chỉ lưu giá trị không nhạy cảm; lựa chọn và định danh dùng làm key còn lại sau logout trên máy dùng chung |
| OS đã bật giảm chuyển động | Mọi lựa chọn trong app đều giữ chuyển động không thiết yếu ở mức giảm (AC-WEBSETTINGS-02) |
| OS bật/tắt giảm chuyển động khi form đăng nhập hoặc trang đã xác thực đang mở | Theo ngay: không có hover/tap/entrance chuyển động mới, animation không thiết yếu đang chạy dừng hoặc tới trạng thái cuối; nội dung đã nhập và focus giữ nguyên; entrance đã xong không chạy lại (WEB-D13) |
| Truy cập `localStorage` bị chặn ngay ở getter (SecurityError) | Như "Storage bị chặn khi đọc" (AC-WEBSETTINGS-04); token trong `sessionStorage` không bị ảnh hưởng |
| Đọc storage luôn lỗi nhưng ghi thành công | Lựa chọn áp dụng; thông báo lỗi đọc cũ bị xoá sau khi lưu thành công (WEB-D13) |
| Lưu thất bại khi đã có lựa chọn bền trước đó | Lựa chọn mới áp dụng tới khi tải lại; sau khi tải lại đọc lại đúng lựa chọn bền cũ (WEB-D13) |
| Bản ghi preference có trường thừa | Giá trị hỏng (ca c) → "Theo hệ thống", thông báo; đọc không sửa/xoá (WEB-D12) |
| Mở thẳng Dashboard/Help/Profile khi preference đọc lỗi hoặc hỏng | Thông báo hiện ngay trên route đó trong một vùng trạng thái dùng chung, không trùng lặp khi sang Settings, không chuyển focus (WEB-D13) |
| Hai tab cùng tài khoản, một tab đổi lựa chọn | Tab kia không tự đổi; chỉ khi tải lại mới đọc lại giá trị bền (không đồng bộ đa tab) |
| Logout rồi tài khoản khác đăng nhập cùng tab | Tài khoản sau không nhận lựa chọn, kết quả lưu hay thông báo của tài khoản trước (WEB-D13) |
| Resize qua 1024 CSS px khi drawer đang mở, hoặc xoay màn hình khi đang nhập form | Không mất form/route, không kẹt scroll lock/backdrop, không nhân đôi tab stop (AC-RWD-03) |
| Chỉ có emulator, chưa có Safari iPhone/Android Chrome thật | Ghi NOT_RUN riêng cho từng thiết bị ở gate công bố hỗ trợ; không tính PASS; **không** chặn gate merge Windows của step; chặn việc tuyên bố hỗ trợ thiết bị đó (NFR-RWD-06, AC-RWD-11, spec §4.7) |

**MAP-H01 refinement (01/11/2026):** after the map is visible, a poll returning no active trip removes vehicle/speed but keeps browsing. Failed tile retry must preserve the prior rendered raster and overlays without page errors. Do not use MapLibre 5.24 raster refresh on a previously failed tile: the diagnostic produced an undefined texture error. Keep a candidate above the prior source until success; repeated failures stay bounded to two sources. Missing/expired copyright still blocks authorization for new tiles. Explicit personal lookup may time out in one browser while Chrome succeeds; display the browser-reported accuracy, never substitute QA coordinates.

**TRIP-W01 (01/11/2026, yêu cầu mới của chủ dự án):** UI chuẩn bị chuyến, định vị một lần tự động và lịch bản đồ 06:00/17:30 được đặc tả trước code tại `docs/web/WEB_TRIP_ENTRY_SPEC.md`. AC-ENTRY-01…07. Thay hướng observer-only ở mức entry/preflight; chưa cho phép start thật khi thiếu enrollment/face matching. Không đổi API/schema, không lưu ảnh mặt và không gọi dịch vụ trả phí. Liveness/mock không được tính là nhận diện đúng tài xế. Chính sách ignition/end còn PROPOSED, không suy app close thành tắt máy.


TRIP-LIFE00 (02/11/2026, yêu cầu chủ dự án tiếp tục hoàn thiện chuyến): web được kết thúc một chuyến đang có qua contract hiện hành, xác nhận và đối chiếu kết quả chưa rõ; phân biệt active chưa GPS / lookup lỗi / không có chuyến. Đặc tả trước code tại `docs/web/WEB_TRIP_END_SPEC.md` AC-END-01…08, thay giới hạn observer-only cho thao tác end. Không mở khoá start/nhận diện hay giả tín hiệu tắt máy; không đổi API/schema.


**ID-B01 — owner policy, 2026-11-02:** persistent encrypted derived driver reference, fixed30-day expiry and early deletion are explicitly selected by the owner. `docs/web/DRIVER_FACE_PROFILE_SPEC.md` is the authoritative schema/API/lifecycle and AC-PROFILE-01…07. This narrowly supersedes result-only/all-binary wording for encrypted derived references only; raw face image/video persistence remains prohibited. Enrollment is account-bound self-enrollment, not trusted initial identity vetting; matching/start is a separate dependency. Local presentation only, no paid fallback; backup/WAL erasure and production anti-spoof certification remain OPEN.


GPS-W01 (owner request2026-11-02, hardware deferred): foreground continuous device position/speed/trail with explicit local-only start/stop is specified before code in `docs/web/LIVE_DEVICE_GPS_SPEC.md`, AC-GPSW-01…06. Separate from server trip GPS and verification; no GPS upload/schema/API change or ignition/terrain certification.

ID-B02 (2026-11-02, owner-requested local software completion): docs/web/LOCAL_DRIVER_TRIP_START_SPEC.md AC-LOCALSTART-01…06 specifies atomic local matching/start before code, not production anti-spoof approval. Existing encrypted profile lock/expiry, no raw storage or paid fallback; owners only pending separate borrower track. No reusable matching proof. Partial unique index uniq_trips_active_per_vehicle, request UUID equals trip id; API/errors and idempotence are defined there. Hardware, physical GPS, terrain and independent/device gates remain separate.

TRIP-W02 (2026-11-02): docs/web/WEB_DRIVER_TRIP_START_SPEC.md AC-WSTART-01…06 defines real-profile/active-vehicle/fresh-fix/consent gates, explicit RAM-only camera, atomic local start and exact uncertain-result reconciliation before code. Active ACK alone triggers greeting. No mock/AWS fallback, GPS upload, new schema or production anti-spoof claim.

AUTH-W01 (owner request2026-11-03): docs/web/ACCOUNT_PASSWORD_SPEC.md AC-ACCOUNT-01…07 defines registration UI and authenticated POST /auth/password (current_password/new_password,204/no-store), atomic hash/version replacement, users.auth_version INTEGER default0/check>=0, versioned HTTP/WS authentication and single-process realtime revocation before code. Existing JWT missing ver is accepted only at account version0. No private face/account in shared QA; owner enters/confirms passwords; private local environment is a separate next step. Password change does not end trips or delete face references.

ENV-OWNER01 (2026-11-03): docs/web/PRIVATE_LOCAL_OWNER_SPEC.md AC-OWNERENV-01…07 specifies a separate free loopback Docker/DB/API workspace with DPAPI-protected random secrets and no account/face seed. Operational marker schema is novaway_local_control.workspace_marker(id UUID primary key,purpose TEXT,created_at TIMESTAMPTZ default now()), admin-only. BIND_HOST defaults0.0.0.0; private runtime uses127.0.0.1. REQUIRE_LOCAL_DRIVER_MATCH defaultsfalse; private=true disables legacy provider/start paths with DRIVER_MATCH_REQUIRED before paid/mock calls or writes. Existing500-attempt HERE ledger unchanged, no public/LAN exposure or cloud/billing change. Owner enters their password; no real identity/terrain/device certification.

GPS-W02 (2026-11-03): docs/web/TRIP_GPS_PUBLISHING_SPEC.md AC-GPSPUB-01…06 specifies foreground real device GPS to existing location:update after exact active-trip confirmation and sharing consent. Fresh known-speed samples only, volatile/no offline replay, stop on hidden/end/session/lifetime boundaries. Local presentation scope; raw retention/privacy/physical device/terrain gates remain OPEN. No schema/API change.

ID-B01Q (2026-11-03): docs/web/DRIVER_CAPTURE_GUIDANCE_SPEC.md specifies fixed actionable quality messages under existing400 DRIVER_CAPTURE_INVALID. No field/status/schema or threshold change; worker reason tokens are allowlisted and contain no biometric measurements/raw data. Actual owner rejection is not identity/anti-spoof evidence.
SAF-AHEAD01 mẫu: [quy tắc](web/ROAD_SAFETY_SAMPLE_CONTRACT.md#quy-tắc-mẫu-chốt-trước-code) cho1.001/1.000m, vào giữa vùng, biển sát/đã qua, đường cong/ngược/bên cạnh/khác tầng, GPS cũ/xấu, hết hạn, source fixture/live và giới hạn xung đột/hết phạm vi.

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
