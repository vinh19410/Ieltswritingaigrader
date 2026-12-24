import { createFileRoute } from "@tanstack/react-router";
import { MAIN_CONTENT_ID } from "../app/components/page-header";
import { PublicPageHeader } from "../app/components/public-page-header";

export const Route = createFileRoute("/privacy")({
  component: PrivacyPage,
});

function PrivacyPage() {
  return (
    <div className="min-h-dvh bg-background">
      <PublicPageHeader />
      <main
        id={MAIN_CONTENT_ID}
        tabIndex={-1}
        className="mx-auto max-w-192 px-6 py-10 outline-none sm:py-12"
      >
        <h1 className="mb-8 text-2xl leading-8 font-bold sm:text-3xl sm:leading-10">Chính sách bảo mật</h1>

        <section className="space-y-8 text-base leading-7 text-muted-foreground">
          <div>
            <h2 className="mb-2 text-lg leading-7 font-semibold text-foreground">1. Dữ liệu thu thập</h2>
            <p>
              Chúng tôi thu thập các thông tin sau: họ tên, địa chỉ email
              và ảnh đại diện của tài khoản, nội dung bài viết bạn gửi để chấm
              điểm, và kết quả điểm số. Dữ liệu tài khoản do WriteBuddy lưu trữ;
              mật khẩu chỉ được lưu ở dạng mã hóa một chiều.
            </p>
          </div>

          <div>
            <h2 className="mb-2 text-lg leading-7 font-semibold text-foreground">2. Mục đích sử dụng</h2>
            <p>
              Dữ liệu được sử dụng để: cung cấp dịch vụ chấm điểm AI, theo dõi tiến
              độ học tập của bạn, và cải thiện chất lượng dịch vụ. Chúng tôi không
              chia sẻ dữ liệu với bên thứ ba.
            </p>
          </div>

          <div>
            <h2 className="mb-2 text-lg leading-7 font-semibold text-foreground">3. Thời gian lưu trữ</h2>
            <p>
              Dữ liệu bài viết và điểm số được lưu trữ trong suốt thời gian bạn sử
              dụng tài khoản. Bạn có thể yêu cầu xóa dữ liệu bất kỳ lúc nào.
            </p>
          </div>

          <div>
            <h2 className="mb-2 text-lg leading-7 font-semibold text-foreground">4. Quyền của người dùng</h2>
            <p>
              Bạn có quyền: truy cập dữ liệu cá nhân, yêu cầu chỉnh sửa thông tin
              không chính xác, và yêu cầu xóa toàn bộ dữ liệu liên quan đến tài
              khoản.
            </p>
          </div>

          <div>
            <h2 className="mb-2 text-lg leading-7 font-semibold text-foreground">5. Phiên đăng nhập và cookies</h2>
            <p>
              Phiên đăng nhập của bạn được lưu trong bộ nhớ cục bộ của trình duyệt
              và bị xóa khi bạn đăng xuất. Không sử dụng cookies theo dõi quảng cáo.
            </p>
          </div>

          <div>
            <h2 className="mb-2 text-lg leading-7 font-semibold text-foreground">6. Bảo mật dữ liệu</h2>
            <p>
              Tất cả dữ liệu được truyền qua HTTPS. Bài viết được gửi đến OpenAI để
              chấm điểm và không được lưu trữ bởi OpenAI theo chính sách API của họ.
            </p>
          </div>

          <div>
            <h2 className="mb-2 text-lg leading-7 font-semibold text-foreground">7. Liên hệ</h2>
            <p>
              Nếu bạn có câu hỏi về chính sách bảo mật, vui lòng liên hệ qua email
              được cung cấp trong ứng dụng.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
