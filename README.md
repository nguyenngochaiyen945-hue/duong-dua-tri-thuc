# ĐƯỜNG ĐUA TRI THỨC – THỬ THÁCH ĐẢO KỲ QUÁI

Trò chơi giáo dục đua vượt chướng ngại vật trực tuyến cho cả lớp (45–60 học sinh). Mỗi học sinh tự điều khiển một nhân vật hoạt hình trên những hòn đảo bay 3D; tại mỗi **trạm tri thức** nhân vật đứng an toàn trong khi học sinh trả lời câu hỏi trên thiết bị của mình. Trả lời đúng thì **cổng tri thức** mở ngay và nhận thêm gợi ý hay vật phẩm; chưa đúng thì xem giải thích, cổng mở sau vài giây, **không ai bị loại**.

Toàn bộ nhân vật (linh vật “Hạt Giống Tri Thức” với trang phục, tóc, mũ, phụ kiện tùy chọn), đường đua, chướng ngại vật, giao diện, nhạc nền và hiệu ứng âm thanh đều được tạo bằng mã nguồn trong dự án – không dùng tài nguyên của trò chơi thương mại nào. Phông chữ Baloo 2 và Nunito dùng giấy phép SIL Open Font License.

## Tính năng chính

| Phần | Nội dung |
|---|---|
| Giáo viên | Đăng ký/đăng nhập; ngân hàng câu hỏi theo môn, khối lớp, chủ đề, bài học; tạo, sửa, xóa, nhân bản; xem trước |
| 12 dạng câu hỏi | Một đáp án, nhiều đáp án, đúng/sai, tình huống nhiều ý Đ/S, trả lời ngắn, điền khuyết, nối cặp, kéo thả, sắp xếp, chọn vị trí trên hình, âm thanh/video, tự luận (giáo viên chấm) |
| Nhập hàng loạt | Excel, CSV, Word hoặc dán văn bản; có tệp mẫu |
| 5 vòng đua | Búa khổng lồ • Cây cầu bí ẩn (đúng: gợi ý ô an toàn) • Cơn mưa bóng khổng lồ (đúng: khiên hoặc giày tốc độ) • Mê cung biến hình (đúng: bản đồ + cửa bí mật) • Chạm đến vương miện (leo tháp). Giáo viên chọn vòng, thứ tự và số câu mỗi vòng |
| Điều khiển | Máy tính: W A S D / phím mũi tên, Space nhảy, Q lao người, E dùng vật phẩm, kéo chuột xoay camera. Điện thoại: cần điều khiển ảo + nút. Chế độ tự động điều khiển cho học sinh khó thao tác |
| Vật lý | Va chạm thật, sàn di động mang nhân vật theo, búa/bóng/cánh quạt hất văng, rơi thì quay lại điểm kiểm tra (không trừ điểm) |
| 9 vật phẩm | Giày tốc độ, khiên bong bóng, lò xo, đồng hồ thần kỳ, cổng dịch chuyển, nam châm, hộp quà, đôi cánh, vé hồi sinh – không mua bằng tiền thật, không ảnh hưởng điểm kiến thức |
| 12 sự kiện bất ngờ | Gà khổng lồ, lốc xoáy, mưa bong bóng, mưa vàng, búa tăng tốc, bóng zíc zắc, cầu vồng, sàn vỡ, trọng lực thấp, thu nhỏ – phóng to, vỏ chuối, mê cung xoay |
| Phòng chơi | Mã 6 số, link, mã QR phóng to; không cần tài khoản học sinh; khóa phòng, tạm dừng, tiếp tục, bỏ qua vòng, kết thúc; vào lại không mất tiến trình |
| Chế độ | Cá nhân, Đồng đội, Cả lớp hợp sức (cầu vồng đoàn kết), giáo viên điều khiển từng câu hoặc tự động, tự luyện một mình (link tự học) |
| Điểm | Điểm kiến thức (mặc định 100 điểm/câu, có điểm từng phần và thưởng tốc độ) tách riêng hoàn toàn với điểm đường đua; bảng xếp hạng chỉ hiện nhóm dẫn đầu |
| Trình chiếu | Toàn màn hình, QR lớn, số học sinh; xem toàn cảnh / nhóm dẫn đầu / nhóm phía sau; câu hỏi, đồng hồ, số bạn đã trả lời, biểu đồ đáp án, đáp án và giải thích; bục vinh quang; lễ trao giải với danh hiệu |
| Báo cáo | Theo học sinh, theo câu, theo mức độ, câu sai nhiều, theo đội, thành tích đường đua, biểu đồ; xuất Excel / CSV / PDF; lịch sử |

## Chạy trên máy tính

Yêu cầu **Node.js 22.13 trở lên** (dùng SQLite tích hợp sẵn – không cần cài cơ sở dữ liệu).

```bash
npm install
```

```bash
npm start
```

Mở `http://localhost:3000`:

- Giáo viên: `http://localhost:3000/giao-vien` → đăng ký tài khoản (tự có sẵn một bộ câu hỏi mẫu đủ 12 dạng) → **Tạo phòng chơi** → chọn vòng đua → màn hình trình chiếu mở ra.
- Học sinh: quét mã QR hoặc vào `http://<địa-chỉ-máy>:3000/play` rồi nhập mã phòng.

Học sinh dùng điện thoại trong cùng mạng Wi-Fi có thể vào bằng địa chỉ IP của máy giáo viên (ví dụ `http://192.168.1.20:3000`). Để có link dùng được ở mọi nơi, hãy triển khai lên Internet như hướng dẫn dưới đây.

## Đưa lên Internet (có link thật)

Trò chơi cần **một máy chủ chạy liên tục** (Node.js + WebSocket) và **ổ đĩa bền vững** để lưu cơ sở dữ liệu. Các dịch vụ chỉ chứa trang tĩnh (GitHub Pages, Netlify…) không chạy được.

### Cách 1 – Render (render.com)

1. Đưa thư mục dự án lên một kho GitHub.
2. Trên Render chọn **New → Blueprint**, chọn kho vừa tạo. Tệp `render.yaml` đã cấu hình sẵn máy chủ, ổ đĩa 1 GB tại `/var/data` và khóa bí mật.
3. Sau khi triển khai xong, link có dạng `https://duong-dua-tri-thuc.onrender.com`.

Gói miễn phí của Render không có ổ đĩa bền vững và tự tắt khi không dùng, nên dữ liệu có thể mất – hãy dùng gói có ổ đĩa (Starter) cho lớp học thật.

### Cách 2 – Railway (railway.app)

1. **New Project → Deploy from GitHub repo**.
2. Thêm **Volume**, gắn vào đường dẫn `/data`.
3. Đặt biến môi trường `DATA_DIR=/data`, `NODE_ENV=production`, `TOKEN_SECRET=<chuỗi ngẫu nhiên dài>`.
4. Mở **Settings → Networking → Generate Domain** để lấy link.

### Cách 3 – Máy chủ riêng / VPS bằng Docker

```bash
docker build -t duong-dua-tri-thuc .
```

```bash
docker run -d --name duong-dua -p 3000:3000 -v duong-dua-data:/data -e PUBLIC_URL=https://ten-mien-cua-ban.vn --restart unless-stopped duong-dua-tri-thuc
```

Đặt Nginx/Caddy phía trước để có HTTPS. Với Nginx cần bật chuyển tiếp WebSocket:

```nginx
location / {
  proxy_pass http://127.0.0.1:3000;
  proxy_http_version 1.1;
  proxy_set_header Upgrade $http_upgrade;
  proxy_set_header Connection "upgrade";
  proxy_set_header Host $host;
  proxy_set_header X-Forwarded-Proto $scheme;
}
```

### Biến môi trường

| Biến | Ý nghĩa | Mặc định |
|---|---|---|
| `PORT` | Cổng máy chủ | `3000` |
| `PUBLIC_URL` | Địa chỉ công khai dùng để tạo link và mã QR (nên đặt khi chạy sau proxy/tên miền) | Tự nhận từ yêu cầu |
| `DATA_DIR` | Thư mục lưu CSDL và tệp tải lên – phải là ổ đĩa bền vững | `./data` |
| `DB_FILE` | Đường dẫn tệp CSDL SQLite (nếu muốn đặt riêng) | `DATA_DIR/duongdua.db` |
| `TOKEN_SECRET` | Khóa bí mật mã hóa phương án trả lời | Tự tạo và lưu trong `DATA_DIR/.token-secret` |
| `NODE_ENV` | Đặt `production` để bật bộ nhớ đệm tệp tĩnh | – |

Sao lưu dữ liệu: sao chép thư mục `DATA_DIR` (tệp `duongdua.db*` và thư mục `uploads/`).

## Kiểm thử

```bash
npm test
```

Kiểm thử nhanh toàn hệ thống trên CSDL tạm: tài khoản, phân quyền, chấm điểm cả 12 dạng câu hỏi, câu hỏi gửi học sinh không chứa đáp án, nhập Excel/CSV/Word, tự học, một cuộc đua đủ 5 vòng qua Socket.IO (cổng mở đúng luật, chặn dịch chuyển gian lận), kết nối lại, báo cáo và xuất tệp.

```bash
npm run loadtest -- http://localhost:3000 60
```

Kiểm thử tải: một giáo viên và 60 học sinh mô phỏng chạy vật lý nhân vật thật qua cả 5 vòng trên máy chủ đang chạy (rơi và hồi sinh, giẫm ô cầu, nhặt vàng, dùng vật phẩm, sự kiện, tạm dừng, rớt mạng – kết nối lại, gửi đáp án hai lần, thử gian lận vị trí). Học sinh mô phỏng chỉ tồn tại trong bài kiểm thử, phòng chơi thật không bao giờ có người chơi ảo.

```bash
node tests/sim-course.js
```

Mô phỏng vật lý: kiểm tra mọi vòng đua (nhiều hạt giống ngẫu nhiên) đều có thể vượt qua tới đích.

## Bảo mật & quyền riêng tư

- Đáp án đúng không bao giờ được gửi tới thiết bị học sinh trước khi công bố: phương án được mã hóa (HMAC) và xáo trộn theo từng phòng; máy chủ tự chấm điểm, kiểm soát thời gian, chống gửi lại.
- Máy chủ kiểm tra mọi vị trí nhân vật (tốc độ, giới hạn đường đua, cổng chưa mở), mọi lượt nhặt vàng, dùng vật phẩm và chạm vương miện.
- Chỉ giáo viên chủ phòng (đăng nhập bằng cookie httpOnly) mới điều khiển được phòng, xem báo cáo, chấm tự luận.
- Mật khẩu được băm bằng bcrypt; đăng nhập có giới hạn số lần thử.
- Học sinh chỉ cần nhập tên (mã học sinh không bắt buộc). Bảng xếp hạng chỉ hiển thị nhóm dẫn đầu; mỗi học sinh xem kết quả riêng trên thiết bị của mình.

## Cấu trúc thư mục

```
server/          Máy chủ Express + Socket.IO
  index.js       API, trang, sự kiện thời gian thực
  db.js          Cơ sở dữ liệu SQLite
  questions.js   12 dạng câu hỏi: kiểm tra, ẩn đáp án, chấm điểm
  importer.js    Nhập Excel / CSV / Word, tạo tệp mẫu
  reports.js     Báo cáo, xuất Excel / CSV / PDF
  game/          Luật cuộc đua: phòng, vòng, trạm, cổng, vật phẩm, sự kiện
public/          Giao diện
  index.html     Trang chủ
  teacher.html   Khu vực giáo viên (/giao-vien)
  host.html      Màn hình trình chiếu (/trinh-chieu)
  play.html      Thiết bị học sinh (/play)
  solo.html      Tự học (/tu-hoc)
  js/shared/     Đường đua + vật lý dùng chung cho trình duyệt và máy chủ
  js/game3d/     Đồ hoạ 3D (Three.js): nhân vật, đường đua, hiệu ứng
  js/audio.js    Nhạc nền và hiệu ứng âm thanh tổng hợp bằng WebAudio
tests/           Kiểm thử nhanh và kiểm thử tải
```

## Lưu dữ liệu lâu dài trên gói miễn phí (Neon)

Gói Free của Render xóa ổ đĩa mỗi khi máy chủ khởi động lại. Đặt biến môi trường `DATABASE_URL` là chuỗi kết nối PostgreSQL (ví dụ dự án miễn phí trên neon.tech):
máy chủ sẽ tải bản sao lưu về khi khởi động, sao lưu mỗi 10 giây khi có thay đổi và sao lưu lần cuối trước khi tắt (`server/persist.js`, bảng `dd_files`).
Nếu không đọc được bản sao lưu cũ, máy chủ vẫn chạy nhưng tắt sao lưu để không ghi đè dữ liệu cũ.
