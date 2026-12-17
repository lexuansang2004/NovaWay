# VEH-UX03 — Giới thiệu xe trước khi mượn/thuê

2026-11-14. Chủ dự án đã chấp thuận ba đường kết nối: chủ xe gửi lời mời; người dùng quét QR phương tiện; mở liên kết/nhập mã phương tiện do chủ cung cấp. Bước này triển khai và kiểm thử bản thiết kế tương tác tổng hợp ngoài Git. API/DB, registry, auth và lưu hợp đồng production chưa được triển khai trong bước này. Ưu tiên tài liệu này khi xung đột cách khám phá xe trong VEH-UX01/02; giữ các quy tắc lịch, ký riêng, lưu hồ sơ và thu hồi trước đó.

## 1. Phạm vi được chủ dự án chọn

- Người dùng không tự thấy xe của người khác hoặc danh mục xe toàn hệ thống. Bạn bè không tự có quyền xem xe.
- Chủ xe chọn đúng xe rồi gửi lời mời cho người trong danh bạ hoặc qua QR tài khoản. Lời mời có trong tab Đề nghị của đúng hai bên, chưa cấp quyền dùng xe.
- Chủ bật chia sẻ giới thiệu cho đúng xe, tạo QR xe, liên kết và mã có thể nhập. Trong prototype mặc định chia sẻ tắt; bật tạo mã tổng hợp hiệu lực 24 giờ, có thu hồi/đổi mã. Đây là giá trị minh họa, TTL/rate limit production cần baseline riêng.
- QR tài khoản và QR xe có namespace khác nhau. QR tài khoản tìm người; QR xe giới thiệu xe. Không dùng loại này thay loại kia.
- Người mượn/thuê quét/mở/nhập mã còn hiệu lực, xác nhận đúng xe, rồi mới yêu cầu. Tài khoản quản lý xe được khóa theo xe, không chọn chủ xe khác từ danh bạ.
- Mỗi tài khoản vẫn có thể sở hữu xe này và mượn xe khác. Role được xét theo quan hệ của đúng xe; dropdown chỉ đổi góc nhìn mẫu, không là auth sản phẩm.

## 2. Tách biết xe, đề nghị và quyền dùng

Phương tiện chỉ chứa xe do tài khoản quản lý hoặc đã đủ điều kiện sử dụng trong kỳ hạn. Xe vừa quét không tự được thêm vào đây hoặc gắn nhãn Xe mượn/thuê. Thỏa thuận đã ký nhưng ngày bắt đầu còn ở tương lai nằm ở Đang mượn/thuê với nhãn chưa đến ngày, chưa cho chọn xe.

Mượn & Thuê có ba tab: Đề nghị (pending gửi/nhận); Đang mượn/thuê (active, chờ bàn giao hoặc có bất đồng); Lịch sử (đã đóng, rút, từ chối hoặc thu hồi). Lịch sử cho xem hồ sơ riêng của thỏa thuận cũ, không tự cho xem thông tin hiện tại của xe hoặc gửi đề nghị mới. Hai bên ký cùng phiên bản và các điều kiện liên quan mới tạo quyền dùng; QR, friendship và một bên ký không đủ.

Khi trống, CTA Quét QR xe và Nhập mã xe thay đường tắt trỏ đến xe gắn sẵn. Có thể mở Đề nghị để kiểm lời mời từ chủ. Không có danh sách xe gợi ý toàn hệ thống. Thông tin trước đề nghị chỉ gồm mã hiển thị/loại xe và tên công khai tài khoản quản lý; không giấy tờ, địa chỉ hoặc vị trí.

## 3. Hiệu lực giới thiệu và kiểm lại

Mã không dùng biển số hoặc ID tăng dần để tự suy quyền. QR xe v1 có kind novaway-vehicle và code; account QR vẫn novaway-account. Link chỉ được parse đúng origin/path/field đã cho phép; không điều hướng đến URL đọc được từ QR hoặc input. Mã sai, hết hạn, bị thu hồi, mã cũ sau đổi, tự yêu cầu xe của mình, tài khoản bị chặn và sai loại QR không tạo preview/quyền dùng. Kiểm lại ngay khi mở preview, bắt đầu đề nghị và gửi (cả sau hash bất đồng bộ).

Nguồn giới thiệu gắn người xem, xe, tài khoản quản lý và đúng mã đang hiệu lực. Không kế thừa từ người khác, friendship hoặc lịch sử. Thu hồi mã ngăn đề nghị mới/chưa gửi; không tự xóa đề nghị đã gửi, hợp đồng đã ký hoặc ngắt chuyến. Đề nghị đang chờ vẫn được đúng các bên xem, từ chối/rút/duyệt; sửa bản đang chờ chỉ cho người gửi và đúng cặp xe/người, vẫn cần ký lại. Không cho tạo pending trùng cùng cặp xe/người; việc thu hồi mượn vẫn có cooldown 24 giờ theo policy cũ, kể cả đổi mã hoặc đảo hướng lời mời.

Server phải enforce các kiểm tra trên; giấu nút client không là bảo vệ API. Registry/entropy, rate limit/chống dò, TTL, quyền chia sẻ, ownership change, concurrency và audit production còn NOT_RUN. Thỏa thuận/chữ ký prototype chỉ RAM. Riêng registry mã xe tổng hợp dùng đúng một key localStorage có namespace UX03, chỉ code/owner fixture/expiry/revoked; không tài khoản thật, email/điện thoại, tài liệu hoặc chữ ký. Điều này cho phép thử liên kết ở tab mới cùng origin/profile và nhận thu hồi qua storage event. Chỉ dọn key mẫu, không clear storage chung. Nếu storage bị chặn, báo rõ chỉ dùng trong tab hiện tại; không hứa link đa tab hoạt động. Cơ chế này không phải registry/auth server và không được mang nguyên sang sản phẩm.

## 4. Acceptance và kiểm thử

| ID | Kỳ vọng | Lớp |
|---|---|---|
| AC-AV-28 | Người mới/bạn bè không thấy xe khác khi chưa được giới thiệu; không CTA gắn sẵn xe | Prototype; server ACL sau |
| AC-AV-29 | Lời mời đúng người xuất hiện Đề nghị; không xuất hiện cho người thứ ba; một bên ký chưa cấp quyền | Prototype; inbox/auth sau |
| AC-AV-30 | Chủ bật chia sẻ; QR xe thật encode/decode và nhập mã/liên kết đều resolve cùng xe, chủ được khóa | Prototype; registry sau |
| AC-AV-31 | QR tài khoản không là QR xe; malformed/URL ngoài/sai/thu hồi/hết hạn/đổi mã bị chặn, không navigation | Prototype; security sau |
| AC-AV-32 | Kiểm nguồn ở preview/start/send và sau await; actor khác/history/friendship không dùng nguồn đó | Prototype; transaction sau |
| AC-AV-33 | Ba tab tách pending/active/history; chỉ xe đủ quyền trong kỳ hạn mới vào Phương tiện | Prototype; API sau |
| AC-AV-34 | Hai bên ký, lịch, tài liệu, bất đồng/trả xe/cooldown giữ regression; mã bị thu hồi không xóa hợp đồng cũ | Prototype; backend regression sau |
| AC-AV-35 | Bàn phím, focus, 320/390/768/1280, chữ lớn, camera late stream/close và không external request | Prototype; device sau |

Test mới trước chạy: NOT_RUN. Kết quả sau triển khai và hash được ghi tại [verification](VEHICLE_DISCOVERY_UX_VERIFICATION.md): 28 nhóm mới và 38 nhóm hồi quy đạt ở prototype, có Computer Use riêng. Source sản phẩm tại 2c48829 không thay trong bước UX này. Không lấy PASS bản mẫu làm bằng chứng API hoặc nghiệm thu production.
