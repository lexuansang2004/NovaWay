# QA-SAF02 — kiểm lại 9 mục bằng dữ liệu mẫu

16/11/2026, Asia/Saigon. Chủ dự án yêu cầu chạy lại checklist, đồng thời hoãn kiểm GPS thực theo [phương án điện thoại HTTPS](MOBILE_GPS_TEST_LATER.md). Branch `docs/road-safety-checklist-recheck`, commit `docs: record road safety checklist recheck`. Đây là audit/kiểm thử hiện trạng, không triển khai chín tính năng mới hoặc dùng prototype thay nghiệm thu ứng dụng.

## Phạm vi trước khi chạy

| Mục | Đối tượng sẽ kiểm | Điều kiện kết luận |
|---|---|---|
| 1 · lỗi cũ | Adapter ngôn ngữ Việt, guard và Chrome; mini map trên form/analytics có active trip | Không gọi lỗi mini đã sửa nếu vẫn tái hiện; ghi kết quả riêng |
| 2 · header | Mũi tên/met/instruction có tên đường khi nguồn có, bước kế tiếp, stale/off-route, modal/mute/mini/PiP/reflow | Native mẫu tách tài khoản thật, không thêm HERE request để kiểm bố cục |
| 3 · pilot | Nguồn/giấy phép/điều kiện miễn phí; tuyến công cộng ứng viên và bằng chứng đối chứng | Thiếu catalog khảo sát/quyền/entitlement thì NEEDS_SOURCE, không gọi tuyến ứng viên là pilot đã xác minh |
| 4 · 1km | Tìm implementation/cases chiều/xe/tầng và các biển gần nhau | Bbox hoặc khoảng cách rẽ không thay chức năng này; chưa có code thì NOT_IMPLEMENTED |
| 5 · tốc độ | Speed đo/unknown/0, giới hạn đang áp dụng và sắp tới | Chỉ chứng nhận phần có implementation, không suy giới hạn từ raster/tốc độ xe |
| 6 · voice | Arbiter chống chồng/ưu tiên/hết hạn/mute và các setting thực có | Adapter unit không chứng minh terrain producer và công tắc cảnh báo đã tích hợp |
| 7 · làn/nhánh/cầu | Contract/provider, nguồn và UI thực | Không suy dữ liệu từ mũi tên rẽ hoặc ảnh bản đồ |
| 8 · cộng đồng | Module/report/duyệt/TTL/thu hồi và kiểm quyền | Danh bạ bạn bè/hợp đồng xe không thay báo cáo an toàn |
| 9 · R&D riêng | Inventory camera/mesh/matching/DR/FCD | Ghi capability hiện có và missing; không bật camera, giả số mét hoặc nhận mesh demo là TSR/vật cản |

Gates dự kiến: root lint/test/build, các Chrome fixture liên quan không retry, native QA có banner rõ API/GPS mô phỏng, fingerprint dữ liệu owner và counters trước/sau. Những phần không có implementation sẽ giữ NOT_IMPLEMENTED/NOT_RUN thay vì dựng test tự chứng minh một thuật toán khác. Kết quả đang thu, chưa đánh dấu PASS trong bước lập phạm vi này.

## Kết quả — chạy tự động16/11, Computer Use tiếp17/11

| Mục | Trạng thái thực tế | Bằng chứng và phần chưa có |
|---|---|---|
| 1 | Ngôn ngữ: TESTED_IN_SCOPE; mini: FAIL | Root adapter strict `vi`, Chrome tìm tuyến/voice/lỗi đạt. Không gọi HERE thật mới trong lượt này. Native tái hiện mini che card Đổi mật khẩu, trường xác nhận và nút submit. Thu gọn thủ công dùng được, chưa sửa lỗi bố cục |
| 2 | TESTED_IN_SCOPE | Header110m→20m→bước đích90m, stale GPS chờ, bật/tắt voice, menu→mini→hồ sơ→full giữ tuyến; root và9ca HUD nằm trong120ca. Tên đường hiện trong instruction khi nguồn có, chưa có field tên đường riêng |
| 3 | NEEDS_SOURCE | Có đối chiếu tài liệu nguồn bên dưới; chưa có khảo sát/biển đã xác minh hoặc quyền/entitlement phù hợp cho lớp dữ liệu mới. Chưa có bộ pilot thật để nghiệm thu |
| 4 | NOT_IMPLEMENTED trong app | API terrain hiện chỉ lọc bbox và trả location/severity/description. Không có liên kết tuyến/chiều/xe/tầng/hiệu lực để chạy cảnh báo1km. Không dùng khoảng cách rẽ của navigation làm bằng chứng |
| 5 | Tốc độ thiết bị: TESTED_IN_SCOPE; giới hạn: NOT_IMPLEMENTED | Unit/device-motion/Chrome kiểm missing,0,mẫu xấu/cũ và tốc độ tốt. Chưa có giới hạn đang áp dụng/sắp tới, điều kiện khu vực hoặc biển kết thúc; không đặt mặc định40/60 |
| 6 | Arbiter/chỉ đường: TESTED_IN_SCOPE; tích hợp cảnh báo: NOT_IMPLEMENTED | Unit kiểm ngắt lời navigation, ưu tiên terrain qua adapter, bỏ cue cũ, chống lặp, mute và cấm cloud-only voice. `journeyTerrainVoiceSource` chưa có producer thật; chưa có công tắc riêng voice cảnh báo trên UI |
| 7 | NEEDS_SOURCE / NOT_IMPLEMENTED | Contract NavRoute chỉ có polyline/steps, không có lane/nhánh/cầu đã xác minh. HERE có capability khác nhưng chưa bật; mũi tên rẽ không chứng minh làn xe hiện tại |
| 8 | NOT_IMPLEMENTED | Chưa có luồng báo cáo an toàn/xác nhận chéo/duyệt/TTL/thu hồi. Các module kết bạn và duyệt giấy tờ xe là nghiệp vụ khác |
| 9 | R&D cũ được kiểm một phần; nhận biển/vật cản/matching nâng cao/DR/FCD mới NOT_RUN | Mesh validators15/15, device-lab Node10/10, guard5/5 bằng runtime OpenCV có sẵn. Không thu camera hoặc chạy nhận biển. Unity DriveVisualMock là catalog SYNTHETIC/FIXTURE, khoảng báo25–120m; chưa chạy lại Unity, không tích hợp vào web hoặc đủ gate cảnh báo1km |

**Phát hiện biển và tốc độ khu vực theo yêu cầu bổ sung:** chưa có model TSR, bộ mẫu nhận biển được cấp quyền, định vị biển/biển phụ, điều kiện áp dụng theo xe/chiều/thời gian hoặc producer đưa kết quả đó vào app. Không thể báo kiểm chức năng này PASS. Chủ dự án đã hỏi trực tiếp vì chưa thấy kiểm tiếp cận biển; xác nhận rõ chưa triển khai, cần làm feature trước khi kiểm E2E. Ảnh cụm tốc độ/biển60 là tham khảo thiết kế: tốc độ thiết bị, giới hạn hiện tại và giới hạn sắp tới phải tách riêng; chưa coi ảnh là nguồn dữ liệu hoặc thiết kế đã code.

### Số liệu kiểm

- Root `npm run lint`, `npm run test`, `npm run build` đều exit0; web339/339, backend357/357 trên47suites. Đây là kết quả cùng bản code1622f5d, không phải các feature còn thiếu đã được bổ sung.
- Chrome120ca/9fixture files,0retry/0skip: **112đạt,8lỗi**. Sáu lỗi analytics do allowlist cũ chưa có GET `/api/navigation/status`; hai timeout có log mini footer chặn pointer. Giữ nguyên mẫu số/kết quả; không xóa assertion hoặc gán tất cả thành lỗi môi trường. Không mở rộng kết luận thành toàn bộ regression đã đạt.
- R&D: Python mặc định thiếu `cv2` nên guard lần đầu không chạy được; chạy lại bằng môi trường OpenCV đã cài/pin của dự án đạt5/5. Không cài/download model hoặc dependency mới;15mesh và10device-lab là kiểm unit/giả lập, không đo chất lượng camera thực.
- Native17/11 trên Chrome5197 có banner API/GPS mô phỏng, không phải tài khoản owner. Sau hết deadline chưa có mẫu, callback cũ được bỏ; bấm Tiếp tục định vị chỉ dẫn rồi gửi mẫu mới phục hồi110m→20m→90m. Bật/tắt voice, chuyển Dashboard, dùng bàn phím mở menu tài khoản, vào hồ sơ rồi password qua phần card còn nhìn thấy. Không nhập/thay mật khẩu. Mini che form được xác nhận; collapse→bubble→mini→full hoạt động và giữ route. Banner QA che speed pod nên không nhận đã đánh giá đầy đủ speed pod bằng mắt ở native này; Chrome tự động/AX có kiểm tốc độ.
- Computer Use16/11 tự dừng vì URL-confidence khi định mở password. Ngày17 đã đọc lại cửa sổ/khởi động runtime; xử lý cửa sổ thu nhỏ và thiếu screenshot geometry trước input. Lượt17 đi bằng menu/link, không vượt chặn URL hoặc dùng thao tác cũ từ cache. Sau kiểm kết thúc phần CUA đúng giao thức; dừng helper QA riêng bằng process test, không lấy helper exit thành PASS sản phẩm.

### Nguồn và tuyến pilot ứng viên

Ứng viên để khảo sát sau: **Công viên Làng Hoa Gò Vấp → Trường Đại học Công nghiệp TP.HCM, cơ sở đường Nguyễn Văn Bảo**. Đây là lựa chọn hai địa điểm công cộng, chưa tính tuyến/chiều dài hoặc xác nhận biển. Cần đi khảo sát từng chiều/loại xe, gắn link/tầng, ảnh không chứa dữ liệu cá nhân, hiệu lực/biển phụ, sai số và người kiểm đối chứng; chưa có catalog để phát cho chuyến owner.

| Nguồn đọc16/11 | Điều đã xác nhận | Gate còn thiếu |
|---|---|---|
| [HERE languages](https://docs.here.com/routing/docs/routing-v8-supported-languages) | `vi` là mã instruction Việt | Lượt này regression dùng fixture/unit, không gọi provider mới |
| [HERE road-link attributes](https://docs.here.com/routing/docs/road-link-attributes) | Có các lớp speed/lane/height; thêm thuộc tính có thể tăng chi phí Route Matching | Chưa xác nhận entitlement, quyền dùng và coverage cụ thể của tài khoản; không kích hoạt |
| [HERE Map Attributes](https://docs.here.com/map-attributes/docs/intro-map-attributes) | Có dữ liệu traffic signs/roads và evaluation/limited volumes; giá phụ thuộc content/use case | Tài liệu capability không chứng minh dùng miễn phí được cho dự án. Pricing và restrictions mở trực tiếp trả403; chỉ có trích đoạn tìm kiếm, chưa đủ chốt điều khoản hoặc quota account |
| [OSM copyright](https://www.openstreetmap.org/copyright) | Data theo ODbL, có nghĩa vụ attribution và các điều kiện phân phối | Chưa tải/đối chứng catalog cho tuyến, chưa chốt cách kết hợp/phân phối; thiếu biển không có nghĩa đường không có biển |
| [OSM tile policy](https://operations.osmfoundation.org/policies/tiles/) | Data mở không đồng nghĩa tile server không giới hạn | Không dùng public tile service làm fallback không kiểm chính sách/SLA; chưa thay HERE |

Không subscribe/nâng gói/nhập thẻ hoặc gọi Map Attributes/Route Matching. Đọc trang tài liệu không phải entitlement API. Trần local giữ1000tổng/950map/50navigation; trước/sau lượt này931tổng,NAV22,map909. Fingerprint21bảng và2key files khớp, rawGPS0 giữ nguyên; không lưu credentials/raw hồ sơ/ảnh mặt/tọa độ owner trong báo cáo.

API3019/web5173 đã khởi động lại17/11 sau khi xác nhận gateway PID cũ chết và archive riêng lock cũ; ledger không reset. API health ok, web HTML200; giữ bản production đã kiểm, không thay app code trong audit. Bằng chứng ngoài Git tại `C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/road-safety-recheck-20261116/`.

Kết luận: **chưa đạt toàn checklist**. Việc triển khai biển/giới hạn thật, kiểm pilot/điện thoại ngoài trời và sửa mini/regression vẫn là công việc còn lại, không chuyển thành PASS từ audit này.

Sau audit17/11, [SAF-AHEAD01 mẫu](ROAD_SAFETY_SAMPLE_VERIFICATION.md) đã bổ sung engine tính cảnh báo và màn QA riêng. Đây là tiến độ mới sau kết luận trên, không sửa kết quả audit lịch sử thành đạt và chưa tích hợp cảnh báo trong chuyến thật.
