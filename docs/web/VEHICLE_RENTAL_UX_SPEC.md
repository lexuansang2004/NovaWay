# VEH-UX01 — Phương tiện và thuê xe theo bước

2026-11-13. **DESIGN CANDIDATE — chưa triển khai nghiệp vụ/API/schema.** Chủ dự án đã chấp nhận UI hồ sơ và yêu cầu kiểm lại hồ sơ rồi tiếp tục thiết kế Phương tiện/Thuê xe. Mốc khảo sát sản phẩm: `2c48829`. Tài liệu này phát triển ACCOUNT_VEHICLE_RELATIONSHIP_DESIGN, không biến bản xem trước thành chức năng đang hoạt động.

> Cập nhật sau phản hồi ảnh 13/11: [VEH-UX02](VEHICLE_PARTNER_CONSENT_UX_SPEC.md) bổ sung đối tác/danh bạ/QR, lịch, preflight tài liệu cho mượn/thuê và ký hai bên; ưu tiên cho các mục tương ứng. Bằng chứng VEH-UX01 bên dưới thuộc bản đầu.

## 1. Quyết định và phạm vi

| Quyết định | Nguồn và trạng thái |
|---|---|
| Giữ bộ hợp đồng/chứng từ thêm 3 năm cho bên cho thuê | Chủ dự án chọn 13/11, trả lời câu hỏi có mốc sau khi kết thúc thuê và hoàn tất trả xe; đây là policy app, không phải thời hạn thuê |
| Người thuê cũng xem/tải trong cùng 3 năm, chỉ đọc | Chủ dự án xác nhận 13/11; cả hai bên không sửa/xóa/thay ảnh hoặc hủy bản đã đóng |
| Duyệt nội bộ bởi Admin hoặc Compliance độc lập | Chủ dự án chọn 13/11. Capability reviewer được cấp rõ theo phạm vi; không tài khoản mặc định, không tự duyệt, không sửa role bằng client. Operations chưa được chọn làm role triển khai mặc định |
| Không hiện danh tính người duyệt trên UI chung; có audit | Chủ dự án yêu cầu approved_by_user_id, approved_at và IP. Audit riêng có kiểm soát, không log console plaintext, không công khai IP hoặc mã reviewer |
| Phiên bản giấy tờ đã duyệt bất biến | Chủ dự án yêu cầu; sửa sai tạo phiên bản mới và duyệt lại, không thay/xóa bytes của bản được hai bên chấp nhận |
| Che thông tin đối tác, bản đầy đủ có quy trình riêng | Chủ dự án yêu cầu. Cả bản xem và bản xuất thông thường dùng bản đã che; không chỉ phủ CSS rồi trả file gốc |
| Đóng tài khoản và hồ sơ cần giữ | Chủ dự án đề nghị tách lưu trữ và vô hiệu đăng nhập. Chỉ giữ phần tối thiểu có căn cứ/mục đích được xác nhận; không coi soft-delete toàn bộ tài khoản là đã xóa dữ liệu hoặc tự động hợp pháp |

Không thu giấy tờ thật, tạo reviewer thật, thêm storage có phí hoặc kết nối cơ quan nhà nước trong bước thiết kế. Phần hồ sơ tự khai đã có ở ACCOUNT-P01/PUI01; không xây lại hoặc mở rộng thời hạn 30 ngày của mẫu khuôn mặt vì hợp đồng thuê được giữ lâu hơn.

## 2. Cấu trúc màn hình

| Màn | Nội dung chính | Thao tác |
|---|---|---|
| Phương tiện | Hai nhóm Xe của tôi/Được chia sẻ; card gọn, loại xe, quan hệ, mức đối chiếu và lựa chọn tách riêng | Thêm xe, Chi tiết, Chọn xe; chủ xe có Người sử dụng |
| Chi tiết xe | Tóm tắt xe và giấy tờ, quan hệ hiện hành, thời hạn; thông tin đối tác tối thiểu | Hồ sơ xe, Mời mượn, Mời thuê, Xem đề nghị |
| Thêm xe | Bước 1 thông tin xe → bước 2 kiểm tra và gửi hồ sơ | Xe mới là Đã đăng ký/Chưa xác minh; không tự thành Xe chính chủ |
| Người sử dụng | Đề nghị đang chờ và quan hệ đang hiệu lực | Mời/yêu cầu hai chiều; mượn và thuê có workflow khác nhau |
| Yêu cầu mượn | Xe/đối tác → điều kiện và thời gian → kiểm tra/gửi | Bên khởi tạo không tự chấp thuận thay bên còn lại |
| Thuê xe | Đối tác → điều khoản → tài liệu → kiểm tra/gửi | Một bước trong bubble mỗi lượt; bản hợp đồng/vai trò và consent hiện rõ |
| Hồ sơ thuê | Trạng thái, timeline, phiên bản được hai bên đồng ý, nhóm tài liệu | Xem tài liệu, đề nghị kết thúc, bàn giao; không xóa quan hệ như xóa một xe |
| Bản lưu 3 năm | Hồ sơ đã đóng, hạn lưu và bản đã che của hai bên | Xem/Xuất; không sửa/xóa/thay thế/hủy |
| Duyệt nội bộ | Chỉ các hồ sơ được phân công; căn cứ, revision, kết quả và yêu cầu bổ sung | Duyệt/Yêu cầu bổ sung; tác giả và các bên không được tự duyệt |

Desktop dùng card grid và panel chi tiết; mobile một cột, drawer điều hướng và bubble từng bước. Không đặt toàn bộ điều khoản, danh sách giấy tờ và nút kết thúc vào một trang dài. Nội dung dài mở theo nhóm/chi tiết; màn nhỏ/chữ lớn được cuộn nội dung cần thiết, không dùng overflow-hidden để che chữ. Touch target 44px cho thao tác chính, focus rõ, Escape đóng bubble, trả focus về nút mở.

Ba badge khác nhau: **quan hệ** (chính chủ/mượn/thuê/chưa xác minh), **đối chiếu** (chưa duyệt/đã duyệt nội bộ), **sử dụng** (đang chọn/đang có chuyến). Nhãn sở hữu được duyệt trong đồ án luôn kèm **Đã duyệt nội bộ**, không ghi đã xác minh nguồn chính thức. Card hiện hữu chưa có chứng cứ vẫn giữ trạng thái chưa xác minh. Lựa chọn xe thuộc từng người dùng, không kế thừa lựa chọn của chủ xe khi đổi tài khoản/góc nhìn. Xe không còn đủ quyền không giữ badge Đang chọn; chọn xe không tự tạo quyền hoặc bắt đầu chuyến.

## 3. Các luồng và trạng thái

### 3.1. Mượn

Chủ xe mời hoặc người dùng gửi yêu cầu bằng mã mời riêng. Trước gửi: hồ sơ/giấy tờ cần thiết, thời hạn, chấp thuận nghĩa vụ và cooldown được kiểm ở server; checkbox không kiểm được tình trạng sức khỏe hay chất kích thích. Chấp thuận của bên còn lại tạo quyền trong transaction sau khi kiểm lại revision/lịch/quyền.

Thu hồi mượn cần lý do; chặn chuyến mới và ghi thời điểm server. Cùng người/cùng xe chỉ gửi lại khi đủ 24h từ lần thu hồi đầu, kể cả qua lời mời ngược chiều hoặc browser khác; retry không đặt lại đồng hồ. Người dùng vẫn phải kết thúc được chuyến đang chạy. UI hiển thị đếm ngược theo server, không tự ngắt động cơ. Policy xử lý chuyến đang chạy và trạng thái đặc biệt vẫn cần baseline backend riêng.

### 3.2. Thuê và chấp thuận phiên bản

Luồng gửi 4 bước: **Đối tác → Điều khoản → Tài liệu → Kiểm tra**. Chọn có hạn hoặc không xác định hạn theo thỏa thuận, có mốc bắt đầu, quy tắc báo trước/chấm dứt, trả xe và khoản tiền do hai bên khai báo. Không giới hạn thuê theo 3 năm lưu dữ liệu. Không ghi ngày hết hạn giả vào contract hiện tại để giả lập thuê không xác định hạn.

Tài liệu chia nhóm: hợp đồng/phụ lục; biên bản giao; ảnh tình trạng; biên bản nhận lại; chứng từ thanh toán. Bản xem trước chỉ dùng tài liệu tổng hợp. Chức năng nhận ảnh thật còn phụ thuộc xử lý portrait/EXIF, ACL, quota và bản đã che. PDF/video là capability cần spec riêng; không mở input nhận file tùy ý rồi giả vờ hỗ trợ.

Người gửi đồng ý phiên bản được hiển thị; bên còn lại xem đúng phiên bản và chấp thuận riêng. Tài liệu/điều khoản đổi làm revision mới cần đồng ý lại. Duyệt nội bộ không thay chấp thuận của hai bên; người gửi không tự tạo active grant. Bản nháp có thể sửa; bản đã duyệt/chấp thuận không được sửa tại chỗ. Một sửa đổi mới không âm thầm xóa hợp đồng đang hiệu lực hoặc tạo quyền thứ hai.

### 3.3. Kết thúc, trả xe và bản lưu

Thuê đang hiệu lực → **Đề nghị kết thúc/Thông báo theo điều khoản → Chờ mốc hiệu lực hoặc phản hồi → Chờ bàn giao → Đã đóng**. Có nhánh **Có bất đồng**. Đã đọc thông báo không phải đồng ý, đã hết hạn không phải đã trả xe, kết thúc chuyến GPS không phải chấm dứt thuê. Không áp nút Thu hồi mượn hoặc cooldown 24h cho thuê.

Bàn giao cần tóm tắt tình trạng, km/nhiên liệu, tài liệu và xác nhận tương ứng; UI hiển thị mốc thuê kết thúc và mốc trả xe tách biệt. Không tự thu/cọc/hoàn tiền; ảnh biên nhận là tài liệu cung cấp, chưa phải giao dịch đã đối soát.

**Đề xuất kỹ thuật mốc lưu:** sau khi cả contract_ended_at và returned_at đã được xác nhận, retention_anchor_at là mốc muộn hơn; expires_at là kỷ niệm 3 năm theo lịch UTC. Trường hợp 29/2 chuyển ngày cuối tháng 2 của năm đích cần baseline xác nhận trước code. Chưa có returned_at thì không được ghi hồ sơ đã đóng hoặc bắt đầu đếm hạn từ một mốc giả; có trạng thái cần xử lý, không hứa giữ vô hạn mặc định.

Hai bên đọc/xuất đến expires_at; tại đúng hạn server chặn truy cập thông thường và xử lý xóa theo policy đã duyệt. Hết hạn/hold/backup/WAL/file tạm/derived files có kế hoạch triển khai và test riêng; chưa có bằng chứng vận hành. Không giả định một cron hằng ngày bảo đảm xóa vật lý đúng thời điểm. Giữ ngoại lệ để xử lý bất đồng cần căn cứ, người có quyền và ngày xem xét lại; một bên không tự bật hold vô thời hạn.

## 4. Quyền, duyệt nội bộ và audit

| Chủ thể | Được phép | Bị chặn |
|---|---|---|
| Chủ/quản lý xe | Sửa bản nháp thuộc mình, mời/yêu cầu theo quyền, xem hồ sơ của đúng thỏa thuận | Tự duyệt, sửa tài liệu đã duyệt, xóa bản đối tác cần giữ, cấp quyền tiếp từ xe mượn/thuê |
| Người mượn/thuê | Yêu cầu/chấp thuận đúng phiên bản, xem dữ liệu tối thiểu; thuê đóng có Read & Export | Sửa/xóa xe của chủ; thay hồ sơ đã đóng; đoán biển số/email để xem danh bạ |
| Reviewer độc lập | Hồ sơ được phân công; yêu cầu bổ sung hoặc duyệt đúng revision | Case mà mình là người gửi/chủ xe/người mượn/thuê; gán quyền từ client; duyệt phiên bản đã cũ |
| Admin quản trị | Quản lý capability/phân công theo policy được duyệt | Không mặc định vượt cấm tự duyệt hoặc được đọc mọi giấy tờ |
| Người được cấp quyền đọc audit | Tra cứu case, actor/time/IP tối thiểu theo scope | UI chung, export của đối tác hoặc log ứng dụng công khai |
| Service lưu trữ | Cleanup theo hạn/căn cứ đã duyệt, có audit | Client tùy ý xóa bytes đã duyệt, reset TTL khi reload |

Decision event server gắn case_id, subject/revision, action, approved_by_user_id hoặc actor_user_id, approved_at/occurred_at UTC, reason_code, request_id và IP nguồn có bảo vệ. Ghi quyết định/audit/bất biến version trong cùng transaction hoặc transactional outbox, không có đường success mà mất audit. Hai reviewer đồng thời một quyết định thắng; role bị thu hồi hoặc revision đổi phải được kiểm lại khi commit. Client không gửi actor/IP/thời điểm duyệt.

IP lấy từ peer hoặc chuỗi proxy đã cấu hình tin cậy; không tin X-Forwarded-For bất kỳ. IP không chứng minh danh tính người hoặc vị trí chính xác. Không ghi token/password hoặc toàn bộ request vào audit. Mã hóa và phân quyền dữ liệu audit; danh tính reviewer/IP không đi vào response UI chung. Thời hạn giữ IP/audit bảo mật chưa được chủ dự án chốt riêng; 3 năm hợp đồng không tự áp cho mọi network log.

## 5. Bản đã che và đóng tài khoản

UI thông thường và bản tải xuống dùng **bản dẫn xuất đã che thông tin nhạy cảm của đối tác**, gắn hash/version của chính bytes xuất; không trả ảnh gốc rồi phủ mặt nạ CSS. Bản gốc đã được chấp thuận được giữ bất biến, mã hóa và tách ACL. Không lưu ảnh chân dung thô. Quy trình xem bản đầy đủ cần case/căn cứ, người được phép, scope và thời hạn truy cập, được audit; không phải nút Hiện thông tin cho mọi user hoặc Admin.

Đóng tài khoản phải thu hồi phiên và tách phần tài khoản khỏi bản lưu giao dịch có mục đích/căn cứ rõ. Trước đóng: cho xuất bản đã che, nêu dữ liệu nào còn giữ, lý do, đến ngày nào và đường yêu cầu quyền dữ liệu đã được xác định. Không gọi vô hiệu đăng nhập đơn thuần là đã xóa dữ liệu. Không giữ mọi PII hoặc mẫu mặt 3 năm chỉ vì hợp đồng còn; hồ sơ tự khai, sinh trắc và GPS giữ policy riêng. Email/tài khoản mới không được tự nhận hợp đồng cũ chỉ vì dùng lại email.

[Luật 91/2025/QH15](https://datafiles.chinhphu.vn/cpp/files/vbpq/2025/7/91qh.signed.pdf) có quyền dữ liệu và các điều kiện/ngoại lệ cần đối chiếu. Việc chủ dự án chọn 3 năm là yêu cầu sản phẩm, không tự chứng minh mọi hoạt động giữ dữ liệu hợp pháp. Căn cứ giữ sau yêu cầu xóa, nội dung cần giữ, quy trình người đã đóng tài khoản tiếp cận bản lưu và audit-IP retention cần review trước triển khai. Không tạo cam kết tuân thủ pháp luật từ bản UI.

## 6. Truy vết, gate và thứ tự

| UX ID | Ca thiết kế/kiểm prototype | Requirement |
|---|---|---|
| UX-VR01 | Card quan hệ, đối chiếu, đang chọn độc lập; xe cũ không tự verified | AC-AV-04 |
| UX-VR02 | Mời/yêu cầu hai chiều, bên còn lại đồng ý; không tự active | AC-AV-05/06 |
| UX-VR03 | Thu hồi mượn cần lý do/cooldown; thuê có luồng khác | AC-AV-07/15 |
| UX-VR04 | Wizard thuê, phiên bản tài liệu và chấp thuận tách duyệt | AC-AV-08/14 |
| UX-VR05 | Đề nghị kết thúc, phản hồi, bàn giao, đã đóng và bất đồng khác nhau | AC-AV-15/16 |
| UX-VR06 | Bản lưu 3 năm Read & Export, dữ liệu đối tác đã che, không sửa/xóa | AC-AV-09/10/17/19/20 |
| UX-VR07 | Reviewer độc lập, danh tính không công khai, audit và version lock | AC-AV-18/19/20 |
| UX-VR08 | 320/390/768/1280, chữ 200%, keyboard/Escape/focus; không request/persistence | AC-AV-02/13 và yêu cầu UX theo bước |

Thứ tự đề xuất: chốt baseline UX/capability → VEH-OWN01 (duyệt nội bộ/provenance) → VEH-SHARE01 (mời/mượn/cooldown) → VEH-RENT01 (phiên bản/chấp thuận + kho tài liệu theo gate) → VEH-TRIP01 (quyền vào capture/start). Thêm micro-step storage/redaction/audit trước khi mở file thật, không giao một branch làm tất cả. Contract DTO/status/error/transaction/schema cần tài liệu chi tiết theo từng step; tài liệu này không phê duyệt chúng bằng cách đặt tên bảng.

Vòng này QA lại profile sản phẩm, còn UX-VRxx chỉ kiểm bản thiết kế tương tác. Mọi API/schema/rental file-storage/start integration mới: **NOT_RUN**. Prototype không sinh quyền, không upload, không thu tiền, không dùng dữ liệu thực hoặc phụ thuộc cloud. Chỉ sau review/baseline và test gate tương ứng mới triển khai nghiệp vụ.

Bằng chứng và giới hạn của bản xem trước: [VEHICLE_RENTAL_UX_VERIFICATION](VEHICLE_RENTAL_UX_VERIFICATION.md).
