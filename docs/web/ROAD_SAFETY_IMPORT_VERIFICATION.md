# SAF-DATA03 — kết quả nhập ứng viên và replay

17/11/2026. Branch `feat/road-safety-source-import`, commit `feat: import road safety source candidates`. Scope theo [contract trước code](ROAD_SAFETY_IMPORT_CONTRACT.md). **Bộ nhập/QA TESTED_WITH_FIXTURE; chưa có snapshot thật hoặc catalog được duyệt cho chuyến đi.**

## Kết quả cuối

| Gate | Kết quả |
|---|---|
| Root lint | Exit0; hai warning Fast Refresh cũ ở button/AuthContext, không có warning mới trong importer/QA |
| Root unit | Web396/396, backend357/357; trong396 có26 ca import mới và31 ca engine của bước trước, không cộng lặp |
| Root build | Exit0; còn cảnh báo bundle lớn. Production index.html không đưa QA entry vào navigation owner |
| Chrome artifact cuối | 18/18,0skip/0retry/0flaky:12 ca tiếp cận cũ và6ca replay/source. Snapshot hợp lệ ở test là dữ liệu tổng hợp có hash, không phải OSM pilot tải thành công |
| Native Chrome | Quan sát1001m ngoài vùng → chạy50km/h →888m rồi tạm dừng806m giữ nguyên; reset1200m; chạy qua cụm biển tới current30 sau biển30; mốc-1m current40/upcoming30 còn119m, công trường59m; mốc780 có780/840/900m riêng; tab nguồn báo thiếu snapshot và thử lại vẫn lỗi, quay lại mẫu giữ trạng thái |
| Integrity/fee |21bảng owner/2key files khớp baseline; ledger931/1000,NAV22/50,map909/950; không thay/reset cap hoặc bật dịch vụ trả phí |

Native trước lần build cuối đã kiểm UI replay/source503. Sau quan sát có sửa semantics metadata OSM và thêm deadline local10giây; root và18Chrome cuối kiểm bản đã build lại. Không nhận đã kiểm native một response treo10giây hoặc snapshot thật tải được. Một ảnh capture bị cửa sổ khác che không được dùng làm bằng chứng; đã đưa đúng Chrome ra trước, kiểm lại URL/screenshot rồi mới thao tác. Lượt trước Computer Use dừng tại navigation URL-confidence; lượt tiếp theo user yêu cầu tiếp tục và công cụ đọc được đúng trang5198 nên đã kiểm được bằng UI, không vượt chặn trong lượt bị dừng.

## Các lỗi tìm được và đã sửa

- Lượt đầu15/17: catch-all của test đăng ký sau đã nuốt route snapshot riêng, request không đến stub; sửa `fallback()` cho request local và giữ block mọi host ngoài. Assertion đếm live không chấp nhận khoảng trắng DOM cũng được sửa. Chạy lại17/17; sau bổ sung deadline chạy18/18. Không xóa assertion source hash/unknown/no-live để đạt.
- Timestamp sửa đối tượng OSM không phải ngày khảo sát biển. Importer OSM giữ observedAt=null, kể cả metadata có timestamp cũ hoặc mới; Mapillary last_seen_at chỉ là quan sát nguồn. Thêm kiểm ID OSM hợp lệ và thực sự đưa candidate batch vào engine để xác nhận bị từ chối.
- Snapshot local treo không được chờ vô hạn: deadline10giây, abort khi rời tab, lỗi rõ và thử lại có chủ đích. Chrome kiểm loading rồi timeout; không tự poll/retry.

## Thử lấy nguồn thật và phương án thay thế

Không dùng GPS/tọa độ owner. Bbox nghiên cứu công cộng Gò Vấp10.815–10.860,106.650–106.700. Cùng truy vấn có timeout25giây/maxsize5MiB/response cap10MiB. Các thử nghiệm diễn ra tuần tự, không chạy song song trên provider:

1. Node fetch POST tới overpass-api.de: hết deadline35giây.
2. Sau đối chiếu danh sách public instances của OSM, thử một lần máy chủ overpass.private.coffee bằng cùng truy vấn: hết deadline35giây.
3. Thử transport Invoke-WebRequest tới máy chủ chính: hết deadline35giây.
4. Công cụ web đọc GET cùng truy vấn: trả URL không truy cập được qua công cụ.

Không có response dataset hợp lệ, vì vậy không có osm-pilot.json/source-manifest.json thật và không có số đếm coverage. Đây là kết quả đường kết nối trong phiên, không đủ để kết luận OSM không có biển hoặc tất cả máy chủ đang hỏng. Không tiếp tục gửi lặp, không dùng token demo hay chuyển sang dịch vụ có phí.

Phương án đã làm: browser chỉ đọc snapshot cục bộ cùng origin và xác nhận SHA-256 trước import; snapshot có thể được thu bằng một đường kết nối hợp lệ ở bước sau. Thiếu/khác hash/partial response → không nhập; candidate luôn khác catalog verified, không có nút duyệt giả. Mapillary GeoJSON parser đã kiểm bằng fixture; chưa đăng ký token, đọc ảnh hoặc xác nhận quyền phân phối. Phần cảnh báo thực tế vẫn chờ nguồn khảo sát/đối chứng, matching và tích hợp HUD/voice.

## Artifact và phần còn mở

Evidence local: `C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/road-safety-import-20261117/`: root-*-final.log, browser.log lịch sử15/17, browser-final.log17/17, browser-17.json, browser-18-final.log/browser.json18/18, fetch-error.json/fetch-alternative-error.json/fetch-transport-result.json, preview-build-final.log và preview-build.json. Không lưu ảnh/camera/PII owner vào bộ evidence này.

Preview cuối được build riêng và nạp loopback tại http://127.0.0.1:5198/road-safety-preview.html . Server chỉ GET/HEAD, kiểm host/origin/path, CSP chỉ same-origin; không API/HERE/real account. Bản owner5173 giữ nguyên, không deploy dataset mẫu vào chuyến thật hoặc ghi DB. Checkout D: không thay, không merge/push.

Lỗi mini che biểu mẫu và regression analytics cũ vẫn mở. Nhận diện camera, làn/cầu, cộng đồng, hiệu lực khu vực và kiểm GPS điện thoại ngoài trời chưa được nghiệm thu bởi bước này. Xem [checklist chung](ROAD_SAFETY_IMPLEMENTATION_CHECKLIST.md).
