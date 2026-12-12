# Quy chuẩn giao diện mobile

Áp dụng cho ứng dụng Android và bản demo web. Nguồn: bộ quy tắc UI do chủ dự án cung cấp ngày 12/12/2026.

## Token

- Khoảng cách: 4, 8, 12, 16, 24, 32, 48 dp; lề màn hình 16 dp.
- Chữ: caption 12, ghi chú 13, nội dung 14/16, tiêu đề 20/24, số liệu chính 32 sp. Độ đậm dùng 400, 500, 700. Nội dung và thời gian để thường; tiêu đề và số tiền chính mới in đậm.
- Màu: chữ chính `#19243c`, chữ phụ `#596579`, màu tương tác `#245ddc`, lỗi `#c23543`, nền `#edf3ff`, viền `#dce5f3`.
- Bo góc: chip 8, điều khiển 12, card 16, sheet 24 dp.
- Vùng chạm tối thiểu: Android 48×48 dp, iOS 44×44 pt. Thanh điều hướng Android khoảng 80 dp, nhãn ít nhất 11 sp.

## Thành phần

- Nút chính nền xanh, nút phụ nền trắng viền xanh, hành động xoá màu đỏ. Có trạng thái nhấn, vô hiệu và đang tải. Khi tải, spinner thay chữ và kích thước nút giữ nguyên.
- Ô nhập có label ở trên; viền 1 dp khi bình thường, 2 dp màu xanh khi focus, viền đỏ và dòng lỗi khi sai. Ô vô hiệu giảm độ đậm.
- Danh sách hai dòng cao ít nhất 64 dp. Nội dung có thể tăng chiều cao khi cỡ chữ hệ thống tăng.
- Ưu tiên một hành động chính rõ ràng trên mỗi màn; các hành động còn lại dùng nút phụ hoặc nút chữ.

Các giá trị dùng chung được khai báo ở `src/design.ts` và `src/ui.tsx`.
