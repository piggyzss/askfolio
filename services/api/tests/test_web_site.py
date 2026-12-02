"""整站导入第一步: 找出一个文档站要导入哪些页 (app/rag/web/site.py). 不联网: 解析是纯函数, discover 注入假的网络."""

import pytest
from app.rag.web import site as site_mod
from app.rag.web.fetch import FetchBlocked, Response
from app.rag.web.site import (
    discover,
    from_index_pages,
    github_files,
    github_tree_of,
    normalize,
    page_links,
    parse_llms_txt,
    parse_sitemap,
    sitemaps_in_robots,
    under,
)


def test_under_respects_site_and_path_prefix():
    root = "https://nextjs.org/docs"
    assert under("https://nextjs.org/docs", root)
    assert under("https://nextjs.org/docs/app/routing#x", root)
    assert not under("https://nextjs.org/docsearch", root)  # 只是开头一样, 不是子路径
    assert not under("https://nextjs.org/blog", root)
    assert not under("https://evil.com/docs/app", root)
    assert under("https://react.dev/learn", "https://react.dev/")  # 根路径 = 整个网站


def test_normalize_dedupes_fragments_and_slashes():
    assert normalize("https://A.dev/docs/x/#top") == "https://a.dev/docs/x"
    assert normalize("https://a.dev") == "https://a.dev/"


def test_parse_llms_txt():
    text = """# Next.js

> The React framework.

## Docs

- [Routing](https://nextjs.org/docs/app/routing.md): how routes work
- [Caching](/docs/app/caching "Caching"): cache layers
"""
    assert parse_llms_txt(text, "https://nextjs.org/llms.txt") == [
        "https://nextjs.org/docs/app/routing.md",
        "https://nextjs.org/docs/app/caching",
    ]


def test_parse_sitemap_pages_and_index():
    pages = """<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
      <url><loc>https://a.dev/docs/a</loc></url><url><loc> https://a.dev/docs/b </loc></url></urlset>"""
    assert parse_sitemap(pages) == (["https://a.dev/docs/a", "https://a.dev/docs/b"], [])
    index = """<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
      <sitemap><loc>https://a.dev/sitemap-docs.xml</loc></sitemap></sitemapindex>"""
    assert parse_sitemap(index) == ([], ["https://a.dev/sitemap-docs.xml"])
    assert parse_sitemap("not xml") == ([], [])


def test_sitemaps_in_robots():
    robots = "User-agent: *\nDisallow: /admin\nSitemap: https://a.dev/sitemap.xml\nsitemap:https://a.dev/s2.xml"
    assert sitemaps_in_robots(robots) == ["https://a.dev/sitemap.xml", "https://a.dev/s2.xml"]


def test_github_tree_and_files():
    tree = github_tree_of("https://github.com/vercel/next.js/tree/canary/docs")
    assert tree is not None and (tree.owner, tree.repo, tree.branch, tree.path) == (
        "vercel",
        "next.js",
        "canary",
        "docs",
    )
    assert github_tree_of("https://github.com/vercel/next.js/blob/canary/readme.md") is None
    assert github_tree_of("https://nextjs.org/docs") is None
    listing = """{"tree": [
      {"path": "docs/b.mdx", "type": "blob"}, {"path": "docs/a.md", "type": "blob"},
      {"path": "docs/img.png", "type": "blob"}, {"path": "docs/sub", "type": "tree"},
      {"path": "packages/x.md", "type": "blob"}]}"""
    assert github_files(listing, tree) == [
        "https://raw.githubusercontent.com/vercel/next.js/canary/docs/a.md",
        "https://raw.githubusercontent.com/vercel/next.js/canary/docs/b.mdx",
    ]


def test_page_links():
    html = '<a href="/docs/a#x">A</a> <A HREF="b">B</A> <a href="#top">top</a>'
    assert page_links(html, "https://a.dev/docs/") == [
        "https://a.dev/docs/a",
        "https://a.dev/docs/b",
    ]


def fake_web(files: dict[str, str], redirects: dict[str, str] | None = None):
    """假的网络: 有的地址返回 200 + 内容, 其他 404; 记下请求过哪些地址."""
    asked: list[str] = []

    async def get(url: str) -> Response:
        asked.append(url)
        final = (redirects or {}).get(url, url)
        if final in files:
            return Response(final, 200, {}, files[final].encode())
        return Response(url, 404, {}, b"")

    return get, asked


async def test_discover_prefers_llms_txt_and_keeps_only_the_prefix():
    get, _ = fake_web({
        "https://a.dev/llms.txt": "- [A](https://a.dev/docs/a)\n- [Blog](https://a.dev/blog/x)\n- [B](/docs/b)",
    })  # fmt: skip
    found = await discover("https://a.dev/docs", user_agent="t", max_pages=10, get=get)
    assert found.method == "llms_txt"
    assert found.urls == ["https://a.dev/docs/a", "https://a.dev/docs/b"]
    assert not found.truncated


async def test_discover_falls_back_to_sitemap_then_crawl_and_caps():
    sitemap = (
        "<urlset>"
        + "".join(f"<url><loc>https://a.dev/docs/p{i}</loc></url>" for i in range(5))
        + "</urlset>"
    )
    get, _ = fake_web(
        {
            "https://a.dev/robots.txt": "Sitemap: https://a.dev/sm.xml",
            "https://a.dev/sm.xml": sitemap,
        }
    )
    found = await discover("https://a.dev/docs", user_agent="t", max_pages=3, get=get)
    assert found.method == "sitemap" and len(found.urls) == 3 and found.truncated

    get, _ = fake_web({
        "https://a.dev/docs": '<a href="/docs/one">1</a><a href="/blog">x</a>',
        "https://a.dev/docs/one": '<a href="/docs/two">2</a>',
    })  # fmt: skip
    found = await discover("https://a.dev/docs/", user_agent="t", max_pages=10, get=get)
    assert found.method == "crawl"
    assert found.urls == ["https://a.dev/docs", "https://a.dev/docs/one", "https://a.dev/docs/two"]


async def test_discover_github_tree():
    tree = '{"tree": [{"path": "docs/a.md", "type": "blob"}]}'
    get, _ = fake_web({"https://api.github.com/repos/o/r/git/trees/main?recursive=1": tree})
    found = await discover(
        "https://github.com/o/r/tree/main/docs", user_agent="t", max_pages=10, get=get
    )
    assert found.method == "github"
    assert found.urls == ["https://raw.githubusercontent.com/o/r/main/docs/a.md"]


async def test_discover_survives_blocked_requests():
    async def get(url: str) -> Response:
        raise FetchBlocked("network", "down")

    found = await discover("https://a.dev/docs", user_agent="t", max_pages=5, get=get)
    assert found.method == "crawl" and found.urls == ["https://a.dev/docs"]


async def test_from_index_pages_takes_links_on_given_pages_only():
    outline = (
        '<a href="/wiki/Neural_network">nn</a><a href="/wiki/Category:ML">cat</a>'
        '<a href="/wiki/Help:Contents">help</a><a href="https://other.org/x">x</a><a href="/wiki/Neural_network#a">dup</a>'
    )
    get, asked = fake_web({"https://en.wikipedia.org/wiki/Outline": outline})
    found = await from_index_pages(
        ["https://en.wikipedia.org/wiki/Outline"],
        "https://en.wikipedia.org/wiki",
        user_agent="t",
        max_pages=10,
        get=get,
    )
    assert found.method == "index_pages" and found.urls == [
        "https://en.wikipedia.org/wiki/Neural_network"
    ]
    assert asked == ["https://en.wikipedia.org/wiki/Outline"]  # 一层, 不往下找


async def test_crawl_resolves_relative_links_against_the_final_url():
    # /tutorial 跳到 /tutorial/ (Sphinx 的目录页): "appetite.html" 应该是 /tutorial/appetite.html
    get, _ = fake_web(
        {
            "https://docs.python.org/3/tutorial/": '<a href="appetite.html">1</a>',
            "https://docs.python.org/3/tutorial/appetite.html": "",
        },
        redirects={"https://docs.python.org/3/tutorial": "https://docs.python.org/3/tutorial/"},
    )
    found = await discover(
        "https://docs.python.org/3/tutorial/", user_agent="t", max_pages=10, get=get
    )
    assert "https://docs.python.org/3/tutorial/appetite.html" in found.urls


@pytest.fixture(autouse=True)
def no_retry_wait(monkeypatch):
    monkeypatch.setattr(site_mod, "RETRY_DELAY", 0)


async def test_list_files_are_retried_once_on_network_trouble():
    tries: list[str] = []

    async def get(url: str) -> Response:
        tries.append(url)
        if url == "https://a.dev/llms.txt" and tries.count(url) == 1:
            raise FetchBlocked("timeout", "slow")
        if url == "https://a.dev/llms.txt":
            return Response(url, 200, {}, b"- [A](https://a.dev/docs/a)")
        return Response(url, 404, {}, b"")

    found = await discover("https://a.dev/docs", user_agent="t", max_pages=5, get=get)
    assert found.method == "llms_txt" and tries.count("https://a.dev/llms.txt") == 2
