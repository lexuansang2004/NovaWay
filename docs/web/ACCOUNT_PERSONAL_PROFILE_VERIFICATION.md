# ACCOUNT-P01 — Verification

2026-11-12. Triển khai và kiểm bởi tác giả; review độc lập/required CI/device gate chưa chạy. Yêu cầu “hãy triển khai” của chủ dự án cho phép hồ sơ trước; hợp đồng và quyền reviewer còn là step riêng. Docs đi trước source ở commit `6be0952`.

## Phạm vi

GET/PUT/DELETE hồ sơ riêng, schema account_profiles mã hóa với consent và revision/tombstone. UI ba bước, giữ bản nháp trong RAM, che số giấy tờ, xóa có xác nhận, đối chiếu kết quả ghi chưa rõ. No-store trước auth/validation, không sửa /me/auth/face/xe/chuyến. Chỉ bật local có key, production mặc định bị chặn.

Mã nguồn: account-profile backend module và migration CreateAccountProfiles; web PersonalProfilePanel/personalProfileForm/personalProfileService. Thay đổi tích hợp nhỏ: đặt tên vùng status chuyển động để regression phân biệt với status hồ sơ. Private launcher derive key riêng bằng HKDF; helper migration kiểm marker và chỉ chấp nhận đúng migration mới, không tự chạy migration lạ.

## Bằng chứng đã chạy

| Lớp | Actual | Giới hạn |
|---|---|---|
| Root lint | exit0, hai warning Fast Refresh có sẵn | Lượt đầu phát hiện regex kiểm control character bị lint; đã thay bằng kiểm code point, không bỏ validation |
| Root build | exit0 trên source cuối | Có warning kích thước chunk có sẵn |
| Root unit | web278/backend297, exit0 | Có35 test backend mới. Lượt đầu test giữ env build API3019 làm sai oracle API3000; sửa môi trường test, không đổi oracle để chấp nhận URL sai |
| Fixture mục tiêu | 38/38, retries0 | 19 email/account regression và19 ca hồ sơ; không phải dữ liệu/thiết bị thật |
| PostgreSQL16.4 + Nest HTTP | 15/15, tài khoản tổng hợp | Mã hóa, consent, no-store401, subject isolation, cạnh tranh200/409, ABA/tombstone, tag hỏng503, lock timeout503, restart, xóa không đổi lifecycle khác |
| UI nối API/DB thật | 16/16, gồm15 ca API và một flow browser cuối | Chrome headless, dữ liệu tổng hợp, lưu/reload/đọc DB mã hóa/xóa; hai DB QA tạo có manifest và marker đã dọn đúng từng DB |
| Full fixture cuối |410/410, retries0, bốn worker | Lượt đầu409/410: selector status cũ nhầm thông báo tải hồ sơ với thông báo motion; đã đặt tên vùng motion và sửa selector, giữ mọi assertion nội dung |
| Runtime tài khoản chủ dự án | Schema và bundle mới đã nạp; health200, route web200, anonymous profile401/no-store | Trước/sau đều một user, một xe, một mẫu face, ba trip; hash file secret không đổi; account_profiles mới0 dòng, không nhập hộ chủ dự án |

Các lỗi công cụ QA được giữ riêng: hai unit assertion đầu dùng rejects với method ném đồng bộ (service đã thống nhất Promise); harness browser đầu chưa bật CORS theo origin QA nên không vào được hồ sơ. Harness trước sửa và kết quả lỗi được giữ ngoài Git; không gọi chúng là lỗi backend production hoặc lượt PASS.

Không retry test để che lỗi. Backend/API đơn vị và fixture không đo độ chính xác nhận diện, không xác minh giấy tờ thật hoặc kết luận đủ điều kiện giao thông.

## AC → evidence

| AC | Bằng chứng |
|---|---|
| AC-PERSONAL-01 | HTTP save/GET/restart; browser thật với API thật save/reload |
| AC-PERSONAL-02 | Fixture Back/Next/consent;320/390/768/1280 và CSS text32; keyboard focus |
| AC-PERSONAL-03 |35 unit bao gồm strict date/unknown key/gender array; fixture ngày hết hạn và ID0 đầu; HTTP chặn client verified |
| AC-PERSONAL-04 | AEAD mutation tests; query DB không plaintext; fixture browser storage/camera/geolocation không dùng |
| AC-PERSONAL-05 | Hai PUT thật đồng thời200/409; stale DELETE, delete/recreate, tombstone mới; giữ bản ghi không đọc được |
| AC-PERSONAL-06 | Fixture read15s/write25s timeout, uncertain reconciliation, double-click,401 giữ session và A về muộn sau B dù transport bỏ qua abort |
| AC-PERSONAL-07 | Confirmation/cancel/delete fixture và UI/API thật; payload bị xóa, giữ user/hash/mẫu/chuyến riêng |
| AC-PERSONAL-08 | Env gate production/key tests; no-store lỗi auth/validation trên HTTP thật; marker/quyền local kiểm riêng |

Artifact JSON/log/ảnh tổng hợp được giữ ngoài Git. Không lưu đường dẫn máy, khóa bí mật hoặc giấy tờ thật trong repo. Không push/PR/merge, không tự approve hoặc bắt đầu các step xe mượn/thuê.

## Khôi phục gateway local và giới hạn kiểm Chrome

Launcher static ngoài Git ban đầu vướng file lock của PID đã chết. Chỉ sau khi xác nhận process không còn, lock được chuyển sang bản lưu cùng thư mục; ledger không bị xóa/khởi tạo lại. Sau đó tìm thấy listener IPv6-only (IPv4 kết nối bị từ chối), và rule cũ trả403 cho top-level document navigation khác nguồn. Launcher được sửa nghe cả127.0.0.1 và::1, chỉ cho document navigation vào public static shell; HERE và budget vẫn từ chối request chéo nguồn.

HTTP kiểm IPv4/IPv6 đều200; public document200, cross-origin fetch403, HERE document navigation403, cross-origin budget403. Bộ đếm321/500 giữ nguyên trong kiểm tra, không gọi tile thật để thử profile. Bản bundle trước được giữ để hoàn nguyên; thay đổi launcher không thay khóa/gói HERE, không mở LAN hoặc bỏ auth API.

Chrome trực tiếp được quan sát và thử tải lại nhưng chưa xác nhận UI cuối sau sửa gateway. Chủ dự án nhấn Escape vật lý dừng Computer Use; đã dừng toàn bộ thao tác Chrome. Không ghi việc đó thành PASS UI tài khoản thật. Flow browser/API/DB thật trong bảng trên là Chrome headless với tài khoản tổng hợp, nguồn bằng chứng riêng.
