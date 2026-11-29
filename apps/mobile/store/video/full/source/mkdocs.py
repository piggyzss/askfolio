# 示例文档转成 PDF (Chrome 打印) 和 Word (python-docx), 给完整版的上传镜头用
import re, sys, subprocess, json, html
from docx import Document
SRC = "/Users/doudou/work/askfolio/apps/mobile/store/demo-docs/"
def blocks(md):
    for line in md.split("\n\n"):
        line = line.strip()
        if line: yield line
# Word: Why AI Makes Things Up
md = open(SRC + "Why AI Makes Things Up.md").read()
d = Document()
for b in blocks(md):
    if b.startswith("## "): d.add_heading(b[3:], level=2)
    elif b.startswith("# "): d.add_heading(b[2:], level=1)
    else: d.add_paragraph(b.replace("\n", " "))
d.save("fulldocs/Why AI Makes Things Up.docx")
# PDF 用的 HTML: How Language Models Work, Retrieval-Augmented Generation
for name in ["How Language Models Work", "Retrieval-Augmented Generation"]:
    md = open(SRC + name + ".md").read(); out = []
    for b in blocks(md):
        if b.startswith("## "): out.append(f"<h2>{html.escape(b[3:])}</h2>")
        elif b.startswith("# "): out.append(f"<h1>{html.escape(b[2:])}</h1>")
        else: out.append(f"<p>{html.escape(b.replace(chr(10), ' '))}</p>")
    open(f"fulldocs/{name}.html", "w").write("<html><head><meta charset='utf-8'><style>body{font-family:Georgia,serif;margin:60px;font-size:13pt;line-height:1.5}h1{font-size:24pt}h2{font-size:16pt;margin-top:24px}</style></head><body>" + "".join(out) + "</body></html>")
