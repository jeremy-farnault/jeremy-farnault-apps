import type { LoggedExercise } from "@/lib/queries";
import { getTimeZone } from "@jf/auth/settings";
import { CaretRightIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";

interface DataTabProps {
  exercises: LoggedExercise[];
}

export async function DataTab({ exercises }: DataTabProps) {
  const timeZone = await getTimeZone();
  if (exercises.length === 0) {
    return (
      <div className="flex flex-col items-center gap-4 py-16 text-center">
        <p className="text-(--text-secondary) text-sm">
          No exercises logged yet. Start a session to begin tracking.
        </p>
      </div>
    );
  }

  return (
    <ul className="flex flex-col gap-2">
      {exercises.map((exercise) => (
        <li key={exercise.id} className="rounded-[12px] bg-(--surface-100) surface-blur">
          <Link
            href={`/exercise/${exercise.id}`}
            className="px-4 py-3 flex items-center justify-between hover:bg-(--surface-150) rounded-[12px] transition-colors"
          >
            <span className="text-sm font-medium text-(--text)">{exercise.name}</span>
            <div className="flex items-center gap-2">
              <span className="text-sm text-(--text-muted)">
                {exercise.lastLoggedAt.toLocaleDateString("en-GB", { dateStyle: "long", timeZone })}
              </span>
              <CaretRightIcon size={14} className="text-(--text-subtle)" />
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
