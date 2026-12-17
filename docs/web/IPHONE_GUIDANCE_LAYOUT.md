# NAV-HUD01-R1 — Bố cục bản đồ và chỉ dẫn trên iPhone

Yêu cầu chủ dự án ngày 02/12/2026. Bảng mở từ nút Ban ngày, Ban đêm hoặc Vệ tinh dùng cùng hành vi với bảng ⓘ trên màn hình hẹp. Trang chi tiết chiếm vùng xem, nội dung cuộn và nút Đóng cố định. Đóng trở về đúng chuyến, camera và bản đồ đang chạy. Bản rộng tiếp tục dùng bảng trong vùng bản đồ.

- Trong chỉ dẫn, Ẩn chỉ dẫn và Hiện chỉ dẫn chỉ đổi phần chữ/mũi tên hiển thị. Giọng hiện tại, tiến độ GPS, tuyến, cảnh báo an toàn và nút kết thúc giữ cùng vòng đời. Lựa chọn kéo dài trong chuyến ở tab hiện tại. Bật giọng vẫn là thao tác riêng.
- Khi hiện cả chỉ dẫn và camera, màn hình hẹp dùng một dải riêng ở ranh giới trên của bản đồ. Dải chỉ có mũi tên, khoảng cách, câu hiện tại tối đa hai dòng, nút loa và nút ẩn. Chạm nội dung mở chi tiết có các bước đầy đủ. Màn hình rộng có thêm dòng Sau đó như hiện tại. Khi ẩn, nút khôi phục nằm cạnh hàng điều khiển trên bản đồ. Cảnh báo biển, nếu có, hiển thị riêng với chỉ dẫn.
- Không tính thêm tuyến, thay đổi chính sách âm thanh, chất lượng GPS hoặc gọi HERE do thao tác hiển thị.
- Kiểm thử điện thoại dọc/ngang, camera đang bật, toàn màn hình và trả focus, thay đổi chế độ khi đang đọc, giữ canvas/track/route, cùng regression desktop, root lint/test/build và smoke HTTPS.

Kiểm tra 02/12/2026: root lint, test và build đạt. 10 ca bố cục/camera, 25 ca chỉ dẫn/cảnh báo và một lượt với nhận diện camera bật đều đạt. Đã kiểm tra bundle HTTPS đã ghép đôi, WebSocket và bản laptop. Giọng và chuyển động GPS trong ca trình duyệt dùng dữ liệu mô phỏng.
