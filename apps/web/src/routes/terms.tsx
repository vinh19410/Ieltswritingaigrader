import { createFileRoute } from "@tanstack/react-router";
import { PRICING_TIERS } from "@writebuddy/contracts";
import { MAIN_CONTENT_ID } from "../app/components/page-header";
import { PublicPageHeader } from "../app/components/public-page-header";

export const Route = createFileRoute("/terms")({
  component: TermsPage,
});

function TermsPage() {
  return (
    <div className="min-h-dvh bg-background">
      <PublicPageHeader />
      <main
        id={MAIN_CONTENT_ID}
        tabIndex={-1}
        className="mx-auto max-w-192 px-6 py-10 outline-none sm:py-12"
      >
        <h1 className="mb-8 text-2xl leading-8 font-bold sm:text-3xl sm:leading-10">Điều khoản dịch vụ</h1>

        <section className="space-y-8 text-base leading-7 text-muted-foreground">
          <div>
            <h2 className="mb-2 text-lg leading-7 font-semibold text-foreground">1. Mô tả dịch vụ</h2>
            <p>
              WriteBuddy là công cụ sử dụng trí tuệ nhân tạo để chấm
              điểm bài viết IELTS Writing. Dịch vụ cung cấp phản hồi tham khảo và
              không thay thế cho giám khảo IELTS chính thức.
            </p>
          </div>

          <div>
            <h2 className="mb-2 text-lg leading-7 font-semibold text-foreground">2. Trách nhiệm người dùng</h2>
            <p>
              Người dùng chịu trách nhiệm về nội dung bài viết đã gửi. Không sử dụng
              dịch vụ cho mục đích vi phạm pháp luật hoặc gửi nội dung không phù hợp.
            </p>
          </div>

          <div>
            <h2 className="mb-2 text-lg leading-7 font-semibold text-foreground">3. Quyền sở hữu nội dung</h2>
            <p>
              Bạn giữ toàn bộ quyền sở hữu đối với bài viết của mình. Chúng tôi chỉ
              sử dụng nội dung bài viết để thực hiện việc chấm điểm theo yêu cầu.
            </p>
          </div>

          <div>
            <h2 className="mb-2 text-lg leading-7 font-semibold text-foreground">4. Tuyên bố miễn trừ</h2>
            <p>
              Điểm số và phản hồi chỉ mang tính chất tham khảo. Kết quả IELTS chính thức có thể khác.
            </p>
          </div>

          <div>
            <h2 className="mb-2 text-lg leading-7 font-semibold text-foreground">5. Giới hạn sử dụng</h2>
            <p>
              Tài khoản miễn phí được giới hạn {PRICING_TIERS.free.dailyGradingLimit} lượt chấm bài mỗi ngày. Chúng tôi
              có quyền thay đổi giới hạn này mà không cần thông báo trước.
            </p>
          </div>

          <div>
            <h2 className="mb-2 text-lg leading-7 font-semibold text-foreground">6. Giới hạn trách nhiệm</h2>
            <p>
              Chúng tôi không chịu trách nhiệm cho bất kỳ thiệt hại nào phát sinh từ
              việc sử dụng hoặc không thể sử dụng dịch vụ, bao gồm nhưng không giới
              hạn ở kết quả thi thực tế.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
