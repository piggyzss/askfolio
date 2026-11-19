1、先回顾 Attention 的目标
我们之前说，一句话：
The animal didn't cross the street because it was tired.
处理it这个 Token 时，需要知道：it到底指animal还是street
所以，Attention 要做两件事情：
第一件事：找谁相关
例如：
it

animal     90%
street     5%
The        1%
这叫：
Attention Score（注意力分数）
Attention Score 最原始的计算方式就是：Q × K 的点积
Attention Score：Q·K 得到的原始分数
Attention Weight：Score 经过 Softmax 后得到的权重
Attention Output：Attention Weight × Value 加权求和
PS：注意，Attention Output还不是 Transformer 最终输出的完整向量，后面还有其他步骤（例如残差连接、LayerNorm、Feed Forward 等）
第二件事：拿相关信息
比如：animal 的信息融合进it，最终生成新的：it 向量

---
所以 Attention 本质：寻找相关对象 + 获取相关信息
QKV 正好对应：
Q = 我想找什么
K = 我是什么标签
V = 我真正提供的信息

---
用图书馆找书理解 QKV
假设你去图书馆。
你的需求是："我想学习 React 性能优化"，你拿着需求去搜索。

---
Query（Q）：你的问题
Q:
React
性能
优化

Q = [0.8, 1.2, -0.3]

---
Key（K）：书籍标签
每本书都有一个索引标签，例如：
book1: React Rendering Optimization
K: [0.9,1.1,-0.2]

book2: CSS Animation
K: [-0.3,0.5,1.2]

book3: Database Design
K: [0.1,-0.8,0.6]
Key 表示：我是什么类型的信息

---
Value（V）：书里的内容
书的真正内容：Value
例如：
book1 Value:

React Fiber
memo
useMemo
useCallback
...

---
现在搜索过程，你的Query：
Query
↓
和所有 Key 比较
看看：谁最匹配？

---
计算：Q × K（Attention Score）
结果：
React Optimization -> 0.95
CSS Animation -> 0.2
Database -> 0.1
于是，Attention决定：主要看 React Optimization
然后，取Value里的内容。

---
整个过程：
Query
  ↓比较
 Key

得到相关度
  ↓决定取多少
Value
这就是 QKV。

---
2、回到 Transformer
现在回到 Token。
The animal was hungry because it hadn't eaten.
处理it的时候

---
第一步：生成 Query
每个 Token 都会生成一个 Q，这个Q可以理解成：
我现在需要找一个和我当前语境匹配的信息  -> 或者说，需要什么信息才能更准确地表示自己
比如：
it
↓
Query -> Q(it)
Q 和 K 越「匹配」，点积就越大。
那为什么训练之后会「匹配」？
这才是最关键的地方。
模型训练时，会不断经历：
输入文本
 ↓
Transformer
 ↓
预测结果
 ↓
Loss
 ↓
反向传播
 ↓
调整 WQ、WK 等参数
训练过程中，模型会逐渐调整参数，最终会把Q(it)调整成一种容易和K(animal)点积大的方向。（也就是说，模型会调整 WQ 和 WK，使得在需要关注 animal 的上下文中，Q(it) 与 K(animal) 的点积变大）
注意，Q 不是寻找「animal」，而是“寻找一种能让 Loss 更小的向量方向”
Q 本身只是模型学习出来的向量表示；训练会调整 WQ、WK，使得有用的 Token 之间更容易产生较高的注意力分数，从而帮助模型降低 Loss。

---
第二步：所有 Token 生成 Key
Key 表示：我包含什么特征
每个 Token 都有一个 Key：The->K / animal->K / hungry->K
于是：it 的 Query去匹配所有 Key（即使用Q(it)去逐个与所有Key相乘获取Score）

---
This content is only supported in a Feishu Docs
得到：
This content is only supported in a Feishu Docs
说明：animal最符合it的需求。

---
第三步：取 Value
注意，这里一个非常重要的点：
K 只是用来匹配，不是拿内容。
真正拿的是：Value
所以：
animal

K:
告诉别人
我是动物相关

V:
我的具体信息

---
最后：
[2, 10, 2, 10, 4]
Softmax 会把它转换成总和为 1 的权重：
[0.0003, 0.497, 0.0003, 0.497, 0.006]

it的新向量 =
0.0003 × Value(The) + 
0.497  × Value(animal) + 
0.0003 × Value(was) + 
0.497  × Value(hungry) + 
0.006  × Value(because)
...
于是：it吸收animal的信息。

---
3、为什么不用一个向量，而要分 Q/K/V？
这是非常关键的设计。
初学者会问：
为什么不直接比较 Token Embedding？
直接计算相似度不行吗？
答案：不够灵活。

---
举一个例子。
单词：bank在river bank中，它想寻找：自然环境相关信息
所以，它的 Query 可能偏向：
location
environment

---
但是，bank 自己作为 Key，可能表示：
financial
river
两者角色不同。

---
也就是说，同一个 Token：
可以：
- 用一种方式表达「我想找什么」
- 用另一种方式表达「别人如何找到我」
- 用第三种方式表达「我能提供什么」
所以拆成：Q / K / V 三个空间。
这就是 QKV 的精妙之处。

---
4、数学上 Q、K、V 怎么来的？
这里连接到神经网络。
我们之前有：Token Embedding
例如：
The animal was hungry because it hadn't eaten.
假设 Tokenizer 得到：
The | animal | was | hungry | because | it | had | n't | eaten | .
每个 Token 有一个初始 Embedding，例如：
The      → [1, 0]
animal   → [2, 1]
was      → [0, 1]
hungry   → [1, 2] 
because  → [1, 1]
...
这些向量来自 Embedding Matrix 查表
模型有三个不同的可训练矩阵：WQ / WK / WV
然后，每个 Token 都通过这三个不同的矩阵（即三次不同的线性变换）：
WQ = [ [1, 0],
       [0, 1] ]

WK = [ [1, 0],
       [0, 1] ]

WV = [ [1, 1],
       [0, 1] ]
计算公式为：
$$Query -> Q=Embedding(it)*W_Q$$
$$Key -> K=Embedding(it)*W_K$$
$$Value -> V=Embedding(it)*W_V$$
那么对于 it：Embedding(it) = [2, 0]
分别计算：
Q(it) = Embedding(it) × WQ
      = [2, 0]
K(it) = Embedding(it) × WK
      = [2, 0]
V(it) = Embedding(it) × WV
      = [2, 2]
所以：
             WQ          WK          WV
              ↓           ↓           ↓
it [2,0] → Q(it)=[2,0]  K(it)=[2,0]  V(it)=[2,2]
其他每一个 Token 也通过相同的运算过程得到各自对应的Q、K、V 。

---
WQ、WK、WV 是模型训练出来的参数
所以最终：
Q、K、V 都是由同一个 Token 的 Embedding，分别乘以三个不同的可学习矩阵得到的。

---
为什么三个矩阵不同？
因为，模型需要学习三个不同的问题：
Wq:我应该找什么？

Wk:我是什么？

Wv:我能提供什么？
我的理解：
做点积实际上是拿目标对象的Q和各个关联对象的K做点积得到Score（Q × K（Attention Score）），点积Q·K送入Softmax得到Attention Weight，然后对Value做加权平均（Weighted Sum），得到目标对象的新向量。

整体流程图
PS：真实 Transformer 里的 Embedding、WQ、WK、WV 参数都是通过训练学习出来的，我们不知道它们具体是多少。
示例：The animal was hungry because it ...
每个 Token 的 Embedding：3维
Q/K/V：2维（方便手算）
目标 Token：it

   Step 1 - Tokenizer
        ↓
拆成[  The,  animal,  was,  hungry,  because,  it ]
        ↓
   Step 2 - Embedding
   假设 Embedding 模型输出：
   Token      Embedding
   The        [1, 0, 1]
   animal     [2, 1, 0]
   was        [0, 1, 1]
   hungry     [1, 2, 1]
   because    [0, 1, 2]
   it         [1, 1, 0]

   it 的 Embedding[1, 1, 0]
        ↓
       WQ       WQ=1 0   WK=1 0   WV=0 1
                   0 1      1 1      1 0
                   1 1      0 1      1 1
        ↓
     Q(it) = [1,1]
        │
        ↓
     计算所有 Token 的 K （每个Token的Embedding与Wk相乘）
        Keys        TokenK
        The         [1,1]
        animal      [3,1]
        was         [1,2]
        hungry      [3,3]
        because     [1,3]
        it          [2,1]
        │
        │Q(it) 与所有Token的 K 依次做点积 - Q(it)⋅K(token)
        ├────────────┐
        ↓                    ↓
       Key                点积Dot Product(Q,K)
     K(The)=[1,0] ─────────> 2
     K(animal)=[3,2] ─────────> 10
     K(was)=[0,1] ─────────> 2
     K(hungry)=[2,3] ─────────> 10
     K(because)=[1,1] ─────────> 4
     
        ↓得到 Attention Score
        ├────────────┐
        ↓                    ↓
      Token                 Score
      The                     2
      animal                  10
      was                     2
      hungry                  10
      because                 4
        ↓
     Softmax
        ↓
        The       0.0003 
        animal    0.497 
        was       0.0003 
        hungry    0.497 
        because   0.006
  [0.0003, 0.497, 0.0003, 0.497, 0.006] 全部相加为1 -> Softmax(Attention Score)，即Attention Weight
        │
        ↓分别乘各Token对应的 Value （V = Attention Weight × V）
0.0003 × V(The) + 
0.497  × V(animal) + 
0.0003 × V(was) + 
0.497  × V(hungry) + 
0.006  × V(because)
        ↓
      全部相加 - 这个"全部相加"其实就是线性代数里的加权线性组合
        ｜-注意：每一个 Token 都参与了，只是不同value参与贡献的程度不同（进行加权平均）
        ↓
     it 的新向量
     

---
5、Attention 公式
现在看这个：
$$Attention(Q,K,V)=softmax(\frac{QK^T}{\sqrt{d}})V$$
你现在应该能理解它的大概意思。
拆开：

---
第一步： QKᵀ
含义：Query  和  所有 Key 的匹配程度
QKᵀ
｜
Query  和  所有 Key 计算匹配程度
｜得到
注意力分数
第二步：softmax
含义：把分数变成比例
例如，原始：
animal 8
street 2
The 1
变成：
animal 80%
street 15%
The 5%

---
第三步：Value
含义：按照关注比例拿走信息
最终得到：新的 Token Representation

---
6、用一句话总结 QKV
你可以这样记：
This content is only supported in a Feishu Docs
Attention就是：
拿 Query 去匹配 Key

决定关注谁

然后加权读取 Value

---
7、把整个 Transformer 流程串起来
现在完整链路：
文本
↓
Token
↓
Embedding
↓
每个 Token 一个向量
↓
各Token生成 Q K V
↓
Attention
↓
Token 互相交换信息
↓
新的 Token 向量
↓
多层 Transformer
↓
最终表示

---
到这里，你已经理解了 Transformer 的核心机制。

2026/07/30
RAG学习