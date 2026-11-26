"""照片的预处理 (纯函数, 不碰数据库, 不调模型): 读图 → 转正 → 缩小 → 存成 JPEG, 顺便量一下清不清楚.

    原图 (JPEG / PNG / WebP) ──▶ 按 EXIF 转正 ──▶ 长边缩到 2000 像素 ──▶ JPEG 85%
                                                   └──▶ 清晰度 (sharpness): 太糊的不花钱识别, 请用户重拍

为什么在服务端再处理一遍 (手机上已经压过了):
  - 不信客户端: 传上来的可能是 1 亿像素的原图, 也可能是改了后缀的别的文件. 这里统一成一种格式、一个尺寸上限.
  - 方向: 手机拍的照片常常是「像素横着存, EXIF 里写着要转 90 度」. 不转正, 模型看到的是躺着的字.
  - 2000 像素: 识别文字到这个尺寸就够了 (再大只是更贵、更慢); 存原图也省空间.

清晰度用的是常见的「拉普拉斯方差」: 拉普拉斯算子突出边缘, 照片越清楚边缘越锐利, 结果的方差越大.
先缩到同一个尺寸 (长边 1000) 再算, 不同分辨率的照片才能比. 阈值在 config.py 的 photo_min_sharpness.
"""

import io
from dataclasses import dataclass

from PIL import Image, ImageFilter, ImageOps, ImageStat, UnidentifiedImageError

from app.core.errors import PhotoUnsupportedError

MAX_EDGE = 2000
SHARPNESS_EDGE = 1000
JPEG_QUALITY = 85
# 解码前先挡住「图片炸弹」: 一个很小的文件声称有几亿像素, 一解码就吃光内存
MAX_PIXELS = 60_000_000
FORMATS = {"JPEG", "PNG", "WEBP"}

# 拉普拉斯算子 (3×3). 结果可能是负的, 加 128 的偏移存进 0-255 的灰度图里, 方差不受偏移影响
_LAPLACE = ImageFilter.Kernel((3, 3), (0, 1, 0, 1, -4, 1, 0, 1, 0), scale=1, offset=128)


@dataclass(frozen=True)
class Prepared:
    jpeg: bytes
    width: int
    height: int
    sharpness: float


def sharpness(image: Image.Image) -> float:
    gray = ImageOps.grayscale(image)
    gray.thumbnail((SHARPNESS_EDGE, SHARPNESS_EDGE))
    return round(ImageStat.Stat(gray.filter(_LAPLACE)).var[0], 1)


def prepare(data: bytes) -> Prepared:
    """原始字节 → 转正, 缩好的 JPEG + 清晰度. 不是 JPEG / PNG / WebP, 或者坏了读不出来, 抛 PhotoUnsupportedError."""
    try:
        with Image.open(io.BytesIO(data)) as probe:
            if probe.format not in FORMATS:
                raise PhotoUnsupportedError(f"unsupported image format {probe.format}")
            if probe.width * probe.height > MAX_PIXELS:
                raise PhotoUnsupportedError("image has too many pixels")
            image = ImageOps.exif_transpose(probe)
            image.load()
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as e:
        raise PhotoUnsupportedError("file is not a readable JPEG / PNG / WebP image") from e
    # 透明背景 (PNG 截图) 铺成白底, 不然转 JPEG 时透明的地方变黑
    if image.mode in ("RGBA", "LA", "P"):
        image = image.convert("RGBA")
        background = Image.new("RGB", image.size, "white")
        background.paste(image, mask=image.getchannel("A"))
        image = background
    else:
        image = image.convert("RGB")
    image.thumbnail((MAX_EDGE, MAX_EDGE))
    out = io.BytesIO()
    image.save(out, "JPEG", quality=JPEG_QUALITY, optimize=True)
    return Prepared(out.getvalue(), image.width, image.height, sharpness(image))
