import { ClipboardCheck, Target } from "lucide-react";
import { Button } from "../ui/button";

interface StepChoosePathProps {
  onChooseEntryTest: () => void;
  onChooseSelfSelect: () => void;
}

export function StepChoosePath({ onChooseEntryTest, onChooseSelfSelect }: StepChoosePathProps) {
  return (
    <div className="space-y-6">
      <div className="space-y-2 text-center">
        <h2 className="text-2xl font-bold">Xác định trình độ của bạn</h2>
        <p className="text-muted-foreground">
          Chọn cách bạn muốn xác định band hiện tại
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <button
          type="button"
          onClick={onChooseEntryTest}
          aria-label="Làm bài test nhanh — Khuyến nghị"
          className="relative flex cursor-pointer flex-col items-center gap-4 rounded-xl border-2 border-primary p-6 text-center transition-shadow hover:shadow-md"
        >
          <span className="absolute -top-3 left-4 rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground">
            Khuyến nghị
          </span>
          <ClipboardCheck className="h-10 w-10 text-primary" />
          <div className="space-y-1">
            <h3 className="text-lg font-semibold">Làm bài test nhanh</h3>
            <p className="text-sm text-muted-foreground">
              Viết 150-250 từ, AI đánh giá chính xác trình độ của bạn (2-3 phút)
            </p>
          </div>
          <Button size="lg" className="w-full" tabIndex={-1} asChild>
            <span>Bắt đầu</span>
          </Button>
        </button>

        <button
          type="button"
          onClick={onChooseSelfSelect}
          aria-label="Tôi đã biết band — Tự chọn band hiện tại"
          className="flex cursor-pointer flex-col items-center gap-4 rounded-xl border border-muted p-6 text-center transition-shadow hover:shadow-md"
        >
          <Target className="h-8 w-8 text-muted-foreground" />
          <div className="space-y-1">
            <h3 className="text-lg font-semibold">Tôi đã biết band</h3>
            <p className="text-sm text-muted-foreground">
              Tự chọn band hiện tại của bạn
            </p>
          </div>
          <Button variant="outline" className="w-full" tabIndex={-1} asChild>
            <span>Chọn band</span>
          </Button>
        </button>
      </div>
    </div>
  );
}
