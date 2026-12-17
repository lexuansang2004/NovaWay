# NAV-LOC01 — dùng lại vị trí chuyến đi (15/11/2026)

Yêu cầu chủ dự án: đã lấy vị trí khi bắt đầu chuyến đi thì tìm đường không được yêu cầu một thao tác lấy GPS riêng nữa. Tài liệu này bổ sung NAV-POI01 trước khi sửa code; API/DB và chính sách phí không đổi.

- Dùng mẫu mới nhất từ watch của chuyến đi hoặc lookup trên bản đồ, giữ nguyên timestamp/accuracy thật. Nếu mẫu đạt 150 m/30 giây, tính tuyến ngay, không gọi geolocation thêm.
- Nếu mẫu thiếu/cũ/chưa đủ chính xác, bấm Tính tuyến đường tự chờ lookup đang chạy hoặc yêu cầu đúng một lookup qua adapter hiện có. Trong khi chờ hiện spinner và khóa gửi lặp; khi có mẫu hợp lệ tự tính đúng một lần, không yêu cầu bấm lấy vị trí rồi tính lại. Một lần lookup vẫn có fallback/deadline hiện có, không lặp vô hạn.
- Mẫu watch mới có thể hoàn tất việc chờ; không tạo watch thứ hai, không tự bật chia sẻ hoặc ghi GPS lên máy chủ. Giữ mẫu cũ trên bản đồ trong lúc cập nhật, nhưng không coi mẫu cũ là origin hợp lệ.
- Đóng/đổi điểm đến/đổi chuyến/unmount/ẩn trang hủy ý định đang chờ; kết quả muộn không được gọi HERE. Lỗi quyền/timeout/accuracy có thông báo rõ và người dùng chủ động thử lại. Không tự mở lại prompt cấp quyền.
- UI chỉ nói đang dùng vị trí của chuyến đi khi mẫu thực sự đạt gate; không hiện nút lấy vị trí dư thừa bên cạnh mẫu hợp lệ. Tính tuyến vẫn bấm được khi mẫu cũ để thực hiện tự cập nhật. Search vẫn dùng bias 5 phút/5 km; tiến chỉ dẫn giữ gate 50 m/15 giây.
- Không sửa billing, key, ledger/cap1000/map950/nav50, transport mode, API/DB, retention hoặc camera. Không tự tính lại tuyến hay gọi HERE khi chỉ nhận GPS.

Gate: Chrome fixture tái hiện mẫu mới/cũ, watch mới trong lúc chờ, dedupe, lỗi/timeout/accuracy, đóng/đổi điểm/hide, retry và không gửi HERE trước GPS hợp lệ. Regression navigation/location/full-map; root lint/test/build. Native Computer Use quan sát dùng lại GPS hoặc tự cập nhật rồi ra tuyến thật, ghi rõ giới hạn GPS laptop và chi phí local. Không tuyên bố chạy đường đạt nếu chưa di chuyển thật.

## NAV-LOC01-R1 — Web iPhone, 01/12/2026

- Khi backend từ chối vị trí xuất phát vì dấu thời gian, lấy một mẫu hợp lệ có timestamp mới hơn mẫu đã bị từ chối rồi thử tính đúng một lần nữa. Giữ timestamp do thiết bị báo, không đổi ngưỡng tuổi/sai số. Nếu mẫu mới vẫn bị từ chối, hướng người dùng kiểm tra ngày giờ tự động trên điện thoại và laptop. Mã lỗi này được trả trước khi gọi nhà cung cấp HERE. Không tự thử lại các lỗi khác.
- Thao tác chủ động tìm vị trí trên bản đồ hoặc trong hộp tính tuyến được phép mở yêu cầu quyền gốc khi trình duyệt còn ở trạng thái hỏi lại. Giữ nhánh đã chặn và quyền tự động, giới hạn một lookup song song, trạng thái chờ có chữ và vòng quay khi bật chuyển động.
- Chọn điểm đến khác hủy yêu cầu cũ, xóa tuyến/điểm đích/ô nhập và đưa focus về ô nhập trong cùng hộp thoại. Đặt thông báo tính tuyến cạnh nút thao tác.
- Trong bản đồ toàn màn hình, nút menu ở lớp trên bản đồ. Bảng thông tin và chi tiết bản đồ mở luân phiên. Trên màn hình hẹp, các bảng cuộn trong vùng riêng giữa thanh trên và hàng điều khiển dưới. Tạm ẩn nút tìm tuyến, voice nhỏ và chỉ dẫn bên dưới trong khi mở bảng.
- Kiểm thử fixture về phạm vi thử lại, timestamp, thay điểm khi request còn chờ, spinner, mobile portrait/landscape, menu và tương tác bảng, cùng Web lint/test/build. Xác minh thiết bị iPhone riêng khi người dùng tải lại bản HTTPS nội bộ.

GPS-W02-R1 (02/12/2026) mở [bảng thông tin chuyến theo dạng toàn màn hình](JOURNEY_GPS_SCREEN.md) trên điện thoại. Chi tiết bản đồ vẫn mở từ điều khiển riêng bên dưới thanh bản đồ.
