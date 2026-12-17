# GPS-W03 — đúng endpoint và trạng thái kết nối chuyến

Yêu cầu chủ dự án 14/11, tiếp tục 15/11/2026. Branch `fix/trip-realtime-endpoint`, commit `fix: align trip realtime endpoint with api`. Viết trước code.

Nguyên nhân: API riêng chạy3019, bundle dùng API3019 nhưng cả viewer và publisher mặc định WebSocket3000 khi không đặt VITE_WS_BASE_URL. Quyền thiết bị không sửa được lỗi endpoint này.

- Một cấu hình endpoint dùng chung cho HTTP và hai luồng Socket.IO. Khi không có WS override (kể cả chuỗi rỗng), lấy origin từ API base; API tương đối được giải theo origin của trang. Giữ hỗ trợ WS override khác origin và namespace /realtime. Không tự dò cổng, không hạ HTTPS hoặc bỏ xác thực.
- Viewer chỉ báo đã kết nối và join đúng trip sau connection:ready authenticated=true, không phải ngay khi mở transport. Sau reconnect phải nhận ready mới; connection:rejected dừng retry tự động và hướng dẫn đăng nhập lại. Không sửa quyền thiết bị để chữa lỗi mạng.
- Giữ gate GPS<=50m, mới<=15s, tốc độ biết/đáng tin, đúng chủ và chuyến active; volatile, không gửi bù. Nếu laptop chỉ có vị trí gần đúng hoặc thiếu tốc độ, phải nói đúng tình trạng; kết nối thành công không đồng nghĩa có mẫu đủ chuẩn.
- Hai nút bản đồ giữ hành vi: tâm ngắm theo vị trí phương tiện từ máy chủ, bị khóa khi chưa có; mũi tên xin vị trí mới của thiết bị chỉ để xem. Thêm chú thích/title và mô tả trong chi tiết bản đồ, giữ viewport đầy đủ và nút44px.
- Unit kiểm endpoint mặc định/API3019, relative/HTTPS/trailing slash/override. Browser fixture kiểm viewer lẫn publisher tại API port khác3000, chờ ready/reconnect/reject, GPS/broadcast, hai nút và bố cục; không gọi HERE thật. Root lint/test/build. Sau đó nạp runtime qua gateway ngân sách cũ, kiểm Chrome và kết nối thực. Không đưa tọa độ hoặc credential riêng vào báo cáo; không ghi GPS tổng hợp vào DB chủ dự án.

## Kết quả 15/11/2026

- Root lint/test/build exit0; web303/backend306. Chrome fixture109/109 retries0 ở API fixture5319, WS override rỗng; sau khi thêm nhãn kết nối chạy lại nhóm GPS16/16 (nhóm con của109) và đủ root gates. Nhóm xác thực22/22 thuộc DRIVER-W03, không cộng các layer thành số test sản phẩm. Cảnh báo Fast Refresh/chunk-size có sẵn.
- Probe thật:3000 không có transport;3019 (cả localhost/127.0.0.1) nhận kết nối và từ chối JWT tổng hợp không hợp lệ. Không gửi location:update vào runtime riêng bằng dữ liệu tổng hợp.
- Bundle local `index-5R8tzYkU.js` được kiểm không chứa HERE key thật và nạp qua gateway cũ, không restart backend/migrate/reset ngân sách. Một lượt Reload native bị công cụ chặn URL confidence; không coi là đã nạp thành công. Ở lượt tiếp theo Chrome đã có nhãn/title mới; agent mở Thông tin chuyến đi và quan sát “Đã kết nối trực tiếp với máy chủ.”, xác nhận phiên thật đã qua ready. Không cần thao tác Reload lại.
- Native Chrome zoom110%: bật chia sẻ, nhận vị trí thiết bị sai số69–70m và tốc độ chưa biết; bộ lọc giữ lần phát0. Dừng chia sẻ hiện đúng trạng thái, chuyến vẫn active. Mũi tên tìm vị trí mới, cập nhật thời điểm; tâm ngắm bị khóa vì chưa có vị trí phương tiện từ máy chủ, mô tả hai nút xuất hiện đúng. Mở xác nhận kết thúc rồi chọn Giữ chuyến đi, không kết thúc thật. Menu mở và Escape đóng, bản đồ trở lại toàn vùng. Không thu camera hoặc cố tình khóa tài khoản thật;429 vẫn được kiểm bằng fixture tổng hợp.
- Fingerprint9 bảng riêng cùng2 file khóa khớp baseline mới trước/sau. Không export hàng dữ liệu, tọa độ, mật khẩu hoặc JWT. Baseline này đã bao gồm chuyến thứ4 do người dùng tạo trước lượt kiểm. Checkout D: giữ nguyên thay đổi Swift có sẵn.
- HERE416/500 trước/sau, remaining84; không đổi gói/khóa/quyền/trần. Evidence ngoài Git: `journey-reliability-20261115`, gồm root logs, browser JSON, deployment hash, integrity-result và native-verification. Đây là kiểm kết nối/luồng UI thực; chưa chứng minh tọa độ đúng thực địa, GNSS/tốc độ khi di chuyển, nhận diện người thật hoặc terrain mesh.
