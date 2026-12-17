# SAF-PLAN01 — checklist bổ sung chỉ dẫn và cảnh báo an toàn

Ngày lập: **16/11/2026**, Asia/Saigon. Chủ dự án yêu cầu tiếp tục lập danh sách để làm các tính năng đã thảo luận. **Đã lập kế hoạch; các ô tính năng dưới đây chưa được triển khai hoặc nghiệm thu bởi bước tài liệu này.** Không thay API, DB, runtime, quyền, camera/GPS hoặc cấu hình HERE trong bước này.

Nguồn phạm vi: [SAF-00 — chỉ dẫn và cảnh báo 1 km](ROAD_SAFETY_GUIDANCE_PROPOSAL.md), [SAF-01 — chất lượng bằng chứng và ba nguồn dữ liệu](ROAD_SAFETY_EVIDENCE_REFINEMENT.md). Những tài liệu này giữ nguyên lịch sử đề xuất. Checklist hiện tại tổ chức công việc theo yêu cầu mới, không tự tuyên bố đã duyệt schema, chính sách thu dữ liệu hoặc entitlement dịch vụ. [Micro-step plan](../../NovaWay_COMPLETE_MICRO_STEP_PLAN.md) ghi branch/commit của bước tài liệu này; các ID cha và branch/commit dự kiến vẫn theo SAF-00/01.

Theo yêu cầu16/11: [kiểm lại9mục bằng dữ liệu mẫu](ROAD_SAFETY_RECHECK_20261116.md). [Phương án laptop/điện thoại HTTPS](MOBILE_GPS_TEST_LATER.md) đã chốt và để thực hiện lần sau; lượt kiểm mẫu không thay kiểm GPS/tốc độ/chỉ dẫn di chuyển thực.

Tiến độ17/11: SAF-AHEAD01 đã có [engine và contract mẫu](ROAD_SAFETY_SAMPLE_CONTRACT.md), [31 unit/12 Chrome và kiểm native](ROAD_SAFETY_SAMPLE_VERIFICATION.md). Trạng thái **TESTED_WITH_FIXTURE**: kiểm tiếp cận1km, từng biển và current/upcoming bằng catalog tự tạo. Chưa nối nguồn thật/LiveMap/voice; các ô nghiệm thu dữ liệu thật, làn, khu vực và camera dưới đây chưa được đánh dấu từ preview này.

SAF-DATA02 đã [đối chiếu Mapillary/OSM/Overpass/Vietmap](ROAD_SAFETY_SOURCE_EVALUATION.md): đề xuất ưu tiên nguồn ứng viên mở + khảo sát pilot, giữ HERE; điều khoản Mapillary/coverage thực và entitlement còn gate. Driving Alert Vietmap Off ở Trial theo tài liệu, không tự bật. Nghiên cứu không phải SAF-DATA01 đã có catalog phát hành.

SAF-DATA03: [candidate importer/replay đã kiểm](ROAD_SAFETY_IMPORT_VERIFICATION.md),26unit mới/root396/357/Chrome18 và native replay/source-error. Overpass qua các đường thử chưa lấy được snapshot; dùng boundary snapshot local có hash, không tự nâng candidate hoặc ghi coverage0. Cảnh báo đường thật/source pilot/LiveMap còn gate, không đánh dấu SAF-DATA01 hoàn thành.

SAF-VOICE01: [module lọc và voice đã kiểm riêng](TRAFFIC_SIGN_VOICE_VERIFICATION.md),68mapping tường minh và P.127 động; root430/357,34unit mới,6Chrome simulator và3voice regression. Computer Use trên Chrome dùng giọng Microsoft An cục bộ thật:5/5 cùng lượt,TC4→TC5 một giây,3start/3end/0error. Đây là đầu vào mã biển mô phỏng, chưa nối nguồn biển thật/LiveMap/camera; ô SAF-HUD01 voice chung dưới đây vẫn chờ tích hợp và pilot.

SAF-VOICE02: [đã nối LiveMap/HUD và voice chung](JOURNEY_SIGN_VERIFICATION.md),hai setting độc lập và source context; root438/357,59Chrome hồi quy,15integration sau guard,1artifact local. Native1km/current60-upcoming50/voice thật/cooldown/mute/terrain/sai tầng đạt có phạm vi. Đã nạp5173,không đưa QA data vào main entry. Adapter live mặc định unavailable vì chưa có catalog được duyệt; nghiệm thu pilot/camera và nguồn đường thật vẫn mở.

## 1. Thứ tự thực hiện

1. Xử lý những lỗi đã biết ảnh hưởng trực tiếp đến việc nghiệm thu; chốt hợp đồng dữ liệu và cách kiểm pilot.
2. Làm thanh chỉ dẫn nổi từ route hiện có. Có thể thiết kế thanh này trong khi khảo sát nguồn dữ liệu cảnh báo; không phải chờ camera AI.
3. Có catalog pilot kiểm chứng → kiểm vị trí/tuyến/chiều/loại xe/tầng đường → tính khoảng cách phía trước → hiển thị biển, tốc độ và điều phối voice.
4. Bổ sung chỉ dẫn làn/nhánh/cầu **khi nguồn có đủ dữ liệu hợp lệ**. Thiếu dữ liệu phải báo không có thông tin, không suy ra từ ảnh nền.
5. Sau pilot đầu: báo cáo cộng đồng, xác nhận chéo, kiểm duyệt, hết hạn và thu hồi.
6. Track nghiên cứu riêng: bám đường nâng cao, camera biển/vật cản, ước lượng lúc mất GPS và phân tích giảm tốc. Phần cứng vẫn để sau.

Đích đầu tiên để nghiệm thu là **một tuyến pilot có nguồn đối chứng**, không phải lời hứa đã bao phủ toàn bộ đường Việt Nam. Dữ liệu mô phỏng chỉ dùng kiểm thuật toán/UI và phải ghi rõ là mô phỏng.

## 2. Việc đang tồn tại cần giữ trong hàng sửa lỗi

Theo [audit hiện có](CURRENT_FEATURE_VERIFICATION_20261116.md), chưa được gọi toàn bộ regression đạt. Các mục này là sửa chất lượng hiện tại, không được tính thành tính năng cảnh báo mới đã hoàn thành.

| Checklist / ID cũ | Việc cần làm | Điều kiện trước khi công bố phần liên quan đạt |
|---|---|---|
| [x] QA-LANG01 · desktop local | [Sửa chỉ dẫn HERE tiếng Việt](HERE_VIETNAMESE_INSTRUCTIONS.md), exact language và guard; [bootstrap local](MANAGED_LOCAL_WEB_BUILD.md) đã sửa | Root326/357,Chrome29, native38chặng Việt +start chờ GPS70m. Di chuyển thật/đánh giá nghe loa NOT_RUN; không coi đây là hoàn thành các feature mới |
| [ ] QA-MINI01 | Sửa bản đồ nhỏ che biểu mẫu và điều khiển; giữ mở lại/full-map và chuyến đang hoạt động | Computer Use qua form, menu và quay lại map; bàn phím/touch và màn hình hẹp; không tạo thêm publisher GPS hoặc gọi tính tuyến lại |
| [ ] QA-REG01 cùng QA-LOCATOR01/QA-PORTAL01/QA-CAMERA01 | Sửa test lỗi thời, kiểm landmark/portal và vòng đời camera; giữ assertion bảo mật, phân biệt lỗi test với lỗi ứng dụng | Root gates và regression liên quan đạt; các lỗi khác còn mở phải được nêu riêng, không đổi mẫu số hoặc bỏ kiểm để gọi toàn bộ PASS |

QA-LANG01 là điều kiện nghiệm thu voice chỉ dẫn; QA-MINI01/QA-PORTAL01 là điều kiện nghiệm thu bố cục toàn app. Không bắt mọi thử nghiệm dữ liệu độc lập phải chờ các lỗi UI này mới được bắt đầu.

## 3. Giai đoạn 1 — chỉ dẫn và cảnh báo trên pilot

Các dòng là checklist theo ID cha đã có; chưa phải một branch lớn chứa toàn bộ giai đoạn. Trước khi code, tách từng thay đổi nhỏ vào một dòng của micro-step plan với branch/commit/gate cụ thể; cập nhật SRS, architecture, data model/API, acceptance và edge cases nếu phạm vi đụng tới chúng. Không tự thêm bảng/cột/endpoint theo checklist này.

| Checklist / ID cha | Đầu ra cần có | Phụ thuộc và điều kiện đạt |
|---|---|---|
| [x] NAV-HUD01 · desktop local | [Thanh chỉ dẫn](JOURNEY_GUIDANCE_HUD.md) có hướng rẽ, khoảng cách và bước gần kế tiếp từ instruction nguồn; GPS kém/ngoài tuyến không hiện hướng rẽ cũ | Root339/357,Chrome38; native fixture và zoom110%, owner HERE scooter/chờ GPS76m. Giữ full-map/mini/PiP/voice; không có lane/biển mới, di chuyển thực NOT_RUN |
| [ ] SAF-DATA01 · kiểm nguồn và quyền sử dụng | Bảng capability/nguồn/chi phí/quyền cache/độ phủ; xác định tuyến pilot và cách khảo sát đối chứng | Chưa có nguồn biển/làn/giới hạn được kiểm chứng thì ghi NEEDS_SOURCE; kiểm entitlement trước mọi request mới. HERE nền bản đồ không đồng nghĩa đã có dữ liệu biển/làn miễn phí |
| [ ] SAF-DATA01 · hợp đồng dữ liệu | Đặc tả adapter giữa dữ liệu thử và nguồn thật; ngữ nghĩa vị trí, sai số, đoạn đường/chiều/tầng, loại xe, hiệu lực, nguồn, thời điểm kiểm, phiên bản và hết hạn/thu hồi | Có quy tắc unknown/conflict; có chủ thể duyệt catalog độc lập với duyệt hợp đồng xe. Thiết kế schema/API/migration và giới hạn truy cập trước code; không sửa ngầm Terrain API hiện hành |
| [ ] SAF-DATA01 · bộ pilot | Một tập sự kiện thật được phép dùng, có đối chứng và phiên bản; tập tổng hợp tách riêng cho kiểm thử góc cạnh | Có quy trình cập nhật, hết hạn, thu hồi, phạm vi phủ và rollback về bản tốt. Không dùng marker do người kiểm tự đặt làm bằng chứng biển ngoài thực tế |
| [ ] SAF-AHEAD01 · kiểm đang đi trên đoạn nào | Xác định quan hệ vị trí với tuyến và mức chắc chắn; kiểm mẫu mới/cũ, sai số, hướng, xe, đường song song và tầng đường | Không ép mọi GPS vào tuyến. Nếu chưa phân biệt được đường bên cạnh/cầu trên-dưới thì giữ trạng thái chưa xác định, không công bố cảnh báo áp dụng chắc chắn. LOC-MM01 có thể nghiên cứu matcher tốt hơn sau đó |
| [ ] SAF-AHEAD01 · cảnh báo phía trước | Khoảng cách dọc tuyến; chuẩn bị dữ liệu tới 1.200 m khi cần, bắt đầu hiển thị khi sự kiện còn trong 1.000 m; cập nhật các biển sát nhau riêng biệt | Sự kiện ở phía trước, đúng điều kiện và có hiệu lực; vào giữa vùng thì báo số mét còn lại ngay. Kiểm đổi tuyến, lùi/đổi chiều, đi qua, dữ liệu mới/hết hạn, GPS nhảy và chống lặp; không gọi dịch vụ theo mỗi GPS tick |
| [ ] SAF-HUD01 · biển và tốc độ | Một cảnh báo chính cùng phần xem các cảnh báo tiếp theo; tốc độ đo được, giới hạn đang áp dụng và giới hạn phía trước là ba thông tin riêng | Giới hạn mới chỉ áp dụng từ đúng điểm hiệu lực, xe và điều kiện. Không có dữ liệu thì “Chưa có dữ liệu”; thiếu tốc độ không hiển thị thành 0. Không gộp mất các biển gần nhau hoặc che thao tác lái/map |
| [ ] SAF-HUD01 · voice chung | Một bộ điều phối cho chỉ dẫn, cảnh báo và âm thử; hai cài đặt riêng: voice chỉ đường và voice cảnh báo an toàn | Ưu tiên theo mức cần hành động và thời hạn: nguy cơ thật sự khẩn cấp trước, thông tin thường không làm lỡ rẽ sát. Chống lặp giữa nguồn; bỏ lời đã quá điểm/đổi tuyến; không phát chồng. Tắt chỉ đường vẫn còn hình và không tự tắt cảnh báo; dùng TTS cục bộ |
| [ ] NAV-JCT01 · làn, nhánh và cầu | Hướng dẫn ngắn, hình làn/nhánh nếu có dữ liệu nguồn: theo nhánh nào, đi cầu hay đường dưới; kiểm xe máy/ô tô | Chỉ làm sau data/cost gate cho thuộc tính liên quan. Khuyến nghị làn không khẳng định xe đang ở làn nào. Nguồn không đủ/mâu thuẫn thì không dựng chỉ dẫn; loại xe lấy từ chuyến đã chọn, không từ nhãn UI tùy ý |

**Phần giao diện dự kiến:** thanh thao tác tiếp theo phía trên, thông tin tốc độ/biển thành cụm nhỏ dễ đọc, nút kết thúc giữa dưới; phần giải thích chi tiết mở theo nhu cầu. Không chuyển toàn màn hình map thành một trang cuộn dọc. Số lượng cảnh báo hiện đồng thời và các mốc nhắc voice được chốt qua thử UI/pilot, không đọc một danh sách dài hết hạn khi chưa nói xong.

## 4. Giai đoạn 2 — báo cáo cộng đồng có kiểm soát

ID cha **SAF-COM01**. Bắt đầu bằng đặc tả, không mặc nhiên thêm quyền thu/lưu ảnh, vị trí hoặc cấp quyền moderator cho người duyệt giấy tờ xe.

- [ ] Chốt loại quan sát, ai được gửi/xem/duyệt, nội dung tối thiểu, giới hạn tần suất, thời hạn lưu và cách xử lý ảnh có thông tin cá nhân. Tách báo sự cố tạm thời với đề nghị sửa biển/giới hạn tốc độ.
- [ ] Làm báo cáo nhanh; không buộc tài xế nhập dài hoặc chụp ảnh khi đang điều khiển xe. Quyền không đủ, mất mạng, từ chối gửi có trạng thái rõ ràng.
- [ ] Gộp quan sát trùng dựa theo cùng sự kiện, chiều đường, thời điểm và nguồn; một người gửi nhiều lần không tăng số nguồn độc lập. Nhiều tài khoản cũng không mặc nhiên là nhiều bằng chứng độc lập.
- [ ] Thêm xác nhận/bác bỏ và hàng chờ kiểm duyệt, lịch sử quyết định. Có 3–5 người báo chỉ là tín hiệu tăng độ tin cậy, không tự xác nhận một quy định tốc độ.
- [ ] Xuất bản, hết hạn, thu hồi và đồng bộ cache theo phiên bản. Sự cố tạm thời nếu được hiển thị phải có nhãn, phạm vi và TTL riêng; quan sát chưa duyệt không âm thầm thành catalog đã kiểm chứng.
- [ ] Kiểm quyền bằng nhiều tài khoản thử, gửi trùng/đồng thời, dữ liệu cũ/sai chiều, sửa quyết định và thu hồi. Không để dữ liệu báo cáo thử lọt vào chuyến của chủ dự án.

Điểm nhập vào giai đoạn 1 là adapter/kiểm hiệu lực đã chốt, không tạo thêm một hệ thống voice riêng cho cộng đồng.

## 5. Track nghiên cứu riêng

| Checklist / ID cha | Thử nghiệm cần làm | Điều kiện để xem xét tích hợp |
|---|---|---|
| [ ] LOC-MM01 | So sánh phép chiếu tuyến với matcher có confidence; đánh giá HMM nếu cần trên graph có quyền dùng | Đường song song/cầu nhiều tầng/ngoài tuyến/hairpin/đứng yên/GPS nhiễu; đo chọn nhầm đường và độ trễ. Có đường “không xác định”, không chọn HMM chỉ vì tên thuật toán |
| [ ] CV-SIGN01 · nhận biển | Chốt dataset được phép dùng và chính sách thu/lưu, chạy prototype riêng; nhận biển và biển phụ qua nhiều khung hình; kiểm chiều/làn/loại xe/hiệu lực | Đo false positive/negative, độ ổn định theo chuỗi ảnh, ngày/đêm/mưa/chói/che khuất và kết quả quá cũ. Camera khác bản đồ đi vào xử lý mâu thuẫn, không luôn thắng |
| [ ] CV-SIGN01 · địa hình và vật cản | Prototype riêng cho hình dạng mặt đường/vật cản; thiết kế đầu ra và giới hạn capability; có thể so sánh mô hình dùng chung và riêng | Hiệu chuẩn trước khi nói khoảng cách bằng mét; benchmark latency đầu-cuối p95/p99, nhiệt/pin/FPS trên thiết bị đích. Không ấn định mọi máy phải dưới 30 ms hoặc hai mạng riêng; không gọi demo là hệ thống phanh khẩn cấp |
| [ ] CV-SIGN01 · vị trí quan sát | Đồng bộ thời điểm ảnh/GPS, pose/hiệu chuẩn, ước lượng vị trí biển cùng sai số | Tọa độ xe lúc nhìn thấy biển không được dùng thay tọa độ biển. Không đủ căn cứ thì chỉ giữ quan sát chưa định vị/kiểm chứng, không phát hành điểm cảnh báo cho xe phía sau |
| [ ] LOC-DR01 | Nội suy/bù trễ hiển thị khi mất GPS với cảm biến sẵn có; chốt thời gian ngoại suy và tăng sai số | Phân biệt đo được/ước lượng/cũ, dừng ngoại suy khi hết hạn; kiểm hầm/đổi hướng/dừng xe/thay tư thế. Không phát ước lượng vào kênh GPS thật hoặc dùng để xác nhận đã qua biển |
| [ ] SAF-FCD01 | Nghiên cứu vùng giảm tốc từ dữ liệu tổng hợp sau khi chốt chính sách và có đủ nguồn độc lập | Không thu raw GPS thêm mặc định, không suy tốc độ trung bình thành giới hạn. Kiểm giảm tốc do giao lộ, ùn tắc, vật cản và thiếu mẫu; nhãn là tín hiệu bất thường |

Camera không được dùng để hứa nhìn thấy biển/vật cản mới từ 1 km. Cảnh báo xa dựa trên dữ liệu vị trí đã biết; khả năng nhận tại chỗ là một phép kiểm khác. Không tự thu camera, tải video lên cloud hoặc lưu ảnh mặt thô trong quá trình lập kế hoạch. LiDAR, OBD2, BLE/ESP32 và mua phần cứng chưa nằm trong các bước triển khai đầu.

## 6. Danh sách kiểm thử và bằng chứng phải thu

| Mã ca | Dữ liệu/tình huống | Kết quả mong đợi |
|---|---|---|
| T01 · ngưỡng | Sự kiện đã biết ở 1.200 m → 1.001 m → 1.000 m → 800 m dọc tuyến | Ngoài 1.000 m chưa báo; vào vùng thì báo và giảm đúng quãng đường theo tuyến. Bộ mẫu kiểm thử có timestamps/accuracy thật của mẫu, không sửa thời gian cũ thành mới |
| T02 · vào giữa / biển sát | Bắt đầu ở 450 m; ba biển ở 900/840/780 m; route cong | Báo ngay 450 m hoặc từng biển với mét riêng; không dùng đường chim bay, không mất sự kiện do gộp lời |
| T03 · chọn đường | Chiều ngược, đường song song, cầu/đường dưới; xe máy và ô tô; tọa độ mơ hồ | Không áp cảnh báo của đường/xe không liên quan; không xác định được thì báo chất lượng dữ liệu, không ép vào route |
| T04 · hiệu lực tốc độ | Giới hạn đang áp dụng và sắp tới khác nhau; biển kết thúc; điều kiện theo giờ/xe; nguồn hết hạn | Không áp sớm giới hạn mới, không coi unknown là không giới hạn. Phân biệt thiếu GPS/tốc độ với xe đứng yên |
| T05 · vòng đời | GPS cũ/nhiễu/nhảy/không heading, đổi tuyến, offline, quota, đóng modal/đổi menu/PiP/end trip | Không tạo tiến độ giả, không dùng warning/voice cũ; không tự request lặp, tăng cap hoặc nhân watcher/publisher; trạng thái chờ/lỗi có thể hiểu được |
| T06 · âm thanh | Rẽ gần + biển thường + nguy cơ cần hành động; lặp từ nhiều nguồn; tắt từng nhóm voice | Một lời tại một thời điểm, không lỡ thông tin ưu tiên; lời hết hạn bị bỏ. Tắt voice chỉ đường không tắt hình hoặc setting cảnh báo |
| T07 · giao diện | Desktop/320 px/zoom, ngày đêm, mở menu/form, bàn phím, PiP, nhiều biển | Dễ đọc, không che nút kết thúc/điều khiển/attribution hoặc trường nhập, giữ route và mở lại được map |
| T08 · cộng đồng | Gửi lặp, nguồn không độc lập, sai chiều/thời điểm, xác nhận chéo, duyệt/hết hạn/thu hồi | Đúng quyền, provenance và phiên bản; không tự công nhận giới hạn bằng đếm báo cáo; cache bỏ thông tin đã thu hồi |
| T09 · camera/mâu thuẫn | Map/camera khác nhau, OCR sai/biển phụ/che khuất, ảnh-GPS lệch giờ, pose sai | Không tự ghi đè dữ liệu hiệu lực hoặc gán tọa độ xe cho biển; có uncertainty và đường kiểm lại |
| T10 · ước lượng/FCD | Mất GPS, đổi hướng khi mất tín hiệu, cảm biến nhiễu; nhiều xe giảm tốc vì giao lộ | Dừng ước lượng đúng giới hạn, giữ nhãn dữ liệu; không tạo GPS đo được hoặc giới hạn tốc độ từ suy đoán |

Điều kiện nghiệm thu theo lớp:

- [ ] **Spec/data gate:** contract, nguồn/quyền dùng/miễn phí, dữ liệu đối chứng và phạm vi hỗ trợ được ghi trước code. Ngưỡng sai số/độ trễ/ngân sách tài nguyên của pilot phải có giá trị đo được trong spec trước chạy đánh giá, không chọn lại theo kết quả để vừa PASS.
- [ ] **Unit/integration:** hình học tuyến, validity, priority, lifecycle và adapter lỗi được kiểm bằng dữ liệu kiểm soát; không gọi mạng HERE để chạy hàng trăm ca tổng hợp.
- [ ] **Root gates:** `npm run lint`, `npm run test`, `npm run build`; nếu sửa Flutter thì thêm analyze/test/run theo quy định repo. Liệt kê test thất bại còn lại, không tuyên bố toàn dự án đạt khi regression vẫn lỗi.
- [ ] **Computer Use Chrome:** thao tác chọn điểm, xem tuyến, bắt đầu chỉ dẫn, thay cài đặt voice, mở menu/mini/quay lại, hết dữ liệu và lỗi mạng. Ghi asset/version, loại nguồn thật/giả lập, ca đạt/lỗi/chưa chạy; bảo vệ dữ liệu tài khoản. Dùng fixture cho phần chưa có nguồn thật và ghi đúng phạm vi đó.
- [ ] **Pilot ngoài thực tế:** kiểm GPS/speed thực, khoảng cách dọc tuyến tới sự kiện đã khảo sát, chiều/xe/cầu và thời điểm voice trên thiết bị đích. Người lái không thao tác kiểm UI khi đang điều khiển; lên kế hoạch người kiểm riêng. Laptop đứng yên, route preview hoặc GPS giả lập không thay nghiệm thu di chuyển thực.
- [ ] **Integrity/cost:** dữ liệu chủ dự án không bị seed/reset/thay; không lưu ảnh mặt thô; trước/sau ghi mức dùng API cần thiết, không ghi key/token/thông tin hồ sơ vào báo cáo.

Mỗi mục dùng trạng thái **PLANNED → SPEC_READY → IMPLEMENTED → TESTED_IN_SCOPE**; thiếu nguồn ghi **NEEDS_SOURCE**, lỗi ghi **FAIL**, chưa chạy ghi **NOT_RUN**. Đây là nhãn theo dõi tài liệu, không phải enum DB mới. `TESTED_IN_SCOPE` phải kèm bằng chứng và giới hạn; unit/UI đạt không đồng nghĩa camera hoặc đường thực đã đạt. NAV-HUD01 đã kiểm phần chỉ dẫn hiện có của T05–T07 theo báo cáo riêng; các phần cảnh báo hợp nhất của T05–T07 và toàn bộ T01–T04/T08–T10 vẫn **NOT_RUN**. Các ô nghiệm thu toàn giai đoạn phía trên chưa được đánh dấu bằng kết quả của riêng header.

## 7. Ràng buộc xuyên suốt và bước kế tiếp

- Giữ HERE là nền bản đồ và adapter mock/real; không thêm SDK, API trả phí hoặc cloud TTS/inference chưa được phép. Không mua/nâng gói/nhập thẻ, tăng hoặc reset cap. Giữ trần local hiện có 1.000 tổng / 950 map / 50 navigation; đây là trần chặn cục bộ, không phải xác nhận hóa đơn của HERE. Kiểm nguồn miễn phí trước và dùng dữ liệu offline có quyền khi phù hợp.
- Tận dụng vị trí đã có của chuyến đi; giữ các gate chất lượng, không bắt người dùng cấp quyền hoặc lấy GPS lại khi mẫu hiện có còn hợp lệ. Khi mẫu không đủ phải hiển thị chờ/thiếu chính xác, không làm mới timestamp để vượt gate.
- Chỉ thu/lưu dữ liệu cộng đồng hoặc khảo sát sau khi có chính sách riêng; thời hạn hợp đồng xe/mẫu nhận diện không tự áp dụng cho ảnh đường bộ. Thao tác xem bản đồ không mặc nhiên là đồng ý gửi GPS/ảnh.
- Kết quả matcher, camera hay tổng hợp cộng đồng cần confidence/provenance và cách xử lý mâu thuẫn. Không lấy số confidence khác mô hình cộng trung bình thành sự thật.

**Bước triển khai đầu tiên đề xuất:** mở micro-step sửa QA-LANG01 với spec ngôn ngữ; sau đó NAV-HUD01 cho thanh chỉ dẫn từ route hiện có, đồng thời chuẩn bị đặc tả SAF-DATA01. Những bước dữ liệu pilot, cảnh báo và voice mới chỉ được ghi đạt sau gate tương ứng. Không cần đổi phần cứng hoặc mở API mới để lập checklist và thiết kế thanh chỉ dẫn.

Branch của bước tài liệu: `docs/road-safety-implementation-checklist`. Commit: `docs: plan road safety implementation steps`. Chỉ kiểm tài liệu, liên kết và diff trong bước này; không lấy kết quả audit cũ làm bằng chứng tính năng mới.
