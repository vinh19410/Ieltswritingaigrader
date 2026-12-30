import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { LearnModuleState } from "@writebuddy/contracts";
import { useUser } from "../auth/auth-context";
import { setLearnReminder, learnModuleQueryOptions } from "./learn-api";
import { OptionButton } from "./lesson-parts";

const REMINDER_HOURS = [7, 12, 20] as const;

/** The given hour tomorrow, on the learner's own clock. */
export function getTomorrowAt(hour: number, now = new Date()): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, hour);
}

/** One email tomorrow, at an hour the learner picks. Picking it again takes it back. */
export function ReminderPicker({ reminderAt }: Pick<LearnModuleState, "reminderAt">) {
  const { t, i18n } = useTranslation("learn");
  const { user } = useUser();
  const queryClient = useQueryClient();
  const { mutate, isPending, isError } = useMutation({
    mutationFn: async (remindAt: string | null) => {
      await setLearnReminder(remindAt);
      return remindAt;
    },
    onSuccess: (remindAt) => {
      queryClient.setQueryData(learnModuleQueryOptions(user?.id).queryKey, (state) => state && { ...state, reminderAt: remindAt });
    },
  });
  const currentTime = reminderAt ? Date.parse(reminderAt) : null;
  const options = REMINDER_HOURS.map((hour) => getTomorrowAt(hour));
  const isOther = currentTime !== null && !options.some((option) => option.getTime() === currentTime);

  return (
    <section aria-labelledby="learn-reminder">
      <h2 id="learn-reminder" className="font-semibold">{t("reminder.title")}</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {reminderAt
          ? t("reminder.set", {
              time: new Date(reminderAt).toLocaleString(i18n.language, { dateStyle: "short", timeStyle: "short" }),
            })
          : t("reminder.lead")}
      </p>
      <div className="mt-3 flex flex-wrap gap-2.5">
        {options.map((option, i) => {
          const isPressed = option.getTime() === currentTime;
          return (
            <OptionButton
              key={REMINDER_HOURS[i]}
              isPressed={isPressed}
              disabled={isPending}
              onClick={() => mutate(isPressed ? null : option.toISOString())}
            >
              {t("reminder.option", { hour: REMINDER_HOURS[i] })}
            </OptionButton>
          );
        })}
        {isOther ? (
          <OptionButton disabled={isPending} onClick={() => mutate(null)}>{t("reminder.cancel")}</OptionButton>
        ) : null}
      </div>
      {isError ? <p role="alert" className="mt-2 text-sm text-danger-soft-foreground">{t("reminder.failed")}</p> : null}
    </section>
  );
}
