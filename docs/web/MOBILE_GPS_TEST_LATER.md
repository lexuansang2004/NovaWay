# Phương án kiểm GPS — đã chốt, làm sau

16/11/2026, theo yêu cầu trực tiếp của chủ dự án: giữ phương án **laptop kiểm giao diện; điện thoại ngoài trời kiểm GPS, tốc độ và chỉ dẫn thực; sử dụng bản web qua HTTPS, chưa cần chờ ứng dụng cài đặt riêng**.

Lượt hiện tại chỉ ghi lại quyết định, không thiết lập HTTPS/LAN/tunnel, không mở port hoặc bật thu camera/GPS mới. Phần cứng GPS/OBD2/BLE/ESP32 và mua dịch vụ vẫn để sau. Đợt kiểm mẫu trên laptop không thay nghiệm thu di chuyển thực.

Khi thực hiện lần sau:

1. Chuẩn bị origin HTTPS được thiết bị tin cậy, API/realtime cùng chính sách truy cập; không phát key server sang điện thoại, không yêu cầu bỏ qua cảnh báo chứng chỉ. Chốt phạm vi mạng và kiểm miễn phí trước triển khai, giữ cap HERE hiện có.
2. Kiểm Safari/Chrome trên điện thoại: đăng nhập, quyền vị trí chính xác, camera nếu tính năng cần; người dùng tự xác nhận các yêu cầu quyền. Không dùng localhost của điện thoại như địa chỉ laptop.
3. Ngoài trời kiểm timestamps/accuracy/speed, đứng yên–di chuyển–dừng, mẫu cũ/mất tín hiệu, hướng rẽ và voice; ghi rõ nguồn đo, không nới gate để vừa kết quả và không nhận vị trí ước lượng là GPS thật.
4. Người kiểm riêng thao tác giao diện; ghi bằng chứng tối thiểu, không đưa thông tin hồ sơ/credentials/raw khuôn mặt vào báo cáo. Camera, cảnh báo biển và tốc độ quy định có gate dữ liệu riêng.

Trạng thái: **DEFERRED_BY_OWNER**, không phải tính năng HTTPS/mobile đã được triển khai hoặc kiểm thành công. [Checklist](ROAD_SAFETY_IMPLEMENTATION_CHECKLIST.md), [kiểm lại 9 mục](ROAD_SAFETY_RECHECK_20261116.md).
