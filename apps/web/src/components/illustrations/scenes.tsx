/**
 * 场景插画: 每个都是一张完整的 SVG, 由 parts.tsx 的零件拼成. 纯装饰, 一律 aria-hidden.
 * 尺寸由调用方的 className 决定 (宽度), 高度按 viewBox 比例自动算.
 *
 *   PreparingArt                    Learn 开一轮时等出题的动画插画
 *   UploadArt / IndexArt / AskArt / LearnArt   首页 "How it works" 四步 (UploadArt 也用在上传拖放区)
 *                                   LearnArt 也用在知识库的 Learn 标签: 题卡 + Folio + 对勾气泡
 *                                   AskArt 也用在设置页「连接」的解锁说明 (不是 App 用户时)
 *   SignInArt                       登录页
 *   LostArt                         404
 *   OopsArt                         出错页
 *   EmptyBoxArt                     知识库里还没有文档 (访客看到的空状态)
 *   FolderArt                       知识库卡片上的文件夹
 *   NewFolderArt                    新建知识库弹窗的头图
 *   FileTileArt                     文档列表行首的小文件 (写着扩展名)
 *   FolioMark                       单独的吉祥物 (首页预览卡片上坐着的那只)
 *   FolioFaceArt                    只有 Folio, 可选表情 (闪卡自评的按钮)
 *   SparkleMark                     单独的一颗星
 *   ReportArt                       学习报告页顶部紫色海报右边: 一叠报告纸 + Folio (和手机端 features/learn/report-art.tsx 同一张)
 */

import { type ArtColor, Bubble, Dot, Folio, type Mood, Paper, type Place, place, Sparkle, type SparkColor, TINT } from "./parts";

function Art({ viewBox, className = "", children }: { viewBox: string; className?: string; children: React.ReactNode }) {
  return (
    <svg viewBox={viewBox} aria-hidden="true" className={`block h-auto ${className}`}>
      {children}
    </svg>
  );
}

/** 主体脚下的一道淡影子: 三步插画都有, 看起来站在同一个平面上 (Folio 自带, 不用再加) */
function Ground({ cx = 100, cy, rx }: { cx?: number; cy: number; rx: number }) {
  return <ellipse cx={cx} cy={cy} rx={rx} ry="3" className="fill-art-ink/10" />;
}

function Halo({ cx, cy, r, color = "fill-art-lilac/15" }: { cx: number; cy: number; r: number; color?: string }) {
  return <circle cx={cx} cy={cy} r={r} className={color} />;
}

/**
 * 上传: 一张纸从文件夹里往上升.
 * 放在带 group 的容器里时会动: 悬停时纸升高一点; active (文件拖到上方 / 正在上传) 时升得更高
 */
export function UploadArt({ className, active = false }: { className?: string; active?: boolean }) {
  const lift = active ? "-translate-y-4" : "group-hover:-translate-y-2";
  return (
    <Art viewBox="0 0 200 150" className={`overflow-visible ${className}`}>
      <Halo cx={100} cy={73} r={58} color="fill-art-butter/20" />
      <Ground cy={140} rx={46} />
      <g transform="translate(40 47)">
        <FolderBack tone={FOLDER_STRONG} />
        <Sheet x={18} y={-4} scale={1.12} rotate={-10} stripe="fill-art-sky" />
        <g className={`transition-transform duration-300 ease-out ${lift}`}>
          <Sheet x={44} y={-20} scale={1.22} rotate={5} stripe="fill-art-lilac" />
          {/* 徽章加一圈白边: 压在纸角上也分得清 */}
          <circle cx="92" cy="-18" r="11" className="fill-art-lilac-deep stroke-art-paper" strokeWidth="2.5" />
          <path d="M92 -12.5v-11M87.5 -19 92 -23.5 96.5 -19" className="fill-none stroke-white" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </g>
        <FolderFront tone={FOLDER_STRONG} />
      </g>
      <Sparkle x={48} y={41} r={8} color="butter" />
      <Sparkle x={162} y={11} r={4} color="lilac" />
      <Dot x={170} y={80} r={3} color="coral" />
      <Dot x={30} y={109} r={2.5} color="sky" />
    </Art>
  );
}

// 索引切出来的三块; from: 连线从原文右边的哪个高度出发
const CHUNKS = [
  { y: 34, x: 112, from: 60, c: "fill-art-butter" },
  { y: 62, x: 120, from: 74, c: "fill-art-peach" },
  { y: 90, x: 112, from: 88, c: "fill-art-sky" },
];

/** 索引: 一篇文档被切成三段彩色的块 (虚线连过去), 放大镜在看其中一段 */
export function IndexArt({ className }: { className?: string }) {
  return (
    <Art viewBox="0 0 200 150" className={className}>
      <Halo cx={104} cy={78} r={58} color="fill-art-lilac/20" />
      <Ground cy={132} rx={52} />
      <Paper x={22} y={36} w={56} h={72} rx={4} rotate={-6} color="lilac" />
      {/* 原文 → 三块: 点状虚线, 一眼看出 "切成了三段" */}
      {CHUNKS.map((b) => (
        <path
          key={b.y}
          d={`M83 ${b.from}C${b.x - 14} ${b.from} ${b.x - 16} ${b.y + 11} ${b.x - 3} ${b.y + 11}`}
          className="fill-none stroke-art-lilac-deep/60"
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray="0.5 5"
        />
      ))}
      {CHUNKS.map((b) => (
        <g key={b.y}>
          <rect x={b.x} y={b.y} width="62" height="22" rx="4" className={b.c} />
          {/* 块里的字用白色: 半透明黑压在彩色上发脏 */}
          <rect x={b.x + 9} y={b.y + 6.5} width="30" height="3.5" rx="1.75" className="fill-white/85" />
          <rect x={b.x + 9} y={b.y + 12.5} width="18" height="3.5" rx="1.75" className="fill-white/85" />
        </g>
      ))}
      {/* 放大镜: 深紫 (和插画同一套颜色, 不用纯黑) + 镜片高光. 放在带 group 的容器里时, 悬停会轻轻往上一抬 */}
      <g className="transition-transform duration-300 ease-out group-hover:-translate-y-1.5">
        <path d="M175 115l9 9" className="stroke-art-lilac-deep" strokeWidth="5.5" strokeLinecap="round" />
        <circle cx="164" cy="104" r="15" className="fill-art-paper/60 stroke-art-lilac-deep" strokeWidth="3.5" />
        <path d="M155.5 100a9.5 9.5 0 0 1 6.5-5.5" className="fill-none stroke-white" strokeWidth="2.2" strokeLinecap="round" />
      </g>
      <Sparkle x={26} y={28} r={8} color="butter" />
      <Sparkle x={104} y={26} r={4} color="coral" />
      <Dot x={190} y={52} r={3} color="mint" />
      <Dot x={30} y={124} r={2.5} color="sky" />
    </Art>
  );
}

// 回答气泡: 圆角矩形 + 右下角的尾巴, 画成一条路径
const ANSWER_BUBBLE = "M79 28H169A7 7 0 0 1 176 35V71A7 7 0 0 1 169 78H158L165 89L145 78H79A7 7 0 0 1 72 71V35A7 7 0 0 1 79 28Z";

/**
 * 提问: Folio 在问, 回答气泡里带着引用角标.
 * 层次: 气泡的影子 → 浅紫气泡 → 文字和角标 → 最前面的 Folio. 气泡不要太大, 后面的光晕要露出来一些
 */
export function AskArt({ className }: { className?: string }) {
  return (
    <Art viewBox="0 0 200 150" className={className}>
      <Halo cx={100} cy={78} r={58} color="fill-art-peach/20" />

      {/* 气泡整体往右歪一点, 往下放: 左下角被 Folio 挡住一点, 前后关系更自然 */}
      <g transform="translate(-12 8) rotate(5 124 58)">
        {/* 气泡: 往下错开的影子 + 浅紫底 */}
        <path d={ANSWER_BUBBLE} transform="translate(0 3)" className="fill-art-lilac-deep/15" />
        <path d={ANSWER_BUBBLE} className="fill-[color-mix(in_srgb,var(--color-art-lilac)_45%,var(--color-surface))]" />

        {/* 三行回答: 第一行深一点, 像标题 */}
        <rect x="85" y="39" width="62" height="5" rx="2.5" className="fill-art-lilac-deep/55" />
        <rect x="85" y="50" width="48" height="5" rx="2.5" className="fill-art-lilac-deep/30" />
        <rect x="85" y="61" width="32" height="5" rx="2.5" className="fill-art-lilac-deep/30" />
        {[0, 1].map((i) => (
          <g key={i}>
            <circle cx={135 + i * 16} cy="63.5" r="7" className="fill-art-butter stroke-art-paper" strokeWidth="2" />
            <text x={135 + i * 16} y="67" textAnchor="middle" fontSize="10" fontWeight="600" className="fill-art-ink font-mono">
              {i + 1}
            </text>
          </g>
        ))}
      </g>

      {/* 放在带 group 的容器里时, 悬停 Folio 轻轻往上一跳 (和另外两张的纸, 放大镜一样) */}
      <g className="transition-transform duration-300 ease-out group-hover:-translate-y-1.5">
        <Folio x={14} y={52} scale={0.82} rotate={-6} />
      </g>
      <Sparkle x={34} y={36} r={8} color="butter" />
      <Sparkle x={184} y={112} r={6} color="mint" />
      <Sparkle x={112} y={10} r={5} color="sky" />
      <Sparkle x={12} y={116} r={5} color="peach" />
      <Dot x={120} y={118} r={3.5} color="coral" />
    </Art>
  );
}

/**
 * 学习: Folio 举着两张翻开的题卡 (一张写 A, 一张写 ?), 旁边一个薄荷绿的对勾气泡.
 * mood: Learn 首页是 happy, 一轮结束的 "收获" 是 wow
 */
export function LearnArt({ className, mood = "happy" }: { className?: string; mood?: "happy" | "wow" }) {
  return (
    <Art viewBox="0 0 200 150" className={className}>
      <Halo cx={100} cy={76} r={60} color="fill-art-butter/20" />
      <QuizCard x={106} y={18} rotate={14} stripe="fill-art-sky" mark="?" />
      {/* 放在带 group 的容器里时, 悬停前面那张题卡往上抽一点 (和另外两张的纸, Folio 一样) */}
      <g className="transition-transform duration-300 ease-out group-hover:-translate-y-2">
        <QuizCard x={56} y={22} rotate={-12} stripe="fill-art-peach" mark="A" />
      </g>
      <Folio x={62} y={46} scale={0.95} mood={mood} />
      <Bubble x={134} y={74} w={40} h={28} color="mint">
        <path d="M145 88l5 5 10-10" className="fill-none stroke-art-ink" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </Bubble>
      <Sparkle x={40} y={40} r={8} color="butter" />
      <Sparkle x={170} y={40} r={6} color="lilac" />
      <Sparkle x={28} y={112} r={5} color="sky" />
      <Dot x={182} y={124} r={3.5} color="coral" />
      <Dot x={44} y={72} r={2.5} color="mint" />
    </Art>
  );
}

/**
 * 学习报告: 一叠歪着的报告纸 + Folio. 放在品牌紫海报上, 纸一律是白的 (深色模式也是), 柱子是插画色.
 *   后面一张只有标题条 (往左歪); 前面一张标题条 + 一行灰条 + 四根彩色柱子 = 一份有数字的报告 (往右歪)
 *   左下角 Folio: 比上次进步了是惊喜脸 (wow), 否则开心脸
 */
export function ReportArt({ className, mood = "happy" }: { className?: string; mood?: "happy" | "wow" }) {
  return (
    <Art viewBox="0 0 200 180" className={`overflow-visible ${className}`}>
      <ReportSheet x={34} y={26} w={84} rotate={-12} />
      <ReportSheet x={82} y={8} w={96} rotate={7} bars />
      <Folio x={4} y={80} scale={0.82} mood={mood} />
      <Sparkle x={60} y={14} r={8} color="butter" />
      <Sparkle x={190} y={12} r={6} color="sky" />
      <Dot x={192} y={150} r={3.5} color="coral" />
    </Art>
  );
}

function ReportSheet({ x, y, w, rotate, bars = false }: Place & { w: number; bars?: boolean }) {
  const h = w * 1.25;
  const pad = w * 0.12;
  const top = pad + w * 0.26; // 柱子区的上沿
  const gap = w * 0.07;
  const bw = (w - pad * 2 - gap * 3) / 4;
  const heights: [number, string][] = [
    [0.55, "fill-art-mint"],
    [0.9, "fill-art-sky"],
    [0.38, "fill-art-butter"],
    [0.7, "fill-art-peach"],
  ];
  return (
    <g transform={place({ x, y, rotate }, w / 2, h / 2)}>
      <rect width={w} height={h} rx={w * 0.09} className="fill-white" />
      <rect x={pad} y={pad} width={w * 0.42} height={w * 0.07} rx={w * 0.035} className="fill-art-lilac" />
      <rect x={pad} y={pad + w * 0.13} width={w * 0.62} height={w * 0.045} rx={w * 0.0225} className="fill-art-ink/10" />
      {bars &&
        heights.map(([k, fill], i) => {
          const bh = (h - pad - top) * k;
          return <rect key={i} x={pad + i * (bw + gap)} y={h - pad - bh} width={bw} height={bh} rx={2.5} className={fill} />;
        })}
    </g>
  );
}

/** 一个 <g> 上挂 CSS 动画 (transform 以自身中心为原点); delay 是秒 */
function Anim({ className, delay = 0, children }: { className: string; delay?: number; children: React.ReactNode }) {
  return (
    <g className={`origin-center [transform-box:fill-box] ${className}`} style={delay ? { animationDelay: `${delay}s` } : undefined}>
      {children}
    </g>
  );
}

/**
 * 出题时的动画插画 (Learn 一轮开始前等模型的几秒), 三个场景, 调用方按题型挑:
 *   writing  写题: Folio 在旁边看, 铅笔在题卡上一行行写字, 写完盖一个对勾
 *   dealing  发牌: 三张题卡依次飞进来落成一叠, Folio 睁大眼睛
 *   thinking 想题: Folio 歪着头想, 思考泡泡里轮流冒出 ? → A → 对勾
 * prefers-reduced-motion 时动画全停, 看到的是一张静止的图.
 */
export function PreparingArt({ className, scene }: { className?: string; scene: "writing" | "dealing" | "thinking" }) {
  return (
    <Art viewBox="0 0 200 150" className={className}>
      <Halo cx={100} cy={76} r={60} color="fill-art-butter/20" />
      {scene === "writing" && <WritingScene />}
      {scene === "dealing" && <DealingScene />}
      {scene === "thinking" && <ThinkingScene />}
    </Art>
  );
}

function WritingScene() {
  return (
    <>
      <g transform="translate(88 18) rotate(6 40 50)">
        <rect width="80" height="100" rx="8" className="fill-art-paper stroke-art-rule" strokeWidth="1.5" />
        <rect x="12" y="12" width="26" height="7" rx="3.5" className="fill-art-peach" />
        {[56, 56, 36].map((w, i) => (
          <Anim key={i} className="origin-left animate-write-line" delay={i * 0.5}>
            <rect x="12" y={34 + i * 10} width={w} height="4" rx="2" className="fill-art-lilac" />
          </Anim>
        ))}
        <Anim className="animate-stamp">
          <circle cx="58" cy="78" r="13" className="fill-art-mint" />
          <path d="M52 78l4.5 4.5 8-8" className="fill-none stroke-art-ink" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </Anim>
        {/* 铅笔: 笔尖在 (0, 0), 外层把它放到第一行开头; 动画的原点就是笔尖 */}
        <g transform="translate(12 36)">
          <g className="animate-pencil">
            <g transform="rotate(-50)">
              <path d="M0 0L9 -4.5V4.5Z" className="fill-art-paper stroke-art-rule" strokeWidth="1" />
              <path d="M0 0L3.5 -1.75V1.75Z" className="fill-art-ink" />
              <rect x="9" y="-4.5" width="30" height="9" className="fill-art-butter" />
              <rect x="39" y="-4.5" width="7" height="9" rx="2" className="fill-art-coral" />
            </g>
          </g>
        </g>
      </g>
      <Anim className="animate-bob">
        <Folio x={14} y={46} scale={0.9} mood="happy" blink />
      </Anim>
      <Anim className="animate-twinkle">
        <Sparkle x={36} y={36} r={8} color="butter" />
      </Anim>
      <Anim className="animate-twinkle" delay={0.9}>
        <Sparkle x={182} y={30} r={6} color="lilac" />
      </Anim>
      <Dot x={184} y={128} r={3.5} color="coral" />
    </>
  );
}

function DealingScene() {
  const cards = [
    { x: 86, y: 34, rotate: -10, stripe: "fill-art-peach", mark: "A" },
    { x: 102, y: 28, rotate: 4, stripe: "fill-art-sky", mark: "B" },
    { x: 118, y: 34, rotate: 16, stripe: "fill-art-mint", mark: "?" },
  ];
  return (
    <>
      {cards.map((card, i) => (
        <Anim key={card.mark} className="animate-deal" delay={i * 0.35}>
          <QuizCard {...card} />
        </Anim>
      ))}
      <Anim className="animate-bob">
        <Folio x={14} y={48} scale={0.9} mood="wow" blink />
      </Anim>
      <Anim className="animate-twinkle">
        <Sparkle x={34} y={36} r={8} color="butter" />
      </Anim>
      <Anim className="animate-twinkle" delay={0.6}>
        <Sparkle x={186} y={24} r={6} color="lilac" />
      </Anim>
      <Anim className="animate-twinkle" delay={1.2}>
        <Sparkle x={24} y={118} r={5} color="sky" />
      </Anim>
      <Dot x={186} y={132} r={3.5} color="coral" />
    </>
  );
}

function ThinkingScene() {
  return (
    <>
      <Anim className="origin-bottom animate-tilt">
        <Folio x={34} y={46} scale={1} mood="calm" blink />
      </Anim>
      {/* 思考泡泡: 两个小圆点连到一朵云 */}
      <Anim className="animate-twinkle">
        <circle cx="114" cy="62" r="3.5" className="fill-art-paper stroke-art-rule" strokeWidth="1.5" />
      </Anim>
      <Anim className="animate-twinkle" delay={0.3}>
        <circle cx="126" cy="50" r="6" className="fill-art-paper stroke-art-rule" strokeWidth="1.5" />
      </Anim>
      <rect x="124" y="8" width="64" height="40" rx="20" className="fill-art-paper stroke-art-rule" strokeWidth="1.5" />
      <Anim className="animate-cycle">
        <text x="156" y="37" textAnchor="middle" fontSize="24" fontWeight="500" className="fill-art-sky font-sans">
          ?
        </text>
      </Anim>
      <Anim className="animate-cycle" delay={1}>
        <text x="156" y="37" textAnchor="middle" fontSize="24" fontWeight="500" className="fill-art-peach font-sans">
          A
        </text>
      </Anim>
      {/* 对勾和 ? / A 一样是一个 "字": 同样大小的粗笔画, 不套圆底 */}
      <Anim className="animate-cycle" delay={2}>
        <path d="M146 28.5l7 7 13-14" className="fill-none stroke-art-mint" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      </Anim>
      <Anim className="animate-twinkle">
        <Sparkle x={30} y={40} r={8} color="butter" />
      </Anim>
      <Anim className="animate-twinkle" delay={0.9}>
        <Sparkle x={150} y={112} r={6} color="lilac" />
      </Anim>
      <Dot x={182} y={128} r={3.5} color="coral" />
      <Dot x={26} y={110} r={2.5} color="mint" />
    </>
  );
}

/**
 * 单独一个 Folio: 闪卡自评的三个按钮 (还在学 sad / 差不多 happy / 记得 wow);
 * Learn 首页的文档卡片 (表情跟着这份文档的状态: 没开始 calm / 在学 happy / 已掌握 wow), 颜色跟着卡片的色块
 */
export function FolioFaceArt({
  mood,
  color = "lilac",
  pale = false,
  className,
}: {
  mood: Mood;
  color?: ArtColor;
  /** 很淡的一档 (Learn 首页文档卡片) */
  pale?: boolean;
  className?: string;
}) {
  return (
    <Art viewBox="4 0 76 96" className={className}>
      <Folio mood={mood} color={color} tone={pale ? "pale" : "full"} />
    </Art>
  );
}

/** 「关于你」的身份贴纸卡 (2026-12-07 作者选定 C1): Folio 按身份戴学士帽 / 领带 / 眼镜和一棵小芽; 选中时用 wow 表情 */
export function RoleFolioArt({
  role,
  mood = "happy",
  color,
  className,
}: {
  role: "student" | "worker" | "explorer";
  mood?: "happy" | "wow";
  color: ArtColor;
  className?: string;
}) {
  return (
    <Art viewBox="-2 -18 88 112" className={`overflow-visible ${className ?? ""}`}>
      <Folio mood={mood} color={color} />
      {role === "student" ? (
        <g transform="rotate(-10 42 4)">
          <path d="M27 8v9q15 7 30 0V8z" className="fill-art-ink/85" />
          <path d="M42 -8 74 4 42 16 10 4z" className="fill-art-ink" />
          <path d="M42 4 68 6v13" className="fill-none stroke-art-butter" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="68" cy="21" r="3.6" className="fill-art-butter" />
        </g>
      ) : null}
      {role === "worker" ? (
        <>
          <path d="M36 70h12l-2.5 5h-7z" className="fill-art-coral" />
          <path d="M39.5 75h5l4 13-6.5 5-6.5-5z" className="fill-art-coral" />
          <path d="M39.5 75h5l1.2 4h-7.4z" className="fill-art-ink/15" />
        </>
      ) : null}
      {role === "explorer" ? (
        <>
          <circle cx="32" cy="49" r="9" className="fill-art-paper/35 stroke-art-ink" strokeWidth="2.6" />
          <circle cx="52" cy="49" r="9" className="fill-art-paper/35 stroke-art-ink" strokeWidth="2.6" />
          <path d="M41 48q1-2 2 0" className="fill-none stroke-art-ink" strokeWidth="2.6" />
          <path d="M42 5V-6" className="fill-none stroke-ok" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M42 -4q-12-1-13-11 11 0 13 11z" className="fill-ok/70" />
          <path d="M42 -6q9-8 17-3-5 9-17 3z" className="fill-ok" />
        </>
      ) : null}
    </Art>
  );
}

/** 题卡: 一张纸, 顶上一条色带, 中间一个和色带同色的大字 (A / ?), 下面两行横线 */
function QuizCard({ x, y, rotate, stripe, mark }: { x: number; y: number; rotate: number; stripe: string; mark: string }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate} 34 42)`}>
      <rect width="68" height="84" rx="8" className="fill-art-paper stroke-art-rule" strokeWidth="1.5" />
      <rect x="10" y="11" width="22" height="7" rx="3.5" className={stripe} />
      <text x="34" y="52" textAnchor="middle" fontSize="26" fontWeight="500" className={`${stripe} font-sans`}>
        {mark}
      </text>
      <rect x="10" y="64" width="48" height="4" rx="2" className="fill-art-rule" />
      <rect x="10" y="72" width="30" height="4" rx="2" className="fill-art-rule" />
    </g>
  );
}

/** 登录: Folio 守着一把锁 */
export function SignInArt({ className }: { className?: string }) {
  return (
    <Art viewBox="0 0 220 130" className={className}>
      <Halo cx={110} cy={70} r={56} />
      <Folio x={42} y={18} scale={0.95} rotate={-5} />
      <g transform="rotate(8 150 80)">
        <path d="M136 66V56a14 14 0 0 1 28 0v10" className="fill-none stroke-art-lilac-deep" strokeWidth="7" strokeLinecap="round" />
        <rect x="124" y="64" width="52" height="42" rx="8" className="fill-art-butter" />
        <circle cx="150" cy="82" r="5" className="fill-art-ink" />
        <rect x="148" y="84" width="4" height="10" rx="2" className="fill-art-ink" />
      </g>
      <Sparkle x={36} y={40} r={9} color="butter" />
      <Sparkle x={210} y={12} r={6} color="coral" />
      <Sparkle x={190} y={88} r={4} color="lilac" />
      <Dot x={118} y={9} r={2} color="peach" />
      <Dot x={172} y={124} r={3.5} color="mint" />
      <Dot x={8} y={120} r={3} color="sky" />
    </Art>
  );
}

/** 404: Folio 迷路了, 头上一个问号 */
export function LostArt({ className }: { className?: string }) {
  return (
    <Art viewBox="0 0 220 140" className={className}>
      <Halo cx={110} cy={76} r={58} color="fill-art-sky/20" />
      <Paper x={140} y={58} w={46} h={58} rotate={14} color="peach" lines={3} />
      <Folio x={58} y={34} scale={0.95} rotate={-8} mood="sad" />
      <Bubble x={128} y={12} w={40} h={36} color="mint">
        <text x="148" y="38" textAnchor="middle" fontSize="24" fontWeight="600" className="fill-art-ink">
          ?
        </text>
      </Bubble>
      <Sparkle x={36} y={40} r={7} color="lilac" />
      <Sparkle x={196} y={24} r={6} color="butter" />
      <Dot x={30} y={118} r={3} color="coral" />
    </Art>
  );
}

/** 出错: Folio 吓了一跳, 旁边一道闪电 */
export function OopsArt({ className }: { className?: string }) {
  return (
    <Art viewBox="0 0 220 140" className={className}>
      <Halo cx={110} cy={76} r={58} color="fill-art-peach/20" />
      <g>
        <circle cx="152" cy="40" r="15" className="fill-art-sky" />
        <circle cx="170" cy="34" r="19" className="fill-art-sky" />
        <circle cx="188" cy="44" r="13" className="fill-art-sky" />
        <rect x="140" y="40" width="58" height="17" rx="8.5" className="fill-art-sky" />
        <path d="M172 58l-10 20h10l-6 18 18-25h-11l7-13z" className="fill-art-butter" />
      </g>
      <Folio x={50} y={34} scale={0.95} rotate={-4} mood="wow" />
      <Sparkle x={34} y={36} r={7} color="coral" />
      <Dot x={150} y={118} r={3.5} color="lilac" />
      <Dot x={196} y={104} r={2.5} color="mint" />
    </Art>
  );
}

/** 空的知识库: Folio 从一个空盒子里探出头 */
export function EmptyBoxArt({ className }: { className?: string }) {
  return (
    <Art viewBox="0 0 180 120" className={className}>
      <Halo cx={90} cy={66} r={48} color="fill-art-butter/20" />
      <Folio x={56} y={14} scale={0.72} />
      <path d="M48 70h84l-6 38a6 6 0 0 1-6 5H60a6 6 0 0 1-6-5z" className="fill-art-butter" />
      <path d="M44 64h92a4 4 0 0 1 4 4v4a4 4 0 0 1-4 4H44a4 4 0 0 1-4-4v-4a4 4 0 0 1 4-4z" className="fill-art-peach" />
      <Sparkle x={30} y={36} r={7} color="lilac" />
      <Sparkle x={152} y={28} r={6} color="coral" />
      <Dot x={150} y={96} r={3} color="mint" />
    </Art>
  );
}

/** 单独的吉祥物 */
export function FolioMark({ className }: { className?: string }) {
  return (
    <Art viewBox="0 0 84 100" className={className}>
      <Folio />
    </Art>
  );
}

/** 单独的一颗星 */
export function SparkleMark({ color = "butter", className }: { color?: SparkColor; className?: string }) {
  return (
    <Art viewBox="-10 -10 20 20" className={className}>
      <Sparkle x={0} y={0} r={10} color={color} />
    </Art>
  );
}

const SHEETS: Record<number, { x: number; y: number; rotate: number; lift: string }[]> = {
  1: [{ x: 42, y: 6, rotate: 5, lift: "group-hover:-translate-y-3" }],
  2: [
    { x: 28, y: 10, rotate: -9, lift: "group-hover:-translate-y-2" },
    { x: 54, y: 4, rotate: 8, lift: "group-hover:-translate-y-4" },
  ],
  3: [
    { x: 20, y: 14, rotate: -14, lift: "group-hover:-translate-y-1.5" },
    { x: 42, y: 3, rotate: -1, lift: "group-hover:-translate-y-3" },
    { x: 64, y: 10, rotate: 13, lift: "group-hover:-translate-y-4.5" },
  ],
};

const folderTone = (color: ArtColor): FolderTone => ({ front: TINT[color].light, back: TINT[color].mid });


function Sheet({ stripe, ...at }: Place & { stripe: string }) {
  return (
    <g transform={place(at, 19, 25)}>
      <rect x="1.5" y="2.5" width="38" height="50" rx="2.5" className="fill-art-ink/[0.04]" />
      <rect width="38" height="50" rx="2.5" className="fill-art-paper stroke-art-rule" strokeWidth="1" />
      <rect x="7" y="8" width="14" height="4" rx="2" className={stripe} />
      <rect x="7" y="17" width="24" height="2.5" rx="1.25" className="fill-art-rule" />
      <rect x="7" y="23" width="20" height="2.5" rx="1.25" className="fill-art-rule" />
      <rect x="7" y="29" width="12" height="2.5" rx="1.25" className="fill-art-rule" />
    </g>
  );
}

const STRIPES = ["fill-art-sky/70", "fill-art-lilac/70", "fill-art-peach/75"];

const FOLDER_STRONG = {
  front: "fill-art-lilac",
  back: "fill-art-lilac-deep",
};

type FolderTone = { front: string; back: string };

function FolderBack({ tone }: { tone: FolderTone }) {
  return <path d="M14 28a3 3 0 0 1 3-3h23a4 4 0 0 1 3.2 1.6L47 30h54a3 3 0 0 1 3 3v59H14z" className={tone.back} />;
}

function FolderFront({ tone }: { tone: FolderTone }) {
  return (
    <>
      <path d="M9 43a3 3 0 0 1 3-3h96a3 3 0 0 1 3 3l-4 49H13z" className={tone.front} />
      <rect x="16" y="43" width="88" height="1.5" rx="0.75" className="fill-white/60" />
      <rect x="47" y="56" width="26" height="9" rx="1.5" className="fill-white/55" />
      <rect x="52" y="59.5" width="16" height="2" rx="1" className={tone.back} />
    </>
  );
}

/**
 * 知识库卡片上的插画: 文件夹里插着几张纸 (张数跟着文档数); 没有文档时探出头的是 Folio.
 * color: 文件夹的颜色; folio: 探头的 Folio 的颜色 (要和文件夹不同, 撞色就看不出轮廓).
 * 悬停卡片时纸从文件夹里往上抽出来. 要放在带 group 的卡片里, 悬停才生效.
 */
export function FolderArt({
  count,
  color,
  folio,
  className,
}: {
  count: number;
  color: ArtColor;
  folio: ArtColor;
  className?: string;
}) {
  const sheets = SHEETS[Math.min(count, 3)];
  return (
    <Art viewBox="0 0 120 92" className={`overflow-visible ${className}`}>
      <FolderBack tone={folderTone(color)} />

      {sheets ? (
        sheets.map(({ lift, ...at }, i) => (
          <g key={i} className={`transition-transform duration-300 ease-out ${lift}`}>
            <Sheet {...at} stripe={STRIPES[i % STRIPES.length]} />
          </g>
        ))
      ) : (
        <g className="transition-transform duration-300 ease-out group-hover:-translate-y-3">
          <Folio x={36} y={2} scale={0.56} rotate={-6} mood="wow" color={folio} tone="soft" />
        </g>
      )}

      <FolderFront tone={folderTone(color)} />

      <Sparkle x={6} y={20} r={6} color={color === "butter" ? "coral" : "butter"} />
      <Sparkle x={112} y={14} r={3.5} color="coral" />
      <Dot x={98} y={2} r={2} color="mint" />
    </Art>
  );
}

/** 新建知识库弹窗: 文件夹里探出 Folio, 加一个 "+" 徽章 */
export function NewFolderArt({ className }: { className?: string }) {
  return (
    <Art viewBox="0 0 160 112" className={className}>
      <Halo cx={80} cy={62} r={48} color="fill-art-butter/20" />
      <g transform="translate(20 16)">
        <FolderBack tone={FOLDER_STRONG} />
        <Folio x={34} y={-8} scale={0.6} rotate={-6} color="butter" />
        <FolderFront tone={FOLDER_STRONG} />
      </g>
      <circle cx="128" cy="34" r="12" className="fill-art-mint" />
      <path d="M128 28.5v11M122.5 34h11" className="stroke-art-ink" strokeWidth="2.6" strokeLinecap="round" />
      <Sparkle x={22} y={30} r={7} color="butter" />
      <Sparkle x={150} y={70} r={3.5} color="coral" />
      <Dot x={14} y={84} r={2.5} color="sky" />
    </Art>
  );
}

/** 文档列表行首的小文件, 上面写着扩展名. 用调浅的颜色: 一列文件图标排在一起, 原色太抢眼 */
export function FileTileArt({
  ext,
  color,
  className,
}: {
  ext: string;
  color: "lilac" | "sky" | "peach" | "butter";
  className?: string;
}) {
  return (
    <Art viewBox="0 0 36 44" className={className}>
      <path d="M5 1h18l12 12v26a4 4 0 0 1-4 4H5a4 4 0 0 1-4-4V5a4 4 0 0 1 4-4z" className={TINT[color].light} />
      <path d="M23 1v8a4 4 0 0 0 4 4h8z" className={TINT[color].mid} />
      <path d="M23 1v8a4 4 0 0 0 4 4h8z" className="fill-art-ink/15" />
      <rect x="7" y="17" width="14" height="2.5" rx="1.25" className="fill-white/60" />
      <text x="18" y="35" textAnchor="middle" fontSize="8.5" fontWeight="600" className="fill-art-ink/80 font-mono">
        {ext}
      </text>
    </Art>
  );
}
