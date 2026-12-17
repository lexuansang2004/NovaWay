# NAV-POI01 — xác minh tìm địa điểm (15/11/2026)

Theo yêu cầu hoàn tất kiểm thử chỉ đường, đã kiểm bằng Computer Use trên tài khoản chủ đăng nhập sẵn. Không tự thao tác xác thực, không giả GPS hoặc đọc/export hồ sơ. Yêu cầu trước code ở [spec](HERE_DESTINATION_SEARCH_REFINEMENT.md).

## Lỗi tìm thấy trên dữ liệu thật

Geocode tên trường trả locality không liên quan. Đã không chọn locality đó. Khi dùng địa chỉ cụ thể của trường, geocode đúng; HERE thật trả tuyến xe máy4,1km/10phút/43 bước. Bấm Bắt đầu mở toàn màn hình và watch local; GPS68m giữ chờ vì chưa đạt50m. Fingerprint21 bảng và2 keys giữ nguyên. Đây là chứng minh budget và route theo địa chỉ đã hoạt động, chưa phải PASS tìm tên địa điểm hoặc chạy ngoài đường.

## Sửa và bằng chứng tự động

- Discover có context vị trí hợp lệ làm lookup tên/địa chỉ; geocode địa chỉ khi không có context. Không tự retry hoặc gọi cả hai dịch vụ. Results có địa chỉ phân biệt, ưu tiên entrance hợp lệ, bỏ country sai/duplicate/invalid và score geocode thấp hoặc sai kiểu.
- Optionalat được kiểm HTTP nested/finite/range/null/extra; vẫn JWT/trip/vehicle authority trước và sau provider. Context5phút/5km chỉ xếp hạng, không thay các gate route150m/30s hoặc tiến bước50m/15s. Không thay schema hoặc lưu search/location.
- Discover được đọc trong subscription Base Plan đang dùng:0–5.000 tháng USD0. Dùng cùng gateway total1000/map950/nav50, giữ các counter; không đổi gói/thanh toán, cloud TTS/traffic/time-aware. Usage quan sát trước đó0USD có trễ2 ngày, không phải bảo đảm hóa đơn cuối của toàn account.
- Chrome liên quan52/52 PASS,retries0,skipped0,flaky0: context/không context, một click/không autosubmit, cap/voice/localGPS, route/PiP/reflow/spinner và map. Không cộng160 của gate trước. Ba test adapter và một testHTTP mới; unit web phân biệt context với GPS đủ chỉ dẫn. Root gates cuối ghi sau khi hoàn tất.
- Lint ban đầu báo unused mock parameter và unsafe-finally trong test; đã đổi sang MockedFunction fetch và kiểm absolute tmp path trước khối cleanup. Không bỏ guard dọn test, không suppress assertion; Chrome52 vẫn đạt vì chỉ sửa test backend. Khi rà cuối đã bổ sung case score sai kiểu, không coi chuỗi số là score tin cậy.

## Runtime và nghiệm thu Chrome thực

Web đã nạp asset `index-D0P1OCqJ.js`, SHA256 `69045076e727686d2e26eb7fe335768da18690f24fe2afe02ffd9a498d9309fe`, không có key thật trong client. API/gateway restart đúng PID/port/script có marker/DPAPI và giữ ledger v2. Native spinner ở cả mũi tên và dialog đã nhìn thấy chờ→xong từ Windows thực, không tiêm mẫu giả vào owner.

Computer Use đã nhiều lần tự chặn Reload do không đủ URL-confidence; không vượt chặn hoặc chuyển công cụ để tránh guard. Sau khi bản sửa đã deploy, chủ dự án tự tải lại tab và báo map đã hiện; agent tiếp tục trên UI ổn định, không tự đăng nhập.

Native POI bản mới đã PASS có phạm vi: cùng chuỗi tên trường trước đó nay trả4 kết quả phù hợp. Đợt đầu tên trùng chưa hiện địa chỉ đầy đủ vì nhánh tránh lặp title đã bỏ phần address; sửa backend giữ addressLabel khi có sẵn title, bổ sung regression nhãn có sẵn tên và chạy lại toàn root. Lần kiểm cuối hiển thị rõ cơ sở Gò Vấp và Tân Phú, không tự chọn. Chọn cơ sở Gò Vấp, lấy vị trí mới thật và tính tuyến:2 tuyến scooter4,1km/10phút và4,3km/11phút. Đổi sang tuyến2 rồi về tuyến1 cập nhật summary, không thêm API. Mở danh sách thật đếm38 bước của tuyến1. Luồng start mở toàn màn hình, tự watch local, GPS68–69m giữ chờ; không dùng mẫu sai số này để giả tiến bước/voice hướng rẽ. Thử giọng local được nhận và hoàn tất; preference owner giữ bật như trước. Đóng modal trả lại full map/tuyến, không end trip hoặc đổi giấy tờ.

Root cuối sau sửa nhãn/score: lint/test/build exit0, web325/backend335 (46 suites); Chrome52/52 liên quan trước đó không đổi UI sau gate (sửa cuối chỉ backend/fixture). Không cộng các suite con hoặc160 của MAP-LOC02. Native hiện tại dùng2Discover+1routes mới, NAV7→10/50,còn40; tổng535/1000,map525/950 tại snapshot cuối. Không nâng/reset ngân sách sau NAV-BUD02, không gọi dịch vụ trả phí/traffic/time-aware, không lưu rawresponse/query/origin.

Fingerprint21 bảng và2 key files sau native khớp baseline. API cuối đã restart để nạp sửa score/label; gateway dùng cùng ledger v2/key. HTTP health ok, bundle mới giữ server key bên ngoài client. Bản chạy được để mở cho chủ dự án. PASS là tìm tên/chọn đúng địa chỉ/tuyến/alternatives/start/voice API trên desktop. Chạy đường/GPS tốc độ thật/terrain/đánh giá phát âm bằng tai vẫn NOT_RUN; car mới kiểm unit/adapter và public probe ở NAV-W01, không claim native owner car vì tài khoản hiện chỉ có xe máy.

Evidence local: `C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/here-place-search-20261115`; không đưa key/JWT/account IDs/private origin/query/route response vào Git. Checkout D: không sửa, chưa push/PR/merge.

Nguồn kỹ thuật: [HERE Discover API](https://docs.here.com/geocoding-and-search/reference/get_discover), [Discover guide](https://docs.here.com/geocoding-and-search/docs/discover), [subscription](https://listings.here.com/account/subscriptions). Các số liệu UI/API, budget và fingerprint là kiểm local riêng, không suy từ nguồn web.
