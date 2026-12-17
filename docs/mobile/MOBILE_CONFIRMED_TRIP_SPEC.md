# Tiếp tục chuyến đi trên Flutter

Phạm vi ngày 2026-11-11. Bước 4.3b thực hiện luồng theo dõi và kết thúc chuyến đã được máy chủ xác nhận theo FR-TRIP-01…05, FR-REALTIME và API_CONTRACT §5–6. Điểm bắt đầu là chuyến được xác thực và mở trên web bằng cùng tài khoản. Luồng xác thực để tạo chuyến trực tiếp trên Flutter là bước riêng. Dùng các endpoint và bảng hiện có.

| Tiêu chí | Hành vi cần đạt |
|---|---|
| AC-MTRIP-01 | Sau khi chọn xe, mở chuyến qua `GET /trips?vehicle_id=...`. Chỉ chấp nhận một chuyến active của xe đã chọn trong kết quả do máy chủ trả cho tài khoản hiện tại. Phân biệt không có chuyến, lỗi tra cứu và hết phiên. Bỏ tham số DEBUG_TRIP_ID khỏi luồng ứng dụng. |
| AC-MTRIP-02 | Checkbox đồng ý chia sẻ GPS mặc định tắt. Khi bấm chia sẻ, kiểm quyền vị trí và tra lại đúng chuyến bằng `GET /trips/:id` trước khi mở socket và stream. Chỉ theo dõi khi máy chủ báo `connection:ready` đã xác thực. Rời màn hình, chuyển nền, đổi phiên, tạm dừng hay lỗi kết nối thì dừng chia sẻ. Mỗi lần tiếp tục cần thao tác rõ ràng. |
| AC-MTRIP-03 | Chỉ gửi tọa độ trong giới hạn, sai số ≤50 m, timestamp đo trong 15 giây qua với dung sai tương lai 1 giây, từ lúc bắt đầu chuyến trở đi và mới hơn mẫu đã xử lý. Dùng tốc độ gốc 0–360 km/h khi nguồn cung cấp giá trị dùng được. Tốc độ thiếu hiển thị “Chưa xác định”. Gửi tối đa một lần mỗi 2 giây bằng volatile Socket.IO, dùng timestamp của mẫu. |
| AC-MTRIP-04 | Kết thúc qua xác nhận rõ ràng. Dừng chia sẻ trước POST duy nhất `/trips/:id/end`. Chỉ hiện đã kết thúc khi ACK hoặc GET đối chiếu đúng id, xe và thời điểm bắt đầu xác nhận ended với ended_at hợp lệ. Kết quả chưa rõ cho phép kiểm tra lại bằng GET. Nếu GET xác nhận active, người dùng có thể chủ động kết thúc lại. Mỗi HTTP request chờ tối đa 15 giây. |
| AC-MTRIP-05 | Dùng bản đồ hiện có khi được cấu hình. Khi thiếu cấu hình nền, vẫn có thể quản lý chuyến và đọc trạng thái GPS. Nội dung đồng ý nêu GPS được gửi lên máy chủ và có thể xuất hiện trong lịch sử chuyến. |
| AC-MTRIP-06 | Kiểm thử parser/hợp đồng REST, luồng widget, lỗi và hủy stream, chất lượng mẫu và đối chiếu kết thúc. Chạy lint/test/build repo, flutter analyze/test/run. Phân biệt kiểm tra fixture trên trình duyệt với kiểm thử GPS vật lý trên điện thoại. |

Nhánh `feat/mobile-confirmed-trip`. Commit `feat: connect mobile tracking to confirmed trips`. Lưu trạng thái trong RAM. Cơ chế reconnect nền của socket được tắt cho luồng foreground này để lần nối lại qua bước xác nhận chuyến và thao tác chia sẻ. Backend tiếp tục áp dụng quyền sở hữu và trạng thái active trên từng event.

## Kết quả kiểm thử ngày 2026-11-11

- `flutter analyze --no-pub` sạch và `flutter test --no-pub` đạt 57/57. Kiểm thử dùng HTTP, stream định vị và socket mẫu để kiểm trạng thái UI, lỗi và việc hủy chia sẻ. Dữ liệu thời gian gốc của GPS được giữ khi tạo event. Mẫu tốc độ bằng 0 kèm độ chính xác tốc độ bằng 0 được xử lý là chưa xác định vì plugin có thể dùng cặp giá trị này khi thiếu phép đo.
- `npm run lint`, `npm run build` và `npm run test` đạt. Web 274/274, backend 262/262. Lint còn cảnh báo Fast Refresh và build còn cảnh báo kích thước bundle hiện có.
- Chạy Flutter 3.32.5 bằng `flutter run -d web-server` trên loopback. Computer Use kiểm đăng nhập mẫu, chọn xe, mở đúng chuyến, checkbox chia sẻ mặc định tắt, hủy hộp xác nhận và kết thúc chuyến. API mẫu trong RAM ghi một lần tra theo xe và đúng một yêu cầu kết thúc. Xem `novaway-mobile-qa-20261111/browser-result.json` trong thư mục bằng chứng local.
- Client Dart kết nối Socket.IO qua loopback với server thử nghiệm. Server ghi 0 mẫu trước `connection:ready` và 1 mẫu sau xác thực với đúng timestamp. Client cũng thử gọi gửi sau disconnect và tổng số nhận vẫn là 1. Kết quả nằm trong `novaway-mobile-qa-20261111/socket-result.json`.
- Lệnh dựng backend QA dùng database tổng hợp bị xét duyệt tự động chặn theo chính sách. Lượt thử trên trình duyệt dùng API mẫu trong RAM. Socket kết nối backend thật từ Flutter, bản đồ với key mobile, GPS di chuyển và chạy native Android/iOS vẫn chưa kiểm chứng trong bước này.

Web local tại `http://localhost:5173/login` và health của API riêng phản hồi HTTP 200 sau khi khởi động lại. Lượt kiểm Flutter không xin quyền GPS. Môi trường trình duyệt dùng dữ liệu mẫu đã được dừng sau khi lưu kết quả. Tạo chuyến trực tiếp bằng Flutter và đo GPS khi di chuyển là các bước còn mở.
