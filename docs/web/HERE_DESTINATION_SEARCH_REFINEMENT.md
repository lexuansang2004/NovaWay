# NAV-POI01 — tìm tên địa điểm đúng ngữ cảnh (15/11/2026)

Trong kiểm thử thực theo yêu cầu hoàn tất chỉ đường, geocode tên trường trả locality không liên quan; đã không chọn. Tìm địa chỉ cụ thể đúng và HERE route scooter4,1km/43 bước thành công. Sửa phần lookup trước khi nhận toàn luồng tìm tên địa điểm PASS; tài liệu trước code, không mở giới hạn1000/map950/nav50 thêm lần nữa.

## Hành vi / contract

- Search vẫn chỉ gọi khi bấm Tìm, tối đa5 kết quả có tên/địa chỉ rõ, không tự chọn. Nếu có vị trí thiết bị trong5phút và accuracy<=5km, dùng vị trí làm ngữ cảnh xếp hạng HERE Discover. Đây là bias tìm địa điểm, không phải GPS đủ điều kiện chỉ dẫn; route vẫn<=150m/30s và tiến bước<=50m/15s. Không tự upload vị trí hay dùng điểm mẫu.
- Không có context hợp lệ: geocode địa chỉ cụ thể, UI nói rõ đang tìm địa chỉ, cho lấy vị trí để tìm tên địa điểm. Geocode bỏ kết quả có queryScore được provider cung cấp nhưng<0,7 hoặc không hợp lệ, tránh hiển thị một phần chuỗi thành tỉnh/xã không khớp. Không giả điểm, không tự thử dịch vụ thứ hai khi không kết quả/timeout.
- Bổ sung optional `at: {lat,lng}` trong POST `/api/navigation/destinations`. DTO nested finite/range, từ chối null/extra/invalid. Omit giữ tương thích geocode cũ. Service kiểm trip/quyền trước và sau provider. `at` chỉ bias, không chứng minh vị trí/xe/tài xế và không lưu DB/log.
- NavigationProvider.destinations nhận optional at qua interface. Discover chỉ qua gateway nội bộ token, host/path cố định `https://discover.search.hereapi.com/v1/discover`, params q3..160,at finite,`in=countryCode:VNM`,limit5,langvi-VN; không URL/redirect/optional paid feature. Dùng chung mỗi lần reserve một lượt NAV và tổng. Chỉ kích hoạt sau đối chiếu tier Discover trong subscription là0USD đến5.000/tháng; không sửa billing.
- Kết quả có title kèm địa chỉ để phân biệt; dùng access coordinate hợp lệ của điểm nếu provider có, fallback position. Không HTML, không raw response/key/query/location persistence. Kết quả ngoài VNM/invalid/duplicate bị loại. Request muộn/cancel/budget/session vẫn giữ guard hiện có.

## Gate

Unit adapter chọn discover/geocode đúng, tọa độ vào API là bias không đổi modexe; low-score geocode không đưa locality sai; access/label/validation; gateway strictallowlist/auth/no retry/cap50. HTTP optional at hữu hạn, null/extra bị chặn và auth/ACL không đổi. Chrome gửiat khi có mẫu phù hợp, bỏ khi cũ, UI giải thích/gọi lookup không nhân đôi, vẫn bubble/footer/reflow. Root lint/test/build. Native tìm tên trường chính xác/chọn/tính tuyến và quan sát full map/start; không fake owner GPS/hạ gate. Chạy đường vẫn NOT_RUN khi laptop chỉ sai số68m.

Nguồn chính: [Discover API](https://docs.here.com/geocoding-and-search/reference/get_discover), [Discover guide](https://docs.here.com/geocoding-and-search/docs/discover), [Geocode](https://docs.here.com/geocoding-and-search/reference/get_geocode), [subscription](https://listings.here.com/account/subscriptions). Discover hỗ trợ tên địa điểm và địa chỉ, yêu cầu at/circle/bbox cùng country filter; geocode không được coi như tìm tên POI đầy đủ.

Kết quả và giới hạn thực tế: [xác minh NAV-POI01](HERE_DESTINATION_SEARCH_VERIFICATION.md), root325/335,Chrome52 và native tìm tên/2 tuyến/38 bước; không nhận chạy đường PASS khi GPS laptop69m.
