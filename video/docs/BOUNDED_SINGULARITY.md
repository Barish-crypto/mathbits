# Bounded Singularity — vòng tự cải thiện có phanh

MathBits đã có singularity engine (lập wave plan theo target, allowlist,
apply, metrics/rollback, baseline). Bounded Singularity là lớp phanh chặt
hơn nằm trên M8.11: biến bằng chứng thất bại thật thành đề xuất cải thiện
kiểm chứng được, thay vì tự sửa code vô hạn.

## Lát 1 (hiện tại): đề xuất trước, chưa tự áp dụng

1. **Intake:** job FAILED/BLOCKED, QAReport issues của vòng cuối, repair
   không resolved, format đủ mẫu nhưng completion thấp → gom cụm nguyên
   nhân lặp lại, đếm tần suất, gắn evidence refs tới job/report thật.
2. **Proposal:** một giả thuyết duy nhất, thay đổi chỉ trong allowlist hẹp
   theo bề mặt (timing/font/overlay/format/render params), dự đoán cải
   thiện đo được, kế hoạch kiểm chứng (test + golden topics + QA score),
   điều kiện rollback.
3. **Validator cứng:** chạm quality gate/test/secret/auth/publish/claim,
   thiếu bằng chứng lặp lại, nhiều giả thuyết, vượt trần (3 vòng, 0 USD,
   30 phút, 3 đề xuất/ngày) đều bị từ chối. Không có override.
4. **Ledger:** `data/m811_bounded_singularity_ledger.json` lưu đề xuất,
   trạng thái proposed/rejected/approved/applied/rolled_back, điểm QA
   trước/sau. Duyệt/từ chối qua dashboard M8.11 hoặc API
   `/api/v1/autonomous-creator/bounded-singularity`.
5. **Áp dụng vẫn qua người:** đề xuất được duyệt chưa tự commit code.
   Muse/Abigail áp dụng, chạy kiểm chứng, ghi điểm sau vào ledger;
   thua thì rollback và ghi rolled_back.

## Luật cứng

- Không tự sửa thước đo: quality gate, test, golden topics nằm ngoài
  allowlist. Muốn xanh thì sửa code, không sửa test cho qua.
- Claim đã kiểm chứng bị khóa: đề xuất không đổi nội dung claim.
- Không tự đăng bài, không tự tiêu tiền, không đụng secret/auth.
- Cụm học thuật/audio/packaging không tự sinh đề xuất — cần người phân
  tích thay vì đoán mò.

## Đường nâng quyền dần

Chỉ nới quyền khi đề xuất chứng minh đúng nhiều vòng liên tiếp trong
ledger (dự đoán khớp điểm sau, không rollback):

1. Lát 1: đề xuất + duyệt tay (hiện tại).
2. Lát 2: tự áp dụng trong môi trường cô lập, chạy test/golden/QA,
   báo cáo kết quả, vẫn chờ duyệt để vào main.
3. Lát 3: tự áp dụng lớp sửa hẹp nhất (font/timing/overlay) khi tỉ lệ
   đề xuất đúng vượt ngưỡng đã thỏa thuận, vẫn có trần và rollback tự động.
4. Không bao giờ tự nới: cổng chất lượng, test, đăng bài, chi tiêu,
   secret — các quyền này ở lại với Abigail.
