# MAP-LOC02 — phản hồi nút tìm vị trí (15/11/2026)

Yêu cầu chủ dự án: mũi tên tìm vị trí thiết bị phải chuyển sang nút loading ngay sau bấm; không để người dùng tưởng nút hỏng trong lúc chờ hệ điều hành. Tài liệu trước code, không đổi quyền/cấp phép hoặc thuật toán GPS. Nhánh và commit theo micro-step plan.

- TripMap là nguồn trạng thái lookup duy nhất; callback boolean truyền trạng thái cho nút “Lấy vị trí mới” trong dialog chỉ dẫn. Bấm từ một trong hai nơi cùng busy/disabled, không tạo lookup trùng. Callback hoàn tất, bị từ chối, timeout, fallback và external fix đều kết thúc đúng trạng thái. Unmount dọn lookup, không giữ parent busy.
- Nút mũi tên đổi sang vòng tiến trình quay, màu nền nhận thao tác và nhãn truy cập đang tìm. Nút dialog có spinner và chữ “Đang tìm vị trí…”. `aria-busy`, disabled và thông báo cho screen reader; không thay kích thước/vị trí nút. Không quay khi người dùng chọn giảm chuyển động, vẫn có icon/chữ busy rõ ràng.
- Không giả GPS, giảm gate chính xác, upload vị trí, gọi HERE hay đổi timeout32s/fallback vốn có. Không thêm dependency/cloud/API/schema. Không thêm chỗ lưu khuôn mặt hoặc dữ liệu định vị.
- Gate: Chrome giữ callback GPS tổng hợp để kiểm busy trước callback, chặn bấm lặp, thành công/error/hard deadline/fallback, đồng bộ hai nút và reduced motion; native Chrome thực quan sát khi chờ hệ điều hành, không tiêm GPS giả vào owner. Root lint/test/build và regression chỉ dẫn/reflow.

Nguồn hành vi lookup hiện tại: `apps/web/src/services/deviceLocation.ts`, PRD/SRS/AC và tài liệu [HERE integration](HERE_MAP_INTEGRATION.md); không đổi HTTP/DATA_MODEL.

## Xác minh 15/11/2026

Root lint/test/build exit0, web324/backend325; Chrome160/160 không retry,skipped0,flaky0. Bốn ca mới dùng callback GPS giữ lại: busy lập tức/khóa bấm, hai chế độ motion, đồng bộ dialog-map, success/denied/fallback/deadline và bỏ callback trễ. Bộ cũ có3 lỗi strict locator vì thông báo sr-only mới trùng text hiển thị; đã scope assertion hiển thị vào map-details và chạy lại toàn bộ160. Không bỏ kiểm thông báo/marker/quyền hoặc giảm gate GPS.

Computer Use ban đầu bị dừng do không xác định URL khi chuyển trang; không vượt chặn. Chủ dự án mở sẵn Usage, lượt tiếp theo đã quay lại NovaWay, reload bundle và bấm mũi tên: screenshot có vòng loading, nút disabled/nhãn đang tìm; sau Windows trả mẫu, nút thường và status đã nhận vị trí trở lại. Dialog spinner được kiểm qua fixture, chưa native riêng. Không tiêm GPS giả/thu camera hoặc sửa trip owner.

Bundle local `index-DhjGFjzE.js`, SHA256 `34d8de20fa2d6706365f10523b0862c3775bcad6474cff3eba12f1cb8d528c9e`; key thật không trong client. API/web đã bật lại qua launcher có marker/DPAPI; chỉ archive lock gateway của PID đã chết, không reset DB/ledger. Fingerprint21 bảng và2 key files giữ nguyên. HERE vẫn500 tổng/NAV4 trước/sau bước này. Evidence riêng `C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/location-loading-20261115`. Không push/merge; checkout D: không sửa. Đây là kiểm phản hồi lookup, không nghiệm thu GPS/tốc độ ngoài đường.
