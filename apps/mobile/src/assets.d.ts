/** 打包进 App 的图片 (Metro 把 import 换成资源编号): 现在只有通关彩蛋的动图 (assets/celebrate/*.gif) */
declare module "*.gif" {
  const source: import("react-native").ImageSourcePropType;
  export default source;
}
