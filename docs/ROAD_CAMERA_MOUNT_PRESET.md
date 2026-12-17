# Cấu hình camera mặc định theo loại xe

Micro-step sau 1.1.7 · feat/web-default-camera-mount. Phạm vi thử nghiệm FR-TRIP-04 và FR-AR-04.

- Khi xe chưa có hiệu chỉnh từ mốc thực, tự lấy preset theo loại phương tiện trong hồ sơ chuyến. Xe máy dùng giá gắn giữa tay lái, cao 1,15 m, cách đầu xe 0,55 m. Ô tô dùng giá gắn giữa kính lái hoặc táp lô, cao 1,35 m, cách đầu xe 1,60 m. Tự điền chiều rộng từ hồ sơ xe nếu có, mặc định loại xe là 0,75 và 1,80 m khi thiếu dữ liệu.
- Phương án sơ bộ cho camera sau 1× dùng góc nhìn cạnh dài ảnh giả định 65°, góc nghiêng cảm biến còn mới và mặt phẳng đường. Phạm vi chiếu mặc định dọc mặt đất là 1–20 m cho xe máy và 2–20 m cho ô tô. Kết quả được ghi rõ là ước tính mặc định. Không lưu các hệ số giả định như một hiệu chỉnh thực. TTC sơ bộ chỉ hiện khi đủ điều kiện chuỗi quét và chuyển động sẵn có. Các ngưỡng màu theo khoảng cách, bíp và thông báo xe phía trước cần hiệu chỉnh thực.
- Chỉ dùng mặc định khi chưa có hồ sơ hiệu chỉnh đã đo; nếu hồ sơ đã có nhưng không khớp góc/camera, giữ trạng thái cần hiệu chỉnh lại. Form đo thực tự điền các thông số theo loại xe nhưng vẫn cần bốn điểm ảnh tương ứng.
- Kiểm thử phép chiếu độc lập, ảnh ngang/dọc, giới hạn góc và độ mới, nhận diện khoảng cách/TTC mặc định không phát cảnh báo khoảng cách, và chuyển sang hiệu chỉnh thực.
