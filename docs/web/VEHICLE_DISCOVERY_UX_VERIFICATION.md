# VEH-UX03 — Kiểm thử giới thiệu xe

2026-11-14. Author QA trên prototype tổng hợp, theo [đặc tả](VEHICLE_DISCOVERY_UX_SPEC.md). Không phải review độc lập, remote CI hoặc bằng chứng nghiệp vụ production. Source apps không đổi từ 2c48829 trong các branch UX; baseline tài liệu của lượt này 15e22f3.

## 1. Thực hiện và provenance

Prototype iteration-3 ngoài Git, chạy loopback port 5200; iteration-2 tại 5199 giữ nguyên. Không endpoint business, DB, upload giấy tờ, tài khoản hoặc chữ ký thật. QR encoder/decoder và license giữ đúng bản pin của UX02; không dependency/lockfile mới.

- Chủ xe gửi lời mời riêng cho tài khoản được chọn. Chưa có hai chữ ký thì người nhận chưa có xe được phép dùng.
- Chủ bật giới thiệu xe, tạo QR xe, mã và liên kết. Người mượn xác nhận đúng xe, chủ xe được khóa theo xe. QR account không thay QR vehicle.
- Đề nghị, Đang mượn/thuê và Lịch sử phân nhóm đúng trạng thái. Không có xe gắn sẵn, friendship không mở danh sách xe, lịch sử không tự tạo quyền mới.
- Chia sẻ mặc định tắt; mã mẫu 24 giờ có đổi/thu hồi. Đó là giá trị minh họa, chưa là TTL/registry policy production.
- Chỉ đúng key novaway:ux03:synthetic-vehicle-shares lưu code/owner fixture/expiry/revoked tổng hợp để thử link đa tab cùng browser/origin. Agreement, hồ sơ và nét/tên ký vẫn RAM; không localStorage tài khoản thật. Storage bị chặn thì báo rõ fallback chỉ trong tab hiện tại. Không clear storage chung.

## 2. Acceptance → test

| AC | Kiểm tra thực hiện | Lớp |
|---|---|---|
| 28 | Member/guest mới, kể cả đã là bạn, không thấy xe không liên quan hoặc shortcut xe cố định | Chrome headless prototype |
| 29 | Invite đúng người, người thứ ba không thấy; 1/2 ký chưa đủ quyền; 2/2 trong kỳ hạn mới hiện xe | Chrome headless prototype |
| 30 | QR ảnh thật encode/decode; mã lowercase; link dán và mở tab mới; chủ khóa theo xe | Chrome headless + Computer Use trong trình duyệt ứng dụng |
| 31 | Namespace sai với code thật vẫn bị chặn; account/vehicle QR không trộn; malformed/self/block/unknown/expiry/rotate/revoke; URL ngoài không điều hướng | Chrome headless prototype |
| 32 | Hết hạn ở preview/start/send và thu hồi cross-tab trong hash; actor khác không kế thừa nguồn | Chrome headless prototype |
| 33 | Pending/active/history, ngày tương lai/quá hạn, archive không cho mượn lại từ lịch sử | Chrome headless prototype |
| 34 | Hai hướng, hai loại quan hệ; pending trùng; thu hồi mã giữ proposal cũ; lịch/ký/đổi version/bất đồng/trả xe/cooldown | UX03 + UX02 regression |
| 35 | 320/390/768/1280, chữ lớn, Escape/focus, QR transport/camera lifecycle, chỉ fixture metadata được persistence | Prototype; camera vật lý NOT_RUN |

## 3. Lệnh và kết quả

Harness dùng Playwright có sẵn và Chrome cài trên máy, headless, không retry. QA dùng clock kiểm soát; không thay đồng hồ Windows hoặc vị trí thật. Reports lưu riêng trong artifact iteration-3/qa.

| Lệnh / lượt | Kết quả |
|---|---|
| Base trước triển khai, targeted người mượn mới | FAIL đúng: expected 0 xe, thực tế 2 xe |
| check-discovery.cjs, discovery-final-28.json | 28/28 PASS; page error 0; external HTTP(S) 0 |
| check-workflows.cjs, regression-final-38.json | 38/38 PASS; page error 0; external HTTP(S) 0 |
| npm run lint | exit 0; hai warning Fast Refresh cũ |
| npm run build | exit 0; warning chunk-size cũ |
| npm run test | exit 0; web 283/283, backend 297/297 |
| git diff --check và Docs QA | Ghi report tĩnh riêng trước commit; không là test sản phẩm |

Không cộng root unit vào 66 nhóm UI, hoặc cộng report phát triển vào kết quả cuối. Các lượt đầu được giữ: run-1 có helper Close khớp header/footer; run-2 có locator đụng nội dung modal đã đóng và harness dùng browser.newPage khiến không tạo được tab thứ hai. Sửa scope locator và dùng context rõ ràng, không bỏ assertion, tăng retry hoặc sleep. Run sau 27/27; bổ sung ca sai namespace với code tồn tại thành 28/28.

Regression UX02 giữ 38 nhóm nhưng cập nhật các giả định đã được chủ dự án thay: người mượn phải được giới thiệu; chủ được khóa; không còn xe seed DEMO-002; Phương tiện chỉ xe đủ quyền trong kỳ hạn; helper đi tab đúng thay danh sách trộn; storage chỉ cho namespace fixture chứ không đòi rỗng tuyệt đối. Không bỏ kiểm ký/đổi version, camera late stream hoặc các hành vi chưa thay.

## 4. Computer Use

Kiểm trực tiếp trong trình duyệt ứng dụng: màn người mượn trống có hai CTA rõ; chủ bật giới thiệu; mở link thật lấy từ UI sang tab mới thành công; QR mẫu decode đúng xe; người mượn bước 1 có chủ xe cố định; sau 1/2 ký Phương tiện vẫn trống; chuyển góc nhìn chủ ký riêng, Đang mượn/thuê có 1 hồ sơ và 2/2 chữ ký. Ảnh computer-use-empty.jpg, computer-use-link.jpg, computer-use-fixed-owner.jpg, computer-use-active.jpg chứa dữ liệu tổng hợp. Không gọi đây là native Chrome Computer Use hoặc camera vật lý.

Quan sát trực quan màn trống ban đầu bị lặp hai panel hướng dẫn khiến CTA thấp; đã gộp vào một card, giữ hai nút. Không tự xin quyền camera; mọi test video của regression dùng MediaStream tổng hợp.

## 5. Giới hạn và phần chưa chạy

Danh bạ/QR/vehicle registry server, auth thật, inbox đa tài khoản, transaction/concurrency, rate limit, cấp quyền và thu hồi production, lưu hợp đồng/chữ ký, backup và device acceptance vẫn NOT_RUN. Link prototype chỉ chuyển tab cùng browser/profile/origin có registry fixture; chưa chia sẻ sang điện thoại hoặc tài khoản/browser khác. Không chuyển cơ chế fixture localStorage sang production hoặc gọi parser client là bảo vệ API.

Không đụng DB tài khoản riêng, mẫu mặt, GPS, HERE key hoặc gói phí, Flutter và checkout chính. Root gate trên apps hiện hành không chứng minh API mới vì chưa có API business mới. REVIEW_NOTES nối §100, giữ nguyên tới hết §99; không push/PR/merge.

## 6. Hash artifact

| File | SHA-256 |
|---|---|
| vehicle-rental-preview.html | 3fac8469e8eeb4c3c8b348fb5c845708561b3d2768c95c3c4fe55609e4783241 |
| assets/workflows.js | aab5bea05b491316a42877c22bcacf47be4f61b0d1a358f64f5de8f1c3bca6cc |
| assets/qrcode-generator.js | 18ae399f81182bc9de916e9c77b195df20cc58d6f2d55a62b085a299f1bf1780 |
| assets/jsqr.js | bc40c8a15196236b2314db0856f72ca0b49980cd5413b8c852a7349f5fee0859 |
| check-discovery.cjs | fe19996618678bb86b1a439b70d343b181368f2fd0bf4386f5bda28b3f7f8b03 |
| check-workflows.cjs | 7495c15f1d6dce96c87935891d5591e568579b481917fa74fd7ea4ffaf632fdb |
| serve-preview.cjs | d16ff3bc6a3d25efb2cd65e8708dd7d4e4f900fb91dacfba9a403a2009956b91 |
| qa/computer-use-empty.jpg | 57e1c20fdac87ec8320ab1143228666b53c5dd46309376b7779121d4b14c6fec |
| qa/computer-use-link.jpg | d05290924d56fdcba59a52cab6ee8d7b9f832d2cc884028c0fe474c90aafa04f |
| qa/computer-use-fixed-owner.jpg | ac117590358ea1265f1fbf8a755cbbf76e5deda35cf108ae012c228b94dcf63d |
| qa/computer-use-active.jpg | ab7745ecba736a7b86f6498b5ea1f6c74bb7131231e34a76a54e0fc51ada7ef1 |
