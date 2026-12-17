# SAF-DATA03 — nhập ứng viên biển báo và kiểm replay

17/11/2026. Chủ dự án đồng ý SAF-DATA02 và yêu cầu tự làm/kiểm, đổi cách khi không đạt. Branch `feat/road-safety-source-import`, commit `feat: import road safety source candidates`. Đặc tả trước code; không đổi HTTP/WS/DB.

## Đầu ra

- Import thuần snapshot OSM JSON hoặc Mapillary GeoJSON thành `SafetyCandidateBatch`: source, fetchedAt, attribution, candidates, rejected, truncated. Candidate khác hoàn toàn `SafetyCatalog`; không có field verified hoặc hàm tự chuyển thành cảnh báo live.
- Candidate: sourceId, sourceUrl, geometry `[lat,lng][]`, description, limitKmh hoặc null, travelHeading hoặc null, issues[] và observedAt hoặc null. SourceId gồm loại đối tượng để node/way không đụng ID. Không tải ảnh/thumbnail, không dùng free text làm HTML. Thiếu đường/xe/tầng/hiệu lực luôn có issue, không suy đoán.
- OSM: node/way/relation có traffic_sign, traffic_sign:forward/backward hoặc maxspeed/biến thể. Way giữ geometry; center không thay geometry. direction góc ở node biển là hướng mặt biển → +180° ra chiều xe; forward/backward chỉ đổi được khi biết geometry way; mơ hồ thì null. Có conditional/vehicle/lanes → issue, không ép thành một giới hạn chung. maxspeed số km/h, kph và mph chuẩn hóa; none/signals/variable/invalid → null. Missing/invalid timestamp → null và issue. Relation không đủ geometry đường đơn → không tự nhận vùng hiệu lực.
- Mapillary: GeoJSON point download có id/geometry hợp lệ; `[lng,lat]` nguồn đổi rõ sang `[lat,lng]`. Classification là quan sát, không suy hiệu lực/biển phụ. Hướng ảnh/compass không thay hướng tác dụng biển. Không gọi API/lấy token vì quyền phân phối chưa kiểm được.
- Giới hạn: xét tối đa5.000đối tượng và2.000candidate; geometry≤2.000điểm; shape/coords/range/id/duplicate checked, rejected/truncated rõ; không mutate, không đổi thời điểm quan sát cũ thành mới.

Làm rõ khi kiểm17/11: timestamp metadata OSM là ngày sửa đối tượng, không chứng minh ngày khảo sát biển. Importer giữ observedAt=null cho OSM tới khi có bằng chứng khảo sát riêng; không đổi timestamp edit thành observation. ID OSM phải là số nguyên dương an toàn, khác id feature Mapillary có thể là chuỗi. Kiểm thực sự engine từ chối candidate batch, không chỉ kiểm thiếu field events.

## Dữ liệu thật để đánh giá

Một truy vấn Overpass chỉ đọc, bbox công cộng Gò Vấp10.815–10.860,106.650–106.700, tag traffic_sign/maxspeed, timeout25s/maxsize5MiB/response≤10MiB; không tọa độ owner/key/billing hoặc auto retry. Raw snapshot và manifest URL/query/time/hash ở evidence local, không commit raw dataset/ảnh. Nếu lỗi hoặc thiếu dữ liệu ghi kết quả thật, không lấp bằng fixture. OSM attribution/ODbL hiện trong phần nguồn, tách catalog tổng hợp; chưa ghép vào HERE production.

## QA và replay

Entry QA hiện có hai tab: Tiếp cận biển mẫu / Kiểm nguồn. Nguồn đọc snapshot local cùng origin; không public API browser/polling. Hiện số ứng viên/chưa đủ điều kiện, nguồn/time/attribution; thiếu snapshot có lỗi/nút thử lại có chủ đích. Không có nút duyệt/phát hành giả.

Đọc snapshot local có deadline10giây, hủy khi rời tab và báo lỗi khi hết hạn; không để spinner chờ vô hạn hoặc tự gửi lại. Chrome kiểm cả response treo và nút thử lại.

Replay mẫu50km/h theo thời gian đã trôi, cập nhật vị trí mô phỏng mới; pause/reset/về cuối dừng. Hidden dừng, không nhảy xa khi quay lại. Tự chuyển1001→1000, từng biển gần nhau, đổi current tại điểm hiệu lực; giữ banner mẫu. Không camera/GPS/voice thực trong bước nhập.

## Acceptance/gate

Unit OSM node/way/variant/unit/unknown/direction/conditional/invalid/duplicate/bounds; Mapillary point và không nhận compass thành travelHeading; candidate không được engine nhận như catalog. Chrome tab/loading/error/retry/attribution/replay/pause/reset/hidden/distance/current/upcoming. Native Computer Use quan sát replay và nguồn thật nếu tải được. Root lint/test/build bắt buộc. Tải dữ liệu thành công chưa phải nguồn được kiểm chứng; chỉ triển khai importer/QA đạt, LiveMap chờ reviewed source/matching/voice integration riêng.
