"use client";

import {
  dismissReportAction,
  removePersonAction,
  removePhotoAction,
  revokeUploadsAction,
} from "@/app/admin/actions";
import { Photo } from "@/components/photo";
import type { OpenReport } from "@/service";
import { Button } from "@jf/ui";
import Link from "next/link";
import { useTransition } from "react";
import { toast } from "sonner";

const REASON_LABEL: Record<OpenReport["reason"], string> = {
  inappropriate: "Inappropriate",
  wrong_person: "Wrong person",
  copyright: "Copyright",
  removal_request: "Removal request",
};

/** One open report or takedown request, with the admin's options. */
export function ReportCard({ report }: { report: OpenReport }) {
  const [isPending, startTransition] = useTransition();
  const run = (action: () => Promise<{ ok: boolean; message?: string }>, done: string) =>
    startTransition(async () => {
      const result = await action();
      if (result.ok) toast.success(done);
      else toast.error(result.message);
    });

  return (
    <li className="flex gap-3 rounded-card bg-(--surface-200) p-4">
      {report.photo && (
        <Photo
          width={250}
          src={report.photo.url}
          alt={report.person.name}
          className="h-28 w-20 shrink-0 rounded-control object-cover"
        />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1 text-sm">
        <div className="flex items-baseline justify-between gap-2">
          <Link
            href={`/people/${report.person.personId}`}
            className="font-semibold hover:underline"
          >
            {report.person.name}
          </Link>
          <span className="text-xs text-(--text-subtle)">{REASON_LABEL[report.reason]}</span>
        </div>
        {report.contactEmail && (
          <span>
            {report.contactName} ·{" "}
            <a href={`mailto:${report.contactEmail}`}>{report.contactEmail}</a>
          </span>
        )}
        {report.details && <p className="text-(--text-subtle)">{report.details}</p>}
        {report.photo && (
          <span className="truncate text-xs text-(--text-subtle)">{report.photo.credit}</span>
        )}
        <div className="mt-1 flex flex-wrap gap-2">
          {report.photo && (
            <Button
              size="sm"
              disabled={isPending}
              onClick={() => {
                const photoId = report.photo?.photoId ?? "";
                run(() => removePhotoAction(photoId), "Photo removed");
              }}
            >
              Remove photo
            </Button>
          )}
          {!report.photo && (
            <Button
              size="sm"
              disabled={isPending}
              onClick={() =>
                run(
                  () => removePersonAction(report.person.personId),
                  `${report.person.name} removed`
                )
              }
            >
              Remove person
            </Button>
          )}
          {report.photo?.uploadedBy && (
            <Button
              size="sm"
              variant="outline"
              disabled={isPending}
              onClick={() => {
                const uploader = report.photo?.uploadedBy ?? "";
                run(() => revokeUploadsAction(uploader), "Uploads revoked");
              }}
            >
              Revoke uploader
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            disabled={isPending}
            onClick={() => run(() => dismissReportAction(report.reportId), "Dismissed")}
          >
            Dismiss
          </Button>
        </div>
      </div>
    </li>
  );
}
