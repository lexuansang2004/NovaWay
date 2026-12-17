# VEH-UX02 — Đối tác, lịch và ký xác nhận

> **VEH-UX03:** [Giới thiệu xe](VEHICLE_DISCOVERY_UX_SPEC.md) bổ sung đã được chủ dự án chọn 14/11. Chủ xe vẫn chọn người qua danh bạ/QR tài khoản; phía người mượn phải nhận lời mời hoặc dùng QR/mã/liên kết xe, khóa chủ xe theo phương tiện. Không còn xe mẫu mặc định cho người mượn hoặc lấy friendship/lịch sử làm quyền xem xe. Bản UX02 và bằng chứng cũ giữ làm lịch sử.

2026-11-13. **DESIGN CANDIDATE; không triển khai API/schema hoặc thu hợp đồng thật.** Bổ sung theo yêu cầu chủ dự án sau [VEH-UX01](VEHICLE_RENTAL_UX_SPEC.md). Áp dụng cả chủ xe Mời mượn/Mời thuê và người dùng Yêu cầu mượn/Yêu cầu thuê. Các gate triển khai trước vẫn giữ nguyên.

## 1. Quyết định mới của chủ dự án

- Danh bạ bạn bè NovaWay được hai bên chấp thuận; chủ dự án làm rõ tìm nhau bằng email hoặc số điện thoại đăng ký NovaWay, kèm QR. Không đọc danh bạ điện thoại.
- Mỗi tài khoản có QR NovaWay riêng để chọn đối tác nhanh, kể cả chưa kết bạn. QR giúp tìm tài khoản, không xác thực người cầm mã, không cấp quyền xe và không thay chấp thuận.
- Trước luồng mượn/thuê, thông báo hai bên cần lập hợp đồng/biên bản phù hợp trước. Có lựa chọn Đã có hợp đồng/biên bản — Bắt đầu và Hủy. Không có tài liệu thì chưa bắt đầu đề nghị, không gửi request khi hủy.
- Chủ dự án xác nhận: ngày bắt đầu không trong quá khứ; bắt đầu và trả dự kiến được ở tương lai. Tên “Chưa chốt ngày trả” thay cách gọi khó hiểu; mô tả phải nêu báo trước, điều kiện kết thúc và việc trả xe cần hai bên xác nhận.
- Hai bên ký xác nhận riêng trong app, ngoài chữ ký trên tài liệu. Gắn xác nhận với đúng đối tác, xe, loại quan hệ, lịch, điều khoản và phiên bản tài liệu. Không ký hộ.

## 2. Chọn đối tác và QR

Hai lựa chọn trong bước Đối tác: **Bạn bè NovaWay** hoặc **Quét QR NovaWay**. Danh bạ chỉ gồm kết nối đã chấp thuận; có màn quản lý lời mời gửi/nhận, từ chối/chặn và danh sách trống. Thêm bạn bằng email/số điện thoại đăng ký hoặc QR; chỉ tìm chính xác một định danh, không gợi ý hàng loạt hoặc trả danh sách tài khoản khi để trống. Email/điện thoại cần được xác minh và cho phép tìm theo policy server; số tự khai trong profile không tự thành số đăng ký đã xác minh. Cần rate limit/chống dò và tối thiểu hóa kết quả; người bị chặn không lách qua QR. Yêu cầu thuê/mượn không tự kết bạn. Không trộn danh bạ với quyền sở hữu hoặc quyền sử dụng xe.

QR dùng mã công khai ngẫu nhiên, duy nhất, có version và namespace; không chứa token đăng nhập, mật khẩu, số giấy tờ, điện thoại hoặc địa chỉ. Bản thân mã vẫn liên kết được với tài khoản, cần quản lý như dữ liệu định danh gián tiếp, không được gọi là vô danh hoàn toàn. Trước gửi, server phải resolve handle còn hiệu lực; hiển thị tên công khai/mã tài khoản tối thiểu để người dùng xác nhận đúng đối tác. QR bị sao chép không thể tạo chữ ký/chấp thuận thay tài khoản. Không tự mở URL nhận từ QR. Sai namespace/version, dữ liệu quá dài, tài khoản đóng/không tồn tại, mã đã đổi hoặc tự quét chính mình đều bị chặn. Production cần rate limit, chống dò, block policy và rotation/invalidation; chưa được gọi là đã triển khai.

Trong yêu cầu do người mượn/thuê gửi, đối tác phải là chủ/quản lý đúng xe. Chọn một tài khoản bất kỳ không đổi chủ xe. Trong lời mời do chủ gửi, chọn đúng người nhận; đổi đối tác làm mất mọi xác nhận/chữ ký của bản nháp và không chuyển chữ ký cũ cho người mới.

## 3. Hợp đồng, lịch và hủy

Thông báo đầu tiên áp dụng cả bốn entry point. Chủ dự án đã mở rộng mượn cũng cần hợp đồng/biên bản mượn phù hợp; điều này thay phần cũ chỉ bắt tài liệu cho thuê, không ép hợp đồng thuê có tiền cho mượn miễn phí. Checkbox xác nhận đã có không thay tài liệu ở bước sau; thiếu tài liệu tương ứng vẫn chặn gửi.

Ngày dạng date-only, lịch tiếng Việt theo UI hồ sơ; chọn tháng/năm/ngày, bàn phím và Escape. Mốc hôm nay theo Asia/Ho_Chi_Minh trong prototype; production kiểm theo giờ server và policy múi giờ đã chốt, không theo đồng hồ client tùy ý. Bắt đầu ≥ hôm nay, trả dự kiến ≥ bắt đầu. Cho cùng ngày vì chưa chốt giờ bàn giao; không thêm giới hạn một tháng hoặc 3 năm cho thời hạn thuê. Ngày hết hạn không tự kết luận đã trả xe.

Chọn **Chưa chốt ngày trả** không tạo ngày giả hoặc quyền dùng vô hạn. Bắt buộc ghi điều kiện báo trước/thời hạn báo trước và cách hai bên xác nhận trả xe; phần này cùng phiên bản được hai bên chấp thuận. Thay lịch/điều khoản sau khi có xác nhận tạo phiên bản mới, cần ký lại.

Làm rõ ngày 14/11: kiểm lại ngày ngay khi gửi, kể cả bản nháp đang ở bước ký qua nửa đêm. Nếu bắt đầu đã thành quá khứ, không gửi, báo lý do và đưa về bước Thời gian; giữ nội dung nháp nhưng xóa nét/tên ký nháp và consent để người dùng chọn lại ngày rồi ký lại. Sau thao tác hash bất đồng bộ cũng phải kiểm lại, không dùng lần kiểm trước đó để gửi lịch vừa hết hợp lệ.

Trước gửi: Hủy đóng flow, không cấp quyền. Đề nghị đang chờ: chỉ người khởi tạo rút đề nghị; bên nhận có thể từ chối, không ký thay. Việc rút/từ chối phải có trạng thái/audit và concurrency ở server. Sau hiệu lực: dùng quy trình kết thúc/thu hồi đúng loại thỏa thuận, không dùng Hủy bản nháp để xóa hợp đồng/bằng chứng. Cooldown mượn chỉ áp khi bị thu hồi như policy trước, không tự áp cho việc bỏ bản nháp.

## 4. Ký xác nhận từng bên

Màn Kiểm tra có tóm tắt phiên bản và vùng ký bằng bút/ngón tay/chuột; phương án nhập họ tên và thao tác xác nhận rõ để dùng bằng bàn phím. Không tự tạo nét ký từ checkbox. Có Xóa bản ký nháp và Ký lại; không xóa chữ ký của phiên bản đã chấp thuận.

Hồ sơ đã gửi/đã ký hiển thị Đối tác là bên còn lại theo người đang xem, ở cả hai hướng mời/yêu cầu; không dùng riêng trường partner của bản nháp cho hồ sơ đã gửi. Tóm tắt xe, đối tác, lịch và phiên bản luôn thấy; chi tiết bổ sung mở khi cần, tránh dàn nhiều ô dọc trong bubble hẹp. Bản tài liệu tổng hợp dùng nhãn ĐÃ CHE dễ đọc, không giả lập việc che dữ liệu thật bằng lớp phủ CSS.

Chữ ký/xác nhận gắn actor, role trong thỏa thuận, revision và hash nội dung/tài liệu chuẩn hóa, thời điểm server, phương thức và audit theo scope. Auth hiện hành/step-up và contract request cần spec trước sản phẩm; client không được tự đặt actor/time hoặc gửi chữ ký cho người khác. Mỗi bên chỉ ký sau khi xem đúng nội dung; sửa đối tác/ngày/điều khoản/tài liệu làm mất xác nhận của phiên bản cũ cho bản mới. Không thể tái sử dụng chữ ký nháp cho bản khác, ký một lần áp cho mọi xe, hoặc ký lại âm thầm từ ảnh đã lưu.

Nét ký/tên xác nhận là dữ liệu cá nhân cần mã hóa, ACL theo hồ sơ và policy lưu tương ứng; không ghi nét tọa độ vào log/analytics, không tạo mẫu chữ ký tái dùng. Việc ký trên prototype là record trong RAM và hash phía client, chưa chứng minh authenticity hoặc khả năng chống sửa ở server.

Đây là thiết kế ghi nhận ý chí trong NovaWay, **không tự tuyên bố chữ ký số được chứng thực, chống chối bỏ hoàn chỉnh hoặc bảo đảm giá trị pháp lý**. [Luật Giao dịch điện tử 20/2023/QH15](https://chinhphu.vn/?classid=1&docid=208421&orggroupid=1&pageid=27160) là nguồn review; dịch vụ chứng thực/chứng thư không nằm trong bước này. Không bật dịch vụ trả phí. Với thuê, xác nhận là phần của bộ hồ sơ theo policy 3 năm đã chọn; thời hạn giữ hồ sơ mượn/ký mượn chưa được tự áp theo thuê và phải chốt trước lưu thật.

## 5. Truy vết và QA

| ID | Ca bắt buộc | Lớp |
|---|---|---|
| AC-AV-22 / UX-VR09 | Bạn bè cần chấp thuận; lời mời pending không trong danh bạ đã kết bạn; QR không tự kết bạn; không quyền đọc contacts OS | Prototype; API/ACL sau |
| AC-AV-23 / UX-VR10 | Mỗi actor có QR riêng; round-trip mã hóa/đọc ảnh thật ở local; sai/ngoài hệ thống/tự quét bị chặn; không auth từ QR | Prototype; registry/revocation sau |
| AC-AV-24 / UX-VR11 | Lịch quá khứ bị chặn; hôm nay/tương lai/cùng ngày/tháng/năm nhuận; trả trước bắt đầu bị chặn; không trần một tháng; Chưa chốt ngày trả cần điều khoản rõ | Prototype; server clock sau |
| AC-AV-25 / UX-VR12 | Cả bốn entry point có thông báo trước; Hủy không gửi; mượn và thuê cần tài liệu tương ứng; rút pending khác kết thúc hợp đồng có hiệu lực | Prototype; transaction sau |
| AC-AV-26 / UX-VR13 | Thiếu chữ ký/consent không gửi hoặc chấp thuận; hai actor ký riêng; đổi version/đối tác/lịch/tài liệu reset; keyboard và nét ký; không tái dùng | Prototype; crypto binding/audit sau |
| AC-AV-27 | 320/390/768/1280 và chữ gấp đôi; bubble giữ một bước, calendar không che controls, QR/signature không tràn; dừng camera khi đóng nếu có capture | Prototype; thiết bị sau |

Actual mới trước thực hiện: **NOT_RUN**. Prototype chỉ tài khoản tổng hợp, lưu trong RAM, QR xử lý trong trình duyệt; không camera tự bật, không nhận hợp đồng/chữ ký thật, không browser persistence hoặc gửi dịch vụ ngoài. Camera live/QR trên điện thoại và provenance chữ ký server phải ghi đúng phần chưa chạy. Không lấy PASS prototype làm PASS backend hoặc nghiệm thu pháp lý.
