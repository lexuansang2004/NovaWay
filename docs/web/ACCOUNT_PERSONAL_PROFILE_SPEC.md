# ACCOUNT-P01 — Hồ sơ tự khai mã hóa

2026-11-12. **Chủ dự án đã cho triển khai phần hồ sơ** bằng yêu cầu “hãy triển khai”, trả lời bản thiết kế và lời đề nghị triển khai hồ sơ trước. Phê duyệt này không đóng các policy hợp đồng/role reviewer còn mở trong ACCOUNT-VEH00. Đây không phải review độc lập hoặc nghiệm thu.

## 1. Phạm vi và lifecycle

Luồng Hồ sơ: xem tóm tắt, **Bổ sung/Chỉnh sửa → Cá nhân → Giấy tờ → Kiểm tra và lưu**. Email đọc từ auth, đổi mật khẩu/mẫu nhận diện vẫn là trang riêng. Không camera, upload căn cước, OCR, QR/NFC hoặc đối chiếu chính thức. Không gắn “Đã duyệt nội bộ” khi chưa có một reviewer thực sự duyệt.

Chỉ lưu dữ liệu tự khai theo consent riêng, giữ đến khi người dùng xóa hồ sơ. Xóa không xóa tài khoản, chuyến đi hoặc mẫu khuôn mặt. Không hứa xóa tức thì backup/WAL. Không thu hồ sơ thật trong QA. Trường không cần/không có được để trống. Không tự suy tuổi đủ điều kiện, bằng hợp lệ hoặc giấy tờ thật từ định dạng.

Chỉ bật ở runtime local được cấu hình rõ, mặc định tắt và không bật trong production. Không cloud hoặc provider trả phí. Key không có/sai ID/dữ liệu giải mã lỗi trả unavailable, không biến thành hồ sơ trống hoặc ghi đè.

## 2. Bộ trường JSON

Profile luôn có đủ các key dưới đây; key tùy chọn là null, không lưu chuỗi rỗng. Backend trim và chuẩn hóa Unicode NFC.

| Key | Kiểu và giới hạn |
|---|---|
| full_name | string 2–120 ký tự, bắt buộc; không control character |
| birth_date | ngày YYYY-MM-DD hoặc null; đúng lịch, từ 1900 và không tương lai |
| gender | male / female / unspecified; mặc định unspecified |
| nationality | string 1–80 hoặc null |
| phone | string 6–25 hoặc null; chữ số và +, dấu cách, ngoặc, gạch nối; ít nhất 6 chữ số |
| residence | string 1–300 hoặc null; không control character |
| identity_number | string đúng 12 chữ số hoặc null; giữ số 0 đầu; không suy số đúng là giấy thật |
| identity_issued_on | ngày hoặc null; không tương lai |
| identity_expires_on | ngày hoặc null; không trước ngày cấp nếu có |
| identity_issued_by | string 1–120 hoặc null |
| license_class | string 1–20 hoặc null; ký tự Latin/chữ số/dấu cách/gạch nối; không suy hạng hợp pháp cho loại xe |
| license_number | string 1–30 hoặc null; chữ Latin/chữ số/gạch nối, không lưu ảnh |
| license_expires_on | ngày hoặc null |

Ngày hết hạn đã qua vẫn được khai báo/lưu, UI cảnh báo cần bổ sung; không làm mất dữ liệu. Null hạn dùng không được gọi là đã xác nhận vô thời hạn. Email, id chủ thể, created_at, verification và bất kỳ key lạ nào trong profile/request đều bị từ chối.

## 3. API mới

JWT bắt buộc; chủ thể chỉ lấy từ req.user.id. Không API đọc bằng ID/email của người khác. Mọi response kể cả lỗi trên route này có Cache-Control: no-store; không có dữ liệu nhạy cảm trong URL, trừ revision là số không nhạy cảm. Auth /me và response user giữ nguyên.

- **GET /api/account/profile** →200: `{revision,profile,verification_status,updated_at}`. Chưa có profile trả profile:null, revision:0 (hoặc revision tombstone), verification_status:not_submitted, updated_at:null. Có profile trả self_declared. Không có khả năng trả verified/internal_reviewed trong step này.
- **PUT /api/account/profile** body `{expected_revision: integer>=0,consent:true,profile:{...}}` →200 snapshot mới. Toàn bộ profile được thay cùng revision; không PATCH từng field hoặc nhận kết quả xác minh từ client. Consent false hoặc chưa đánh dấu bị 400 PROFILE_CONSENT_REQUIRED. Key lạ/sai kiểu/sai ngày bị400 VALIDATION_ERROR.
- **DELETE /api/account/profile?revision=N** →204 sau xác nhận ở UI. N nguyên không âm bắt buộc. Revision khác hiện tại →409 PROFILE_REVISION_CONFLICT cho cả PUT và DELETE; không xóa bản mới mà người dùng chưa xem.
- Key/cấu hình/giải mã chưa sẵn sàng, lock timeout hoặc DB không sẵn sàng →503 PROFILE_UNAVAILABLE. Token sai/hết hạn →401 theo guard; không xóa token/user hiện hành từ một request hồ sơ muộn.

Không tự retry thao tác ghi sau lỗi mạng/timeout. Kết quả chưa rõ: giữ form, đọc lại server trước khi cho ghi lại; thông báo nếu nội dung đã được server lưu hoặc revision đã đổi. Không hiển thị “Lưu thành công” trước ACK. Bấm lặp bị khóa lúc request chạy.

## 4. Schema mới và tính nguyên tử

Bảng **account_profiles**: user_id UUID PK REFERENCES users(id) ON DELETE CASCADE; revision INTEGER NOT NULL CHECK revision>=1; key_id VARCHAR(50) nullable; ciphertext BYTEA nullable; iv BYTEA nullable; tag BYTEA nullable; consent_at TIMESTAMPTZ nullable; updated_at TIMESTAMPTZ NOT NULL.

CHECK payload: tất cả key/ciphertext/iv/tag/consent_at cùng null (tombstone) hoặc cùng không null, ciphertext 1–8192 bytes, iv12 bytes, tag16 bytes. Không cột plaintext tên, số giấy tờ hoặc địa chỉ. Xóa làm toàn bộ payload/key/consent null và tăng revision, giữ duy nhất revision/user_id/updated_at để chống stale write sau xóa/tạo lại (ABA). Không giữ bản hồ sơ cũ hoặc lịch sử plaintext.

GET/PUT/DELETE cùng khóa advisory transaction theo namespace account-profile và userId. PUT/DELETE đọc revision trong khóa, so expected, sau đó write revision+1. Khi chưa có row, DELETE revision0 tạo tombstone revision1 để làm mất hiệu lực một PUT cũ. Không reset revision sau xóa. Lock timeout2s, statement timeout5s, idle transaction timeout10s; map lỗi sang503, không log input/query.

Mã hóa AES-256-GCM với IV ngẫu nhiên mỗi write và AAD JSON gồm namespace v1, user_id, revision, key_id, consent_at và updated_at. Không dùng key của face trực tiếp để mã hóa hồ sơ. Runtime riêng derive key32 bytes bằng HKDF-SHA256 từ secret DPAPI hiện có, salt NovaWay-local-v1, info account-personal-profile-v1; kết quả chỉ trong process environment của API. Biến ACCOUNT_PROFILE_ENABLED, ACCOUNT_PROFILE_ENCRYPTION_KEY (hex64), ACCOUNT_PROFILE_KEY_ID. ID khác key đang cấu hình phải fail closed; không tự sinh key tạm khi khởi động, không đổi key face hoặc ghi key vào bundle/log. Rotation cần một step riêng; không xóa secret đang bảo vệ dữ liệu.

## 5. UI và phiên

Màn tóm tắt có email, nhóm cá nhân/liên hệ, giấy tờ đã che số mặc định, “Thông tin tự khai · Chưa đối chiếu”, nút sửa/xóa và link đổi mật khẩu/nhận diện. Xem đầy đủ số chỉ là thao tác trong phiên của chủ hồ sơ, không hiện số trong shell. Không có nút gửi duyệt giả ở step này.

Ba bước dùng form native; validation lỗi gắn field và focus lỗi đầu; giữ field khi Back/Next/request lỗi. Kiểm tra/lưu hiển thị phạm vi dữ liệu và consent chưa chọn sẵn. Không lưu bản nháp vào localStorage/sessionStorage/URL/service worker. Hủy rời edit xóa bản nháp trong RAM. Unmount/logout/đổi token hoặc tài khoản hủy request, kết quả cũ không render. Thông tin đang hiển thị thuộc user khác phải bị chặn ngay cả trước effect cleanup.

Tích hợp status: vùng chung của tùy chọn chuyển động được đặt tên truy cập “Trạng thái tùy chọn chuyển động”; test WEB-12 chọn đúng vùng đó thay vì mọi role=status trong main. Vùng tải/lưu hồ sơ là thông báo nghiệp vụ khác; không bỏ nó để đáp ứng giả định chỉ có một status của test cũ. Không đổi copy/policy motion hoặc thêm provider.

Lỗi GET không coi là hồ sơ chưa có, không cho ghi từ revision đoán. GET giới hạn15s; PUT/DELETE có giới hạn chờ25s riêng tại trang, abort không có nghĩa server rollback. Không đổi timeout auth hoặc API chung. Sau mutation chưa rõ, GET đối chiếu; nếu payload trùng hiển thị đã xác nhận; nếu khác giữ bản nháp và yêu cầu người dùng quyết định tải lại bản mới trước lần ghi tiếp theo.

## 6. Gate trước hoàn thành

| ID | Ca bắt buộc |
|---|---|
| AC-PERSONAL-01 | Đọc/lưu qua reload và process restart; chỉ endpoint hồ sơ nhận dữ liệu, /me không đổi |
| AC-PERSONAL-02 | 3 bước, Back/Next, cancel, bàn phím, 320 CSS px và chữ200%; số định danh giữ số0 đầu |
| AC-PERSONAL-03 | Validation định dạng/ngày leap/future/expiry; key lạ hoặc client verified bị từ chối; cảnh báo expired không tự xác minh |
| AC-PERSONAL-04 | DB không có plaintext; tag/AAD/user/revision/key sai fail closed; IV mới; không raw image/camera hoặc browser persistence |
| AC-PERSONAL-05 | Hai PUT cùng revision một thành công/một409; DELETE vs PUT và ABA không làm mất bản mới; tombstone không còn payload |
| AC-PERSONAL-06 | Token/account switch/unmount/late response; GET lỗi/timeout/retry không tạo hồ sơ trống; ghi chưa rõ phải đối chiếu, double click một request |
| AC-PERSONAL-07 | Xóa cần xác nhận, revision đúng; không đổi user/password/face/trips, không gây thông báo verified |
| AC-PERSONAL-08 | Enabled/key thiếu hoặc production fail closed; no-store ở lỗi, không input/value trong log; real HTTP isolation hai tài khoản QA |

Root lint/build/test; API/DB QA cô lập trước migrate table mới vào runtime local riêng có marker. Không đặt hồ sơ thật cho chủ dự án, chỉ mở trang để chủ dự án tự nhập sau khi implementation đã được kiểm. Phê duyệt độc lập/required CI và device gate vẫn báo riêng, không tự đánh dấu.

## 7. ACCOUNT-PUI01 — lịch chọn ngày và lối tắt tài khoản (2026-11-12)

Chủ dự án yêu cầu lịch chọn ngày như ảnh mẫu và bỏ kiểu liên kết gạch chân cho hai lối tắt. Phạm vi này chỉ đổi UI hồ sơ, không thay API/schema, khóa, consent, lifecycle hoặc tự khai thành xác minh. Tham khảo bố cục Popover + Calendar của [shadcn/ui](https://ui.shadcn.com/docs/components/radix/date-picker) và tương tác bàn phím [W3C APG](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/examples/datepicker-dialog/); không coi ví dụ tham khảo là chứng nhận accessibility.

| ID | Hành vi bắt buộc |
|---|---|
| AC-PUI-01 | Bốn trường ngày mở lịch tiếng Việt, tuần bắt đầu Thứ Hai; ngày đã chọn nền cyan, hôm nay có viền riêng, có tháng trước/sau, chọn tháng và chọn năm nhanh. Trigger và phần xem lại hiển thị dd/mm/yyyy; API tiếp tục YYYY-MM-DD, không đổi ngày do timezone |
| AC-PUI-02 | Năm 1900–9999 theo validation hiện hành; ngày sinh/ngày cấp không vượt ngày UTC hiện hành như server; ngày hết hạn quá khứ vẫn chọn được. Lịch xử lý tháng ngắn/năm nhuận, không tự sửa giá trị đã lưu. Xóa ngày chỉ xóa field trong bản nháp, không xóa hồ sơ |
| AC-PUI-03 | Enter/Space mở lịch; Arrow đi ngày/tuần, Home/End đầu/cuối tuần, PageUp/Down đổi tháng, Shift+PageUp/Down đổi năm. Chọn đóng lịch; Escape/click ngoài đóng không đổi giá trị; trả focus về trigger. Nhãn, selected/today và heading tháng đọc được; popover không ra ngoài 320 CSS px hoặc khi chữ tăng200% |
| AC-PUI-04 | Nhận diện tài xế và Đổi mật khẩu là link thật có khung nút/card, icon, mô tả ngắn và focus rõ; đúng route, không tự mở camera, đổi mật khẩu hoặc submit form. Bố cục một cột nhỏ/hai cột rộng, không gạch chân mặc định. Bổ sung theo ảnh phản hồi: các lối tắt Về hồ sơ cá nhân/Về đăng nhập trong trang đăng ký–đổi mật khẩu, Tạo tài khoản riêng ở login, Đăng ký phương tiện/Về chuẩn bị chuyến đi ở trang nhận diện cũng dùng nút viền và icon cùng hệ; chỉ đổi trình bày, giữ href/onClick và logic auth/camera |
| AC-PUI-05 | Không thêm SDK, font/CDN, telemetry, storage, log dữ liệu hoặc request bên thứ ba. Test chỉ dữ liệu tổng hợp; không chụp/đọc/ghi giá trị hồ sơ thật để làm artifact. Không reload tab có bản nháp chưa lưu; không bấm lưu/xóa thay chủ tài khoản |
| AC-PUI-06 | Root lint/test/build và regression profile/calendar/bàn phím/reflow đạt trước nạp bundle local. Kiểm mật mã/subject isolation hiện có bằng test tổng hợp, không giải mã hồ sơ chủ dự án. Required CI/review độc lập/device gate vẫn riêng |

Lịch dùng primitive Dialog đã có trong radix-ui và date helpers nội bộ; không thêm dependency trả phí hoặc package mới. Bubble lịch ở giữa viewport thay vì phụ thuộc khoảng trống cạnh field, để không cắt mất nửa lịch. Trường hợp chữ lớn/cửa sổ rất thấp có cuộn trong bubble, không tràn ngang hoặc ra ngoài viewport. Phần chọn năm hiển thị theo nhóm12 năm để không cần bấm hàng trăm tháng hoặc giới hạn tùy tiện ngày hết hạn. Giá trị trống vẫn trống nếu hủy lịch. Phần UI không tạo cam kết không thể rò rỉ dữ liệu hoặc bảo mật production; local HTTP chỉ loopback, TLS/backup/vận hành vẫn là gate riêng.
