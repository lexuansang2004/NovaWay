# NAV-LOC01 — xác minh 15/11/2026

Phạm vi: [spec](REUSE_JOURNEY_LOCATION.md), branch `fix/reuse-journey-device-location`, base `0c9a03a`. Bản sửa đã nạp local; chưa push/merge hoặc nghiệm thu di chuyển ngoài đường.

## Kết quả

- Root `npm run lint`, `npm run test`, `npm run build`: exit0. Web325/325, backend335/335 (46 suites). Hai cảnh báo Fast Refresh cũ và cảnh báo kích thước bundle còn nguyên.
- Chrome fixture cuối62/62, retries0: destination-navigation, device-location-loading, immersive-map, live-map-responsive và10 ca mới reuse-journey-location. Mẫu mới không thêm lookup; mẫu cũ tự lấy một lượt rồi gửi route một lần; dùng chung lookup đang chạy; watch mới hoàn tất chờ; accuracy500m bị chặn/retry5m thành công; timeout/denied không gửi HERE; close/change/hide bỏ kết quả muộn; reduced motion không quay spinner.
- Lượt đầu60/62: test clock cần chờ lookup thật được tạo trước khi tua tới deadline; test watch cần đóng bảng thông tin đang che nút mở chỉ đường. Chỉ sửa thao tác kiểm thử, không hạ assertion/gate. Lượt trung gian9/10 chạy trước khi bản sửa test watch được nạp; lượt cuối62/62 gồm hai ca này đạt. Không cộng chồng số suite.
- Native Computer Use trên Chrome đã mở của chủ dự án, sau chủ dự án tự reload: bản đồ có vị trí thật ±70m. Search địa chỉ công cộng trả kết quả đúng; khi chọn điểm, mẫu đã cũ và nút Tính tuyến vẫn bật. Bấm đúng một lần: hiện Đang cập nhật vị trí, tự lấy GPS ±73m rồi trả HERE tuyến xe máy4,1km/10phút. Không bấm nút lấy vị trí riêng, không fake GPS hoặc bắt đầu/kết thúc chuyến mới. Không chạy xe thật; gate tiến bước50m/15s được giữ.
- Fingerprint21 bảng chủ dự án và2 key files trước/sau khớp, gồm hồ sơ, mẫu nhận diện, chuyến đi, hợp đồng/chữ ký, GPS. Không camera hoặc dữ liệu cá nhân thô trong evidence.

## Runtime và phí

Asset `/assets/index-DbOc6kd3.js`, SHA256 `1a30d2dc8a95c5ee2abc8418d016b3555ad6dd70010f9a64b7d8023f536a0f20`; API3019/web5173 giữ hoạt động, không restart API/DB. Key HERE không nằm trong JS. Native dùng2 lượt NAV (search+route), NAV12→14/50; không reset/nâng cap1000/map950/nav50 hoặc sửa billing. Số tổng trước native786/1000; số cuối và lane được ghi trong evidence. Tier miễn phí đã đối chiếu ở NAV-POI01 cùng ngày; không coi ledger local là hóa đơn HERE thời gian thực.

Evidence local: `C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/reuse-journey-location-20261115/` có browser.json, intermediate-browser.json, deployment.json, native-result.json, final-budget.json, integrity-all-result.json. Không lưu tọa độ chủ dự án, ảnh khuôn mặt hoặc token trong báo cáo. Bằng chứng UI native là quan sát màn hình qua sky; không tuyên bố nghe bằng tai hay xác minh chạy đường.
