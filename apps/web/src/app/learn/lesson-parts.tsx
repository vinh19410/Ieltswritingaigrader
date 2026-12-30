import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { LEARN_ISSUE_LESSONS } from "@writebuddy/contracts";
import { Button } from "../components/ui/button";
import { cn } from "../components/ui/utils";
import type { MascotPose, QuotedNote } from "./content/lesson-types";
import { MARK_NOTES } from "./content/mark-notes";
import { findSentenceMarks, type SentenceMarkKind } from "./sentence-marks";

export function MascotFigure({ pose, className }: { pose: MascotPose; className?: string }) {
  return <img src={`/mascot/${pose}.svg`} alt="" width={240} height={262} className={cn("h-auto w-18", className)} />;
}

/** Moves focus to the element when `value` changes, for content that replaces what was just pressed. */
export function useFocusOnChange<T extends HTMLElement>(value: unknown): RefObject<T> {
  const ref = useRef<T>(null);
  const shown = useRef(value);
  useEffect(() => {
    if (shown.current === value) return;
    shown.current = value;
    ref.current?.focus({ preventScroll: true });
  }, [value]);
  return ref;
}

/** `focusKey`: set it when the heading changes within a step, to take keyboard users back to it. */
export function StepHeading({ title, lead, focusKey }: { title: string; lead?: string; focusKey?: string | null }) {
  const ref = useFocusOnChange<HTMLHeadingElement>(focusKey);
  return (
    <header className="mb-5 space-y-1.5">
      <h1 ref={ref} tabIndex={-1} className="text-2xl leading-tight font-bold text-balance outline-none sm:text-3xl">{title}</h1>
      {lead ? <p className="max-w-[62ch] text-muted-foreground">{lead}</p> : null}
    </header>
  );
}

export function PaperSheet({ children, label, className }: { children: ReactNode; label?: string; className?: string }) {
  return (
    <section className={cn("learn-paper", className)} aria-label={label}>
      {children}
    </section>
  );
}

export const PAPER_SENTENCE = "font-serif text-[clamp(1.35rem,3.2vw,2.1rem)] leading-[1.65] break-words";

/** Handwriting in red, or in green when there is nothing to correct. */
export function PenNote({ children, tone = "pen" }: { children: ReactNode; tone?: "pen" | "good" }) {
  return (
    <p className={cn("mt-3 max-w-[34em] font-hand text-xl leading-snug", tone === "good" ? "text-success-soft-foreground" : "text-pen")}>
      {children}
    </p>
  );
}

/**
 * A tappable part of a running text. Browsers lay a `<button>` out as a box, which would push a comma
 * to the next line and keep a long quote from wrapping.
 */
function TextMark({ children, isPressed, label, tone, onPress }: {
  children: ReactNode;
  isPressed: boolean;
  label?: string;
  tone?: "good";
  onPress: () => void;
}) {
  return (
    <span
      role="button"
      tabIndex={0}
      className="learn-mark"
      data-tone={tone}
      aria-pressed={isPressed}
      aria-label={label}
      onClick={onPress}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        onPress();
      }}
    >
      {children}
    </span>
  );
}

/** A text with tappable parts, each with a note. */
export function QuotedText({
  text,
  notes,
  active,
  onSelect,
  tone,
}: {
  text: string;
  notes: readonly QuotedNote[];
  active: QuotedNote | null;
  onSelect: (note: QuotedNote | null) => void;
  tone?: "good";
}) {
  const parts: ReactNode[] = [];
  let position = 0;
  const inOrder = [...notes].sort((a, b) => text.indexOf(a.quote) - text.indexOf(b.quote));
  for (const note of inOrder) {
    const start = text.indexOf(note.quote);
    // The AI may quote the same words twice, or quote something that is not in this text.
    if (start < position) continue;
    parts.push(text.slice(position, start));
    parts.push(
      <TextMark
        key={note.quote}
        tone={tone}
        isPressed={active?.quote === note.quote}
        onPress={() => onSelect(active?.quote === note.quote ? null : note)}
      >
        {note.quote}
      </TextMark>,
    );
    position = start + note.quote.length;
  }
  parts.push(text.slice(position));
  return <span lang="en">{parts}</span>;
}

/** The learner's sentence with its red marks; tapping one says what it is and which lesson removes it. */
export function MarkedSentence({ sentence, idleNote }: { sentence: string; idleNote: string }) {
  const { t } = useTranslation("learn");
  const [active, setActive] = useState<SentenceMarkKind | null>(null);
  const marks = findSentenceMarks(sentence, { isSingleSentence: true });
  const selected = marks.find((mark) => mark.kind === active);

  const parts: ReactNode[] = [];
  let position = 0;
  for (const { start, end, kind } of marks) {
    const words = sentence.slice(start, end);
    parts.push(sentence.slice(position, start));
    parts.push(
      <TextMark
        key={start}
        isPressed={active === kind}
        label={t("marks.label", { words, name: MARK_NOTES[kind].name, lesson: LEARN_ISSUE_LESSONS[kind] })}
        onPress={() => setActive(active === kind ? null : kind)}
      >
        {words}
        <sup>{LEARN_ISSUE_LESSONS[kind]}</sup>
      </TextMark>,
    );
    position = end;
  }
  parts.push(sentence.slice(position));

  return (
    <>
      <p lang="en" className={PAPER_SENTENCE}>{parts}</p>
      <div aria-live="polite">
        <PenNote tone={marks.length ? "pen" : "good"}>
          {selected ? `${MARK_NOTES[selected.kind].name}. ${MARK_NOTES[selected.kind].explain}` : idleNote}
        </PenNote>
      </div>
    </>
  );
}

/** Mèo Cam at the bottom of a lesson: the hint before an answer, the verdict after it, and the way on. */
export function CoachBar({
  pose,
  tone = "neutral",
  title,
  children,
  action,
}: {
  pose: MascotPose;
  tone?: "neutral" | "right" | "wrong";
  title?: string;
  children?: ReactNode;
  action?: { label: string; onClick: () => void; isDisabled?: boolean };
}) {
  const actionRef = useRef<HTMLButtonElement>(null);
  const isAnswered = tone !== "neutral";

  useEffect(() => {
    // The option just pressed is disabled now, which would leave keyboard users nowhere.
    const focused = document.activeElement;
    if (isAnswered && (!focused || focused === document.body || focused.matches(":disabled"))) {
      actionRef.current?.focus({ preventScroll: true });
    }
  }, [isAnswered]);

  return (
    <div
      className={cn(
        "sticky bottom-0 z-10 mt-auto border-t bg-card",
        tone === "right" && "border-success-soft-border",
        tone === "wrong" && "border-danger-soft-border",
      )}
    >
      <div className={cn(tone === "right" && "bg-success-soft", tone === "wrong" && "bg-danger-soft")}>
        <div className="mx-auto grid max-w-4xl grid-cols-[3.25rem_minmax(0,1fr)] items-center gap-x-4 gap-y-3 px-4 py-3 sm:grid-cols-[4.5rem_minmax(0,1fr)_auto]">
          <MascotFigure pose={pose} className="w-13 self-end sm:-mt-8 sm:-mb-3 sm:w-18" />
          <p aria-live="polite" className="text-[0.9375rem] leading-snug sm:text-base">
            {title ? <strong className="font-semibold">{title} </strong> : null}
            {children}
          </p>
          {action ? (
            <Button
              ref={actionRef}
              type="button"
              size="lg"
              className="max-sm:col-span-2 max-sm:w-full"
              onClick={(event) => {
                // The second half of a double click would skip what the first half has just shown.
                if (event.detail <= 1) action.onClick();
              }}
              disabled={action.isDisabled}
            >
              {action.label}
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/** One answer to pick. After the answer it shows which one was right. */
export function OptionButton({
  children,
  result,
  isPressed,
  onClick,
  disabled,
  className,
}: {
  children: ReactNode;
  result?: "right" | "wrong" | null;
  isPressed?: boolean;
  onClick: () => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={isPressed}
      className={cn(
        "min-h-12 cursor-pointer rounded-xl border-2 border-border-strong bg-card px-4.5 py-2.5 text-base font-semibold transition-colors",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        "not-disabled:hover:border-primary disabled:cursor-default",
        isPressed && "border-primary bg-brand-soft text-brand-soft-foreground",
        result === "right" && "border-success-soft-foreground bg-success-soft text-success-soft-foreground",
        result === "wrong" && "border-danger-soft-foreground bg-danger-soft text-danger-soft-foreground",
        className,
      )}
    >
      {children}
    </button>
  );
}

/** The width every step but the paper-wide ones is read at. */
export function StepBody({ children }: { children: ReactNode }) {
  return <div className="mx-auto w-full max-w-4xl px-4 pt-6 pb-10 sm:pt-10">{children}</div>;
}
