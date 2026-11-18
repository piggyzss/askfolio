/** 我的: 现在只有名字和退出登录 (设置页之后再做) */

import { signOut } from "@/api/client";
import { displayName, useSession } from "@/auth/session";
import { useT } from "@/i18n";
import { Button } from "@/ui/button";
import { Soon } from "@/ui/soon";
import { T } from "@/ui/text";

export default function Me() {
  const t = useT();
  const session = useSession();
  const name = session.status === "signedIn" ? displayName(session.user, t.common.header.phoneUser) : "";
  return (
    <Soon title={t.mobile.tabs.me}>
      <T variant="section">{name}</T>
      <Button variant="soft" label={t.mobile.me.signOut} onPress={signOut} />
    </Soon>
  );
}
