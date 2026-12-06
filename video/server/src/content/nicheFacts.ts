/**
 * Local spoken fact banks — practical claims without fabricated statistics.
 * Used when FreeLLM research is unavailable (AGENT_LLM=off / free offline).
 */
export function nicheSpokenFacts(topic: string, language: string, niche?: string): string[] {
  const vi = language.toLowerCase().startsWith("vi");
  const blob = `${niche || ""} ${topic}`.toLowerCase();

  if (/wasm|webassembly|javascript|loop|hiệu năng|performance|typescript|http|cache/.test(blob)) {
    return vi
      ? [
          "WebAssembly chạy gần native hơn JavaScript thuần khi vòng lặp tính toán nặng và được biên dịch sẵn.",
          "Giữ phần I/O và DOM ở JavaScript; chỉ đẩy hot loop sang WASM để tránh chi phí chuyển dữ liệu không cần thiết.",
          "Đo thời gian trước và sau khi chuyển vòng lặp — đừng tin cảm giác, tin số đo trên máy bạn.",
        ]
      : [
          "WebAssembly can beat plain JavaScript on heavy numeric loops when the code is precompiled.",
          "Keep DOM and I/O in JavaScript; move only hot loops into WASM to avoid costly data shuttling.",
          "Measure before and after — trust timings on your machine, not vibes.",
        ];
  }

  if (/sleep|ngủ|debt|brain|health|fact|khoa học/.test(blob)) {
    return vi
      ? [
          "Sleep debt tích tụ khi bạn ngủ thiếu nhiều đêm liên tiếp — cơ thể không 'trả hết' chỉ bằng một đêm dài cuối tuần.",
          "Một đêm ngủ đủ hơn giúp tỉnh táo ngày hôm sau rõ hơn là cố thức khuya rồi bù cuối tuần.",
          "Giữ giờ ngủ ổn định giúp nhịp sinh học dễ bắt lại hơn thay đổi giờ thất thường.",
        ]
      : [
          "Sleep debt builds across consecutive short nights — one long weekend sleep rarely clears it all.",
          "One solid night usually beats late nights plus a weekend catch-up for next-day alertness.",
          "A steady sleep schedule helps circadian rhythm more than irregular late nights.",
        ];
  }

  if (/cursor|agent|review|code|tool|product|workflow|saas/.test(blob)) {
    return vi
      ? [
          "Agent review local hữu ích nhất khi bạn đưa diff nhỏ và hỏi lỗi cụ thể thay vì 'review hết repo'.",
          "Chạy agent trên thay đổi vừa commit giúp bắt bug sớm trước khi merge.",
          "Kết hợp checklist của bạn (null check, auth, edge case) với gợi ý của agent — đừng tin mù.",
        ]
      : [
          "Local agent review works best on a small diff with a specific ask — not 'review the whole repo'.",
          "Running an agent on a just-committed change catches bugs earlier, before merge.",
          "Pair your own checklist (nulls, auth, edge cases) with the agent — never trust blindly.",
        ];
  }

  if (/mua|ví|tiền|chi tiêu|cafe|cần gấp|24 giờ|shopping|spend|budget/.test(blob)) {
    return vi
      ? [
          "Rule 24 giờ: muốn mua đồ 'cần gấp' thì ghi vào notes và chờ đến ngày mai — hầu hết cơn gấp tự tắt.",
          "Trước khi bấm mua, viết một câu lý do; sáng hôm sau nếu lý do vẫn vững mới mua.",
          "Cafe mang đi mỗi ngày trông rẻ, nhưng cộng cả tháng thường đắt hơn gói tự pha có chủ đích.",
        ]
      : [
          "24-hour rule: park 'urgent' buys in notes until tomorrow — most urges fade.",
          "Before checkout, write one reason; buy only if it still holds the next morning.",
          "Daily takeaway coffee looks cheap; monthly it often beats a deliberate home brew kit.",
        ];
  }

  return vi
    ? [
        `${topic}: bắt đầu bằng một ví dụ nhỏ bạn làm được trong 2 phút.`,
        `Ghi lại kết quả sau vài lần thử ngắn thay vì nhồi hết lý thuyết một lúc.`,
        `Lặp lại bước rõ ràng mỗi ngày sẽ dễ nhớ hơn xem clip dài một lần.`,
      ]
    : [
        `${topic}: start with a tiny example you can finish in two minutes.`,
        `Write down results after a few short tries instead of cramming theory.`,
        `Repeating one clear step daily sticks better than one long binge.`,
      ];
}
