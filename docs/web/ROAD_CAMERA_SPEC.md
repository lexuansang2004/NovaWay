# ROAD-CAM01 — Camera hướng ra đường trong chuyến Web

Chủ dự án yêu cầu camera trước đường, tốc độ và khoảng cách đồng thời (01/12/2026). Phạm vi là Web NovaWay đang dùng trên iPhone, giữ các thay đổi GPS/HERE hiện có. Đây là phép thử có kiểm soát bằng camera sau và mốc QR in. Các điểm cảnh báo địa hình, nguồn Radar và thuật toán dự báo va chạm không dùng số đo này.

| ID | Nghiệm thu |
|---|---|
| RC-01 | Panel camera nằm trong màn hình đầy đủ của chuyến đang hoạt động. Camera sau yêu cầu quyền khi người dùng bấm bật, HTTPS/localhost, video không bật mic. Tắt camera, chuyển nền, mất stream, rời trang, kết thúc/đổi chuyến đều tắt track và xóa mẫu tạm. Không gửi hoặc lưu ảnh. |
| RC-02 | Tốc độ dùng mẫu vị trí hiện có của thiết bị trong đúng chuyến. Giữ phân biệt tốc độ thiết bị và tốc độ ước tính từ vị trí. Mẫu cũ hơn 15 giây, lỗi timestamp, hoặc chưa có speed hợp lệ hiển thị dấu gạch. Không khởi động thêm GPS watch và không tự bật chia sẻ. |
| RC-03 | Mốc đo có mã QR riêng. Người dùng giữ camera ở mức zoom cố định và hiệu chuẩn cùng một tấm mốc ở khoảng cách đã đo từ camera. Sau hiệu chuẩn, chỉ ước tính khoảng cách trục quang học bằng tỷ lệ cạnh ảnh khi mốc có cùng mã, đủ lớn, gần trung tâm, gần vuông và cùng profile camera. Giới hạn thử 0,5–5 m. Mất mốc/khung mới, đổi độ phân giải hay chọn mức zoom khác làm số đo hết hiệu lực. Mốc phải nguyên kích thước và hướng gần vuông góc, chỉ dùng trong khu vực thử khi xe đỗ. |
| RC-04 | Trình bày đồng thời video, km/h và khoảng cách ước tính tới mốc. Trường hợp thiếu hiệu chuẩn, ngoài phạm vi, từ chối camera hoặc GPS thiếu dữ liệu hiển thị rõ. Không sinh âm báo, không kết luận khoảng cách tới vật bất kỳ hay thời gian va chạm. Không đổi API/WS, dữ liệu lưu, app Flutter, Radar hoặc HERE. |
| RC-05 | Unit test hình học, độ mới và ràng buộc nguồn. Chrome fixture dùng khung QR thật được vẽ lên stream tổng hợp và dữ liệu GPS giả để kiểm tra giao diện, vòng đời và phép tính. Đo với thước và camera iPhone là kiểm chứng thực địa riêng. |

Khoảng cách dùng mô hình chiếu phối cảnh, công thức d = d_ref × s_ref / s. s là độ dài cạnh trung bình của bốn cạnh QR trên ảnh. Quy tắc kích thước, độ vuông và vùng trung tâm là điều kiện loại bỏ thô dùng cho phép thử, phụ thuộc ánh sáng, phối cảnh, độ nét và ống kính. Chỉ hiển thị một số thập phân với nhãn ước tính thử nghiệm. Không dùng phép thử làm nguồn cảnh báo an toàn.

Nguồn tham khảo [Media Capture and Streams](https://www.w3.org/TR/mediacapture-streams/) và [jsQR](https://github.com/cozmo/jsQR).

## Bố cục camera và bản đồ trong chuyến

Theo hai bản phác thảo của chủ dự án ngày 01/12/2026, panel camera và bản đồ xuất hiện cùng lúc trong chuyến đầy đủ. Với viewport từ 960 px và ngang, camera chiếm khoảng một phần ba bên trái, bản đồ chiếm hai phần ba bên phải. Với điện thoại và các viewport còn lại, camera nằm trên và bản đồ dùng phần cao còn lại. Hướng dọc dành phần lớn chiều cao cho bản đồ. Màn hình ngang thấp giảm chiều cao camera, giữ thao tác bản đồ và nút kết thúc trong vùng dưới.

Camera tắt ban đầu, điều khiển camera và hiệu chuẩn QR ở ngay panel. Không mở hộp thoại riêng cho camera. Bản đồ chỉ dùng một canvas, tiếp tục cập nhật GPS và giữ điều khiển thu phóng/điểm đến khi camera đang hoạt động hoặc khi thay đổi kích thước màn hình. Thu nhỏ/PiP vẫn là bản đồ và giải phóng camera. Ngay khi gửi yêu cầu kết thúc, camera tắt và bỏ hiệu chuẩn. Phép đo và các giới hạn RC-02…04 tiếp tục áp dụng. HUD tốc độ ưu tiên GPS thiết bị và giữ nguồn tốc độ phương tiện đã có khi kết nối đang hoạt động và mẫu còn mới.

Kiểm thử thêm chế độ ngang màn ô tô, dọc điện thoại, ngang thấp và thay đổi kích thước khi đang phát video. Kiểm tra không đè vùng bản đồ, có thể dùng thu phóng và xác nhận kết thúc khi video đang chạy.

## Kết quả hộp thoại trước khi tích hợp bố cục

Build, lint và test ở root qua. Unit test Web 1.729/1.729, Backend 357/357. Chrome fixture 18/18 gồm 5 ca camera và 13 ca hồi quy GPS/định tuyến. Ở 390 × 720 px, dữ liệu kiểm thử hiển thị 7,2 km/h cùng khoảng cách tới QR ước tính đổi từ 1 m lên 2 m. Camera dừng khi đóng, chuyển nền hoặc rời màn hình chuyến. Stream về trễ sau khi đóng bị tắt. Camera và thước đo trên iPhone thật chưa được kiểm thử.

## Kết quả kiểm thử bố cục trong chuyến

Hồi quy tích hợp Chrome fixture đạt 51/51. Lượt kiểm tra cuối sau chỉnh vị trí Chi tiết bản đồ đạt thêm 16/16 ca camera và thẻ chỉ đường. Ảnh ở 390 × 720 và 1280 × 720 cho thấy vùng camera và bản đồ trong cùng màn hình. Ca đổi từ 1280 × 720 sang 844 × 390 giữ đúng canvas và track camera. Có thể thu phóng, chọn tuyến và xác nhận kết thúc trong khi camera đang hoạt động. Lượt đầu phát hiện thẻ chỉ đường đè nút kết thúc ở 740 × 360. Bố cục thẻ thu gọn ở chiều cao thấp đã qua hồi quy. Nút Chi tiết bản đồ nằm ngoài vùng chỉ đường và mở được ở bốn viewport thử.

Build, lint và test ở root đều exit 0. Web 1.729/1.729, Backend 357/357. Camera và GPS trong các ca Chrome dùng dữ liệu kiểm thử. Màn hình gắn xe và iPhone thật chưa được kiểm tra ở lượt này.
