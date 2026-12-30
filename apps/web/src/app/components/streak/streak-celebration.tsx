import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useTranslation } from "react-i18next";
import type { WritingStreakResponse } from "@writebuddy/contracts";
import { MeoCam } from "../meo-cam";
import { MAIN_CONTENT_ID } from "../page-header";
import { Button } from "../ui/button";
import { StreakGlow } from "./streak-card";
import { getCelebrationCopy } from "./streak-copy";

/** Fills the screen when an essay keeps the week, before the learner reads the result. */
export function StreakCelebration({
  streak,
  open,
  onClose,
}: {
  streak: WritingStreakResponse;
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation("streak");
  const { title, description } = getCelebrationCopy(t, streak);

  return (
    <DialogPrimitive.Root open={open} onOpenChange={(isOpen) => (isOpen ? undefined : onClose())}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          className="fixed inset-0 z-50 overflow-y-auto bg-streak-ember text-streak-foreground outline-none data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0"
          onCloseAutoFocus={(event) => {
            // Nothing opened this, so there is no button to give the focus back to.
            event.preventDefault();
            document.getElementById(MAIN_CONTENT_ID)?.focus({ preventScroll: true });
          }}
        >
          <div className="flex min-h-full flex-col items-center justify-center gap-2 px-5 pt-3 pb-10 text-center">
            <div className="relative grid w-[min(26rem,78vw,46dvh)] place-items-center *:[grid-area:1/1]">
              <StreakGlow />
              <div
                aria-hidden="true"
                className="aspect-square w-3/5 animate-streak-wave rounded-full border-6 border-streak-accent opacity-0"
              />
              <MeoCam pose="fire" size={420} className="relative origin-[50%_92%] animate-streak-ignite" />
            </div>
            <DialogPrimitive.Title className="flex flex-col gap-2 text-3xl leading-tight font-extrabold sm:text-4xl">
              <span className="animate-streak-pop text-[clamp(6.5rem,14vw,10rem)] leading-[0.9] font-black tracking-tighter text-streak-accent tabular-nums">
                {streak.currentWeeks}
              </span>{" "}
              <span>{title}</span>
            </DialogPrimitive.Title>
            <DialogPrimitive.Description className="text-lg text-streak-ember-soft">
              {description}
            </DialogPrimitive.Description>
            <Button
              type="button"
              size="lg"
              onClick={onClose}
              className="mt-4 bg-streak-accent text-streak-accent-foreground hover:bg-streak-accent/90 focus-visible:outline-streak-foreground"
            >
              {t("celebration.action")}
            </Button>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
