import { useT } from "@/i18n";
import { Soon } from "@/ui/soon";

export default function Ask() {
  return <Soon title={useT().mobile.tabs.ask} />;
}
