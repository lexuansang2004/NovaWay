# NAV-BUD02 — ngân sách chỉ đường riêng (15/11/2026)

Yêu cầu được chủ dự án chốt: sửa giới hạn đang chặn chỉ đường, tiếp tục kiểm Chrome và chỉ dùng phần miễn phí HERE. Đây là thay đổi policy local mới, thay thế yêu cầu giữ cap500 của các bước cũ; không cho phép reset số đã dùng, đổi billing/gói hoặc mở không giới hạn.

## Căn cứ trước code

Computer Use đọc Usage do chủ dự án mở: current month01–15/11, current monthly cost0,00USD, không lọc riêng app/subscription. Kết quả500 giao dịch: raster488,metadata8,geocode1,car1,scooter2; khớp ledger500/nav4. Usage có thể trễ2 ngày và không phải hóa đơn. Subscription Base Plan hiện có cùng bậc0 giá: raster/geocode/car tới30.000 tháng, scooter tới5.000 (đã đọc tại portal15/11 trong NAV-W01). Không dùng Quantity0 trong danh mục thay usage. Không dựa nguồn thứ ba hoặc Limited Plan đã ngừng cho quyết định chi phí.

## Policy local cố định

- V1 cũ vẫn chỉ nhận đúng500 tổng/20nav, không tự nâng khi startup. V2 mới chỉ nhận đúng1000 tổng,950 map (tile+copyright),50 navigation (geocode+route). Map không dùng phần50 riêng của navigation dù nav chưa dùng hết. Mỗi outbound vẫn reserve trước, không hoàn timeout/abort, không auto retry/search/reroute, không reset theo ngày/tháng.
- Migration duy nhất có chủ đích sau kiểm usage: giữ nguyên used500,navUsed4,createdAt và keyHash; ghi version2/limit1000/mapLimit950/navLimit50. Do đó còn500 lượt tổng, gồm tối đa454 map và46 nav. Đây là trần local rất thấp hơn bậc miễn phí đã đối chiếu, không phải cam kết về toàn tài khoản hoặc việc dùng key ngoài NovaWay.
- Công cụ migration kiểm đúng key-hash/v1/counters, từ chối file lock hoặc writer đang hoạt động; backup nguyên ledger trước, atomic replace; không tạo/reset ledger thiếu. Phải dừng đúng PID gateway đã xác minh và khởi động lại với khóa cũ. Không đổi database, schema, account, credential, HERE service hoặc định dạng API sản phẩm.
- Gateway fail-closed với version/limit/counter không hợp lệ; kiểm navUsed<=used và used-navUsed<=mapLimit. Đồng thời vẫn chặn tổng và từng phần. Lock một writer và cache theo header giữ nguyên; không lưu đích/query/GPS/response route.
- Phân biệt429 cap local với429 upstream bằng header nội bộ do gateway gắn cho cap; provider trả mã hiện có NAV_BUDGET_EXHAUSTED chỉ cho cap, RATE_LIMITED cho upstream. UI cũ tiếp tục hiểu hai mã; không tạo retry tự động hoặc khóa budget sai khi provider chỉ hạn chế tần suất.

## Gate / triển khai

Unit v1 giữ nguyên giới hạn; v2 map đầy vẫn gọi được nav, nav đầy vẫn gọi được map trong phần riêng, cả hai cùng hết dừng, restart không xóa counters, malformed/missing ledger/key/lock từ chối. Migration không giữ request/GPS và không hạ used/nav; backup/atomic/second migration từ chối. Adapter429 đúng mã, root lint/test/build, Chrome regression và thực tế chọn đích/tính tuyến sau restart. Không fake GPS/camera/quyền vào tài khoản chủ; nếu laptop vẫn sai số>50m thì chỉ kiểm xem tuyến, không nhận chạy đường PASS.

Chi phí portal sau probe có độ trễ; theo dõi counter local để chặn cứng. Không bật traffic/time-aware/toll/speed-limit/EV, cloud TTS, thanh toán hoặc dịch vụ chưa xác nhận. Không lấy mock route làm tuyến thật. Nguồn chính: [Usage HERE](https://platform.here.com/management/usage), [subscription đang dùng](https://listings.here.com/account/subscriptions), [HERE pricing](https://www.here.com/get-started/pricing). Không đưa ID tài khoản/app, key, invoice hay tọa độ vào tài liệu.

## Kết quả triển khai / xác minh 15/11/2026

- Đọc lại chính subscription đang dùng qua Computer Use: scooter0–5.000,car/geocode/raster0–30.000 đều USD0. Usage0USD/500 khớp ledger. Không chọn dịch vụ/gói/thanh toán mới. Migration có backup giữ used500/nav4,createdAt,keyHash; không khởi tạo lại. Wrapper gateway chuyển budget marker qua header; restart đúng PID API/gateway đã kiểm script/port, DPAPI/DB giữ nguyên.
- Root lint/test/build exit0, web324/backend331 (45 suites);6 ca mới gồm cả ma trận marker429. Chrome160/160 từ MAP-LOC02 trên cùng frontend, không cộng với các lượt trước. Native chạy sau backend restart mới, không giả transport hoặc GPS.
- Native tìm tên trường bằng geocode trả locality sai; không chọn kết quả này. Tìm địa chỉ công cộng cụ thể đúng, lấy lại GPS68m, tính tuyến HERE thật thành công: scooter/xe máy4,1km/10phút,43 bước. Bấm Bắt đầu mở toàn map/tuyến và tự watch local; GPS chưa đạt50m giữ chờ đúng, không tự chia sẻ hoặc kết thúc trip. Spinner trong dialog cũng đã nhìn thấy trên GPS thật.
- Trong lượt hiện tại có2 geocode+1routes mới; tổngNAV4→7, trần50, còn43. Ledger tổng508 trước thử→525 sau tính tuyến (gồm raster); map518/950. Không tăng/reset lại sau migration. Usage có thể trễ2 ngày nên không nhận đây là hóa đơn cuối; trần fixed và những hoạt động ngoài key/gateway vẫn là giới hạn của kiểm soát local.
- Fingerprint21 bảng và2 key files khớp baseline. Không ghi GPS giả/ảnh mặt hoặc dữ liệu tuyến vào DB. Evidence riêng `C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/here-reserved-budget-20261115` có activation,backup wrapper,root gates,native metadata và integrity; không chứa query/origin/response route trong Git.
- Kết quả PASS có phạm vi: budget/migration/real address route/desktop start. Chạy đường/GPS tốc độ thật/terrain và tìm theo tên POI chưa PASS; POI cần sửa ở micro-step riêng. Checkout D: không chạm, chưa push/PR/merge.
