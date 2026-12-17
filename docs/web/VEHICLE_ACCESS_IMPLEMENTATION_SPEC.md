# VEH-ACCESS — tích hợp ứng dụng cục bộ

2026-11-14. Chủ dự án đã yêu cầu đưa VEH-UX03 vào dự án thật, thay registry/RAM mẫu bằng backend. Đây là authorization triển khai local; không là phê duyệt release production. Ba đường giới thiệu đã chốt giữ nguyên. Chủ dự án tiếp tục chọn giữ biên bản/chữ ký mượn miễn phí cùng policy thuê: 3 năm sau kết thúc và trả xe. Không diễn giải lựa chọn đó thành kết luận pháp lý.

## 1. Thứ tự và ranh giới

| Step | Branch | Phạm vi | Commit |
|---|---|---|---|
| VEH-CON01 | feat/novaway-connections | QR tài khoản, tên công khai, exact email lookup, bạn bè hai chiều và block | feat: add NovaWay account connections |
| VEH-DISC01 | feat/vehicle-discovery-api | QR xe/mã/link, thu hồi/đổi/expiry và receipt giới thiệu gắn user ở server | feat: add authenticated vehicle discovery |
| VEH-AGR01 | feat/vehicle-access-agreements | Đề nghị hai bên, phiên bản/ký, tài liệu đã che, duyệt nội bộ, vòng đời/TTL | feat: add vehicle access agreements |
| VEH-APP01 | feat/vehicle-access-integration | React UI thật, selection/driver enrollment/atomic trip check và kiểm API/browser/DB | feat: integrate vehicle access workflows |

Các branch xếp trên commit local đã đạt gate của bước trước, không merge/push tự động. Root lint/build/test bắt buộc từng bước; test tích hợp trên DB QA cô lập có marker/manifest. Không dùng giấy tờ, mặt hoặc tài khoản riêng của chủ dự án làm dữ liệu QA. Checkout chính giữ nguyên. Chỉ migrate thêm schema cần thiết, không reset database hoặc xóa dữ liệu cũ.

Module mới chỉ hoạt động khi VEHICLE_ACCESS_ENABLED=true và NODE_ENV khác production. Production mặc định false; không trả mock khi DB/registry lỗi. UI gọi API thật, không role dropdown, không danh sách xe seed, không localStorage thỏa thuận hoặc registry. Hết phiên không tái dùng state tài khoản cũ; tất cả endpoint mới JWT + Cache-Control:no-store, mutation/lookup có throttling.

## 2. Connections

users thêm public_handle VARCHAR(48) UNIQUE NOT NULL, mặc định nwu_ + 18 byte ngẫu nhiên encode hex. Migration tạo cho user cũ, register mới có default DB; /auth/me giữ contract cũ. Handle công khai là định danh gián tiếp, không token auth.

account_contact_cards(user_id UUID PK/FK users CASCADE, public_name VARCHAR(80) NOT NULL DEFAULT '', discoverable BOOLEAN DEFAULT true). Tên trống hiển thị Thành viên NovaWay và 6 ký tự handle; không lấy tên pháp lý, email hoặc điện thoại tự khai từ hồ sơ riêng làm tên công khai. Chính chủ có thể đổi tên công khai/tắt tìm email. QR handle vẫn do chủ động chia sẻ, không mở dữ liệu hồ sơ.

account_connections(id UUID PK, user_low UUID FK users, user_high UUID FK users, requested_by UUID FK users, state VARCHAR pending/accepted/rejected, created_at/updated_at TIMESTAMPTZ). UNIQUE(user_low,user_high), CHECK user_low<user_high, requested_by thuộc cặp. Một lời mời pending, không tự accepted khi đảo chiều; chỉ người nhận pending được accept/reject. account_blocks(blocker_id,target_id UUID FK users, created_at, PK cặp, CHECK khác nhau). Chặn một chiều đủ để chặn cả hai hướng kết nối mới; không tự thay thỏa thuận/chuyến đã có.

| API | Request | Response / điều kiện |
|---|---|---|
| GET /connections/me | — | account_id(public_handle), public_name, discoverable, qr_payload {v:1,kind:novaway-account,code:handle} |
| PATCH /connections/me | public_name, discoverable | Card của chính JWT subject; không tự khai actor |
| POST /connections/search | query(max255) | Exact email đã đăng ký (discoverable) hoặc public handle; result account_id/public_name/is_friend. Self/blocked/unknown đều 404 CONNECTION_NOT_FOUND |
| GET /connections | — | friends, incoming, outgoing; chỉ cặp chứa subject, không email/phone/identity fields |
| POST /connections/requests | account_id(handle) | Lời mời pending; 409 CONNECTION_EXISTS nếu đã accepted hoặc pending |
| POST /connections/requests/:id/reply | decision accept/reject | Chỉ người nhận pending, không proxy reply; 404 cho ngoài cặp, 409 nếu đã xử lý |
| POST /connections/blocks | account_id | Chặn bằng JWT subject, xóa trạng thái accepted qua rejected, không xóa evidence |
| DELETE /connections/blocks/:handle | — | Chỉ gỡ block chính mình; không tự khôi phục friend |
| GET /connections/blocks | — | Chỉ card các tài khoản mình đã chặn để có thể gỡ chặn sau reload |

Không có số điện thoại đăng ký/đã xác minh trong schema auth hiện tại. Không dùng số tự khai trong encrypted profile để tìm người, không bật SMS có phí. UI triển khai email/QR thật và nói rõ tìm theo phone chưa hỗ trợ cho tới khi có verification contract; không gọi phone đã verified.

## 3. Giới thiệu xe ở server

vehicle_introductions(id UUID PK, vehicle_id UUID FK vehicles, owner_id UUID FK users, token_hash CHAR(64) UNIQUE, created_at/expires_at/revoked_at TIMESTAMPTZ). Raw token ngẫu nhiên ít nhất 128 bit, chỉ trả trong response tạo/đổi; DB lưu SHA256. Mặc định tạo hiệu lực 24 giờ, owner tự bật/thu hồi. Không có mã công khai mặc định cho mọi xe. Client giữ mã trong RAM dialog, không URL path/query gửi API; endpoint resolve POST body để access log không chứa mã. Share link web dùng fragment #vehicle=... rồi bỏ fragment khi chuyển vào dialog; không gửi referrer token ra HERE/third party.

vehicle_discovery_receipts(id UUID PK, user_id, introduction_id UUID FK introduction, vehicle_id, owner_id, expires_at TIMESTAMPTZ) UNIQUE(user_id,introduction_id). Resolve chỉ trả preview tối thiểu (loại, brand, mã hiển thị/biển số che, tên công khai người quản lý) và receipt_id. Không GPS, giấy tờ hoặc danh sách xe. Self/unknown/block/expired/revoked đều generic 404 VEHICLE_INTRODUCTION_UNAVAILABLE. Equality expiry hết hạn; kiểm DB giờ mới, owner phải còn là vehicles.user_id. Friendship/history không thay receipt. Request mới gửi receipt_id, server kiểm lại trong transaction sau khi khóa vehicle và trước ghi proposal; mã thu hồi không tự hủy proposal đã gửi.

POST /vehicle-access/introductions (vehicle_id) -> 201 {id,code,expires_at,qr_payload}. GET /vehicle-access/introductions?vehicle_id -> metadata owner-only, không đọc lại raw token. POST /vehicle-access/introductions/:id/revoke và POST /vehicle-access/introductions/rotate (vehicle_id) tuần tự hóa trên row vehicles; rotate thu hồi mã cũ. POST /vehicle-access/resolve {code} -> preview + receipt. Link/camera/QR đều parse đúng namespace novaway-vehicle ở UI rồi gửi code qua body API. No public vehicle search.

## 4. Đề nghị, evidence và chữ ký

Phương tiện quản lý hiện hành không tự là kết quả xác minh pháp lý. Badge Xe đã đăng ký/Đã duyệt nội bộ khác với nguồn chính thức; không API verified do client đặt. Reviewer phải là tài khoản khác cả hai bên, có capability theo cấu hình local, được phân công đúng hồ sơ; không tự cấp Admin cho chủ xe.

Schema dự kiến bắt buộc trước code AGR01:
- vehicle_access_agreements: id, vehicle_id, owner_id, driver_id, created_by UUID; kind borrow/rent; status pending/review/active/return_pending/disputed/archived/rejected/withdrawn/revoked; current_revision INTEGER; current_hash CHAR64; starts_on/ends_on DATE (end nullable), open_ended BOOLEAN; authorization_id UUID nullable; created_at/updated_at/closed_at/retain_until/revoked_at timestamptz; UNIQUE pending cùng vehicle/owner/driver; không cascade xóa history khi xóa xe.
- vehicle_access_versions: agreement_id UUID + revision INTEGER PK; hash CHAR64; ciphertext/iv/tag BYTEA, key_id VARCHAR; created_by, created_at. JSON mã hóa gồm snapshot xe/các bên, thời hạn, điều kiện báo trước/trả xe và danh sách evidence hash. Version đã gửi không update bytes; sửa tạo revision mới, cả hai ký lại.
- vehicle_access_signatures: agreement_id, revision, signer_id UUID PK; content_hash CHAR64, signed_at timestamptz, encrypted_payload/iv/tag BYTEA chứa tên hoặc nét ký; actor/time từ server. Sign cần phiên JWT hiện hành, mật khẩu hiện tại, consent true và expected_revision/hash; không nhận signer_id hoặc signed_at từ client.
- vehicle_access_evidence: id UUID PK, agreement_id/revision, sha256 CHAR64, mime image/jpeg hoặc image/png, ciphertext/iv/tag BYTEA; original file không giữ. Chỉ nhận bản tài liệu đã che thông tin nhạy cảm/không chân dung, giới hạn mỗi ảnh 512KiB, tối đa 4 ảnh/version. Camera/ảnh đọc RAM trước, không tự lưu file thô, không PDF/video trong bước này. Backend phải kiểm định dạng/giới hạn và portrait gate trước mã hóa; nếu processor không sẵn sàng thì fail closed, không bypass. Không nhận ảnh căn cước/GPLX có mặt. Bản xem/export chính là bytes đã che riêng, không CSS overlay; không cấp endpoint full original.
- vehicle_access_reviews: agreement_id/revision PK; reviewer_id, reviewed_at, decision, encrypted_note. Không tự gắn Đã duyệt nội bộ trước decision độc lập.
- vehicle_access_audits: id UUID PK; agreement_id, revision, actor_id, action VARCHAR, occurred_at DB time, encrypted_ip BYTEA. UI chung không trả reviewer ID/IP; không log nội dung/ảnh/nét ký/mã share. Audit gắn đúng version và ghi cả sự kiện quét/xác nhận giao nhận, không tự chứng minh việc bàn giao ngoài đời.
- account_vehicle_selections: user_id UUID PK, vehicle_id UUID FK vehicles, selected_at. Không sửa global is_active của chủ khi người mượn chọn xe.

GET /vehicle-access/agreements có ba nhóm pending/active/history, chỉ hai bên. POST tạo invite cần owner của xe và account_id target; tạo request cần receipt_id còn hiệu lực, owner khóa theo xe; đối tác không được tự đặt owner_id. PUT bản nháp expected_revision chỉ creator/pending, sinh revision mới. POST :id/sign, :id/reject, :id/withdraw, :id/end, :id/handover, :id/revoke là command có expected_revision. Không pending trùng; sign của hai bên cùng hash chưa đủ để bỏ qua internal-review/evidence/eligibility gates.

State active chỉ được tạo khi đủ đúng hai chữ ký, evidence cùng version và review độc lập; dùng row lock vehicle để không grant trùng. Tạo vehicle_authorizations đúng driver, đối chiếu thời gian hiệu lực; không chạm vehicle.user_id. Bảo toàn legacy grants nhưng endpoint grant kiểu cũ không được lách workflow khi feature mới bật. Thu hồi mượn cần lý do và cooldown 24h cùng vehicle/driver, không reset khi retry; thuê không dùng đường thu hồi tức thời của mượn. Không ngắt động cơ hoặc tự end trip.

End thông báo chưa là returned. Hai bên xác nhận bàn giao riêng, nội dung thay đổi reset xác nhận cũ; có bất đồng thì chưa archive. Không chấp nhận returned khi xe còn active trip. retain_until = closed_at cộng 3 năm lịch UTC, Feb29 clamp Feb28; chỉ set khi đủ kết thúc và trả xe, áp cả borrow/rent. Không có payment gate hoặc thu tiền trong bước này. Hết hạn giữ: read/export từ chối ngay; cleanup theo batch có retry/audit kết quả không chứa PII; xóa versions/signatures/evidence/reviews/audit tương ứng, không hứa xóa mọi backup/WAL tức thì.

AGR01 phải bổ sung DTO/response/error và test thực thi cho từng route trước code; endpoint chưa có không được UI gọi thành đã hoạt động. Thiếu key/worker/reviewer thì báo gate thật, không mock PASS.

### 4.1 Contract thực thi AGR01 (chốt triển khai local 14/11)

VEHICLE_ACCESS_ENCRYPTION_KEY: 32 byte hex, key_id local-access-v1; khóa riêng ngoài DB, không tái dùng hoặc đổi khóa face/profile. AES256-GCM/AAD gắn loại nội dung, agreement/revision/item. Key thiếu hoặc processor không sẵn sàng trả503, không plaintext fallback. Reviewer allowlist VEHICLE_ACCESS_REVIEWER_IDS là UUID CSV được quản trị local cấu hình, mặc định rỗng; không UI tự gán role. Queue chỉ metadata hồ sơ review không là bên; claim giữ assigned_reviewer_id trên agreement, row lock, một người. Chỉ reviewer đang được phân công xem nội dung/duyệt, revision mới reset assignment. Duyệt cần eligibility_checked=true cho đúng phạm vi giấy tờ/quyền dùng xe; nhãn chỉ Đã duyệt nội bộ. Tự khai đủ điều kiện không thay kết quả duyệt.

| Route dưới /vehicle-access | Body (không nhận actor/time) | Kết quả |
|---|---|---|
| POST agreements | vehicle_id+account_id cho owner invite HOẶC receipt_id cho driver request; kind borrow/rent, starts_on, ends_on nullable, open_ended, terms 20..4000 ký tự, document_ready:true, eligibility_declared:true | 201 pending; creator chưa tự ký; owner/driver/snapshot khóa theo nguồn |
| GET agreements | — | pending/active/history; id, kind, state, revision/hash, dates, public cards/vehicle hint/sign_count, review_state; không ciphertext/signature/IP |
| GET agreements/:id | — | Đúng hai bên hoặc reviewer được phân công; snapshot, evidence metadata, chữ ký actor công khai/thời gian, không IP/reviewer ID |
| PUT agreements/:id | expected_revision và trường dates/terms/consent như tạo | Creator/pending, giữ cặp/xe/kind; revision mới, hash mới, không reuse evidence/signatures/review |
| POST agreements/:id/evidence | expected_revision, image base64 JPEG/PNG, masked_copy:true | Pending, creator; worker RAM kiểm file/kích thước, detector chân dung, reencode bỏ metadata rồi mới mã hóa; revision mới và copy các evidence đã xử lý cũ; signatures cũ không hợp lệ cho version mới |
| POST agreements/:id/sign | expected_revision, expected_hash, current_password, signature_name(2..120), consent:true, eligibility_declared:true | Hai bên tự ký chính mình; cùng version+hash, reauth, audit atomic. Hai chữ ký -> review, không tạo quyền ngay |
| POST agreements/:id/reject hoặc withdraw | expected_revision | Reject chỉ bên nhận; withdraw chỉ creator khi pending/review; idempotent cùng trạng thái |
| GET review/queue; POST review/:id/claim | — | Capability độc lập, chưa active, chỉ case không phải hai bên; claim atomic |
| POST review/:id/decision | expected_revision, decision approve/reject, eligibility_checked:true, note 2..1000 | Assignment + hai chữ ký + evidence; approve tạo authorization trong transaction khóa xe; reject trả rejected |
| POST agreements/:id/end | expected_revision, reason 5..1000 | Active -> return_pending; chỉ thông báo kết thúc, chưa xác nhận trả |
| POST agreements/:id/handover | expected_revision, decision returned/dispute, note 5..1000 | Mỗi bên xác nhận riêng; dispute xóa xác nhận của chính bên, giữ bên kia; đủ2 returned và không active trip -> archived, closed_at/retain_until từ DB |
| POST agreements/:id/revoke | expected_revision, reason 5..1000 | Owner, chỉ borrow active/return_pending/disputed, lý do lưu mã hóa/audit, cooldown24h ổn định; không thuê hoặc cắt active trip |
| GET agreements/:id/evidence/:evidenceId | — | JWT/ACL/hạn giữ ở từng lần đọc; image/png đã xử lý, no-store và nosniff, không trả original |

Không tự thêm payment gate cho LOAN/RENTAL hoặc chứng nhận chữ ký pháp lý. Mọi command nhận expected_revision để chặn stale409 AGREEMENT_CHANGED; trạng thái không cho phép409 AGREEMENT_STATE_INVALID, tự ký/ngoài cặp404 AGREEMENT_NOT_FOUND, sai password403 AGREEMENT_REAUTH_REQUIRED; thiếu bước400 AGREEMENT_REQUIREMENTS_MISSING; overlap/cooldown409 AGREEMENT_CONFLICT/VEHICLE_COOLDOWN. Unknown/blocked source vẫn generic404. Các route command Http200 trừ create/evidence201; purge content không public API. Body image tối đa base64 tương ứng512KiB; worker output PNG tối đa512KiB, dimension <=1600 và tổng pixel <=2.56M, tự xóa EXIF; không nhận tài liệu có chân dung. Detector là lớp giảm rủi ro, không chứng nhận mọi ảnh đều phát hiện; user phải che chân dung/thông tin bên kia trong bản chia sẻ trước upload. UI không gửi bản gốc để server che hộ. Raw ảnh chỉ RAM, không filesystem/temp/log. Không đổi worker face cũ.

Do authorization cũ có một khoảng liên tục với expires_at NOT NULL: ngày Việt Nam quy đổi [00:00 starts_on,00:00 ngày sau ends_on) Asia/Ho_Chi_Minh; chưa chốt ngày trả dùng timestamptz infinity trong DB, không đặt hạn thuê tùy ý. GET card trả ends_on:null thay serialize infinity. granted_at có thể tương lai; mọi selector/start kiểm cả granted_at<=DB now và expires_at>DB now, không chỉ status. Chặn overlap mọi authorization active (kể cả future). Hết kỳ hạn, đã đóng hoặc đã thu hồi vẫn có hồ sơ nhưng không cấp start mới. Thông báo chờ trả xử lý theo đoạn dưới. Chặn legacy grant/revoke khi feature bật để không bỏ qua ký/review/cooldown.

Thông báo kết thúc chỉ chuyển return_pending, giữ quyền theo kỳ hạn đã ký; không đơn phương thu hồi thuê qua nút này. Chỉ đủ hai xác nhận trả xe hoặc thu hồi mượn hợp lệ mới revoke grant; hết kỳ hạn vẫn tự chặn start. Internal review kiểm snapshot xe còn khớp xe hiện tại trước cấp quyền. Handover ghi command actor/DB time; sự kiện quét chỉ được ghi khi UI thực sự decode đúng QR, không suy thành bằng chứng vị trí hoặc giao xe thật. Không bắt QR làm điều kiện returned vì hai bên có thể xác nhận khi không cùng thiết bị.

## 5. Tích hợp chuyến đi

GET /vehicle-access/available chỉ xe quản lý hoặc authorization active trong kỳ hạn; selection theo account, chọn borrowed không thay xe active của owner. Driver enrollment cho người chỉ có xe đủ quyền, dùng mẫu của chính driver. Local start giữ profile lock, khóa vehicle, kiểm selection + authorization/agreement còn hiệu lực trong cùng transaction trước/sau extract; ghi authorization_id vào biometric verification. Revocation/start có thứ tự lock chung; không dùng receipt, friend hoặc history để start. Active trip cũ không bị cắt do thu hồi; các lần start mới bị từ chối.

POST /vehicle-access/selection {vehicle_id} ->200 vehicle id; kiểm đủ quyền trong transaction khóa row xe, upsert selection của chính JWT subject. GET available trả {vehicles:[id,type,license_plate,brand_model,is_active,relationship owned/borrow/rent]}; is_active là lựa chọn của account, không global của owner. Legacy authorization đã có được giữ nhưng luôn kiểm cả granted_at và expires_at; chỉ chặn tạo/sửa grant mới kiểu cũ khi feature bật. Nếu không có selection thì owner dùng legacy is_active hiện có, không tự chọn xe mượn. UI VITE_VEHICLE_ACCESS_ENABLED bật riêng cho local runtime đã migrate; false giữ giao diện/API cũ cho regression, không là quyền server. Backend flag vẫn kiểm mọi request.

UI APP01: /connections có ba tab Bạn bè/Lời mời/QR của tôi, tìm exact email/QR, đặt tên công khai/discoverability; /vehicle-access có Đề nghị/Đang mượn-thuê/Lịch sử, chỉ invite của mình hoặc quét QR xe/nhập mã/link để xem trước đúng xe rồi mới request. /vehicles giữ CRUD xe của mình, thêm nút giới thiệu/invite và phần xe đang đủ quyền từ available. Wizard trước tiên hỏi đã lập tài liệu, sau đó từng bước đối tác/thời gian/tài liệu/kiểm tra; không tự ký khi gửi. Signed command nằm trong detail chỉ chính actor nhập tên/mật khẩu/consent; reviewer UI chỉ hiện khi server capability, không role switch. Tải tài liệu JWT bằng fetch->Blob URL tạm, revoke URL ngay sau tải/đóng. QR encode/decode local bằng dependencies pin qrcode-generator1.4.4 và jsqr1.4.0; camera chỉ sau nút mở, stop mọi track khi unmount/close và chặn late stream; file/camera QR RAM, không storage hay upload. QR payload strict namespace/v1; link chỉ own origin/path /vehicle-access và fragment vehicle, không navigate URL từ QR. URL fragment được strip trước gọi API/third party. Không auto đọc clipboard hoặc permission khác.

## 6. Gate

Unit meaningful parser/state/crypto/permissions; SQL/API thật QA trên DB mới có marker, mọi role tách tài khoản; isolation/expiry/revoke/rotation/namespace/concurrency/idempotency và không lộ contact/profile. UI fixture cho lỗi, busy, keyboard/reflow/camera lifecycle; UI nối backend QA thật và Computer Use tài khoản QA. Root lint/build/test; evidence không trộn prototype66 thành product tests. Mọi actual trước triển khai NOT_RUN.

## 7. Runtime local và dữ liệu đã có

Runtime owner dùng launcher đã có và marker riêng. Script migrate-vehicle-access chỉ chấp nhận đúng ba migration mới, chạy transaction all, so fingerprint các cột dữ liệu cũ (users/vehicles/profile/face/trips) trước và sau; không reset database, không migrate down hoặc xóa record. Chỉ GRANT app-role trên schema mới; app-role không có quyền admin/marker. Access key mới được tạo ngẫu nhiên một lần ở file DPAPI riêng ngoài Git, gắn purpose/workspace; không sửa hay tái dùng khóa face/account/JWT cũ. Launcher chỉ bật khi đã có đủ ba migration, key hợp lệ và document worker sẵn. Reviewer allowlist mặc định rỗng, không tự cấp quyền duyệt cho chủ dự án hoặc tài khoản gửi; quản trị cấu hình tài khoản độc lập qua env local có kiểm UUID. Chưa có reviewer thì hồ sơ chờ duyệt, không giả PASS. UI owner5173 dùng VITE_VEHICLE_ACCESS_ENABLED=true cùng API local đã có; QR link dùng origin hiện hành, người ở thiết bị khác cần deployment/HTTPS riêng trước khi dùng cross-device.

## 8. Điều hướng wizard trong viewport thấp — VEH-APP02

Computer Use trên Chrome 110% tìm thấy bước Đối tác có nút Quay lại/Tiếp tục bị khuất trong vùng cuộn. Sửa đúng yêu cầu UI theo bước đã chốt: header và hàng nút điều hướng của wizard luôn hiện trong dialog; chỉ nội dung của bước cuộn khi thiếu chiều cao. Áp dụng cả lời mời và yêu cầu mượn/thuê, gồm bước chuẩn bị. Không thu nhỏ chữ hoặc thay zoom người dùng để che lỗi.

AC-ACCESS-UI-01: tại viewport 1396×660 (tương đương phần trang Chrome laptop 110%), 1280×550, 390×664 và 844×390 CSS px, các nút điều hướng phải nằm đầy đủ trong vùng nhìn thấy ngay khi mở bước, không cần cuộn để tìm nút. Nội dung vẫn cuộn được, focus/keyboard/Escape giữ đúng; Next chưa chọn đối tác phải báo lỗi trong bước và không tiến hoặc ghi API. Kiểm cả Mời mượn/Mời thuê và request; không gửi lời mời, ký, đổi quyền hoặc dùng dữ liệu thật cho fixture geometry.

## 9. Phản hồi đóng hồ sơ — VEH-API02

Chủ dự án cho kiểm giữa hai tài khoản local. Ca rút đề nghị cho thấy response đầu có status withdrawn nhưng closed_at/retain_until còn null; GET và retry có giá trị đúng đã lưu. Đây là lỗi response, chưa thấy mất dữ liệu. Sửa cả withdraw/reject của hai bên và decision reject của reviewer vì cùng kiểu trả row cũ sau UPDATE.

AC-ACCESS-API-01: response thành công đầu tiên phải chứa closed_at/retain_until từ row đã được lưu trong cùng transaction và khớp GET tiếp theo; không cần retry để nhận đủ trạng thái. Reject/withdraw lặp lại giữ nguyên hai mốc. Thời hạn 3 năm lịch, actor/revision/ACL/audit, evidence và status transition giữ nguyên. Không migration, reset DB, cấp quyền duyệt cho hai bên, sửa key hoặc thay JWT. Kiểm HTTP + PostgreSQL thật trên DB QA mới có marker; đối chiếu dữ liệu tài khoản riêng trước/sau riêng biệt.
