# SAF-VOICE02 — nối cảnh báo biển vào chuyến đi

17/11/2026. Chủ dự án yêu cầu tích hợp SAF-VOICE01 vào dự án và kiểm hoạt động. Branch `feat/journey-traffic-sign-integration`, commit `feat: integrate traffic sign alerts into journeys`. Đặc tả này được viết trước code. Giữ nguyên giới hạn HERE và chính sách dữ liệu; không đăng ký nguồn trả phí.

## Luồng và nguồn

LiveMap sử dụng source interface qua React context, mặc định unavailable. Context nguồn nhận tripId, NavRoute và loại xe do plan máy chủ xác định; subscribe trả cleanup. Snapshot gồm SafetyCatalog/SafetyPosition đã gắn đường cùng xi-nhan left/right/none/unknown. Chỉ adapter đã được đối chứng mới có thể cung cấp catalog verified; bước này chưa có dataset thật, không coi nhãn verified tự nó chứng minh quyền dùng hoặc độ đúng.

Không suy roadLinkId/tầng/heading/làn từ polyline HERE. Catalog phải đúng route id và toàn bộ polyline; evaluateRoadSafety kiểm catalog/chiều/xe/tầng/thời hạn/confidence. Vị trí nguồn và tiến độ chỉ dẫn không được lệch quá max(30m, accuracy). Thiếu, sai, cũ, off-route, không guiding hoặc không có loại xe → không đưa biển/giới hạn như đã biết. Source throw/late/đổi trip/route phải bỏ qua; không polling hoặc retry network mới. Dữ liệu chỉ trong RAM, không API/DB/WS mới.

SafetyEvent thêm optional signCode. Speed_limit ánh xạ P.127(limitKmh) từ số đã kiểm; mã có sẵn phải khớp loại và số, nếu mâu thuẫn không phát voice. Các biển khác cần mã explicit trong từ điển; label không được đưa trực tiếp vào TTS. Engine vẫn kiểm sự kiện không có mã để hiển thị dữ liệu có nguồn, nhưng không tự suy mã từ nhãn.

## Giao diện và âm thanh

- Trong chuyến đi có công tắc **Giọng cảnh báo an toàn** độc lập **Giọng chỉ đường**, cùng lựa chọn standard/beginner trong phần thông tin. Cảnh báo an toàn điều khiển cả biển và địa hình. Mặc định cảnh báo bật để giữ hành vi terrain cũ; lựa chọn chỉ lưu user-scoped `{version:1,enabled,mode}`, có fallback RAM khi storage lỗi. Không lưu mã biển/GPS/log giọng. Chưa có xi-nhan thì dùng unknown, không suy từ thao tác rẽ dự kiến.
- Chỉ chạy khi chuyến/tuyến guiding/visible/GPS đủ chất lượng. Voice biển dùng tốc độ mẫu thiết bị còn mới, không lấy unknown thành0; chưa có tốc độ thì vẫn có hình nhưng chưa phân loại voice. Không dùng tốc độ ước lượng thành giới hạn pháp lý.
- Controller biển dùng chính arbiter của useJourneyVoice: terrain > sign urgent > sign > navigation > test. Tắt an toàn hủy ngay terrain/sign, không tắt chỉ đường; tắt chỉ đường không tắt an toàn. Mỗi code45giây tính từ onstart, không tạo controller mới mỗi tick/đổi menu. Đổi route hủy lời chờ, giữ cooldown trong chuyến; hidden/end/user thay đổi cleanup.
- Cảnh báo trước điểm hiệu lực được mở đầu “Phía trước có biển báo, hãy chú ý quan sát.” rồi câu chuẩn của module, để không đọc giới hạn sắp tới thành giới hạn đang áp dụng. Không đọc tên/mã biển từ dữ liệu thô. Lời đang chờ hết hạn hoặc điều kiện nguồn/GPS/route thay đổi phải bỏ.
- Cụm tốc độ hiện có bổ sung vòng biển đỏ cho giới hạn hiện tại (unknown là dấu —). Cảnh báo sắp tới giữ nhãn/mét riêng, không áp giới hạn sớm. Một card gọn trên bản đồ và danh sách đầy đủ trong thông tin; không phủ full map bằng trang dài. Không có nguồn thì thông tin ghi rõ chưa có dữ liệu biển đã kiểm chứng. Mini không thêm card che form.
- Khi đúng điểm bắt đầu hiệu lực, giới hạn thuộc phần hiện tại, không tiếp tục đọc như biển tốc độ phía trước. Biển khác tại0m vẫn được bộ lọc xét bình thường. Cả mã đã chọn trong lời chờ phải còn hợp lệ, không giữ câu ghép nếu một biển đã qua.

## Kiểm thử và phạm vi đạt

QA entry riêng dựng cùng App/LiveMap/voice hook bằng provider fixture có nhãn cố định; không thêm dataset giả/global injection/QA controls vào main entry. Auth/API/GPS mô phỏng được cô lập ở test harness, không dùng tài khoản chủ dự án. Năm ca voice gốc vẫn hồi quy. Kiểm integrated UI1km/current-upcoming/silent/urgent/cooldown, setting độc lập và lưu qua reload/user, mất nguồn/GPS/speed/route/hidden/end, source late/error/fixture rejection, map mini/320px/landscape và audio error/no cloud. Native Computer Use phải thao tác thực trên app QA với TTS cục bộ thật, ghi rõ callback khác đo loa. Root lint/test/build bắt buộc. Kiểm owner sau nạp chỉ đọc, không tính HERE mới hoặc giả mạo GPS owner.

LOCAL CHECKED chỉ có nghĩa code được tích hợp và kiểm trên chuyến mô phỏng. Pilot thật, source catalog được duyệt, camera/làn/cầu và GPS điện thoại ngoài trời vẫn có gate riêng. Không hứa cảnh báo biển đường thật khi chưa có nguồn.
