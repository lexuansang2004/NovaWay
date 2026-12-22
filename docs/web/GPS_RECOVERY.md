# GPS-R · Xác nhận lại tiến độ khi GPS gián đoạn

Theo yêu cầu triển khai mục 7.3. Mẫu đầu sau khoảng trống dài có thể đẩy tiến độ một chiều lên quá xa. Tạm ngừng chỉ dẫn và đánh giá lệch tuyến, giữ vị trí dọc tuyến cuối cùng. Không sửa dữ liệu thu được, không nội suy tọa độ, không thêm API, bảng hoặc quyền.

Tại máy khách, sau hơn 8 giây giữa hai mẫu đạt chuẩn hoặc một lần mất chất lượng khi đang dẫn, đợi hai mẫu phù hợp. Hai mẫu cách nhau 0,65–8 giây, chuyển động tối đa 55 m/s cộng sai số hai điểm, cùng trạng thái trong/ngoài hành lang. Khi trong tuyến, kiểm tra cả biến thiên quãng đường dọc tuyến. Ngưỡng thử nghiệm dựa trên cửa sổ xác nhận lại và tốc độ giới hạn trong navigationProgress. Bỏ mẫu cũ, mẫu quá sát không dời cửa sổ. Nếu lại mất tín hiệu, xóa bằng chứng tạm. Không cộng dồn xác nhận đến đích hay lệch tuyến qua khoảng mất tín hiệu. Giữ giới hạn gọi HERE. Khi hết chờ, áp dụng điều kiện dẫn đường sẵn có.

Kiểm thử mô phỏng tuyến thẳng có điểm chuẩn, nhiễu nhảy tới đích, tần số cao, đi lệch thật, gián đoạn lặp lại. Đo sai số tiến độ, thời gian từ mẫu trở lại và quyết định yêu cầu tuyến. Tách kết quả mô phỏng khỏi thực địa. Chưa triển khai Kalman hoặc Dead Reckoning.

## GPS-G · Kiểm tra trước khi áp dụng
Sau hơn 8 giây không có điểm hợp lệ, tạm ngừng dẫn đường. Khi nhận điểm cách điểm trước hơn 8 giây hoặc sai số trên 50 m, bỏ vệt hiển thị và mốc ước lượng vận tốc cũ. Giữ quy trình GPS-R. Mất Internet riêng lẻ không ngắt đo. Chỉ đồng bộ phép đo thực khi có sự đồng ý.

Chạy ngoại tuyến trên dữ liệu Seattle của Newson và Krumm. Mỗi cửa sổ 15 mẫu liên tục 1 Hz dùng 8 điểm quá khứ, che 5 điểm tiếp theo rồi dành 2 điểm để kiểm tra phục hồi. So sánh giữ nguyên vị trí, ngoại suy vận tốc gần nhất, Kalman vận tốc không đổi và Kalman ghép đoạn đường gần theo hướng. Không dùng lộ trình đáp án. Đo khoảng cách tới GPS bị che, không coi GPS là tọa độ chuẩn tuyệt đối.
Ngưỡng nội bộ đề xuất cho toàn dải 1–5 giây tại từng bước là giảm sai số trung bình ít nhất 20% so với giữ vị trí và P95 không quá 15 m. Khi trở lại phải xác nhận bằng hai mẫu tốt trong 2 giây ở 1 Hz, loại điểm nhảy đơn lẻ. Kiểm tra dừng, đổi hướng và khoảng trống dài. Nếu trượt bất kỳ điều kiện nào, giữ mô hình ở phòng thử nghiệm. Không ghi điểm suy ra vào lịch sử, bộ nhớ đường hay dùng để phát cảnh báo.

### Kết quả 21/12/2026
Nguồn [Newson và Krumm, Seattle](https://www.microsoft.com/en-us/research/publication/hidden-markov-map-matching-noise-sparseness/). Chạy Python 3.10+ với locale ngày tháng tiếng Anh, lệnh `python apps/web/scripts/gps_gap.py THU_MUC` chứa gps_data.txt và road_network.zip. Loại 4 cửa sổ không liên tục. DR dùng vận tốc từ hai điểm cuối, chưa ghép IMU. KF lọc riêng từng trục. MM chiếu lên đoạn đường theo khoảng cách và độ phù hợp hướng, chưa xét liên thông. Cột pass chỉ xét từng mốc. Đối chiếu hai điểm cuối là kiểm tra vận tốc biểu kiến của dữ liệu, thời gian phục hồi của ứng dụng được thử riêng trong navigationRecovery.spec.ts với điểm giả lập.

```text
Windows 498 of 502
seconds method mean_m p95_m max_m gain_pct pass
1 hold 10.26 27.49 31.29 0.0 False
1 DR 1.42 3.71 5.56 86.13 True
1 KF 2.22 6.5 16.85 78.34 True
1 KF+MM 3.42 8.98 30.04 66.66 True
2 hold 20.6 54.92 61.26 0.0 False
2 DR 2.81 6.23 16.87 86.37 True
2 KF 3.88 11.56 33.84 81.19 True
2 KF+MM 4.59 12.65 38.99 77.74 True
3 hold 30.78 82.48 92.55 0.0 False
3 DR 4.6 11.12 32.69 85.06 True
3 KF 5.98 18.46 54.99 80.57 False
3 KF+MM 6.12 17.72 54.99 80.11 False
4 hold 41.04 108.82 122.59 0.0 False
4 DR 6.81 17.16 52.17 83.41 False
4 KF 8.45 26.07 79.18 79.4 False
4 KF+MM 8.48 26.58 91.41 79.34 False
5 hold 51.22 135.35 153.81 0.0 False
5 DR 9.41 25.98 74.76 81.63 False
5 KF 11.37 35.85 106.27 77.8 False
5 KF+MM 11.03 36.01 106.91 78.48 False
Return pairs within 55 m in 1 s 498
stop 5s hold/DR/KF errors 0.0 50.0 50.09
turn 5s hold/DR/KF errors 50.0 70.71 70.78
reverse 5s hold/DR/KF errors 50.0 100.0 100.09
```

Không mô hình nào đạt đủ năm mốc. Không bật dự đoán. GPS-R giữ tiến độ khi chờ, thử nghiệm mô phỏng nhận lại sau 1 giây từ mẫu tốt đầu tiên, loại một điểm nhảy tới đích. Chưa có kết quả thực địa tại Việt Nam.

GPS-RT. Sau 61 giây không có vị trí, mẫu đầu chỉ là ứng viên. Ba mẫu tiếp theo xác nhận và tích lũy bằng chứng lệch tuyến. Kiểm tra riêng từ chối hạn mức và lỗi tạm thời.
