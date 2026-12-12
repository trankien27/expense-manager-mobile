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

## Dữ liệu trên điện thoại

App lưu bản gần nhất của quỹ, tài khoản, danh mục, giao dịch, thành viên và báo cáo trong SQLite trên điện thoại. Khi mở app, dữ liệu đã lưu xuất hiện trước và app tự gọi API để làm mới. Nếu API tạm không truy cập được, app tiếp tục hiển thị bản đã lưu. Các lần gọi API thành công sẽ cập nhật bản local; sau khi ghi giao dịch hoặc sửa dữ liệu thành công, app cập nhật danh sách local và làm mới các báo cáo từ API. Ghi hoặc sửa khi hoàn toàn mất mạng hiện cần chờ kết nối trở lại.

Dữ liệu được tách theo tài khoản đăng nhập. Đăng xuất xóa bản local của tài khoản đó trên thiết bị. Mật khẩu không lưu trong SQLite.

## Báo cáo

Trang Báo cáo ưu tiên khoản chi của tháng đang chọn, so sánh với tháng trước, cơ cấu danh mục, xu hướng thu chi sáu tháng và tổng tài sản. Xu hướng được lấy từ API báo cáo tháng hiện có và dùng bản local đã lưu khi API chưa truy cập được; không cần thay đổi backend.

## Cập nhật Android

App tự kiểm tra bản phát hành công khai mới nhất của [expense-manager-mobile](https://github.com/trankien27/expense-manager-mobile/releases) khi mở app. Mục **Khác → Cập nhật** hiển thị phiên bản đang cài và nút **Cập nhật** khi có bản mới. App tải APK ngay trong app, hiển thị tiến độ rồi mở trình cài Android. Lần đầu có thể phải cho phép cài từ nguồn này. Người dùng xác nhận cài và nhấn **Mở** sau khi hoàn tất; Android không cho app thường tự cài im lặng hoặc bảo đảm tự mở lại.

Để phát hành bản mới:

1. Tăng `expo.version` và `android.versionCode` trong `app.json`.
2. Build APK bằng cùng khóa ký của bản trước để Android cho phép cài cập nhật.
3. Tạo GitHub Release công khai với tag `vX.Y.Z` trùng `expo.version`, ví dụ `v1.0.2`, rồi đính kèm file APK vào release.

GitHub API `releases/latest` bỏ qua bản nháp và prerelease. Khi chưa có release, app hiển thị “Chưa có bản phát hành trên GitHub”.

## Xem demo giao diện mobile trên web

```powershell
$env:EXPO_PUBLIC_DEMO='1'
npx expo export --platform web
python -m http.server 8765 --bind 127.0.0.1 --directory dist
```

Mở `http://127.0.0.1:8765` trên máy phát triển. Demo dùng dữ liệu mẫu và không cho ghi; không đặt `EXPO_PUBLIC_DEMO` khi build APK thật. Header trên các màn đặt ô chọn Quỹ gọn cùng hàng với tiêu đề. Chữ nội dung dùng độ đậm nhẹ hơn, chỉ nhấn mạnh tiêu đề và số tiền chính.

Quy chuẩn khoảng cách, cỡ chữ, vùng chạm, màu và trạng thái điều khiển được ghi tại [docs/design-system.md](docs/design-system.md).

Để nhận lời mời, đăng nhập bằng đúng tên được mời. Mở **Chọn quỹ → Nhập liên kết mời** rồi dán liên kết do chủ quỹ chia sẻ.

## Kiểm tra và build

```powershell
npm run check
npx expo export --platform android --platform ios
```

Để tạo bản cài Android dùng thử sau khi liên kết dự án Expo với tài khoản EAS, dùng `npx eas-cli build --profile preview --platform android`. Bản cài iOS độc lập cần cấu hình ký ứng dụng với tài khoản Apple Developer.
