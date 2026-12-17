# SAF-AHEAD01 — kết quả kiểm engine cảnh báo mẫu

Ngày17/11/2026, branch `feat/route-safety-lookahead`; commit theo plan: `feat: add route safety lookahead`. Phạm vi theo [contract đã ghi trước code](ROAD_SAFETY_SAMPLE_CONTRACT.md). **TESTED_WITH_FIXTURE**; chưa nghiệm thu cảnh báo đường thật hoặc camera nhận biển.

## Phần đã có

`apps/web/src/services/roadSafety.ts` là engine thuần nhận catalog qua `RoadSafetySource`, tính khoảng cách dọc polyline và kiểm chiều/xe/link/tầng/hiệu lực. Phân biệt giới hạn hiện tại với sắp tới, hết phạm vi hoặc xung đột trả unknown; không suy giới hạn từ tốc độ xe. Vị trí đầu vào phải được matcher bên ngoài gắn với tuyến; engine này không tự map-match GPS. Source mặc định unavailable, mode live từ chối catalog fixture.

`apps/web/road-safety-preview.html` là entry QA riêng, dùng chính engine với catalog tự tạo và sơ đồ tuyến cong; không có HERE/network/camera/GPS/account thật. Banner và tốc độ đều ghi mẫu. Build owner chỉ có index.html, không tự đưa entry QA hoặc catalog mẫu vào chuyến người dùng. Bản owner5173 không được thay bởi bước này.

## Gate cuối

| Lớp kiểm | Kết quả và giới hạn |
|---|---|
| Root `npm run lint` | Exit0; có hai warning Fast Refresh mới trong entry QA, hai warning cũ ở button/AuthContext; không gọi là sạch warning |
| Root `npm run test` | Web370/370, backend357/357; 31 ca roadSafety mới nằm trong370, không cộng lặp |
| Root `npm run build` | Exit0; còn cảnh báo bundle lớn. Không có road-safety-preview.html trong production dist mặc định |
| Unit engine31/31 | Biên1001/1000/0m, start-inside, polyline cong, từng biển, qua biển; xe/chiều/link/tầng, freshness/accuracy/confidence/heading; catalog/route/expiry/invalid; current/upcoming/end/conflict; không mutate và live từ chối fixture |
| Chrome12/12 cuối | Mốc tiếp cận, biển sát nhau, đổi xe, các tình huống thiếu tin cậy, slider/bàn phím và reflow;0skip/0retry/0flaky |
| Chrome trên artifact đã build | Cùng12ca chạy lại ở5198 dưới CSP connect-src none:12/12, không phải12ca mới |
| Computer Use native | Quan sát1200/1001m chưa báo;1000m báo40 nhưng current vẫn60; ba biển780/840/900m riêng; qua40 đổi current40 và upcoming30 còn119m; khác chiều/tầng không đưa biển như chắc chắn; car hiện biển dành riêng ô tô. Không kiểm chuyển động thật hoặc loa cảnh báo |

Một unit ban đầu chọn vị trí1000m rồi kỳ vọng xe đang ở cạnh hướng đông, nhưng vị trí đó vẫn ở cạnh đầu hướng bắc. Đã sửa dữ liệu kiểm sang800m trước gate31/31; không ghi lượt30/31 là đạt. Native phát hiện layout kéo giãn khiến card xuống dưới khung và caption unknown vẫn ghi đang áp dụng; đã sửa, quan sát lại caption “Chưa có dữ liệu” và kiểm12ca lại sau thay đổi cuối. Cửa sổ bị che/thiếu screenshot geometry được đọc lại trước thao tác; helper mở cửa sổ không được tính thành test sản phẩm.

## Bằng chứng và dữ liệu

Evidence ngoài Git: `C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/road-safety-lookahead-20261117/`: root-*-final.log, browser-final.json, compiled.json và preview-build.json. Preview build không nhúng private key; server chỉ loopback, GET/HEAD, không cho kết nối ngoài. Link review trong phiên local: http://127.0.0.1:5198/road-safety-preview.html .

Fingerprint21bảng/2key files owner vẫn khớp baseline audit. HERE ledger giữ931/1000, navigation22/50, map909/950; không nâng/reset cap, không thêm dịch vụ hoặc request HERE từ preview. Không lưu ảnh mặt, dữ liệu hồ sơ, tọa độ hay mật khẩu owner vào evidence. Không sửa checkout D:, không merge/push hoặc deploy production.

## Phần chưa đạt

- Chưa có catalog pilot khảo sát/nguồn đủ quyền; `verified` là loại dữ liệu trong contract, không phải bằng chứng đã được duyệt.
- Chưa nối adapter thật, matcher/LiveMap, voice cảnh báo hoặc công tắc cảnh báo vào chuyến5173. Không nhận diện biển bằng camera.
- Hiệu lực theo khu vực, biển phụ/giờ/làn, nhánh/cầu và di chuyển điện thoại chưa nghiệm thu. Phạm vi speed trong mẫu do fixture khai báo rõ điểm đầu/cuối, không suy quy tắc pháp lý ngoài đường.
- Lỗi mini che biểu mẫu và8lỗi regression của [QA-SAF02](ROAD_SAFETY_RECHECK_20261116.md) chưa được sửa bởi bước này. Không dùng12ca preview để gọi toàn9mục đã đạt.
