# SAF-AHEAD01 — logic cảnh báo biển, kiểm bằng dữ liệu tổng hợp

17/11/2026. Chủ dự án yêu cầu thấy kiểm tiếp cận biển và hỏi feature đã có chưa. Sau khi xác nhận app chưa có, triển khai phần tính toán có thể kiểm bằng mẫu trước; dữ liệu thật, tích hợp LiveMap/voice và camera giữ gate riêng. Không gọi đây là SAF-DATA01 đã có pilot kiểm chứng hoặc SAF-HUD01 đã tích hợp chuyến thật. Branch `feat/route-safety-lookahead`, commit `feat: add route safety lookahead`.

## Contract trong RAM

- `SafetyRoute`: id, points `[lat,lng][]`, mỗi cạnh có roadLinkId, layer và các vehicle được phép. Catalog phải gắn đúng id và chính xác toàn bộ shape/edge metadata của route; đổi route làm catalog cũ không còn dùng được.
- `SafetyCatalog`: version, source (`fixture` hoặc `verified`), validFrom/validUntil, route và events. Fixture chỉ được đánh giá khi caller chọn mode fixture; live luôn từ chối fixture. Không tự coi một field verified là bằng chứng có quyền hay đã khảo sát: real adapter chưa triển khai, không có dataset thực phát hành trong bước này.
- `RoadSafetySource.load(route,signal)`: adapter trả catalog hoặc null. Business engine nhận dữ liệu qua interface; default unavailable trả null, không gọi HERE/network/storage. Fixture source ở QA riêng.
- `SafetyEvent`: id, label, kind (`warning`, `prohibition`, `speed_limit`), anchor(edgeIndex,fraction), roadLinkId, layer, appliesHeading, vehicles, validFrom/validUntil. Speed limit thêm limitKmh(1–200) và effectUntil anchor lớn hơn điểm bắt đầu; hết phạm vi về unknown, không tự đặt giới hạn pháp lý mặc định.
- `SafetyPosition`: routeDistanceM, timestamp, accuracyM, heading hoặc null, matched roadLinkId/layer, confidence. Đây là kết quả matcher do caller cung cấp, không phải engine tự tạo từ GPS. Vehicle car/scooter lấy từ chuyến thật khi tích hợp; preview dùng bộ chọn có nhãn mẫu.

Tất cả chỉ trong RAM. Không thêm DB/HTTP/WS/schema, raw GPS, camera, lưu file/ảnh hay policy retention. Route và catalog mẫu tự tạo, không sao chép bản đồ/biển từ bên thứ ba.

## Quy tắc mẫu chốt trước code

1. Cumulative haversine theo từng cạnh; anchor nội suy theo chiều dài cạnh. Khoảng cách phía trước = vị trí biển dọc route trừ tiến độ, không phải đường chim bay.
2. Chỉ hiển thị biển phía trước trong0–1.000m, chuẩn bị tối đa1.200m. Bắt đầu giữa vùng phải hiện đúng mét còn lại. Giữ từng id/khoảng cách của biển sát nhau, sort theo mét rồi id, không gộp mất biển.
3. Route/catalog invalid, id trùng, shape lệch, hết hiệu lực hoặc source sai mode → unavailable. Kiểm finite/range/bounds; catalog không được mutate. Một event khác xe/chiều/link/tầng không được áp; heading của biển so với hướng cạnh tại biển, không so với hướng xe hiện tại ở một khúc cua xa.
4. Position phải mới≤15s, không tương lai>1s, accuracy≤50m, confidence≥0,9, link/layer khớp cạnh hiện tại và hướng xe lệch hướng cạnh≤45°. Thiếu/mơ hồ → uncertain, không đưa biển hoặc current limit như chắc chắn. Các ngưỡng này là gate kiểm tổng hợp tạm thời, chưa chứng nhận matcher/GPS thực, không suy ra làn.
5. Giới hạn hiện tại chỉ trong vùng hiệu lực đã khai báo. Giới hạn sắp tới là event phía trước, không áp trước điểm bắt đầu. Các giới hạn active xung đột → unknown. Không lấy tốc độ xe/giảm tốc để suy giới hạn; không có speed sensor thật trong preview.

## Preview và gate

Entry QA riêng `apps/web/road-safety-preview.html`, import chính engine sản phẩm để kiểm bằng dữ liệu mẫu. Banner luôn ghi mô phỏng, sơ đồ tuyến không phải bản đồ đường thật, tốc độ ghi tốc độ mẫu. Có mốc1.200/1.001/1.000/800/450/qua biển, route cong, các biển sát nhau; chọn xe và các tình huống chiều ngược/đường bên cạnh/khác tầng/GPS cũ/catalog hết hạn. Trình bày tốc độ mẫu + biển viền đỏ hiện tại + giới hạn sắp tới riêng theo ảnh tham khảo; đây là màn QA, không thay giao diện chuyến owner. Vite production giữ entry index.html hiện có, không thêm preview vào build hoặc navigation người dùng. Không đổi bản đang chạy5173/DB/key/counters.

Unit phải kiểm biên1km, start-inside, polyline cong, từng biển riêng, passed, chiều/xe/link/layer, timestamp/accuracy/confidence/heading, expiry/route mismatch, current/upcoming/end/conflict, không mutate và live từ chối fixture. Chrome preview thao tác các mốc, slider/keyboard, đổi xe/tình huống, reflow; Computer Use native quan sát kết quả thực. Root lint/test/build bắt buộc. Preview/unit đạt chỉ gọi TESTED_WITH_FIXTURE; cảnh báo đường thật/biển camera/khu vực/lane/voice tích hợp còn NOT_IMPLEMENTED/NEEDS_SOURCE.
