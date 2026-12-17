# SAF-01 — đối chiếu kiến trúc và chất lượng bằng chứng

Ngày16/11/2026 (Asia/Saigon). Bổ sung cho [SAF-00](ROAD_SAFETY_GUIDANCE_PROPOSAL.md) sau khi chủ dự án cung cấp bài tổng hợp từ Internet/AI. Trạng thái: **đề xuất đã đối chiếu nguồn, chờ chốt phạm vi mới**, không biến nhận định trong bài thành baseline đã duyệt. Không sửa code/runtime/schema, không mở camera, không thu GPS, không bật dịch vụ hoặc thêm phí.

## 1. Phần giữ lại

- Cảnh báo xa dựa sự kiện đã được định vị và gắn đúng đoạn đường/chiều/loại xe, tiến độ theo tuyến và tuổi/độ tin cậy dữ liệu. Buffer tìm ứng viên lớn hơn1km có thể dùng để chuẩn bị; ngưỡng hiển thị mặc định1km giữ nguyên. Bắt đầu/đổi tuyến/nhận muộn bên trong ngưỡng thì báo ngay phần đường còn lại, không đảm bảo đã báo trước đủ1km.
- Tách ranh giới chức năng: dữ liệu bản đồ/khảo sát; perception địa hình/vật cản; perception biển báo; báo cáo cộng đồng là nguồn quan sát bổ sung. Chuẩn hóa để cùng lớp kiểm chứng/giải quyết xung đột/điều phối UI-voice, thay vì mỗi nguồn tự phát cảnh báo.
- Tính quãng đường dọc route, loại cảnh báo ngược chiều/đường song song/khác tầng; dùng lịch sử vị trí và độ tin cậy khi bám đường. HMM là ứng viên đánh giá, không mặc định thuật toán bắt buộc hoặc đủ để biết làn xe.
- Kiến trúc có thể hỗ trợ cộng đồng và camera để cập nhật điểm mới; tách thu thập quan sát khỏi công bố dữ liệu chính thức và hiệu lực giới hạn tốc độ.

## 2. Những khẳng định cần sửa trước khi triển khai

| Nội dung tham khảo | Quy tắc cho NovaWay |
|---|---|
| GPS điện thoại luôn sai số5–15m | Không giả định cố định. Đọc accuracy/timestamp thực, kiểm nguồn/môi trường, giữ gate hiện hành. Mẫu laptop thực đã quan sát sai số khoảng70m. Theo W3C, accuracy là bán kính độ chính xác theo mét; không suy độ chính xác làn từ số lẻ tọa độ. |
| Ép tọa độ vào tim đường là đủ | Map matching có thể nhầm nhánh/đường song song/cầu chồng; phải giữ confidence và trạng thái ambiguous/off-road. Không ép mọi điểm vào route dự kiến để che việc đi sai đường. HMM cần graph được phép dùng, ứng viên kết nối được, chuỗi thời gian và kiểm đối chứng, không chỉ tên thuật toán. |
| Buffer1,2km + heading đủ cảnh báo | Buffer là bước tìm ứng viên; lọc theo quan hệ trên tuyến, chiều và tầng đường. Heading yếu khi đứng yên hoặc đổi hướng; không lấy hướng xoay màn hình làm hướng xe. Không nhận biển của đường cong/đối diện chỉ vì khoảng cách Euclid gần. |
| Có3–5 tài khoản báo thì tự công nhận | Số lượng chỉ là tín hiệu. Cần xác thực nguồn quan sát, thời gian/vị trí hợp lý, chống lặp/gửi hàng loạt, kiểm độc lập và mức độ tin cậy. Báo cáo sự cố tạm thời có trạng thái chưa xác minh/TTL; thay đổi biển hoặc giới hạn cần duyệt bằng chứng. Không cố định3–5 thành điều kiện đầy đủ. |
| Camera đọc biển ở20–30m thì tọa độ xe là tọa độ biển | Phải đồng bộ timestamp ảnh/GPS, hiệu chuẩn và ước lượng vị trí tương đối. Ghi uncertainty; vị trí xe lúc đọc không phải vị trí biển. Cự ly20–30m là ví dụ thí nghiệm, chưa phải khoảng hoạt động đã đo của thiết bị NovaWay. |
| Camera gần biển luôn thay dữ liệu bản đồ | Kiểm nhiều khung hình, loại biển/biển phụ/chiều/làn áp dụng, tuổi dữ liệu, vị trí hiệu lực và sự nhất quán. Kết quả đọc được không tự là kết luận giới hạn đang có hiệu lực. Xung đột có nhãn chưa xác minh, đưa vào hàng chờ rà soát; không âm thầm chọn số mới hoặc luôn chọn số thấp hơn. |
| Dòng xe80→50 chứng minh giới hạn mới50 | Tốc độ quan sát có thể giảm vì ùn tắc, thời tiết, giao lộ hoặc vật cản. Chỉ gợi ý vùng giảm tốc bất thường; không tạo/cập nhật giới hạn pháp lý từ FCD. Chưa có tập người dùng/quyền và chính sách dữ liệu phù hợp thì không thu hoặc triển khai FCD. |
| Dead reckoning làm số mét chính xác khi mất GPS | Là ước lượng có sai số tăng theo thời gian; cần hiệu chuẩn, gắn cố định thiết bị, nguồn tốc độ/hướng và đối chứng. Phân biệt measured/estimated/stale; giới hạn thời gian và sai số phải đo trước khi chốt. MVP giữ tạm dừng hướng rẽ quyết định mới khi GPS không đạt, không biến ngoại suy thành GPS thật. |
| GPS luôn1Hz; bù độ trễ là cộng v×1giây | Lấy khoảng thời gian từ timestamp thật, đồng bộ thời gian và kiểm tốc độ/đổi hướng. 100km/h tương đương27,78m/s là phép đổi đơn vị, không chứng minh thiết bị cập nhật1Hz hoặc vị trí mới đúng. Nội suy hình ảnh UI có thể mượt; không được sửa timestamp mẫu, ghi GPS suy diễn hoặc xác nhận đã đi qua biển bằng ảnh chuyển động mượt. |
| Bắt buộc hai mô hình độc lập, terrain<30ms và TSR100–300ms | Bài chưa dẫn chuẩn cụ thể áp dụng cho thiết bị NovaWay. Tách interface/kiểm thử là quyết định kiến trúc hợp lý; có thể dùng chung backbone/mô hình đa tác vụ nếu benchmark đạt. Ngân sách end-to-end phải tính capture, queue, inference, tracking, decision và UI/audio; không lấy thời gian inference hoặc FPS của GPU khác làm nghiệm thu laptop/điện thoại. |
| Nửa dưới luôn là terrain, nửa trên luôn là biển | ROI là tối ưu thử nghiệm. Cần vùng chồng/khả năng phục hồi toàn khung cho đường dốc, biển treo, vật cản cao và góc lắp camera; không cắt cứng làm mất đối tượng. |
| Nháy đỏ toàn màn hình + âm chói là thiết kế mặc định | Đề xuất UI cảnh báo gọn, độ tương phản rõ, âm ngắn theo lựa chọn và ưu tiên nguy cơ. Không che toàn bản đồ/hướng rẽ hoặc gây giật mình bằng nháy toàn màn hình. FCW/cảnh báo va chạm tức thì cần metric và gate riêng, chưa thuộc cam kết bản đồ1km hoặc phanh/điều khiển xe. |

## 3. Kiến trúc đề xuất theo bằng chứng

```mermaid
flowchart LR
  M["HERE hoặc catalog khảo sát đã duyệt"] --> E["Chuẩn hóa bằng chứng + đoạn/chiều/xe + thời gian/độ tin cậy"]
  C["Báo cáo cộng đồng: quan sát chưa duyệt"] --> E
  T["Camera: địa hình/vật cản"] --> E
  S["Camera: biển báo/biển phụ"] --> E
  G["GPS + độ chính xác + tiến độ tuyến"] --> D["Kiểm hiệu lực, xung đột, phía trước và ưu tiên"]
  E --> D
  D --> H["HUD + một bộ điều phối voice"]
  E --> R["Hàng chờ rà soát; không tự xuất bản catalog"]
```

- Lớp bằng chứng cần phân biệt nguồn, thời điểm quan sát/nhận, vị trí và uncertainty, đối tượng/loại/thuộc tính, đoạn/chiều/tầng/xe áp dụng, hiệu lực, confidence và provenance. Đây là checklist cho SAF-DATA01, **không phải schema mới đã ban hành**. Điểm confidence của mô hình khác nhau không được cộng/trung bình như cùng một phép đo đã hiệu chuẩn.
- Trạng thái đề xuất: quan sát → chờ kiểm → đã xác minh → hết hạn/thu hồi; sự cố tạm thời có đường riêng với nhãn chưa xác minh và TTL. Quy tắc gộp dựa cùng sự kiện và các nguồn độc lập, giữ lịch sử sửa/thu hồi và phân quyền duyệt catalog riêng. Không coi quyền duyệt hợp đồng xe hiện tại là quyền duyệt dữ liệu đường bộ.
- Hiệu lực biển, data-map/AI conflict và quyền loại xe phải được quyết định trước voice tốc độ. Thứ tự cảnh báo phụ thuộc urgency, TTC nếu có cơ sở, confidence và thời hạn; hướng rẽ sát không bị chìm dưới thông tin biển thường. Không quy mọi cảnh báo địa hình luôn khẩn cấp hơn mọi hướng rẽ.
- Nhiều nguồn có cùng cảnh báo phải dedupe; màn hình/âm thanh không phát ba lần. Quá nhiều cảnh báo trong1km phải chọn phần cần hành động, không đọc một hàng đợi dài không còn đúng thời điểm.

## 4. Lộ trình thực tế và các bước bổ sung

Theo yêu cầu tiếp tục lập list: [SAF-PLAN01 — checklist triển khai và nghiệm thu](ROAD_SAFETY_IMPLEMENTATION_CHECKLIST.md) tách giai đoạn đầu, cộng đồng và R&D; giữ nguyên các điều kiện bằng chứng dưới đây.

Giai đoạn đầu giữ NAV-HUD01/SAF-DATA01/SAF-AHEAD01/SAF-HUD01 của SAF-00: dữ liệu pilot có nguồn/được phép dùng, nguồn thật tách mẫu tổng hợp, cảnh báo1km đúng tuyến và trải nghiệm không chồng âm. HERE vẫn là nền bản đồ; nội dung AI tham khảo về OpenStreetMap không phải yêu cầu đổi provider.

| ID đề xuất | Phạm vi / thời điểm | Branch / commit dự kiến | Gate trước code hoặc tích hợp |
|---|---|---|---|
| SAF-01 | Lượt này: đối chiếu các khẳng định và cập nhật backlog; docs-only | docs/road-safety-evidence-refinement · docs: refine road safety evidence requirements | Nguồn chính, link/traceability/thuật ngữ, không runtime/fee; scope sản phẩm mới chờ chốt |
| LOC-MM01 | Sau dữ liệu pilot: so sánh phép chiếu hiện có với matcher có confidence/HMM nếu cần | docs/route-matching-evaluation · docs: define route matching evaluation | Có graph/quyền dùng; đối chứng đường song song/cầu/hairpin/ngoài tuyến/đứng yên/GPS nhiễu; không dùng dịch vụ trả phí chưa duyệt |
| SAF-COM01 | Giai đoạn2: báo cáo nhanh, xác thực chéo, moderator, TTL và thu hồi | docs/community-road-observations · docs: define community road observations | Chính sách dữ liệu/quyền/retention/rate limit; mô hình chống báo cáo lặp; thao tác không buộc tài xế nhập dài khi xe chạy; không auto3–5 |
| LOC-DR01 | R&D sau đó: bù trễ/nội suy UI, cảm biến và dead reckoning có ràng buộc | docs/navigation-estimation-pilot · docs: specify navigation estimation pilot | Phân biệt đo/ước lượng; accuracy tăng, giới hạn mất GPS và đối chứng thiết bị; phần OBD2/phần cứng vẫn hoãn theo quyết định trước |
| SAF-FCD01 | Giai đoạn3 có điều kiện: phân tích vùng giảm tốc từ dữ liệu tổng hợp | docs/road-slowdown-research · docs: define aggregated slowdown research | Có lượng mẫu/nguồn độc lập/quyền và chính sách aggregate; không lưu/thu thêm rawGPS mặc định; không tạo giới hạn pháp lý từ tốc độ trung bình |

CV-SIGN01 vẫn là prototype riêng với dữ liệu/thu-lưu/hiệu chuẩn/benchmark trước; cộng đồng không cần chờ camera AI để có luồng quan sát. Không tự triển khai mọi hướng cùng lúc, không nâng/reset HERE cap1000/map950/nav50, không cài SDK mua hoặc gọi cloud inference. Chỉ duyệt chính sách thu/lưu khảo sát sau khi có phương án giảm định danh/không lưu ảnh mặt thô phù hợp quy tắc dự án.

## 5. Gate bổ sung để tránh công bố quá mức

1. Cùng một người gửi5lần, nhiều tài khoản gửi cùng một quan sát không độc lập, vị trí/timestamp không hợp lý, báo nhầm chiều: không tự xác nhận biển/giới hạn. Sự cố được sửa/thu hồi/hết hạn phải biến mất đúng thời điểm.
2. Map80, camera đọc40: thử cả biển công trường đúng chiều đang có hiệu lực, biển đường bên cạnh, biển phụ theo giờ/loại xe, OCR sai và dữ liệu cũ. Không có kết luận tự động chung “camera luôn thắng”.
3. Dòng xe cùng giảm tốc vì kẹt xe/đèn tín hiệu: không tạo biển50 hoặc thay giới hạn80. Thiếu mẫu giữ unknown, không dựng thống kê.
4. Vị trí xe khi chụp cách biển30m, ảnh và GPS lệch thời gian, sai pose: khoảng cách/định vị phải mang uncertainty, không tự ghi tọa độ biển bằng tọa độ xe.
5. Mất GPS ở hầm, xe dừng/đổi hướng, cảm biến nhiễu, điện thoại đổi tư thế: không đưa estimated vào publisher hay milestone như measured; nội suy hết hạn phải dừng. Timestamps giữ nguyên; không dùng FPS làm metric độ chính xác.
6. Biển và vật cản ngoài ROI dự kiến, hai luồng tranh tài nguyên/nhiệt/low-light: đo false negative, latency end-to-end p95/p99, tuổi kết quả và performance theo thiết bị. Các ngưỡng cụ thể chốt ở pilot, chưa lấy<30ms làm pass.
7. Các nguồn cùng cảnh báo + hướng rẽ sắp đến: một lời còn hợp lệ, không nháy toàn màn hình/che route; voice bị hoãn phải bỏ nếu đã qua điểm cần cảnh báo.

Các gate trên đều **NOT_RUN cho tính năng mới**. Docs QA không được tính là test Chrome/đi đường/CV đã đạt.

## 6. Nguồn chính đã đối chiếu16/11/2026

- [W3C Geolocation §9.1](https://www.w3.org/TR/geolocation/#dom-geolocationcoordinates-accuracy): accuracy là bán kính độ chính xác theo mét, không phải bảo đảm5–15m.
- [TomTom map matching](https://docs.tomtom.com/navigation/android/guides/navigation/map-matching): có confidence/off-road, tình huống nhầm đường, và phân biệt SoftDR ước lượng khi mất GNSS. Dùng để đối chiếu khái niệm, không tích hợp/đăng ký TomTom hoặc mượn giới hạn proprietary cho NovaWay.
- [Waze: road features alerts](https://support.google.com/waze/answer/14964557?hl=en) và [map editing](https://support.google.com/waze/answer/14324943?hl=en): mô tả đóng góp/kiểm soát bởi đối tác và editor, không chứng minh quy tắc3–5 báo cáo là đủ để công nhận giới hạn.
- [Detection-segmentation convolutional neural network for autonomous vehicle perception](https://arxiv.org/abs/2306.17485): nghiên cứu các kiến trúc đa tác vụ detection/segmentation. Có thể tách trách nhiệm logic nhưng không suy bắt buộc mỗi tác vụ một mạng độc lập. Kết quả GPU trong bài không phải benchmark thiết bị NovaWay.
- [HERE road-link attributes](https://docs.here.com/routing/docs/road-link-attributes): dữ liệu giới hạn/biển/road graph cần capability phù hợp; không suy FCD thành quy định. Pricing/entitlement/coverage cho phần mở rộng vẫn chưa được xác minh và không được bật trong lượt này.
