# Hiệu chỉnh camera dọc và kiểm tra TTC

Micro-step sau 1.1.6 · fix/web-road-camera-calibration-check · fix(web): clarify portrait camera calibration and TTC readiness.

Hai ảnh người dùng ghi nhận luồng 720 × 1280, biểu mẫu chưa có mốc, ảnh chụp hướng vào bàn phím và trạng thái chưa hiệu chỉnh. FR-TRIP-04 và FR-AR-04 giữ phạm vi xử lý. Chuẩn hoá thao tác khi xe đỗ bằng ảnh toàn khung có thể chụp lại, thứ tự bốn điểm, số đo hỗ trợ dấu phẩy hoặc dấu chấm và lỗi riêng khi cấu hình camera thay đổi hoặc thiết bị không lưu được.

Thông tin camera hiển thị điều kiện hiện đang chặn TTC. Giữ nguyên giới hạn tốc độ GPS, kiểm tra hướng, độ mới, điều kiện hình học, phạm vi cảnh báo và điều phối âm thanh. Một hồ sơ gắn với đúng thiết bị, xe, tài khoản và tư thế camera. Khi mở hiệu chỉnh, luồng cảnh báo dừng như ở 1.1.6.

Kiểm thử mô phỏng camera dọc 720 × 1280 ở 30 FPS. Tạo điểm ảnh từ mô hình camera phối cảnh với kích thước, góc, mốc và quỹ đạo định trước. Đặt bốn mốc qua giao diện, so một điểm độc lập với số đo đã biết, kiểm tra TTC ở 2,8 km/h và khi có ba mẫu áp sát hợp lệ. Tái mở trang để kiểm tra hồ sơ và thử cảm biến đổi góc. Chạy hồi quy vùng màu, bíp, đèn và giọng báo xe phía trước. Chỉ tăng phiên bản sau khi bộ kiểm tra đạt.
