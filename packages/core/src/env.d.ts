// 共享包不依赖 Node 的类型 (@types/node), 只声明用到的这一项.
// process.env.NODE_ENV 在网页 (Next.js) 和手机 App (Metro) 里都会在打包时被替换成字面量.
declare const process: { env: { NODE_ENV?: string } };
