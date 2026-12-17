# SAF-HERE01 — Tốc độ và biển báo HERE trên tuyến

Chủ dự án ưu tiên biển giới hạn tốc độ trên bản Web và iPhone ngày 02/12/2026. Bản iPhone đang dùng HTTPS trong LAN.

- Yêu cầu Routing v8 hiện có thêm `spans=maxSpeed` và giữ vehicle mode của chuyến. Tốc độ m/s đổi sang km/h, khoảng hiệu lực bám chỉ số điểm polyline. Không lấy tốc độ di chuyển, tốc độ tối đa của xe, hay dữ liệu giao thông làm giới hạn. Khuyết số, vô hạn và giá trị lạ không hiện. Nhãn HERE theo tuyến thể hiện dữ liệu của tuyến tính trước. Dữ liệu này chưa dùng để phát giọng hoặc cảnh báo vượt tốc.
- Khi chỉ dẫn và GPS thật còn mới, sai số phù hợp, chiều di chuyển khớp đoạn tuyến, hiển thị giới hạn hiện tại theo tuyến và ưu tiên lần đổi tốc độ trước mặt trong 1 km. Không suy biển từ khoảng trống giữa hai đoạn. Không đổi giới hạn hiện tại cho tới ranh giới hiệu lực. Nguồn đã kiểm chứng trong luồng biển cũ tiếp tục được ưu tiên.
- Gateway có đường dẫn nội bộ để thử Map Attributes v8 theo `segmentRefs` có chiều, với lớp `TRAFFIC_SIGN_FCn` cố định, ngân sách chỉ đường và xác thực nội bộ. Đường dẫn giới hạn ô tô trong khi chờ xác minh phạm vi hỗ trợ xe máy. Đường dẫn tắt theo mặc định. Cần kiểm tra ánh xạ mã biển, vị trí, chiều và điều kiện áp dụng trên phản hồi thật từ Việt Nam trước khi đưa các biển lên HUD.
- Kết quả thử bằng khóa dự án với một đoạn đường công cộng ở TP.HCM trả 429 ngày 02/12/2026. Bản hiện tại bật tốc độ từ Routing. Luồng tính tuyến không gọi lớp Map Attributes.
- Cùng ngày, yêu cầu Routing thật ở chế độ xe máy tại TP.HCM trả 3 tuyến, 19 khoảng tốc độ đã chuẩn hoá và hai giá trị 50, 60 km/h. Đây là kiểm tra dữ liệu của API, chưa đối chiếu với biển thực địa.
- Kiểm thử gồm đoạn tốc độ m/s, ranh giới, thiếu dữ liệu, sai chiều GPS, hợp đồng gateway, UI bố cục iPhone và xác minh bản HTTPS.

[HERE Routing v8 spans](https://docs.here.com/routing/docs/routing-v8-span) · [Map Attributes theo path](https://docs.here.com/map-attributes/docs/map-attributes-along-a-path) · [Lớp Traffic signs](https://docs.here.com/map-attributes/docs/here-map-content-for-map-display)
