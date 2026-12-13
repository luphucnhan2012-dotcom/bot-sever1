# ⚔️ STEEL WARRIOR - Bot Quản Lý, Đặc Quyền Đại Gia & Bảo Vệ Toàn Diện (v3.0)

## Toàn bộ tính năng của Bot
1. **🪪 Thẻ Căn Cước Chiến Binh (`/hoso`, `/profile`)**:
   - Tự động tính điểm hoạt động Chat & giờ đàm đạo Voice, thăng quân hàm từ **Tân Binh ➜ Chiến Thần Bất Bại**.
   - Hiển thị Thân phận (Chủ server / Thượng Đế VIP / Chiến Binh), Danh hiệu riêng, Khẩu hiệu xuất hiện, Hồ sơ kỷ luật và Thứ hạng toàn server.
2. **📢 Bảng Thông Báo Chuyên Nghiệp dưới tên Bot (`/thongbao`)**:
   - Mở biểu mẫu nhập liệu nhiều dòng ngay trên Discord (Tiêu đề, Nội dung, Link Ảnh/GIF, Mã màu Hex) + tùy chọn tag `@everyone`, `@here` hoặc Role.
3. **👑 Đặc Quyền "Đại Gia" cho VIP cao (`VIP 5 → VIP 10` — `/dacquyen`)**:
   - `/dacquyen role`: Tự tạo và đổi Tên + Màu Role độc quyền của riêng mình (bot tự kéo lên trên VIP 10 để nổi màu tên).
   - `/dacquyen loichao`: Cài khẩu hiệu giá lâm khi bước vào phòng Voice đông người hoặc xuất hiện trên kênh chat.
   - Tự động thả biểu tượng `👑` tôn vinh dưới tin nhắn của Đại Gia VIP 8–10.
4. **🗳️ Bầu Chọn Có Thanh Phần Trăm & Ưu Tiên Phiếu VIP (`/binhchon`)**:
   - Thanh tiến trình `████████░░░░` nhảy trực tiếp khi bấm nút.
   - Hệ số **Phiếu Đại Gia**: Dân thường `x1` • VIP 1–4 `x2` • VIP 5–7 `x3` • VIP 8–10 & Chủ Server `x5`.
5. **🎭 Chống Giả Mạo Chủ Server & Admin (`impersonation.js`)**:
   - Phát hiện kẻ nhái tên Chủ Server / Admin / Whitelist (kể cả trò bỏ dấu, chèn chấm/gạch, đổi số `0->o`, `1->i`, `4->a`...) → tự ép đổi biệt danh thành `⚠️ Nghi Vấn Giả Mạo` và báo động đỏ kèm ping Chủ server ở kênh Log.
6. **🧠 AI "Quản Gia Hổ Báo" Biết Nhìn Mặt Đặt Tên (tag `@bot`, reply bot hoặc `/hoi`)**:
   - Gặp Chủ Server & Đại Gia VIP cao: Cung kính một dạ hai vâng gọi *"Lão Đại"*, *"Thượng Đế"*.
   - Gặp Dân Thường chưa nạp VIP: Đóng vai Quản Gia Hổ Báo cà khịa cực mặn (đặc biệt gắt khi ở Room Chat War) nhưng vẫn giải đáp thông minh!
   - Hoạt động ngay lập tức với **Não Quản Gia Nội Bộ**, và nếu thêm biến `GEMINI_API_KEY` (miễn phí tại Google AI Studio) trên Render thì tự động kích hoạt **Gemini 2.5 Flash AI**.
7. **🌡️ "Nhiệt Kế Hóng Biến" Room Chat War (`/nhietke`)**:
   - Tự động đo tốc độ tin nhắn ở Room Chat War `1581405757990113465`. Khi tốc độ vọt lên mức 🔥 Nóng (≥15 tin/phút) hoặc 🌋 Đại Chiến (≥30 tin/phút) từ ≥2 người, bot tự phát loa sang kênh sảnh chung kèm nút bấm lao thẳng vào hóng biến!
8. **Hệ thống cốt lõi**:
   - Thông báo & Thăng hạng **VIP 1 → VIP 10** + `/topvip`.
   - Ngồi canh phòng Voice 24/7 (`1581407420108906688`).
   - Lọc 634 từ cấm (4 mức phạt + tự giảm sau 7 ngày), Chống Spam/Scam/Link mời, Chống Raid, **Anti-Nuke tự khôi phục kênh & role**, Kênh Log (`1581753361064009858`).
