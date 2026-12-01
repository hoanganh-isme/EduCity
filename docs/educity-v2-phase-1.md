# EduCity 2.0 · Phase 1

Luồng quiz dùng Vercel Function `/api/gameplay` để mở bài, lưu từng câu, chốt hết giờ và ghi thưởng. Học sinh có thể bấm **Bỏ qua** trước khi chọn đáp án hoặc sau một lần sai. Câu bỏ qua nhận 0 điểm và không có chi phí gợi ý. Một lần sai trước đó vẫn xuất hiện trong chi tiết lượt làm. Đáp án và giải thích được trả sau khi nộp.

Mỗi tài khoản có một lượt chính thức đang mở. Server lưu hạn nộp ngay khi tạo lượt. Cấu hình mới áp dụng cho lượt bắt đầu sau khi lưu. Thời gian mặc định là 600 giây. Thứ tự ưu tiên là đề, bài học, rồi mặc định. Bản đồ sử dụng ID của bảy khu vực hiện có. Khi có đề hoạt động trong `exams` với `lessonId`, `title`, `isActive` và `questionIds`, học sinh chọn được đề đó trước khi bắt đầu. Câu hỏi của đề phải cùng `lessonId`.

## Kiểm thử cục bộ

```powershell
npm.cmd ci --prefix frontend
npm.cmd run typecheck
npm.cmd run build
npm.cmd test
npm.cmd exec --yes --package=firebase-tools@13.35.1 -- firebase emulators:exec --project demo-educity --only auth,firestore "npm.cmd --prefix frontend run test:emulator"
npm.cmd exec --yes --package=firebase-tools@13.35.1 -- firebase emulators:exec --project demo-educity --only auth,firestore "npm.cmd --prefix frontend run test:browser"
```

Để mở giao diện với Emulator, khởi chạy Auth và Firestore Emulator trên cổng mặc định. Đặt các biến dưới đây trong môi trường của riêng tiến trình Vite (hoặc tệp cấu hình cục bộ được Git bỏ qua).

```dotenv
VITE_USE_FIREBASE_EMULATORS=true
VITE_FIREBASE_API_KEY=demo-key
VITE_FIREBASE_APP_ID=demo-app
VITE_FIREBASE_PROJECT_ID=demo-educity
FIREBASE_PROJECT_ID=demo-educity
FIRESTORE_EMULATOR_HOST=127.0.0.1:8080
FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099
```

Sau khi chạy `npm run dev`, tạo dữ liệu thử trong Emulator. Từ Phase 2–5, nếu đọc Firestore thành công và bài học chưa có câu hỏi phù hợp, chế độ luyện tập dùng câu hỏi sẵn trong code. Bộ kiểm thử tích hợp tạo các tài khoản và câu hỏi giả lập riêng, rồi xóa dữ liệu trước mỗi lần chạy suite.

Bộ kiểm thử trình duyệt dùng Chrome đã cài trên máy. Đặt `EDUCITY_CHROME_PATH` nếu đường dẫn khác với đường dẫn mặc định của Chrome trên Windows.

## Kiểm thử Function đã đóng gói

`npm.cmd run build` kiểm tra import của API theo Node ESM trước khi build giao diện. Để kiểm thử artifact, dùng Node.js 26 và trỏ `test:artifact` tới file `api/gameplay.js` đã biên dịch bên trong gói Vercel Function. Đường dẫn bên trong gói có thể bắt đầu bằng `frontend/`, tùy cách đặt Root Directory. Trình chạy nạp JavaScript bằng Node thuần và chạy bộ kiểm thử HTTP đã xác thực với Auth và Firestore Emulator.

```powershell
npm.cmd exec --yes --package=firebase-tools@13.35.1 -- firebase emulators:exec --project demo-educity --only auth,firestore 'npm.cmd --prefix frontend run test:artifact -- "C:/path/to/gameplay.func/frontend/api/gameplay.js"'
```

## Vercel Preview

- Dùng `frontend` làm Root Directory, Vite preset và output `dist`. Khai báo các biến Firebase Web SDK cho một Firebase project thử nghiệm tách biệt. Trong scope Preview, đặt `VITE_EDUCITY_PREVIEW_FIREBASE_PROJECT_ID` bằng ID của project thử nghiệm. Kiểm tra Vercel có cung cấp biến hệ thống `VERCEL_ENV`.
- Đặt `FIREBASE_PROJECT_ID` và `FIREBASE_SERVICE_ACCOUNT_JSON` cho function ở scope Preview. Credential chỉ dùng trên server. Có thể dùng Application Default Credentials khi runtime hỗ trợ.
- Áp dụng [rules mới](../backend/firestore.rules) trên project thử nghiệm. Xác nhận cả luồng quiz lẫn xây, nâng cấp, thả tim và tung xúc xắc qua server trước khi lên lịch phát hành. App và rules cần được triển khai cùng đợt vì phiên bản cũ ghi trực tiếp các trường gameplay.
- Cấp vai trò `admin` hoặc `teacher` qua Firebase Admin/Console trong `users/{uid}`. Lấy UID hiện tại từ Authentication. Tài khoản tạo lại có UID mới và cần được cấp vai trò vào hồ sơ tương ứng. Với giáo viên, đặt `managedLessonIds` bằng các ID khu vực được phân công. Admin đặt mặc định và có quyền với mọi khu vực. Xác nhận tài khoản staff thực và đổi mật khẩu admin cũ nếu nó từng dùng mật khẩu mặc định.

## Hết giờ khi đóng trình duyệt

Server luôn chặn việc ghi lựa chọn sau hạn. Khi đồng hồ mở, app yêu cầu chốt lúc về 0. Khi học sinh quay lại, thao tác tiếp tục sẽ tự chốt lượt đã hết hạn. Để chốt định kỳ cả khi học sinh đóng trình duyệt và chưa quay lại, cấu hình scheduler gọi `GET /api/gameplay` với header `Authorization: Bearer <CRON_SECRET>`. Mỗi lần gọi xử lý tối đa 50 lượt, có thể chạy lại an toàn. Theo dõi trường `failed` và gọi lại nếu còn bản ghi quá hạn. Chọn tần suất theo hạn mức gói đang dùng. Nhánh này chưa cấu hình scheduler trên Vercel.

## Dữ liệu và rollback

`quiz_active` trỏ đến lượt đang mở, `quiz_sessions` giữ snapshot câu hỏi và các lựa chọn riêng tư, `quiz_attempts` lưu kết quả đã chốt. `game_settings/quiz_timing` giữ thời lượng và `city_action_receipts` dùng để xử lý an toàn khi gửi lại thao tác. Lượt cũ vẫn đọc được theo định dạng trước đây. Energy cũ vẫn nằm trong hồ sơ Firestore và đã được bỏ khỏi luồng chơi mới. Phase này đọc và ghi bổ sung, nên không cần backfill.

Trước khi phát hành, xác nhận khả năng khôi phục cấu hình và rules đang chạy. Nếu cần rollback, khôi phục app và rules theo cùng một đợt, giữ nguyên các bản ghi mới, và chốt các lượt đang mở trước khi ngắt API. Việc quay về rules cũ sẽ mở lại quyền ghi trực tiếp của app cũ, nên chỉ thực hiện với quyết định rõ ràng của người vận hành.
