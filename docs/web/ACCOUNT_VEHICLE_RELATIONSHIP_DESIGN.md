# ACCOUNT-VEH00 — Hồ sơ, quyền sở hữu và quan hệ sử dụng xe

> **VEH-UX03, 14/11/2026:** chủ dự án chấp thuận ba đường giới thiệu xe: lời mời từ chủ, QR xe, liên kết/mã xe. [Đặc tả giới thiệu xe](VEHICLE_DISCOVERY_UX_SPEC.md) ưu tiên cho khám phá/visibility và AC-AV-28…35. Friendship/lịch sử không tự cho xem xe; QR tài khoản khác QR xe. Đã triển khai prototype, API/registry/ACL production chưa triển khai.

Ngày 2026-11-12. **ỨNG VIÊN ĐẶC TẢ — CHƯA DUYỆT, CHƯA TRIỂN KHAI.**
**Cập nhật phê duyệt có giới hạn:** sau bản xem trước, chủ dự án trả lời “hãy triển khai” cho đề nghị triển khai hồ sơ trước. ACCOUNT-P01 được phép triển khai theo [ACCOUNT_PERSONAL_PROFILE_SPEC](ACCOUNT_PERSONAL_PROFILE_SPEC.md), bao gồm lifecycle tự khai đến khi xóa. Các policy hợp đồng, reviewer/ownership và step xe mượn/thuê chưa được biến thành đã triển khai hoặc đã đóng gate.
**Cập nhật 13/11/2026:** chủ dự án đã chọn giữ hợp đồng/chứng từ 3 năm cho bên cho thuê, đồng ý cả người thuê xem/xuất chỉ đọc trong cùng hạn; Admin/Compliance độc lập duyệt, có audit và khóa phiên bản đã duyệt. Thiết kế UX và giới hạn kỹ thuật/pháp lý còn phải review ở [VEHICLE_RENTAL_UX_SPEC](VEHICLE_RENTAL_UX_SPEC.md). Các nhận định source bên dưới vẫn là lịch sử tại mốc khảo sát ban đầu; hồ sơ đã được triển khai riêng ở ACCOUNT-P01/PUI01.
Nguồn yêu cầu: chủ dự án yêu cầu mở rộng hồ sơ, phân biệt xe chính chủ/mượn/thuê và chụp hợp đồng thuê. Các ảnh giao diện là đầu vào UX, không phải bằng chứng căn cước hoặc quyền sở hữu. Mốc khảo sát: `d7dfaa5`; thay đổi lần này chỉ là tài liệu. Mọi schema/API bên dưới là PROPOSED, không phải contract đã hoạt động.

> **VEH-UX02, 13/11/2026:** chủ dự án bổ sung tìm bạn bằng email/số điện thoại đăng ký và QR; hợp đồng/biên bản trước cả mượn và thuê; lịch không bắt đầu quá khứ; ký xác nhận riêng hai bên. [Bản bổ sung](VEHICLE_PARTNER_CONSENT_UX_SPEC.md) ưu tiên cho các chủ đề này; chưa là API/schema đã duyệt.

## 1. Hiện trạng và xung đột phải xử lý

| Nguồn tại mốc khảo sát | Hiện trạng | Hệ quả |
|---|---|---|
| `apps/backend/src/users/user.entity.ts:5` | User có email, hash mật khẩu, phiên bản xác thực, ngày tạo | Chưa có hồ sơ căn cước hoặc endpoint sửa hồ sơ |
| `apps/web/src/pages/AccountProfilePage.tsx:11` | Email chỉ đọc và link đổi mật khẩu | Yêu cầu mới mở rộng WEB-09; chưa thay FR-WEBPROFILE-02 cho tới khi duyệt |
| `apps/backend/src/vehicles/vehicles.service.ts:23` | Tạo xe gắn `userId` từ phiên | Tài khoản tạo xe chưa được chứng minh là chủ sở hữu pháp lý |
| `apps/backend/src/vehicle-authorization/vehicle-authorization.service.ts:23` | Tài khoản quản lý cấp quyền ngay bằng email, có hạn và thu hồi | Chưa có yêu cầu hai bên, lý do thu hồi, cooldown hoặc hợp đồng thuê |
| `apps/backend/src/vehicle-authorization/vehicle-authorization.entity.ts:7` | Quyền gồm active/expired/revoked | Quan hệ mượn/thuê phải tách khỏi hiệu lực quyền |
| `apps/backend/src/driver-identity/local-trip-start.service.ts:29` | Luồng đối chiếu cục bộ chỉ chấp nhận xe thuộc chính tài khoản và active | Thêm badge xe mượn không đủ để borrower bắt đầu chuyến; cần sửa backend atomic start, enrollment và chọn xe |
| `apps/backend/src/driver-identity/driver-profile.service.ts:79` | Enrollment đòi tài khoản có xe riêng | Người chỉ mượn/thuê sẽ bị chặn nếu không sửa điều kiện này |

Không suy diễn code `owner_id` hiện hữu thành kết quả xác minh nhà nước. Nhận diện khuôn mặt hiện tại đối chiếu với mẫu tự đăng ký; chưa kiểm rằng tên/số định danh thuộc khuôn mặt đó. Không sử dụng mock liveness hoặc điểm giống mặt để cấp nhãn xác minh căn cước.

## 2. Yêu cầu đã được chủ dự án nêu và quyết định còn chờ

| ID | Nội dung | Trạng thái |
|---|---|---|
| AV-D01 | Hồ sơ đủ thông tin nhận diện và liên hệ; giữ đổi mật khẩu riêng | Yêu cầu của chủ dự án; bộ trường tối thiểu ở §3 là đề xuất |
| AV-D02 | Ba quan hệ xe chính chủ, xe mượn, xe thuê; độc lập với đang hoạt động | Yêu cầu của chủ dự án |
| AV-D03 | Xe chính chủ phải có bằng chứng đúng người và đúng đăng ký xe | Yêu cầu; chưa có tích hợp/cấp quyền đối chiếu chính thức |
| AV-D04 | Đường thay thế cho đồ án: duyệt giấy tờ trong NovaWay, ghi rõ “Đã duyệt nội bộ”; xác minh Bộ Công an để sau | **CHỦ DỰ ÁN ĐÃ CHỌN** qua câu trả lời bất đồng bộ 12/11/2026; chưa triển khai |
| AV-D05 | Chủ xe hoặc người dùng khác đều khởi tạo được yêu cầu mượn/thuê; hai bên phải đồng ý | Yêu cầu mới kết hợp luồng đã thống nhất trước đó |
| AV-D06 | Xe mượn: thu hồi với lý do; cùng tài khoản/cùng xe đợi đủ 24 giờ mới gửi lại. Xe thuê: chấm dứt theo điều khoản và thông báo | Yêu cầu trước và làm rõ mới của chủ dự án; không áp thu hồi tức thời/cooldown mượn cho thuê |
| AV-D07 | Thuê cần cam kết và ảnh giấy tờ hợp đồng trước khi có hiệu lực | Policy 3 năm được chọn tại AV-D08; schema/ACL/storage/portrait còn cần baseline |
| AV-D08 | Thời hạn bộ chứng cứ và quyền xóa/xuất bản sao | **CHỦ DỰ ÁN ĐÃ CHỌN 13/11:** thêm 3 năm sau kết thúc thuê và trả xe; hai bên chỉ Read & Export, không sửa/xóa bản đóng. Cách tính mốc, xóa/bản sao/ngoại lệ và căn cứ giữ sau đóng tài khoản còn cần baseline kỹ thuật; không suy từ thời hiệu thành TTL |
| AV-D09 | Ai được duyệt giấy tờ trong NovaWay, có quyền gì và thu hồi thế nào | **CHỦ DỰ ÁN ĐÃ CHỌN 13/11:** Admin/Compliance độc lập, không tự duyệt; ẩn actor trên UI chung, audit actor/time/IP và khóa phiên bản. Chưa cấp role thật; capability/ACL/audit retention cần đặc tả và review |
| AV-D10 | Hồ sơ tự khai và vòng đời tài khoản | Hồ sơ self-declared đã theo ACCOUNT-P01 đến khi chủ tài khoản xóa; đóng tài khoản/tách bản lưu hợp đồng là thiết kế riêng, không giữ toàn bộ dữ liệu hoặc kéo dài30 ngày sinh trắc ngầm; bản sao/WAL chưa có cam kết xóa tức thì |
| AV-D11 | Hai bên thỏa thuận thời hạn, căn cứ chấm dứt, báo trước và trả xe; không tự ý chấm dứt trái thỏa thuận | **CHỦ DỰ ÁN ĐÃ YÊU CẦU**, cơ chế xử lý tranh chấp trong app cần review |
| AV-D12 | Bổ sung biên bản giao/nhận, ảnh tình trạng trước/sau, số km/mức nhiên liệu và chứng từ thanh toán; video là nhóm riêng | **CHỦ DỰ ÁN ĐÃ YÊU CẦU**. Lưu cloud/video/dung lượng/portrait chưa được duyệt; không giả lập thanh toán thành chứng từ thật |
| AV-D13 | Xe phải được giới thiệu qua lời mời, QR xe hoặc liên kết/mã trước khi người mượn/thuê đề nghị; tách ba tab thỏa thuận | **CHỦ DỰ ÁN ĐÃ CHỌN 14/11**; prototype tại VEHICLE_DISCOVERY_UX_SPEC. Giá trị 24 giờ/registry fixture không tự thành policy hoặc auth production |

Không kích hoạt dịch vụ KYC, lưu trữ cloud, gói HERE hay hạ tầng có phí. Không gửi căn cước/hợp đồng lên chat hoặc thu giấy tờ thật trong lúc thiết kế. Quyền truy cập máy không thay cho sự đồng ý xử lý giấy tờ của các bên trong hợp đồng.

## 3. Hồ sơ theo bước, không gom thành một form dài

Luồng UI: **Thông tin cá nhân → Giấy tờ → Kiểm tra và lưu**. Trên màn nhỏ chỉ mở một bước; có tiến độ, Quay lại/Tiếp tục, giữ giá trị khi lỗi hoặc quay bước; không giữ bản nháp nhạy cảm trong localStorage. Dữ liệu mẫu QA phải là dữ liệu tổng hợp.

| Nhóm | Trường đề xuất | Quy tắc |
|---|---|---|
| Cá nhân | Họ tên, ngày sinh, giới tính theo giấy tờ hoặc không khai báo, quốc tịch | Không tự suy tên từ email; ngày đúng lịch và không ở tương lai |
| Liên hệ | Điện thoại, nơi cư trú | Là thông tin khai báo; không gắn nhãn đã xác minh điện thoại khi chưa có bước kiểm |
| Căn cước | Loại giấy tờ, số định danh, ngày cấp, hạn sử dụng nếu có, cơ quan cấp | Với thẻ căn cước Việt Nam: số 12 chữ số, giữ số 0 đầu; đúng định dạng không đồng nghĩa hợp lệ pháp lý |
| Điều khiển xe | Hạng GPLX, số, ngày hết hạn nếu có; thông tin giấy tờ cần thiết cho loại xe | Tách khỏi căn cước; trường không áp dụng không bị bắt nhập ngày giả |
| Tài khoản | Email đăng nhập, đổi mật khẩu; link quản lý mẫu khuôn mặt | Không sửa email/mật khẩu qua API hồ sơ; không đưa descriptor hoặc ảnh mặt vào response hồ sơ |

Chỉ yêu cầu bộ trường cần cho luồng được chọn, không thu dân tộc, tôn giáo, cha mẹ hoặc toàn bộ dữ liệu chip. Thẻ CCCD cũ/thẻ căn cước mới khác nhau; không hard-code tên trường của một mẫu thẻ thành tiêu chuẩn xác thực. Giới hạn tuổi/hạng bằng và luật áp dụng cần ma trận nguồn pháp luật được review riêng; checkbox không đo được nồng độ cồn/chất kích thích, không chứng nhận đủ mọi điều kiện lái xe.

Tách trạng thái hồ sơ: **Chưa bổ sung / Đã khai báo / Chờ đối chiếu / Đã duyệt nội bộ / Đã xác minh qua nguồn chính thức / Cần bổ sung / Hết hiệu lực**. Trạng thái chính thức chỉ được tạo bằng kết quả nguồn đã được cấp quyền, có đơn vị, mã tham chiếu, thời điểm và phạm vi xác minh. Không endpoint nào cho client PATCH `verified=true`. Cập nhật trường căn cước quan trọng làm mất hiệu lực kết quả đối chiếu cũ, không sửa lịch sử.

**Không có bước lưu ảnh hai mặt căn cước/GPLX trong thiết kế này.** Các giấy tờ có ảnh chân dung sẽ vi phạm quy tắc không lưu ảnh khuôn mặt thô. Phương án dùng thông tin khai báo và kết quả đối chiếu từ nguồn được phép; nếu cần xem giấy tờ nội bộ, phải đặc tả cách xem/che chân dung và quyền reviewer trước. Đọc QR/NFC hoặc OCR chỉ trích xuất dữ liệu, không tự tạo kết quả xác minh.

## 4. Xe và các badge độc lập

| Chiều trạng thái | Giá trị UI | Nguồn quyết định |
|---|---|---|
| Quan hệ với người đang đăng nhập | Xe chính chủ / Xe mượn / Xe thuê | Ownership được xác minh hoặc thỏa thuận đã có hiệu lực, không phải radio tự chọn |
| Chưa đủ bằng chứng sở hữu | Xe đã đăng ký · Chưa xác minh chủ xe | Bản ghi xe hiện tại, giữ đúng sự thật cho xe cũ |
| Mức kiểm tra giấy tờ | Chưa đối chiếu / Đã duyệt nội bộ / Đã xác minh nguồn chính thức / Hết hiệu lực | Theo lựa chọn AV-D04, bản đồ án chỉ dùng duyệt nội bộ; nguồn chính thức chưa kết nối |
| Tình trạng sử dụng | Đang chọn / Chưa chọn / Đang có chuyến | Selection của tài khoản và trạng thái trip; không thay badge quan hệ |
| Thỏa thuận | Chờ phản hồi / Cần bổ sung / Có hiệu lực / Bị từ chối / Đã hủy / Hết hạn / Bị thu hồi | State machine server |

Ví dụ card: `Yamaha Nouvo` · `Xe mượn` · `Còn hiệu lực đến …`; thao tác **Chi tiết / Người sử dụng / Chọn xe**. Card xe hiện hữu chưa được tự gắn “Xe chính chủ”. Người mượn/thuê không sửa/xóa xe, chuyển chủ, đổi biển số hoặc cấp quyền tiếp cho người thứ ba.

Một biển số có thể đang được nhập khác định dạng hoặc nhập lặp ở nhiều tài khoản. Trước khi thêm ràng buộc global phải có bước chuẩn hóa/soát bản ghi và xử lý tranh chấp; không tự lấy tài khoản nhập trước làm chủ xe pháp lý. Không lộ hồ sơ hay danh sách xe khi tìm một biển số bất kỳ. Bên mượn/thuê dùng mã mời riêng có hạn hoặc email đối tác đã biết, không dùng danh bạ công khai.

Trong bản đồ án, nhãn cho quyền sở hữu đã được reviewer duyệt là **“Xe chính chủ · Đã duyệt nội bộ”**, không bỏ phần định tính trên card/chi tiết. Reviewer ghi căn cứ đã xem, phạm vi và thời điểm; không tự duyệt, không gán role bằng client, không có role mặc định cho mọi tài khoản. Người quản lý hồ sơ và reviewer chưa được phép truy cập toàn bộ ảnh/hồ sơ khác nếu không có phân công.

## 5. Mượn và thuê: hai bên phê duyệt

1. **Chọn đối tác và xe.** Chủ xe mời một tài khoản, hoặc người mượn/thuê dùng mã mời của xe. Mã mời không cấp quyền lái và không chứa giấy tờ.
2. **Điều kiện trước yêu cầu.** Kiểm hồ sơ, hạn giấy tờ cần thiết, xe đủ điều kiện cho chia sẻ theo AV-D04 và cooldown. Người mượn xác nhận nghĩa vụ giữ giấy đăng ký, bằng phù hợp, bảo hiểm và kiểm định khi áp dụng. Mục tự xác nhận và kết quả kiểm từ nguồn chính thức hiển thị riêng.
3. **Thời gian và loại quan hệ.** Chọn mượn hoặc thuê; thời hạn thuê do hai bên thỏa thuận, không giới hạn thuê 30/90 ngày theo TTL dữ liệu. Có hạn ghi bắt đầu/kết thúc UTC; không xác định hạn cần điều kiện chấm dứt và báo trước. Không sửa thỏa thuận đang có hiệu lực để đổi loại. App có thể lưu biên nhận người dùng cung cấp, chưa xử lý thu tiền/cọc/hoàn tiền. Contract hiện tại bắt buộc authorization.expires_at: hỗ trợ hợp đồng không xác định hạn cần schema/contract mapping riêng trước code; không nhét ngày giả hoặc cấp quyền vô hạn ngầm.
4. **Riêng thuê: hợp đồng.** Chụp/đính kèm trang giấy có nội dung thuê, xem trước, bỏ/chụp lại; hai bên kiểm phiên bản ảnh và cam kết tương ứng. Không dùng khuôn mặt hoặc một checkbox làm chữ ký điện tử đủ giá trị pháp lý.
5. **Gửi và chờ bên còn lại.** Người khởi tạo không tự phê duyệt. Đề nghị do chủ xe tạo cần bên nhận chấp thuận; đề nghị do bên mượn/thuê tạo cần chủ xe chấp thuận. Nếu giấy tờ/phạm vi chưa được xác minh thì vẫn chờ, không sinh quyền active.
6. **Kích hoạt nguyên tử.** Trong transaction khóa xe, kiểm lại quyền chủ xe, điều kiện hai bên, thời gian, trùng lịch, phiên bản hợp đồng và cooldown. Tạo authorization có loại mượn/thuê; idempotency chống tạo lặp. Hết hạn tính theo đồng hồ server, không đợi cron.
7. **Dùng xe.** Xe xuất hiện trong danh sách được phép sử dụng, người lái chọn xe rồi đối chiếu với mẫu của chính tài khoản đó. Backend kiểm quyền trước khi mở capture và kiểm lại ngay lúc atomic start; mặt đúng không thay cho quyền dùng xe.
8. **Kết thúc/thu hồi.** Mượn: chủ xe nhập lý do thu hồi, server ghi `revoked_at`, tính `retry_allowed_at = revoked_at + 24h` cho đúng cặp xe/người; tải lại/đổi browser/thư mời ngược chiều không vượt cooldown, retry DELETE không kéo dài 24h. Thuê: dùng workflow §5.1, không gọi endpoint thu hồi mượn để lách điều khoản. Không điều khiển ngắt động cơ hoặc kết luận đóng app là trả xe.

Thu hồi khi đang có chuyến: đề xuất chặn chuyến mới ngay, giữ khả năng kết thúc chuyến đang chạy và thông báo trạng thái. Không chuyển người đang lái sang xe khác, không xóa GPS đang cần kết thúc. Policy giữ trip hiện tại cần duyệt; không lén coi dữ liệu định vị là bằng chứng xe vật lý đã được trả.

Sửa điều khoản/thời gian/bên tham gia/ảnh sau khi một bên đồng ý sẽ tạo phiên bản mới và yêu cầu đồng ý lại; không sửa ảnh âm thầm. Chủ xe muốn dừng cho thuê không được xóa chứng cứ của bên còn lại trái policy. AV-D08 phải chốt chủ thể được xóa, thời điểm xóa và xử lý yêu cầu giữ khi tranh chấp trước khi mở upload thật.

### 5.1. Chấm dứt thuê, thông báo và bàn giao

Phần này ghi yêu cầu mới của chủ dự án sau khi ứng viên đầu đang được soạn. Không dùng luật về vận tải hành khách theo hợp đồng để tự kết luận mọi xe thuê tự lái/xe máy trong NovaWay đều cùng chế độ.

Hai bên xác nhận cùng phiên bản điều khoản: thời hạn; căn cứ chấm dứt; thời gian/kênh báo trước; địa điểm/hạn trả xe; cách xác nhận bàn giao; xử lý bất đồng. App ghi nội dung người dùng khai báo, không tự đánh giá điều khoản có hiệu lực pháp lý chỉ vì đã tick. Thông báo trong app phải được lưu trong hộp thư server, có trạng thái gửi/đã nhận và thời điểm server; việc đối tác đã đọc không tự coi là đồng ý chấm dứt. Không hứa push/email khi chưa triển khai kênh.

Luồng đề xuất: **Đang thuê → Yêu cầu chấm dứt hoặc Thông báo theo điều khoản → Chờ ngày hiệu lực/xử lý phản hồi → Chờ bàn giao → Xác nhận trả xe**. Có nhánh **Có bất đồng**, giữ lịch sử và đưa người được phân công xem xét; không tự kết luận bên nào vi phạm. Không bắt mọi trường hợp đơn phương chấm dứt hợp lệ phải có chữ ký đồng ý mới của đối tác, cũng không cho một nút bấm tự chứng nhận đã đủ căn cứ.

Trả sớm do người thuê và yêu cầu lấy lại xe của chủ xe đi cùng kiểm điều khoản/căn cứ/báo trước; thiếu căn cứ thì chỉ tạo đề nghị, không tự kết thúc thuê hoặc cắt quyền. Không tự suy GPS về nhà/đóng app/đứng yên là đã bàn giao. Bàn giao có biên bản, thời điểm, người xác nhận, ảnh tình trạng, mức nhiên liệu, số km; ghi riêng trạng thái còn nghĩa vụ hoặc bất đồng, không tự thu tiền hoặc gán trách nhiệm.

Ngày hết hạn thuê có thể chặn tạo chuyến mới theo thỏa thuận nhưng không chứng minh xe đã được trả. Tách `contract_ended_at` và `returned_at`; không lấy việc chậm trả làm thao tác tự gia hạn hợp đồng. Nếu các mốc bị tranh chấp, workflow và retention phải giữ trạng thái chưa xác định, không tự xóa do một bên bấm “đã trả”.

## 6. Tài liệu thuê và lưu trữ

Ảnh là **tài liệu do người dùng cung cấp**, không đảm bảo nội dung đúng, chữ ký thật, hợp đồng có hiệu lực hoặc chắc chắn được cơ quan có thẩm quyền chấp nhận. Hash và thời điểm nhận chỉ giúp phát hiện nội dung thay đổi trong hệ thống, không chứng minh sự kiện ngoài đời.

Bộ chứng cứ đề xuất: **hợp đồng và phụ lục; biên bản giao/nhận; ảnh tình trạng trước/sau; số km/mức nhiên liệu; chứng từ cọc/tiền thuê/hoàn cọc**. Biên nhận tải lên không đồng nghĩa app đã thực hiện hoặc đối soát thanh toán. Số tài khoản/giao dịch của người ngoài cần được che theo mục đích, không công khai.

Đề xuất giới hạn cho bước đầu: JPEG/PNG, 5 MiB mỗi ảnh và tổng quota từng bộ hồ sơ cần chốt; kiểm MIME lẫn giải mã thực, kích thước pixel và tổng dung lượng; không nhận SVG/HTML, không tin tên file. PDF và video là capability riêng chưa được duyệt về giải mã, quota và portrait, không tự nhận rồi phục vụ file thô. Gỡ EXIF trước lưu, yêu cầu không có ảnh chân dung/ảnh người; vùng có chân dung phải được che trước khi lưu. Không hứa bộ dò tự động phát hiện mọi khuôn mặt. Chưa có cơ chế bảo đảm cấm ảnh mặt thì upload vẫn BLOCKED.

Lưu nội dung đã xử lý bằng mã hóa xác thực, khóa quản lý ngoài DB, AAD gắn file/thỏa thuận/phiên bản. Tên lưu ngẫu nhiên; không public directory, URL đoán được, data URL trong log hoặc localStorage. Mọi GET cần JWT còn hiệu lực và ACL thành viên của đúng thỏa thuận; reviewer chỉ được truy cập nếu policy duyệt được chấp thuận. Response `Cache-Control: no-store`, không cache qua service worker. UI thu gọn số định danh và không đưa CCCD của đối tác vào card xe.

Metadata phiên bản gồm uploader, thời điểm server nhận, hash bytes thực được lưu, kích thước/MIME, bên đã chấp thuận phiên bản và hạn xóa đã chốt. Không lưu plaintext hồ sơ, ảnh gốc chưa xử lý hoặc metadata GPS ảnh. Người dùng xem trước đúng nội dung được lưu, không chỉ ảnh trước khi che/lọc.

Vòng đời cần kiểm DELETE/expiry/khởi động lại, file tạm, thumbnail và file mồ côi; xóa phải bao gồm bản dẫn xuất. Không gọi xóa trên app là xóa backup/WAL tức thì. Kiểm dung lượng local trước nhận upload, trả lỗi có kiểm soát khi đầy đĩa, không chuyển sang cloud có phí. AV-D08/09 đã có lựa chọn chủ dự án; khi cơ chế kỹ thuật, xử lý portrait và chính sách bản sao chưa được duyệt thì không mở upload production hoặc dữ liệu thật.

Chủ dự án bác 90 ngày ngày 12/11, rồi **chọn rõ 3 năm ngày 13/11** cho bên cho thuê và quyền Read & Export của cả hai bên. Đây là lựa chọn sản phẩm mới, không suy ra từ thời hiệu và không phải lưu vĩnh viễn. Không coi vài MB là bảo đảm cloud miễn phí. Bản xuất thông thường phải được che dữ liệu đối tác, có manifest/hash của bytes xuất và mốc server; bản tự lưu khác bản trên app. Thời hiệu, thời hạn thuê và thời hạn lưu là ba chính sách riêng. Giữ ngoại lệ khi bất đồng cần căn cứ, người có quyền và ngày xem xét lại; không giữ vô hạn bằng cờ client. Khóa sửa/xóa với hai bên không ngăn lifecycle cleanup hợp lệ của service; chi tiết ở VEHICLE_RENTAL_UX_SPEC §3–§5.

## 7. Phân tách thiết kế API/schema (đề xuất, chưa migrate)

Các tên dưới đây để review boundary, chưa là DDL/contract triển khai. Mỗi step code phải có contract DTO, status/error, validation, khóa/transaction và migration hoàn chỉnh trước khi bắt đầu; không giao phần này cho coder tự suy.

| Thành phần đề xuất | Phạm vi | Hạn chế bắt buộc |
|---|---|---|
| `account_profiles`, `GET/PUT/DELETE /api/account/profile` | Hồ sơ tự khai mã hóa, thời điểm consent, revision | Chỉ chủ tài khoản; không đổi auth/email; optimistic concurrency; client không đặt trạng thái verified |
| `identity_checks` | Kết quả nguồn, phạm vi, subject/revision, hiệu lực và reviewer nếu có | Không raw face; trạng thái official cần receipt từ adapter đã được cấp phép |
| `vehicle_ownership_checks` | Tách tài khoản quản lý xe và quyền sở hữu được đối chiếu | Không nâng quyền từ biển số/email/ảnh giấy do client gửi |
| `vehicle_access_requests` | Hai bên, xe, loại borrow/rent, thời hạn, state/version, quyết định | Mỗi sự kiện có actor; chỉ bên còn lại chấp nhận; khóa xe và kiểm exclusion DB |
| Mở rộng `vehicle_authorizations` | Tham chiếu thỏa thuận, loại quan hệ, lý do thu hồi, thời điểm được gửi lại | Không thay enum active/expired/revoked bằng owned/borrowed/rented; không tạo authority thứ hai |
| `rental_evidence_versions` | Metadata và nội dung mã hóa hoặc tham chiếu kho local được kiểm soát | ACL theo thỏa thuận, TTL sau AV-D08, xóa dẫn xuất; không public upload |
| `vehicle_selections` | Chọn xe theo người dùng, bao gồm xe được cấp quyền | Không đổi `vehicles.user_id` hoặc global `is_active` của chủ xe để người mượn chọn xe |
| `VehicleAccessPolicy` | Cùng một kiểm tra cho preflight/enrollment/local start/legacy start | Không sửa identity gate thành chỉ xem badge UI; không gọi paid provider |

Không bật tìm kiếm toàn bộ tài khoản hoặc đổi contract `GET /api/vehicles` thành danh sách mọi xe. Có thể thêm endpoint danh sách xe đủ quyền dùng riêng, kèm relation/effective status/expiry tối thiểu. Những path và schema này phải được duyệt trong micro-step tương ứng, không gọi API chưa tồn tại từ UI đang chạy.

## 8. Acceptance criteria và kế hoạch QA

**Actual của mọi ca sản phẩm mới dưới đây: NOT_RUN.** Đọc mã, docs QA và tra nguồn không phải test app.

| ID | Requirement và ca kiểm thử bắt buộc | Lớp |
|---|---|---|
| AC-AV-01 | Hồ sơ tải đúng tài khoản; đổi tài khoản/Back/response muộn không hiện hoặc ghi đè dữ liệu cũ; màn lỗi không biến thành hồ sơ trống | API + UI |
| AC-AV-02 | Đi theo 3 bước; dữ liệu giữ khi quay lại/lỗi; mobile 320 CSS px/text 200%; bàn phím/focus; số 0 đầu, ngày không tồn tại, hết hạn, no-expiry | Unit + UI |
| AC-AV-03 | Plaintext nhạy cảm không có trong DB/log/browser storage; B đọc/sửa/xóa hồ sơ A bị chặn; client đổi trạng thái verified bị từ chối; stale revision 409 | DB + API |
| AC-AV-04 | Xe cũ chỉ ghi chưa xác minh; tự nhập biển số/mã QR/face match không sinh badge chính chủ/official; active độc lập relation | API + UI |
| AC-AV-05 | Chủ xe mời và người mượn yêu cầu đều cần bên còn lại chấp nhận; không tự duyệt; chưa được phép không có active grant | API + DB + UI |
| AC-AV-06 | Hết hạn và thu hồi chặn chuyến mới, 2 phê duyệt song song không tạo trùng; kiểm quyền trong cùng transaction với start | DB concurrency + API |
| AC-AV-07 | Lý do bắt buộc; cooldown ngay trước/đúng/sau 24h theo server; đổi browser/thư mời không vượt; retry revoke idempotent | Unit + DB + UI |
| AC-AV-08 | Thuê thiếu hợp đồng/cam kết/đồng ý đúng version không kích hoạt; thay ảnh/điều khoản reset chấp thuận; mượn cần biên bản/hợp đồng mượn theo yêu cầu mới VEH-UX02, không ép hợp đồng thuê thương mại | API + UI |
| AC-AV-09 | Sai magic/MIME, ảnh quá lớn/EXIF/path traversal/cross-account ID/download không token bị chặn; ảnh có portrait không được lưu; file gốc/tạm không tồn tại sau xử lý | Storage + API |
| AC-AV-10 | Xóa/hết hạn theo policy đã chốt, restart/missed cleanup/file mồ côi/disk full; không false PASS khi chưa kiểm bản sao | Storage + vận hành |
| AC-AV-11 | Borrower-only enrollment hợp lệ; người mượn dùng mẫu của mình; owner face không thay mẫu borrower; quyền bị thu hồi giữa capture/start bị chặn | Worker + DB + API + UI |
| AC-AV-12 | Borrower không sửa/xóa/chuyển chủ/cấp quyền tiếp; không lộ danh sách xe/CCCD khi đoán biển số/email/mã mời; một trip active mỗi xe | Security + DB |
| AC-AV-13 | Giữ password/session, GPS/consent, HERE cap và map immersive; không tự gọi paid service; app close không tự coi là kết thúc chuyến/thuê | Regression |
| AC-AV-14 | Kết quả xác minh chính thức có provenance/subject/phạm vi/hạn; sửa hồ sơ làm vô hiệu kết quả cũ; không có nguồn thì giữ pending/unavailable | Adapter + API |
| AC-AV-15 | Thuê có/không xác định hạn, đề nghị trả sớm/lấy lại xe, căn cứ và báo trước, thông báo đã nhận khác đồng ý; không tự áp revoke/cooldown mượn cho thuê | Policy + API + UI |
| AC-AV-16 | Hết hạn khác đã trả xe; bàn giao cần xác nhận/biên bản; có bất đồng không tự kết luận hoặc xóa bằng chứng; đua giữa thông báo/đổi điều khoản/start được xử lý nguyên tử | DB concurrency + API |
| AC-AV-17 | Các nhóm chứng cứ và bản xuất đúng ACL/version/hash; hóa đơn tải lên không đổi thành giao dịch đã đối soát; quota/unsupported PDF-video và privacy được kiểm | Storage + API + UI |
| AC-AV-18 | Admin/Compliance chỉ duyệt case được phân công và không là bên/người gửi; role bị thu hồi/revision đổi/hai reviewer đồng thời không tạo quyết định sai; audit không thiếu khi decision success | ACL + DB concurrency |
| AC-AV-19 | Bản đã duyệt/đã đóng không bị hai bên sửa/xóa/thay bytes; sửa sai tạo version mới. Hai bên Read & Export 3 năm theo mốc đã chốt; boundary expiry và cleanup/bản sao kiểm riêng | API + Storage + UI |
| AC-AV-20 | Bản xem/xuất che dữ liệu đối tác thực sự trong bytes; không chỉ CSS; cấp xem đầy đủ theo case/scope/hạn và audit. UI chung không có reviewer ID/IP | Security + Storage |
| AC-AV-21 | Đóng tài khoản thu hồi phiên và tách dữ liệu tối thiểu cần giữ theo căn cứ; không soft-delete mọi PII thay cho xóa, không kéo dài face/GPS policy, không nối hợp đồng cũ theo email tái sử dụng | Policy + API + DB |
| AC-AV-22 | Danh bạ kết bạn hai chiều; tìm chính xác email/số điện thoại đăng ký; pending/block không thành friend; QR không tự kết bạn; không đọc danh bạ thiết bị | Prototype + API/ACL |
| AC-AV-23 | QR tài khoản riêng không chứa auth/số giấy tờ/email/điện thoại trực tiếp; encode/decode local; sai/self/closed/revoked/block bị chặn; người nhận yêu cầu phải quản lý đúng xe | QR + Registry + UI |
| AC-AV-24 | Lịch date-only: bắt đầu từ hôm nay, trả từ ngày bắt đầu; tương lai/năm nhuận/cùng ngày; Chưa chốt ngày trả cần điều khoản; server kiểm lại thời gian | Calendar + API |
| AC-AV-25 | Cả bốn entry point có preflight hợp đồng/biên bản; Hủy không gửi, pending rút/từ chối khác active kết thúc; tài liệu vẫn bắt buộc | State + UI + API |
| AC-AV-26 | Mỗi bên ký đúng revision/hash/actor; vẽ hoặc nhập tên + xác nhận rõ; đổi nội dung mất hiệu lực ký ở bản mới; không ký hộ/reuse; chưa gọi chữ ký số chứng thực | Signature + API/Audit |
| AC-AV-27 | Reflow, chữ gấp đôi, keyboard và focus calendar/bubble/QR/signature; camera chỉ do thao tác rõ và dừng khi đóng/ẩn/response muộn; không gửi ảnh ra ngoài | UI + device |
| AC-AV-28 | Người mới/bạn bè không thấy danh sách xe khác; bỏ đường tắt xe gắn sẵn; chỉ xe đủ quyền trong kỳ hạn nằm trong Phương tiện | Discovery + ACL |
| AC-AV-29 | Lời mời đúng hai bên có trong Đề nghị, không lộ người thứ ba; chưa cấp quyền từ một bên ký | Inbox + Auth |
| AC-AV-30 | Chủ bật giới thiệu riêng từng xe; QR xe, mã và link resolve cùng xe; người gửi yêu cầu không đổi tài khoản quản lý | Registry + UI |
| AC-AV-31 | Phân namespace QR xe/account kể cả mã tồn tại; wrong/foreign/self/block/expired/revoked/rotated không tạo quyền hoặc tự navigation | Parser + ACL |
| AC-AV-32 | Nguồn giới thiệu gắn actor/xe/chủ/mã; kiểm preview/start/send và sau await, không lấy lịch sử/friendship thay nguồn | API + Concurrency |
| AC-AV-33 | Đề nghị/Đang mượn-thuê/Lịch sử tách rõ; thỏa thuận tương lai/quá hạn chưa cho chọn xe; hồ sơ cũ không tự cho mượn lại | State + UI |
| AC-AV-34 | Thu hồi mã không xóa thỏa thuận đã gửi/đã ký; không pending trùng; giữ hai chữ ký, tài liệu, kỳ hạn, trả xe và cooldown | Regression + Transaction |
| AC-AV-35 | Reflow/keyboard/discovery và camera lifecycle; chỉ metadata mã xe tổng hợp được lưu ở key fixture riêng, chữ ký/tài liệu vẫn RAM | UI + Privacy |

## 9. Thứ tự thực hiện và gate

| Step | Nội dung | Điều kiện trước code |
|---|---|---|
| ACCOUNT-VEH00 | Đặc tả mới, audit hiện trạng và quyết định | AV-D04/08/09 đã có lựa chọn chủ dự án; baseline kỹ thuật, ACL/audit/storage/redaction và căn cứ giữ khi đóng tài khoản còn cần review; không tự approve |
| ACCOUNT-P01 | Hồ sơ theo bước, API riêng và lưu trữ mã hóa | Contract/schema/retention/key lifecycle được duyệt; account isolation và update revision tests |
| VEH-OWN01 | Kiểm tra quyền sở hữu và provenance | Chốt official-only hay nội bộ, adapter/reviewer + policy được duyệt; không tự gắn verified |
| VEH-SHARE01 | Yêu cầu mượn, mời hai chiều, lý do thu hồi/cooldown | State/ACL/transaction + eligibility được duyệt; không bật thuê chưa có evidence policy |
| VEH-RENT01 | Thuê và ảnh hợp đồng có phiên bản | AV-D08/09 + xử lý portrait, storage/deletion/ACL có spec và test đạt |
| VEH-TRIP01 | Xe được cấp quyền vào enrollment/chọn xe/atomic start | Các bước quyền sử dụng đã đạt; integration+concurrency+UI đúng quyền, không chỉ badge |

Mỗi step một branch, root lint/test/build và test mục tiêu phải đạt trước bước tiếp. Chạy migration trong DB QA cô lập trước, không đụng DB tài khoản riêng hoặc giấy tờ thật để thí nghiệm. Không merge/bật chức năng thật nếu dependency OPEN. Không thay hiện trạng WEB-11/RET-* hay device gate bằng việc có màn hồ sơ mới.

## 10. Nguồn ngoài và phạm vi kết luận

- [Chính phủ: quy định mới về định danh và xác thực điện tử, 14/08/2026](https://baochinhphu.vn/quy-dinh-moi-ve-dinh-danh-va-xac-thuc-dien-tu-102260814175225085.htm): Nghị định 320/2026 sửa Nghị định 69/2024; khai thác thông tin của người khác cần sự đồng ý và bảo mật. Bài viết không cấp credentials hoặc quyền API cho NovaWay. Chưa có chứng cứ NovaWay được kết nối.
- [Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15](https://vanban.chinhphu.vn/?classid=1&docid=214590&pageid=27160&typegroup=) và [Nghị định 356/2025/NĐ-CP](https://chinhphu.vn/?classid=1&docid=216387&pageid=27160): nguồn để review mục đích, consent, quyền truy cập, lưu/xóa dữ liệu; tài liệu này không kết luận đáp ứng toàn bộ nghĩa vụ pháp lý.
- [Bộ luật Dân sự 91/2015/QH13, bản trên cổng cơ quan nhà nước](https://rfd.gov.vn/content/vanban/Lists/VBPQ/Attachments/108/91_2015_QH13_Bo%20Luat%20Dan%20su.pdf): Điều 474 về thời hạn thuê (không phải Điều 472); Điều 428 về căn cứ và thông báo đơn phương chấm dứt; Điều 429 có mốc biết/phải biết quyền lợi bị xâm phạm. Không chuyển 3 năm thành TTL tính từ ngày trả xe hoặc kết luận thuê không ghi ngày thì tùy ý thu hồi.
- [Bộ Công an: quy định kinh doanh vận tải bằng xe hợp đồng, 31/10/2026](https://bocongan.gov.vn/bai-viet/quy-dinh-moi-lien-quan-den-hoat-dong-kinh-doanh-van-tai-bang-xe-hop-dong-1792743557): nội dung về vận tải hành khách theo hợp đồng, không chứng minh mọi giao dịch thuê tự lái/xe máy trong NovaWay thuộc phạm vi đó. Chưa tích hợp truyền hợp đồng cho cơ quan nhà nước. Trang ACC người dùng dẫn trả 403 trong lần đọc, nên không dùng làm nguồn kiểm chứng.

Không tự tạo API Bộ Công an, scrape tài khoản VNeID, xin mật khẩu/OTP hoặc mua dịch vụ xác thực. Không mặc định chụp giấy là xác minh danh tính, chứng minh quyền sở hữu hoặc chứng thực hợp đồng.
