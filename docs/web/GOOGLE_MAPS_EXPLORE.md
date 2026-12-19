# Tra cứu dịch vụ trước chuyến đi

Theo yêu cầu ngày 19/12/2026, người dùng mở mục Dịch vụ gần đây trên Dashboard, chọn xe máy hoặc ô tô, chọn dịch vụ hoặc tự nhập từ khóa. HERE tiếp tục xử lý bản đồ và dẫn đường.

- Tìm trạm xăng, bệnh viện, bãi đỗ và sửa xe. Loại xe điều chỉnh từ khóa đỗ và sửa xe.
- Khi người dùng chọn mở Google Maps, chỉ gửi từ khóa qua Maps URLs. Google Maps xác định khu vực tìm kiếm theo ngữ cảnh của người dùng. Có thể sao chép liên kết nếu ứng dụng chặn mở cửa sổ.
- Người dùng xem đánh giá, giờ mở cửa và thông tin liên hệ trên Google Maps khi địa điểm có dữ liệu. Google Console chặn cấp Demo Key theo khu vực, nên tính năng nhúng Places UI Kit chờ xác nhận quyền sử dụng.
- Kiểm thử chiều rộng 320 và 1280 px, từ khóa tiếng Việt, chuyển loại xe, đích liên kết, mở tab mới và khả năng quay lại Dashboard. Kiểm tra ứng dụng iOS riêng trên máy thật.

[Maps URLs](https://developers.google.com/maps/documentation/urls/get-started) · [Điều kiện Demo Key](https://developers.google.com/maps/documentation/javascript/demo-key)
