import { DirtyWineHeader } from "@/components/layout/header/dirtywine-header";
import { resolveHtmlLang } from "@/lib/i18n/html-lang-server";
import {
  emptyDirtyWineMenu,
  getDirtyWineMenu,
} from "@/lib/nav/dirtywine-menu";

/** Live assortment menu for `app/dw`. The route is force-dynamic. */
export async function DirtyWineHeaderServer() {
  const locale = await resolveHtmlLang();
  const menu = await getDirtyWineMenu(locale).catch((error) => {
    console.error("[dirtywine-header] menu", error);
    return emptyDirtyWineMenu();
  });
  return <DirtyWineHeader menu={menu} locale={locale} />;
}
