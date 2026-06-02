import { Link } from "@tanstack/react-router";
import { BookOpen, BarChart3, Target, Zap } from "lucide-react";
import { Button } from "./ui/button";

export function LandingPage() {
  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b px-6 py-4 flex items-center justify-between">
        <h1 className="text-xl font-bold">IELTS Writing AI Grader</h1>
        <div className="flex gap-3">
          <Link to="/sign-in">
            <Button variant="ghost">Đăng nhập</Button>
          </Link>
          <Link to="/sign-up">
            <Button>Đăng ký</Button>
          </Link>
        </div>
      </header>

      <main className="flex-1">
        <section className="py-20 px-6 text-center max-w-4xl mx-auto">
          <h2 className="text-4xl md:text-5xl font-bold mb-6">
            AI chấm bài IELTS Writing trong 30 giây
          </h2>
          <p className="text-xl text-muted-foreground mb-10">
            Nhận phản hồi chi tiết theo 4 tiêu chí IELTS chính thức
          </p>
          <Link to="/sign-up">
            <Button size="lg" className="text-lg px-8 py-6">
              Bắt đầu miễn phí
            </Button>
          </Link>
        </section>

        <section className="py-16 px-6 bg-muted/30">
          <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <FeatureCard
              icon={<BookOpen className="h-8 w-8" />}
              title="Chấm điểm AI"
              description="Đánh giá theo 4 tiêu chí IELTS: Task Response, Coherence & Cohesion, Lexical Resource, Grammatical Range"
            />
            <FeatureCard
              icon={<BarChart3 className="h-8 w-8" />}
              title="Theo dõi tiến độ"
              description="Xem lịch sử bài viết và biểu đồ tiến bộ theo thời gian"
            />
            <FeatureCard
              icon={<Target className="h-8 w-8" />}
              title="Luyện tập thích ứng"
              description="Bài tập được tùy chỉnh dựa trên điểm yếu của bạn"
            />
            <FeatureCard
              icon={<Zap className="h-8 w-8" />}
              title="Phản hồi tức thì"
              description="Nhận kết quả chấm bài chỉ trong 30 giây"
            />
          </div>
        </section>
      </main>

      <footer className="border-t px-6 py-8 text-center text-sm text-muted-foreground">
        <div className="flex justify-center gap-6 mb-4">
          <Link to="/terms" className="hover:underline">
            Điều khoản dịch vụ
          </Link>
          <Link to="/privacy" className="hover:underline">
            Chính sách bảo mật
          </Link>
        </div>
        <p>&copy; 2026 IELTS Writing AI Grader</p>
      </footer>
    </div>
  );
}

function FeatureCard({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="rounded-lg border bg-card p-6 text-left">
      <div className="mb-4 text-primary">{icon}</div>
      <h3 className="font-semibold mb-2">{title}</h3>
      <p className="text-sm text-muted-foreground">{description}</p>
    </div>
  );
}
