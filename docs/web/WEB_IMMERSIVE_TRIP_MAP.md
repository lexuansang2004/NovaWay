# MAP-W02 — bản đồ toàn vùng Chuyến đi

Yêu cầu chủ dự án ngày 12/11/2026 và bản phác thảo đính kèm: bản đồ là nền toàn bộ vùng ứng dụng; menu thu gọn góc trên trái kể cả desktop; tốc độ góc dưới trái; nút kết thúc chuyến nổi giữa dưới. Không dùng chế độ toàn màn hình của hệ điều hành và không thay đổi quyền thiết bị.

- Route `/start-trip` dùng menu dạng drawer, không dành cột hoặc hàng riêng cho navigation. Các route khác giữ shell hiện tại. Giữ Escape, focus, bàn phím, safe area và giảm chuyển động.
- Sau khi bắt đầu hoặc xem lại chuyến active, canvas phủ vùng màn hình phía dưới thanh trình duyệt. Kiểu bản đồ, định vị và thu phóng là nút nổi gọn. Không xếp các thanh thông báo dọc phía trên canvas. Thông tin GPS, kết nối và lựa chọn chia sẻ nằm trong thẻ chi tiết mở theo yêu cầu; logic chia sẻ không bị unmount khi đóng thẻ.
- Tốc độ chỉ hiển thị từ nguồn có dữ liệu hợp lệ; thiếu dữ liệu hiển thị dấu gạch, không thêm nhiệt độ hoặc cảm biến giả. Cần phân biệt tốc độ thiết bị và phương tiện.
- Nút kết thúc nằm giữa dưới, luôn chạm được, vẫn xác nhận trước khi gọi API và vẫn đối chiếu GET khi kết quả không rõ. Khi mở xác nhận, thẻ nổi phía trên nút; không thay canvas, không tự kết thúc hoặc tự tiếp tục GPS.
- HERE: đã tái hiện HTTP 400 khi client gửi `local-gateway-placeholder`, trong khi gateway chỉ nhận `local-budget-proxy`; metadata và tile thử qua đúng mã trả HTTP 200. Với origin `/here`, code luôn gửi mã công khai dành cho gateway, không gửi API key thật. Origin mặc định của HERE giữ cách mã hóa key hiện hành. Không đổi key, tài khoản, gói phí, gateway allowlist hoặc mức trần 500.
- Lỗi bản đồ hiển thị gọn với thao tác thử lại. Giữ ảnh nền đã tải và marker khi retry. Không tự retry liên tục hoặc vượt ngân sách. Copyright vẫn hiển thị, không bị nút nổi che.

Acceptance: unit kiểm mã gateway và official origin; fixture kiểm canvas phủ viewport, nút không chồng nhau ở 320/390/844/1280, drawer desktop/mobile, xác nhận kết thúc, lỗi/retry không mất canvas, mất GPS không tạo tốc độ; chạy lint/test/build. Kiểm HERE thật bằng một số request có giới hạn qua gateway; kiểm Chrome thực tách với fixture. Thiết bị thật di chuyển và độ chính xác nhận diện không thuộc kết quả kiểm bố cục.
