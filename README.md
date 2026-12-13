# ⚔️ STEEL WARRIOR - Bot Quản Lý & Bảo Vệ Server Toàn Diện (v2.0)

## Tính năng chính
1. **Thông báo VIP & Thăng hạng (`vip.js`)**:
   - Tự động gửi Embed cảm ơn + tag thông báo khi cấp role **VIP 1 → VIP 10**.
   - Tự nhận diện khi thành viên **thăng hạng VIP** (ví dụ VIP 3 ➜ VIP 5).
   - Bảng vinh danh `/topvip` và chào mừng thành viên mới (tùy chọn trong `config.js`).
2. **Tự động ngồi phòng Voice 24/7 (`voice.js`)**:
   - Tự vào phòng Voice `1581407420108906688`, tự kết nối lại nếu rớt mạng.
3. **Nhật ký hoạt động (`logger.js`)**:
   - Ghi toàn bộ log (cấp VIP, xóa tin, mute, chống spam, anti-nuke, bot khởi động/tắt/lỗi) vào kênh `1581753361064009858`.
4. **Lọc từ cấm & Thang phạt tăng dần (`moderation.js`, `badwords.js`)**:
   - Chặn hơn 630 từ/cụm từ cấm ở mọi kênh (trừ room chat war `1581405757990113465`), bắt cả khi sửa tin nhắn.
   - Lần 1: Xóa + nhắc nhở | Lần 2: Mute 1 phút | Lần 3: Mute 1 tiếng | Lần 4+: Mute 24 giờ.
   - Tự động giảm 1 lần vi phạm sau mỗi 7 ngày không tái phạm.
5. **Chống Spam, Link Lừa Đảo & Chống Raid (`protection.js`)**:
   - Chặn spam tin nhắn nhanh, spam lặp nội dung, tag `@everyone/@here` trái phép, tag hàng loạt (≥ 5 người).
   - Chặn link mời Discord server khác (link của chính server vẫn cho phép) và link scam (free nitro, steam giả...).
   - Tự động bật chế độ **Chống Raid** khi có ≥ 8 người tràn vào trong 10 giây + chặn tài khoản mới tạo dưới 3 ngày.
6. **Anti-Nuke Mức Cao Nhất (`antinuke.js`)**:
   - Theo dõi Audit Log thời gian thực: xóa kênh, tạo kênh, xóa role, tạo role, ban/kick hàng loạt, prune, tạo webhook lạ, tự ý add bot lạ, cấp quyền nguy hiểm (`Administrator`, `ManageGuild`, `ManageRoles`, `ManageChannels`, `BanMembers`...), đổi tên server.
   - Tự động gỡ toàn bộ role + mute (hoặc ban) kẻ phá hoại, ban bot lạ, xóa webhook lạ.
   - **Tự động khôi phục lại kênh & role vừa bị xóa** (kèm phân quyền và trả lại role cho thành viên) và gỡ ban cho người bị ban oan.

## Danh sách lệnh Slash Commands
- `/topvip` — Xem bảng vinh danh VIP của server.
- `/test-vip` — Gửi thử thông báo VIP.
- `/canhcao xem @member` | `/canhcao reset @member` — Xem hoặc xóa số lần vi phạm.
- `/tucam them` | `/tucam xoa` | `/tucam kiemtra` | `/tucam danhsach` — Thêm/bớt/kiểm tra từ cấm ngay trên Discord.
- `/whitelist them` | `/whitelist xoa` | `/whitelist danhsach` — Quản lý người được tin tưởng (chỉ **Chủ server** mới thêm/xóa được).
- `/lockdown bat` | `/lockdown tat` — Khóa / mở chat toàn bộ server khi khẩn cấp.
- `/raidmode bat` | `/raidmode tat` — Bật / tắt chế độ chống raid thủ công.
- `/trangthai` — Xem thời gian chạy, độ trễ, chế độ lưu dữ liệu và trạng thái bảo vệ.

## Quyền bắt buộc cho Bot để Anti-Nuke hoạt động mạnh nhất
1. Cấp quyền **Administrator (Quản trị viên)** cho role của bot (để đọc Audit Log, gỡ role kẻ phá, khôi phục kênh/role, xóa webhook, mute/ban).
2. **QUAN TRỌNG NHẤT:** Trong **Cài đặt Máy chủ → Vai trò (Roles)**, kéo **role của bot lên vị trí CAO NHẤT** (trên cả role Admin khác). Trong Discord, bot chỉ xử lý được những người có role nằm **dưới** role của bot!
3. Nếu muốn lưu dữ liệu vĩnh viễn qua các lần Render khởi động lại, thêm biến môi trường `MONGODB_URI` trên Render (nếu chưa có thì bot vẫn tự chạy bình thường bằng file `data.json`).
