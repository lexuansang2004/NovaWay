# Điều chỉnh camera qua video chạy thực (sau 1.1.8)

Micro-step `fix/web-road-camera-field-feedback`. Phạm vi hậu MVP, FR-TRIP-04 và FR-AR-04.

- Với hiệu chỉnh mặc định, hiển thị khung đỏ nét đứt cho xe có khoảng cách thử thuộc ngưỡng đỏ. Hồ sơ đo thực vẫn dùng nét liền đỏ (≤50 m) và vàng (50–100 m). Phép chiếu mặc định chỉ đủ điều kiện thử trong khoảng ≤20 m; không ngoại suy đến 100 m.
- Thêm phép thử TTC dựa trên tốc độ thay đổi tỷ lệ ảnh của cùng một xe trong nhiều lần quét, để dùng khi không lấy được tốc độ thu hẹp cự ly từ homography. Với mục tiêu đang tiếp cận trực diện, nghịch đảo kích thước biểu kiến tỷ lệ với độ sâu; TTC theo phép xấp xỉ tại tốc độ tương đối không đổi. Chỉ hiện TTC thử với mục tiêu còn trong hành lang ảnh, định dạng ổn định, hướng/cảm biến còn tin cậy, không bị cắt/đổi vật thể và xu hướng nhất quán. Giữ dấu gạch nếu không đủ thông tin hoặc duy trì cự ly.
- Âm bíp mặc định chỉ là nhắc quan sát thử nghiệm nếu xe đang chạy, vừa thấy TTC thử đáng kể (≤6 giây) và mục tiêu có cùng cự ly thử trong ngưỡng đo gần. Giữ cơ chế bíp và cooldown hiện tại.
- Cho phép nhắc xe trước di chuyển với cấu hình mặc định nếu các điều kiện độc lập đã có đều đúng (GPS dừng, cùng đèn đỏ rồi xanh đủ ba khung, cự ly xe trước thực sự tăng), không suy ra đèn xanh chỉ từ xe chuyển động.
- Kiểm thử hồi quy TTC và hai ngưỡng màu có đo, khung thử, mất mục tiêu/nhiễu/đổi làn, ngắt cảnh báo khi mất dữ liệu, và chuỗi đèn đỏ–xanh. Cự ly và cảnh báo camera đơn mắt tiếp tục là chức năng thử nghiệm; đối chiếu điện thoại thật và khoảng cách chuẩn trước khi xác nhận độ chính xác ngoài đường.
