# EduCity 2.0 · Phase 2–5

## Cơ chế và cấu hình

- **Xây dựng.** Thanh toán bằng xu lưu công việc đang thi công. Thời lượng mặc định cho cấp 1, 2 và 3 lần lượt là 60, 120 và 180 giây. Kim cương hoàn thành ngay. Phí hoàn thành sớm bằng giá kim cương nhân tỷ lệ thời gian còn lại, làm tròn lên. Giá, thời lượng, tác động lên điểm Xanh và điểm Đồ Sộ có thể sửa theo công trình và cấp trong **Cấu hình trò chơi**. Sau khi có đơn, điều khoản được giữ trong bản ghi thi công. Mặc định xây mới giảm 3, nâng cấp giảm 2 điểm phần trăm Xanh. Cấp độ, điểm và tác động chỉ được áp dụng một lần khi hoàn tất.
- **Môi trường.** Mặc định mỗi 30 phút phát sinh rác và giảm 2 điểm Xanh. Lần đầu sử dụng tạo mốc tính cho hồ sơ cũ. Mỗi lần đánh giá chỉ áp dụng tối đa 12 chu kỳ đã qua, sau đó tiến mốc để tránh trừ vào lần mở tiếp theo. Cảnh báo khi dưới 30%; dưới 10% sẽ có nhiệm vụ vệ sinh. Học sinh vẫn có thể làm bài. Đổi chu kỳ sẽ áp dụng thiết lập mới vào khoảng chưa được tính từ mốc trước.
- **Cửa hàng.** Mua bằng xu hoặc kim cương, rồi chọn khu vực trong túi đồ để trồng cây hoặc dọn rác. Hàng đã ẩn vẫn dùng được nếu có trong túi. Hoạt động và chênh lệch số dư được lưu theo giao dịch. Nút lịch sử hiển thị tối đa 50 thao tác gần đây.
- **Board Game.** Vị trí và lượt tung lưu theo học sinh. Có ô xu, kim cương, ô nhiễm, cây, vật phẩm, sự kiện và thử thách. Admin có thể sửa 16 ô, thêm hoặc ẩn sự kiện và thử thách. Phần thưởng của thử thách được chụp lại khi mở câu, lưu riêng đáp án trên server và chỉ cộng khi trả lời đúng.
- **Gợi ý.** Một lần miễn phí mỗi câu theo mặc định. Sau khi đã thử lại và vẫn sai, học sinh có thể mua gợi ý thêm với giá mặc định 5 xu, tối đa 2 câu mỗi lượt. Nếu chưa có gợi ý cấp tương ứng, lựa chọn đó sẽ không hiện. Mỗi gợi ý mở một lần trả lời lại. Giữ riêng điểm đúng lần đầu và kết quả cuối. Xu thưởng căn cứ vào câu đúng lần đầu, điểm học tập căn cứ vào kết quả cuối. Nút **Bỏ qua** không mua thêm gợi ý. Đồng hồ vẫn chạy.
- **Báo cáo câu hỏi hay sai.** Lọc theo kỳ, lớp, học sinh, bài và đề. Báo cáo đọc theo từng trang cho tới hết khoảng ngày. Câu bỏ qua trước khi trả lời đứng riêng; câu trả lời sai rồi bỏ qua vẫn tính vào tỷ lệ sai lần đầu. Số liệu thời gian trung bình chỉ dựa vào các câu có thời gian ghi lại. Mẫu dưới 10 lượt có nhãn riêng. Hồ sơ cũ thiếu trường đúng lần đầu dùng đáp án lịch sử nếu học sinh đã chọn.
- **Ngân hàng câu hỏi dự phòng.** Sau khi đọc Firebase thành công và xác định chưa có câu hỏi phù hợp cho khu vực, server chọn câu hỏi đã có trong code. Đề có ID vẫn dùng ngân hàng đã cấu hình cho đề. Lỗi Firebase hoặc câu hỏi Firebase sai cấu trúc được báo lỗi. Lượt dùng ngân hàng dự phòng được đánh dấu luyện tập, có lịch sử riêng và không đưa vào báo cáo chính thức. Đáp án và gợi ý của bộ dự phòng do server giữ.

## Lưu trữ, phân quyền và phát hành

Firebase giữ các cấu hình bổ sung tại `game_settings/construction`, `environment`, `shop`, `board` và `hints`. Server giữ đơn thi công và túi đồ trong hồ sơ thành phố, phiên thử thách tại `board_pending/{uid}`, giao dịch trong `students/{uid}/city_history` và kết quả học tập trong `quiz_attempts`. Các thao tác kinh tế áp dụng theo giao dịch và có ID để xử lý gửi lại. Chỉ Admin sửa cấu hình kinh tế và Board Game; giáo viên được sửa nội dung gợi ý câu hỏi.

Hồ sơ cũ đọc được với các trường bổ sung tùy chọn. Điểm Đồ Sộ lịch sử làm số dư ban đầu của bảng xếp hạng; lượt học mới cộng điểm học tập riêng, công trình mới mới cộng vào Điểm Đồ Sộ. Không cần seed hoặc backfill cho các phase này. Trước khi phát hành, chạy đủ luồng trên Firebase Preview riêng theo [hướng dẫn Phase 1](educity-v2-phase-1.md) và triển khai frontend, API và rules cùng một đợt.

Tiến độ thi công được tính bằng hạn trên server và chốt khi ứng dụng mở hoặc thực hiện thao tác tiếp theo. Ô nhiễm được tính từ số chu kỳ đã qua, không cần tiến trình chạy liên tục cho từng học sinh. Scheduler tùy chọn cho chốt bài quiz khi trình duyệt đóng vẫn dùng kế hoạch Phase 1.

Bảng xếp hạng và thăm đảo lấy dữ liệu hiển thị qua `/api/gameplay`. Firestore chỉ cho chủ hồ sơ và giáo viên hoặc quản trị viên đọc trực tiếp hồ sơ thành phố. Phát hành frontend và API mới trước hoặc cùng lúc cập nhật rules, sau đó tải lại các tab EduCity đang mở. Lượt thả tim đặt lại lúc 00:00 theo giờ Việt Nam. Hồ sơ cũ giữ số lượt đã ghi trong ngày đầu dùng bản cập nhật.

Khi chạy Vite ở máy phát triển, có thể đặt `GOOGLE_APPLICATION_CREDENTIALS` trong `frontend/.env.local` trỏ tới tệp khóa trên máy. `FIREBASE_PROJECT_ID` của API cần khớp với `VITE_FIREBASE_PROJECT_ID` của frontend. Khóa Admin chỉ được nạp phía máy chủ.

Trước khi rollback, kiểm tra các đơn dùng xu đang chờ, lượt thử thách còn mở và bài quiz đang dùng gợi ý. Chốt hoặc xử lý chúng bằng backend đang chạy, sau đó khôi phục frontend và rules theo cùng một đợt. Giữ hồ sơ, giao dịch và kết quả đã phát sinh.

## Kiểm thử

```powershell
npm.cmd run typecheck
npm.cmd run build
npm.cmd test
npm.cmd exec --yes --package=firebase-tools@13.35.1 -- firebase emulators:exec --project demo-educity --only auth,firestore "npm.cmd --prefix frontend run test:emulator && npm.cmd --prefix frontend run test:browser"
```
