# GPS-R · Xác nhận lại tiến độ khi GPS gián đoạn

Theo yêu cầu triển khai mục 7.3. Mẫu đầu sau khoảng trống dài có thể đẩy tiến độ một chiều lên quá xa. Tạm ngừng chỉ dẫn và đánh giá lệch tuyến, giữ vị trí dọc tuyến cuối cùng. Không sửa dữ liệu thu được, không nội suy tọa độ, không thêm API, bảng hoặc quyền.

Tại máy khách, sau hơn 8 giây giữa hai mẫu đạt chuẩn hoặc một lần mất chất lượng khi đang dẫn, đợi hai mẫu phù hợp. Hai mẫu cách nhau 0,65–8 giây, chuyển động tối đa 55 m/s cộng sai số hai điểm, cùng trạng thái trong/ngoài hành lang. Khi trong tuyến, kiểm tra cả biến thiên quãng đường dọc tuyến. Ngưỡng thử nghiệm dựa trên cửa sổ xác nhận lại và tốc độ giới hạn trong navigationProgress. Bỏ mẫu cũ, mẫu quá sát không dời cửa sổ. Nếu lại mất tín hiệu, xóa bằng chứng tạm. Không cộng dồn xác nhận đến đích hay lệch tuyến qua khoảng mất tín hiệu. Giữ giới hạn gọi HERE. Khi hết chờ, áp dụng điều kiện dẫn đường sẵn có.

Kiểm thử mô phỏng tuyến thẳng có điểm chuẩn, nhiễu nhảy tới đích, tần số cao, đi lệch thật, gián đoạn lặp lại. Đo sai số tiến độ, thời gian từ mẫu trở lại và quyết định yêu cầu tuyến. Tách kết quả mô phỏng khỏi thực địa. Chưa triển khai Kalman hoặc Dead Reckoning.
