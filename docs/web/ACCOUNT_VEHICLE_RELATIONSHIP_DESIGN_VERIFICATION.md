# ACCOUNT-VEH00 — Bằng chứng kiểm ứng viên thiết kế

2026-11-12; tác giả thực hiện kiểm tài liệu và bản xem trước. **Không phải review độc lập hoặc nghiệm thu chức năng mới.** Mốc nguồn `d7dfaa5644184a7a117ff1c2acfe3f2c01d84c67`; branch `docs/account-vehicle-relationship-baseline`.

## Phạm vi

[Đặc tả ứng viên](ACCOUNT_VEHICLE_RELATIONSHIP_DESIGN.md) và các ghi chú tích hợp PRD/SRS/Architecture/Data/API/AC/Edge/Test/plan. REVIEW_NOTES chỉ nối §93, có ghi thời điểm nhận câu trả lời của chủ dự án. Không sửa apps, schema, migration, dependency, khóa bí mật, tài khoản hoặc runtime đang phục vụ người dùng.

## Kết quả thực sự đã kiểm

| Kiểm tra | Actual và giới hạn |
|---|---|
| Docs QA | 17 AC, 12 quyết định không trùng; 7 trích dẫn source tồn tại tại mốc; bảng đúng cột, link Markdown tương đối tồn tại, nhãn ứng viên nhất quán |
| Phạm vi/lịch sử | Chỉ docs và plan; REVIEW_NOTES giữ nguyên tiền tố nội dung đã commit sau chuẩn hóa LF; không tuyên bố kiểm byte CRLF |
| Nội dung thêm | Không có thuật ngữ bị cấm hoặc email riêng trong phần thêm; không thu giấy tờ thật, ảnh người, dữ liệu sinh trắc hoặc số định danh |
| Bản xem trước độc lập ngoài Git | Chrome headless 157.0.8103.39; chuyển 3 bước hồ sơ/Quay lại/3 màn; 320, 390, 768, 1280 CSS px × 3 màn = 12 phép kiểm không cuộn ngang |
| Network và dữ liệu bản xem trước | 0 request HTTP(S), 0 page error; không có thao tác lưu/upload, chỉ dữ liệu minh họa; không phải UI app đã tích hợp API |
| Quan sát ảnh | Tác giả xem ảnh desktop của bản đề xuất, có nhãn minh họa; không dùng ảnh này làm bằng chứng chức năng app thực |
| App/API/DB/storage/concurrency mới | NOT_RUN; không có implementation mới để nghiệm thu |
| lint/test/build của sản phẩm | NOT_RUN trong bước ứng viên docs này; không lấy kết quả MAP-W02 thay cho gate của các bước code tương lai |
| Review độc lập và phê duyệt toàn baseline mới | NOT_RUN / chưa được nhận; lựa chọn duyệt nội bộ của chủ dự án đã được ghi riêng, không phải tự phê duyệt mọi schema/policy |

Hai lỗi trong công cụ kiểm ngoài Git đã sửa: parser thuật ngữ ban đầu tính cả tên thương hiệu/thuật ngữ được phép là cấm; launcher bản xem trước ban đầu dùng đường dẫn tương đối cho createRequire. Chúng là lỗi công cụ kiểm, không phải defect sản phẩm; chỉ lượt sau khi sửa được tính cho bảng trên.

JSON/ảnh/script tái chạy được giữ trong thư mục artifact ngoài Git cùng bản xem trước; không nhúng đường dẫn máy hoặc dữ liệu thô vào repo. Bản xem trước là phương tiện duyệt UX, không được deploy thay app hoặc gọi API chưa tồn tại.

## Còn phải chốt trước triển khai

AV-D08: chủ dự án không đồng ý 90 ngày; thời hạn lưu trên app, xóa/xuất/giữ khi bất đồng chưa được chọn. AV-D09: cấp quyền reviewer theo nguyên tắc không tự duyệt, không tự nâng quyền tài khoản. AV-D10: vòng đời hồ sơ khai báo. Cần hoàn tất contract/schema riêng cho từng micro-step, bao gồm hợp đồng không xác định hạn và chấm dứt theo điều khoản, trước code.

Không coi giấy tờ ảnh là chứng thực, không bật dịch vụ có phí và không đóng Privacy Content Gate, RET-* hoặc gate thiết bị.
