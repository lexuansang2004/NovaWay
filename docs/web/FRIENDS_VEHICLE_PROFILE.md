# Bạn bè an toàn và hồ sơ xe cho chuyến đi

Yêu cầu chủ dự án 02/12/2026. Phạm vi Web đang thử nghiệm.

- Danh bạ giữ tên công khai do người đó thiết lập và hiển thị thêm tên gợi nhớ được người xem lưu theo tài khoản/trình duyệt. Hai loại tên kiểm tra ký tự và độ dài. Dữ liệu khai báo trong hồ sơ cá nhân chỉ xuất hiện trong luồng riêng, giữ nguyên trạng thái đối chiếu hiện có. Chỉ đánh dấu xác minh căn cước khi có nguồn đối chiếu có thẩm quyền.
- Trang An toàn thêm được bạn đã chấp nhận kết bạn bằng mã tài khoản. Tùy chọn trên danh bạ của từng người mặc định tắt, chỉ cho bạn đã kết bạn lấy email khi chủ email đồng ý. Khi thư điện tử được thu hồi hoặc quan hệ không còn khả dụng, ứng dụng đọc lại quyền trước khi mở bản nháp. Quyền nhận SOS, vị trí, báo đã đến vẫn do người gửi chọn. Có thể thêm địa chỉ liên lạc thủ công do người dùng đã biết.
- Xe web mới chọn/chụp ảnh chuẩn bị trước khi lưu. Giữ tương thích API và xe cũ. Ảnh upload xử lý trong RAM, kiểm tra chân dung và loại metadata trước lưu riêng theo xe. Ảnh minh họa do chủ dự án cung cấp mang nhãn tham chiếu. Có hồ sơ kích thước, phiên bản, đời xe, màu và thông số tùy dữ liệu. Tra cứu catalog có nguồn theo dòng/đời/phiên bản, kết quả do người dùng chọn và rà lại trước lưu; không suy ra kích thước xe cụ thể từ một ảnh. Thiếu nguồn để tự điền thì giữ trống cho người dùng xác nhận.
- Sơ đồ sử dụng góc từ la bàn/GPS và ảnh nhìn từ trên nếu có. Hình bên hông hoặc ảnh minh họa dùng làm ảnh hồ sơ. Màu xe có thể áp dụng cho biểu tượng mặc định.
- Ước tính thời gian tiếp cận trong Web là tính năng thử nghiệm có điều kiện, dựa trên chuỗi vật thể đo bằng camera đã hiệu chuẩn và kích thước xe đã xác nhận. Hiển thị cảnh báo thử trực quan trong đoạn thẳng đủ chất lượng. Bỏ kết quả khi camera đổi góc, mất dấu, không đo được vận tốc tương đối hoặc đối tượng nằm ngoài hành lang xe. Không gắn nhãn xác minh thực địa hay dùng điều khiển xe.

## Xác minh local

- Lint, build, 1.743 kiểm thử Web, 361 kiểm thử API và 2 kịch bản trình duyệt cho bản này đều đạt. Dữ liệu kiểm thử xác nhận chỉ dùng email bạn bè khi cấp quyền, tên gợi nhớ riêng, ảnh xe là bước bắt buộc cho xe mới qua web và TTC thử nghiệm dùng tốc độ tiếp cận đo được.
- Đã áp dụng migration bổ sung và lưu đúng một ảnh tham chiếu Nouvo đã được kiểm tra vào cơ sở dữ liệu local. Giá trị kích thước thực tế và thông số giá gắn/chụp của xe này chưa có.
- Bản API mới chạy tại 127.0.0.1:3019 và laptop phục vụ bundle mới tại localhost:5173. Sau khi Wi‑Fi cấp 192.168.1.14, bản iPhone được dựng ở cổng 8443 cùng hồ sơ TLS mới ở cổng 8082. Kiểm tra từ laptop đạt xác thực TLS, ghép nối, WebSocket, tài nguyên camera và ba màn hình; iPhone thật vẫn cần cài hồ sơ tin cậy và kiểm tra.
