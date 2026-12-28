"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { LuHandCoins as HandCoins, LuCoins as Coins, LuLayoutDashboard as LayoutDashboard, LuLifeBuoy as LifeBuoy, LuLink2 as Link2, LuMousePointerClick as MousePointerClick, LuTrendingUp as TrendingUp, LuUser as User, LuUsers as Users } from "react-icons/lu";
import { useAuthContext } from "@/providers/AuthProvider";
import { getDashboardPath } from "@/lib/utils/dashboardPath";
import Sidebar from "@/components/layout/Sidebar";
import Header from "@/components/layout/Header";
import { portalThemeStyles } from "@/lib/constants/portalThemes";
import { canAccessAffiliateRoute, isApprovedAffiliate, isAffiliateOperationalRoute } from "@/lib/auth/affiliateAccess";
import api from "@/lib/api/client";
import CommissionConsentModal from "@/components/portal/CommissionConsentModal";
import CommissionCheckFailed from "@/components/common/CommissionCheckFailed";
import Loader from "@/components/ui/Loader";
import PortalDataRefresh from "@/components/common/PortalDataRefresh";

const NAV = [
  { href: "/affiliate/dashboard", icon: LayoutDashboard, label: "Dashboard" },
  { href: "/affiliate/referral-links", icon: Link2, label: "My Links", section: "Promote" },
  { href: "/affiliate/clicks", icon: MousePointerClick, label: "Clicks", section: "Promote" },
  { href: "/affiliate/conversions", icon: TrendingUp, label: "Conversions", section: "Promote" },
  { href: "/affiliate/commissions", icon: Coins, label: "Commissions", section: "Earnings" },
  { href: "/affiliate/payouts", icon: HandCoins, label: "Payouts", section: "Earnings" },
  { href: "/affiliate/messages", icon: LifeBuoy, label: "Messages", placement: "bottom" as const },
  { href: "/affiliate/profile", icon: User, label: "My Profile", placement: "bottom" as const },
];

const PAGE_TITLES: Record<string, string> = {
  "/affiliate/dashboard": "Dashboard",
  "/affiliate/referral-links": "My Links",
  "/affiliate/clicks": "Clicks",
  "/affiliate/conversions": "Conversions",
  "/affiliate/commissions": "Commissions",
  "/affiliate/wallet": "Wallet",
  "/affiliate/payouts": "Payouts",
  "/affiliate/messages": "Messages",
  "/affiliate/profile": "My Profile",
};

function getTitle(pathname: string) {
  if (PAGE_TITLES[pathname]) return PAGE_TITLES[pathname];
  for (const [base, title] of Object.entries(PAGE_TITLES)) {
    if (pathname.startsWith(base + "/")) return title;
  }
  return "Affiliate Portal";
}

export default function AffiliateLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { isLoggedIn, loading, user, dashboard } = useAuthContext();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [approvalNotice, setApprovalNotice] = useState(false);
  const [consentRate, setConsentRate] = useState<string>();
  const [commissionAccepted, setCommissionAccepted] = useState<boolean | null>(null);
  // Fail closed: a failed consent check blocks the portal with a retry,
  // it is never treated as acceptance.
  const [consentCheckFailed, setConsentCheckFailed] = useState(false);
  const [consentRetry, setConsentRetry] = useState(0);

  useEffect(() => {
    const close = () => setSidebarOpen(false);
    window.addEventListener("tourvaa:close-mobile-sidebar", close);
    return () => window.removeEventListener("tourvaa:close-mobile-sidebar", close);
  }, []);

  useEffect(() => {
    if (loading || !isLoggedIn) { setCommissionAccepted(null); setConsentCheckFailed(false); return; }
    api.get("/affiliates/me")
      .then((res) => {
        const profile = res.data?.data;
        if (!profile?.commission_accepted_at && profile?.consent_rate == null) {
          setConsentCheckFailed(true);
          return;
        }
        setConsentRate(profile.consent_rate);
        setCommissionAccepted(Boolean(profile.commission_accepted_at));
      })
      .catch(() => setConsentCheckFailed(true));
  }, [loading, isLoggedIn, consentRetry]);

  useEffect(() => {
    if (!loading && !isLoggedIn) router.replace(`/login?redirect=${pathname}`);
  }, [loading, isLoggedIn, pathname, router]);

  useEffect(() => {
    if (!loading && isLoggedIn && dashboard) {
      const slug = (dashboard.user?.role as { slug?: string })?.slug ?? "";
      if (slug && slug !== "affiliate") router.replace(getDashboardPath(slug));
    }
  }, [loading, isLoggedIn, dashboard, router]);

  const approved = isApprovedAffiliate(user);
  const navItems = NAV.map((item) => ({
    ...item,
    locked: !approved && isAffiliateOperationalRoute(item.href),
    badge: item.href === "/affiliate/dashboard" && !approved ? "Pending" : undefined,
  }));

  useEffect(() => {
    if (!loading && user && !canAccessAffiliateRoute(user, pathname)) {
      if (isAffiliateOperationalRoute(pathname)) {
        setApprovalNotice(true);
        router.replace("/affiliate/dashboard");
      } else {
        router.replace("/login");
      }
    }
  }, [loading, pathname, router, user]);

  if (loading) {
    return <Loader label="Loading affiliate portal..." fullScreen />;
  }

  if (!isLoggedIn || !user) return null;

  if (consentCheckFailed) {
    return <CommissionCheckFailed onRetry={() => { setConsentCheckFailed(false); setConsentRetry((n) => n + 1); }} />;
  }

  if (commissionAccepted === null) {
    return <Loader label="Preparing your affiliate workspace..." fullScreen />;
  }

  if (!commissionAccepted) {
    return (
      <div className="min-h-screen bg-dash-bg" style={portalThemeStyles.affiliate}>
        <CommissionConsentModal
          consentRate={consentRate}
          settingsKey="affiliate_default_commission_value"
          acceptEndpoint="/affiliates/me/accept-commission"
          title="Your Commission from Tourvaa"
          description="This is the commission Tourvaa pays you on every referral that converts into a booking. You must agree to this rate before you can continue."
          onAccepted={() => setCommissionAccepted(true)}
        />
      </div>
    );
  }

  const pageTitle = getTitle(pathname);

  return (
    <div className="flex min-h-screen bg-dash-bg" style={portalThemeStyles.affiliate}>
      <PortalDataRefresh />
      <Sidebar
        navItems={navItems}
        title="Tourvaa"
        subtitle="Affiliate"
        logoIcon={Users}
        theme="affiliate"
        mobile={false}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed(!collapsed)}
        onLockedItemClick={() => setApprovalNotice(true)}
      />

      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button className="absolute inset-0 bg-black/30" onClick={() => setSidebarOpen(false)} aria-label="Close menu" />
          <div className="relative h-full w-[260px] bg-white shadow-2xl">
            <Sidebar navItems={navItems} title="Tourvaa" subtitle="Affiliate" logoIcon={Users} theme="affiliate" mobile={true} collapsed={false} onToggleCollapse={() => {}} onLockedItemClick={() => setApprovalNotice(true)} />
          </div>
        </div>
      )}

      <div className={`flex min-w-0 flex-1 flex-col transition-all duration-300 ${collapsed ? "lg:ml-[80px]" : "lg:ml-[260px]"}`}>
        <Header
          title={pageTitle}
          name={user.name}
          profileImage={user.profile_image}
          role="Affiliate Partner"
          profileHref="/affiliate/profile"
          onMenuClick={() => setSidebarOpen(true)}
          theme="violet"
        />
        <main id="main-content" tabIndex={-1} className="min-w-0 flex-1">{children}</main>
      </div>
      {approvalNotice && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/35 px-4" role="dialog" aria-modal="true" aria-labelledby="affiliate-approval-title">
          <section className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h2 id="affiliate-approval-title" className="text-lg font-black text-slate-950">Admin approval required</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">This feature will become available after Tourvaa approves your affiliate account.</p>
            <button type="button" onClick={() => setApprovalNotice(false)} className="mt-5 w-full rounded-xl bg-purple-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-purple-800">Understood</button>
          </section>
        </div>
      )}
    </div>
  );
}
