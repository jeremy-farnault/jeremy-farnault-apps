import { apps } from "@jf/ui/config/apps";

/**
 * Where sign-in lands when no app asked for it (no `?redirect=`, or one that isn't an app):
 * the list of apps, so the user picks where to go instead of hitting a 404.
 */
export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-[480px] flex-col justify-center gap-6 px-4 py-16">
      <h1 className="text-xl font-semibold text-(--text)">Where to?</h1>
      <ul className="flex flex-col gap-1">
        {apps
          .filter((app) => app.href !== "#")
          .map((app) => (
            <li key={app.id}>
              <a
                href={app.href}
                className="flex items-center gap-3 rounded-control px-3 py-2 text-(--text) hover:bg-(--surface-150)"
              >
                <app.icon
                  size={22}
                  style={{ color: app.accentColor ? `var(${app.accentColor})` : undefined }}
                />
                {app.name}
              </a>
            </li>
          ))}
      </ul>
    </main>
  );
}
