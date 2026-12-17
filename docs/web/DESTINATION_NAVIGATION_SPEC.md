# NAV-W01 — chọn điểm đến và chỉ đường (15/11/2026)

Refinement NAV-POI01: [tìm tên địa điểm theo ngữ cảnh](HERE_DESTINATION_SEARCH_REFINEMENT.md) thay geocode-only trong bước lookup; optionalat, Discover có tier đã kiểm và cùng capNAV50. Contract và gate mới ghi trước code, không đổi route mode/GPS/DB.

Branch `feat/destination-navigation`, commit `feat: add destination navigation`. Chủ dự án yêu cầu chỉ đường trên bản đồ hiện tại và nghiệm thu Computer Use sau cả NAV-W01/JRN-MINI01. Viết trước code; local có cờ tắt mặc định, production giữ tắt. Không thay engine mock/OSRM của `/routes/preview`.

## Luồng và phạm vi

1. Chuyến active đã xác thực, đúng user và phương tiện: mở “Đi đến đâu?”, tìm địa chỉ/địa điểm bằng nút Tìm (không gọi từng phím) hoặc chọn điểm trên bản đồ. Hiện từng bước, có hủy/quay lại; không tự đổi điểm đến.
2. Điểm xuất phát lấy từ thiết bị, mới<=30s và sai số<=150m cho xem tuyến. Hiện rõ sai số, không gọi vị trí gần đúng là đã đo chính xác. GPS upload vẫn<=50m/15s/tốc độ biết. Không có vị trí thì hướng dẫn lấy lại/cấp quyền; không dùng tọa độ mẫu.
3. Bấm tính tuyến gọi provider HERE thực qua adapter; mode suy ra từ xe của trip: motorbike→scooter, car→car. Xe máy không dùng car, không cho controlled-access highway. Tối đa3 lựa chọn, quãng đường, thời gian ước tính và hướng rẽ; tuyến critical/vi phạm tránh cao tốc bị loại, không fallback mock hoặc đường thẳng.
4. Bắt đầu chỉ dẫn với vị trí mới<=15s, sai số<=50m và không discontinuity. Phép chiếu lên polyline ước lượng tiến độ, không tuyên bố HMM/làn đường chính xác. Mẫu cũ/xấu không tiến bước/đến đích. Ngoài tuyến cần nhiều mẫu tốt liên tiếp; tính lại bằng thao tác rõ, không tự tốn request. Đến đích không tự kết thúc chuyến.
5. Tuyến/đích/tiến độ ở RAM trong JourneyWorkspace, giữ qua menu/PiP, xóa khi chuyến kết thúc/phiên đổi. Mini có bước tiếp theo/tóm tắt. Dừng chỉ dẫn không kết thúc chuyến hoặc xóa lịch sử. Hỗ trợ giảm chuyển động/bàn phím/320/390/1280. Không thêm traffic hoặc speed-limit giả. Giọng đọc nếu có chỉ dùng voice localService được người dùng bật; thiếu voice cục bộ thì giữ chữ, không gọi TTS trả phí.

## Miễn phí và gateway

Computer Use đã đọc Base Plan trên portal chính thức: car/bicycle/pedestrian0–30.000 transactions/tháng USD0, scooter/two-wheeler0–5.000 USD0, vượt bậc có phí. Không chọn gói hỗ trợ trả phí/sửa thanh toán. Quantity0 trong danh mục subscription không được xem là usage tháng.

- Giữ ledger HERE cap500, used đang416; không init/reset/tăng hạn mức. Gateway thêm trần tổng20 lượt NAV/search, cũng trừ cùng cap500 trước mỗi outbound. Không hoàn lại timeout/abort vì chưa biết upstream đã tính chưa. Không tự retry/reroute/autosuggest; không log URL/key/query/tọa độ hoặc ghi response route ra đĩa. Trần chỉ quản lý request NovaWay, không quản lý ứng dụng ngoài repo dùng chung tài khoản.
- Chỉ allowlist geocode v7/routes v8, host/path/params cố định, cấm redirect/URL tùy ý; key thật ở gateway server. NAV gateway cần token nội bộ riêng miền HKDF từ secret runtime được bảo vệ, không xuống browser. Backend JWT kiểm trip/quyền trước và sau provider.
- `departureTime=any`, `traffic[mode]=disabled`; không request traffic/toll/speed-limit/time-aware/EV. Dịch vụ chưa xác nhận hoặc hết cap thì dừng bằng lỗi đọc được, không chuyển API có phí. Geocode chỉ query rõ ràng, countryCode:VNM, limit5. Khoảng cách hai điểm tối đa250km; output giới hạn điểm/kích thước.
- `LOCAL_NAVIGATION_ENABLED=false` mặc định, buộcfalse production. Launcher owner chỉ bật với `--navigation`; gateway loopback có kiểm marker/khóa cũ. Frontend `VITE_LOCAL_NAVIGATION_ENABLED` tắt mặc định. Không mở cổng public hoặc đổi giấy tờ/nhận diện/retention.

## HTTP contract bổ sung

`/api/navigation` có JWT, validation, no-store; POST có throttler. Không sửa `/routes/preview`.

- `GET /status` →200 `{ enabled: boolean, provider: "here" | null }`, không gọi HERE.
- `POST /destinations` body `{ trip_id: UUID, query: string(3..160) }` →200 `{ items: [{ id, label, position: { lat, lng } }] }`.
- `POST /routes` body `{ trip_id: UUID, origin: { lat, lng }, destination: { lat, lng }, origin_accuracy_m: number(0..150), origin_timestamp: ISO8601 }` →200 `{ provider: "here", transport_mode: "car" | "scooter", traffic_used: false, routes: [{ id, distance_m, duration_seconds, polyline: [lat,lng][], steps: [{ offset: integer, action: string, direction: string, instruction: string }] }] }`.
- Chỉ trả tuyến/nhãn cần UI, không echo key/token/raw response/danh tính chủ xe. Backend quyết mode, không nhận mode client. Polyline/offset theo geometry ghép section, mọi số finite/trong phạm vi. Instruction là text, không HTML.
- Lỗi: `400 VALIDATION_ERROR`/`NAV_ORIGIN_STALE`, `404 NOT_FOUND` (trip người khác cũng404), `409 TRIP_NOT_ACTIVE`, `403 NOT_AUTHORIZED_FOR_VEHICLE`, `422 NAV_ROUTE_NOT_FOUND`, `429 NAV_BUDGET_EXHAUSTED`/`RATE_LIMITED`, `503 NAVIGATION_UNAVAILABLE`. Frontend diễn giải tiếng Việt, không đưa message framework cho người dùng.

## Gate và giới hạn

Unit adapter/geometry/quality/late callback/không retry, HTTP/ACL/DTO/no-store, gateway cap/allowlist/lock/error. Chrome fixture: search/pick/tuyến thay thế, thiếu GPS/không fake progress/đến đích, mạng/cap/phiên đổi, menu/PiP giữ tuyến, reflow/bàn phím. Root lint/test/build. Probe HERE thật có giới hạn bằng điểm công cộng, không ghi key/query ra log; Computer Use chọn điểm đến/tuyến/hướng rẽ và mini/PiP với ứng dụng khác. Không cộng fixture với số đo thực hoặc báo “hoàn toàn không lỗi”; phân biệt PASS có phạm vi với NOT_RUN như GPS di chuyển/iOS/background/khóa màn hình.

Nguồn: [HERE routes v8](https://docs.here.com/routing/reference/routing-api-v8-calculateroutes), [scooter](https://docs.here.com/routing/docs/routing-v8-scooter-routing), [geocode v7](https://docs.here.com/geocoding-and-search/reference/get_geocode), [flexible polyline](https://github.com/heremaps/flexible-polyline), [car/time-aware](https://docs.here.com/routing/docs/routing-v8-car-routing). Pricing theo portal tài khoản ngày15/11, không theo trang Limited Plan cũ.
