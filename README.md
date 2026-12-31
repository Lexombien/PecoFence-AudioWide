# PecoFence Việt hóa + AudioWide

Gom biểu tượng trên desktop vào từng khung, nhấp đúp để ẩn hoặc hiện và thêm hiệu ứng chuyển động theo nhạc. Bản cộng đồng dành cho **Windows x64**, có giao diện tiếng Việt và tiếng Anh.

**[Tải cả bộ cho Windows](https://github.com/Lexombien/PecoFence-AudioWide/releases/latest/download/PecoFence-AudioWide-Windows-x64.zip)** · [Chỉ tải AudioWide](https://github.com/Lexombien/PecoFence-AudioWide/releases/latest/download/AudioWide-3.4.0-Windows-x64.zip) · [Các bản phát hành](https://github.com/Lexombien/PecoFence-AudioWide/releases)

![Sáu hiệu ứng AudioWide chuyển động trên cùng một phổ âm thanh mô phỏng](docs/audio-wide.gif)

[**Xem đủ 40 kiểu hiệu ứng**](docs/40-hieu-ung.png) · [Hướng dẫn AudioWide](AudioWide/audio-wide/README.md) · [Hướng dẫn PecoFence](PecoFence/docs/HUONG-DAN-VI.txt)

## Khóa vị trí · AudioWide 3.4

Vào Tùy chỉnh → Phát nhạc → Khóa vị trí. Chọn Hiệu ứng, Tên bài hát, Thanh phát hoặc bấm Khóa cả 3. Khóa chỉ ngăn kéo lệch vị trí. Anh vẫn có thể tua, đổi bài và chỉnh âm lượng. Lựa chọn được lưu khi mở lại.

![Ba tùy chọn khóa vị trí](docs/locks.png)

## Hạt bay trên nhiều màn hình · 3.3

Dùng PecoFence và thư mục audio-wide trong cùng bộ tải để hạt bay được ngoài khung.

**Tùy chỉnh → Hạt bay → Lớp 1 hoặc Lớp 2 → Phạm vi**. Chọn trong khung, một màn hình hoặc tất cả. Hạt bên ngoài cho chuột bấm xuyên. Khung nhạc và thanh phát vẫn ở vị trí cũ.

## Bắt đầu

1. Tải **cả bộ** nếu chưa có PecoFence. Giải nén vào thư mục cố định có quyền ghi, đóng các trình quản lý biểu tượng desktop khác rồi chạy PecoFence\pecofence.exe. Không cần quyền quản trị.
2. Mở **Cài đặt → Công cụ → Nạp tiện ích từ máy…** và chọn thư mục **AudioWide\audio-wide** chứa plugin.json. Nếu đang nâng cấp, nạp lại thư mục mới.
3. Tạo khung tiện ích **Phổ nhạc rộng** trên desktop. Nhấp đúp **trong vùng hiệu ứng** để mở thanh điều khiển. Chọn **Tùy chỉnh → Âm thanh**.
4. Để thử ngay, bấm **Chia sẻ âm thanh** và bật **Share with system audio**. Để tự nhận tiếng loa khi đăng nhập, làm theo hướng dẫn bên dưới.

> Nhấp đúp vùng trống của desktop để ẩn hoặc hiện các khung. Nhấp đúp bên trong hiệu ứng để chỉnh riêng AudioWide. Nhấn Esc để đóng bảng đang mở.

## Tự nhận tiếng loa khi đăng nhập

<img src="docs/am-thanh.png" alt="Bảng Âm thanh có nút Mở EXE, Đổi EXE và Chia sẻ âm thanh" width="370">

- Trong tab **Âm thanh**, bấm **Chọn AudioWide-3.0.exe** rồi chọn tệp cùng tên trong **AudioWide\Am-thanh-Windows**. Chỉ cần liên kết một lần cho mỗi khung.
- Bấm **Mở bảng chọn loa**, chọn loa hoặc tai nghe, sau đó bấm **Lưu và chạy cùng Windows**. Bật **Tự động Windows**. Nếu đang dùng Hệ thống hoặc Micrô, bấm **Dùng Windows**.
- Khi kết nối thành công, bảng hiển thị **● AudioWide 3.0**. Nếu muốn khung hiện ngay khi đăng nhập, hãy bật khởi động cùng Windows cho cả PecoFence.
- Muốn đổi thiết bị, mở lại EXE và lưu lựa chọn mới. Chọn **Tắt tự chạy** trong EXE để dừng chương trình và gỡ mục tự khởi động.

Chương trình phụ dùng WASAPI để phân tích âm thanh từ đầu phát đã chọn, không ghi tệp âm thanh và không cần chia sẻ màn hình. Tên thiết bị, trạng thái và phổ tần được trả qua 127.0.0.1 ở cổng 18765 khi có yêu cầu. Chương trình khác trên cùng máy cũng có thể yêu cầu dữ liệu này. **Hệ thống** dùng hộp chia sẻ của WebView và cần xác nhận mỗi phiên. **Micrô** là nguồn thu riêng do người dùng bật.

## Tùy chỉnh AudioWide 3.4

| Muốn chỉnh | Mở tab |
| --- | --- |
| Chọn cột, sóng, vòng, viền hoặc hiệu ứng nền | Hiệu ứng |
| Đặt dải tần, độ rộng và khoảng cách cột, bật bắt nhịp nhanh hoặc hạ mượt | Âm thanh |
| Đổi chữ, gradient, vị trí và nền của tên bài hát | Màu & chữ |
| Đặt nền khung hoặc ảnh bên trong hình, bật ảnh nảy theo bass | Ảnh nền |
| Phối hai lớp hạt, chọn trong 14 kiểu và chỉnh tốc độ theo nhạc | Hạt bay |

## Lưu ý trước khi sử dụng

- Bản portable lưu dữ liệu trong thư mục config cạnh PecoFence. Sao lưu cấu hình cũ trước khi thay phiên bản. Cửa sổ cài đặt và tiện ích web cần Microsoft Edge WebView2 Runtime.
- Các EXE của bản cộng đồng chưa ký số. Có thể đối chiếu mã SHA-256 trong [trang phát hành](https://github.com/Lexombien/PecoFence-AudioWide/releases/latest).
- Trình cập nhật bên trong PecoFence trỏ đến dự án gốc. Cài bản chính thức có thể thay thế giao diện Việt hóa. Hãy lấy bản cộng đồng mới ở trang phát hành bên trên.
- Nút **Code → Download ZIP** trên GitHub tải mã nguồn. Các gói chạy sẵn nằm trong **Releases**.

## Mã nguồn và ghi công

Bản cộng đồng do [Lexombien](https://github.com/Lexombien) chia sẻ, độc lập với nhóm phát triển gốc.

- [PecoFence](PecoFence) dựa trên [DayuanJiang/PecoFence v0.5.7](https://github.com/DayuanJiang/PecoFence/releases/tag/v0.5.7). Bản này đặt tiếng Việt làm mặc định và giữ tiếng Anh.
- [AudioWide](AudioWide/audio-wide) phát triển từ [Audio Visualizer 1.1.2 của sxk-sxk](https://github.com/DayuanJiang/PecoFence-plugins/tree/d0755ddd37e3e0dc1df4fce132d58219243c13f7/plugins/audio-visualizer).
- [Chương trình âm thanh Windows](AudioWide/Am-thanh-Windows) viết bằng Rust. Xem [hướng dẫn biên dịch](docs/BUILD.md), [giấy phép Apache 2.0](LICENSE) và [ghi nhận tác giả](NOTICE).

## English

[Download the Windows x64 bundle](https://github.com/Lexombien/PecoFence-AudioWide/releases/latest/download/PecoFence-AudioWide-Windows-x64.zip) or [AudioWide only](https://github.com/Lexombien/PecoFence-AudioWide/releases/latest/download/AudioWide-3.4.0-Windows-x64.zip). Extract the archive, start PecoFence and switch to English in **Cài đặt → Chung → Ngôn ngữ hiển thị**. Load the **AudioWide\audio-wide** folder under **Settings → Tools**, then double-click the visualizer to open its controls. See the [English guide](AudioWide/audio-wide/README.md#english) for automatic audio and styling. This unofficial build is unsigned.

Under Customize → Playback → Position locks, lock the effect, song title and playback bar individually or together. Seeking and volume remain available. Locks persist across restarts.
