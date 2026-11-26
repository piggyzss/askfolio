// prismjs 的语言包是往全局 Prism 对象上注册的: 先把 prism-react-renderer 自带的 Prism 挂到全局 (和网页的 prism-setup.ts 一样).
// 单独一个文件: import 按书写顺序执行, code-block.tsx 先引入它, 再引入 bash / java 语言包, 顺序就有保证
import { Prism } from "prism-react-renderer";

(globalThis as { Prism?: typeof Prism }).Prism = Prism;
