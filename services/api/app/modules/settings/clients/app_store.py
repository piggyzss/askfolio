"""验证 App Store 的交易 (StoreKit 2): App 买完拿到一段苹果签过名的 JWS, 交给这里验.

验的是什么 (苹果官方库 app-store-server-library 的 SignedDataVerifier):
  签名一路连到苹果根证书 (app/assets/apple/AppleRootCA-G3.cer, 从 apple.com/certificateauthority 下载的公开证书)
  → bundle id 是我们的 App → 环境对 (正式 / 沙盒) → 正式环境还要核对 App 的 Apple ID.
验过了, 里面的 transactionId / productId 才可信 (App 发来的其他字段都可能是伪造的).

正式和沙盒都收: TestFlight 和苹果审核员买东西走的是沙盒, 不收的话审核时买不了, 会被拒.
不连网查证书吊销 (enable_online_checks=False): 少一次对外请求; 苹果的证书很少吊销, 被吊销的交易会走退款, 以后接退款通知再扣.
"""

from functools import lru_cache
from pathlib import Path

from appstoreserverlibrary.models.Environment import Environment
from appstoreserverlibrary.models.JWSTransactionDecodedPayload import JWSTransactionDecodedPayload
from appstoreserverlibrary.signed_data_verifier import SignedDataVerifier, VerificationException

from app.core.config import get_settings

_CERTS = Path(__file__).resolve().parents[3] / "assets" / "apple"


@lru_cache
def _verifiers() -> tuple[SignedDataVerifier, ...]:
    s = get_settings()
    roots = [p.read_bytes() for p in sorted(_CERTS.glob("*.cer"))]
    production = SignedDataVerifier(
        roots, False, Environment.PRODUCTION, s.apple_bundle_id, s.apple_app_id
    )
    sandbox = SignedDataVerifier(roots, False, Environment.SANDBOX, s.apple_bundle_id)
    return (production, sandbox) if s.apple_app_id is not None else (sandbox,)


def verify_transaction(signed: str) -> JWSTransactionDecodedPayload | None:
    """验过返回交易内容; 验不过 (任何一个环境都不认) 返回 None."""
    for verifier in _verifiers():
        try:
            return verifier.verify_and_decode_signed_transaction(signed)
        except VerificationException:
            continue
    return None
