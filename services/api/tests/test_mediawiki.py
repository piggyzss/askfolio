"""MediaWiki (维基百科) 页面的正文清理: 零件删掉、公式留下、文末参考文献删掉. 纯函数, 不联网."""

from app.rag.web import extract, mediawiki

PAGE = """<html><head><title>Supervised learning - Wikipedia</title></head><body>
<div class="mw-parser-output">
<table class="sidebar nomobile"><tr><td>Part of a series on</td></tr><tr><td>Machine learning</td></tr></table>
<div role="note" class="hatnote navigation-not-searchable">Main article: Bias–variance tradeoff</div>
<p>In machine learning, <b>supervised learning</b> learns a function from labeled pairs.<sup class="mw-ref reference" id="cite_ref-1"><a href="#cite_note-1">[1]</a></sup>
It estimates <math class="mwe-math-element mwe-math-element-inline" data-mw='{"name":"math","body":{"extsrc":"p(y\\\\mid x)"}}'><mi>p</mi></math>
and also <span class="mwe-math-element"><math alttext="{\\displaystyle y=f(x)}"><mi>y</mi></math></span>.
Some claim it is old.<sup class="noprint Inline-Template Template-Fact">[citation needed]</sup></p>
<p>The training set must be representative of the real world, gathered from experts or from measurements.</p>
<div class="mw-heading mw-heading2"><h2 id="Steps">Steps to follow</h2><span class="mw-editsection">[<a href="#">edit</a>]</span></div>
<p>First determine the type of training samples, then gather a training set that is large enough.</p>
<div class="mw-heading mw-heading2"><h2 id="See_also">See also</h2></div>
<ul><li>Unsupervised learning</li></ul>
<div class="mw-heading mw-heading2"><h2 id="References">References</h2></div>
<ol class="references"><li>Mitchell, Tom M. (2013). Machine learning.</li></ol>
<div class="navbox"><table><tr><td>Differentiable computing</td></tr></table></div>
</div></body></html>"""


def test_mediawiki_parts_are_removed_and_math_kept():
    got = extract.from_html(PAGE, "https://en.wikipedia.org/wiki/Supervised_learning")
    md = got.markdown
    assert "supervised learning" in md
    assert "Steps to follow" in md and "gather a training set" in md
    for noise in ("Part of a series", "Main article", "[1]", "[edit]", "citation needed",
                  "Differentiable computing", "References", "Mitchell", "See also"):  # fmt: skip
        assert noise not in md, noise
    assert "$p(y\\mid x)$" in md  # 新的渲染: TeX 在 data-mw 里
    assert "$y=f(x)$" in md  # 旧的渲染: alttext, 去掉外面的 {\displaystyle …}


def test_pages_without_mediawiki_are_untouched():
    html = '<html><body><article><p class="sidebar">Docs pages can use a class named sidebar too and it should stay here.</p><h2>References</h2><p>Kept: this site is not a wiki.</p></article></body></html>'
    md = extract.from_html(html, "https://example.com/docs").markdown
    assert "sidebar too" in md and "Kept" in md


def test_drop_back_matter_removes_whole_section_and_empty_headings():
    md = "# T\n\nIntro.\n\n## A\n\nBody.\n\n## General issues\n\n### Empty\n\n## Further reading\n\n- x\n\n### Sub\n\n- y\n\n## External links\n\n- z"
    assert mediawiki.drop_back_matter(md) == "# T\n\nIntro.\n\n## A\n\nBody."
