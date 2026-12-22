# SIGN — pilot kho mốc và ảnh đường bộ

Đã duyệt SIGN-01…13. Một luồng kiểm chứng cục bộ trước khi mở rộng lên máy chủ. Không phát cảnh báo cho người lái khi chưa xác minh tuyến, quyền dữ liệu và kiểm thử thiết bị.

* 01–02. Phạm vi Lê Lợi, TP.HCM. [Trích OSM](https://api.openstreetmap.org/api/0.6/map.json?bbox=106.682,10.819,106.686,10.821), © OpenStreetMap contributors, [ODbL](https://www.openstreetmap.org/copyright). 545 phần tử, way 126327308, không thấy khóa traffic_sign/maxspeed trong mẫu. Không suy ra đường không có biển. Mapillary chỉ nhập GeoJSON có quyền sử dụng, không sao chép ảnh. Đếm riêng điểm và đoạn.
* 03–07. Duyệt từng điểm, xác minh nguồn, loại xe, chiều, tầng, vị trí và hiệu lực. Đoạn maxspeed không tự trở thành biển. Dùng adapter RoadSafetySource và evaluateRoadSafety ở chế độ fixture cho phát lại. Chặn phát hành đến khi có đối chứng thực địa, xác nhận quyền và kiểm thử HUD/voice.
* 08–09. IndexedDB riêng cho pilot trên localhost, mốc (id, loại, liên kết đường, tầng, hướng, vị trí dọc tuyến, xe, thời gian quan sát, nguồn, hạn) tách ảnh (id, markerId, thời điểm, JPEG đã che). Camera tùy chọn, chỉ giữ crop trong RAM trước duyệt. STOP cần ba lần nhận dạng liên tiếp. Biển tốc độ, ổ gà và ngập do người kiểm tra gán. Chỉ lưu ảnh sau khi loại bỏ thông tin cá nhân, không lưu khung hình gốc. Chỉ thử khi dừng. Không có API, WS hay đồng bộ ảnh ở giai đoạn này.
* 10–11. Gộp cùng loại, đường, tầng, chiều và xe trong 8 m, giữ nhiều ảnh, từ chối tốc độ mâu thuẫn. Thử hạn biển 180 ngày, ổ gà 7 ngày, ngập 2 giờ. Tính từ lúc ghi nhận, dọn ảnh hết hạn khi mở và trong phiên. Có thể xóa thủ công.
* 12–13. Vẽ mốc trên tuyến, hiện ảnh cũ tối đa 3 giây trong 100 m trước mốc, một lần mỗi lượt, mất điều kiện thì ẩn. Không suy diễn camera đã xác nhận từ ảnh cũ. Kiểm thử dữ liệu sai, hướng ngược, trùng, hết hạn, bỏ qua điểm đã qua, lưu và xóa ảnh. Gate npm run lint, npm run test, npm run build. Thiết bị thực và triển khai ghi riêng.

## SIGN-N · Chia sẻ quan sát đã xác minh trên đoạn thí điểm

Mở rộng theo yêu cầu tiếp tục SIGN. Dữ liệu thử vẫn chỉ nằm ở trang QA. Người duyệt trong SIGN_REVIEWERS (UUID phân cách bởi dấu phẩy) chỉ gửi từng ảnh camera sau khi xác nhận thực địa, quyền sử dụng và che thông tin. Không tải ảnh từ OSM hoặc Mapillary. Chặn mặc định nếu SIGN_ENABLED khác true. Chỉ bật sau khi di trú, kiểm tra tuyến và thử thiết bị. VITE_SIGN_ENABLED=true mới mở lớp hiển thị.

- PostgreSQL sign_marks(id UUID, kind, at_m, vehicle, speed, observed_ms, expires_ms) và sign_proofs(id UUID, mark_id FK cascade, observed_ms, expires_ms, pixels bytea). Chỉ một đoạn đường đã định nghĩa trong SIGN-P, 0–85 m, một chiều, tầng mặt đường. Mỗi ảnh RGB 64×64 đã che, bỏ metadata. Khóa giao dịch khi gộp. Hết hạn không đọc được, dọn khi khởi động và định kỳ.
- JWT /sign-marks GET danh sách mốc hiện hành kèm proofId, GET /:id/preview trả ảnh mới nhất dạng RGB base64. POST dành cho người duyệt (id UUID của ảnh, kind, at, vehicle, speed, time, pixels, verified=true), trả {id} mã mốc. DELETE /:id thu hồi. Chặn sai dữ liệu 400, thiếu quyền 403, tắt hoặc thiếu 404, xung đột 409, giới hạn ghi 429.
- Thiết bị chỉ lấy danh sách khi dẫn đường. Đối chiếu hình học theo chiều, xe, GPS mới, khoảng cách dọc tuyến và độ chính xác. Không có metadata phân tầng HERE trong NavRoute nên chưa bật thực địa. Adapter chỉ vẽ mốc và thẻ ảnh 3 giây, không đặt giới hạn tốc độ hay phát âm thanh. Ảnh đến muộn không kéo dài thẻ. Không đẩy tọa độ GPS qua API này.
- Che toàn vùng người và xe phát hiện trên khung chụp, giảm độ phân giải trước khi lưu, duyệt tay bắt buộc. Bỏ ảnh khi không quét được. Giữ STOP tự động và ba loại còn lại gán tay đến khi có mô hình và bộ kiểm định. Kiểm thử quyền, xung đột, TTL, hướng, tuyến, GPS, lưu và thu hồi.

## SIGN-C · Đo độ phủ tại trang thử nghiệm

Theo mục 7.3, đối chiếu danh sách kiểm kê độc lập với danh sách nền đã rà soát từ OSM/Mapillary trước và sau khi thêm biển riêng của NovaWay. Chỉ xét biển STOP và tốc độ trên cùng đoạn thử nghiệm, chiều, tầng và loại xe đã chọn. Nhập mỗi dòng gồm vị trí dọc tuyến (m) và STOP hoặc số km/h nguyên 1–200. Dùng dấu chấm hoặc phẩy thập phân. Không chấp nhận kiểm kê rỗng, dòng sai, trùng chính xác ở bộ chuẩn hoặc quá 200 dòng. Nguồn nền rỗng chỉ dùng sau khi xác nhận. Đổi xe xóa đầu vào.

Dùng các quan sát tại chỗ còn hạn, bỏ qua mốc có nguồn bên ngoài để tránh đếm lại. Ghép một đối một theo thứ tự dọc tuyến, cùng nội dung và sai lệch tối đa 8 m. Đếm khớp, bỏ sót, trùng (bản dư trong dung sai), ngoài kiểm kê. Độ phủ bằng số khớp chia số chuẩn. Các số trùng phản ánh đầu vào trước khử trùng. Dữ liệu nhập và mẫu minh họa chỉ ở RAM, không ghi vào kho, không thay đổi lược đồ, API hay quyền. Mẫu giả lập tách khỏi mốc thật. Kiểm thử biên, ghép cạnh tranh, sai tốc độ, mẫu minh họa và tách nguồn. Không suy rộng kết quả ra toàn thành phố.

## SIGN-M

Yêu cầu ngày 21/12. Đưa ghi nhận riêng vào chuyến trên máy, tách kho QA và chưa chia sẻ. Người dùng chủ động bật mỗi chuyến. Camera sau đọc STOP, đèn (vị trí cột đèn, không lưu trạng thái làm chỉ dẫn), ba khung liên tiếp. Chỉ nhận GPS mới ≤ 3 giây, sai số ≤ 15 m, hướng hợp lệ, không đứt đoạn. Ghi tọa độ nơi quan sát, không suy ra tọa độ chính xác vật thể. Ổ gà và ngập gán tay khi dừng. Không gửi camera/GPS cho dịch vụ bên ngoài.

Adapter nhập bản trích có quyền dùng của từng nguồn (GeoJSON Point với bbox, ngày dữ liệu, loại đã chuẩn hóa). Loại trừ điểm đã biết trong 35 m. Thiếu phạm vi, bản trích quá 30 ngày hay chưa nhập thì chờ đối chiếu, không khẳng định thiếu. Xét lại khi nhập. Kho IndexedDB riêng theo tài khoản, giao dịch gộp cùng loại cùng hướng trong 25 m, giữ tối đa 5 ảnh/mốc, 500 mốc. Chỉ lưu ảnh dẫn xuất từ vùng tín hiệu màu độ phân giải thấp, bỏ khung gốc, bỏ ảnh nếu chồng người/xe. Mốc chưa xác nhận chỉ để rà soát. Xác nhận tay, xóa, tự hết hạn STOP/đèn 180 ngày, ổ gà 7 ngày, ngập 2 giờ. Không gia hạn xác nhận bằng lượt quét tự động. Không tạo API mới.

Kiểm thử kho khi mở lại, ảnh, nguồn thiếu/đã có, TTL, gộp điểm, hủy, GPS kém, tách tài khoản. Chỉ hiển thị mốc đã xác nhận trên bản đồ. Thử thẻ 3 giây trong mô phỏng, không phát cảnh báo lái xe, không dùng thay tín hiệu hiện tại.

## SIGN-CL

Chủ dự án duyệt 21/12. Mở rộng SIGN-M. Chỉ khi chủ động chia sẻ trong chuyến, gửi vị trí quan sát, sai số, thời gian, hướng, loại STOP/đèn và mặt nạ nhị phân 48×48 tùy chọn. Không gửi ảnh gốc hoặc danh tính đến nguồn bản đồ. Backend kiểm tra JWT và chuyến thuộc tài khoản, chống lặp id, giới hạn tần suất. Lỗi mạng giữ hàng đợi theo tài khoản, thử lại khi bật chia sẻ. Mốc riêng vẫn độc lập. Người dùng được thu hồi đóng góp. Không tải hay phân phối lại ảnh của bên thứ ba.

POST /api/road-memory/observe {tripId,id,kind,lat,lng,heading,accuracy,at,mask?,consent:true} trả {id,osm,mapillary,state}. Các adapter Overpass và Mapillary Graph truy vấn ô làm tròn, xét cùng loại trong 35 m. Chỉ kết luận thiếu trong kết quả khi cả hai truy vấn thành công và không khớp. Nếu một nguồn đã khớp, bỏ bằng chứng. Nếu thiếu token, lỗi hoặc trang chưa đủ thì giữ chờ và kiểm tra lại, không công bố. POST /nearby {tripId,lat,lng} chỉ trả mốc được duyệt trong 1 km, không kèm danh tính hay ảnh. POST /withdraw {id} dành cho chủ bản ghi. POST /review {id,approve} và GET /queue chỉ cho tài khoản cấu hình ROAD_REVIEWERS, duyệt thủ công trước chia sẻ. 400 dữ liệu lỗi, 401/403 sai quyền, 404 tắt hoặc không tìm thấy, 429 vượt giới hạn.

PostGIS road_observations với khóa user_id + id, geography(Point,4326), sai số/hướng/thời điểm, nguồn camera NovaWay, trạng thái từng nguồn, ảnh nhị phân, hạn 180 ngày. road_landmarks chứa vị trí đại diện sau duyệt, gộp trong 25 m cùng loại và hướng ±30 độ. Không dùng cho cảnh báo lái xe. Dọn hết hạn, kiểm thử lỗi nguồn, khớp, thiếu, gửi lại, gộp, cách ly và thu hồi. Kích hoạt ROAD_MEMORY_ENABLED=true và MAPILLARY_ACCESS_TOKEN tại máy chủ sau migration. Tách kết quả thật và mô phỏng.

## SIGN-N

Ngày 22/12/2026, chủ dự án yêu cầu thay duyệt công bố thủ công bằng đồng thuận. Áp dụng cho quan sát camera STOP và đèn giao thông có đồng ý trong chuyến, hai nguồn đều miss. Giữ nguyên luồng riêng, pending, known. Chỉ công bố mốc đủ phiếu. Không sử dụng mốc để quyết định điều khiển xe.

Thiết kế thử nghiệm: road_observations giữ bằng chứng 180 ngày. Gắn vào road_landmarks cùng loại, trong 25 m và hướng ±30° so với mốc gốc dưới khóa giao dịch. Mỗi tài khoản xác thực JWT có chuyến riêng tính một phiếu, không chứng minh mỗi tài khoản là một người khác nhau. Mốc đầu tiên cần thêm 3 tài khoản, hoặc 2 nếu tác giả đầu đạt 80/100 lúc tạo và vẫn góp phiếu. Điểm tính từ lịch sử còn hiệu lực, +10 mỗi mốc khác nhau có ít nhất 4 tài khoản đồng thuận, −10 mỗi lượt bị từ chối, giới hạn 0–100. Không cộng theo số lần quét. Điểm phản ánh đồng thuận, chưa đo độ chính xác thực địa.

Trạng thái hiệu dụng qua view PostGIS, tính lại khi đọc, thu hồi/hết hạn làm mất phiếu. Mốc cũ duyệt tay giữ nguyên tới khi hết hạn. Mốc cũ đang chờ được xử lý theo lô. API status/observe trả thêm votes, required, trust cho chủ mốc. Giữ mã review/approved tương thích, giao diện Chờ xác thực/Đã xác thực. Không cho duyệt tay vượt ngưỡng. Kiểm duyệt viên có thể từ chối bằng chứng của người khác. Test nguồn, tài khoản lặp, hướng, khoảng cách, phân loại, ngưỡng, thu hồi, hết hạn, hạ điểm và quyền, giao diện. Không tạo dữ liệu thử trên Railway.

## CAM-R và SIGN-T
Theo yêu cầu sau video 22/12. CAM-R dùng cửa sổ gần nhất đủ ổn định sau nhiễu, chỉ hiện TTC khi có bằng chứng áp sát cùng mục tiêu. Không suy ra tốc độ tương đối từ vận tốc xe mình. Giữ nguyên ngưỡng cảnh báo âm thanh cũ, tách ước lượng bổ sung khỏi điều khiển âm thanh. Kiểm tra GPS phục hồi và lệch tuyến bằng bộ hồi quy hiện có.
SIGN-T bổ sung ứng viên biển chữ T bằng đối chiếu hình học và màu trên thiết bị, không huấn luyện lại EfficientDet. Xác nhận lặp trước khi ghi vị trí quan sát, chỉ lưu khi cho phép. API và hai bảng road_observations, road_landmarks nhận thêm kind tjunction. Chỉ chia sẻ theo lựa chọn, dùng cùng quy tắc đối chiếu và đồng thuận. Kết quả thiếu nhãn từ nhà cung cấp không chứng minh ngoài đường không có biển. Chỉ giữ mặt nạ màu. Kiểm tra ảnh có và không có chữ T cùng phản hồi khi ghi, mất GPS hoặc tắt ghi.
