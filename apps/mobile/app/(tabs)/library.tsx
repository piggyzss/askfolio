import { useT } from "@/i18n";
import { Soon } from "@/ui/soon";

export default function Library() {
  return <Soon title={useT().mobile.tabs.library} />;
}
