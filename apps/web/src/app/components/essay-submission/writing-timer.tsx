import { useEffect, useRef, useState } from "react";
import { Button } from "../ui/button";
import { Pause, Play, RotateCcw } from "lucide-react";

export function WritingTimer() {
  const [seconds, setSeconds] = useState(0);
  const [isRunning, setIsRunning] = useState(true);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (isRunning) {
      intervalRef.current = setInterval(() => {
        setSeconds((s) => s + 1);
      }, 1000);
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [isRunning]);

  const formatTime = (totalSeconds: number) => {
    const h = Math.floor(totalSeconds / 3600);
    const m = Math.floor((totalSeconds % 3600) / 60);
    const s = totalSeconds % 60;
    return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  return (
    <div className="flex items-center gap-2">
      <span className="font-mono text-sm font-medium tabular-nums">
        {formatTime(seconds)}
      </span>
      <Button
        variant="ghost"
        size="icon"
        className="size-7"
        onClick={() => setIsRunning(!isRunning)}
      >
        {isRunning ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="size-7"
        onClick={() => {
          setSeconds(0);
          setIsRunning(true);
        }}
      >
        <RotateCcw className="size-3.5" />
      </Button>
    </div>
  );
}
