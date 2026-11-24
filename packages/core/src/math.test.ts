import { describe, expect, it } from "vitest";
import { latexToText, plainMath } from "./math";

describe("latexToText", () => {
  it("turns a chemical equation into readable text", () => {
    expect(latexToText(String.raw`6\text{ CO}_2 + 6\text{ H}_2\text{O} + \text{light} \rightarrow \text{C}_6\text{H}_{12}\text{O}_6 + 6\text{ O}_2`)).toBe(
      "6 CO₂ + 6 H₂O + light → C₆H₁₂O₆ + 6 O₂",
    );
  });

  it("superscripts, Greek letters and operators", () => {
    expect(latexToText(String.raw`E = mc^2`)).toBe("E = mc²");
    expect(latexToText(String.raw`\Delta G \leq 0, \alpha \times \beta`)).toBe("ΔG ≤ 0, α × β");
    expect(latexToText(String.raw`25^\circ C`)).toBe("25° C");
  });

  it("falls back to a readable form when there is no Unicode character", () => {
    expect(latexToText(String.raw`\frac{a+b}{2}`)).toBe("(a+b)/2");
    expect(latexToText(String.raw`\sqrt{x}`)).toBe("√x");
    expect(latexToText(String.raw`x^{k+1}`)).toBe("x^(k+1)");
    expect(latexToText(String.raw`\sin x`)).toBe("sin x");
  });
});

describe("plainMath", () => {
  it("converts $…$, $$…$$, \\(…\\) and \\[…\\]", () => {
    expect(plainMath(String.raw`Water is $\text{H}_2\text{O}$.`)).toBe("Water is H₂O.");
    expect(plainMath("Energy: $$E = mc^2$$")).toBe("Energy: E = mc²");
    expect(plainMath(String.raw`So \(x^2\) and \[y_1\]`)).toBe("So x² and y₁");
  });

  it("leaves money and code alone", () => {
    expect(plainMath("It costs $5 and $10.")).toBe("It costs $5 and $10.");
    expect(plainMath("Use `$x_1$` in code")).toBe("Use `$x_1$` in code");
    expect(plainMath("```\n$a_b$\n```")).toBe("```\n$a_b$\n```");
  });

  it("keeps citation marks next to a formula", () => {
    expect(plainMath(String.raw`it makes $\text{O}_2$ [1].`)).toBe("it makes O₂ [1].");
  });
});
