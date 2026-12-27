import { Suspense } from "react";

import { Sidebar, type NavItem } from "@/components/Sidebar";
import { requireAccess, type Access } from "@/lib/access";
import { currentMonth } from "@/lib/dates";
import {
  latestReportByChapter,
  latestReportForChapter,
  listChapters,
} from "@/lib/data";

type SignedIn = Extract<Access, { role: "hq_admin" | "instructor" }>;

function navItems(access: SignedIn): NavItem[] {
  return access.role === "hq_admin"
    ? [
        { href: "/", label: "Feed", icon: "feed" },
        { href: "/chapters", label: "Chapters", icon: "building" },
        { href: "/people", label: "People", icon: "users" },
      ]
    : [
        { href: "/", label: "Feed", icon: "feed" },
        { href: "/report", label: "Monthly report", icon: "clipboard" },
      ];
}

/** Marks what is still owed this month: a count for HQ, a dot for a chapter. */
async function navItemsWithStatus(access: SignedIn): Promise<NavItem[]> {
  const month = currentMonth();
  const items = navItems(access);

  if (access.role === "hq_admin") {
    const [chapters, latest] = await Promise.all([
      listChapters(),
      latestReportByChapter(),
    ]);
    const missing = chapters.filter(
      (c) => latest.get(c.id)?.month !== month,
    ).length;
    return items.map((item) =>
      item.href === "/chapters"
        ? { ...item, badge: missing || undefined }
        : item,
    );
  }

  const latest = await latestReportForChapter(access.chapter.id);
  return items.map((item) =>
    item.href === "/report" ? { ...item, dot: latest?.month !== month } : item,
  );
}

function AppSidebar({ access, items }: { access: SignedIn; items: NavItem[] }) {
  return (
    <Sidebar
      items={items}
      userName={access.name}
      userEmail={access.email}
      userRole={access.role === "hq_admin" ? "HQ Admin" : access.chapter.name}
    />
  );
}

async function AppSidebarWithStatus({ access }: { access: SignedIn }) {
  // The badges are optional: if Firestore fails, keep the plain navigation.
  const items = await navItemsWithStatus(access).catch((error) => {
    console.error("Could not load sidebar badges", error);
    return navItems(access);
  });
  return <AppSidebar access={access} items={items} />;
}

/**
 * Layout B: fixed left sidebar + scrolling main column, over the faint
 * site gradient.
 *
 * Only the access check blocks the page. The sidebar shows at once and its
 * badges stream in, so no one waits on report counts to see the app.
 */
export default async function AppLayout({ children }: LayoutProps<"/">) {
  const access = await requireAccess();

  return (
    <div
      style={{
        display: "flex",
        minHeight: "100dvh",
        background: "var(--gradient-site)",
      }}
    >
      <Suspense
        fallback={<AppSidebar access={access} items={navItems(access)} />}
      >
        <AppSidebarWithStatus access={access} />
      </Suspense>
      <div
        style={{
          flex: 1,
          minWidth: 0,
          display: "flex",
          flexDirection: "column",
        }}
      >
        <main
          style={{
            width: "100%",
            maxWidth: 1280,
            margin: "0 auto",
            padding: "32px 32px 64px",
            display: "flex",
            flexDirection: "column",
            gap: 24,
          }}
        >
          {children}
        </main>
      </div>
    </div>
  );
}
