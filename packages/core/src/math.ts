/**
 * 回答里的 LaTeX 公式 → 普通文字 (Unicode 上下标和符号). 网页和手机的回答排版都先过一遍它.
 *
 * 为什么不真的排版公式: 手机上要在每个公式里嵌一个网页视图 (原生模块, 要重新打包 App, 也重);
 * 回答里的公式多是化学式和简单的式子, 转成文字已经很好读:
 *   $6\text{ CO}_2 \rightarrow \text{C}_6\text{H}_{12}\text{O}_6$   →   6 CO₂ → C₆H₁₂O₆
 * 复杂的公式退化成能看懂的写法 (\frac{a}{b} → a/b, \sqrt{x} → √x), 不会出现满屏的反斜杠.
 *
 * 认哪些是公式: $$…$$, \[…\], \(…\), 以及 $…$ —— 最后这种只在里面有 \ ^ _ { 之一时才算,
 * 免得把「$5 and $10」这种钱当成公式. 行内代码 (`…`) 和代码块 (```) 里的不动.
 */

const SUP: Record<string, string> = {
  "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹",
  "+": "⁺", "-": "⁻", "=": "⁼", "(": "⁽", ")": "⁾", n: "ⁿ", i: "ⁱ", x: "ˣ", y: "ʸ", "°": "°",
};
const SUB: Record<string, string> = {
  "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄", "5": "₅", "6": "₆", "7": "₇", "8": "₈", "9": "₉",
  "+": "₊", "-": "₋", "=": "₌", "(": "₍", ")": "₎", a: "ₐ", e: "ₑ", i: "ᵢ", j: "ⱼ", n: "ₙ", o: "ₒ", x: "ₓ",
};

const SYMBOLS: Record<string, string> = {
  rightarrow: "→", to: "→", longrightarrow: "→", leftarrow: "←", gets: "←", leftrightarrow: "↔", Rightarrow: "⇒",
  Leftarrow: "⇐", Leftrightarrow: "⇔", rightleftharpoons: "⇌", implies: "⇒", iff: "⇔", uparrow: "↑", downarrow: "↓",
  times: "×", cdot: "·", div: "÷", pm: "±", mp: "∓", leq: "≤", le: "≤", geq: "≥", ge: "≥", neq: "≠", ne: "≠",
  approx: "≈", sim: "∼", equiv: "≡", propto: "∝", infty: "∞", sum: "Σ", prod: "∏", int: "∫", partial: "∂",
  nabla: "∇", degree: "°", circ: "°", in: "∈", notin: "∉", subset: "⊂", cup: "∪", cap: "∩", forall: "∀",
  exists: "∃", ldots: "…", cdots: "⋯", dots: "…", angle: "∠", perp: "⊥", parallel: "∥", percent: "%",
  alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ε", varepsilon: "ε", zeta: "ζ", eta: "η", theta: "θ",
  iota: "ι", kappa: "κ", lambda: "λ", mu: "μ", nu: "ν", xi: "ξ", pi: "π", rho: "ρ", sigma: "σ", tau: "τ",
  upsilon: "υ", phi: "φ", varphi: "φ", chi: "χ", psi: "ψ", omega: "ω", Gamma: "Γ", Delta: "Δ", Theta: "Θ",
  Lambda: "Λ", Xi: "Ξ", Pi: "Π", Sigma: "Σ", Phi: "Φ", Psi: "Ψ", Omega: "Ω",
};

// 只留里面文字的命令: \text{…} \mathrm{…} …
const KEEP_CONTENT = /\\(?:text|mathrm|mathbf|mathit|mathsf|mathtt|textbf|textit|operatorname|boldsymbol|mbox)\s*\{([^{}]*)\}/g;

/** 读一个「参数」: {…} (可以嵌套) 或者一个字符; 返回 [内容, 读完后的位置] */
function arg(s: string, i: number): [string, number] {
  while (s[i] === " ") i++;
  if (s[i] !== "{") return [s[i] ?? "", i + 1];
  let depth = 0;
  for (let j = i; j < s.length; j++) {
    if (s[j] === "{") depth++;
    else if (s[j] === "}" && --depth === 0) return [s.slice(i + 1, j), j + 1];
  }
  return [s.slice(i + 1), s.length];
}

/** 一段内容能整个换成上标 / 下标字符就换, 不能就写成 ^(…) / _(…) */
function script(text: string, map: Record<string, string>, mark: string): string {
  const chars = [...text];
  if (chars.length && chars.every((c) => map[c])) return chars.map((c) => map[c]).join("");
  return chars.length === 1 ? `${mark}${text}` : `${mark}(${text})`;
}

const simple = (x: string) => /^[\w.]+$/.test(x);

/** 一个 LaTeX 式子 (不带 $) → 文字 */
export function latexToText(src: string): string {
  let s = src.replace(KEEP_CONTENT, "$1").replace(/\\(?:left|right|displaystyle|limits)\b/g, "");
  s = s.replace(/\^\s*\\circ\b/g, "°").replace(/\\[,;:!]|\\quad|\\qquad|~/g, " ").replace(/\\%/g, "%");
  let out = "";
  for (let i = 0; i < s.length; ) {
    const c = s[i];
    if (c === "\\") {
      const name = /^[A-Za-z]+/.exec(s.slice(i + 1))?.[0] ?? "";
      let j = i + 1 + name.length;
      if (name === "frac" || name === "dfrac" || name === "tfrac") {
        const [a, j1] = arg(s, j);
        const [b, j2] = arg(s, j1);
        const top = latexToText(a);
        const bottom = latexToText(b);
        out += `${simple(top) ? top : `(${top})`}/${simple(bottom) ? bottom : `(${bottom})`}`;
        i = j2;
      } else if (name === "sqrt") {
        const [a, j1] = arg(s, j);
        const inner = latexToText(a);
        out += simple(inner) ? `√${inner}` : `√(${inner})`;
        i = j1;
      } else if (name in SYMBOLS) {
        out += SYMBOLS[name];
        // LaTeX 里命令后面的空格只是分隔, 不显示: \Delta G 是 ΔG. 箭头、运算符两边留着空格更好读
        i = /\p{L}/u.test(SYMBOLS[name]) && s[j] === " " && /\w/.test(s[j + 1] ?? "") ? j + 1 : j;
      } else if (!name) {
        out += s[i + 1] ?? ""; // \{ \} \$ 这类: 留下后面那个字符
        i += 2;
      } else {
        // 不认识的命令: 去掉反斜杠, 留下名字 (比如 \sin → sin)
        out += name;
        i = j;
      }
    } else if (c === "^" || c === "_") {
      const [a, j1] = arg(s, i + 1);
      const inner = latexToText(a);
      out += script(inner, c === "^" ? SUP : SUB, c);
      i = j1;
    } else if (c === "{" || c === "}") {
      i++;
    } else {
      out += c;
      i++;
    }
  }
  return out.replace(/[ \t]+/g, " ").trim();
}

// 公式的几种写法; $…$ 的内容要有 \ ^ _ { 之一才算 (钱数不算)
const MATH = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$(?!\s)([^$\n]*?[\\^_{][^$\n]*?)(?<!\s)\$/g;

/** 一整段回答: 把里面的公式换成文字; 代码 (``` 块和 `行内`) 里的原样保留 */
export function plainMath(text: string): string {
  if (!/[$\\]/.test(text)) return text;
  // 按代码切开: 奇数段是代码, 不动
  return text
    .split(/(```[\s\S]*?(?:```|$)|`[^`\n]*`)/)
    .map((part, i) => (i % 2 ? part : part.replace(MATH, (_m, a, b, c, d) => latexToText(a ?? b ?? c ?? d))))
    .join("");
}
