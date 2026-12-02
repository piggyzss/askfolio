/**
 * 中文文案. 不是逐句翻译: 按中文的习惯重写 - 短句, 一句只说一件事, 中文和英文 / 数字之间留一个空格.
 * 每个文件的类型是 Dictionary["xxx"]: 和 en/ 少一个键, 多一个键, TypeScript 都会报错.
 */

import type { Dictionary } from "..";
import { common } from "./common";
import { home } from "./home";
import { ui } from "./ui";
import { auth } from "./auth";
import { settings } from "./settings";
import { errors } from "./errors";
import { kb } from "./kb";
import { documents } from "./documents";
import { ask } from "./ask";
import { learn } from "./learn";
import { mobile } from "./mobile";
import { legal } from "./legal";
import { learnerProfile } from "./learnerProfile";
import { blog } from "./blog";
import { docs } from "./docs";
import { publicLibraries } from "./publicLibraries";
import { stars } from "./stars";
import { consent } from "./consent";

export const zh: Dictionary = { common, home, ui, auth, settings, errors, kb, documents, ask, learn, mobile, legal, learnerProfile, blog, docs, publicLibraries, stars, consent };
