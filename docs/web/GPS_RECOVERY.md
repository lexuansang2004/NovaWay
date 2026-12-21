# GPS-R · Xác nhận lại tiến độ khi GPS gián đoạn

Theo yêu cầu triển khai mục 7.3. Mẫu đầu sau khoảng trống dài có thể đẩy tiến độ một chiều lên quá xa. Tạm ngừng chỉ dẫn và đánh giá lệch tuyến, giữ vị trí dọc tuyến cuối cùng. Không sửa dữ liệu thu được, không nội suy tọa độ, không thêm API, bảng hoặc quyền.

Tại máy khách, sau hơn 8 giây giữa hai mẫu đạt chuẩn hoặc một lần mất chất lượng khi đang dẫn, đợi hai mẫu phù hợp. Hai mẫu cách nhau 0,65–8 giây, chuyển động tối đa 55 m/s cộng sai số hai điểm, cùng trạng thái trong/ngoài hành lang. Khi trong tuyến, kiểm tra cả biến thiên quãng đường dọc tuyến. Ngưỡng thử nghiệm dựa trên cửa sổ xác nhận lại và tốc độ giới hạn trong navigationProgress. Bỏ mẫu cũ, mẫu quá sát không dời cửa sổ. Nếu lại mất tín hiệu, xóa bằng chứng tạm. Không cộng dồn xác nhận đến đích hay lệch tuyến qua khoảng mất tín hiệu. Giữ giới hạn gọi HERE. Khi hết chờ, áp dụng điều kiện dẫn đường sẵn có.

Kiểm thử mô phỏng tuyến thẳng có điểm chuẩn, nhiễu nhảy tới đích, tần số cao, đi lệch thật, gián đoạn lặp lại. Đo sai số tiến độ, thời gian từ mẫu trở lại và quyết định yêu cầu tuyến. Tách kết quả mô phỏng khỏi thực địa. Chưa triển khai Kalman hoặc Dead Reckoning.

## GPS-G · Kiểm tra trước khi áp dụng
Sau hơn 8 giây không có điểm hợp lệ, tạm ngừng dẫn đường. Khi nhận điểm cách điểm trước hơn 8 giây hoặc sai số trên 50 m, bỏ vệt hiển thị và mốc ước lượng vận tốc cũ. Giữ quy trình GPS-R. Mất Internet riêng lẻ không ngắt đo. Chỉ đồng bộ phép đo thực khi có sự đồng ý.

Chạy ngoại tuyến trên dữ liệu Seattle của Newson và Krumm. Mỗi cửa sổ 15 mẫu liên tục 1 Hz dùng 8 điểm quá khứ, che 5 điểm tiếp theo rồi dành 2 điểm để kiểm tra phục hồi. So sánh giữ nguyên vị trí, ngoại suy vận tốc gần nhất, Kalman vận tốc không đổi và Kalman ghép đoạn đường gần theo hướng. Không dùng lộ trình đáp án. Đo khoảng cách tới GPS bị che, không coi GPS là tọa độ chuẩn tuyệt đối.
Ngưỡng nội bộ đề xuất cho toàn dải 1–5 giây tại từng bước là giảm sai số trung bình ít nhất 20% so với giữ vị trí và P95 không quá 15 m. Khi trở lại phải xác nhận bằng hai mẫu tốt trong 2 giây ở 1 Hz, loại điểm nhảy đơn lẻ. Kiểm tra dừng, đổi hướng và khoảng trống dài. Nếu trượt bất kỳ điều kiện nào, giữ mô hình ở phòng thử nghiệm. Không ghi điểm suy ra vào lịch sử, bộ nhớ đường hay dùng để phát cảnh báo.
