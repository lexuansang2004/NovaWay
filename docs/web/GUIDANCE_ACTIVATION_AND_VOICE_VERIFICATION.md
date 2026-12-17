# NAV-W02 / NAV-W03 — xác minh ngày 15/11/2026

Phạm vi: sửa bắt đầu chỉ dẫn, kiểm tuyến theo loại xe và voice từng bước trên web local. Yêu cầu được ghi trước code tại [đặc tả](GUIDANCE_ACTIVATION_AND_VOICE_SPEC.md). Đây là kết quả kiểm local, chưa phải nghiệm thu chỉ dẫn ngoài đường hoặc toàn dự án.

## Kết quả và hành vi

| Hạng mục | Kết quả | Bằng chứng / giới hạn |
|---|---|---|
| Bắt đầu chỉ dẫn tự định vị | PASS code/Chrome tổng hợp | Trước đây chỉ kiểm mẫu có sẵn mà không mở watch. Nay một click mở watch local; thiếu GPS tốt hiện trạng thái chờ, có mẫu tốt tự cập nhật. Không tự bật chia sẻ GPS. |
| Watch và quyền chia sẻ | PASS unit/Chrome | Tái sử dụng watch đã chia sẻ; local-only không mở socket publisher hoặc phát vị trí. Giữ pause, visibility main/PiP, cleanup/end/logout và gate50m/15s. Không biến tốc độ thiếu thành0. |
| Loại phương tiện | PASS unit/adapter | Backend lấy loại xe từ trip: motorbike→scooter, car→car. Mỗi HERE section phải có mode khớp. Loại tuyến thiếu/sai mode, critical notice, notice vi phạm vehicle/access/turn hoặc scooter highway dù severity info. |
| Nút start và UI | PASS Chrome + Computer Use | Native phát hiện start bị đẩy thấp sau setting voice; footer đã tách khỏi vùng cuộn. Ca geometry320/390/1280 đạt. Map giữ toàn vùng khi bắt đầu. |
| Voice theo bước, tắt riêng | PASS unit/Chrome; local TTS được trình duyệt nhận | Chuẩn bị/gần rẽ/đến đích, không đọc lại mỗi GPS tick. Toggle giữ chữ/tuyến khi tắt; preference boolean theo tài khoản. Chỉ chọn voice Việt local, không fallback cloud. |
| Voice cảnh báo ưu tiên | PASS unit qua adapter | Một bộ điều phối; terrain ngắt chỉ đường, sau đó chỉ đọc chỉ dẫn mới còn hợp lệ. Tắt chỉ đường không tắt terrain. Nguồn terrain thực của web chưa nối: NOT_RUN tích hợp cảm biến/cảnh báo thật. |
| HERE mới trên bản đã sửa | NOT_RUN | Trần tổng cục bộ500/500 đã hết. Không gọi geocode/routing mới, không nâng/reset trần. NAV vẫn4/20. |
| Chạy ngoài đường, tốc độ thật | NOT_RUN | GPS laptop khoảng69m, chưa đạt gate tiến độ. Không giả độ chính xác, không đưa tọa độ tổng hợp vào tài khoản chủ. |

Chế độ scooter của HERE hỗ trợ xe máy; route có thể vẫn trả notice khi không đáp ứng yêu cầu tránh đường, nên adapter loại các trường hợp đó. Car dùng mode car. Tuy nhiên planning hiện dùng `departureTime=any`, không bật traffic/time-aware để tránh thêm hạng mục tính phí. Vì vậy chưa xác minh giờ cấm; chưa có kích thước ô tô để cam kết mọi ngõ hẹp phù hợp. UI nêu rõ giới hạn và nhắc đối chiếu biển báo. Không đánh đồng highway với mọi quốc lộ. Nguồn: [HERE scooter](https://docs.here.com/routing/docs/routing-v8-scooter-routing), [car](https://docs.here.com/routing/docs/routing-v8-car-routing), [time-dependent routing](https://docs.here.com/routing/docs/routing-v8-time-dependent-routing).

## Các gate đã chạy

| Gate cuối | Kết quả |
|---|---|
| `npm run lint` từ repo root | exit0; hai cảnh báo Fast Refresh có sẵn |
| `npm run test` từ repo root | exit0; web323/22 files, backend325/44 suites |
| `npm run build` từ repo root | exit0; cảnh báo kích thước chunk có sẵn |
| Chrome fixture tổng hợp | 154/154 PASS,0 skipped,0 flaky, không retry |
| NAV-W02 trước tích hợp voice | 37/37 PASS; là lượt riêng, không cộng vào154 |
| Voice unit | 10 ca trong323 web; priority/preempt/latest/expiry/dedupe/mute/local-only/cancel/error/storage |
| Bảo toàn dữ liệu | Fingerprint21 bảng và hash2 file khóa bảo vệ khớp trước/sau |

Lượt Chrome trước gate cuối có3 lỗi thứ tự focus do fixture chưa tính các control voice mới; sửa kỳ vọng theo UI rồi chạy lại đầy đủ154. Unit ban đầu dùng matcher không được hỗ trợ và TypeScript từ chối constructor parameter properties; đã sửa, gate cuối đạt. Không bỏ assertion lỗi runtime hoặc giảm gate GPS để qua kiểm thử.

## Computer Use trên Chrome

Tài khoản chủ đã đăng nhập sẵn bởi người dùng. Tab thực được tải bundle mới, mở thông tin chuyến, bấm “Thử giọng chỉ đường”: SpeechSynthesis được nhận, UI chuyển “Đang đọc hướng dẫn”, sau đó trở về tắt. Preference để tắt như ban đầu. Đây là xác nhận API/phản hồi UI, không phải đo âm thanh bằng phần cứng hoặc nghiệm thu khi lái xe.

Một cửa sổ Chrome QA riêng có nhãn rõ “GPS/API MÔ PHỎNG”, dùng REST/WS/raster/GPS tổng hợp và voice Việt local thực. Qua Computer Use: bật voice, bấm start một lần → chờ GPS; cấp mẫu tốt →110m rẽ phải; mẫu gần rẽ →20m; mẫu qua rẽ →90m bước tiếp. Mẫu quá15s trở lại chờ, mẫu mới tiếp tục đúng. Tắt voice vẫn giữ chỉ dẫn bằng chữ. Định vị local không gửi lên server. Cửa sổ QA đã đóng; tab chủ và runtime để mở. Không mở camera/thu mẫu mặt hoặc ký/duyệt hồ sơ chủ trong lượt này.

Không xem manual test chỉ chờ cửa sổ đóng là một ca chức năng tự động PASS. Các thao tác quan sát ở đoạn trên tách riêng khỏi154 ca fixture.

## Runtime, chi phí và dữ liệu

- Nạp web tại `http://localhost:5173`, API local3019 đã restart; gateway và database giữ nguyên. Asset `index-CqXNKO6p.js`, SHA256 `cd44792b186fb1b13ab7eaacf715204213a508dc8e11aa7c13bf898a4c639ea8`. Key HERE thật không có trong client. Tài liệu không chứa key, JWT, hồ sơ, tọa độ hoặc nội dung hợp đồng.
- Ledger tổng487→500 do13 raster requests khi mở bản đồ; NAV4 không đổi. Đây là trần cục bộ, không phải bằng chứng hạn mức miễn phí tháng của HERE đã hết. Không đổi gói, billing, quota, reset ledger hoặc bật traffic/time-aware/cloud TTS. Việc dùng cùng HERE account ở nơi khác không nằm trong trần local này.
- Dữ liệu owner21 bảng và2 file khóa bảo vệ khớp baseline; vẫn giữ chuyến đang có. Không migration/reset/ghi GPS giả. Không lưu ảnh khuôn mặt thô. Preference voice chỉ boolean có version theo tài khoản; đích/tuyến/cue âm thanh giữ RAM và dọn theo phiên.
- Worktree thực hiện: `C:/Users/LENOVO/.codex/worktrees/here-web-map/NovaWay`; checkout `D:/CaNhan/myProject/NovaWay` không sửa trong lượt này, giữ thay đổi mobile có sẵn. Không push/PR/merge.
- Evidence local riêng: `C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/navigation-voice-20261115`. Các file root gate, `final-browser.json`, `native-verification.json`, `integrity-all-result.json` và metadata deploy được giữ ở đó; không đưa dữ liệu cá nhân vào Git.

Voice chỉ dùng `localService=true`, khác với voice từ dịch vụ từ xa; ngắt cảnh báo dùng cancel trước khi phát ưu tiên. Nguồn: [MDN localService](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisVoice/localService), [MDN cancel](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesis/cancel).

Trước khi tuyên bố nghiệm thu dẫn đường thực tế cần: GPS thiết bị đủ chính xác khi di chuyển, kiểm các chặng/tốc độ/tái định tuyến với đường thực, HERE mới trong ngân sách còn hợp lệ và tích hợp nguồn terrain thật. Không gán PASS cho các mục chưa chạy này.

## NAV-W04 — phản hồi sau khi người dùng thử giọng (15/11/2026)

Người dùng báo nghe tên thương hiệu sai và chạm giới hạn khi tính tuyến. Đã đọc code/ledger/status thật: limit500,used500,NAV4/20,createdAt01/11/2026. Trần này dùng chung raster/metadata/tìm địa điểm/tính tuyến và giữ qua restart; không phải500 lần người dùng bấm chỉ đường, không phải quota tháng do HERE báo. Thông báo cũ gom429 thành “Vui lòng chờ” không đúng với trần local đã hết.

Sửa UI theo mã lỗi hiện có: `NAV_BUDGET_EXHAUSTED` hiện nguyên nhân dừng để tránh phí, không hứa chờ sẽ tự đặt lại; khóa tìm/tính tuyến sau phản hồi này trong cùng trip, kể cả đóng mở modal/đổi đích. Mã429 khác vẫn được diễn giải giới hạn tần suất, không gán khóa budget. Nút thử giọng xuất hiện trong modal ngay cả chưa có route, dùng local SpeechSynthesis và không gọi HERE. Không thay HTTP/schema hoặc server/gateway, không tăng/reset quota.

Tên NovaWay được chuyển sang gợi âm “Nô va Uây” chỉ trong payload tiếng Việt gửi cho bộ phát giọng. Tên UI, nội dung instruction và dữ liệu gốc giữ nguyên; từ dài chứa tên không bị đổi. Cách đọc tên nguyên bản là đầu vào chưa phù hợp với giọng Việt; không khẳng định thuật toán đã nghe và phân tích được âm sai mà người dùng báo. Unit/browser xác nhận payload mới, local voice được Chrome nhận; độ tự nhiên/phát âm nghe bằng tai chưa được nghiệm thu. Web Speech dùng ngôn ngữ và voice được chọn: [MDN utterance.lang](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisUtterance/lang); chỉ chọn [localService](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisVoice/localService), không cloud.

Gate mới: root lint/test/build exit0, web324/backend325; Chrome156/156,retries0,skipped0,flaky0 (5,8phút). Thêm regression độc lập về khóa budget/đóng mở/đổi đích/voice thử sau budget và rate limit tạm thời; unit speech kiểm cả payload và instruction bất biến. Đây là số lượt mới, không cộng154 của W03. Hai cảnh báo lint Fast Refresh và build chunk size có sẵn còn giữ.

Computer Use trên Chrome owner: reload bundle mới, bấm thử giọng khi chưa có route nhận trạng thái đang đọc; lấy vị trí mới khoảng69m, chọn điểm trên map và bấm tính tuyến một lần. API thật trả budget, UI hiện thông báo mới và nút tính bị khóa. Bấm thử giọng vẫn phát được, preference owner giữ bật như trước lượt này. Không gọi HERE upstream vì ledger đã hết; trước/sau500,NAV4 không đổi.

Cửa sổ QA riêng có nhãn GPS/API tổng hợp và dùng local voice thực: start→chờ GPS→110m rẽ→20m rẽ→90m bước tiếp. Tắt voice được nhận, vẫn giữ route; mẫu hết hạn quay lại chờ. Cửa sổ này đã đóng, trả lại tab owner với modal/giọng thử sẵn dùng. Không đưa GPS tổng hợp vào tài khoản thật, không mở camera/ký/duyệt hoặc kết thúc trip. Manual waiting test không được cộng vào156 chức năng.

Bundle mới `/assets/index-iAGUXdZ-.js`, SHA256 `938f3bae6898efd39f87cc9988461d994b31f51db1647c22166927eac62942a4`, không có key thật. Chỉ deploy web, không restart API/gateway/DB. Fingerprint21 bảng và2 key files trước/sau khớp. Evidence riêng: `C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/guidance-feedback-20261115`. Không đổi billing/phí/hạn mức, checkout D: không chạm, không push/PR/merge. HERE route mới, dẫn đường thực địa và đánh giá thính giác vẫn NOT_RUN.
