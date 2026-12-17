# Camera trước đường: khoảng cách, TTC và giọng cảnh báo

Micro-step sau 1.1.4 · feat/web-road-camera-ttc-voice · feat(web): show camera TTC and speak experimental warnings

Phạm vi thử nghiệm trong chuyến đi theo PRD (camera sản xuất nằm ngoài MVP), FR-TRIP-04 và FR-AR-04. Dùng detector MediaPipe có sẵn. Khung ảnh được xử lý tại thiết bị. Không thêm API, bảng dữ liệu hay lưu ảnh.

- Chỉ hiện mét khi điểm tiếp đất của khung nằm trong vùng hiệu chỉnh camera. Ưu tiên khoảng cách từ đầu xe nếu có số đo độ lệch camera.
- Gắn TTC vào một khung vật thể nằm trong hành lang xe. Dùng ba khung liên tiếp, liên kết qua phần giao nhau của khung, xe chạy 5–22 km/h theo GPS đủ mới và hướng ổn định. Chỉ báo TTC tới 3 giây nếu tốc độ áp sát ổn định. Cảnh báo gần thử nghiệm dùng khoảng hở dọc không quá 4 m trong cả ba mẫu.
- Cảnh báo đông từ 5 vật thể phân biệt trong ba khung liên tiếp. Biển và đèn giao thông không được tính. Cảnh báo đông hoạt động khi thiếu hiệu chỉnh, vì chỉ dựa vào số nhận diện.
- Ưu tiên TTC rồi đến cảnh báo gần rồi đến cảnh báo đông. Dùng giọng Việt tại thiết bị và tùy chọn âm thanh cảnh báo. Giữ thứ tự ưu tiên hiện có của chỉ đường và cảnh báo đã xác minh. Không đọc lại trong cùng tình huống, ngừng khi tắt quét, rời camera, tắt âm hoặc kết thúc chuyến. Giới hạn 15 giây cho nhóm áp sát/gần và 20 giây cho cảnh báo đông khi tình huống xuất hiện lại.
- Kiểm tra hồi quy: đo hợp lệ/thiếu hiệu chỉnh, xe cắt ngang hoặc đổi mục tiêu, quét dừng/hết hạn, nhiều khung trùng, cảnh báo lặp, audio đang ưu tiên chỉ đường, tab ẩn và kết thúc chuyến. Chạy lint, unit và build. Đo thực địa và giọng trên điện thoại là bước nghiệm thu riêng.

## Điều kiện để thử trên điện thoại

Kiểm tra khi xe đỗ và camera cố định. Đo bốn góc của hình chữ nhật trên mặt phẳng đường và nhập các điểm ảnh chuẩn hóa theo thứ tự gần-trái, gần-phải, xa-phải, xa-trái. Hồ sơ phải khớp thiết bị, độ phân giải, zoom, góc màn hình và độ nghiêng. Dùng phép đo từ hình chiếu camera xuống mặt đường tới đầu xe để xác định độ lệch phía trước. Tọa độ ảnh và thông số đo được cấu hình riêng cho đúng xe và camera qua `rangeProfile` trong tệp đã có của biến `LOCAL_JOURNEY_VEHICLE_PHOTO_FILE`. Dữ liệu xe cũng phải có `geometry_confirmed` và kích thước phù hợp để bật phần TTC.

Mở **Thông tin camera** để xem hồ sơ hiệu chỉnh có khớp. Khi thử nhận dạng nhiều vật thể, không cần hồ sơ này. Âm thanh dùng giọng tiếng Việt cục bộ nếu thiết bị cung cấp. Các ngưỡng 4 m, 3 giây, 5 vật thể và dải tốc độ chỉ dành cho phiên bản thử nghiệm.

