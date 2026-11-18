// 由 gen-art.mjs 打包后在 Node 里运行: 把网页的插画组件渲染成 SVG 字符串 (服务端渲染, 不需要浏览器)
import { renderToStaticMarkup } from "react-dom/server";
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
for (const c of COLORS) for (const n of [0, 1, 2, 3]) pieces[`folder_${c}_${n}`] = <S.FolderArt count={n} color={c} folio={c === "lilac" ? "butter" : "lilac"} />;

const out: Record<string, string> = {};
for (const [k, v] of Object.entries(pieces)) out[k] = renderToStaticMarkup(v);
process.stdout.write(JSON.stringify(out));
