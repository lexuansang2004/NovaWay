# NovaWay · Hồi quy sau chuyến thử lần hai

Baseline là web và iOS 1.1.3, iOS build 3. Clip 09:26:49 hiển thị lệch tuyến từ 01:33 tới khung cuối. Chủ dự án đã tắt Lắc để hoàn tác trong Cài đặt iOS.

## Dẫn đường và lời đọc

- Khi GPS hiện tại đủ mới và có chuỗi lệch tuyến đủ tin cậy, dùng cùng API, tọa độ GPS hiện tại, chuyến hiện tại và đích đã chọn. Không hỏi lại điểm đến. Khi thành công, cập nhật tuyến, ETA và lời đọc trong cùng chuyến.
- Giữ khoảng nghỉ tối thiểu 60 giây giữa các lượt tự động. Tối đa hai lượt trong cửa sổ 120 giây. Thay giới hạn hai lần suốt phiên bằng cửa sổ trượt. Mỗi đợt lệch có một lần thử và tối đa một lần thử lại sau lỗi mạng hoặc lỗi dịch vụ tạm thời. Lần thử lại cần bằng chứng GPS mới. Không tự gửi lại sau lỗi 429 hoặc khi hết ngân sách. Quyền truy cập, hủy yêu cầu cũ, giới hạn gateway và provider giữ theo contract đang chạy.
- Khi xác nhận lệch tuyến mà GPS đủ, chuyển sang lời báo ngắn một lần trên tuyến hiện tại. Mute/ưu tiên cảnh báo dùng bộ điều phối giọng hiện có. Không đọc bước cũ khi ngoài tuyến, đang tính lại hoặc GPS không dùng được. Lời rẽ chỉ ở mốc chuẩn bị và gần rẽ, dùng phần chỉ dẫn đầu tiên, bỏ khoảng “đi thêm” và từ loại đường lặp. Chỉ dẫn đầy đủ vẫn nằm trong chi tiết tuyến.
- Nút tính lại thủ công dùng footer cố định của bảng 50/50 cùng thông báo lỗi, để truy cập được khi xe đã dừng.

## Camera

- Loại bỏ nhãn “Xe chưa có hồ sơ giá gắn” khỏi màn hình camera. Chi tiết camera giải thích lý do chưa thể đo khoảng cách. Nếu có dữ liệu đo, nguồn kết quả chỉ báo khi hiệu chỉnh tương thích.
- Thiết bị không cảm nhận sự hiện diện của giá đỡ. Hiệu chỉnh mô tả hình học camera so với phương tiện và mặt đường. Mốc thực có thể dùng khi xe đứng yên ở khu vực kiểm soát. Lưu hiệu chỉnh đối với góc, độ cao và cấu hình camera. Từ mốc đo kiểm tra sai số theo nhiều khoảng cách, vận tốc đóng khoảng cách và đường đi giao nhau.
- Giữ TTC camera thử nghiệm. Chỉ đo khi đã đủ điều kiện. Không trừ 50 m vào số đo, không dùng một mốc 50 m làm mức nguy hiểm chung và không thêm cảnh báo theo dữ liệu video chưa xác minh.
- MediaPipe hiện có lớp vật thể đèn giao thông. Cần ảnh/clip gốc và đối chứng theo làn để xác nhận đèn, màu, độ trễ, nhiễu và báo nhầm. Hố nắp cống thấp hơn mặt đường cần dữ liệu riêng, gồm cả nắp phẳng, vạch và bóng. Dữ liệu mô phỏng không dùng để phát cảnh báo thật.

## Gate

Unit và fixture cho GPS nhiễu, lệch tuyến liên tiếp, lỗi mạng phục hồi, 429, hủy yêu cầu cũ, tuyến/ETA/giọng sau hồi phục, nút tính lại ở màn hình thấp và trạng thái khoảng cách khi thiếu hiệu chỉnh. Kiểm tra lint, test và build web/backend. Railway, iPhone/4G, nhận diện đèn/nắp cống và khoảng cách thực địa có trạng thái riêng.
