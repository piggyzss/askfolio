/**
 * 首页「你的知识库」下面的「公共知识库」一组: 我添加着的公共库 (最近用过的在前) + 最后一张「浏览公共知识库」卡.
 * 一个都没添加时只有那张卡 (新用户不用先上传文件, 加一个公共库就能马上提问、练习).
 */

import type { PublicLibrary } from "@askfolio/core/api";
import { SectionHeader } from "@/components/ui/section-header";
import { getT } from "@/lib/i18n-server";
import { BrowseCard } from "./browse-card";
import { LibraryRow } from "./library-row";

export async function AddedLibraries({ items }: { items: PublicLibrary[] }) {
  const t = (await getT()).publicLibraries;
  return (
    <section className="mt-14">
      <SectionHeader title={t.groupPublic} />
      <ul className="mt-6 grid gap-2.5 md:grid-cols-2">
        {items.map((library) => (
          <LibraryRow key={library.id} library={library} t={t} />
        ))}
        <li className={items.length % 2 === 0 ? "md:col-span-2" : undefined}>
          <BrowseCard t={t} />
        </li>
      </ul>
    </section>
  );
}
