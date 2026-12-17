# ROAD-CAM02 — Ảnh xe và nhận diện thử trong chuyến Web

Chủ dự án yêu cầu ngày 02/12/2026. Dùng ảnh Yamaha đã cung cấp cho đúng xe thuộc tài khoản local của chủ dự án. Giữ bố cục camera với bản đồ hiện tại. Kiểm tra trên laptop trước khi dùng iPhone.

- RP-01. Ảnh sản phẩm do chủ dự án cung cấp được chuẩn hóa ngoài Git, dùng đúng cặp mã tài khoản và mã xe sở hữu. API local GET /vehicles/{id}/journey-photo chỉ trả ảnh và tên xe khi cặp mã khớp JWT và dữ liệu sở hữu. Trả ảnh null khi chưa cấu hình hoặc không khớp. Không sửa schema hay ảnh các xe khác. Chưa mở chức năng tải ảnh tùy ý.
- RP-02. Chuyến đi yêu cầu ảnh theo mã xe của chuyến, không theo trạng thái xe đang hoạt động trong hồ sơ. Khi camera hoạt động, bản ban đầu hiển thị sơ đồ quét với ảnh xe ở giữa phía dưới và tốc độ phía trên. Khi chưa có ảnh, dùng dấu xe trung tính. Khi camera tắt hoặc yêu cầu quyền, ẩn sơ đồ. Nút Video chuyển sang hình camera trực tiếp và Sơ đồ chuyển lại trên cùng luồng. Người dùng chọn webcam khi bản local bật chế độ kiểm thử. Ngoài chế độ đó, camera sau giữ hành vi trước.
- RP-03. Ở bản ban đầu, sau khi chủ động bật Quét thử, camera cấp mẫu tối đa 2 Hz cho adapter MediaPipe Object Detector và mô hình EfficientDet-Lite0 local. Sơ đồ đặt biểu tượng và tên các đối tượng phía trước xe theo tọa độ tương đối trong ảnh. Hai đường phối cảnh chỉ định hướng bố cục, không biểu diễn làn đường nhận diện hoặc khoảng cách. Chế độ Video vẽ hộp theo đúng phần video có hình. Nhóm hiển thị gồm người, xe đạp, xe máy, ô tô, xe buýt, xe tải, chó và mèo. Ẩn kết quả cũ, dừng xử lý khi tắt camera, rời chuyến, chuyển nền hoặc kết thúc chuyến. Không lưu và không gửi khung hình. Tốc độ và phép thử mốc QR dùng luồng hiện có. Mở hiệu chuẩn sẽ chuyển sang Video để nhìn thấy mốc.
- RP-04. Quét địa hình cần bộ dữ liệu video đường có nhãn ổ gà, gờ giảm tốc, mặt đường hư hỏng và mẫu khó (bóng đổ, phản chiếu, nắp cống). Xác thực riêng trên video tách theo tuyến và điều kiện sáng. Định vị trong ảnh và khoảng cách theo mét là hai bài đo riêng. Thử xác thực với camera gắn cố định, mốc đo độc lập và iPhone 11 Pro trước khi đề xuất cảnh báo. Bản này chỉ hiển thị nhận diện hình ảnh thử nghiệm, không dùng nhận diện cho âm báo hoặc Live Radar. Phép thử khoảng cách mặt phẳng được bổ sung ở RP-07.
- RP-05. Kiểm tra quyền ảnh, layout đã có, tài nguyên mô hình và hộp nhận diện với nguồn thử đã biết. Lặp kiểm tra bằng webcam laptop nếu trình duyệt cấp quyền. Theo dõi riêng kết quả từ webcam và luồng video mẫu. Chạy lint, build, test gốc và Chrome fixture liên quan.

[Nền tảng nhận diện MediaPipe](https://developers.google.com/edge/mediapipe/solutions/vision/object_detector?tab=Web)

## Hướng xe và khoảng cách thử từ vật thể

- RP-06. Ảnh nhìn thẳng từ trên được dẫn xuất từ ảnh Yamaha đã duyệt và chỉ gắn cùng đúng tài khoản, xe. Ảnh hồ sơ cũ được giữ riêng. Đầu xe ở hướng trước camera trên sơ đồ. La bàn Bắc ở trên quay kim hướng xe theo mẫu hướng còn mới. Ưu tiên hướng quang trục của camera nếu trình duyệt có hướng tuyệt đối. Safari dùng la bàn từ với giá giữ thẳng, màn hình dọc và sai số phù hợp. Hướng di chuyển GPS chỉ dùng khi xe đang đi đủ nhanh. Hiển thị nguồn và để trống kim khi thiếu dữ liệu. Không dùng mẫu hướng này cho Radar.
- RP-07. Khoảng cách là phép thử hình học mặt phẳng, bản ban đầu yêu cầu người dùng cố định camera, nhập chiều cao, các kích thước và đánh dấu bốn góc của một hình chữ nhật trên mặt đường phẳng trong Video. Gốc tọa độ trên mặt đất nằm ngay dưới camera. Tâm đáy khung nhận diện được coi là điểm chạm mặt đất. Ước tính khoảng cách thẳng từ camera tới điểm đó và tùy chọn khoảng cách trên mặt đất từ đầu xe với độ lệch người dùng đo. Chỉ hiển thị trong vùng đã hiệu chuẩn, với khung nhận diện nằm trọn trong video. Có thể xóa hiệu chuẩn. Tắt camera, đổi chuyến, đổi zoom, độ phân giải hay tư thế nghiêng/xoay dọc-ngang làm mất hiệu lực. Không tự điền khoảng cách nếu thiếu mốc hoặc ngoài vùng. Không kết nối kết quả này vào cảnh báo hay phanh.
- Nghiệm thu RP-06/07. Kiểm tra hướng mất/cũ, chuẩn hóa hướng và lựa chọn nguồn. Dựng bốn mốc trong video mẫu, kiểm tra kết quả có sai khác từ hai gốc đo và ẩn ở ngoài vùng; đổi tư thế hoặc nguồn camera phải hiệu chuẩn lại. Camera gắn thật và sai số thực địa cần kiểm chứng riêng.

[Định hướng thiết bị W3C](https://www.w3.org/TR/orientation-event/) · [La bàn WebKit](https://developer.apple.com/documentation/webkitjs/deviceorientationevent/1804777-webkitcompassheading) · [Hiệu chuẩn camera OpenCV](https://docs.opencv.org/4.x/d9/d0c/group__calib3d.html)


## Quét tự động trên iPhone

- RP-08. Bản thử có quét nhận diện tự khởi động sau khi camera sau mở thành công và ưu tiên Video. Người dùng có thể tạm dừng nhận diện hoặc xem lại Sơ đồ trong cùng luồng. Màn hình dọc dành thêm chỗ cho video, lấp vùng trống bằng phần hình camera thực và khớp lớp phủ theo cùng phép cắt ảnh. Bản đồ vẫn hoạt động. Camera và phân tích dừng khi chuyển nền, rời hoặc kết thúc chuyến.
- RP-09. EfficientDet-Lite0 thêm ghế, ghế dài, chậu cây, ba lô, vali và cột cứu hỏa theo danh mục của mô hình. Phân nhóm người, phương tiện, động vật và đồ vật. Ưu tiên vị trí gần trung tâm khung hình rồi mới đến số đo hợp lệ hoặc thứ tự từ gần đến xa tương đối trong ảnh. Chỉ ghim tối đa ba mục và báo số mục còn lại; các vị trí trong ảnh là thông tin thử nghiệm. Ổ gà, tường, cây lớn và vật thể ngoài danh mục cần mô hình riêng. Đánh giá D40 trên RDD2022 và video tại chỗ, xây bộ kiểm thử tường/cây/vật lạ dựa vào vùng mặt đường, không gán kết quả giả cho lớp thiếu mô hình.
- RP-10. Thay biểu mẫu đo trên màn hình chuyến bằng cấu hình đo do người phụ trách kiểm chứng trước. API chỉ cấp cấu hình cho đúng xe của chính tài khoản đang chạy chuyến. Cấu hình ghép xe với camera, góc màn hình, góc gá, tiêu cự/zoom và hình học mặt đất. Mã camera băm được so khớp trên máy, không gửi ngược từ camera lên API. Giữ công thức RP-07 và tự gắn khoảng cách khi đủ cấu hình và cảm biến. Chưa có cấu hình, lắp sai tư thế, đổi ống kính/zoom hoặc không xác minh được góc gá thì bỏ số đo. Thông tin tên xe không xác định được độ cao hoặc hướng gá thực tế. Bản thử chỉ hiển thị số đo trong vùng hiệu chuẩn đã xác nhận.
- Nghiệm thu RP-08…10. Kiểm tra luồng tự chạy với nguồn hình thử; bố cục dọc và khớp phủ với video dọc; giới hạn vật thể; nhận diện vật mẫu; hồ sơ đúng chủ và che số đo khi sai camera/tư thế/hồ sơ. Ghi riêng kết quả Web và iPhone thật.

[Google MediaPipe Object Detector](https://developers.google.com/edge/mediapipe/solutions/vision/object_detector) · [Danh mục Road Damage Detector](https://github.com/sekilab/RoadDamageDetector)


## Biển báo ưu tiên

- RP-11. Camera thêm hai lớp có thật trong EfficientDet-Lite0 là biển STOP và đèn giao thông. Dành thứ tự đầu trong danh sách giới hạn, ghi nguồn Camera khi trình bày và không dùng điểm đáy khung để đo biển hoặc đèn trên cao. Không đọc màu đèn, chỉ số giới hạn hay loại biển còn thiếu từ hai lớp này. Camera không tự cập nhật giới hạn tốc độ, phát lời cảnh báo hoặc thay dữ liệu nguồn đã duyệt.
- Biển báo từ xa dùng dữ liệu HERE Map Attributes v8 lớp TRAFFIC_SIGN_FC1…5, hoặc Route Matching v8 yêu cầu thuộc tính đó. Dùng Routing v8 trả segmentRef để nối vào đúng đoạn, đúng chiều và tiến độ GPS. Tách giới hạn tối đa maxSpeed khỏi sự kiện có biển vật lý. Adapter chỉ cấp catalog sau khi xác nhận quyền, chi phí và thử độ phủ có biển thực ở Việt Nam. Dùng giao diện RoadSafetySource và khoảng cách dọc tuyến hiện có, không ghép biển vào dựa vào điểm gần nhất hay bật truy vấn mới theo từng khung GPS. Dành một vị trí cho biển sắp tới, giữ nguồn và độ mới riêng với nhận diện camera.
- Nhận diện nhiều biển Việt Nam cần dữ liệu camera nhãn mã QCVN, điều kiện xe/biển phụ và kiểm chứng phân loại số tốc độ. Tường, cây, vật lạ thuộc nhánh phân vùng/vật cản trong vùng di chuyển; ổ gà dùng bộ nhận diện hư hỏng mặt đường và dữ liệu kiểm chứng riêng.

[HERE Map Attributes v8](https://docs.here.com/map-attributes/docs/maps-and-layers) · [HERE Route Matching v8](https://docs.here.com/routing/docs/road-link-attributes) · [HERE Routing v8 spans](https://docs.here.com/routing/docs/routing-v8-span)


### Cấu hình đo của xe đã đăng ký

Hồ sơ phải dựa trên xe, giá gắn và camera đã đo trong khu vực thử, với bốn góc đúng thứ tự gần trái, gần phải, xa phải, xa trái. Ghi chiều cao camera và độ lệch dọc từ điểm dưới camera tới đầu xe, không dùng chiều dài toàn xe thay cho độ lệch. Mã camera là SHA‑256 của chuỗi tiền tố `novaway:mount:v1:` ghép với `deviceId` mà phiên nguồn video Safari trả về trên đúng HTTPS origin. Dùng `null` cho zoom nếu browser không công bố và chỉ chứng nhận cấu hình có camera cố định. Góc màn hình được chuẩn hóa về 0…359. Hồ sơ theo kiểu `JourneyRangeProfile` trong shared-types.

Người phụ trách dùng `node scripts/local-owner/set-journey-range.cjs <private-runtime> <surveyed-profile.json> <owner-email> <exact-vehicle-model>` sau khi build backend. Công cụ kiểm đúng hồ sơ phương tiện hiện có và chạy bên ngoài thao tác của người lái. Khởi động lại API local để áp dụng. Không gắn cấu hình của nguồn mẫu cho iPhone thật.

