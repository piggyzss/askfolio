/**
 * 手机号 (只支持中国大陆): 和后端 models._normalize_phone 同一条规则, 后端会再检查一遍.
 * 前端先查一遍是为了在发验证码之前就提示 "号码不对", 不白发一次请求.
 */

/** 去掉空格和横线, 去掉 +86 / 86 前缀 */
export const normalizePhone = (value: string) => value.replace(/[\s-]/g, "").replace(/^\+?86(?=1\d{10}$)/, "");

/** 1 开头, 第二位 3-9 的 11 位数字 (先 normalizePhone) */
export const isMainlandMobile = (normalized: string) => /^1[3-9]\d{9}$/.test(normalized);
