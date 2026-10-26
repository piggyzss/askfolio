"""领域异常。

第 4 层（领域层）只知道「这件事不被允许」，不知道 HTTP 状态码。
把异常翻译成 404 / 409 / 413 / 415 是第 3 层（接口层）的事，见 main.py 的异常处理器。

这样分的好处：同一个 service 函数以后被后台任务、CLI 脚本调用时，
抛出来的仍然是有意义的异常，而不是一个莫名其妙的 HTTPException。
"""


class DomainError(Exception):
    """所有领域异常的基类。"""


class NotFoundError(DomainError):
    """资源不存在，**或者存在但不属于当前用户**。

    两种情况故意不区分：返回 403 等于告诉攻击者「这个 id 是真的，只是你没权限」。
    """


class ConflictError(DomainError):
    """资源当前状态不允许这个操作（比如对一个还在跑的任务点「重试」）。"""


class UnsupportedFileTypeError(DomainError):
    pass


class FileTooLargeError(DomainError):
    pass


class PermanentJobError(DomainError):
    """任务失败，而且**重试也不会好**（文件损坏、编码不对、原始数据丢失）。

    worker 看到它就直接进 failed，不浪费重试次数。
    其他异常（网络抖动、数据库超时）默认当作可重试。
    这个区分很重要：把所有错误都重试，坏文件会占着 worker 白跑 N 次；
    把所有错误都不重试，一次网络抖动就要用户手动点重试。
    """
