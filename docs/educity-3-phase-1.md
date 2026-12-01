# EduCity 3.0 · Phase 1

## Mở bản thử

Chạy frontend bằng Vite hoặc mở bản Vercel Preview được nối với Firebase thử nghiệm. Thêm `?preview=2-5d` vào đường dẫn rồi đăng nhập. Tùy chọn này được đọc ở môi trường phát triển và Vercel Preview. Tài khoản và dữ liệu dùng dịch vụ EduCity hiện có. Liên kết **Về giao diện hiện tại** nằm trong menu tài khoản.

## Phạm vi

- Cảnh học tập dùng React, đường và địa hình SVG, sprite WebP và nút HTML. Camera giữ tọa độ nút và sprite trong cùng một hệ quy chiếu. Hỗ trợ kéo, chụm hai ngón tay, thu phóng bằng nút và đặt lại góc nhìn.
- Mở bài theo mã vùng hiện hành. Bản demo dùng ba mẫu công trình học tập có biến thể màu cho các vùng khác. Các vùng, quiz và lịch sử dùng dữ liệu hiện hành.
- Công viên có sprite riêng ở cấp 1 và từ cấp 2. Công trình khác dùng mẫu đồ họa chung trong bản thử. Giàn giáo và tiến độ đọc từ đơn đã lưu. Hiệu ứng dọn rác, trồng cây và nâng cấp dựa trên chênh lệch giữa hai trạng thái thành phố.
- Bàn cờ dùng cấu hình server. API quyết định kết quả và cập nhật lượt trước khi bắt đầu chuyển động di chuyển. Tải lại mở đúng vị trí và thử thách hiện tại. Giao diện tôn trọng thiết lập giảm chuyển động của hệ điều hành.
- Quiz, cửa hàng, thăm đảo và Admin dùng giao diện hiện có. Mẫu đồ họa riêng cho từng công trình, từng cấp và việc nối danh mục bài học động thuộc các phase sau.

## Kiểm thử

```powershell
npm.cmd run typecheck
npm.cmd run build
npm.cmd test
npm.cmd exec --yes --package=firebase-tools@13.35.1 -- firebase emulators:exec --project demo-educity --only auth,firestore "npm.cmd --prefix frontend run test:emulator && npm.cmd --prefix frontend run test:browser && npm.cmd --prefix frontend run test:graphics"
```

Đặt `EDUCITY_GRAPHICS_SCREENSHOTS` trỏ tới thư mục đầu ra để lưu ảnh chụp desktop, mobile và số đo `requestAnimationFrame` trên Chrome. Bài kiểm thử chỉ chấp nhận Auth và Firestore Emulator cục bộ.

## Bộ sprite Phase 1

18 asset WebP trong `frontend/public/assets/game/phase-1`. Atlas gốc được tạo bằng công cụ ImageGen tích hợp từ mô tả hai ảnh định hướng. Mỗi hình đã được cắt, giữ alpha và nén riêng. Điểm neo mặc định là giữa cạnh dưới cho công trình, cây và quân cờ. Icon tài nguyên và icon ô cờ neo tâm. Các ảnh công trình có cạnh tối đa 390 px và vật thể nhỏ có cạnh tối đa 262 px, gồm vùng đệm trong suốt.

| Nhóm | Asset |
| --- | --- |
| Công trình | `library`, `lab`, `observatory`, `plaza`, `park`, `park-upgraded` |
| Cảnh quan | `tree`, `flowers`, `cloud` |
| Quân cờ, nguồn lực và vật phẩm | `explorer`, `coin`, `gem`, `seedling`, `broom`, `trophy` |
| Thành phố | `litter`, `warning`, `scaffold` |

### Prompt atlas công trình

> Create a single production sprite atlas for an original Vietnamese children's environmental city-builder game, EduCity. Stylized soft 2.5D mobile game art: rounded sculpted clay-like forms, sunny cyan and lime, cream stone, cobalt glass, honey amber accents, ambient occlusion, and soft light from upper left. Three-quarter front perspective from about 30 degrees above, consistent across the pack. Exactly six independent objects centered in the six equal cells of a rectangular 3-column × 2-row atlas, listed left to right. Row 1: (1) cream-and-blue library with a big open golden book on its roof; (2) friendly mint- and cyan-roofed science lab with a luminous blue flask rooftop feature and tiny rooftop solar panels; (3) cream observatory with deep cobalt dome and a small telescope. Row 2: (4) gold trophy with two handles on a round cream stone civic fountain plinth, blue shallow water; (5) miniature city eco park level one, a simple chunky tree, a park bench and tiny stone plaza; (6) substantially upgraded eco park, two taller different round trees, blue circular fountain, cream stepped flowerbeds and golden accents. Give each object its own compact grounded base, no shared background. Aim for about 12% clean empty transparent padding on all sides of every cell. The object's lowest opaque point is the ground anchor. Do not connect objects or overflow cells, no cell borders or guides, no text, typography or watermarks. Actual transparent alpha on everything outside the six sprites. Game-ready readable landmarks, coherent with a bright cartoon city surrounded by nature.

### Prompt atlas cảnh quan và vật phẩm

> Create a single transparent sprite atlas for EduCity, an original pastel soft 2.5D children's city-building game. This is a rectangular 4-column × 3-row sprite atlas. Precisely one object per equal cell, centered with a wide transparent gutter, no overlap, no grids or labels. Row 1 left to right: lush broadleaf jade tree with a clear trunk; small rounded cluster of lime green shrubs with white daisies; puffy long white cumulus cloud with cool blue underside shading; friendly full-body chibi young park explorer game pawn facing slightly right in teal overalls and golden cap, readable even at small size. Row 2: thick golden coin with embossed simple star; faceted gleaming blue gemstone; young green seedling with two leaves on small soil root mound; straw broom with aqua collar on a diagonal. Row 3: small cluster of discarded blue plastic bottle and slate trash bag, compact; chunky red triangular warning emblem with white exclamation mark; orange and white construction wooden scaffolding with railings, no building behind it; bright small golden trophy cup. Consistent glossy matte clay 3D rendering, three-quarter angle from above, lighting upper left, bright clean color, objects occupying around 70 to 78 percent of each cell. Entire background and the gutters genuinely transparent alpha, no ground planes except a tiny patch under the seedling, no typography or numbers, no logos.

### Prompt tách nền công trình

> Precise background-removal edit for an EduCity 2.5D sprite atlas. Preserve the six existing rendered objects and their exact cell positions in this 3-column by 2-row sprite sheet, including every roof, color, and edge. Remove the entire off-white translucent studio matte behind and between the objects. All gutter and corner pixels must be completely empty and have alpha exactly zero, with isolated cutout silhouettes for each of the six objects. Preserve cream stone and white details within the actual objects. No white halo, floor, diffuse white ground shadow, fake checkerboard, panels, or border. Match the framing and 1536 × 1024 aspect ratio of the input. Deliver an actual alpha PNG, fully transparent beyond the silhouettes.
