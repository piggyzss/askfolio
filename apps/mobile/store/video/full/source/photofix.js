// 网页预览里「拍照上传」发出去的表单不是文件 (手机上用本机路径, 浏览器不认): 录制时把请求体换成真正的照片, 后端照常识别
module.exports = async (p, jpgPath) => {
  const fs = require("fs");
  const jpg = fs.readFileSync(jpgPath);
  await p.route("**/photo-pages", async (route) => {
    const req = route.request();
    if (req.method() !== "POST") return route.continue();
    const B = "----askfolio" + Date.now();
    const body = Buffer.concat([Buffer.from(`--${B}\r\nContent-Disposition: form-data; name="file"; filename="page.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`), jpg, Buffer.from(`\r\n--${B}--\r\n`)]);
    const headers = { ...req.headers(), "content-type": `multipart/form-data; boundary=${B}` };
    delete headers["content-length"];
    route.continue({ postData: body, headers });
  });
};
