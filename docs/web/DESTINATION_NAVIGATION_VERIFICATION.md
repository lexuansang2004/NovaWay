# NAV-W01 / JRN-MINI01 — kết quả kiểm tra 15/11/2026

Phạm vi là bản chạy desktop local, không phải nghiệm thu toàn NovaWay hoặc chứng nhận dẫn đường thực địa. Yêu cầu/spec được viết trước code ở DESTINATION_NAVIGATION_SPEC.md và PERSISTENT_JOURNEY_MAP.md. Không thay kết nối mock/OSRM của endpoint preview cũ.

## Mã và kiểm tự động — PASS

- Root `npm run lint`, `npm run test`, `npm run build` đều exit0 sau thay đổi cuối. Web312 test/21 file; backend321 test/44 suite. Lint chỉ còn hai cảnh báo Fast Refresh đã có ở AuthContext/button, không có lỗi mới. Build còn cảnh báo kích thước chunk đã có.
- Chrome151/151, retries0, lượt cuối4,8phút trên trình duyệt Chrome thật do Playwright quản lý trong profile thử riêng. Đây là fixture REST/GPS/raster, không phải đo vị trí thực: chọn/tìm điểm, không gọi từng phím, nhiều tuyến, hướng rẽ, thiếu/chất lượng GPS/cũ/đến đích, hủy phản hồi trễ,429/503/422 không retry, giữ canvas/tuyến qua menu/PiP, các gate camera/start/end cũ, viewport320/390/1280, bàn phím, reduced motion, end/logout cleanup.
- Backend kiểm adapter HERE/polyline/mode/thông báo critical/offset sai; quyền trip trước và sau provider; DTO/HTTP/JWT boundary/no-store; defaultoff và productionoff. Gateway kiểm internal auth, allowlist, trần20 NAV và500 tổng, lock, không hoàn lượt khi timeout và giữ số đếm khi khởi động lại. Không gọi cloud trong unit/fixture.
- Giữ log lỗi trước sửa: type annotation của HTTP fixture; selector summary/marker trong fixture; assertion read-only cũ chưa cho GET /navigation/status. Chỉ mở thêm GET authenticated này, không bỏ kiểm no-write. Lỗi thực về clock GPS mới đến trước UI tick được sửa; mẫu kém chất lượng/cũ làm reset chuỗi gần đích/ngoài tuyến. Không suppress lỗi toàn cục.

## HERE thật và Computer Use — PASS trong phạm vi quan sát

1. Portal tài khoản Base Plan: đọc các bậc USD0 của scooter0–5.000, car0–30.000 và geocode0–30.000/tháng. Không coi Quantity0 là số dùng thực, không đổi gói/payment/subscription. Ledger cũ giữ trần500, thêm cap20 cho NAV/search dùng chung tổng; không init/reset. Không request traffic/toll/speed-limit/time-aware, không auto reroute/autosuggest/retry.
2. Probe giới hạn bằng hai điểm khu vực công cộng, qua gateway thật: scooter trả3 tuyến (6/9/7 bước), car2 tuyến (6/9 bước); polyline hợp lệ, đúng mode, traffic_used=false. Chỉ ghi kết quả tổng hợp; không dùng origin riêng của chủ tài khoản trong probe hoặc ghi route response ra đĩa.
3. Computer Use trong tab tài khoản thật đã đăng nhập: mở bản đồ từ Dashboard; tìm một địa chỉ công cộng bằng HERE, chọn kết quả, lấy vị trí mới, tính đúng tuyến xe máy. Hiện một tuyến khoảng4,1km/10phút,43 bước chỉ dẫn. Xác nhận polyline và marker đích trên bản đồ toàn vùng, nút kết thúc ở dưới giữa. Không tạo hoặc kết thúc chuyến mới.
4. Laptop trả sai số khoảng69m. UI cho xem tuyến gần đúng và từ chối bắt đầu chỉ dẫn với giải thích cần GPS mới<=15s/<=50m. Không đổi mẫu thiếu tốc độ thành0 hoặc giả chuyển động để đạt gate.
5. Qua menu Mượn & Thuê, tuyến4,1km và bản đồ giữ lại; thu thành bong bóng rồi mở lại. Mở Document PiP thật, đưa Paint lên trước: bản đồ còn nổi trên Paint và vẫn hiển thị tuyến. Nút Đưa bản đồ về đây trả canvas/tuyến về trang chuyến đi; chuyến vẫn active. Không sửa bản vẽ Paint. Cửa sổ qua ứng dụng khác cần bấm nút mở trước, theo giới hạn user gesture của Chrome.

Lượt Reload đầu đã bị công cụ dừng vì không xác định đủ chắc URL Windows; lúc đó chưa báo native PASS. Sau khi người dùng nhắn tiếp tục, đọc lại đúng tab/URL và kiểm các bước trên, không vượt chặn công cụ. Một số lần đổi cửa sổ cần chụp lại geometry trước click; không tiếp tục dùng tọa độ cũ.

## Bảo toàn và cấu hình

Owner API3019/gateway5173 khởi động lại bằng marker/khóa DPAPI cũ; database không dừng, không migrate. Launcher `start-api.cjs ... --navigation` và `start-web.cjs <owner-runtime> <ready-web> --navigation` mới bật local navigation; bỏ cờ là tắt. HKDF token chỉ giữa API/gateway, key HERE thật ở server. Bundle chỉ có public marker, kiểm không nhúng key thật; bản cũ được backup, assets copy trước/index cuối.

Fingerprint trước/sau21 bảng (hồ sơ, mẫu mã hóa, xe,5 chuyến đã tồn tại, quan hệ/phiên bản/chứng từ/chữ ký/audit và các bảng liên quan) và2 file khóa đều khớp. Không lưu ảnh mặt, tọa độ riêng, hợp đồng hay mật khẩu vào evidence/Git. Nguồn dữ liệu dùng để so chỉ được đọc trong RAM; evidence là digest/count và kết quả boolean.

Ledger trước kích hoạt451/500, sau probe453, sau native468/500; NAV4/20 gồm hai probe, một geocode và một tính tuyến trong app. Còn32 lượt tổng/16 NAV, chặn đến trần; không tự nâng hoặc xóa số đếm để tiếp tục tải bản đồ. Trần local quản lý request qua NovaWay, không thay giới hạn/usage của ứng dụng khác dùng cùng tài khoản HERE.

Evidence ngoài Git: thư mục `destination-navigation-20261115` chứa verified-lint/test/build.log, after-combined-browser.log và combined-results.json, live-provider-result.json, deployment.json, integrity-all-result.json cùng bản backup gateway/dist. Không cộng các lượt chạy lặp vào151 ca cuối. Commit nghiệp vụ theo plan: `feat: add destination navigation`; chưa push/PR/merge, không chạm checkout D:.

## Chưa nghiệm thu

GPS/tốc độ/chỉ dẫn khi di chuyển ngoài đường, độ chính xác thực địa/đến đích/off-route trên thiết bị thật; iPhone/Android, ứng dụng đóng hoặc khóa màn hình; giọng chỉ dẫn liên tục; giao thông trực tiếp/làn đường. Fixture xác minh logic, không thay những phép thử này. Chưa tuyên bố “hoàn toàn không lỗi” hoặc toàn dự án đã hoàn thành.
