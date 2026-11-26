"""索引: 后台任务的处理函数 (解析 → 切分 → 嵌入 → 切节 → 建议问题) 和它产出的派生数据.

    services/      业务: 索引任务 (indexing), 切节 (sectioning), 建议问题 (suggestions), 统一删除 (cleanup)
    repositories/  读写数据库: 块, 规范文本, 章节, 建议问题
"""
