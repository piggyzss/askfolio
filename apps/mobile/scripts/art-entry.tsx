// 由 gen-art.mjs 打包后在 Node 里运行: 把网页的插画组件渲染成 SVG 字符串 (服务端渲染, 不需要浏览器)
import { renderToStaticMarkup } from "react-dom/server";
import { FILE_FORMATS, UNKNOWN_FORMAT } from "@askfolio/core/formats";
import * as S from "../../web/src/components/illustrations/scenes";

const COLORS = ["lilac", "butter", "peach", "mint", "sky"] as const;
const MOODS = ["happy", "wow", "calm", "sad"] as const;

const pieces: Record<string, React.ReactElement> = {
  upload: <S.UploadArt />,
  ask: <S.AskArt />,
  learn: <S.LearnArt />,
  learnWow: <S.LearnArt mood="wow" />,
  signIn: <S.SignInArt />,
  emptyBox: <S.EmptyBoxArt />,
  newFolder: <S.NewFolderArt />,
};
for (const c of COLORS) for (const m of MOODS) pieces[`folio_${c}_${m}`] = <S.FolioFaceArt mood={m} color={c} />;
// 「关于你」的身份贴纸卡 (C1): 三种身份各一张普通表情、一张选中时的「哇」
for (const [role, color] of [["student", "sky"], ["worker", "butter"], ["explorer", "mint"]] as const) {
  for (const mood of ["happy", "wow"] as const) pieces[`role_${role}_${mood}`] = <S.RoleFolioArt role={role} color={color} mood={mood} />;
}
for (const c of COLORS) for (const n of [0, 1, 2, 3]) pieces[`folder_${c}_${n}`] = <S.FolderArt count={n} color={c} folio={c === "lilac" ? "butter" : "lilac"} />;
// 手机端 (彩色方块) 用到的: 文档的文件小图块, 小星星, Folio 小头像 (对话里 Folio 那一边)
// 文件小图块: 每种格式一张 (扩展名和颜色来自共用的格式表 @askfolio/core/formats, 和网页一样), 再加一张不认识的格式
for (const f of [...FILE_FORMATS, UNKNOWN_FORMAT]) pieces[`file_${f.ext}`] = <S.FileTileArt ext={f.ext} color={f.color} />;
for (const c of ["butter", "sky", "peach", "lilac", "mint"] as const) pieces[`sparkle_${c}`] = <S.SparkleMark color={c} />;
pieces.folioMark = <S.FolioMark />;

const out: Record<string, string> = {};
for (const [k, v] of Object.entries(pieces)) out[k] = renderToStaticMarkup(v);
process.stdout.write(JSON.stringify(out));
