"""手机号登录的短信验证码: 发一条, 再核对用户填的对不对.

和 LLM 网关一样写成接口 (Protocol), 业务代码只认它:
    FakeSms     本地开发和测试: 不发短信, 验证码固定 000000, 打印在日志里
    AliyunSms   线上: 阿里云 "号码认证服务 - 短信认证"
    ReviewSms   套在上面两个外面: App Store 审核用的那一个号码不发短信, 用固定验证码 (没配就不套)

为什么用阿里云的短信认证, 而不是普通的短信服务: 普通短信要申请签名和模板, 个人账号过不了审;
短信认证给个人开发者预置了签名和模板, 实名后直接调接口.
它还替我们生成, 保存, 核对验证码 (SendSmsVerifyCode / CheckSmsVerifyCode),
所以我们的数据库里不存验证码.

号码一律是 11 位的中国大陆手机号 (短信认证只支持 +86), 由 auth/schemas.py 的 PhoneNumber 先规整好.
"""

import json
import secrets
from functools import lru_cache
from typing import Any, NoReturn, Protocol

from alibabacloud_dypnsapi20170525 import models as aliyun_models
from alibabacloud_dypnsapi20170525.client import Client as AliyunClient
from alibabacloud_tea_openapi import models as open_api_models

from app.core.config import Settings, get_settings
from app.core.errors import (
    PhoneCodeTooFrequentError,
    PhoneNumberRejectedError,
    PhoneSignInUnavailableError,
)
from app.core.faults import SMS_CODES, fault_for
from app.core.logs import LogEvent, log_event

# 验证码多久有效, 同一个号码多久能再发一次 (秒). 前端的倒计时用 RESEND_SECONDS
CODE_VALID_SECONDS = 300
RESEND_SECONDS = 60


class SmsVerifier(Protocol):
    async def send_code(self, phone: str) -> None:
        """给这个号码发一条验证码. 太频繁 / 号码不能用 / 服务出错时抛对应的 DomainError."""
        ...

    async def check_code(self, phone: str, code: str) -> bool:
        """用户填的验证码对不对 (过期的, 被新的一条顶掉的, 都算不对)."""
        ...


def mask(phone: str) -> str:
    """日志和界面里只露尾号: 138****8000 → ****8000. 完整号码不进日志."""
    return f"****{phone[-4:]}"


class FakeSms:
    """开发用: 不发短信, 验证码永远是 000000. 只在开发环境启用 (见 get_sms)."""

    CODE = "000000"

    async def send_code(self, phone: str) -> None:
        log_event(LogEvent.DEV_SMS_CODE, phone=mask(phone), code=self.CODE)

    async def check_code(self, phone: str, code: str) -> bool:
        return code == self.CODE


# 阿里云返回的错误码 → 我们的错误. 没列出来的都按 "服务暂时不可用" 处理
_TOO_FREQUENT = {
    "biz.FREQUENCY",
    "FREQUENCY_FAIL",
    "isv.BUSINESS_LIMIT_CONTROL",
    "BUSINESS_LIMIT_CONTROL",
    "LimitExceeded.SmsCode",
    "isp.QPS_LIMIT",
}
# 我们自己账号的问题 (欠费停机, 签名 / 模板不对, 子账号没权限, AccessKey 不对): 用户解决不了,
# 用户照样只看到 "暂时不可用"; 日志里单独记成 SMS_ACCOUNT_PROBLEM (L0502), 提醒去阿里云控制台处理
_OUR_ACCOUNT = {
    # 欠费停机 (2026-11-19 真遇到过: "Account suspended due to an insufficient balance")
    "isv.OUT_OF_SERVICE",
    "isv.AMOUNT_NOT_ENOUGH",
    "isv.ACCOUNT_ABNORMAL",
    "isv.ACCOUNT_NOT_EXISTS",
    "isv.SMS_SIGNATURE_ILLEGAL",
    "isv.SMS_TEMPLATE_ILLEGAL",
    "isv.SMS_SIGN_ILLEGAL",
    "isv.INVALID_PARAMETERS",
    "Forbidden.RAM",
    "Forbidden.NoPermission",
    "NoPermission",
    "InvalidAccessKeyId.NotFound",
    "InvalidAccessKeyId.Inactive",
    "SignatureDoesNotMatch",
}
_BAD_NUMBER = {
    "isv.MOBILE_NUMBER_ILLEGAL",
    "MOBILE_NUMBER_ILLEGAL",
    "InvalidPhoneNumber.Check",
    "isv.PARAMETERS_MISMATCH",
}


class AliyunSms:
    def __init__(self, settings: Settings) -> None:
        secret = settings.aliyun_access_key_secret
        assert secret is not None  # 配置校验 (_aliyun_sms_complete) 已经保证配全了
        self._client: Any = AliyunClient(
            open_api_models.Config(
                access_key_id=settings.aliyun_access_key_id,
                access_key_secret=secret.get_secret_value(),
                endpoint="dypnsapi.aliyuncs.com",
            )
        )
        self._sign_name = settings.aliyun_sms_sign_name
        self._template_code = settings.aliyun_sms_template_code

    async def send_code(self, phone: str) -> None:
        request = aliyun_models.SendSmsVerifyCodeRequest(
            phone_number=phone,
            sign_name=self._sign_name,
            template_code=self._template_code,
            # ##code## = 让阿里云生成验证码 (它生成的, CheckSmsVerifyCode 才能核对).
            # min 是模板里 "有效期 ${min} 分钟" 的变量
            template_param=json.dumps({"code": "##code##", "min": str(CODE_VALID_SECONDS // 60)}),
            code_length=6,
            code_type=1,  # 纯数字
            valid_time=CODE_VALID_SECONDS,
            interval=RESEND_SECONDS,
            duplicate_policy=1,  # 新发的一条让旧的失效
        )
        body = await self._call(self._client.send_sms_verify_code_async(request))
        if body.code != "OK":
            self._raise(body.code, body.message)

    async def check_code(self, phone: str, code: str) -> bool:
        request = aliyun_models.CheckSmsVerifyCodeRequest(
            phone_number=phone, verify_code=code, case_auth_policy=1
        )
        body = await self._call(self._client.check_sms_verify_code_async(request))
        if body.code != "OK":
            # "验证失败" 有时以错误码的形式回来, 不是 VerifyResult; 都当作验证码不对
            if body.code == "isv.ValidateFail":
                return False
            self._raise(body.code, body.message)
        # code=OK 只说明调用成功; 对不对只看 VerifyResult (PASS / UNKNOWN)
        return bool(body.model and body.model.verify_result == "PASS")

    async def _call(self, pending: Any) -> Any:
        """发请求, 返回响应体. SDK 遇到 4xx 会抛异常 (异常上带着阿里云的错误码)"""
        try:
            response = await pending
        except Exception as e:
            code = str(getattr(e, "code", "") or "")
            if code == "isv.ValidateFail":
                return aliyun_models.CheckSmsVerifyCodeResponseBody(code=code)
            self._raise(code, str(getattr(e, "message", e)))
        return response.body

    @staticmethod
    def _raise(code: str, message: str | None) -> NoReturn:
        if code in _TOO_FREQUENT:
            raise PhoneCodeTooFrequentError(
                "too many codes sent to this number", details={"retry_after": RESEND_SECONDS}
            )
        if code in _BAD_NUMBER:
            raise PhoneNumberRejectedError("this number can't receive codes")
        # 我们这边的问题 (账号, 网络, 没见过的错误码): 记下来排查, 用户看到的都是 "暂时用不了"
        ours = code in _OUR_ACCOUNT
        event = LogEvent.SMS_ACCOUNT_PROBLEM if ours else LogEvent.SMS_PROVIDER_FAILED
        log_event(event, provider="aliyun", provider_code=code, detail=message)
        raise PhoneSignInUnavailableError("phone sign-in is unavailable", retryable=True)


@lru_cache
def _aliyun() -> AliyunSms:
    return AliyunSms(get_settings())


def get_sms() -> SmsVerifier | None:
    """当前环境用哪个短信服务 (FastAPI 依赖). None = 手机号登录没开.

    fake 只在开发环境生效: 线上忘了配阿里云时, 手机号登录直接关掉,
    而不是带着 "000000 能登录任何号码" 上线. 测试里用 dependency_overrides 换成假实现.
    """
    s = get_settings()
    if fault_for("sms") is not None:
        return DrillSms()  # 故障演练 (只在开发环境, 见 app/core/faults.py)
    if s.sms_provider == "aliyun":
        sms: SmsVerifier | None = _aliyun()
    else:
        sms = FakeSms() if s.environment == "development" else None
    if sms is not None and s.review_phone and s.review_code:
        return ReviewSms(sms, s.review_phone, s.review_code.get_secret_value())
    return sms


class ReviewSms:
    """App Store 审核用的测试账号 (配置见 config.py 的 review_phone):
    审核员在美国, 收不到我们发的短信. 这一个号码不发短信, 填固定的验证码就能登录;
    其他号码原样交给真正的短信服务.
    号码一般用一个不存在的号段, 不会撞上真实用户."""

    def __init__(self, inner: SmsVerifier, phone: str, code: str) -> None:
        self._inner = inner
        self._phone = phone
        self._code = code

    async def send_code(self, phone: str) -> None:
        if phone != self._phone:
            await self._inner.send_code(phone)

    async def check_code(self, phone: str, code: str) -> bool:
        if phone != self._phone:
            return await self._inner.check_code(phone, code)
        # 逐字比较的耗时和猜对几位有关 (能被一位一位试出来); compare_digest 耗时固定
        return secrets.compare_digest(code, self._code)


class DrillSms(FakeSms):
    """故障演练: 发验证码时按配置返回阿里云的错误码, 走和线上一样的错误码处理 (AliyunSms._raise)."""

    async def send_code(self, phone: str) -> None:
        fault = fault_for("sms")
        kind = fault[0] if fault else "down"
        AliyunSms._raise(SMS_CODES.get(kind, SMS_CODES["down"]), f"drill: sms {kind}")
