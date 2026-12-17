# VEH-UX01 — kiểm bản thiết kế và kiểm lại hồ sơ

> Hồ sơ này thuộc VEH-UX01. Bản xem trước hiện nâng lên [VEH-UX02](VEHICLE_PARTNER_CONSENT_UX_VERIFICATION.md); không dùng hash/con số cũ cho bytes mới.

2026-11-13. **Author QA; ứng viên thiết kế, chưa duyệt baseline.** Sản phẩm được kiểm tại `2c48829`; branch này chỉ thay tài liệu. Xem [đặc tả UX](VEHICLE_RENTAL_UX_SPEC.md) và [quyết định/AC](ACCOUNT_VEHICLE_RELATIONSHIP_DESIGN.md). Không dùng kết quả prototype để chứng nhận API, ACL, kho giấy tờ hoặc retention thật.

## 1. Kiểm lại hồ sơ đã triển khai

| Lớp bằng chứng | Kết quả của lượt mới | Giới hạn |
|---|---|---|
| Root lint → build → test | Exit 0; web 283/283, backend 297/297 | Hai cảnh báo Fast Refresh và cảnh báo chunk-size có sẵn; không phải CI từ xa |
| Chrome fixture/hook | 429/429, bốn worker, retries 0 | API, HERE, camera và vị trí của suite được giả lập; không phải GPS di chuyển hoặc face thật |
| PostgreSQL/Nest HTTP + Chrome nối API thật | 16/16 kiểm tra với tài khoản tổng hợp | DB QA mới có manifest/marker; không ghi vào DB chủ tài khoản; không thay E2E mobile hoặc kiểm vận hành |
| Calendar thực trong flow UI/API/DB | Chọn cả bốn lịch, lưu, reload; ISO date và ngày hiển thị khớp | Không dùng thông tin chủ tài khoản |

Lượt tích hợp kiểm consent, no-store, mã hóa, cách ly tài khoản, revision/ABA, hai lần lưu đồng thời, lock timeout, tag mã hóa hỏng, restart và xóa đúng phạm vi. DB QA đã được xóa sau khi xác minh marker; không xuất hoặc giải mã hồ sơ riêng của chủ dự án. [Hồ sơ kiểm UI](ACCOUNT_PROFILE_UI_VERIFICATION.md) ghi rõ lần kiểm lại này khép khoảng trống giữa lượt full trước và các link phụ bổ sung sau đó ở cấp author QA.

Các PASS trên là lượt độc lập mới về thời điểm chạy, **không phải review độc lập bởi người khác**. Required remote checks, thiết bị thật và xác nhận UI cuối trên tài khoản thật vẫn tách riêng.

## 2. Bản xem trước tương tác

HTML và harness ngoài Git, dùng dữ liệu tổng hợp, phục vụ loopback tại `http://127.0.0.1:5199/`. Bản xem trước chỉ có state trong RAM; không gọi API sản phẩm, không đổi role thật, không tải tài liệu thật, không camera/GPS, không thanh toán. Reload trả về trạng thái mẫu ban đầu.

SHA-256 HTML của lượt thiết kế ban đầu, trước kiểm lại Computer Use: `c63eb3693914519700ea348acb6e3ea5624b91d19f1c553ca313dc858b21ed1f`.

| Nhóm kiểm | Số ca | Kết quả | Phạm vi đã kiểm |
|---|---|---|---|
| Card và bubble | 2 | PASS | Xe cũ chưa đối chiếu; badge quan hệ/duyệt/lựa chọn tách biệt; Escape trả focus |
| Đề nghị thuê hai chiều | 4 | PASS | Người gửi không tự chấp thuận; tài liệu/consent bắt buộc; phía còn lại chấp thuận đúng bản; revision nháp mới reset consent |
| Kết thúc và bản lưu | 3 | PASS | Thông báo kết thúc chưa phải trả xe; một xác nhận chưa đóng; hai bên có màn xem/xuất chỉ đọc |
| Mượn và duyệt nội bộ | 2 | PASS | Lý do thu hồi/cooldown được thể hiện; reviewer mẫu bị chặn tự duyệt và bản đã duyệt không sửa |
| Xung đột quyền và bất đồng | 2 | PASS | Thuê không ghi đè quyền mượn trùng lịch; một bên không xóa bất đồng của bên kia; thay nội dung bàn giao cần xác nhận lại |
| Reflow | 4 | PASS | 320/390/768/1280 CSS px, chữ thường và stress cỡ chữ gấp đôi, gồm bubble |
| Cách ly bản xem trước | 1 | PASS | Không request ngoài, không page error, không browser persistence hoặc input nhận file |
| Tổng | 18 | PASS | Chỉ prototype |

Ảnh desktop/mobile, hồ sơ đang thuê/đã đóng, cooldown và reviewer được lưu ngoài Git, chỉ có dữ liệu tổng hợp. Đã kiểm ảnh để đối chiếu card, contrast, focus và cách phân nhóm; timeline mặc định thu gọn trong một mục mở theo yêu cầu. Stress cỡ chữ không được gọi là browser zoom native.

Hạn mẫu `13/11/2029` chỉ minh họa mốc đóng mẫu `13/11/2026`; chưa chứng minh phép tính năm nhuận/UTC hoặc cleanup. Cooldown `23:59:55` là nhãn mẫu tĩnh, chưa phải timer server. Xem/Xuất chỉ mở bản tổng hợp được che ở UI, chưa sinh PDF/ảnh dẫn xuất hoặc chứng minh không lộ bytes gốc. Bộ chọn vai trò phục vụ review, không là cơ chế phân quyền thật.

## 3. Lỗi tìm thấy và cách sửa trong bản mẫu

- Ca thuê có hai CTA trùng nhau làm locator mơ hồ: bỏ CTA header thừa khi đã có thao tác phù hợp trong trạng thái nháp/chờ.
- Hai selector trạng thái và nút đóng quá rộng: giới hạn vào badge và footer của bubble; không bỏ assertion.
- Chặn tạo bản nháp mới ghi đè thỏa thuận đang hiệu lực/đã lưu; chặn chấp thuận thuê khi còn quyền mượn trùng lịch.
- Bất đồng lúc bàn giao ban đầu dùng một cờ chung, nên một bên có thể xóa ý kiến bên kia. Chuyển thành trạng thái theo từng bên; đổi nội dung làm mất xác nhận cũ và cần đối tác xác nhận lại. Ca hồi quy tương ứng đã PASS.

Các lượt thất bại vẫn giữ ở artifact phát triển; lượt cuối `preview-final-layout-results.json` là 18 PASS, 0 page error và 0 external request. Không gộp lượt lỗi vào con số PASS hoặc ghi đây là test sản phẩm.

## 4. Điều kiện trước triển khai thật

Chủ dự án đã chọn 3 năm Read & Export cho hai bên và reviewer Admin/Compliance độc lập. Còn cần baseline theo từng micro-step: cấp capability và assignment, state/ACL/concurrency, schema/contract API, audit/IP retention, xử lý ảnh có chân dung, quota và kho mã hóa, bản xuất đã che thật, expiry/backup/WAL, căn cứ giữ dữ liệu sau yêu cầu đóng tài khoản và quy trình tiếp cận bản lưu sau đóng.

Các ca API/DB/storage/retention của AC-AV-04…21 mới: **NOT_RUN**. Không tự cấp reviewer, thu giấy tờ thật, kết nối nguồn chính thức hoặc triển khai cloud có phí. Mẫu khuôn mặt 30 ngày và policy GPS giữ độc lập. Sau khi baseline phù hợp được duyệt mới triển khai VEH-OWN01 và các bước phụ thuộc; chưa công bố toàn bộ chức năng thuê xe hoàn thành.

## 5. Docs QA

26 kiểm tra tĩnh đạt: phạm vi bảy file tài liệu, bảng Markdown, link tương đối, AC/UX IDs, thuật ngữ và dữ liệu nhạy cảm ở phần thêm mới, hash prototype khớp, REVIEW_NOTES chỉ nối §96 và `git diff --check`. Lượt đầu của script có lỗi cắt mất ký tự đầu tên file vì trim dòng porcelain; đã sửa parser, giữ kết quả lỗi riêng và chạy lại. Đây không phải lỗi sản phẩm hoặc kết quả test runtime mới.

## 6. Computer Use trên Chrome — kiểm lại và sửa bản mẫu

Chủ dự án yêu cầu tiếp tục Computer Use trong lượt mới. Từ tab NovaWay có URL xác định, đã mở bản xem trước trên Chrome và đưa zoom riêng của trang về 100%. Không dùng tab mới không xác định URL để vượt cơ chế dừng của lượt trước.

Quan sát/thao tác native: ba góc nhìn mẫu; wizard thuê bốn bước; thiếu tài liệu chưa tiếp tục, thiếu consent chưa gửi; người gửi không tự chấp thuận, bên còn lại đồng ý cùng phiên bản thì chuyển Đang thuê trong RAM; Escape đóng và thấy focus trở về nút mở; reviewer thấy hồ sơ được phân công và nút tự duyệt bị khóa. Không phê duyệt giấy tờ thật hoặc cấp role trên app.

Native phát hiện lựa chọn xe ban đầu dùng state chung: chuyển sang người thuê vẫn thấy xe chưa đủ quyền mang badge Đang chọn. Regression bổ sung trên HTML chưa sửa FAIL đúng class card selected. Sau sửa: lựa chọn theo từng actor; chỉ xe đủ quyền hiện được chọn; mất quyền bỏ lựa chọn; không tự chọn xe khác thay người dùng. Lựa chọn chủ xe vẫn giữ sau đổi qua người thuê/reviewer rồi quay lại. Native xác nhận người thuê thấy xe được mượn hiện hữu đang chọn và xe chưa đủ quyền có nút Chọn xe bị khóa.

Harness cuối: **19/19 PASS**, 0 external request/page error; có thêm ca cách ly lựa chọn và assertion thu hồi quyền bỏ lựa chọn. Báo cáo preview-native-before-results.json giữ FAIL; preview-native-after-results.json là lượt sau sửa, không thay lượt 18 ban đầu. HTML/harness trước sửa được giữ riêng. SHA-256 HTML hiện tại: `7d49d5a27b9dd3c3e46fe91a5b0bf4f47da6a5527dda9ade09e4b81f6e8a47ec`.

Đây chỉ là sửa bản thiết kế ngoài Git. Không thay apps, API, schema, tài khoản riêng hoặc policy lưu; không tạo hợp đồng thật, gọi HERE hoặc đổi gói phí. Root/product/profile tests ở §1 thuộc lượt trước và không được gọi là mới chạy lại trong lượt Computer Use này. CUA không kiểm lại toàn bộ 19 flow thủ công; con số 19 thuộc harness Chrome riêng. Mọi gate triển khai sản phẩm mới ở §4 giữ nguyên.
