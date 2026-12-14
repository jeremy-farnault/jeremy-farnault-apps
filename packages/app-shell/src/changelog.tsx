import { getSession } from "@jf/auth";
import { type ChangelogAppId, appChangelog } from "@jf/changelog";
import { ChangelogContent, ChangelogModal, PublicChangelogPage } from "@jf/ui";
import type { Metadata } from "next";
import type { ComponentType, ReactNode } from "react";
import { appById } from "./protected-layout";

export function changelogMetadata(appId: ChangelogAppId): Metadata {
  return { title: `${appById(appId).name} changelog` };
}

interface AppChangelogPageProps {
  appId: ChangelogAppId;
  /** The app's protected layout, so a signed-in visitor sees the page in the app's frame. */
  layout: ComponentType<{ children: ReactNode }>;
  background?: string | null;
  /** For apps whose frame needs room made, e.g. Tracer's floating header. */
  contentClassName?: string;
}

/**
 * An app's /changelog. Public (the middleware lets it through): signed out, it's the bare
 * page; signed in, it sits in the app's usual shell.
 */
export async function AppChangelogPage({
  appId,
  layout: Layout,
  background = "/background.svg",
  contentClassName,
}: AppChangelogPageProps) {
  const months = appChangelog(appId);
  const session = await getSession();

  if (!session) {
    const app = appById(appId);
    const Icon = app.icon;
    return (
      <PublicChangelogPage
        appName={app.name}
        appIcon={<Icon className="text-(--text-on-strong-hue)" size={32} />}
        months={months}
        {...(background ? { background } : {})}
      />
    );
  }

  return (
    <Layout>
      <ChangelogContent
        months={months}
        {...(contentClassName ? { className: contentClassName } : {})}
      />
    </Layout>
  );
}

/**
 * The changelog as a modal, for a link to /changelog followed inside the app; a full load of
 * /changelog renders the page instead.
 */
export function AppChangelogModal({ appId }: { appId: ChangelogAppId }) {
  return <ChangelogModal months={appChangelog(appId)} />;
}
