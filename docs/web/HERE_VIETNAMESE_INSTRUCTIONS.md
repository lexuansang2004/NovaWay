# QA-LANG01 — chỉ dẫn HERE tiếng Việt

Ngày: 16/11/2026. Chủ dự án yêu cầu bắt đầu [checklist](ROAD_SAFETY_IMPLEMENTATION_CHECKLIST.md). Bước này sửa lỗi ngôn ngữ chỉ dẫn đã thấy trong [audit](CURRENT_FEATURE_VERIFICATION_20261116.md), không triển khai chung các mục HUD/biển/cộng đồng/CV.

Branch `fix/here-vietnamese-instructions`, commit `fix: request Vietnamese HERE route instructions`. Spec ghi trước code; triển khai theo yêu cầu hiện tại, không thay baseline các tính năng dữ liệu đường bộ còn chưa có nguồn.

## Nguyên nhân và thiết kế

Adapter đang gửi `lang=vi-VN,en-US` và gateway bắt buộc đúng chuỗi này. [HERE supported languages](https://docs.here.com/routing/docs/routing-v8-supported-languages), kiểm ngày 16/11/2026, liệt kê tiếng Việt là `vi`; cơ chế chọn ngôn ngữ có thể chọn ngôn ngữ được hỗ trợ trong danh sách trước khi khái quát hóa mã chưa hỗ trợ. Response có `sections[].language`. Vì thế không được xem việc đặt voice `vi-VN` là đã Việt hóa instruction. Audit đã thấy 33 câu tiếng Anh từ tuyến thật.

- Chỉ thay tham số ngôn ngữ **routing** thành `vi`; đồng bộ allowlist gateway. Geocode/Discover giữ mã hiện hành, các tham số loại xe, traffic, return, alternative, địa chỉ proxy và auth giữ nguyên.
- Kiểm từng section có language tiếng Việt (`vi`, hoặc `vi-VN` không phân biệt hoa/thường nếu provider trả mã vùng); thiếu/sai language thì loại cả route đó. Mỗi action phải có instruction không rỗng sau sanitize. Không lấy “Đi tiếp” thay một thao tác rẽ thiếu văn bản.
- Nếu còn route hợp lệ thì chỉ trả các route đó. Nếu không còn route do thiếu/sai ngôn ngữ hoặc instruction, trả HTTP 503 `{error_code:'NAV_INSTRUCTIONS_UNAVAILABLE', message:'Chưa nhận được chỉ dẫn tiếng Việt cho tuyến này. Vui lòng thử lại sau.'}`. UI dùng thông báo Việt cố định, không hiển thị chi tiết upstream. Nếu không có route vì các kiểm mode/geometry/restriction hiện hành thì vẫn giữ lỗi hiện có.
- Không dịch câu tiếng Anh bằng thay từ hoặc đoán hướng từ geometry; không thêm dịch vụ dịch/LLM/TTS/SDK. Câu Việt của HERE giữ thông tin đường và vòng xuyến do nguồn cung cấp, vẫn sanitize HTML/giới hạn độ dài như cũ; voice local dùng cùng instruction với chữ.
- Không thêm field response thành công, endpoint, schema/migration, dữ liệu lưu hoặc preference. Request vẫn một lần qua NavigationProvider/gateway, không tự retry; lỗi ngôn ngữ không làm nâng/reset cap. Giữ tổng 1.000 / map 950 / NAV 50. Không dùng route tổng hợp trong tài khoản chủ để gọi là HERE thật.
- Route nằm trong RAM trước cập nhật không được tự gọi lại để đổi ngôn ngữ; nạp bản mới/tính tuyến bằng thao tác rõ ràng. GPS/quality gates và trip không bị thay đổi. Không hạ gate GPS để nghe voice trên laptop sai số lớn.

## Acceptance và test gate

1. Adapter request `lang=vi` với cả car/scooter; gateway chặn lang cũ, thiếu, nhiều giá trị hoặc ngôn ngữ khác **trước khi trừ lượt/gọi mạng**. Các endpoint tìm địa điểm giữ contract riêng.
2. Response `language:vi` có rẽ/đường/vòng xuyến được giữ nguyên sau sanitize; `vi-VN` cũng hợp lệ. Response English, missing/unknown language, instruction trống/HTML-only bị loại; route hỗn hợp chỉ giữ route hợp lệ, mọi route lỗi language trả 503 có mã trên, một request không retry.
3. Kiểm không làm thay đổi geometry/mode/notice guards và trần budget. Browser fixture hiển thị đúng thông báo mới, không làm lộ upstream, không tự gửi lại; đường dẫn chữ → local speech được kiểm riêng với dữ liệu synthetic có nhãn.
4. Root `npm run lint`, `npm run test`, `npm run build`. Chạy Chrome regression chỉ đường/voice liên quan, giữ ghi nhận lỗi toàn suite từ audit; không gọi toàn dự án PASS nếu không chạy lại/không đạt.
5. Kiểm một tuyến HERE thật trong allowance hiện có, không search/gọi lặp không cần thiết; xem các câu Việt trên Chrome bằng Computer Use. Kiểm text gửi sang TTS ở fixture khác với đánh giá nghe loa thật; GPS di chuyển/địa hình thực vẫn là gate riêng.
6. Trước/sau runtime verification ghi counters, fingerprint dữ liệu/keys ở dạng không lộ giá trị. Không thu camera hoặc sửa tài khoản/xe/hợp đồng để phục vụ bước này. Chỉ công bố lớp bằng chứng đã chạy, phần chưa chạy là NOT_RUN.

Trạng thái lúc viết spec: implementation/tests/native **NOT_RUN**. Kết quả ghi bổ sung sau khi chạy, không lấy test cũ thay nghiệm thu.

## Kết quả triển khai trước sửa bootstrap local

Root cuối: lint/build exit 0, web 326 và backend 357 tests đạt. Chrome fixture liên quan 29/29, không retry. Probe một tuyến công cộng HERE thật trả một tuyến/bốn bước, mọi section `language:vi`, một request, NAV18→19/50 và tổng886→887/1000; không dùng vị trí chủ tài khoản, không lưu full response. Mô hình helper replay từ RAM đã lên, nhưng Computer Use chưa kiểm xong các thao tác: lần đầu cửa sổ bị tải lại, lần sau có input khác và sau khởi động máy công cụ dừng vì không xác định được URL. Không coi các helper bootstrap PASS là native UI đã đạt.

User báo màn hình đen và diagnostic trên bundle local xác nhận `Unsupported HERE endpoint configuration` trước khi mount React. Cấu hình deploy dùng URL tuyệt đối trong khi adapter chỉ cho `/here`; đây là lỗi nạp bản local của agent, cần sửa như một prerequisite rồi mới đóng gate native QA-LANG01 hoặc làm HUD. Trạng thái **chưa nghiệm thu native, chưa hoàn thành toàn checklist**. Code lưu ở commit theo plan để bảo toàn công việc; không merge/push. Evidence ngoài Git tại thư mục `here-vietnamese-20261116`; dữ liệu 21 bảng và hai tệp key khớp sau restart, counters không reset. Thời điểm baseline user có sáu trips và rawGPS0; không lấy số trips cũ từ audit trước làm chuẩn.

## Gate native sau ENV-WEB02

Sau khi sửa bootstrap theo MANAGED_LOCAL_WEB_BUILD, người dùng reload/đăng nhập Chrome chính. Computer Use thật đã mở Dashboard → Chuyến đi → tìm địa điểm công cộng một lần → chọn đúng cơ sở Gò Vấp → tính tuyến một lần (tự cập nhật mẫu GPS cũ, không bấm lấy vị trí riêng). HERE trả hai tuyến scooter4,1km/10phút và4,2km/11phút. Mở danh sách thấy38chặng tiếng Việt, không dịch bằng thay từ/LLM. Thử voice local chuyển sang đang đọc rồi trở lại ready; không ghi âm hoặc đánh giá nghe loa/phát âm bằng tai. Bấm bắt đầu chỉ dẫn mở full map và watch, GPS thật70m giữ chờ đúng gate50m; không dùng dữ liệu giả để tiến bước trên tài khoản owner. Không end trip hoặc đổi giấy tờ. Route/wording native đã kiểm, car mới là unit/adapter; di chuyển thật vẫn NOT_RUN. Đây là đóng gate lỗi ngôn ngữ trên desktop, không nghiệm thu toàn bộ safety checklist hoặc mọi điều kiện giao thông.
