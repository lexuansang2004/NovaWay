# Camera NovaWay 1.1.6

Micro-step sau 1.1.5 · feat/web-road-camera-distance-zones. Phạm vi thử nghiệm theo PRD, FR-TRIP-04 và FR-AR-04.

- Hiện khoảng cách camera và TTC ở góc khung của xe hoặc vật thể đang được theo dõi. Dùng dấu gạch khi số đo chưa đủ điều kiện. Hỗ trợ tự lưu hiệu chỉnh từ bốn mốc đã đo cho từng tài khoản, xe và camera trên thiết bị. Dùng cùng phép chiếu mặt đường như bản trước, với mốc xa tối đa 120 m để có thể thử ngưỡng 100 m. Bỏ số đo xa khi độ phân giải vùng chiếu không đủ.
- Xe có khoảng cách đủ tin cậy trong 50 m mang khung đỏ, trong khoảng trên 50 đến 100 m mang khung vàng, kể cả khi xe mình dừng. Phát tối đa một đoạn bíp 3 giây trong một lần áp sát đỏ của mục tiêu ngay phía trước. Yêu cầu GPS còn mới, xe mình đang chạy và chuỗi ảnh đang thu hẹp khoảng hở. Mất mục tiêu hoặc đổi ngưỡng bấp bênh không lập tức gây bíp lại. Giữ khung đỏ theo số đo, độc lập với đoạn bíp.
- Khi camera nhận diện ổn định cùng một đèn chuyển đỏ sang xanh, xe mình còn dừng và xe ở ngay phía trước thực sự đi xa dần qua các ảnh đo liên tiếp, phát một lần “Xe phía trước di chuyển.” Bỏ qua khi nhiều đèn có thể điều khiển hướng đi, đèn không xác định màu, mục tiêu đổi hoặc đánh giá khoảng cách không đủ. Không dùng tín hiệu này để điều khiển phương tiện hay đổi trạng thái dẫn đường.
- Dùng hàng đợi âm thanh đang có, không phát khi camera dừng, chuyến đi kết thúc, app bị ẩn hoặc tắt âm cảnh báo. Dữ liệu hình ảnh và hiệu chỉnh cục bộ không được gửi lên máy chủ.
- Kiểm thử bốn phân vùng, đo xa không đáng tin, TTC đúng mục tiêu, bíp một lần, dừng xe vẫn hiện màu, đèn xanh khi xe trước đứng yên, xe trước chạy khi đèn còn đỏ, và chuỗi đỏ–xanh có xe trước đi tiếp.

## Hiệu chỉnh trên thiết bị

Khi đỗ xe, mở **Camera trước đường → Thông tin camera → Hiệu chỉnh khoảng cách**. Mở cảm biến rồi đánh dấu bốn mốc trên ảnh theo thứ tự gần trái, gần phải, xa phải, xa trái. Nhập khoảng cách hai hàng mốc tính theo mặt đất từ chân camera, chiều rộng hình chữ nhật, chiều cao camera, độ lệch từ chân camera tới đầu xe và chiều rộng xe. Hồ sơ được lưu riêng theo tài khoản, xe và camera.

Để thử ngưỡng 100 m, vùng mốc đo phải bao phủ khoảng cách cần kiểm tra. Một bố trí hiệu chỉnh ngắn trong nhà vẫn có thể kiểm tra xem số mét có hiện và khoá đúng mục tiêu ở cự ly gần. Ô TTC chỉ mang số khi vật thể tiếp tục áp sát theo chuyển động đo được. Hoãn nghiệm thu ngoài đường khi chưa có đối chiếu với cự ly đo thực và đèn giao thông thực.
