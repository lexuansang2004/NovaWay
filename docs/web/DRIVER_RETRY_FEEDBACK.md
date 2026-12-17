# DRIVER-W03 — phản hồi khi giới hạn lượt đối chiếu

Yêu cầu chủ dự án 14/11/2026; branch `fix/driver-verification-retry-feedback`, commit `fix: clarify driver verification retry feedback`. Viết trước code.

- HTTP 429 ở luồng nhận diện được trình bày bằng thông báo tiếng Việt hướng dẫn chờ rồi thử lại; không hiện thông báo kỹ thuật của framework và không khẳng định khuôn mặt sai khi máy chủ chỉ báo giới hạn/bận.
- Đọc `Retry-After` dạng giây hoặc HTTP-date nếu hợp lệ; thời gian chờ giao diện giới hạn 1–3600 giây, mặc định 60 giây khi thiếu/sai. Nút mở camera bị khóa trong khoảng chờ, có đếm ngược; không tự mở camera hoặc gửi lại khi hết hạn. Máy chủ vẫn là nguồn quyết định giới hạn.
- Mã HTTP, bộ giới hạn, quyền và luồng đối chiếu kết quả không rõ giữ nguyên. 429 thiếu body chuẩn vẫn là từ chối đã biết, không thành trạng thái bắt đầu không rõ hoặc gọi lại POST. Camera đóng, khung tạm giải phóng; đổi cửa sổ khi thao tác đã hoàn tất không ghi đè hướng dẫn chờ.
- Kiểm unit header/429 và không gửi lại; browser fixture với ảnh tổng hợp trong RAM kiểm thông báo, khóa/đếm ngược và camera cleanup. Không cố tình khóa tài khoản thật, không lưu khuôn mặt. Root lint/test/build trước khi đóng bước.

Kiểm 15/11/2026: root lint/test/build exit0, web294/backend306; Chrome fixture22/22, retries0, gồm ca 429 body không chuẩn, đếm ngược, camera đóng, đổi cửa sổ không mất hướng dẫn và hết chờ không tự gửi. Unit kiểm Retry-After dạng giây/date, chặn giá trị thiếu/sai/quá lớn, 429 không cần GET đối chiếu. Đây là fixture tổng hợp, không phải thử sai khuôn mặt thật; bản runtime sẽ được cập nhật cùng bước sửa endpoint kết nối tiếp theo. Log ngoài Git: `journey-reliability-20261115`. Cảnh báo Fast Refresh/chunk-size có sẵn.

Cập nhật cùng ngày: đã nạp bundle chứa DRIVER-W03 và GPS-W03 vào gateway local. Native xác nhận nhãn/title của bundle mới và kết nối thành công; không mở camera thật để ép429. Chi tiết ở TRIP_REALTIME_RECOVERY.md.
