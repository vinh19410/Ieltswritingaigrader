import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/terms")({
  component: TermsPage,
});

function TermsPage() {
  return (
    <div className="min-h-screen">
      <header className="border-b px-6 py-4">
        <Link to="/" className="text-xl font-bold hover:underline">
          IELTS Writing AI Grader
        </Link>
      </header>
      <main className="max-w-3xl mx-auto px-6 py-12">
        <h1 className="text-3xl font-bold mb-8">Điều khoản dịch vụ</h1>

        <section className="space-y-6 text-muted-foreground">
          <div>
            <h2 className="text-lg font-semibold text-foreground mb-2">1. Mô tả dịch vụ</h2>
            <p>
              IELTS Writing AI Grader là công cụ sử dụng trí tuệ nhân tạo để chấm
              điểm bài viết IELTS Writing. Dịch vụ cung cấp phản hồi tham khảo và
              không thay thế cho giám khảo IELTS chính thức.
            </p>
          </div>

          <div>
            <h2 className="text-lg font-semibold text-foreground mb-2">2. Trách nhiệm người dùng</h2>
            <p>
              Người dùng chịu trách nhiệm về nội dung bài viết đã gửi. Không sử dụng
              dịch vụ cho mục đích vi phạm pháp luật hoặc gửi nội dung không phù hợp.
            </p>
          </div>

          <div>
            <h2 className="text-lg font-semibold text-foreground mb-2">3. Quyền sở hữu nội dung</h2>
            <p>
              Bạn giữ toàn bộ quyền sở hữu đối với bài viết của mình. Chúng tôi chỉ
              sử dụng nội dung bài viết để thực hiện việc chấm điểm theo yêu cầu.
            </p>
          </div>

          <div>
            <h2 className="text-lg font-semibold text-foreground mb-2">4. Tuyên bố miễn trừ</h2>
            <p>
              Điểm số và phản hồi do AI cung cấp chỉ mang tính chất tham khảo. Kết
              quả có thể khác biệt so với điểm số trong kỳ thi IELTS thực tế. Chúng
              tôi không đảm bảo độ chính xác tuyệt đối của kết quả chấm điểm.
            </p>
          </div>

          <div>
            <h2 className="text-lg font-semibold text-foreground mb-2">5. Giới hạn sử dụng</h2>
            <p>
              Tài khoản miễn phí được giới hạn 10 lượt chấm bài mỗi ngày. Chúng tôi
              có quyền thay đổi giới hạn này mà không cần thông báo trước.
            </p>
          </div>

          <div>
            <h2 className="text-lg font-semibold text-foreground mb-2">6. Giới hạn trách nhiệm</h2>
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
