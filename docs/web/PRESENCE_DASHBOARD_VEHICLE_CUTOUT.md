# Trạng thái bạn bè, Dashboard và ảnh xe

Yêu cầu chủ dự án 02/12/2026.

- Chỉ giữ mục Quyền riêng tư trong menu tài khoản. Bạn đã chấp nhận kết bạn có thể xem trạng thái tài khoản đang hoạt động khi người đó bật quyền. Mặc định ẩn, không trả trạng thái cho lời mời chưa chấp nhận hoặc tài khoản bị chặn. Trình duyệt xác thực duy trì nhịp hiện diện theo từng tab; hết hạn sau 90 giây, đăng xuất một tab không đánh dấu cả tài khoản ngoại tuyến nếu vẫn còn phiên khác. Ẩn trạng thái chỉ ảnh hưởng công bố cho bạn bè. Tín hiệu mạng và đồng bộ GPS vẫn dùng luồng riêng.
- Dashboard đọc số chuyến bắt đầu hôm nay (giờ Việt Nam), quãng đường đã lưu cho các chuyến đó, số xe sở hữu đang chọn và cảnh báo sai lệch phương tiện đã ghi nhận hôm nay. Hàng đợi GPS giữ nguồn IndexedDB. Lỗi lấy dữ liệu khác số 0. Hiển thị rõ badge riêng theo kết nối API.
- Ảnh xe qua Web chạy mô hình phân vùng đã huấn luyện, chọn riêng lớp ô tô hoặc xe máy theo loại đã khai, mặc định chỉ giữ một xe rõ trong ảnh. Phần ngoài vùng phân loại dùng nền trung tính, không gửi ảnh gốc. Nếu mô hình không rõ, yêu cầu ảnh khác. Backend kiểm tra ảnh đã xử lý theo quy trình quyền riêng tư hiện có. Không suy ra phiên bản từ ảnh; dùng catalog theo dòng/đời/phiên bản người dùng xác nhận. Vẫn có xe mẫu nhập thủ công với provenance tham chiếu.
- Khi chuẩn bị bản Web từ một checkout mới, chạy `node scripts/local-owner/setup-road-scan.mjs` trước khi build để nạp WASM và các mô hình đã ghim. Sau khi build, kiểm tra `/local-road-scan/deeplab-v3.tflite` qua cùng origin với trang đăng ký xe.
- Kiểm thử nhiều tài khoản dùng dữ liệu QA cách ly, các bản nháp Email/SMS không gửi ra ngoài và dùng địa chỉ thử nghiệm cho người nhận.

## Số phút từ lần hoạt động cuối trong Danh bạ (03/12/2026)

- `account_contact_cards.presence_last_seen_at` lưu một mốc hoạt động gần nhất do máy chủ xác nhận. Migration lấy mốc gần nhất từ `account_presence` nếu có. Nhịp hiện diện cập nhật mốc. Đóng phiên cập nhật mốc khi phiên vừa còn hoạt động. Các phiên khác tiếp tục quyết định trạng thái online trong cửa sổ 90 giây.
- `GET /api/connections` trả `online` theo quyền hiện có và `offline_minutes` là số nguyên đã làm tròn xuống khi ngoại tuyến và có mốc. Giá trị `null` áp dụng khi thiếu mốc, đang online hoặc người kia tắt quyền. Không gửi mốc giờ chính xác hay dữ liệu phiên. Lời mời và tài khoản bị chặn không nhận thêm thông tin hoạt động.
- Danh bạ đặt nhãn cạnh tên. `Online` có chấm xanh. `Offline cách đây N phút` dùng nhãn viền và chấm dịu, dưới một phút có nhãn tương ứng. Trạng thái có chia sẻ nhưng chưa có mốc hiển thị `Offline`. Khi người kia tắt chia sẻ, ẩn nhãn. Đồng bộ GPS vẫn dùng tín hiệu riêng.
- Kiểm thử chọn quyền trên hai tài khoản, đăng xuất khi còn phiên thứ hai, đóng phiên cuối, một mốc cũ nhiều phút, lời mời và hiển thị ở viewport điện thoại. Trạng thái trên thiết bị thật được xác minh riêng.

## Hiện Offline chủ động và cập nhật giữa các phiên (03/12/2026)

- Quyền riêng tư cho chọn `automatic` (theo phiên đang hoạt động), `offline` (hiện Offline từ lúc chọn), và `hidden` (ẩn cả nhãn lẫn số phút). Giữ lựa chọn hiện có của tất cả tài khoản. Lưu mốc `account_contact_cards.presence_offline_since_at` khi vào `offline`. Chọn lại cùng chế độ giữ mốc đã lưu. Phiên và đồng bộ GPS tiếp tục độc lập.
- `GET/PATCH /api/connections/presence-preference` trả thêm `mode`. PATCH mới nhận `mode`. PATCH cũ với `visible` vẫn ánh xạ true sang tự động, false sang ẩn. Danh bạ vẫn chỉ trả `online` và `offline_minutes` theo HTTPS, tính phút cho chế độ Offline từ mốc đã lưu. Lời mời, tài khoản bị chặn và người ngoài quan hệ không được thấy trạng thái.
- Socket.IO `/realtime` cho phép phiên đã xác thực gửi `presence:watch` để nhận `presence:ready` và `presence:changed`. `presence:changed` không có dữ liệu tài khoản. Chỉ phòng của những bạn bè đã chấp nhận và không bị chặn nhận tín hiệu sau khi giao dịch lưu thành công. Danh bạ đọc lại HTTPS khi nhận tín hiệu kể cả lúc cửa sổ mất tiêu điểm. Khi trang đang hiển thị, kiểm tra định kỳ mỗi 6 giây để cập nhật phút và dự phòng nếu WebSocket mất kết nối.
- Gate gồm hai phiên mở song song, chuyển tự động sang Offline và ẩn mà phía xem không bấm/tải lại trang, số phút tăng sau một phút, kéo dài mốc khi nhấn lại cùng chế độ và giữ nguyên quyền đã lưu của dữ liệu cũ.
