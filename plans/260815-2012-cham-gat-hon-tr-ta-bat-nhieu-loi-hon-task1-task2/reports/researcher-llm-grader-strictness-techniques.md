# Research Report: Prompt kỹ thuật tăng độ nghiêm khắc & recall phát hiện lỗi cho LLM writing grader

Ngày: 2026-08-15. Grader hiện tại: single OpenAI call, system prompt lớn, JSON contract.

## 1. Bảng kỹ thuật xếp hạng (rank theo fit với single-call JSON grader)

| # | Kỹ thuật | Hiệu ứng strictness/recall | Failure mode | Mitigation | Fit single-call |
|---|----------|---------------------------|--------------|------------|-----------------|
| 1 | **Quote-grounded evidence**: mỗi error phải kèm excerpt nguyên văn từ bài + vị trí | Recall tăng (buộc model quét lại text), FP giảm mạnh — feedback LLM có >23% nội dung hallucinated khi không grounded (EDM 2024) | Model bịa quote "hình thức citation" | Yêu cầu excerpt phải trùng khớp substring; code post-validate, drop error nếu excerpt không khớp | CAO — thêm field JSON, zero cost |
| 2 | **Per-criterion checklist** (mở rộng taxonomy TA: under-length, thiếu overview, misread data, liệt kê thay so sánh, no data support, off-topic drift) | Recall tăng qua cueing — model có checklist các kiểm tra cụ thể sẽ không bỏ sót lỗi "structural" mà examiner thật luôn bắt | Checklist quá dài → model scan lơ là, anchoring vào vài mục đầu | Giữ checklist criterion-scoped (5-7 mục/khía cạnh), yêu cầu trả lời từng mục từ text bài viết | CAO — chỉ sửa prompt |
| 3 | **Descriptor-anchored scoring**: bắt buộc quote câu band descriptor khớp trước khi chấm criteria | Giảm over-scoring; prompt ép quote descriptor đạt ~70-80% tin cậy band 5-7 (EnglishAidol test) | Vẫn over-score trên band 7+; model quote sai descriptor để biện minh | Cho phép chọn band thấp hơn nếu descriptor của band đó khớp lỗi đã tìm thấy; cấm prior "essay trông như band 6" | CAO |
| 4 | **Order-of-operations trong output**: errors → per-criterion đánh giá → band cuối cùng | Buộc band reasoning dựa trên lỗi đã liệt kê, không phải impression tổng; sửa leniency bias | Post-hoc rationalization (band quyết trước, error list trang trí) | Yêu cầu mỗi criterion verdict phải tham chiếu error IDs đã liệt kê | CAO — schema ordering |
| 5 | **Anchor essays** (few-shot bài mẫu đã chấm theo band) trong system prompt | Gain lớn nhất về agreement: two-shot đưa correlation 0.36→0.65 (arXiv 2409.13120); anchor papers đưa LLM-human agreement gần human-human (Choi et al.) | Tốn context; quá nhiều anchor → degrade; model copy style chấm của anchor | 1-2 anchor mỗi band ranh giới (5/6/6.5/7), giữ ngoài eval set | TRUNG — tốn token |
| 6 | **Evidence-gated quota** ("typical B1-B2 essay có 8-20 lỗi; surface tất cả lỗi verify được") | Recall tăng (norm-setting: model không dừng ở 3-4 lỗi) | Sycophancy/compliance: model bịa lỗi để lấp count (cơ chế OpenAI ghi nhận ở GPT-4o) | Gate hai chiều: "never invent to reach a count; never omit a genuine error to stay under a count" + quote-grounding | CAO nhưng phải gate |
| 7 | **Self-verification pass** (call thứ 2 duyệt lại từng error) | Loại 94-98% FP trong analog domain (static bug detection, LLMPFA) | Chi phí 2x, latency; verify pass cũng có thể reject-all | Verify-only role, chỉ trả keep/drop + lý do | THẤP — phá ràng buộc single-call |

Ghi chú bias: LLM grader KHÔNG đồng nhất lean leniency — arXiv 2409.13120 thấy ChatGPT chấm *khắt khe hơn* human (mean 1.90 vs 4.26) nhưng score bị nén (central tendency, SD 0.56/thang 6). EnglishAidol thấy ChatGPT chấm IELTS *rộng hơn* (over-score, bỏ sót penalty under-length, TR drift). Kết luận: hướng bias model-dependent và prompt-dependent → phải đo trên golden set riêng, không giả định.

## 2. Guidance quota/cap cho "bắt nhiều lỗi TA/TR hơn"

Nguyên tắc: **cap là budget output (render), không phải budget detection**. Quota không được là con số cứng mà là norm + gate.

Pattern wording (chèn thẳng vào prompt):
- Thay `Aim to surface up to 10` bằng hai lớp:
  1. Norm: `"A typical band 5-6.5 response contains 8-20 distinct, verifiable issues across the four criteria. Treat error-finding as exhaustive: report every issue you can verify with a verbatim excerpt."`
  2. Gate: `"Never fabricate an issue to reach any count. Never omit a genuine issue to stay below any count. If an excerpt cannot be quoted, the issue does not exist."`
- Per-criterion sweep cho TA (Task 1) — checklist thay quota: `"For Task Achievement, answer each check explicitly against the response text: (a) overview present and supported by data? (b) all key features of the visual selected? (c) every figure/claim verifiable against the given data? (d) trends compared rather than listed sequentially? (e) word count >= 150? Report each failed check as an error with excerpt."`
- Task 2 (TR, đang free-text): thêm mini-taxonomy cao nhất có thể — `missing position, partial address (only part of question), unsupported main idea, unclear thesis-by-paragraph drift, overgeneralization, example-irrelevance`. Free-text categories là nguyên nhân recall thấp (model không biết tìm gì).
- Confidence split: `"Mark each error confidence: high (excerpt proves it) | low (judgment call). Only high-confidence errors count toward scoring decisions."` → tăng recall mà không đẩy FP vào band.
- Linking rule: `"A criterion band may not exceed the level implied by its own verified errors (e.g., multiple TA errors verified => TA cannot be 7+), but error COUNT alone never lowers a band — only descriptor-matching error SEVERITY does."` → chống cả band collapse và leniency.

## 3. Risk over-strictness cho product learner Việt Nam

- **Motivation collapse**: learner nhận liên tục band thấp + 15 lỗi → bỏ app. User IELTS đã công khai nghi ngờ AI chấm khi score cluster 6-6.5 (Reddit r/IELTS) — distrust lan nhanh trong cộng đồng học viên VN.
- **Band collapse / central tendency**: score bị nén → tracker "không tiến bộ" dù learner tốt lên → churn (bằng chứng: arXiv ChatGPT Task 1 SD 0.56, max 5/6).
- **Distrust từ FP**: 1 lỗi bịa phá niềm tin nhiều hơn 5 lỗi thật được bắt; feedback không grounded là vấn đề lớn nhất của AI feedback giáo dục (>23% hallucinated, EDM 2024).
- Mitigation chuẩn:
  - Tách error count khỏi band: error nhiều không tự động kéo band (linking rule mục 2).
  - Priority cap cho display: bắt nhiều, render top theo severity × criterion coverage (app đã render theo tab + sort severity).
  - Descriptor evidence hiển thị: mỗi band kèm câu descriptor khớp → điểm thấp có căn cứ.
  - Next-band framing + progress-over-absolute (so với bài trước của learner).
  - Calibration loop nội bộ: golden set đo kappa/QWK định kỳ (kappa < 0.60 → recalibrate; red flag: mean shift > 0.5).

## 4. Sources

- Are LLMs Good Essay Graders? — https://arxiv.org/html/2409.13120v1
- Anchor Is the Key (Choi et al.) — https://osf.io/download/cbhgz
- Galileo: Calibrate LLM Judge — https://galileo.ai/blog/calibrate-llm-judge-human-annotations
- EnglishAidol: Can ChatGPT Grade IELTS Writing? — https://www.englishaidol.com/en/blog/can-chatgpt-grade-ielts-writing-accuracy-tested
- EDM 2024: On Assessing Faithfulness of LLM-generated Feedback — https://educationaldatamining.org/edm2024/proceedings/2024.EDM-short-papers.49/
- RedHat: Reducing Hallucination in Essay Critiques — https://openreview.net/forum?id=IULlNTZZel
- OpenAI: Sycophancy in GPT-4o — https://openai.com/index/sycophancy-in-gpt-4o/
- LLMPFA — https://arxiv.org/html/2601.18844v1
- Keenu: What ChatGPT gets wrong about IELTS — https://www.keenu.io/post/what-chatgpt-gets-wrong-about-ielts-proof-for-teachers
- Reddit r/IELTS threads — https://www.reddit.com/r/IELTS/comments/1hi2rem/ ; https://www.reddit.com/r/IELTS/comments/1akk4a1/

## Unresolved questions

- Không có study định lượng "fixed quota prompt → FP rate trong essay grading" — cần A/B trên golden set nội bộ.
- Hiệu quả mở rộng taxonomy TA lên ~7-8 codes chưa có số liệu công khai; phải đo recall per-code trên tập có annotation.
- 0.88-0.92 QWK của "purpose-built graders" là claim từ blog, không audit được.
- Anchor essays tốn context: chưa xác định fit với prompt hiện tại đã lớn — cần thử 1-2 anchors và đo token/quality.
