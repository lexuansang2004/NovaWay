# SAF-VOICE02 — tích hợp chuyến đi và kết quả kiểm

Ngày17/11/2026, Asia/Saigon. [Đặc tả trước code](JOURNEY_SIGN_INTEGRATION.md). Branch `feat/journey-traffic-sign-integration`; commit `feat: integrate traffic sign alerts into journeys`. **LOCAL CHECKED, đã nạp bản local5173**. Cảnh báo đường thật chưa nghiệm thu vì chưa có catalog nguồn được duyệt.

## Kết quả trong dự án

LiveMap gọi `useJourneySafety`, nhận catalog/position qua `JourneySafetySource` trong context. Route/shape/xe/chiều/tầng/hiệu lực/confidence và tiến độ được kiểm trước khi đưa vào HUD/TTS. Không dựng metadata đường từ polyline HERE. Source mặc định unavailable, không đọc catalog fixture trong live mode và không tự gọi dịch vụ mới.

`useJourneyVoice` tạo một controller biển trên cùng arbiter với chỉ đường/địa hình. Có công tắc cảnh báo an toàn và mode tiêu chuẩn/mới lái riêng với chỉ đường; lưu preference theo user, không lưu GPS/mã biển/log. Unknown tốc độ không thành0. Câu báo trước có lời mở đầu phân biệt với giới hạn đang áp dụng. Mã chưa biết, mã mâu thuẫn với giới hạn, vị trí cũ/sai tầng/khác tuyến hoặc lời hết hạn không được phát.

Cụm tốc độ có vòng giới hạn hiện tại; một thẻ biển phía trước và phần danh sách giữ mét riêng. Tại điểm hiệu lực, giới hạn chuyển sang phần hiện tại, không đọc như biển sắp tới. Màn hình ngang dùng cụm tốc độ nằm ngang và đặt thẻ biển tránh header/zoom/nút kết thúc; mini ẩn card full.

## Gate cuối

| Kiểm | Kết quả |
|---|---|
| `npm run lint` |exit0;hai warning Fast Refresh cũ và một warning ở QA entry tách biệt |
| `npm run test` |exit0;web438/438,backend357/357;8unit mới cho context/source/route/active-limit/không đọc nhãn thô/preference/job hết hợp lệ |
| `npm run build` |exit0;giữ cảnh báo chunk lớn cũ |
| Chrome regression |59/59,0retry;gồm15integration + module voice cũ, chỉ đường/GPS/HUD/mini |
| Guard QA sau cùng |15/15integration,0skip/0retry/0flaky;guard yêu cầu đúng loopback fixture API5319 và key giả trước khi giả lập GPS |
| Managed production build |smoke login visible,0bootstrap error,0external request;server key không có trong bundle |
| Chính artifact đã nạp5173 |1/1;settings an toàn/chỉ đường độc lập, unknown source,không QA control;API/auth giả lập trong Chrome profile riêng,HERE gateway bị chặn trước khi gửi |

Không cộng15rerun vào59 để gọi74ca độc lập. `browser-regression-final.log` giữ59ca; `browser-15.json`/`browser.json` giữ15ca cuối. Các ca mới kiểm ngưỡng1001→1000m,45giây,tắt/bật và mode lưu qua reload,missing/GPS/stale/layer/speed,xi-nhan,stop/mini,giới hạn60→50→30 đúng điểm,ba biển cách1/61/121m và320×640/740×360/1280×800.

## Computer Use native

Thao tác chính giao diện App/LiveMap qua entry QA tại http://127.0.0.1:5197/journey-safety.html . Nhãn cố định chỉ rõ GPS/API/catalog mô phỏng; không dùng tài khoản chủ dự án. Không thay SpeechSynthesis bằng fixture trong cửa sổ native: QA chỉ quan sát onstart/onend/onerror của utterance thật và chuyển tiếp callback gốc.

| Thao tác | Quan sát thực |
|---|---|
| Tìm địa điểm → chọn kết quả → tính tuyến → bắt đầu |Tuyến mẫu xe máy2,2km,header rẽ phải, tốc độ70 và giới hạn hiện tại60; ngoài1001m chưa có card/voice |
| Nhập1000m rồi phát lại ngay trong cùng lệnh CUA |Card1,0km/biển50,giới hạn hiện tại vẫn60;chỉ một AUDIO_STARTED,không đọc trùng |
| Quan sát sau phát |AUDIO_ENDED của đúng câu mở đầu và tốc độ năm mươi;không đọc mã biển |
| Tắt cảnh báo,phát địa hình mẫu |Không thêm sự kiện TTS;giọng chỉ đường vẫn tắt riêng |
| Bật lại,phát địa hình mẫu |AUDIO_STARTED rồi AUDIO_ENDED cho cảnh báo ổ gà;không chồng với câu biển đã kết thúc |
| Chọn khác tầng đường |GPS vẫn có tốc độ70,giới hạn thành—,card biến mất;thông tin yêu cầu vị trí khớp tuyến thay vì áp biển sai tầng |
| Để GPS không cập nhật |Header chuyển chờ GPS,không giữ giới hạn như vẫn mới |

Hai cửa sổ QA đầu cần điều chỉnh harness: viewport cố định cao hơn vùng hiển thị nên mở lại với viewport tự nhiên; phiên giữ15phút hết hạn trong lúc kiểm nên mở lại với thời gian dài hơn. Đây không phải ca sản phẩm PASS; các quan sát sau được thực hiện trên cửa sổ mới. Combo Chrome có popup riêng: một click AX bị chặn do geometry cửa sổ phụ, đã reobserve và chọn bằng screenshot đúng popup; không bypass công cụ. Native có ảnh hiển thị trong phiên. Callback thật xác nhận phát TTS; chưa đo loa/micro hay khả năng nghe ngoài đường. Giả lập60→50→30 đã chạy tự động, không gọi đó là lái xe thật bằng native.

## Lỗi đã sửa và kết quả trước đó

- Lượt integration đầu0/12 vì điểm GPS mẫu đầu ở199m vượt gate tiến độ150m ban đầu; chỉnh vị trí mẫu, giữ gate sản phẩm. Một unit test chọn nhầm phần tử sự kiện cũng được sửa đúng id.
- Lượt sau4/12: biển60 tại đúng gốc được đọc nhầm là phía trước. Sửa integration tách active speed limit khỏi ahead list/TTS, thêm unit bảo vệ; không loại P.102 hoặc mọi biển khác tại0m.
- Sau sửa đạt11/12,còn kỳ vọng dấu phẩy so với formatter khoảng cách sẵn có. Kỳ vọng đổi theo định dạng app; số mét biển dưới1km hiển thị từng mét.
- Bổ sung geometry phát hiện card/gauge che HUD ở740×360; sửa layout rồi đạt12/12. Kiểm45giây ban đầu cài fake clock sau khi controller giữ Date.now nên không thực sự đổi đồng hồ của controller; cài clock trước mount để kiểm đúng, không thay45giây sản phẩm.
- Chạy nhiều root/browser song song gây Windows out-of-memory/thread-resource error;root lint/build và một số backend import fail. Cùng lượt browser có2bootstrap timeout,57/59. Chạy tuần tự với RAYON_NUM_THREADS=2:root cả ba exit0,backend357/357 vàChrome59/59. Không xóa log fail hoặc tính fail thành PASS.

## Runtime, dữ liệu và giới hạn

Bản đã nạp: `/assets/index-DGLe6a6P.js`,SHA256 `d22c7da921184fe9132615049d64f60a019da996c186eb5f43555130e00b829b`. Có backup local trước nạp,copy assets rồi index;không restart backend/DB. Bundle không có QA fixture id hoặc private key,QA HTML không được build vào main. Production artifact smoke trên5173 dùng API mô phỏng và chặn `/here/`,không tiêu lượt nhà cung cấp hoặc ghi dữ liệu chủ dự án.

Read-only fingerprint21bảng và protectedKeys khớp sau kiểm. HERE ledger giữ931/1000,NAV22/50,map suy ra909/950,không reset/nâng cap hoặc bật paid TTS/source. CheckoutD: giữ nguyên thay đổi GeneratedPluginRegistrant.swift có sẵn;code ở worktree hiện hành,không merge/push vào develop.

Evidence: `C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/journey-sign-integration-20261117/` chứa root-*-final.log/root-lint-isolation.log,các browser*.log lịch sử, browser-15.json,owner-artifact.log/json,managed-build.log,deployment.json và backup. Helper native giữ cửa sổ cho CUA không phải một ca nghiệm thu tự động.

**Phần còn thiếu để dùng ngoài đường:** nguồn biển được đối chứng có quyền sử dụng, adapter matcher/road-link/tầng đáng tin cậy và pilot điện thoại ngoài trời. Main app hiện báo rõ chưa có dữ liệu cho tuyến khi default source unavailable. Cơ chế đã nối và kiểm bằng mô phỏng;chưa có camera tự phát hiện biển hoặc coverage đường thật. Xem [checklist](ROAD_SAFETY_IMPLEMENTATION_CHECKLIST.md).
