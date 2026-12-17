# VEH-UX02 — bằng chứng bản thiết kế tương tác

2026-11-13. **Author QA; DESIGN CANDIDATE.** Xem [đặc tả](VEHICLE_PARTNER_CONSENT_UX_SPEC.md). Source sản phẩm vẫn là `2c48829`; thay đổi trong branch này chỉ có Markdown. HTML/JS và harness ngoài Git, tài khoản/định danh/tài liệu/nét ký đều tổng hợp và chỉ nằm trong RAM.

## 1. Yêu cầu → bản thiết kế → kiểm tra

| Yêu cầu chủ dự án | Nội dung đã làm trong prototype | Bằng chứng |
|---|---|---|
| Danh bạ NovaWay bằng email/số điện thoại đăng ký | Tìm chính xác; gửi/nhận/chấp nhận/từ chối/chặn; pending chưa là bạn | Case lookup email viết hoa/khoảng trắng, số mẫu có khoảng trắng, tự tìm mình; chấp thuận hai chiều |
| Chọn bạn hoặc QR làm đối tác | Chưa chọn thì chặn Next; danh bạ chỉ accepted; QR phải xác nhận đúng tài khoản | Cả hai hướng lời mời/yêu cầu; QR đối tác chưa kết bạn không tự kết bạn |
| QR riêng tài khoản | QR thật từ payload có namespace/version/public handle; đọc ảnh ngay trong browser | Ba tài khoản tham gia có mã khác nhau; encode/decode và chọn ảnh PNG tổng hợp thành công |
| Chặn QR không hợp lệ | Không tự mở URL; chặn sai mã, chính mình, tài khoản bị chặn hoặc không quản lý đúng xe | Ảnh QR URL ngoài hệ thống/unknown/self/blocked không tạo đối tác hoặc điều hướng |
| Lịch chọn ngày | Lịch tiếng Việt, tháng/năm/ngày, từ hôm nay theo ngày Việt Nam; trả không trước bắt đầu | Quá khứ disabled; tương lai hơn một tháng, cùng ngày, 29/2/2032, đổi bắt đầu làm end không còn hợp lệ, Escape/focus, ranh giới ngày UTC |
| “Chưa chốt ngày trả” | Có giải thích, bắt buộc điều kiện báo trước và cách kết thúc/bàn giao | Không có ngày end giả; thiếu mô tả không Next |
| Thông báo đầu và Hủy | Cả Mời mượn/Mời thuê/Yêu cầu mượn/Yêu cầu thuê cần xác nhận đã chuẩn bị tài liệu trước flow | Hủy trước gửi không sinh đề nghị; tài liệu vẫn là gate riêng; pending rút/từ chối khác active kết thúc |
| Ký xác nhận cả hai bên | Nét ký hoặc nhập tên + xác nhận rõ; mỗi bên ký đúng bản; đổi nội dung phải ký lại | Thiếu nét/tên/consent bị chặn; xóa ký nháp, thay lịch, đổi đối tác và revision mới mất xác nhận cũ cho bản mới |
| Mượn/thuê và lưu hồ sơ không mất logic cũ | Kiểm hiệu lực lựa chọn, chặn quyền trùng, thu hồi mượn có lý do/cooldown, kết thúc khác trả xe, hai bên đóng/bất đồng | Regression trong suite mới; archive chỉ đọc/xuất mẫu đã che; không gọi đó là storage thật |
| Reflow | Bubble theo bước; tóm tắt trước ký thu gọn; menu di động hai cột, giữ focus | 320/390/768/1280 CSS px và stress font gấp đôi; ảnh tổng hợp đã kiểm trực quan |

## 2. Lệnh và provenance

Harness `check-workflows.cjs` chạy bằng `@playwright/test` đã có trong worktree, Chrome cài sẵn, headless. Không cài dependency vào repo hoặc sửa lockfile. Không retry ca lỗi để gọi xanh. Report cuối `final-35.json`: **35/35 PASS, 0 page error, 0 external HTTP(S) request**. Chỉ phục vụ trang/asset loopback `http://127.0.0.1:5199/`.

Hai lượt `final-run-1.json` và `final-run-2.json` trước khi bổ sung guard camera generation đạt 34/34 mỗi lượt. Sau phát hiện race camera, targeted `camera-race-before.json` FAIL đúng vì stream bị thay chưa dừng; targeted sau sửa 1/1 PASS; full trên bytes sau sửa là 35/35. Không gộp các lượt 34 thành kết quả 35 hoặc bằng chứng thiết bị thật.

Các lượt phát triển giữ riêng: locator Close trùng header/footer; helper điều hướng khớp cả nav và CTA Mở phương tiện. Đã sửa scope/ý định selector, không bỏ assertion. Review ảnh phát hiện menu bốn cột bẻ nhỏ từ khi phóng chữ; đổi hai cột. Tóm tắt ký ban đầu quá cao; chuyển chi tiết sang mục mở theo yêu cầu, giữ thông tin xe/đối tác/ngày/version ở phần luôn thấy. Không tăng sleep/retry để che lỗi.

## 3. Camera và QR

QR encoder `qrcode-generator@1.4.4` và decoder `jsqr@1.4.0` lấy từ registry npm công khai của hai dự án [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator), [jsQR](https://github.com/cozmo/jsQR). Tarball được kiểm SHA-512 theo metadata; assets phục vụ từ loopback, không CDN runtime. License MIT và Apache-2.0 giữ kèm artifact; chưa quyết định dependency sản phẩm.

Camera test dùng canvas MediaStream chứa QR tổng hợp và một deferred transport; **không mở camera vật lý**. Kiểm đọc QR từ video và dừng track; close trước khi getUserMedia trả về; hai lần mở có stream trả về cũ. Guard riêng cho lần mở camera tránh stream cũ sống lại hoặc dừng nhầm stream mới. Khi ẩn/đóng trang thì stop; actual background/device lifecycle vẫn cần test thật.

Ảnh QR được đọc trong RAM browser; input chỉ cho QR, tối đa 2 MB. Không có upload hợp đồng hoặc chữ ký thật, không gửi ảnh/giấy tờ vào server preview. Không có browser persistence. Không dùng mã QR để đăng nhập hoặc tự cấp quyền xe.

## 4. Hash artifact lượt 35 (lịch sử)

| File | SHA-256 |
|---|---|
| HTML | fff9e45485ba1fe326a5c37c56ccd611c5e90d99d546a5eb1e5814669b469c41 |
| workflows.js | d774d96a718e0b9bc42ef5127b58cd10d1fbea8fbefe1529a1dcdbe964f12864 |
| check-workflows.cjs | 84af0ecfb42ea3ec5e0d6e1146bc5b3171bc7c712b522605006c81c6e7d8b78e |
| qrcode-generator.js | 18ae399f81182bc9de916e9c77b195df20cc58d6f2d55a62b085a299f1bf1780 |
| jsqr.js | bc40c8a15196236b2314db0856f72ca0b49980cd5413b8c852a7349f5fee0859 |

Bản VEH-UX01 và các report trước vẫn giữ riêng. Link loopback hiện phục vụ VEH-UX02; hash/report VEH-UX01 không mô tả bytes mới.

## 5. Chưa được chứng minh

- API tìm tài khoản thật, phone/email verification/discoverability, friend registry và block/rate-limit ở server; cấp QR cho tài khoản thật/rotation/revocation.
- Actor/auth/step-up, hash/version và chữ ký bất biến có provenance server, concurrency/idempotency khi ký/rút cùng lúc. Hash phía client trong prototype không chứng nhận authenticity hoặc chống sửa toàn hệ thống.
- Lưu/cleanup file và chữ ký, redaction bytes thật, export PDF, backup/WAL; căn cứ pháp lý, retention của biên bản/chữ ký mượn. Policy 3 năm thuê không tự áp cho mượn.
- Camera vật lý, quyền browser thực, điện thoại, screen reader và đồng hồ server. Không gọi stress font là zoom native.
- Root lint/test/build, backend/DB integration, remote CI và review độc lập không chạy lại trong bước tài liệu/prototype này; không mượn kết quả của VEH-UX01/profile để đóng gate mới.

Computer Use trên cửa sổ Chrome thật được ghi riêng sau khi nạp artifact; PASS headless ở trên không tự thay cho kiểm native. Không thay `apps/*`, schema, runtime tài khoản riêng, HERE key/gói phí hoặc Flutter. Nghiệp vụ production mới vẫn **NOT_RUN** và chờ baseline các micro-step tương ứng.

## 6. Docs QA

34 kiểm tra tĩnh đạt: scope chín file Markdown, link tương đối, số cột bảng, 27 AC IDs duy nhất, hash cuối khớp bytes, report cuối 35 ca, notices/integrity của hai QR assets, phần thêm mới không có dữ liệu thật/credential hoặc thuật ngữ bị cấm, `git diff --check` và REVIEW_NOTES append-only qua §97. Đây là docs QA, không phải 34 ca sản phẩm mới.

## 7. Computer Use và follow-up 14/11/2026

Kiểm trực tiếp trong trình duyệt ứng dụng trên bản mẫu loopback: tìm tài khoản tổng hợp bằng email, gửi lời mời, chuyển sang bên nhận và chấp nhận; QR riêng và QR đối tác cần chọn rõ; lịch 14/11 đến 18/12, tài liệu thiếu thì Next disabled; người gửi ký vẫn chỉ 1/2, bên nhận không có sẵn tên/nét ký hoặc consent. Sau ký riêng, hồ sơ hiện đúng 2/2. Chỉ tài khoản/tài liệu/tên ký tổng hợp trong RAM, không tạo hợp đồng hay kết nối tài khoản thật.

Native Computer Use trên cửa sổ Chrome do chủ dự án mở sẵn xác nhận exact lookup guest-c@example.com ra Đối tác mẫu C và đọc QR mẫu ra cùng tài khoản chưa kết bạn. Có ảnh quan sát trực tiếp trong phiên; không gọi đây là kiểm camera vật lý. Công cụ ngắt các input tiếp theo khi phát hiện thao tác trong cửa sổ; chưa xác minh lịch/ký đầy đủ bằng native Chrome. Phần đó đã kiểm trong trình duyệt ứng dụng và Chrome headless, giữ provenance riêng.

Hai lỗi được giữ bằng chứng trước/sau: (1) bản nháp ký qua nửa đêm bấm Gửi im lặng; targeted day-rollover-before.json FAIL, sau sửa 1/1 PASS, quay về Thời gian và xóa xác nhận nháp, giữ tài liệu. Thêm ca giờ đổi trong lúc hash đang chờ; kiểm lại sau await, không gửi lịch đã quá khứ. (2) Computer Use thấy hồ sơ ghi Tài khoản không khả dụng dù hai bên tồn tại; counterparty-before.json FAIL. Sửa đối tác theo bên đang xem cho cả summary, thẻ và bước ký; targeted sau sửa PASS, kiểm hai hướng người gửi và hai phía người xem.

Hồ sơ chuyển sang tóm tắt gọn và chi tiết mở khi cần; nhãn ĐÃ CHE là chữ dễ đọc trên tài liệu tổng hợp, không lớp phủ che dữ liệu thật. Sửa cách xuống dòng tên/trạng thái trong danh bạ sau quan sát Chrome. Ảnh computer-use-final-corrected.jpg là kết quả hai bên ký trong trình duyệt ứng dụng trước chỉnh spacing nhỏ của danh bạ; không gọi đó là ảnh native Chrome.

Full Chrome headless trên bytes cuối: final-38.json **38/38 PASS**, 0 page error, 0 external HTTP(S) request, không retry. Các report 35, 37 và targeted giữ riêng; không cộng gộp thành test sản phẩm. Giữ nguyên các NOT_RUN ở §5; không chạy lại root gate, DB hoặc CI vì thay đổi repo chỉ có tài liệu và prototype ngoài Git.

| File bytes cuối 14/11 | SHA-256 |
|---|---|
| vehicle-rental-preview.html | 3fac8469e8eeb4c3c8b348fb5c845708561b3d2768c95c3c4fe55609e4783241 |
| assets/workflows.js | 52df9d3b3504058d0586fd0f4c3d57a8bf384b9b545d9c3e144c3047395f75dc |
| check-workflows.cjs | 1416c15d4b30415153874278a1fcc3cd0cef3a706847f69a9f3ce682a859d4fa |
| assets/qrcode-generator.js | 18ae399f81182bc9de916e9c77b195df20cc58d6f2d55a62b085a299f1bf1780 |
| assets/jsqr.js | bc40c8a15196236b2314db0856f72ca0b49980cd5413b8c852a7349f5fee0859 |

Docs QA follow-up kiểm 34 mục tĩnh, REVIEW_NOTES giữ nguyên toàn bộ tới hết §98 và chỉ nối §99. Đây vẫn là author QA cho DESIGN CANDIDATE; chưa phê duyệt nghiệp vụ production.
