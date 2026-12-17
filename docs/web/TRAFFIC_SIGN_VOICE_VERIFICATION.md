# SAF-VOICE01 — kết quả kiểm Voice Traffic Sign Alert

Ngày17/11/2026, Asia/Saigon. Phạm vi và quyết định trước code tại [contract](TRAFFIC_SIGN_VOICE_CONTRACT.md). Branch `feat/traffic-sign-voice-alerts`; commit dự kiến `feat: add traffic sign voice alerts`. Kết quả **LOCAL CHECKED: native5/5 cùng một lượt**. Chưa nghiệm thu camera nhận biển, nguồn biển thật hoặc chạy đường.

## Đã triển khai

- `TrafficSignFilter` nhận signs/speed/turn_signal/mode, mặc định standard; phân mức, nâng cảnh báo rẽ khớp xi-nhan, ngoại lệ dưới15km/h, tối đa hai câu theo mức và nhóm biển. Mã không nhận biết hoặc đầu vào sai không đọc thành lời.
- Từ điển68mã/biến thể tường minh cùng P.127(X) động; số thành chữ tiếng Việt, giữ đúng câu người dùng yêu cầu. Không suy nội dung làn từ R.411, không gộp W.222b thành đường trơn. Đây là tập hỗ trợ đã liệt kê, không phải toàn bộ QCVN.
- Cache RAM45giây theo mã đầy đủ, bắt đầu khi TTS phát onstart; reservation chống gửi lặp trước khi phát, lỗi/discard giải phóng reservation. Không thay đồng hồ hoặc tăng thời gian chờ để làm PASS.
- Dùng `SpeechPort` và `JourneyVoiceArbiter` chung: địa hình > biển khẩn > biển thường > chỉ đường > thử giọng; hủy/cũ/đóng không để câu chờ phát lại sai thời điểm. Chỉ dùng giọng tiếng Việt localService=true, có tắt tiếng và thông báo thiếu giọng/lỗi.
- Simulator QA riêng có chọn mã, slider tốc độ, xi-nhan, hai mode, bật/tắt âm, Trigger, reset, câu đọc, sự kiện và bộ đếm. PASS phát giọng đòi hỏi cả onstart và onend; không tự cộng PASS theo nút bấm.

Đối chiếu nghĩa biển bằng [phụ lục chính thức QCVN41:2024](https://datafiles.chinhphu.vn/cpp/files/vbpq/2024/11/51-bgtvt-kem.pdf),403trang; SHA256 bản tải `B6B99D0A0AEB13FE79072831857ECE15BB254D8FB7817E80E4A2739A0D2145CE`. W.225 có nghĩa trẻ em; câu nhắc trường học giữ theo yêu cầu UX, không có nghĩa mọi biển này xác nhận có trường học. Lọc/ưu tiên/45giây là chính sách NovaWay, không phải chứng nhận đáp ứng mọi quy định giao thông.

## Computer Use Chrome — lượt cuối B

Thao tác qua UI native Chrome thật tại http://127.0.0.1:5199/traffic-sign-voice.html . Giọng **Microsoft An - Vietnamese (Vietnam)**. Đầu vào mô phỏng; không tiêm SpeechSynthesis/callback giả hoặc fake clock vào cửa sổ này. Reset một lần trướcTC1, không reset giữa năm ca, không sửa code trong lượt. Ảnh từng ca được công cụ hiển thị trong phiên; ảnh cuối xác nhận năm ô PASS và bộ đếm3/3/3/0.

| Ca | Thao tác và thời gian địa phương | Quan sát | Kết quả |
|---|---|---|---|
| TC1 |12:14:44 · standard,35,none,R.301b/W.205a | `[IGNORED / SILENT]`,không câu đọc,0TTS | PASS |
| TC2 |12:14:45 · beginner,giữ hai biển trên | “Bắt buộc rẽ phải phía trước.”;onstart12:14:45,onend12:14:48 | PASS |
| TC3 |12:18:35 · standard,25,left,P.123a | “Cảnh báo! Phía trước cấm rẽ trái, tắt xi-nhan.”;onstart12:18:35,onend12:18:39 | PASS |
| TC4 |12:22:22 · standard,70,none,P.127(50)/W.201a/I.407 | Chỉ hai câu chính xác bên dưới;onstart12:22:22,onend12:22:29 | PASS |
| TC5 |12:22:23 · chỉP.127(50),giữ70/none/standard | `[COOLDOWN_SKIPPED]`,không TTS mới,TC4 tiếp tục đến hết | PASS |

TC4: “Chú ý, tốc độ tối đa năm mươi ki-lô-mét trên giờ. Cảnh báo, khúc cua nguy hiểm sang trái, giảm tốc độ.”

TC4vàTC5 được thao tác liền trong cùng lệnh Computer Use sau khi quan sát sự kiện onstart; chênh lệch timestamp một giây, dưới45giây thật. Lần quan sát cuối thấy **5/5 PASS — cùng một lượt liên tục**,TTS calls3/starts3/ends3/errors0. Trạng thái cooldown còn0 ở ảnh cuối chỉ là thời gian đã trôi sau kết quả; logTC5 vẫn ghi bị chặn tại12:22:23.

Giới hạn bằng chứng âm thanh: Chrome báo đã bắt đầu và kết thúc TTS cục bộ thật; không ghi âm hoặc đo đầu ra loa/micro, không nhận đã đánh giá chất lượng nghe ngoài đường.

## Gate tự động và lịch sử lỗi

| Gate | Kết quả cuối |
|---|---|
| `npm run lint` |exit0;hai cảnh báo Fast Refresh có trước ở AuthContext/button |
| `npm run test` |exit0;web430/430,backend357/357;34unit mới,kiểm policy/text/biên15–40–45giây/invalid/cache/ack/preemption/expiry |
| `npm run build` |exit0;giữ cảnh báo chunk lớn hiện có |
| Chrome simulator artifact |6/6,0skip/0retry/0flaky;trong đó một ca chạy đủ năm bước liên tục,ảnhTC1–TC5;mute/unknown/thiếu local voice/lỗi âm thanh/tốc độ thấp/reflow360px |
| Chrome hồi quy voice chỉ đường |3/3,0skip/0retry/0flaky;local voice theo bước và mute,không gọi giọng cloud,quota không chặn thử giọng cục bộ |

Chrome tự động dùng SpeechSynthesis fixture có nhãn QA riêng để kiểm lỗi và assertion; đó không phải bằng chứng đã nghe giọng native. Native5/5 là lượt Computer Use độc lập ở bảng trên.

Các lượt FAIL được giữ nguyên: simulator lần đầu3/6 do fixture gán voice thật vào đối tượng giả và locator trùng; lượt tiếp4/6 còn locator status trùng. Sửa test fixture/locator,không bỏ assertion audio/cooldown; lượt cuối6/6. Native lượtA đạtTC1–4 nhưngTC5 thực hiện186giây sauTC4 nên đọc lại đúng chính sách và ca nghiệm thu FAIL. Không sửa45giây để che lỗi thao tác; chạy lại từTC1,lượtB mới là5/5. User tạm dừng rồi tiếp tục trước lượtB; các thao tác bị công cụ chặn không tính thành ca đã chạy.

## Toàn vẹn, chi phí và artifact

Read-only integrity sau kiểm:21bảng đều khớp fingerprint trước đó và `protectedKeysUnchanged=true`. Không reset tài khoản/xe/mẫu mặt/hợp đồng hoặc ghi GPS. Checkout `D:/CaNhan/myProject/NovaWay` giữ nguyên thay đổi có sẵn GeneratedPluginRegistrant.swift.

HERE ledger vẫn931/1000,NAV22/50,map suy ra909/950. Không gọi HERE,Mapillary,Overpass hoặc dịch vụ TTS cloud trong simulator; không reset/nâng cap hoặc bật gói phí. Ledger local không thay hóa đơn nhà cung cấp.

Evidence local tại `C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/traffic-sign-voice-20261117/`:

- root-lint.log/root-test.log/root-build.log.
- browser.log/browser-final.log giữ lỗi cũ;browser-final-2.log/browser.json là6/6 cuối;browser-results có ảnhTC1–TC5 của fixture.
- legacy-voice.log/legacy-voice.json là3/3 hồi quy.
- simulator-build.log/preview-build.json/preview-dist-final;build xác nhận không nhúng private key hoặc thay ownerBundle.
- qcvn-41-2024.pdf và ba trang render98/106/116 dùng đối chiếu nguồn.

Preview5199 chỉ GET/HEAD,loopback,kiểm host/path,CSP connect-src none; không API/account thật. Bản owner5173 chưa được triển khai module nhận dữ liệu biển thật. Các việc còn mở ở [checklist chung](ROAD_SAFETY_IMPLEMENTATION_CHECKLIST.md): nối source đã duyệt và sự kiện theo tuyến vào LiveMap,hai setting voice sản phẩm,thử các biển ngoài thực tế. Không lấy native5/5 này để đánh dấu camera,pilot,coverage,làn/cầu,cộng đồng hoặc toàn bộ regression sản phẩm đã đạt. Không merge/push.
