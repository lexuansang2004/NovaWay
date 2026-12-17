# Bản Web cục bộ — An toàn và độ tin cậy trong chuyến

Yêu cầu từ chủ dự án ngày 02/12/2026, áp dụng cho bản web thử nghiệm đang chạy trên laptop và iPhone. Gate nội dung quyền riêng tư phát hành công khai (WEB-11) vẫn áp dụng cho trang pháp lý.

## Quyền riêng tư và an toàn
- Trang tài khoản có danh bạ an toàn tách theo tài khoản/trình duyệt; chỉ lấy trường cần thiết của liên hệ được chọn nếu Contact Picker có sẵn, nhập thủ công hoặc nhập một tệp vCard chỉ đọc tên, email và số điện thoại trên iPhone.
- Từng liên hệ có quyền nhận vị trí một lần, SOS thủ công và báo đã đến. Mặc định tắt. Chỉ lấy GPS mới khi chủ tài khoản yêu cầu và cho phép đính kèm; vị trí thất bại có thể tiếp tục soạn SOS không kèm vị trí. Chọn kênh riêng theo thông tin đã lưu: bản nháp email hoặc sao chép nội dung và mở SMS. Hành động gửi do người dùng xác nhận trong ứng dụng liên lạc. Không có quyền truy vấn lịch sử hay theo dõi trực tiếp.
- Tiêu chí chấp nhận: danh bạ tách tài khoản, tắt quyền chặn hành động, hiển thị nội dung trước khi chuyển kênh, thiết bị từ chối GPS vẫn soạn SOS được.

## Đồng bộ ngoại tuyến
- Người dùng chọn riêng việc lưu tạm GPS của chuyến đã xác nhận khi luồng chia sẻ GPS đang bật. Chỉ thu trong màn hình hiện hữu, giữ nguyên ngưỡng chất lượng và tuổi vị trí. IndexedDB tách tài khoản, tối đa 5.000 điểm, 7 ngày. Có trạng thái và quản lý hàng đợi. Gửi lại qua POST /trips/sync theo UUID, theo chuyến và lô nhỏ; giữ lỗi có thể gửi lại, có thể xóa điểm lỗi. Luồng đang kết nối tiếp tục dùng WebSocket. Thử mất/kết nối lại, tải lại dashboard hàng đợi, đổi tài khoản và đáp ứng một phần.
- Điều hướng đang mở có thể tiếp tục dùng GPS cục bộ với tuyến đã tải. Tìm tuyến mới, bản đồ chưa tải, đăng nhập và tạo/kết thúc chuyến cần máy chủ. Không xếp hàng SOS.

## Ngôn ngữ và HUD
- Chọn tiếng Việt hoặc English, lưu theo tài khoản trên trình duyệt. Dùng bản dịch trực tiếp cho vỏ ứng dụng, cài đặt, các màn hình mới và nhãn HUD trong phạm vi này.
- Hiển thị tất cả biển phù hợp đã qua bộ lọc tuyến theo khoảng cách, cuộn ngang; ưu tiên nhận biết được biển tốc độ trên mỗi thẻ. Tốc độ tham chiếu HERE chỉ bổ sung nếu chưa có biển tốc độ xác thực phía trước. Ẩn ô giới hạn khi thiếu dữ liệu; trượt vào từ trái, trượt xuống khi hết và hỗ trợ giảm chuyển động.

## Xác minh bản local 02/12/2026

- npm lint, build và test đạt. Playwright Chrome đạt 62/62 ở các luồng an toàn, GPS, biển báo và chỉ dẫn. Các tình huống GPS, người nhận và biển báo sử dụng dữ liệu kiểm thử.
- Laptop tại localhost:5173 và bản iPhone HTTPS tại 192.168.1.2:8443 đều phục vụ bundle mới, trực tiếp mở được ba trang trong phạm vi. Kiểm tra laptop xác nhận API health 200 và API đồng bộ trả 401 nếu thiếu phiên. Kiểm tra cổng iPhone xác nhận TLS, ghép thiết bị và WebSocket qua cùng proxy.
- Chưa xác minh bằng chuyến thực tế trên iPhone. Nội dung chỉ đường do HERE trả về và một số màn hình cũ vẫn bằng tiếng Việt.
