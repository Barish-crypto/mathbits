# Vận hành MathBits tại Muse và máy Windows

Tài liệu này dành cho chủ dự án. Nguyên tắc hiện tại: sửa và kiểm chứng tại Muse,
máy Windows chỉ `git pull` bản đã duyệt rồi bấm CREATE nếu muốn tạo trên máy đó.
Đăng TikTok luôn cần đồng ý riêng; auto-publish mặc định tắt
(`M811_TIKTOK_AUTO_PUBLISH=1` mới bật, không tự bật).

## 1. Chạy tại Muse

Repo tại `~/workspace/projects/mathbits`. Server API cổng 3000, dashboard cổng
3002 trên máy Muse (đã kiểm chứng health và trang `/create` trả HTTP 200).
Data/credits tại Muse tách riêng với máy Windows.

Chạy tay khi cần:

```bash
cd ~/workspace/projects/mathbits/video/server
npm install
PORT=3000 npx tsx src/index.ts
# Health: http://127.0.0.1:3000/health

cd ~/workspace/projects/mathbits/video/dashboard
npm install
BACKEND_URL=http://127.0.0.1:3000 npm run dev -- -p 3002
# UI: http://127.0.0.1:3002/create
```

## 2. Pull về máy Windows

Repo trên máy Windows ở `C:\Project`, dashboard trong `C:\Project\video`.
Trước khi bấm CREATE luôn pull bản mới nhất:

```powershell
cd C:\Project
git pull
```

Chạy trên Windows bằng `video/MO-DASHBOARD.bat` (API 3000, dashboard
http://127.0.0.1:3002), hoặc chạy tay theo `video/README.md` (dashboard dev 3001). Nếu `git pull` báo file local bị sửa chặn pull, xem
`git status` trước; không `git add -A` khi chưa hiểu các file deleted/modified,
đặc biệt thư mục `trade/` không thuộc luồng video.

## 3. Giọng đọc thật (edge-tts)

Không có edge-tts thì job thoại+nhạc tự hạ cấp Format C xuống Format B
music-only trước render, dashboard báo rõ; job voice-only dừng sớm kèm hướng dẫn.
Muốn thoại thật, cài trên máy chạy server:

```powershell
pip install edge-tts
```

Voice mặc định `vi-VN-HoaiMyNeural` (đổi qua `EDGE_TTS_VOICE_VI` trong `.env`).
Preflight synth thử trước compose/render nên provider hỏng không còn render dài
rồi mới fail QA.

## 4. Job FAILED / SAVING

- Video render xong và QA xong thì bước phụ khi lưu (knowledge, OCR, cover)
  timeout chỉ thành cảnh báo, job vẫn COMPLETED và dashboard hiện video.
- Job cũ bị FAILED ở SAVING nhưng MP4 còn trên đĩa được khôi phục artifact khi
  tải danh sách job, kèm cảnh báo `RECOVERED_RENDERED_VIDEO`.
- Kiểm tra tay file trên Windows:
  `C:\Project\video\server\data\m811_autonomous\artifacts\<job_id>\experience.mp4`
- Restart server: job dở dang thành FAILED (`RECOVERY_BACKEND_RESTART`),
  job chờ clarification giữ lock. Bấm CREATE để chạy job mới.

## 5. Dọn artifact

Output job cũ `P1_1_artifacts`, `P1_2_artifacts`, `P1_3_artifacts`,
`P2_artifacts` đã bị gỡ khỏi git và bị `.gitignore` chặn. Thư mục còn trên
ổ đĩa là file untracked, xoá tay trong `C:\Project\video` bằng Git Bash:

```bash
rm -rf P1_1_artifacts P1_2_artifacts P1_3_artifacts P2_artifacts
```

Không xoá `trade/` và `shipper/`: đó là dự án khác, không thuộc luồng CREATE.

## 6. Xử lý sự cố nhanh

| Triệu chứng | Kiểm tra |
|---|---|
| Dashboard trắng/không tải | API health `http://127.0.0.1:3000/health`; dashboard đúng cổng (Windows bat 3002, dev tay 3001, Muse 3002); `BACKEND_URL` trỏ đúng API |
| CREATE bị khóa/kẹt | Job cũ còn active hoặc chờ clarification; restart server khôi phục job dở thành FAILED, giữ lock clarification |
| Video không có thoại | edge-tts chưa cài hoặc preflight fail; xem mục 3, job đã hạ cấp music-only có chủ đích |
| QA repair, chưa publishable | Đọc mã lỗi trong QAReport trên dashboard; không đăng khi còn error, gửi artifact cho Muse sửa pipeline |
| Hết credits hiển thị 0/30 | Credits tại Muse và Windows tách riêng; credit gate có thể đang tắt, đọc dòng trạng thái SaaS trên dashboard |
| `git pull` bị chặn | `git status` xem file local; không `git add -A` khi chưa hiểu, nhất là `trade/` deleted |
| Cổng bị chiếm | Đổi cổng dashboard (`-p`) và giữ `BACKEND_URL` trỏ API 3000 |

## 7. Quy tắc làm việc

- Không commit/push khi chủ dự án chưa duyệt diff; full suite chạy trọn trước commit.
- Không render/đăng video thay chủ dự án khi chưa được yêu cầu rõ.
- Chữ trên màn hình phải sát visual; phần tử cụ thể (mây, trời, sét...) phải có
  hình pictogram thật, không hộp chữ ghi tên.
- ScrapeCreators tối đa 100 credit tổng, mỗi đợt research duyệt riêng.
