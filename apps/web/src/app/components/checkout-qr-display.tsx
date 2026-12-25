import { useEffect, useId, useRef, useState } from "react";
import { Check, Copy, RotateCcw, TimerOff } from "lucide-react";
import { useTranslation } from "react-i18next";
import { StateIcon, StatePanel } from "./empty-state";
import { Button } from "./ui/button";
import { Card } from "./ui/card";

interface CheckoutQrDisplayProps {
  qrUrl: string;
  orderCode: string;
  amount: number;
  expired: boolean;
  onNewOrder: () => void;
}

export function CheckoutQrDisplay({ qrUrl, orderCode, amount, expired, onNewOrder }: CheckoutQrDisplayProps) {
  const { t } = useTranslation("billing");
  const amountFormatted = `${amount.toLocaleString("vi-VN")}đ`;

  // Nothing of an expired order stays on screen, so nobody can still pay into it by mistake.
  if (expired) {
    return (
      <Card className="w-full">
        <StatePanel
          role="alert"
          visual={
            <StateIcon>
              <TimerOff />
            </StateIcon>
          }
          title={t("checkout.expired.title")}
          description={t("checkout.expired.description")}
          action={
            <Button type="button" onClick={onNewOrder}>
              {t("checkout.expired.newOrder")}
            </Button>
          }
        />
      </Card>
    );
  }

  return (
    <Card className="w-full gap-5 p-5">
      <QrImage
        key={qrUrl}
        src={qrUrl}
        alt={t("checkout.qr.alt", { amount: amountFormatted, code: orderCode })}
      />

      <div className="divide-y rounded-lg border">
        {/* Banking apps expect the amount as plain digits. */}
        <CopyRow
          label={t("checkout.amount")}
          text={amountFormatted}
          value={String(amount)}
          copyLabel={t("checkout.copyAmount")}
        />
        <CopyRow
          label={t("checkout.transferContent")}
          text={orderCode}
          value={orderCode}
          copyLabel={t("checkout.copyContent")}
        />
      </div>

      <section className="space-y-2 rounded-lg bg-muted p-4 text-sm leading-5.5">
        <h2 className="text-sm leading-5.5 font-semibold">{t("checkout.steps.title")}</h2>
        <ul className="list-disc space-y-1 pl-4.5 text-muted-foreground">
          <li>{t("checkout.steps.scan")}</li>
          <li className="sm:hidden">{t("checkout.steps.phone")}</li>
          <li>{t("checkout.steps.content")}</li>
        </ul>
      </section>
    </Card>
  );
}

/** The code sits on white in every theme; scanners need the contrast. */
function QrImage({ src, alt }: { src: string; alt: string }) {
  const { t } = useTranslation("billing");
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        role="alert"
        className="mx-auto flex size-66 flex-col items-center justify-center gap-3 rounded-lg border bg-muted p-4 text-center text-sm"
      >
        <p>{t("checkout.qr.failed")}</p>
        <Button type="button" variant="outline" size="sm" onClick={() => setFailed(false)}>
          <RotateCcw aria-hidden="true" />
          {t("checkout.qr.reload")}
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto w-66 rounded-lg border bg-white p-3">
      {/* Height follows the picture: a squashed code is hard to scan. */}
      <img
        src={src}
        alt={alt}
        loading="eager"
        onError={() => setFailed(true)}
        className="h-auto min-h-59 w-full object-contain"
      />
    </div>
  );
}

function CopyRow({
  label,
  text,
  value,
  copyLabel,
}: {
  label: string;
  /** What is shown. */
  text: string;
  /** What is copied, exactly. */
  value: string;
  copyLabel: string;
}) {
  const { t } = useTranslation("billing");
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");
  const resetTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const labelId = useId();

  useEffect(() => () => clearTimeout(resetTimer.current), []);

  async function handleCopy() {
    clearTimeout(resetTimer.current);
    const copied = await copyText(value);
    setCopyState(copied ? "copied" : "failed");
    if (copied) resetTimer.current = setTimeout(() => setCopyState("idle"), 2000);
  }

  return (
    <div className="space-y-2 px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p id={labelId} className="text-xs leading-4.5 text-muted-foreground">
            {label}
          </p>
          <p aria-labelledby={labelId} className="font-mono text-base leading-6 font-bold break-all select-all">
            {text}
          </p>
        </div>
        <Button type="button" variant="outline" aria-label={copyLabel} onClick={() => void handleCopy()}>
          {copyState === "copied" ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
          {copyState === "copied" ? t("checkout.copied") : t("checkout.copy")}
        </Button>
      </div>
      <p role="status" className={copyState === "failed" ? "text-sm leading-5.5 text-destructive" : "sr-only"}>
        {copyState === "failed" ? t("checkout.copyFailed") : copyState === "copied" ? t("checkout.copied") : null}
      </p>
    </div>
  );
}

/** False when the browser refuses, or has no clipboard at all (a page without https). */
export async function copyText(value: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    return false;
  }
}
