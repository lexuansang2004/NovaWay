# SAF-DATA02 — nghiên cứu nguồn biển báo cho NovaWay

Đối chiếu tài liệu chính thức ngày17/11/2026 theo bài chủ dự án gửi. Branch `docs/road-safety-source-evaluation`, commit `docs: evaluate road safety data sources`. **Đề xuất kiến trúc và checklist kiểm nguồn; chưa nhập catalog thật, chưa chốt quyền kết hợp/phân phối dữ liệu, chưa gọi API dữ liệu hoặc bật dịch vụ mới.**

## 1. Kết luận áp dụng

Giữ HERE render/routing hiện tại trong hạn mức đã có. Ưu tiên khảo sát OSM + Mapillary làm **nguồn ứng viên**, kiểm đối chứng thủ công một tuyến công cộng trước khi phát hành qua `RoadSafetySource`. Mapillary có thể bổ sung quan sát biển mà OSM thiếu; chưa có đo lường để kết luận nguồn nào phủ tốt hơn tại Việt Nam hoặc tuyến pilot. Vietmap là phương án so sánh về sau, chưa đưa vào app vì yêu cầu chỉ dùng miễn phí và chưa có entitlement Driving Alert được xác nhận.

Đây là suy luận thiết kế từ tài liệu bên dưới, không phải chứng nhận độ đầy đủ/độ chính xác. Catalog synthetic của [SAF-AHEAD01](ROAD_SAFETY_SAMPLE_VERIFICATION.md) đã kiểm logic nhưng không chứng minh coverage ngoài đường.

## 2. Mapillary: đáng khảo sát, chưa phải dữ liệu quy định đã duyệt

- [FAQ chính thức](https://help.mapillary.com/hc/en-us/articles/8348198426396-Mapillary-FAQ) ghi nền tảng, hosting ảnh và trích xuất feature miễn phí. Điều đó không thay điều khoản sử dụng hoặc giới hạn API.
- [Map features](https://help.mapillary.com/hc/en-us/articles/115002332165-Map-features) phân biệt vị trí vật thể do hệ thống ước lượng với ảnh quan sát: biển cần được nhận từ ít nhất hai ảnh để định vị; độ chính xác chịu ảnh hưởng GPS của ảnh. Vì vậy không gán tọa độ camera/xe thay tọa độ biển và không coi một detection là biển còn hiệu lực.
- [SDK vector tiles chính thức](https://mapillary.github.io/mapillary-python-sdk/docs/mapillary.config.api/mapillary.config.api.vector_tiles/) có lớp traffic-sign, tách lớp ảnh; [API demo của Mapillary](https://mapillary.github.io/api-demo/) là tài liệu tham khảo tích hợp. Có thể nhập điểm vào lớp dữ liệu riêng, không cần thay renderer HERE bằng Mapbox/Leaflet chỉ để dùng nguồn này.
- [Hướng dẫn tải dữ liệu](https://help.mapillary.com/hc/en-us/articles/4407521157138-Downloading-map-data-via-the-Mapillary-web-app) có GeoJSON cho vùng nhỏ sau đăng nhập, API/SDK cho vùng lớn, đồng thời yêu cầu tuân thủ Terms of Use, đặc biệt Commercial Terms §12. Khi đọc bằng web tool, [Terms](https://www.mapillary.com/terms) và [API FAQ](https://www.mapillary.com/developer/api-documentation/faq) trả trang yêu cầu đăng nhập. Chưa xác nhận đầy đủ quyền cache/offline/phân phối/kết hợp HERE hoặc quota hiện tại; không lấy giấy phép MIT của SDK hay CC BY-SA của Help Centre làm giấy phép cho mọi dataset.

Gate tiếp: xem điều khoản hiện hành trong tài khoản do người dùng quản lý, chọn token đúng phạm vi nếu cần, kiểm ngày quan sát/loại biển/biển phụ/hướng áp dụng/độ lệch tọa độ trên pilot. Chưa tạo tài khoản/token hoặc dùng token demo để tải dữ liệu. Không khẳng định Mapillary có đủ biển tốc độ trên trục đường lớn chỉ từ khả năng API.

## 3. OSM/Overpass: data mở, public server có giới hạn

[OSM copyright](https://www.openstreetmap.org/copyright) xác nhận dữ liệu theo ODbL, cần attribution và tuân thủ điều kiện khi phân phối dữ liệu dẫn xuất. Chưa kết luận cách ghép catalog đa nguồn của NovaWay đáp ứng mọi điều kiện. Data mở cũng không bảo đảm chi phí hosting bằng0; [tile policy](https://operations.osmfoundation.org/policies/tiles/) tách rõ tài nguyên máy chủ công cộng khỏi quyền dùng dữ liệu.

[Overpass operator manual](https://dev.overpass-api.de/overpass-doc/en/preface/commons.html) nêu public instances dùng chung, có load shedding và khuyến cáo không dựa vào chúng làm backend của app đại chúng. Hướng dẫn khoảng10.000request/ngày và1GB/ngày không phải SLA hoặc quyền gọi vô hạn. NovaWay nên tải snapshot nhỏ phục vụ nghiên cứu theo vùng/tuyến, lưu cache nếu được phép, không truy vấn mỗi GPS tick và không tự retry dồn khi bị giới hạn. Nếu triển khai lớn, phải đánh giá hạ tầng/nhà cung cấp riêng; chưa tự dựng dịch vụ có phí.

Điểm cần sửa trong bài được gửi:

1. [Tag maxspeed](https://wiki.openstreetmap.org/wiki/Key:maxspeed) thường mô tả đoạn đường và có chiều/loại xe/làn/điều kiện, không chỉ một node biển. Chỉ truy vấn node sẽ bỏ sót; phải giữ geometry và semantics của đối tượng liên quan. Giá trị không luôn là số km/h: có đơn vị và giá trị phi số. Thiếu tag không có nghĩa không giới hạn.
2. [Tag traffic_sign](https://wiki.openstreetmap.org/wiki/Key:traffic_sign) có thể là node trên đường, node bên đường, hoặc tag cho way/area. Node rời không tự xác định chắc đường chịu tác dụng. Hướng mặt biển dạng góc có thể ngược chiều xe được áp dụng; forward/backward lại tương đối với thứ tự way. Bộ nhập phải chuẩn hóa về **chiều lưu thông chịu tác dụng**, không copy thẳng direction vào appliesHeading.
3. [Overpass formats](https://dev.overpass-api.de/overpass-doc/en/targets/formats.html) phân biệt JSON với GeoJSON. Không giả định mọi response là FeatureCollection dùng ngay; cần chuyển đổi node/way/relation, giữ topology/tags và kiểm tọa độ.

Chưa gửi truy vấn Overpass hoặc đo số biển trên tuyến, nên không gắn nhãn độ phủ “trung bình”, “đủ dùng” hoặc “đã kiểm chứng” cho pilot.

## 4. Vietmap: tách routing, navigation và Driving Alert

[Route v4](https://maps.vietmap.vn/docs/map-api/route-version/route-v4/) mô tả route theo loại xe, geometry và turn instructions. `instructions[].sign` là mã hướng/thao tác của instruction, không phải bằng chứng endpoint trả vị trí biển tốc độ vật lý. Annotations được mô tả gồm congestion và khoảng cách tắc nghẽn; tốc độ phân loại congestion không phải giới hạn pháp lý. Chưa xác nhận response speed-limit theo đoạn/làn hoặc toàn bộ cảnh báo mà ứng dụng tiêu dùng hiển thị.

[SDK mobile overview](https://maps.vietmap.vn/docs/sdk-mobile/overview/) có thư viện Android/iOS/Flutter/React Native và dẫn đường; có Web SDK để hiển thị bản đồ. Tồn tại SDK không chứng minh mọi tính năng/cảnh báo và điều khoản giống nhau trên mọi nền tảng.

[Usage limits](https://maps.vietmap.vn/docs/map-api/console/usage-limitation/) ghi Trial là evaluation với giới hạn theo API; Driving Alert, Traffic và Tile mặc định Off, Route có giới hạn riêng. Standard/Enterprise là tài khoản trả phí. [Request-to-transaction](https://maps.vietmap.vn/docs/map-api/console/request-to-transaction/) cho thấy request không luôn bằng transaction tính phí. Trang tổng quan quảng bá giao dịch dùng thử không chứng minh Driving Alert được mở hoặc miễn phí lâu dài; chưa kiểm tài khoản, hợp đồng, giá riêng SDK/caching hay cơ chế billing của dự án.

Nếu đánh giá sau, cần đúng tài liệu/response mẫu của sản phẩm Driving Alert/navigation, danh sách loại biển và điều kiện xe/chiều/tầng/làn, quyền xuất dữ liệu sang bản đồ HERE, quota và cách chặn phát sinh phí. Không dùng dữ liệu từ app tiêu dùng để tự trích xuất, không đăng ký/nạp tiền/nâng gói hoặc bật API trong bước nghiên cứu này. Độ phủ do hãng quảng bá chưa thay khảo sát độc lập tuyến pilot.

## 5. Kiến trúc đề xuất, chưa phải schema mới được duyệt

```mermaid
flowchart LR
  A[OSM / Mapillary ứng viên] --> B[Kiểm quyền và chuẩn hóa]
  B --> C[Đối chiếu đường / chiều / xe / tầng / hiệu lực]
  C --> D[Kiểm pilot và duyệt catalog có phiên bản]
  D --> E[RoadSafetySource]
  E --> F[Khoảng cách dọc tuyến và trạng thái unknown]
  F --> G[HUD / tốc độ / voice chung]
```

- Tách quan sát chưa duyệt khỏi cảnh báo được phát hành. Truy xuất được nguồn, thời gian quan sát/kiểm tra, sai số, người/phiên bản duyệt, thời điểm hết hạn và thu hồi. Đây là yêu cầu cho đặc tả bước nhập dữ liệu tiếp theo, chưa tự tạo bảng/cột/endpoint.
- ID đường HERE, OSM và feature Mapillary không đồng nhất. Phải kiểm liên kết hình học/topology cùng chiều/tầng trước khi gắn anchor vào tuyến HERE; “đường gần nhất” hoặc bearing gần nhau chưa đủ. So hướng ở đoạn đường tại biển, không so hướng xe hiện tại với biển cách1km sau khúc cua.
- Ngưỡng30° là tham số cần đo, không phải quy tắc nhận đúng làn. Hai đường song song/cầu cùng hướng vẫn vượt qua bộ lọc đó. GPS đứng yên có thể không có heading tin cậy. Ngưỡng45° trong engine mẫu là gate tạm cho fixture, chưa đổi thành30° hoặc gọi là chuẩn ngoài đường.
- Giới hạn theo khu vực phải có điểm bắt đầu/kết thúc và điều kiện áp dụng đã đối chứng. Không mặc định hết hiệu lực ở giao lộ, không lấy tốc độ trung bình/biển gần nhất làm current limit. Chưa đủ dữ liệu → unknown, không dựng một con số pháp lý.
- Prefetch/catalog cục bộ chuẩn bị trước vùng1km; chỉ báo khi điều kiện áp dụng chắc và vào vùng. Không dựa riêng vòng tròn geofence. Ở50km/h,1km tương đương khoảng72giây; cần kiểm trễ và bắt đầu app khi đã ở trong vùng, không chỉ kiểm xe đi từ bên ngoài.

## 6. Web sang điện thoại

Repo hiện có React19/TypeScript/Vite ở `apps/web`, Flutter/Dart ở `apps/mobile`; không cần hỏi lại framework. Dùng chung contract JSON, ý nghĩa dữ liệu, catalog mẫu và expected results. TypeScript/Turf không chạy nguyên bản trong Flutter; cần port phần tính toán sang Dart hoặc đặt phần chuẩn hóa dùng chung ở backend sau khi chốt contract. Không đổi sang React Native chỉ để dùng một thư viện. Quyền nền/GPS/audio/offline của từng nền tảng vẫn cần kiểm riêng.

Giữ [quyết định thử GPS lần sau](MOBILE_GPS_TEST_LATER.md): laptop kiểm UI; điện thoại ngoài trời qua HTTPS kiểm GPS/tốc độ/chỉ dẫn thật. Chưa mở LAN/tunnel hay camera/GPS mới vì bước nghiên cứu.

## 7. Danh sách việc tiếp theo và gate

| Thứ tự | Đầu ra cần có | Điều kiện trước khi phát hành |
|---|---|---|
| 1 · quyền và phí | Ma trận điều khoản theo từng nguồn, quyền cache/offline/attribution/kết hợp, hạn mức và fail-closed | Xác nhận bằng tài liệu hiện hành; chưa đủ quyền hoặc có phí → giữ adapter unavailable |
| 2 · pilot | Tuyến công cộng Làng Hoa Gò Vấp → IUH Nguyễn Văn Bảo là ứng viên; khảo sát hai chiều và loại xe | Đếm biển đối chứng/thiếu/nhầm; độ lệch vị trí, tuổi dữ liệu, hướng/xe/tầng/biển phụ. Chưa có số liệu nên không đặt claim coverage |
| 3 · hợp đồng nhập | Chuẩn hóa raw candidate, provenance, hiệu lực, unknown/conflict và thu hồi | Cập nhật SRS/model/API/AC/edge cases trước code; thử node/way/area và hướng mặt biển ngược hướng đi |
| 4 · adapter và tích hợp | Catalog được duyệt → source interface → LiveMap/HUD/voice chung | Không nạp fixture vào chuyến thật; không thêm network theo GPS tick; không làm voice chồng hoặc đặt nhầm current limit |
| 5 · replay và thực địa | Tuyến cong ở50km/h;1001→1000→800→qua biển; cụm biển riêng; đường song song/cầu/xe khác; mất GPS/catalog cũ | Unit/Chrome/native rồi kiểm ngoài trời đã hoãn; đo bỏ sót/cảnh báo nhầm và độ trễ, không dùng PASS mô phỏng thay kiểm ngoài đường |

Lượt này chỉ nghiên cứu/tài liệu. Không thay phí/quota/key/DB/runtime5173 hoặc kết quả kiểm mẫu đã ghi; không nhận diện biển bằng camera và chưa có cảnh báo live ở pilot.
