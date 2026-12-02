/**
 * 首页「你的知识库」下面的「公共知识库」一组: 我添加着的公共库 (最近用过的在前), 卡片和网格与「你的知识库」一样
 * (PublicLibraryCard 用原来的知识库卡片); 最下面单独一整行「浏览公共知识库」.
 * 一个都没添加时只有那一行 (新用户不用先上传文件, 加一个公共库就能马上提问、练习).
 */

import type { PublicLibrary } from "@askfolio/core/api";
import { CardGrid } from "@/components/ui/card";
import { SectionHeader } from "@/components/ui/section-header";
import { getT } from "@/lib/i18n-server";
import { BrowseCard } from "./browse-card";
import { PublicLibraryCard } from "./public-card";

export async function AddedLibraries({ items }: { items: PublicLibrary[] }) {
  const t = (await getT()).publicLibraries;
  return (
    <section className="mt-14">
      <SectionHeader title={t.groupPublic} />
      {items.length > 0 && (
        <div className="mt-6">
          <CardGrid>
            {items.map((library) => (
              <li key={library.id}>
                <PublicLibraryCard library={library} t={t} />
              </li>
            ))}
          </CardGrid>
        </div>
      )}
      <div className={items.length ? "mt-4" : "mt-6"}>
        <BrowseCard t={t} />
      </div>
    </section>
  );
}
