import { buttonClasses } from "@/components/ui/button";
import { getT } from "@/lib/i18n-server";
import { APP_STORE_URL } from "@/lib/marketing";

/**
 * 「Download on the App Store」黑色胶囊: 苹果标志 + 两行字 (小字 + App Store).
 * 还没上架 (没设 NEXT_PUBLIC_APP_STORE_URL) 时是一个不能点的白色胶囊「Coming soon to the App Store」.
 * 苹果标志是第三方品牌标志, 照样式规范手写在这里 (不进 icons.tsx).
 */
export async function AppStoreButton() {
  const t = (await getT()).home.landing.appStore;
  if (!APP_STORE_URL) {
    return (
      <span
        aria-disabled="true"
        className={buttonClasses(
          "secondary",
          "lg",
          "pointer-events-none text-graphite",
        )}
      >
        <AppleLogo className="size-4" />
        {t.soon}
      </span>
    );
  }
  return (
    <a href={APP_STORE_URL} className={buttonClasses("primary", "lg")}>
      <AppleLogo className="size-5" />
      <span className="flex flex-col text-left leading-tight">
        <span className="text-[10px] font-normal opacity-75">{t.small}</span>
        <span>{t.big}</span>
      </span>
    </a>
  );
}

function AppleLogo({ className }: { className: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
    >
      <path d="M16.4 12.6c0-2.4 2-3.6 2.1-3.7-1.1-1.7-2.9-1.9-3.5-1.9-1.5-.2-2.9.9-3.7.9-.8 0-1.9-.9-3.2-.8-1.6 0-3.1 1-4 2.4-1.7 3-.4 7.3 1.2 9.7.8 1.2 1.8 2.5 3 2.4 1.2 0 1.7-.8 3.1-.8 1.5 0 1.9.8 3.2.8 1.3 0 2.1-1.2 2.9-2.4.9-1.3 1.3-2.7 1.3-2.7s-2.4-1-2.4-3.9zM14 5.5c.7-.8 1.1-1.9 1-3-1 0-2.1.7-2.8 1.5-.6.7-1.2 1.8-1 2.9 1.1.1 2.1-.6 2.8-1.4z" />
    </svg>
  );
}
