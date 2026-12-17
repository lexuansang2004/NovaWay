# VEH-ACCESS — kiểm chứng triển khai local

2026-11-14. Author Codex; chưa là review độc lập hoặc release production. Phạm vi/contract: [VEHICLE_ACCESS_IMPLEMENTATION_SPEC](VEHICLE_ACCESS_IMPLEMENTATION_SPEC.md). Prototype66 nhóm cũ không cộng vào số kiểm sản phẩm dưới đây.

## 1. Những gì đã nối thật

- Connections/QR tài khoản/tên công khai/exact email/discoverability, lời mời hai chiều và chặn/gỡ chặn qua PostgreSQL và JWT.
- Chủ chọn xe và gửi mời; QR xe; mã hoặc link fragment cùng origin. Registry lưu hash, receipt gắn user/xe/chủ; kiểm expiry/revoke/rotation ở server, không danh mục xe công khai.
- Đề nghị, snapshot/phiên bản, tài liệu đã che, hai chữ ký riêng với reauth, hàng chờ và phân công reviewer độc lập. Không role switch hoặc dữ liệu thỏa thuận trong localStorage.
- Grant sau duyệt, overlap/selection theo account, người chỉ có xe được mượn vẫn đăng ký mẫu riêng và bắt đầu chuyến qua đối chiếu cũ. Kiểm quyền cả trước và sau capture trong transaction; không bỏ qua bằng legacy mock/start/grant.
- Thông báo kết thúc, xác nhận trả riêng, bất đồng, mượn revoke có lý do và cooldown24h; không tự cắt chuyến/động cơ. Logical expiry và cleanup hồ sơ; 3 năm lịch UTC cho mượn/thuê sau đóng/trả xe theo policy sản phẩm.

## 2. Kết quả và provenance

| Lớp | Actual | Phạm vi thực sự |
|---|---|---|
| Root lint/test/build | exit0; web286/backend306 | Có hai warning Fast Refresh và chunk-size đã có; bundle tăng do module mới |
| PostgreSQL + compiled Nest HTTP | 41/41 nhóm | Migrations/crypto/JWT/ACL/registry, version/sign/review/overlap/concurrency/cooldown, TTL/purge, lựa chọn xe và start. DB QA mới có marker/manifest trên loopback5433 |
| Document worker | Thực chạy trong suite DB | Python/OpenCV pinned, ảnh tổng hợp không người, file sai; không dùng hợp đồng/giấy tờ thật |
| Face boundary trong suite start | Stub có ghi rõ | Chỉ FaceExtractor trả descriptor tổng hợp; auth/DB/reference crypto/matching/transaction thật. Không là chứng minh nhận diện người thật hoặc chống giả ảnh |
| Trình duyệt + API thật | 10/10 | Chrome headless, chủ tạo QR thực và decoder đọc ma trận, borrower request, lịch hơn1tháng, tài liệu che, ký hai bên, independent review rồi xe mới xuất hiện/được chọn, reflow320/390/768/1280, CSS32px, link cùng tài liệu dưới StrictMode |
| Connections/invite/lifecycle | 5/5 | UI kết bạn/chấp nhận/reload, cả Mời mượn/Mời thuê chọn friend thật, preflight/hủy, stream đến muộn sau đóng bị stop và Escape trả focus. Stream là transport tổng hợp, không camera vật lý |
| Hồi quy Chrome | 119/119, retries0, workers2 | Sáu spec profile/account/driver/responsive-navigation/session fixture và hook. Feature cũ tắt có chủ đích, không tính thay cho UI mới bật |
| Computer Use native Chrome | Kiểm thủ công subset | Cửa sổ QA riêng đã đăng nhập tổng hợp bằng test bootstrap API. Thao tác bubble mã xe, chặn mã tài khoản sai namespace, đóng, chuyển tab hồ sơ hiệu lực. Không gọi đây là full flow native hoặc login/camera thật |
| Runtime tài khoản riêng | Additive schema PASS | Marker/allowlist3migration, transaction all, fingerprint users/vehicles/face/profile/trips trước/sau giống nhau. Khóa DPAPI access mới riêng; khóa/JWT/face/profile cũ giữ nguyên |

Raw manifests/results/ảnh tổng hợp nằm ngoài Git dưới thư mục bằng chứng vehicle-access-integration-20261114. Các DB QA của từng lượt giữ để review, không dùng database riêng5434/dev làm fixture. Chưa push/PR/merge. Không có request ngoài trong suite UI10 nhóm; không phát sinh HERE hoặc cloud từ các ca đó. Runtime HERE giữ ledger/cap500, không reset hoặc tăng giới hạn.

## 3. Lượt lỗi và sửa

- SQL integration các lượt agreements đầu tìm ra TypeORM UPDATE RETURNING trả [rows,count]. Sửa reply/revoke/claim và nâng assertion nội dung response; giữ lịch sử §101/102, đính chính ở §103.
- Browser lượt1:9 nhóm đạt,1 nhóm link cùng document fail. Entry effect chỉ mount nên bỏ sót fragment mới; sửa theo location của router, strip token trước request. Sau sửa10/10. Bốn SecurityError đầu của harness do initScript truy cập sessionStorage ở about:blank; giới hạn bootstrap đúng origin, không sửa sản phẩm để che lỗi harness.
- Supplemental lượt đầu locator status khớp cả status chuyển động có sẵn; scope assertion đúng thông báo. Lượt kế4 nhóm đạt, Escape focus fail thật vì dialog điều khiển không có Radix Trigger; lưu opener và trả focus khi đóng. Lượt retry tiếp không tới ca focus do fixture cũ đã kết bạn; fixture setup chỉ reset đúng cặp QA rồi chạy lại5/5. Không tính các lượt fail thành PASS.
- UI nguồn giới thiệu lỗi hoặc worker không sẵn không thay bằng mock. Nếu tạo proposal xong rồi upload lỗi, mở đúng proposal và báo thiếu tài liệu, không tự tạo trùng hoặc tự ký.

## 4. Giới hạn còn mở

Chỉ triển khai local, production flag bị chặn. Reviewer thực phải là tài khoản riêng được quản trị cấu hình; runtime owner mặc định không có allowlist reviewer, không tự gán cho chủ xe. Phone lookup chưa có nguồn xác minh, dùng email/account QR. Duyệt nội bộ không chứng minh căn cước/chủ xe qua nguồn chính thức. Chữ ký typed xác nhận không là chứng thư chữ ký số; không payment API.

Chỉ bản PNG/JPEG đã che, tối đa512KiB/ảnh và4ảnh/version, không PDF/video hoặc full original. Detector là lớp giảm rủi ro, không chứng nhận phát hiện mọi chân dung; tập dữ liệu/giấy tờ người thật chưa chạy. Camera QR vật lý, mobile thật, HTTPS/cross-device share, screen reader và thời gian lưu/backup3năm thực tế NOT_RUN. Không đổi retention GPS/face, Privacy Content Gate, RET-3 hoặc device gate còn mở của dự án. Không coi mô phỏng expiry SQL là đã vận hành3năm.

## 5. VEH-APP02 — nút điều hướng bị khuất

Native Chrome 110% tìm thấy bước chọn đối tác cuộn cả hàng Quay lại/Tiếp tục. Regression geometry trên nguồn trước sửa FAIL đúng tại 1396×660. AccessDialog có footer riêng ngoài vùng nội dung cuộn; wizard chuyển cả điều hướng và lỗi validation vào footer. Không đổi API/quyền/tài liệu hoặc chữ ký.

Sau sửa, 16/16 ca Chrome đạt: lời mời và yêu cầu, mượn và thuê, bốn viewport 1396×660 / 1280×550 / 390×664 / 844×390. Các nút phải nằm trong viewport và không bị ancestor che ở bốn điểm thử, không dùng scrollIntoView để che lỗi. Kiểm preflight, Đối tác, Thời gian, thiếu đối tác, Escape/focus; chưa đi hết nội dung Tài liệu/Kiểm tra trong suite geometry. Fixture API tổng hợp, không ký hoặc tạo thỏa thuận. Một lượt đầu thiếu Chromium bundled; chuyển sang Chrome đã cài. Lượt sau sửa đầu fail do harness giả định StrictMode chỉ resolve một lần; giữ các request resolve hợp lệ và vẫn cấm mọi mutation thỏa thuận. Không gọi các lỗi harness là lỗi sản phẩm.

Root lint/test/build exit0, web286/backend306; warning Fast Refresh/chunk-size có sẵn. Build local với access flag và proxy HERE đã nạp lên5173, giữ backup bundle trước, gateway/cap không restart hoặc reset; used321/limit500 trước/sau. Native kiểm sau nạp chưa khép kín: công cụ tự chặn Reload do URL confidence; lượt tiếp có thao tác người dùng xen vào. Không dùng 16 fixture thay xác nhận native sau sửa. Artifact geometry nằm ngoài Git trong vehicle-access-dialog-20261114.

Lượt tiếp tục 14/11 đã khép kiểm native sau sửa: Chrome của chủ dự án110%, preflight cả Mời mượn/Mời thuê, hàng nút luôn hiện ở Đối tác/Thời gian, thiếu đối tác báo ngay trong footer, chọn bạn thật từ danh bạ sau restart. Dropdown HTML mở cửa sổ Chrome Legacy nên input click bị từ chối; quan sát lại rồi dùng Down/Return chọn đúng, không thay implementation để né giới hạn tool. Không gửi bản nháp hoặc ký thêm từ hai wizard này.

## 6. Hai tài khoản thật theo chỉ định và VEH-API02

Chủ dự án chỉ định tài khoản đang mở trong Chrome và tài khoản phụ do họ tạo; sau đó đính chính đuôi email của tài khoản phụ. Chỉ một lần login cho email sai trả401, không đoán mật khẩu hoặc đổi mật khẩu. Phiên chủ xe dùng native Chrome, phiên phụ dùng JWT riêng qua HTTP local. Mật khẩu/token chỉ trong RAM, không source/manifest/report. Không dùng giấy tờ thật, không camera hoặc mẫu mặt cho nghiệp vụ thử. Tài liệu tổng hợp chỉ có QA TEST ONLY, terms nói rõ không bàn giao/cấp quyền thực tế. Không sao chép database riêng sang fixture.

Đã kiểm kết bạn recipient-only và lưu qua restart; lời mời đảo chiều/trùng bị chặn; kết bạn hoặc receipt không cấp quyền xe. Chủ tạo giới thiệu qua UI, phụ resolve được đúng xe/owner với preview che, namespace sai bị từ chối, không được list/rotate mã chủ. Request mượn/thuê dùng receipt gắn đúng người; creator/recipient khác nhau. Kiểm tài liệu qua worker thật, reauth sai, ký riêng bản QA, stale version/hash, sửa sinh version mới/chữ ký hiện tại reset/evidence được giữ dưới ID mới, tài liệu có JWT/no-store/nosniff, ngày tương lai hơn1tháng và chặn ngày quá khứ/trả trước bắt đầu. Chủ từ chối trên Chrome; stale command không sửa version mới. Phụ rút yêu cầu thuê, hồ sơ đóng chỉ đọc, không tự reviewer hoặc chọn xe.

Run đầu có37 kiểm đạt và2 assertion phát hiện cùng một lỗi response: lần withdraw đầu status mới nhưng closed_at/retain_until vẫn null; GET/retry đã có đúng dữ liệu DB. Không phải mất dữ liệu. Năm giả định harness khác được đính chính theo controller/source và giữ lịch sử: resolve200, namespace404, selection400 NO_ACTIVE_VEHICLE, reviewer404, edit giữ bản tài liệu đã xử lý thay vì xóa. Không tính các giả định sai đó thành bug sản phẩm hoặc âm thầm đổi kết quả cũ.

Sửa dismiss/review-reject đọc row từ UPDATE RETURNING trong cùng transaction, xử lý đúng shape TypeORM [rows,count]. Thêm3 nhóm PostgreSQL + compiled Nest HTTP: withdraw đầu/retry, recipient reject đầu/retry và reviewer reject; response phải khớp GET lẫn DB. Trước sửa FAIL đúng vì timestamp còn null; sau sửa toàn suite44/44 PASS, DB QA mới có marker/manifest, giữ để review. Journey chỉ stub FaceExtractor với descriptor tổng hợp; không coi là nhận diện người thật. Root lint/test/build exit0 web286/backend306; cảnh báo Fast Refresh/chunk-size có sẵn.

Sau pause, khởi động API local bằng khóa cũ và compiled fix đã kiểm; không migration/reset.6 smoke HTTP thật trên tài khoản phụ PASS: response đầu đủ timestamps, GET/retry khớp,3 năm lịch, friendship qua restart, history đủ3 bản thử/zero pending hoặc active, không quyền xe mới. Smoke dùng receipt đã thuộc tài khoản phụ, đọc metadata bằng helper SQL read-only có marker; không sửa authority qua SQL. Chrome chủ xe xác nhận Lịch sử3 và không còn đề nghị chờ/quyền mới. Ba bản kiểm thử được giữ trong lịch sử, không xóa.

Fingerprint cả9 bảng cũ users/vehicles/driver_face_profiles/account_profiles/trips/raw_gps_events/vehicle_authorizations/biometric_verifications/trip_logs và2 file khóa DPAPI khớp trước/sau. Chỉ ghi digest/count, không export nội dung riêng. HERE ledger khi tiếp tục đã là343/500, giữ nguyên trước/sau lượt này; không reset, tăng trần hoặc gọi gói phí. Main checkout giữ nguyên commit và thay đổi Swift có sẵn. Bằng chứng checks.json/checks-after-response.json/integrity-result.json và hai run SQL ở ngoài Git trong two-account-check-20261114.

Chưa kiểm reviewer thật độc lập trên các tài khoản riêng, chủ xe ký bằng mật khẩu riêng, luồng cấp grant/hoàn trả active với xe thật, QR bằng camera vật lý, GPS di chuyển hoặc địa hình trong lượt này. Suite QA có các nhánh đó trên dữ liệu tổng hợp; không thay nghiệm thu thực tế. Không tự cấp reviewer cho chủ xe/khách, không push/PR/merge hoặc công bố toàn bộ dự án đạt.
