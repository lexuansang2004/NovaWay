# ENV-WEB02 — build local có kiểm tra bootstrap

Ngày 16/11/2026. Chủ dự án báo `/login` chỉ có màn hình đen, yêu cầu sửa và thao tác kiểm như người dùng. Đây là prerequisite của QA-LANG01, chưa chuyển sang các nghiệp vụ HUD/cảnh báo khi app chưa mở được.

Diagnostic Chrome trên chính bundle đang phục vụ tại5173: `Unsupported HERE endpoint configuration`, root không có phần tử con, không có lỗi tải tài nguyên HTTP. Nguyên nhân: deploy trước của agent truyền VITE_HERE_BASE_URL là URL tuyệt đối; `configuredHereOrigin` cố ý chỉ nhận rỗng/default hoặc đường tương đối `/here`. Lỗi xảy ra khi import TripMap trước khi React mount nên ErrorBoundary chưa hoạt động. Các fixture Vite dùng cấu hình khác đã không bắt lỗi bản build này.

Branch `fix/managed-local-web-build`, commit `fix: validate managed local web builds before use`. Đặc tả trước script:

- `scripts/local-owner/build-web.cjs <absolute owner runtime> [--navigation]` đọc manifest đã validate, không lấy mật khẩu/HERE key/JWT làm VITE env. Cố định API loopback theo manifest, WS là origin API (không gắn namespace hai lần), key placeholder `local-budget-proxy` và HERE_BASE `/here`. Ghi đè các giá trị VITE tương ứng trong môi trường shell để tránh dùng nhầm cấu hình cũ; feature access theo key workspace có sẵn và navigation theo cờ đã được cho phép.
- Build web bằng tool đã cài. Sau build, kiểm bundle không có server key từ ignored env, rồi phục vụ chính thư mục dist bằng HTTP loopback tạm và chạy Chrome profile QA mới. Không dùng cache/profile/tài khoản Chrome chủ dự án. Chặn request ra ngoài origin QA; kiểm `/login` có form/nút, root mount, không có JS/network errors. Không gọi HERE, không đăng nhập thật hoặc sửa dữ liệu trong gate này.
- Ghi kết quả nhỏ gồm hash asset/status vào runtime ngoài Git, không ghi key, log tài khoản hoặc request headers. Chỉ sau kiểm thành công mới cho operator nạp dist vào preview đang chạy; helper không xóa/ghi lại ledger, key, DB hoặc tự restart service. Không nới allowlist configuredHereOrigin để hợp thức hóa cấu hình sai.
- Xác minh trên trang localhost5173 sau nạp bằng Chrome mới, rồi Computer Use xem form thật. Đăng nhập/tuyến thật là lớp kiểm sau, không đánh đồng GET HTML200 với app đã dùng được. Mọi credentials test chỉ trong RAM, không đưa vào repo/evidence hoặc log payload.

Gates: root lint/test/build, `node --check` script, build chuẩn bằng helper + production artifact smoke, diagnostic trước/sau trên5173 và Computer Use. Các lỗi khác trong checklist/audit giữ trạng thái riêng; data/billing/quota không đổi. Trạng thái lúc viết: chưa triển khai helper, các gate mới NOT_RUN.

## Kết quả

Helper đã triển khai và smoke đúng artifact đạt: `/assets/index-DHwLbD0z.js`, SHA256 `042fe45c72a2ac3abf6dbe5cd13c9b35e9c15ae678ce63a42041e916a2bbd875`; login visible, bootstrap errors0, external requests0, server key không nằm trong entry. Bản đã nạp5173 kiểm lại bằng Chrome mới: root có UI, không pageerror/network error. Root lint/test/build exit0, web326/backend357; hai warning Fast Refresh và bundle-size cũ không đổi. Node syntax check đạt. Helper build bằng pnpm static args có cảnh báo deprecation shell trên Windows, chưa ảnh hưởng gate và không có args từ form hoặc secret; không dùng làm bằng chứng bảo mật tổng quát.

Tài khoản thật được chủ dự án cho phép đã đăng nhập thành công trong Chrome QA cô lập bằng biểu mẫu thật, HTTP200. Kiểm mở11route chức năng cùng hai thao tác mở/submit login:13ghi nhận đạt, không pageerror hoặc write bất ngờ. Rasters HERE bị chặn riêng trong lượt đọc route này để không tiêu budget; không coi đó là kiểm bản đồ thật hoặc mọi nút nghiệp vụ đã đạt. Không lưu screenshot/profile/token/password. Fingerprint21bảng/2keys khớp sau lượt này. Computer Use đã đưa cửa sổ kiểm đúng artifact lên trước và thấy form đầy đủ; người dùng sau đó tự reload/đăng nhập tab chính và xác nhận hết đen. Native tab chính mở Dashboard → Chuyến đi, map HERE thật và route UI hoạt động; không còn lỗi bootstrap.

Bước này đạt cho build/bootstrap local. Bản build mới phải tiếp tục dùng helper và artifact smoke, không chỉ GET HTML200. Đang giữ API3019/web5173 chạy cho owner; DB/gói/cap không đổi. Không ghi mật khẩu user đã cung cấp vào repo/evidence.

## Bản HTTPS trên Wi-Fi nội bộ

- Bản điện thoại dùng `VITE_API_BASE_URL=/api`, `VITE_WS_BASE_URL` rỗng, `VITE_HERE_BASE_URL=/here` và `VITE_HERE_API_KEY=local-budget-proxy`. Adapter tự thêm `/v3` vào URL yêu cầu. Proxy nhận `/here/v3/`. Nếu cấu hình build dùng `/here/v3`, module bản đồ dừng trước khi khởi tạo React và trang không hiển thị.
- Build vào thư mục chờ. Mở chính bundle đã build bằng trình duyệt mới ở viewport điện thoại, kiểm nút Đăng nhập và chuyển hướng từ trang cần phiên. Sau khi đạt mới nạp assets và thay `index.html`. Lặp lại kiểm tra từ địa chỉ HTTPS đã ghép nối để phát hiện lỗi chỉ xảy ra ở bản đang phục vụ.
- Ngày 02/12/2026 đã tái hiện lỗi `Unsupported HERE endpoint configuration` ở bản HTTPS đang chạy. Sau khi sửa cấu hình, kiểm tra Chrome ở viewport điện thoại và WebKit với hồ sơ iPhone 11 Pro đều đạt cho `/`, `/login` và chuyển hướng từ `/dashboard` khi chưa đăng nhập. WebKit cũng hiển thị Dashboard và Quyền riêng tư với phiên giả lập. Chưa kiểm tra trên iPhone thật.
