# JRN-MINI01 — bản đồ chuyến đi nổi (15/11/2026)

Yêu cầu chủ dự án và ảnh phác thảo: giữ bản đồ của chuyến active khi chuyển menu; có cửa sổ nổi qua ứng dụng khác. Branch `feat/persistent-journey-map`, commit `feat: keep active journey map visible`. Viết trước code.

- Một JourneyWorkspace sống theo phiên đã xác minh, một viewer/publisher và một canvas. `/start-trip` mở đầy vùng ứng dụng; route khác có thẻ nổi góc dưới phải khoảng360×280px, tự vừa viewport nhỏ. Có mở lại chuyến và thu gọn thành nút trạng thái để không che tác vụ khác. Không tự bắt đầu hoặc kết thúc chuyến khi điều hướng.
- Khi rời route, giữ vị trí/bản đồ/trạng thái chia sẻ RAM đang có, không tạo thêm watch/socket hoặc lặp lời chào. Một chuyến đã có khi tải lại vẫn cần bấm tiếp tục chia sẻ; không thêm cấp quyền/chia sẻ tự động. Khi hết phiên/đăng xuất/đổi tài khoản/chuyến kết thúc, đóng bản đồ nổi và giải phóng đúng nguồn của phiên cũ.
- Chrome desktop hỗ trợ Document Picture-in-Picture: nút rõ ràng mở cửa sổ khoảng360×280 bằng thao tác người dùng. Di chuyển cùng một host/canvas vào cửa sổ, sao chép stylesheet, trả về khi đóng. Không tự bật khi visibilitychange, không dùng quyền overlay hoặc giả phát video để vượt giới hạn. Cửa sổ không sống khi trang chủ bị đóng. Browser không hỗ trợ hiển thị giải thích và vẫn có thẻ nổi trong app. Nút trở về mở đúng chuyến.
- Chia sẻ GPS chỉ được tiếp tục ở trang đang hiển thị hoặc PiP do NovaWay vừa mở còn hiển thị. Đây là phần mở rộng phạm vi foreground của GPS-W02: đổi menu không pause, ẩn cả trang lẫn PiP hoặc đóng PiP khi trang ẩn phải pause và cần chủ động tiếp tục. Không hứa GPS nền/khóa màn hình trên điện thoại. Camera nhận diện vẫn đóng khi trang chính ẩn.
- Giữ nguyên chất lượng GPS50m/15s, không tự thêm tốc độ0, không replay và không lưu location/route mới vào storage. Tốc độ thiếu/cũ phải thể hiện rõ. Không gọi endpoint HERE mới; giữ gateway cap500 và ảnh nền đã có, copyright luôn hiển thị.
- Gate code: unit visibility/cleanup; Chrome fixture thật kiểm chuyển route, giữ canvas/watch, pause/late callbacks, mở/đóng PiP thật khi hỗ trợ, session/end cleanup, fallback, 320/390/1280 và bàn phím. Root lint/test/build. Theo yêu cầu chủ dự án, nghiệm thu Computer Use menu/PiP thực hiện chung sau khi tính năng chọn điểm đến/chỉ đường được tích hợp; đây là gate nghiệm thu cuối, chưa được báo PASS trước lượt đó. Ghi rõ giới hạn các nền tảng chưa chạy.

Nguồn nền tảng: [Chrome Document Picture-in-Picture](https://developer.chrome.com/docs/web-platform/document-picture-in-picture) — requestWindow yêu cầu user gesture, nổi trên cửa sổ khác, không tồn tại lâu hơn trang mở. Không có thay đổi schema hoặc hợp đồng HTTP/WS.

## Gate code 15/11

Root lint/test/build exit0, web308/backend306. Chrome140/140 retries0 trên6 nhóm fixture, gồm PiP thật, một canvas/một watch qua route, stale speed, end/logout cleanup và 320/390/1280. Sau tinh chỉnh thứ tự đưa host về document gốc trước cleanup, hai ca end/logout chạy lại2/2 và đủ root gates đạt. Không gọi HERE thật; chưa nạp owner runtime và chưa nghiệm thu native ở bước này.

Giữ các lượt lỗi: ba assertion bàn phím cũ chưa tính nút PiP mới; một assertion Settings chỉ cho GET /auth/me chưa tính active-trip read toàn ứng dụng. Đã cập nhật đúng requirement, không bỏ validation GET/no-write. Một ResizeObserver delivery-loop xuất hiện trong lượt trước: chuyển resize MapLibre sang observer của app với write trong requestAnimationFrame, không chặn hoặc nuốt lỗi toàn cục. Lượt140 sau và hai ca cleanup có kiểm pageerror đều không có lỗi này. Clock freshness theo cửa sổ PiP còn hiển thị; không giữ tốc độ cũ như đang mới.

Evidence ngoài Git: `persistent-journey-20261115`, có browser.log/results JSON trước, after-browser140, cleanup-browser2 và root logs; số nhóm không cộng chồng. Native được chạy cùng NAV-W01 sau tích hợp, chưa báo tính năng cuối PASS.

## Nghiệm thu tích hợp desktop 15/11

Đã nạp cùng NAV-W01. Native Chrome xác nhận menu Mượn & Thuê giữ tuyến/bản đồ, thu thành bubble và mở lại, PiP thật nổi trên Paint, trở về đúng canvas/tuyến bằng Đưa bản đồ về đây. Giữ chuyến active, không đổi giấy tờ hoặc mẫu tài xế. Root web312/backend321 và Chrome151/151 trong lượt tích hợp cuối; đây không phải số cộng thêm vào140 trước. Chi tiết, bằng chứng bảo toàn21 bảng/2 khóa, ledger468/500 và các giới hạn thực địa/mobile tại [DESTINATION_NAVIGATION_VERIFICATION.md](DESTINATION_NAVIGATION_VERIFICATION.md). Desktop mini/PiP PASS trong phạm vi này.
