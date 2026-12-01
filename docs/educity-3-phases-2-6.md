# EduCity 3.0 · Phase 2–6

## Bản giao diện 2.5D

Giao diện học sinh mặc định dùng bản đồ 2.5D. Trên màn hình Đảo của em, địa điểm học tập và ô xây dựng cùng tương tác trên một bản đồ. Thêm `?graphics=classic` để mở bố cục cũ trong cùng bản build. Menu tài khoản có liên kết tương ứng. Dashboard giáo viên giữ bố cục quản lý và dùng màu nhận diện mới.

| Phase | Phạm vi |
| --- | --- |
| 2 | Hệ thống màu, HUD, màn hình tải, modal, trạng thái nút, phản hồi và hiệu ứng dùng chung. Bộ 36 sprite WebP gồm 18 sprite có từ Phase 1 và 18 sprite mới. |
| 3 | Camera kéo, chụm và thu phóng. Công trình dùng ID bài học thực tế. Bản đồ tự chia khu khi hết vị trí. Giáo viên có thể tạo bài, chỉnh bài được phân công và nối câu hỏi với bài. |
| 4 | Bốn dòng công trình có sprite riêng cho các cấp 1–3. Tiến độ thi công đọc từ hạn server. Điểm Xanh, rác, cây và công cụ vệ sinh phản ánh hồ sơ thật. Cửa hàng có xác nhận mua và túi đồ có khu vực sử dụng. |
| 5 | Board Game nổi khối từ cấu hình hiện hành. Xúc xắc và quân cờ trình diễn kết quả đã lưu. Tải lại khôi phục vị trí và thử thách. Mã lượt chưa xác nhận được giữ trong phiên trình duyệt để gửi lại cùng giao dịch. |
| 6 | Bài làm có tiến độ, đồng hồ, phản hồi chọn đáp án, gợi ý, bỏ qua, tổng kết và lịch sử cá nhân. Thứ tự ngẫu nhiên ưu tiên câu chưa gặp trong lượt gần nhất cùng bài khi có đủ câu. Đề được gán giữ nguyên bộ câu của đề. |

## Dữ liệu và phát hành

- Danh mục lấy từ `lessons`. Bảy ID gốc được đọc với tên và cấu hình mặc định khi chưa có bản ghi tùy chỉnh. Giáo viên tạo bài mới được bổ sung quyền cấu hình chính bài đó. Ẩn bài giữ câu hỏi, lượt đang làm và lịch sử. Bài mới chưa có câu được gắn sẽ báo chưa có câu hỏi. Các bài gốc vẫn dùng bộ luyện tập dự phòng theo quy tắc hiện có.
- Nạp cấu hình Firebase Preview độc lập theo hướng dẫn Phase 1. Đợi Firestore tạo xong composite index `quiz_attempts` gồm `studentId` tăng dần và `completedAt` giảm dần trước khi nghiệm thu lịch sử cá nhân. Tệp cấu hình nằm ở `backend/firestore.indexes.json`. Kiểm tra các index đang có của dự án trước khi dùng Firebase CLI. Có thể thêm riêng index này trong Firebase Console để giữ nguyên các index khác.
- Khởi chạy bản build mới cùng với Firestore rules tương ứng. Bản này kế thừa thay đổi phân quyền đọc hồ sơ thành phố từ bản sửa ổn định và giữ bản sửa Node ESM đã được kiểm chứng. Các thay đổi không yêu cầu backfill lượt làm, công trình, ví tài nguyên hay tài khoản.

## Kiểm thử

```powershell
npm.cmd run build
npm.cmd test
npm.cmd exec --yes --package=firebase-tools@13.35.1 -- firebase emulators:exec --project demo-educity --only auth,firestore 'npm.cmd --prefix frontend run test:emulator && npm.cmd --prefix frontend run test:browser && npm.cmd --prefix frontend run test:graphics'
```

Đặt `EDUCITY_GRAPHICS_SCREENSHOTS` tới thư mục nhận ảnh chụp và số đo `requestAnimationFrame`. Các bộ kiểm thử truy cập Auth và Firestore Emulator cục bộ. Firebase Preview kiểm chứng đường dẫn đang phát hành và cấu hình môi trường thật.

## Asset mới

Sprite lưu tại `frontend/public/assets/game/phase-2`. Công trình, cây và quân cờ neo ở chân. Vật phẩm neo tâm. Ánh sáng từ phía trên trái và phối cảnh nhìn nghiêng từ trên cao được dùng cho cả hai atlas. Các hình dưới đây được tạo bằng ImageGen tích hợp, giữ alpha, cắt theo ô và nén WebP.

- Công trình học tập và cảnh quan gồm `geometry`, `community`, `greenhouse`, `depot` và `bridge`.
- Công trình cá nhân gồm `solar-1` đến `solar-3`, `park-3`, `recycle-1` đến `recycle-3`, và `library-1` đến `library-3`.
- Vật phẩm và bàn cờ gồm `cleanup-kit`, `truck` và `die`.

### Prompt atlas công trình

> Production-ready transparent sprite atlas for EduCity, an original bright soft-cartoon 2.5D environmental school city game. Exactly 12 independent cutouts, arranged precisely in a landscape 4-column × 3-row grid, numbered here by reading order but NO printed text or markers. Center each sprite within its equal square-like cell with 12% padding, no overlap. Camera gently above front three-quarter at 30 degrees, rounded glossy clay game surfaces, sunlight from upper left, cream masonry, deep blue glass, mint green landscaping, small contact bases. Row 1: (1) geometry pavilion with blue layers and a gold compass-and-ruler sculpture, (2) cream and amber civic hall with two welcoming blue banners and school clock, (3) lush botanic conservatory with a clear teal greenhouse dome and leaves, (4) warm ochre grain depot with little blue-roofed silos. Row 2: (1) compact single solar panel and inverter station on little grass base, (2) medium clean-energy station with two panels and a handsome cream building, (3) large clean-energy center with three sloped blue solar arrays and turbine, (4) grand green park with tiered turquoise fountain, flower-grown trellises and rounded trees. Row 3: (1) tiny teal recycling kiosk with one sorting bay, (2) two-bay turquoise recycling center with a loading ramp, (3) broad modern cream-and-teal recycling plant with separated blue and green sorting bays and rooftop greenery, (4) little curved white pedestrian bridge, isolated no water plane. Preserve fully transparent alpha on all gutter, frame, corners and empty space; absolutely no background matte behind any object, no scenery behind sprites, no lettering, no labels, no outlines or grid. Match an original cheerful mobile village building asset aesthetic.

### Prompt atlas thư viện và vật phẩm

> Transparent sprite atlas of six separate EduCity game assets arranged exactly 3 columns and 2 rows on equal cells. Fully isolate each sprite and leave 13% transparent padding on every edge, with no textured or colored background anywhere. Rounded soft stylized 2.5D cartoon perspective, viewed three-quarter from slightly above, shiny clay toy materials, light from upper left, cream warm stone, clean blue accents and green plants. Row 1: (1) a compact classic blue-roofed cream neighborhood reading room with an open book rooftop sign, (2) a visibly higher two-story blue and cream public library with two façade bays and an open book rooftop sign, (3) a wide grand blue cream multi-wing city library with blue glass, little gold star and rooftop open book. Row 2: (1) a tidy teal litter-picking toolkit including gloves, picker, and cleaning tote, (2) a cute teal and yellow small electric waste collection truck facing left, (3) a bright cream-and-yellow six-sided dice cube with indigo pips, shown in perspective without any text. Each item isolated on actual transparent pixels. The six illustrations remain individually separated, no labels, no grid lines, no watermarks.
