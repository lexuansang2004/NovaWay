# MAP-W02 — kiểm bản đồ Chuyến đi (12/11/2026)

Phạm vi và AC: [WEB_IMMERSIVE_TRIP_MAP.md](WEB_IMMERSIVE_TRIP_MAP.md). Người thực hiện: Codex; chưa có review độc lập.

## Lỗi HERE đã xác nhận

Gateway cục bộ nhận `apiKey=local-budget-proxy`. Bản web trước đó dùng `local-gateway-placeholder`, request tương ứng trả HTTP 400. Cùng gateway, metadata và tile đại diện dùng đúng mã trả HTTP 200; parser sản phẩm đọc thành công đủ ba style. Code tạo URL nay chọn mã công khai cố định khi origin là `/here`, bao gồm khi đầu vào là giá trị giữ chỗ cũ. Unit kiểm cả ba đầu vào và giữ cách mã hóa key khi truy cập origin HERE chính thức.

Không thay key thật, account, subscription, server gateway allowlist hoặc ledger 500 request. Kiểm thật đi qua gateway có đếm ngân sách. Không reset ledger.

## Bố cục và hành vi

Canvas là nền toàn vùng ứng dụng trên route Chuyến đi. Menu drawer áp dụng cả desktop; các route khác giữ sidebar/header hiện hành. Thông tin và điều khiển GPS được thu gọn mà không unmount watcher. Điều khiển kết thúc nổi giữa dưới, vẫn xác nhận, dừng GPS và đối chiếu kết quả không rõ qua API cũ. Tốc độ giữ nguồn thật hoặc dấu gạch khi thiếu dữ liệu. Nhãn bản đồ và điều khoản vẫn truy cập được.

Fixture mới đo canvas so với viewport ở 320×568, 390×844, 844×390 và 1280×720; đo vị trí nút, vùng chạm, không chồng HUD tốc độ và nút kết thúc, giữ canvas khi hủy/menu, Escape/focus và không tự gửi POST. Các fixture GPS, mất kết nối, timeout, retry, resize container và chữ lớn được chỉnh thao tác để mở thẻ/menu khi cần; không bỏ assertion nghiệp vụ. Bài giữ ảnh nền so sánh vùng raster cố định vì thông báo nổi thay đổi độc lập với canvas.

## Bằng chứng

| Lớp kiểm | Kết quả |
| --- | --- |
| Root lint | PASS; hai warning Fast Refresh đã có |
| Root unit | PASS: web 278, backend 262 |
| Root build | PASS; cảnh báo bundle lớn đã có |
| Kiểm HERE qua gateway thật | Metadata 200, tile PNG 200, parser hợp lệ |
| Fixture toàn web cuối | PASS: 391/391, 4 worker, retries 0, 3,3 phút |
| Giao diện Chrome thật cuối | Chưa có bằng chứng UI Chrome tại thời điểm đóng gói; kiểm bàn giao tách với fixture |

Các lượt phát triển trước có lỗi do locator còn dùng bố cục cũ, helper mở thẻ trước khi route sẵn sàng, và thay đổi kích thước container/cỡ chữ. Đã giữ log riêng, không cộng chúng vào lượt cuối. Một lượt kiểm rộng bị dừng trong quá trình thay đổi mã và không được tính là gate. Lượt sạch cuối chạy riêng sau khi kết thúc build, không retry, bốn worker. Lượt hai worker trước đó có một ca camera/unmount còn tìm link Dashboard trong menu đang ẩn (390 PASS, 1 FAIL); đã sửa thao tác mở menu và dừng đồng hồ thu khung trong riêng ca unmount, chạy riêng đạt rồi chạy lại toàn bộ 391/391. Không dùng kết quả fixture để tuyên bố nhận diện mặt thật, tốc độ di chuyển hoặc kiểm iPhone đã đạt.

Log ngoài Git: `immersive-release-lint.log`, `immersive-release-test.log`, `immersive-release-build.log`, `immersive-final-regression.log`. Không lưu tọa độ cá nhân, ảnh camera hoặc API key trong báo cáo này.
