# Chi tiêu gia đình · Mobile

Ứng dụng Android và iOS bằng Expo, React Native và TypeScript. Dùng tài khoản, quỹ và dữ liệu trên backend chi tiêu hiện tại.

## Chạy trên điện thoại

Tại thư mục gốc repo mobile, dùng Node.js 24.

```powershell
npm ci
npm start
```

Quét mã QR của Expo bằng Expo Go tương thích với SDK 58. Điện thoại và máy phát triển cần kết nối được với nhau để tải mã JavaScript.

Mobile mặc định gọi API tại `https://expense-manager-be.fly.dev`. Khi dùng một API HTTPS riêng để kiểm thử, đặt `EXPO_PUBLIC_API_ORIGIN` bằng origin của môi trường đó và khởi động lại Expo. Biến này là URL công khai. API dùng phiên cookie và CSRF hiện có. Mobile lưu cookie và refresh token trong SecureStore. Khi cookie hết hạn, app tự xoay refresh token để lấy phiên mới; sau 90 ngày không mở app hoặc khi đăng xuất, cần đăng nhập lại. Backend và script SQL `002_mobile_refresh_tokens.sql` phải được triển khai trước bản mobile này.

## Cập nhật Android

App tự kiểm tra bản phát hành công khai mới nhất của [expense-manager-mobile](https://github.com/trankien27/expense-manager-mobile/releases) khi mở app. Mục **Khác → Cập nhật** hiển thị phiên bản đang cài, kết quả kiểm tra và nút kiểm tra lại. Nếu có bản mới kèm file `.apk`, nút tải sẽ mở trình duyệt để tải APK từ GitHub. Việc cài đặt vẫn do Android xác nhận.

Để phát hành bản mới:

1. Tăng `expo.version` và `android.versionCode` trong `app.json`.
2. Build APK bằng cùng khóa ký của bản trước để Android cho phép cài cập nhật.
3. Tạo GitHub Release công khai với tag `vX.Y.Z` trùng `expo.version`, ví dụ `v1.0.2`, rồi đính kèm file APK vào release.

GitHub API `releases/latest` bỏ qua bản nháp và prerelease. Khi chưa có release, app hiển thị “Chưa có bản phát hành trên GitHub”.

Để nhận lời mời, đăng nhập bằng đúng tên được mời. Mở **Chọn quỹ → Nhập liên kết mời** rồi dán liên kết do chủ quỹ chia sẻ.

## Kiểm tra và build

```powershell
npm run check
npx expo export --platform android --platform ios
```

Để tạo bản cài Android dùng thử sau khi liên kết dự án Expo với tài khoản EAS, dùng `npx eas-cli build --profile preview --platform android`. Bản cài iOS độc lập cần cấu hình ký ứng dụng với tài khoản Apple Developer.
