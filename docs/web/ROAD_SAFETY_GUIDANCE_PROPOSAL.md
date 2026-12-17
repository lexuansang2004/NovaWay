# SAF-00 — đề xuất chỉ dẫn trực quan và cảnh báo phía trước

Ngày: **16/11/2026**, Asia/Saigon. Trạng thái: **đề xuất để chủ dự án chốt**, chưa phải requirement mới đã duyệt, code hoặc nghiệm thu. Người dùng yêu cầu chốt lại danh sách trước khi triển khai. Đây là một bước tài liệu; không thay runtime, API, DB, key, quota hoặc billing.

Bổ sung sau phần nghiên cứu chủ dự án cung cấp: [SAF-01 — đối chiếu bằng chứng và lộ trình cộng đồng/định vị/AI](ROAD_SAFETY_EVIDENCE_REFINEMENT.md). Giữ cảnh báo theo tuyến1km và ba nguồn bổ sung, chỉnh các giả định GPS5–15m, tự xác nhận3–5 báo cáo, camera luôn thắng và ngưỡng latency bắt buộc. Chưa coi nội dung tham khảo là baseline đã duyệt.

## 1. Mục tiêu và ranh giới hiện có

Giữ bản đồ HERE full màn hình, menu ẩn và nút Kết thúc chuyến đi nổi giữa dưới. Bổ sung chỉ dẫn dễ nhìn, các thông tin biển báo/giới hạn tốc độ, cảnh báo địa hình/vật cản phía trước theo đúng tuyến, chiều đi và loại xe. Không đồng nhất ảnh minh họa với dữ liệu hay tính năng đã có.

Đã có: route `car`/`scooter` theo xe của trip; polyline/actions/instructions; ước lượng tiến độ theo GPS; voice cục bộ với ưu tiên terrain; bản đồ giữ qua menu/PiP. Chưa có trong NavPlan hiện tại: danh mục biển báo, đoạn hiệu lực giới hạn tốc độ, lane recommendations, vị trí làn xe thực, phân tầng cầu/đường dưới cầu. Terrain API hiện chỉ có id/location/severity/description, chưa đủ để kiểm chiều, hiệu lực, độ tin cậy hoặc loại xe. Không được diễn giải marker/ảnh raster là dữ liệu có cấu trúc.

Các nguồn liên quan: PRD §5; SRS FR-AR; ARCHITECTURE §3.2/§7; API_CONTRACT §9; DATA_MODEL terrain; [chỉ dẫn hiện tại](DESTINATION_NAVIGATION_SPEC.md), [voice hiện tại](GUIDANCE_ACTIVATION_AND_VOICE_SPEC.md), [Survey/Drive](../research/AR_TERRAIN_SURVEY_DRIVE_MODE_ADDENDUM.md). Thay đổi dữ liệu sau này phải có schema/contract/gate riêng trước code, không tự thêm field vào hợp đồng hiện hành.

## 2. Phạm vi đề xuất để chốt

### F1 — thanh chỉ dẫn trên bản đồ

- Hiển thị khi đang chỉ dẫn: mũi tên đủ lớn, khoảng cách ước lượng đến thao tác tiếp theo, nội dung ngắn và tên đường/nhánh nếu dữ liệu có. Ví dụ minh họa: “300 m · Giữ phải vào đường nhánh”.
- Hai thao tác gần nhau: thêm một dòng “Sau đó …”, không cuộn một bảng dài. Chưa có route thì không dựng hướng rẽ giả.
- Thanh đặt phía trên vùng bản đồ, chừa menu/thông tin và safe area; không dùng lại bố cục dashboard dọc. Ban ngày/ban đêm/giảm chuyển động theo hệ thống hiện có.
- Tốc độ thiết bị và giới hạn có hiệu lực là hai giá trị riêng. Cụm tốc độ đặt sát mép, không đè đường cần nhìn; chưa có giới hạn thì hiện “Chưa có dữ liệu”, không đặt mặc định60.

### F2 — biển báo và nguy cơ đã biết trong 1 km phía trước

- Nhóm hỗ trợ dự kiến: thay đổi giới hạn tốc độ, cấm/ràng buộc loại xe, đường một chiều/cấm rẽ khi có dữ liệu, khúc cua/ngã giao/đường hẹp/công trình; địa hình gồm ổ gà, gờ, mặt đường hư hỏng, độ dốc và vật cản đã được xác nhận. Từng nhóm chỉ bật khi nguồn và ngữ nghĩa được kiểm.
- Mốc1.000m là **ngưỡng bắt đầu cảnh báo theo quãng đường còn lại trên tuyến**, không phải bán kính quanh xe hoặc phạm vi camera. Với sự kiện đã được biết đủ sớm, không chờ đến gần hơn mới cảnh báo. Khi bắt đầu chuyến, đổi tuyến hoặc nhận dữ liệu mới mà sự kiện đã nằm trong1km, hiển thị ngay với khoảng cách thực ước lượng còn lại; không hứa đã cảnh báo trước đủ1km.
- Chỉ lấy sự kiện còn hiệu lực, ở phía trước, đúng đoạn đường/chiều/lớp đường và áp dụng cho xe. Không cảnh báo biển ở đường song song, bên đối diện hoặc trên cầu khi đang ở dưới cầu nếu chưa xác định được quan hệ. Nếu không phân biệt được, không hiển thị một kết luận chắc chắn.
- Cập nhật khoảng cách từ tiến độ GPS trên route, không gọi HERE mỗi tick. Khoảng cách hiển thị làm tròn phù hợp độ tin cậy; không gọi số mét là chính xác tuyệt đối. Giữ gate GPS hiện tại, khi mẫu cũ/sai số lớn thì có trạng thái chưa chắc chắn và tạm ngừng phát chỉ dẫn quyết định mới.
- Các biển gần nhau giữ từng sự kiện, từng khoảng cách và thứ tự hiệu lực. Ví dụ60 có hiệu lực ở300m và40 ở700m không được gộp thành một biển60. Trên HUD chỉ hiện một cảnh báo ưu tiên và tối đa hai dòng tiếp theo; phần còn lại có số lượng/chi tiết khi cần, không tự lật nhanh các thông báo.
- Thoát ngưỡng có hysteresis, dedupe theo sự kiện/phiên bản/tuyến/chiều, bỏ sự kiện đã qua. Không nói lặp theo mỗi GPS tick. Dữ liệu hết hạn/ngoài phạm vi khảo sát phải được thể hiện là thiếu dữ liệu; màn hình trống không có nghĩa đường đã được kiểm an toàn.

### F3 — tốc độ và hiệu lực biển

- Phân biệt tốc độ thực đo với giới hạn hiện tại và giới hạn sắp tới. Biển sắp tới không đổi giới hạn hiện tại cho đến đúng vị trí có hiệu lực và đủ điều kiện.
- Nguồn phải cung cấp/cho phép xác định hiệu lực theo đoạn, chiều, loại xe, điều kiện và thời gian; không suy ra luật chỉ từ số trên ảnh hoặc loại đường. Giới hạn hết hiệu lực/không rõ phải chuyển về chưa có dữ liệu, không giữ mãi giá trị cũ.
- Cảnh báo vượt ngưỡng chỉ chạy khi tốc độ và giới hạn áp dụng đều đủ tin cậy; cần thời gian xác nhận/hysteresis, không chớp đỏ vì một mẫu nhiễu. Đây là cảnh báo hỗ trợ, không phải chứng nhận tuân thủ giao thông.

### F4 — làn đường, cầu vượt và nhánh giao

- Khi nguồn có dữ liệu hợp lệ: mũi tên từng làn, làm nổi làn khuyến nghị theo tuyến và loại xe; chỉ rõ lên cầu/đi dưới cầu/giữ nhánh trái-phải bằng dữ liệu cấu trúc có nguồn.
- “Làn được khuyến nghị” khác với “xe hiện đang ở làn nào”. GPS thông thường và phép chiếu lên polyline hiện tại không chứng minh được làn đang đi, cũng không tự phân biệt cầu chồng nhau.
- Không suy số làn từ ảnh nền hoặc suy “không lên cầu” chỉ vì instruction không nhắc cầu. Thiếu dữ liệu: vẫn có hướng rẽ thông thường, ẩn khuyến nghị làn/cầu chưa xác minh và hiển thị thiếu dữ liệu phù hợp.
- Pilot phải có đối chứng tại nút giao/cầu đã khảo sát và cả trường hợp ô tô/xe máy khác nhau; không coi một route đúng mode là chứng minh đúng mọi điều kiện theo giờ.

### F5 — voice điều phối chung

- Tái sử dụng một bộ điều phối âm thanh. Cảnh báo nguy cơ khẩn cấp được ưu tiên; chỉ dẫn rẽ sắp tới có thời hạn; thông tin biển báo thông thường không được chặn mất thao tác rẽ. Không cho các nhóm nói đồng thời.
- Có cài đặt riêng cho voice chỉ đường và voice cảnh báo an toàn. Không dùng tắt chỉ đường để âm thầm tắt cảnh báo. Bật voice từ thao tác rõ ràng, chỉ TTS cục bộ như chính sách hiện có.
- Đề xuất thử nghiệm: hiển thị từ1km; voice cảnh báo đầu trong phạm vi1km nếu còn phù hợp, nhắc gần hơn cho sự kiện quan trọng. Mốc nhắc/tần suất phải kiểm tải thông tin thực tế; không đọc toàn bộ các biển sát nhau thành một hàng đợi dài. Ưu tiên gộp lời nhưng giữ đủ các sự kiện trên UI.

### F6 — khảo sát/nhận diện camera bổ sung

Nhóm sản phẩm chung là **Trợ lái và cảnh báo an toàn**. Quét địa hình nhận hình dạng/mặt đường/vật cản; nhận diện biển báo đọc hình ảnh, ký hiệu và ngữ nghĩa giao thông. Hai pipeline có thể đưa kết quả vào cùng catalog/cảnh báo, nhưng một mesh không tự sinh ra biển báo hay giới hạn pháp lý.

Cảnh báo xa dùng dữ liệu tuyến/khảo sát đã biết. Camera RGB là nguồn bổ sung với vùng nhìn, ánh sáng, che khuất và độ tin cậy hữu hạn; không cam kết nhận biển mới/vật cản bất ngờ từ1km. Không dùng laptop đứng trong phòng để nghiệm thu cảnh báo đường bộ1km hoặc làn đường. iPhone11Pro có thể làm phần GPS/camera RGB phù hợp capability; không gắn nhãn đã quét LiDAR.

Prototype CV chạy riêng ngoài apps trước; phải có bộ dữ liệu biển phù hợp Việt Nam được phép dùng, đánh giá false positive/false negative, video liên tiếp và tracking, ngày/đêm/mưa/chói/che khuất, FPS/nhiệt/pin và độ chính xác khoảng cách. Không lấy khoảng cách camera chưa hiệu chuẩn làm mét chắc chắn. Không tải video lên cloud, không tự lưu video/người/biển số trong lượt lập kế hoạch này; chính sách thu/lưu khảo sát phải chốt trước khi thu dữ liệu thật. Dữ liệu chưa duyệt chỉ là phát hiện thử nghiệm, không tự phát tán cảnh báo công khai hoặc xác nhận giới hạn mới.

## 3. Nguồn dữ liệu và điều kiện miễn phí

Đã đọc tài liệu công khai16/11/2026, **chưa xác minh entitlement, giá của tính năng mới hoặc độ phủ đường Việt Nam trên tài khoản**:

1. [Routing API v8](https://docs.here.com/routing/reference/routing-api-v8-calculateroutes) mô tả actions/turnByTurnActions và spans; thuộc tính speedLimit cũ được thay bằng maxSpeed. Provider hiện chỉ hỏi polyline/summary/actions/instructions; gateway hiện không cho spans/turnByTurnActions. Không thể chỉ bật một control UI để có dữ liệu này.
2. [HERE lane assistance](https://docs.here.com/here-sdk/docs/ios-navigation-lane-guidance) mô tả khuyến nghị làn và nêu không cho biết xe hiện ở làn nào, không phải đường nào cũng có dữ liệu. Đây là HERE SDK, không chứng minh endpoint web hiện tại có cùng chức năng, miễn phí hay đủ phủ tại Việt Nam.
3. [Map attributes/route matching](https://docs.here.com/routing/docs/road-link-attributes) liệt kê dữ liệu lane/speed/traffic signs. Đây là sản phẩm/capability riêng cần kiểm entitlement, quyền lưu/cache và phí; chưa được bật hoặc gọi thử.
4. [Thiết kế UI tham chiếu](https://developers.google.com/maps/documentation/navigation/android-sdk/controls) có navigation header, lane và speed-limit display. Chỉ dùng để tham khảo bố cục, không thay provider HERE bằng Google hoặc tự tích hợp SDK khác.

Nếu HERE/nguồn khác không đáp ứng điều kiện miễn phí: không subscribe, nhập thẻ, nâng gói, bỏ cap hoặc bật thêm API có phí. Phương án đề xuất là catalog pilot tự khảo sát/được phép sử dụng và duyệt nội bộ, công bố rõ giới hạn tuyến phủ; dữ liệu test tổng hợp phải có nhãn và tách khỏi chuyến chủ dự án. Không scrape một ứng dụng khác hoặc coi data cộng đồng là đã kiểm. Nếu chưa có nguồn đủ chất lượng, phần biển/làn giữ unavailable thay vì dùng dữ liệu giả.

Giữ local cap1000/map950/nav50 và các policy đã chốt; không reset theo phiên. Web/DB/owner data không bị đổi trong bước tài liệu. Cấu hình mới chưa được gọi trong lượt này; duyệt scope không có nghĩa duyệt dịch vụ tính phí.

## 4. Danh sách triển khai đề xuất

Checklist có thứ tự, phụ thuộc, đầu ra và ma trận kiểm thử chi tiết: [SAF-PLAN01 — kế hoạch triển khai bổ sung](ROAD_SAFETY_IMPLEMENTATION_CHECKLIST.md). Đây là tổ chức công việc tiếp theo; không thay trạng thái nghiệm thu hoặc tự duyệt nguồn dữ liệu của đề xuất này.

Mỗi dòng một branch; các commit dưới đây chỉ dùng khi bước tương ứng được duyệt, không tự chuyển bước trước khi gate đạt.

| ID | Công việc / phụ thuộc | Branch / commit dự kiến | Điều kiện đạt |
|---|---|---|---|
| SAF-00 | Chốt phạm vi F1–F6, phân biệt real/test, điều kiện không phí | docs/road-safety-guidance-scope · docs: propose road safety guidance scope | Chủ dự án xác nhận; hiện pending |
| NAV-HUD01 | Thanh chỉ dẫn, bước kế tiếp, reflow và full map từ dữ liệu có sẵn | feat/journey-guidance-hud · feat: add journey guidance header | Không thay route/GPS; desktop/320px/PiP/theme/bàn phím đạt |
| SAF-DATA01 | Khảo sát capability/giá/license/coverage; đặc tả adapter, catalog và schema/API nếu cần | docs/road-safety-data-contract · docs: define road safety data contract | Không gọi dịch vụ chưa chứng minh miễn phí; có pilot đối chứng và chính sách cập nhật/hết hạn; nếu thiếu nguồn ghi rõ blocked |
| SAF-AHEAD01 | Lọc phía trước, khoảng cách theo tuyến, hiệu lực/chiều/xe; dựa contract SAF-DATA01 | feat/route-safety-lookahead · feat: add route safety lookahead | Test1km/start-inside/cluster/opposite/parallel/cầu/hết hạn/GPS xấu/dedupe; không request mỗi tick |
| SAF-HUD01 | UI biển/giới hạn hiện tại-sắp tới và điều phối voice an toàn | feat/journey-safety-hud · feat: show upcoming road safety alerts | Không giới hạn giả hoặc phát chồng; không che map/end button; thông báo thiếu dữ liệu rõ |
| NAV-JCT01 | Làn/nhánh/cầu khi có nguồn hợp lệ, không khẳng định làn xe hiện tại | feat/junction-guidance · feat: add verified junction guidance | Data/cost gate đạt trước; pilot cầu chồng, cấm theo loại xe, sai dữ liệu và thiếu dữ liệu |
| CV-SIGN01 | Prototype camera nhận biển/địa hình/vật cản riêng; dữ liệu và thu/lưu duyệt trước | docs/road-perception-pilot · docs: specify road perception pilot | Thiết bị/RGB/camera calibration/dataset/license/metric/night/perf gate riêng; không dùng mock nghiệm thu thực địa |

Thứ tự: SAF-00 → NAV-HUD01 và SAF-DATA01 → SAF-AHEAD01 → SAF-HUD01 → NAV-JCT01 khi đủ nguồn; CV-SIGN01 là track R&D riêng. Mọi code step phải có spec chi tiết và root lint/test/build; nếu có Flutter thì thêm analyze/test/run. Computer Use kiểm giao diện thực sau mỗi thay đổi liên quan; không thay kiểm thực địa, không cần điều khiển Chrome chỉ để lập danh sách.

## 5. Ma trận nghiệm thu cần giữ

- Dữ liệu sự kiện biết trước ở1.200m: chưa báo ở ngoài ngưỡng; khi đi vào<=1.000m báo, sau đó cập nhật khoảng cách. Bắt đầu ở450m hoặc mới nhận dữ liệu ở450m: báo450m ngay. Khi GPS nhảy qua ngưỡng: xử lý mẫu/discontinuity trước, không hứa1km đã đủ.
- Ba biển ở900/840/780m: giữ đúng ba loại, khoảng cách và đoạn hiệu lực, không đọc chồng. Biển ở chiều ngược/đường song song/khác tầng không kích hoạt nếu xác định được không liên quan.
- Có biển60 hiện tại, biển40 phía trước, hết giới hạn, giới hạn theo xe/điều kiện, thiếu dữ liệu: không áp sai hoặc coi unknown là unlimited.
- Xe máy/ô tô đi các nhánh khác nhau; khuyến nghị làn khác xe đang ở làn nào; dữ liệu cầu/làn vắng hoặc mâu thuẫn phải giảm mức chắc chắn.
- GPS sai số/cũ/đứng yên/không biết tốc độ, offline/timeout/quota, đổi route/phiên/end/ẩn/PiP: không tiến bước hoặc phát lời không hợp lệ, không gửi lặp/tự nâng trần.
- Camera: phát hiện trong khung khác với khoảng cách thực, đúng loại/biển phụ/chiều/hiệu lực; ánh sáng/che khuất/biển gần nhau, giả dương/âm và hiệu năng; thất bại không crash hoặc biến thành cảnh báo chắc chắn.
- Evidence phải phân biệt unit/synthetic, Chrome real API, pilot dữ liệu thật và lái xe thực. Chỉ công bố phần gate đã đạt; không dùng ảnh phòng hoặc route preview để gọi cảnh báo thực địa PASS.
