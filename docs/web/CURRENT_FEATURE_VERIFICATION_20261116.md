# QA-CUR01 — checklist hiện trạng và kiểm thử16/11/2026

Yêu cầu: lập danh sách việc cần làm, khởi động lại dự án và dùng Computer Use kiểm từng chức năng đã làm trên Chrome chủ dự án mở sẵn. Branch `docs/current-feature-verification`, commit `docs: record current feature verification checklist`.

## 1. Runtime và nguyên tắc bằng chứng

- API3019 và web5173 đã khởi động bằng launcher private-owner, giữ DB5434/DPAPI keys/owner account; không seed/reset/migrate dữ liệu. Web giữ asset NAV-LOC01 `index-DbOc6kd3.js`.
- Trước native: HERE total801/1000, NAV14/50, map787/950. Không nâng/reset cap hoặc sửa billing; tối đa4NAV mới cho lượt native có chủ đích, không retry tự động. Không coi cap local là hóa đơn HERE.
- Baseline integrity21bảng +2key files trong evidence ngoài Git. Không ghi số định danh, địa chỉ nhà, tọa độ, token hoặc ảnh mặt vào báo cáo; không tự sửa giấy tờ, mật khẩu, mẫu mặt hoặc gửi/ký thỏa thuận của chủ dự án chỉ để kiểm UI.
- Native: thao tác thật bằng skill computer-use/sky; user tự đăng nhập và xử lý hộp quyền nếu hiện. Fixture: API/GPS/camera/TTS tổng hợp ở origin5197/5198 riêng, không đưa vào tài khoản thật. Giữ phân biệt hai lớp bằng chứng; không nghiệm thu tốc độ/địa hình khi laptop đứng yên.
- Trạng thái dưới đây cập nhật theo kết quả thật: PASS chỉ trong phạm vi ghi rõ, FAIL khi sai, NOT_RUN khi chưa thử, NOT_IMPLEMENTED khi chưa có code.

## 2. Các việc cần kiểm trên phần đã triển khai

| ID | Chức năng / kiểm tra cần làm | Tự động hôm nay | Computer Use hôm nay |
|---|---|---|---|
| C01 | Khởi động API/web, đúng bản build, phiên đăng nhập và thông báo lỗi phiên | Credentials16/16; login18/18; session27/28, một kỳ vọng request cũ cần sửa | PASS phạm vi login user tự làm, Dashboard hiện, API/web200; không thao tác secret |
| C02 | Dashboard, mở/đóng menu và link bắt đầu chuyến | Menu15/15; dashboard2/13, lỗi kỳ vọng API cũ | PASS mở chuyến đang có, full map/menu drawer; không tạo trip mới |
| C03 | Hồ sơ từng bước, date picker, button và dữ liệu đã lưu/che thông tin | Personal profile26/26; bộ email-only cũ3/19 | PARTIAL: dữ liệu lưu và edit fields còn; date button có; Next dưới viewport110%, không lưu/xóa; cần cải thiện footer |
| C04 | Trang đổi mật khẩu, validation và bảo vệ phiên | Nằm trong credentials16/16 | PASS giao diện3ô trống/submit disabled/link quay về dạng button; final write NOT_RUN; mini che một phần ô xác nhận |
| C05 | Phương tiện, trạng thái quan hệ, active và các action/draft | Form21/21; list14/19, năm assertion allowlist API cũ | PARTIAL: xe/active/actions tải đúng; chưa thấy badge xác minh chủ sở hữu; không sửa/xóa xe |
| C06 | Danh bạ NovaWay, tìm tài khoản, lời mời, QR cá nhân | Backend policy/unit trong root335; chưa chạy giao dịch hai tài khoản mới | PARTIAL: có một bạn và email/QR controls; UI nói rõ chưa hỗ trợ số điện thoại; scan camera/gửi kết bạn mới NOT_RUN |
| C07 | Mượn/thuê ba đường kết nối: QR/mã xe, chủ xe mời, lịch sử; các bước, ngày, hợp đồng/ký | Access dialog16/16 cho bốn hướng, bốn viewport; backend policy/root335 | PARTIAL: pre-contract notice, friend picker, bước thời gian, lịch khóa ngày quá khứ/chọn17/11 cập nhật draft; lịch sử3hồ sơ còn; không gửi/ký/upload |
| C08 | Thiết lập thiết bị, trạng thái vị trí/camera/chia sẻ và quyền đã có | Setup7/7 | PARTIAL: cả3bước mở đúng, GPS thật hoạt động; không bấm prompt/camera/consent/save; không kết luận mọi quyền được cấp vĩnh viễn |
| C09 | Nhận diện tài xế: trạng thái mẫu30ngày, preview, start/retry429/cleanup | Driver17/19 trong lượt rộng; hidden cleanup chạy riêng1/1; journey start22/22 | PARTIAL: mẫu còn Đã đăng ký, mở camera disabled khi thiếu password/consent; không thu mặt hoặc đối chiếu người thật |
| C10 | Bản đồ full màn hình, HERE road/satellite/theme, end button, retry/fallback | Live map26/26, immersive4/4 | PASS full map, nút end nổi giữa dưới, road day→satellite đầy đủ→road day, attribution; night/failure native NOT_RUN |
| C11 | GPS tự tìm, spinner/dedupe, accuracy/timestamp, tốc độ không biết | Motion14/14, loading4/4, tripGPS25/25 | PASS phạm vi auto lookup/spinner/marker/sai số thật68–76m và speedunknown; tốc độ/di chuyển thực NOT_RUN |
| C12 | Search điểm đến/tên+địa chỉ và tuyến đúng car/scooter của trip | Destination18/18; mode validation trong root335 | PASS HERE search2địa điểm có địa chỉ;2tuyến scooter4,1km10phút/4,2km11phút; đổi tuyến không thêmNAV; car native NOT_RUN |
| C13 | Dùng lại fix còn mới; mẫu cũ tự refresh rồi route một bấm; cancel/timeout/cap | Reuse10/10, loading4/4 | PASS một bấm từ mẫu cũ→spinner→GPS71m→HERE tự trả tuyến; không bấm lấy GPS riêng |
| C14 | Start guidance/watch local, bước/hướng/tiến độ/giọng, mute/test và không chồng | Destination18/18 trên instruction tổng hợp tiếng Việt | PARTIAL/FAIL ngôn ngữ: start đúng/chờ GPS, voice test speaking và mute/restore hoạt động;33bước HERE thật còn câu tiếng Anh. Không nghiệm thu voice dẫn đường hoàn chỉnh hoặc chạy đường |
| C15 | Giữ map/route khi đổi menu, mini-map/PiP/return/collapse | Destination/PiP18/18; analytics có2timeout liên quan mini che thao tác | PASS lifecycle PiP thật/return/route giữ qua menu/collapse; FAIL UX: mini có thể che trường nhập/điều khiển trang khác |
| C16 | Kết thúc chuyến và reconcile khi chưa rõ; không tự end lúc đóng app | End/reconcile13/13 | NOT_RUN final action trên owner; vẫn giữ nguyên trip đang hoạt động |
| C17 | Lịch sử/filter/chi tiết, settings giảm chuyển động, trợ giúp và404 | Analytics10/18; motion50/50; help7/42; phân loại lỗi tại §5 | PASS phần native:4chuyến kết thúc, filter car empty/all restore, motion đổi/khôi phục, help mô tả web start/end đúng;404 native NOT_RUN |
| C18 | Bảo toàn hồ sơ/xe/face/agreements/trips/GPS/keys và phí sau lượt kiểm | Fingerprint21bảng/2keys khớp trước/sau | PASS: rawGPS vẫn0, trips5/agreements3; không đổi gói/cap/reset; tổng854/1000,NAV16/50 |

Phạm vi native không ghi dữ liệu nhạy cảm hoặc tạo giao dịch mới được nêu rõ ở từng dòng; nếu cần kiểm final write thì dùng QA riêng hoặc user tự xác nhận thao tác đó. Không lấy việc mở một dialog để báo backend gửi/ký/xóa đã PASS trên tài khoản chủ.

## 3. Danh sách phát triển tiếp — chưa đưa vào cột PASS

1. NAV-HUD01: thanh chỉ dẫn nổi, mũi tên/khoảng cách/bước kế tiếp, phù hợp full map.
2. SAF-DATA01: kiểm capability/giá/license/coverage, catalog pilot được phép dùng và contract trước code.
3. SAF-AHEAD01: cảnh báo1km theo tuyến/chiều/xe/hiệu lực, cluster/dedupe/uncertainty.
4. SAF-HUD01: biển/giới hạn hiện tại-sắp tới, voice an toàn có ưu tiên.
5. NAV-JCT01: làn/nhánh/cầu khi có nguồn đã kiểm; không khẳng định làn xe hiện tại từ GPS.
6. LOC-MM01: đánh giá matcher có confidence/HMM trên pilot.
7. SAF-COM01: báo cáo cộng đồng, moderation/TTL/thu hồi; không auto3–5.
8. CV-SIGN01: prototype camera riêng, dataset/hiệu chuẩn/thu-lưu/benchmark trước tích hợp.
9. LOC-DR01: nội suy/bù trễ và estimated khác measured; phần cứng vẫn hoãn.
10. SAF-FCD01: nghiên cứu giảm tốc tổng hợp có điều kiện; không tạo giới hạn pháp lý từ tốc độ dòng xe.

Tất cả10mục: **NOT_IMPLEMENTED trong lượt này**, phạm vi mới theo [SAF-00](ROAD_SAFETY_GUIDANCE_PROPOSAL.md) và [SAF-01](ROAD_SAFETY_EVIDENCE_REFINEMENT.md). Offline Sync và trang thông tin quyền riêng tư web hiện là ComingSoon trong App.tsx; không coi là tính năng web hoàn chỉnh chỉ vì backend có module liên quan.

## 4. Bằng chứng lượt này

Thư mục ngoài Git: `C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/feature-check-20261116/`.

- Root `npm run lint`, `npm run test`, `npm run build`: exit0, web325/325, backend335/335 (46suites). Hai cảnh báo Fast Refresh cũ và bundle size còn; không sửa apps trong lượt này.
- Chrome thật qua Playwright origin5197 tách owner: **381/461 đạt,80lỗi,0skip,0retry** trong8,9phút. Chạy riêng access-enabled5198: **16/16 đạt**,0retry. Không gọi toàn bộ regression PASS; không lấy root unit PASS để che E2E fail.
- Một ca hidden cleanup thất bại trong lượt rộng chạy lại đơn:1/1đạt. Giữ nguyên lỗi của lượt rộng, không cộng ca chạy lại hoặc thay mẫu số461.
- Native Computer Use/sky32ghi nhận theo phạm vi tại `native-result.json`; đây không phải32tính năng đều PASS. Không ghi rawprofile/tọa độ/token vào báo cáo; screenshot hiển thị bởi công cụ không được xuất thành bộ ảnh hồ sơ.
- `fixture.json`, `fixture-summary.json`, `access.json`, `driver-isolation.json`, `failures.json`, `preliminary-triage.json`, `native-result.json`, `runtime-result.json`, `final-budget.json`, `integrity-all-result.json` giữ provenance. Triage dưới đây được bổ sung từ vị trí assertion/source/context, không chỉ regex sơ bộ.
- Final: Dashboard tại Chrome owner, map đã thu gọn thành pill và trip thật vẫn hoạt động. API/web200, runtime đúng asset NAV-LOC01. Ledger801→854/1000, NAV14→16/50; tăng51map requests và2NAV; còn146tổng/34NAV/112map. Không mở/reset hạn mức hoặc đổi billing; không xác nhận hóa đơn thời gian thực HERE bằng ledger local.

## 5. Các việc cần sửa tiếp theo từ bằng chứng

| Ưu tiên / ID | Việc cần làm | Bằng chứng / giới hạn |
|---|---|---|
| P1 · QA-LANG01 | Việt hóa chỉ dẫn từ HERE bằng dữ liệu maneuver/ngôn ngữ được hỗ trợ; không cho giọng Việt đọc nguyên câu tiếng Anh như đã hoàn thiện | Native33bước tuyến thật tiếng Anh; fixture tiếng Việt không phát hiện lỗi này. Cần spec/adapter tests và native HERE trước khi PASS voice |
| P1 · QA-REG01 | Đồng bộ test cũ với profile đầy đủ và JourneyWorkspace tồn tại toàn app; giữ kiểm token/không private write/cleanup |73/80lỗi thuộc kỳ vọng/giả lập API và timing cũ; không được sửa app để bỏ GET hợp lệ hoặc xóa assertion bảo mật chỉ để xanh |
| P1 · QA-MINI01 | Tránh mini che trường nhập/điều khiển; cân nhắc kéo được/chọn vị trí và cách thu gọn dễ dùng, giữ quyền mở lại | Hai timeout analytics; native password confirm bị che một phần. Collapse hoạt động nhưng chưa loại được vấn đề mặc định |
| P2 · QA-LOCATOR01 | Sửa2locator lỗi trùng do có cả live status sr-only và thông báo nhìn thấy | journey-entry denied/timeout; message có2match, không phải im lặng mất thông báo |
| P2 · QA-PORTAL01 | Rà locator và main landmark cho full map render qua portal | Hai help route tests tìm Start trong main không thấy; không kết luận đã đạt accessibility chỉ bằng việc button có ngoài main |
| P2 · QA-CAMERA01 | Kiểm độ ổn định ca hidden cleanup trên ma trận/nhịp phù hợp | Một timeout rộng, chạy đơn đạt; chưa đủ gọi nguyên nhân đã sửa |
| P2 · QA-PROFILE01 | Cải thiện footer/nút bước hồ sơ ở zoom110% và màn hình thấp | Native Next dưới viewport, thao tác click index không tới; cần hỗ trợ cuộn/bàn phím và action dễ thấy. Personal fixture26/26 không chứng minh footer luôn nằm trong viewport |
| P2 · QA-RELATION01 | Bổ sung/đối chiếu nhãn quan hệ xe và trạng thái duyệt nội bộ với nguồn dữ liệu thật | Native owner row chỉ thấy active, không tự gọi xe chính chủ đã xác minh; role/ownership proof không suy từ tài khoản tự khai |
| P3 · QA-PHONE01 | Chốt bước xác minh số đăng ký/quyền tra cứu trước khi hỗ trợ tìm bạn bằng điện thoại | Native UI nói rõ hiện chỉ email/QR; không giả đã làm hoặc mua SMS |
| Gate thực địa | Kiểm iPhone/GNSS khi di chuyển, car route thật, voice nghe bằng tai, camera/đối chiếu người thật; các final write trong môi trường QA riêng | Không thể nghiệm thu tốc độ/làn/terrain hoặc chỉ dẫn từng rẽ bằng laptop đứng yên; không dùng mock trên tài khoản owner |

Phân loại80lỗi:73kỳ vọng/giả lập API cũ,2locator trùng,2help-main/portal cần rà,2analytics bị mini cản,1camera-hidden không tái hiện khi chạy đơn. Đây là triage, **không phải80lỗi đã được sửa**. Native ngôn ngữ, overlap và các khoảng trống tính năng có thể tồn tại ngoài con số80.

**Kết luận lượt kiểm: đã thực hiện audit và lập danh sách; gate regression toàn bộ CHƯA ĐẠT.** Không merge/push hoặc tuyên bố dự án đã hoàn thành. Các dòng code mới phải có micro-step/spec/branch riêng trước khi triển khai.
