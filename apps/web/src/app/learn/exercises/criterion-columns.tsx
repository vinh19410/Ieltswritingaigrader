import { useTranslation } from "react-i18next";
import type { FourBands } from "../content/lesson-types";

const COLUMNS = [
  { key: "taskResponse", color: "bg-criterion-tr-solid" },
  { key: "coherenceCohesion", color: "bg-criterion-cc-solid" },
  { key: "lexicalResource", color: "bg-criterion-lr-solid" },
  { key: "grammaticalRange", color: "bg-criterion-gra-solid" },
] as const;

/** The four criteria as columns that all weigh the same. */
export function CriterionColumns({ bands }: { bands: FourBands }) {
  const { t } = useTranslation("learn");
  const names = COLUMNS.map(({ key }) => t(`criteria.${key}`));

  return (
    <div role="img" aria-label={names.map((name, i) => `${name} ${bands[i]!.toFixed(1)}`).join(", ")}>
      <div className="grid h-48 grid-cols-4 items-end gap-2 border-b-2 border-border-strong sm:h-60 sm:gap-5">
        {COLUMNS.map(({ key, color }, i) => (
          <div key={key} className="flex h-full flex-col justify-end text-center">
            <span className="pb-1 text-lg font-bold tabular-nums">{bands[i]!.toFixed(1)}</span>
            <div
              className={`rounded-t-lg transition-[height] duration-200 motion-reduce:transition-none ${color}`}
              style={{ height: `${(bands[i]! / 9) * 85}%` }}
            />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-4 gap-2 pt-2 text-center text-xs leading-snug sm:gap-5 sm:text-sm">
        {names.map((name) => <span key={name}>{name}</span>)}
      </div>
    </div>
  );
}
