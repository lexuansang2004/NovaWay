# GPS-W02-R1 — Thông tin chuyến đi và GPS trên iPhone

Yêu cầu chủ dự án ngày 02/12/2026 cho Web đang chạy trên iPhone. Nút ⓘ mở bảng độc lập phủ hết vùng hiển thị của ứng dụng trên màn hình hẹp. Kết nối và điều khiển GPS nằm đầu bảng. Thanh đầu có nút đóng cố định, nội dung cuộn bên dưới. Nút đóng hoặc Escape đưa người dùng về đúng bản đồ, tuyến, chuyến và camera đang mở. Mở bảng không cấp quyền, gọi HERE hoặc khởi động GPS. Màn hình rộng tiếp tục có bảng thông tin gắn với bản đồ.

- Khi chủ động tiếp tục chia sẻ hoặc đo tốc độ, để Geolocation API xác định quyền thực tế. Trạng thái `prompt` của Permissions API cho biết có thể hỏi lại. Chỉ hướng tới cài đặt khi thao tác thực sự bị từ chối. Luồng tự động vẫn kiểm tra quyền trước khi gọi geolocation.
- Nút đo tốc độ cục bộ trong chuyến dùng cùng một watch và vẫn xác nhận đúng chuyến đang hoạt động. Tách lựa chọn theo dõi thiết bị với lựa chọn gửi GPS lên máy chủ. Vị trí lấy một lần cho bản đồ không cung cấp chuỗi đo tốc độ. Tiếp tục dùng tốc độ trình duyệt hoặc ước tính từ chuỗi mẫu đủ chất lượng, có nhãn nguồn, không điền 0 cho tốc độ thiếu. Hết hạn hoặc không thể định vị phải hiển thị trạng thái tương ứng.
- Lần gửi GPS vẫn cần đồng ý chia sẻ, xác nhận chuyến, kết nối xác thực và mẫu hợp lệ. Dừng khi ẩn trang, kết thúc hoặc mất phiên như GPS-W02. Không lưu thêm vị trí, không đổi schema/API. Không tự mở lại quyền khi người dùng chỉ xem màn hình.
- Gate: nút và chiều cao toàn màn hình ở cỡ iPhone, đóng giữ canvas và luồng camera, trình duyệt báo hỏi lại vẫn tạo watch khi chủ động, từ chối thật có hướng dẫn, đo tốc độ không gửi GPS, dữ liệu thiếu không thành 0, kiểm tra các luồng GPS cũ và bản HTTPS.

Kiểm tra 02/12/2026: root lint, test và build đạt. Chrome fixture đạt 45 ca, thêm một lần chạy riêng với nhận diện camera bật như cấu hình iPhone. Đã xác minh bundle HTTPS đã ghép đôi, WebSocket và màn laptop. Cấp quyền gốc và đo ngoài đường trên iPhone thật chưa được kiểm chứng.
