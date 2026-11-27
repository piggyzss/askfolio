# 专题 · 后端请求链路：NestJS 和 FastAPI 对照

> 通用知识：一个后端框架怎么组织代码、启动、注入依赖，一个请求进来按什么顺序流过各层。
> NestJS 部分原来在 `study/docs/后端完整知识体系.md` 第三节，2026-11-20 移到这里，和 FastAPI 放在一起对照着学。
> Python 的类型注解、Pydantic 见 [`python.md`](./python.md)；事件循环见 [`asyncio.md`](./asyncio.md)。

---

## 一、两个框架的定位

- **NestJS**：Node 上的后端框架，HTTP 层用的是 Express（也可以换成 Fastify）。
底层收发字节、解析 HTTP 靠 Node 自带的 `http` 模块；Express 包在它上面，负责路由和请求 / 响应对象（`req` / `res`）；Nest 再架在 Express 上，规定代码怎么分、请求按什么顺序流过各层。
风格（来自 Angular / Java Spring）：**类 + 装饰器 + 依赖注入容器**。
- **FastAPI**：Python 上的后端框架，HTTP 层用的是 Starlette，数据校验用 Pydantic。风格是**函数 + 类型注解**：路由是普通函数，参数从哪来、要什么类型，都写在函数参数的类型上。

对比：

```
      Node              Python
  +-----------+     +-----------+
  |   Nest    |     |  FastAPI  |    上层：怎么组织代码、校验、注入依赖
  +-----------+     +-----------+
  |  Express  |     | Starlette |    中间：路由、请求 / 响应对象、中间件
  +-----------+     +-----------+
  | Node http |     |  uvicorn  |    底层：收发字节、解析 HTTP
  +-----------+     +-----------+
```

- **Nest 调用 Express，能换**：换成 Fastify，Controller、Service 不用改。
- **FastAPI 继承 Starlette，换不了**：`Request`、`StreamingResponse` 这些其实是 Starlette 的；FastAPI 自己加的是依赖注入、参数校验、生成接口文档。

---

## 二、通用分层：不管哪个框架，后端都长这样

先看全貌，后面几节再看两个框架各自怎么写。

```text
请求
 │
 ▼
① 接口层      收参数、定状态码，不写业务
 │            Nest: Controller              FastAPI: Router（APIRouter）
 ▼
② 服务层      业务规则 + 编排
 │            Nest: Service（类）            FastAPI: service 模块里的普通函数
 ▼
③ 存储层      直接碰数据库 / 外部服务
              Nest: Repository、ORM         FastAPI: repository 模块、外部服务的客户端

────── 不在请求路线上，但每一层都要用到 ──────

④ 契约        请求 / 响应长什么样，顺带校验
              Nest: DTO + class-validator   FastAPI: Pydantic 模型（schemas）
⑤ 模块边界    一个模块对别的模块公开什么
              Nest: Module 的 exports       FastAPI: 框架不管，靠约定
⑥ 接线        把各层拼起来、注入依赖
              Nest: IoC 容器 + @Module      FastAPI: main.py + Depends
```

1. **接口层**：请求打进来的地方。只管 HTTP 的事：匹配路由、取参数、声明这个接口需要什么（比如当前用户）、定状态码，然后调用服务层。参数格式的校验一般不手写，交给契约层自动做。
2. **服务层**：业务规则和编排都在这里。
   - 规则：比如「这份数据你有没有权限看」「额度用完没有」。
   - 编排：一个操作要动好几样东西时，决定先做什么后做什么。比如删一个订单，要连带删订单明细、退库存。
   - 它不直接写数据库语句，而是调用存储层封装好的方法；一个 service 常常要调用多个 repository（多张表 / 多个集合，一般还是同一个数据库），也会调用其他外部依赖（第三方接口、任务队列、模型网关）。
3. **存储层（repository）**：唯一直接碰数据库的一层。把数据库的细节（查询语法、主键类型、表结构）关在这里，对外只交出普通数据。
4. **契约（DTO / schemas）**：前后端约定参数和返回值长什么样。它还管两件事：运行时校验（请求不合格直接拒绝）、序列化（响应只输出声明过的字段）；很多框架还据此生成接口文档（OpenAPI），前端可以再从文档生成类型。注意它是**接口的契约**，和数据库里存的结构不是一回事，两边字段经常不同（比如库里存加密后的 key，接口只返回「已设置」）。展开讲见第七节。
5. **模块边界**：一个模块只公开少数几个函数，别的模块只能通过它来访问，内部怎么改都不影响外面。这就是常说的门面（facade）。
6. **接线**：总得有个地方创建数据库连接，把 repository 交给 service、service 交给接口层，再挂上全局的错误处理和中间件。Nest 由容器自动做，FastAPI 用 `Depends` 加入口文件手动拼（第五节）。

串起这些层的规则：**依赖只能往下走**。接口层调服务层，服务层调存储层，反过来不行，也不跳层（接口层不直接碰 repository）。分层有没有用，关键看这条规则守没守住，层数多少倒在其次。

**对照代码（本项目）**：每个业务模块 `services/api/app/modules/<模块>/` 里是 `router.py` → `service.py` → `repository.py`，契约在 `schemas.py`，模块边界是 `api.py`（别的模块只能 import `api.py` 和 `schemas.py`，`uv run lint-imports` 检查），接线在 `main.py` + `deps.py`。

---

## 三、基本角色：谁处理请求，谁做业务

一句话区别：
- Nest 靠**装饰器和模块清单**告诉框架「这是什么」；
- FastAPI 靠**函数参数的类型注解**告诉框架「我要什么」（Python 的类型运行时还在，框架能读到，见 `python.md` 第一节）。

### NestJS：Module、Controller、Service、Repository

一个「按 id 查订单」的接口，按请求经过的顺序写四个类：

```typescript
// Controller层
@Controller('orders')                                  // 这个类管 /orders 开头的地址
export class OrderController {
  // 构造函数里的 `private orderService: OrderService` 是 TypeScript 的缩写
  // 等于「声明一个成员 `this.orderService`，并把传进来的参数赋给它」- 所以构造函数的函数体是空的
  constructor(private orderService: OrderService) {}  // 要一个 OrderService，Nest 传进来

  @Get(':id')                                          // GET /orders/:id 由这个方法处理
  findOne(@Param('id', ParseIntPipe) id: number) {     // 取路径里的 id，转成数字
    return this.orderService.findOne(id);
  }
}

// Service层
@Injectable()
export class OrderService {
  constructor(private repo: OrderRepository) {}       // 要一个 OrderRepository，Nest 传进来

  findOne(id: number) {
    const order = this.repo.findById(id);
    if (!order) throw new NotFoundException('订单不存在');
    return order;
  }
}

// Repository层
@Injectable()
export class OrderRepository {
  findById(id: number) {
    return db.orders.find(id);                         // 只有这一层碰数据库
  }
}

// Module
@Module({
  controllers: [OrderController],
  providers: [OrderService, OrderRepository],
})
export class OrderModule {}
```

**每个类做什么**

- **Controller**：只管 HTTP 的事：这个方法处理哪个地址、从请求里取什么参数。拿到参数就交给 Service，自己不写业务。
- **Service**：业务规则和编排，比如「查不到就报 404」。它只管抛异常，异常怎么变成 HTTP 响应由框架统一处理（第六节）。同一段业务可以被多个 Controller 调用。
- **Repository**：唯一直接碰数据库的一层。
- **Module**：一份清单，告诉 Nest 这个功能有哪些类。

**启动时，Nest 按清单把它们拼起来**

上面四个类写好了，还要让 Nest 知道它们的存在。整个过程分四步，从入口文件开始。

**第 1 步：入口 `main.ts`，把根模块交给 Nest**

```typescript
// main.ts
async function bootstrap() {
  const app = await NestFactory.create(AppModule);  // 第 2、3 步在这一行里发生
  await app.listen(3000);                           // 第 4 步在这一行里发生
}
bootstrap();
```

整个应用的代码，Nest 只从这里拿到一个东西：`AppModule`。其他所有模块，都要从它出发才能找到。

**第 2 步：根模块 `app.module.ts`，把功能模块装上**

```typescript
// app.module.ts
@Module({
  imports: [OrderModule],  // 装上功能模块；有别的功能模块也都列在这里
})
export class AppModule {}
```

Nest 从 `AppModule` 的 `imports` 出发，一层层往下找，找到 `OrderModule`。

- `AppModule` 只 `imports` 功能模块，不把 `OrderService` 这些类再写进自己的 `providers`。它们已经登记在 `OrderModule` 里了，重复写会 `new` 出两份实例（见下面「一个类归哪个模块」）。
- `OrderModule` 没被 `AppModule` 直接或间接 import，Nest 就找不到它，下面两步都不会发生，接口 404。

**第 3 步：读 `OrderModule` 的清单，把实例造出来**

这一步和第 2 步一样，都发生在 `await NestFactory.create(AppModule)` 这一行里。找到的 `OrderModule` 长这样：

```typescript
// order.module.ts
@Module({
  controllers: [OrderController],              // 接 HTTP 的类
  providers: [OrderService, OrderRepository],  // 归这个模块管、由 Nest 来 new 的类
})
export class OrderModule {}
```

Nest 看它的 `controllers` 和 `providers`，再看每个类的构造函数要什么，决定先造谁，相当于替你执行了：

```typescript
const repo       = new OrderRepository();         // 构造函数什么都不要，先造
const service    = new OrderService(repo);        // 要一个 OrderRepository，把上一行的传进去
const controller = new OrderController(service);  // 要一个 OrderService，把上一行的传进去
```

这就是依赖注入（第五节）：你只在构造函数里写「我要什么」，`new` 和传参都由 Nest 来做。所以 `providers` 里两个类都要写：少写 `OrderRepository`，第一行就没人执行，第二行拿不到参数，启动报错。

**第 4 步：`app.listen()`，挂路由、开始接请求**

`listen` 先把路由挂到底层的 Express 上，再开始监听端口。挂路由相当于：

```typescript
// 从 @Controller('orders') + @Get(':id') 拼出地址；ParseIntPipe 做的就是这里的 Number(...)
expressApp.get('/orders/:id', (req, res) => res.json(controller.findOne(Number(req.params.id))));
expressApp.listen(3000);
```

这里的 `controller` 就是第 3 步造好的那个实例。所有模块都处理完，服务器才开始接请求。

**整个流程**

- **启动**：`NestFactory.create(AppModule)` 从根模块顺着 `imports` 找到各功能模块，再按构造函数的依赖创建好 Repository → Service → Controller；`app.listen()` 根据 Controller 上的装饰器把路由挂到 Express 上，开始接请求。
- **请求**：`GET /orders/1` 进来，Controller 取参数，Service 负责业务，Repository 查库，结果返回成 JSON。
- **Module** 只在启动时用来拼装，不在请求的路线上。

#### Q & A

##### 问题1：Nest 怎么保证先造被依赖的类？

靠构造函数倒推，跟 providers 数组的顺序无关

1. 运行时读得到「构造函数要什么」：类上有 @Injectable() 这类装饰器，又开着 emitDecoratorMetadata（Nest 项目默认开），TypeScript 编译时就会把构造函数的参数类型记在类上。所以 Service 必须加 @Injectable()，不加 Nest 就不知道它要什么。
2. 递归创建：要造 OrderController，读到它要 OrderService，就先去造 OrderService；又读到它要 OrderRepository，就再先去造 OrderRepository。最深的那个先 new，然后一层层往回造。造好的实例存起来复用，这也是默认单例的原因。

##### 问题2：@Injectable是什么？
@Injectable() 是贴在类上的一个标记，意思是「这个类交给 Nest 来创建」。它主要有两个作用。

1. 让 Nest 知道「这个类的构造函数要什么」
```typescript
@Injectable()
export class OrderService {
  constructor(private repo: OrderRepository) {}
}
```
TypeScript 编译成 JavaScript 后，类型本来会被擦掉，运行时就不知道 repo 是 OrderRepository 了。
但类上只要有装饰器（@Injectable() 就是一个），编译器就会顺手把构造函数的参数类型记在类上：「OrderService 要 [OrderRepository]」。Nest 创建实例时就读这条记录，先造好 OrderRepository 再传进来。

2. 它只是标记，不负责登记
光写 @Injectable()，Nest 还不会去创建这个类。还得把它写进某个模块的 providers，Nest 才会真正去 new 它。

##### 问题3：Controller 为什么不写 @Injectable()？
@Controller() 本身也是装饰器，同样会让编译器记下构造函数的参数，所以不用再加。


### NestJS 的 Module 怎么工作

**1. Module 是一份启动时用的清单，不在请求的路线上**

一次请求走的是 `Controller → Service → Repository → 数据库`，不会「经过」Module。你也从来不写 `new OrderModule()`：`@Module({...})` 只是在启动时告诉 Nest「这个功能有哪些 Controller、要创建哪些类」。请求进来之后跑的是 `OrderService` 这些实例，不是模块本身。

**2. 四个字段**

```typescript
@Module({
  imports:     [UserModule],                     // 要用别的模块导出的类：把那个模块整个装上
  controllers: [OrderController],                // 接 HTTP 的类：Nest 创建它，用来挂路由
  providers:   [OrderService, OrderRepository],  // Nest 要 new 实例的类：Service、Repository、Resolver……
  exports:     [OrderService],                   // providers 里允许别的模块注入的那几个，通常是 Service
})
export class OrderModule {}
```

- 构造函数里要的类，必须在本模块的 `providers` 里，或者来自 `imports` 进来的模块的 `exports`；两边都找不到，启动就报错。
- 引用的单位是**整个模块**：别的模块写 `imports: [OrderModule]`，不能写 `imports: [OrderService]`。装进来之后，能注入的只有 `exports` 里列出的类。`OrderRepository` 只在 `providers`、没导出，外面就注入不到。所以模块的切法是：放在一起用的类收进同一个模块，只把对外的那几个导出。

**3. `providers` 和 `imports`：一个类归哪个模块**

两者放的东西不一样：

- `providers` 放**类**：这个模块自己的类，由 Nest 在这个模块里 new 出来。
- `imports` 放**模块**：别的模块。装进来以后，可以注入那个模块 exports 出来的类，但这些类不在我这里创建，用的是对方模块造好的那一份。

```typescript
// user.module.ts：UserService 归 UserModule，在这里创建，并通过exports导出给别人用
@Module({
  providers: [UserService],
  exports: [UserService],
})
export class UserModule {}

// order.module.ts：OrderService 的构造函数要 UserService
@Module({
  imports: [UserModule],                       // 别人的：我要用 UserModule 导出的 UserService
  providers: [OrderService, OrderRepository],  // 自己的：这两个类归我，由我这里创建
})
export class OrderModule {}
```

如果 `OrderModule` 不 import，而是把 `UserService` 也写进自己的 `providers`，就成了「我自己再造一份」：启动不报错，但会有**两份不同的实例**。`UserService` 里有缓存或连接的话，两份数据就对不上。

由此得到规则：**一个类只写进一个模块的 `providers`，那个模块就是它的「主人」；其他模块要用，就 `imports` 主人模块**（主人要把它放进 `exports`）。新写一个类时，判断它归谁，问两个问题：

1. 这个类是不是已经写在别的模块的 `providers` 里了？是的话它属于那个模块：`imports` 那个模块，并确认它 `exports` 了这个类，不要在自己这里重复登记。
2. 还没登记的新类，看它给谁用：只给本功能用（比如 `OrderRepository`）就写进本模块；很多模块都要用（比如 `PrismaService`、配置）就单独建一个模块登记并导出，谁用谁 import。

一般看目录就能判断：和 `order.module.ts` 在同一个目录的，属于本模块；别的目录里的类，去 import 它所在的模块。

```js
src/
  orders/
    order.module.ts
    order.service.ts
    order.repository.ts   ← 属于 OrderModule
  users/
    user.module.ts
    user.service.ts       ← 属于 UserModule，OrderModule 要用就 imports: [UserModule]
  prisma/
    prisma.module.ts
    prisma.service.ts     ← 属于 PrismaModule，大家都 import 它
```

**4. `@Global()`：不用 import 也能注入**

```typescript
@Global()
@Module({
  providers: [RedisService],
  exports: [RedisService],
})
export class RedisModule {}
```

标了 `@Global()` 的模块，在根模块装一次，它导出的类在任何模块里都能直接注入，不用每个模块再写 `imports`。适合日志、Redis、配置这类基础设施。业务模块不要标全局，否则看不出谁依赖谁。

### FastAPI：Router、Service、Repository

同样的接口，FastAPI 这样写：

```python
# orders/router.py：相当于 Controller
router = APIRouter(prefix="/orders")          # 相当于 @Controller('orders')

@router.get("/{order_id}")                    # 相当于 @Get(':id')
async def find_one(order_id: int, db: Db):    # order_id: int 相当于 ParseIntPipe
    return await service.find_one(db, order_id)

# orders/service.py：相当于 Service，就是普通的模块和函数
async def find_one(db: Database, order_id: int) -> Order:
    order = await orders_repo.find_by_id(db, order_id)
    if order is None:
        raise OrderNotFoundError("订单不存在")  # 只管抛，不管怎么返回
    return order
```

- **没有 Module。** Python 的 `import` 本身就是模块系统：要用哪个 Service，`import` 进来直接调。也没有「先登记进清单才能用」这一步。
- **Router（`APIRouter`）相当于 Controller**：一组路径相同前缀的接口。
- **Service 一般是普通函数**，不是类：没有需要 `new` 的东西，也就不需要容器。需要的资源（数据库连接）作为参数传进来。
- 分层的思路和 Nest 一样：路由层只管 HTTP，业务在 service，读写数据库在 repository。

**对照代码（本项目）**：`services/api/app/modules/knowledge_bases/router.py`（路由）→ `app/modules/knowledge_bases/service.py`（业务）→ `app/modules/knowledge_bases/repository.py`（数据库）。

---

## 四、启动

### NestJS

```typescript
// main.ts
async function bootstrap() {
    // 入口只传入根模块，imports 里的模块会被一起创建
    const app = await NestFactory.create(AppModule, {...});
    await app.listen(port);
    ......
}
bootstrap().catch((error) => {...});

// app.module.ts
// @Module 是 Nest 用来登记「这个模块里有哪些零件」的
@Module({
    // Nest 从 AppModule 的 imports 出发，一层层往下找 - 这是根模块 AppModule 最主要的工作
    // 每找到一个模块，就做那几件事：创建 providers 里的实例，把 controllers 的路由挂上
    // 全部走完，所有接口就都注册好了
    imports: [
        ...
        // Feature modules
        // 装上 OrderModule，并用它自己的 providers 创建 OrderService
        OrderModule,
        ...
    ],
    // providers 里的内容是一个个类，如 Resolver、Service、Repository等
    // Nest 会自己 new 它，并按构造函数注入依赖
    providers: [...AppService, ...],
})
export class AppModule implements NestModule {}
```

说明：
1. `AppModule` 就是一个普通 Module，四个字段的含义和业务模块一样。它特殊只在于 `main.ts` 把它传给了 `NestFactory.create`，所以它是起点。
2. 启动分两步：`NestFactory.create` 从 `AppModule` 的 `imports` 出发一层层往下找，每找到一个模块就创建它 `providers` 里的实例、把 `controllers` 的路由挂上；全部走完后，`app.listen` 才开始接请求。
3. 所以**一个模块没被 `AppModule` 直接或间接 import，它的接口就不存在**，请求会 404。
4. 根模块除了把所有业务模块拼起来，通常还负责两件事：全局注册（`APP_GUARD`、`APP_FILTER` 这类，见第六节）和注册 Middleware（`configure()`，这就是 `implements NestModule` 的用处）。
5. 一个类归哪个模块、`@Global()` 怎么用，见第三节「NestJS 的 Module 怎么工作」。

### FastAPI

```python
# main.py
@asynccontextmanager
async def lifespan(app: FastAPI):
    await database.connect(...)      # 启动时执行一次：连数据库、建索引、起后台任务
    yield                            # 应用在这里一直运行，处理请求
    await database.close()           # 关闭时执行一次：收回资源

app = FastAPI(lifespan=lifespan)
app.include_router(orders.router)    # 把路由挂上去，相当于 Module 的 controllers: [...]
```

启动命令：`uvicorn app.main:app`。uvicorn 是 HTTP 服务器（相当于 Express 底下的 Node HTTP 服务），`app.main:app` 指「`app/main.py` 里叫 `app` 的那个对象」。

- 路由靠 `include_router` **一个个挂上去**，不是从根模块往下扫描。
- 启动和关闭时要做的事写在 `lifespan` 里（Nest 里对应 `onModuleInit` / `onApplicationShutdown` 这类生命周期钩子）。
- 不要把「连数据库」写在模块顶层：那样一 `import` 就会连，测试很难写。

**对照代码（本项目）**：`services/api/app/main.py` 的 `lifespan` 和挂路由那一段。

---

## 五、依赖注入

「注入」就是把一个对象（一个类 new 的实例）传进构造函数，或者传进函数参数。

### NestJS：容器按构造函数的类型 new 好再传进来

如果不用 Nest，自己写是什么样：

```js
class OrderRepository {
  findById(id) { return { id }; }
}

class OrderService {
  constructor(repo) {
    this.repo = repo; // 有人从外面传一个repo进来
  }
}

// 自己创建，自己传
const repo = new OrderRepository();
const service = new OrderService(repo); // ← 这一步就叫「注入」
```

使用 Nest，最后两行由 Nest 替你写，你只需要声明：

```typescript
@Injectable()
class OrderService {
  constructor(private repo: OrderRepository) {} // 我需要一个 OrderRepository
}

@Module({ ...providers: [OrderService, OrderRepository] })
class OrderModule {}
```

Nest 怎么知道要传什么：`@Injectable()` 会让 TypeScript 编译时把构造函数的参数类型记下来，相当于在类上贴了一张纸条：「OrderService 需要 [OrderRepository]」。

Module 四个字段各管什么，见第三节「NestJS 的 Module 怎么工作」。这里补三件和注入直接相关的事。

**1. `providers` 是一本登记簿：名字 + 怎么造**

```typescript
providers: [OrderService]
// 是下面的缩写：
providers: [{ provide: OrderService, useClass: OrderService }]
//            ^ 名字：以后按它找    ^ 怎么造：用哪个类来 new
```

别的类在构造函数里写 `orderService: OrderService`，就是在说「我要名字叫 `OrderService` 的那个」，Nest 按名字在登记簿里找到实例传进去。普通 Service 的名字就是类本身，所以平时只写缩写。

完整写法的用处是：名字和造法可以不一样。

```typescript
{ provide: OrderRepository, useClass: InMemoryOrderRepository }  // 按 OrderRepository 要，给的是另一个实现（测试常用）
{ provide: 'CONFIG', useValue: { timeout: 30 } }                  // 不用造，直接给一个现成的值
{ provide: 'DB', useFactory: async () => connect(url) }           // 调一个函数造（适合要异步初始化的连接）
{ provide: APP_GUARD, useClass: AuthGuard }                       // 名字是 Nest 认识的特殊名字，见第六节
```

`APP_GUARD` 这类特殊名字的区别在于：普通登记是等别的类在构造函数里点名要；登记在 `APP_GUARD` 下的，Nest 自己会拿去拦每个请求。

**2. 默认是单例：不要在成员变量上存这次请求的数据**

默认整个进程只有一份 `OrderService`，所有请求共用。

```typescript
@Injectable()
class OrderService {
  currentUserId: number; // 不要这样写

  create(userId: number) {
    this.currentUserId = userId; // 请求 B 会盖掉请求 A 的值
  }
}
```

和这次请求有关的数据（当前用户等）放在方法参数里传：`create(userId: number)`。

**3. 循环依赖**

`A` 的构造函数要 `B`，`B` 的构造函数又要 `A`，谁都先创建不出来，启动报错。临时可以用 `forwardRef` 绕过：

```typescript
constructor(@Inject(forwardRef(() => OrderService)) private orders: OrderService) {}
```

更好的做法是把两边都要用的那部分抽到第三个类里，让 A、B 都依赖它，环就断了。

### FastAPI：`Depends`，每个请求调用一个函数拿到值

FastAPI 没有容器，也不 `new` 类。依赖就是一个**函数**，在接口参数上声明「这个参数的值，调用那个函数得到」：

```python
async def get_db() -> Database:
    return database.get_db()

async def get_current_user_id(x_user_id: Annotated[str | None, Header()] = None) -> str:
    if not x_user_id:
        raise UnauthorizedError("missing X-User-Id header")
    return x_user_id

@router.get("/{order_id}")
async def find_one(
    order_id: int,
    db: Annotated[Database, Depends(get_db)],                    # 调 get_db() 得到
    user_id: Annotated[str, Depends(get_current_user_id)],       # 调 get_current_user_id() 得到
):
    ...
```

- 每个请求进来，FastAPI 先调用这些依赖函数，把返回值传给接口函数。
- 依赖函数自己也能有依赖（`get_current_user_id` 依赖请求头），FastAPI 会一层层解出来。同一个请求里同一个依赖只调用一次。
- 常用的依赖可以起个别名，接口里就短了：`Db = Annotated[Database, Depends(get_db)]`，参数写 `db: Db`。
- 测试时整个换掉：`app.dependency_overrides[get_db] = 假的函数`，相当于 Nest 测试里的 `overrideProvider`。

| | NestJS | FastAPI |
|---|---|---|
| 依赖是什么 | 类的实例（一般是单例，整个应用共用一个） | 一个函数的返回值（默认每个请求调用一次） |
| 怎么声明 | 构造函数的参数类型 | 函数参数上的 `Depends(函数)` |
| 谁来创建 | 容器按 providers 清单 `new` | 每个请求时调用依赖函数 |
| 要不要登记 | 要：写进 providers，跨模块还要 exports / imports | 不要：直接引用函数 |
| 测试时替换 | `overrideProvider` | `app.dependency_overrides` |

**对照代码（本项目）**：`services/api/app/deps.py`（`Db`、`CurrentUserId`、`PlatformLlm` 都是这样定义的）；测试里换实现见 `tests/test_learn_api.py` 的 `app.dependency_overrides[get_learning]`。

---

## 六、请求经过的层

### NestJS：固定的六层

一个请求从进到出，顺序是固定的：

```
-> Nest 还没决定交给哪个 Controller 方法时 -
Middleware(Express 那一层)
-> Nest 找到要执行的方法之后才执行(Nest 自己的层)
  → Guard
  → Interceptor（前半段）
  → Pipe
  → Controller 方法
  → Interceptor（后半段，此时能拿到返回值）
  → 若抛异常，进入 Exception Filter
```

示例代码：

```typescript
// 一个请求 GET /orders/15

// 单个controller注册
@Controller('orders')
@UseGuards(AuthGuard)               // Guard：没登录就拦下
@UseInterceptors(TimingInterceptor) // Interceptor：方法前后各做一点事
export class OrderController {
  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) { // Pipe：把 "15" 转成 15
    return this.orderService.findOne(id);
  }
}
```

这个请求依次经过下面几层：

**Middleware**
请求刚进来，还不知道会进哪个方法。
适合很靠前的事：记原始请求、解析 body、给每个请求一个 id。

- 用到 Service，或者只想对部分路由生效 → 通过 configure() 注册
- 都不需要 → 通过 app.use(...) 注册

**Guard**
回答「能不能进这个方法」，返回布尔或抛异常。
认证、角色、资源是否属于当前用户，都放这里。
Guard 可以挂在方法、Controller 或全局上。方法上的和类上的会叠加。
例如：检查 token。没登录就直接返回 401，后面的层都不执行。

**Interceptor 前半段**
记下开始时间。

**Pipe**
在进方法之前先处理参数，例如进行参数类型校验。
两件事：把字符串转成需要的类型，不合法就拒绝。
`ParseIntPipe` URL 里的 15 是字符串 "15"，这里转成数字 15。传的是 abc 就转不了，返回 400。

**Interceptor 后半段**
算出这次耗时花了多少毫秒。
把返回值包成统一信封。

**Exception Filter**
统一处理出错。前面任何一层抛了异常，都会落到这里，由它决定返回什么状态码和 body。

业务代码只管抛 throw：

```typescript
// service.ts
findOne(id: number) {
  const order = this.repo.findById(id);
  if (!order) throw new NotFoundException('订单不存在'); // 不写 try/catch，也不写 res.status
  return order;
}
```

AllExceptionsFilter 接住所有异常，按统一信封格式返回：

```typescript
@Catch() // 括号里不写类型，表示接住所有异常
export class AllExceptionsFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse();

    // 业务主动抛的 HttpException（如 NotFoundException）带着自己的状态码和提示
    if (exception instanceof HttpException) {
      return res.status(exception.getStatus()).json({
        code: String(exception.getStatus()),
        msg: exception.message,
      });
    }

    // 其他异常是代码 bug 或数据库报错，原始信息只记日志，不返回给前端
    console.error(exception);
    res.status(500).json({ code: '500', msg: '服务器内部错误' });
  }
}
```

只挂在 `OrderController` 上：

```typescript
@Controller('orders')
@UseFilters(AllExceptionsFilter) // 只有这个 Controller 的异常交给它
export class OrderController {}
```

上面那个请求，订单不存在时返回 `404 { "code": "404", "msg": "订单不存在" }`。

但这样处理有个问题，所有接口都需要挨个加一遍（很容易漏）。
其他 Controller 没挂的接口，出错时还是 Nest 默认的格式 `{ "statusCode": 404, "message": "..." }`。这样前端接收到的数据格式不一致。
方便起见，我们一般在 `main.ts` 全局注册一次，所有接口都生效：

```typescript
app.useGlobalFilters(new AllExceptionsFilter());
```

**全局注册**

上面的例子中，`@UseGuards`、`@UseInterceptors` 写在 `OrderController` 类上，只对这个 Controller 的方法生效。
如果每个接口都要登录、都要包信封，每个 Controller 都写一遍就太重复了。这时在 `main.ts` 里注册一次，所有接口都生效。

注册范围从大到小有三种：

```typescript
// 1、全局：所有接口
app.useGlobalGuards(new AuthGuard());

// 2、Controller：这个类里的所有方法
@UseGuards(AuthGuard)
export class OrderController {}

// 3、方法：只有这一个接口
@UseGuards(AuthGuard)
@Get(':id')
findOne() {}
```

PS：Pipe 还能细到单个参数，就是前面的 `@Param('id', ParseIntPipe)`。

全局注册的完整写法：

```typescript
async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Middleware：所有请求先经过它，例如打日志
  app.use(logger);

  // Guard：所有接口都要先登录
  app.useGlobalGuards(new AuthGuard());

  // Interceptor：所有成功返回都包成 { code: 0, data }
  app.useGlobalInterceptors(new WrapInterceptor());

  // Pipe：按 DTO 校验 body
  // transform：把参数转成 DTO 里声明的类型
  // whitelist：去掉 DTO 里没声明的字段
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));

  // Filter：所有异常都按 { code, msg } 返回
  app.useGlobalFilters(new AllExceptionsFilter());

  await app.listen(3000); // 以上注册都要在 listen 之前
}
```

注册的先后不影响执行顺序。请求进来时，仍然按本节开头的顺序执行：Middleware → Guard → Interceptor → Pipe → Controller。

这几个 Guard、Interceptor、Filter 都是自己 `new` 的，Nest 没有参与创建，所以它们的构造函数里注入不了 Service。需要注入时（比如 Guard 要查用户），改成在 `AppModule` 里登记，效果同样是全局生效。

例如 `AuthGuard` 要用 `UserService` 按 token 查用户：

```typescript
// auth.guard.ts
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private userService: UserService) {} // 依赖 UserService

  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest();
    const token = req.headers['authorization']?.replace('Bearer ', '');

    const user = await this.userService.findByToken(token);
    if (!user) throw new UnauthorizedException('请先登录'); // 返回 401

    req.user = user; // 挂到请求上，Controller 里能拿到当前用户
    return true;     // 放行
  }
}
```

在 `main.ts` 里通过 `app.useGlobalGuards(new AuthGuard())` 的方式注册行不通，构造函数要的 `UserService` 你手里没有，此时报错 `缺少参数 userService`。

改成在 `AppModule` 里登记，交给 Nest 去 `new`（`provide` / `useClass` 的写法见第五节「`providers` 是一本登记簿」）：

```typescript
// app.module.ts
@Module({
  imports: [UserModule], // UserService 从这里来，UserModule 要 exports 它
  providers: [
    // 用 AuthGuard 创建实例，登记成全局 Guard
    // Nest 会把 UserService 传进它的构造函数
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
})
export class AppModule {}
```

**总结：**
请求进来先过 Middleware 处理原始请求，再由 Guard 判断能不能进、Pipe 校验和转换参数、Controller 处理业务，Interceptor 包在方法前后改返回值（将数据封装成统一信封格式），任何一层抛异常都交给 Exception Filter 统一返回。

**NestJS 对照代码（ttraa-app）：**

- 全局管道：`apps/backend/central-app/api/src/main.ts` 的 `useGlobalPipes`。
- 全局异常过滤器注册：`apps/backend/central-app/api/src/app/app.module.ts` 里的 `ApplicationExceptionsFilter`。过滤器本体在 `apps/backend/central-app/api/src/app/modules/shared/filter/applicationException.filter.ts`。
- 改返回值的拦截器：`apps/backend/central-app/api/src/app/modules/shared/interceptor/success-envelope.interceptor.ts`。
- 全局模块的写法：`libs/backend/common/redis/src/lib/redis.module.ts` 的 `@Global()`。

### FastAPI：层更少，大部分交给「依赖」和「类型」

FastAPI 没有 Guard、Pipe、Interceptor 这些名字，同样的事由三样东西完成：**中间件、依赖、参数的类型**。同一个请求 `GET /orders/15`：

```
Middleware（Starlette 那一层，还不知道进哪个接口）
  → 路由匹配，找到接口函数
  → 依赖（Depends）：先跑路由组上的，再跑接口参数里的；鉴权就在这里，不通过就抛异常   ≈ Guard
  → 参数校验和转换：按参数的类型（int、Pydantic 模型）校验，不合法就 422            ≈ Pipe
  → 接口函数
  → 返回值按 response_model 校验、转成 JSON
  → 回到 Middleware（这时能拿到响应）                                                 ≈ Interceptor 后半段
  → 任何一步抛异常：交给 exception_handler                                            ≈ Exception Filter
```

逐层对应：

**Middleware**：和 Nest 一样，最外面一层，所有请求都经过，还不知道进哪个接口。前后都能做事，计时、加请求 id、CORS 都在这里：

```python
@app.middleware("http")
async def timing(request: Request, call_next):
    start = time.perf_counter()
    response = await call_next(request)          # 往里走：路由、依赖、接口……
    response.headers["X-Elapsed-Ms"] = str(int((time.perf_counter() - start) * 1000))
    return response
```

**依赖 ≈ Guard**：鉴权写成一个依赖函数，不通过就抛异常，后面的都不执行。挂的范围和 Nest 一样有三档：

```python
app = FastAPI(dependencies=[Depends(authenticate)])           # 1、全局
router = APIRouter(dependencies=[Depends(authenticate)])      # 2、一组路由（≈ Controller）
@router.get("/{id}", dependencies=[Depends(authenticate)])    # 3、单个接口
```

需要「当前用户是谁」时，写成参数 `user_id: CurrentUserId`，同一个依赖函数既做了检查，又把结果交给接口，Nest 里要靠 Guard 往 `req.user` 上挂、Controller 再取。

**参数的类型 ≈ Pipe**：不用单独写 Pipe，类型就是规则：

```python
async def find_one(order_id: int): ...              # "15" → 15；"abc" → 422（Nest 的 ParseIntPipe 返回 400）
async def create(payload: OrderCreate): ...         # body 按 Pydantic 模型校验（≈ ValidationPipe + DTO）
```

**Interceptor**：没有直接对应。
- 计时这类前后都要做的事，放 Middleware。
- 统一信封：FastAPI 的习惯是写在类型上，接口返回 `Resp[Order]`，由 `response_model` 校验和生成文档，而不是事后再包一层。

**exception_handler ≈ Exception Filter**：业务代码只管抛自己的异常，在 `main.py` 里按异常类型注册处理函数，一次注册全局生效：

```python
@app.exception_handler(DomainError)               # 我们自己的业务异常
async def domain_error(request: Request, exc: DomainError):
    return JSONResponse(status_code=exc.code.http_status, content={...})

@app.exception_handler(RequestValidationError)    # 参数校验失败（默认 422）
@app.exception_handler(Exception)                 # 没接住的：只回一句固定的话，细节进日志
```

**对照代码（本项目）**：`services/api/app/main.py` 里：`add_middleware(CORSMiddleware)`，三组路由各自的 `dependencies=[Depends(...)]`（相当于三个 Controller 级的 Guard），四个 `exception_handler`；鉴权依赖在 `app/deps.py` 的 `authenticate`；统一信封 `Resp[T]` / `ok()` 在 `app/core/schemas.py`。

---

## 七、契约：DTO、OpenAPI 和代码生成

### 要解决的问题

前端（TypeScript）和后端（Python / Node）是两份代码。前端调一个接口，得知道返回里有哪些字段、什么类型、哪些可能为空。最省事的做法是前端照着文档手写一份类型：

```typescript
type Credential = { provider: string; model: string; keyLast4: string }  // 手写的，和后端没有任何关联
```

问题是这份类型和后端之间**没有机器检查**：后端把字段改了名、加了必填字段，或者前端把 `key_last4` 写成 `keyLast4`，编译都照样通过，上线后页面才显示 `undefined`。根子在于**同一份信息写了两遍**。下面几步要做到：只在后端写一遍，其余自动生成，不一致就报错。

### 1. 契约：后端用代码写下「接口长什么样」

NestJS 里叫 DTO（Data Transfer Object，数据传输对象），FastAPI 里是 Pydantic 模型（常放在 `schemas.py`）：

```python
class Credential(BaseModel):
    """存着的 key 的「名片」：不含 key 本身，只有后 4 位。"""
    provider: Literal["anthropic", "openai", "gemini"]
    model: str
    key_last4: str
    updated_at: datetime

class CredentialSave(BaseModel):
    provider: Literal["anthropic", "openai", "gemini"]
    model: str
    api_key: str = Field(min_length=8, max_length=500)
```

这一份定义，框架拿来做三件事：

- **校验请求**：`api_key` 只有 3 个字符，框架在调用你的函数**之前**就返回 422，并说明哪个字段为什么不合格。业务代码拿到的参数一定合格，不用自己写 `if len(...) < 8`。
- **序列化响应**：接口声明「返回 `Credential`」后，框架按模型过滤一遍，**只输出声明过的字段**。就算 service 不小心把整条数据库记录（含加密后的 key）返回了，多出来的字段也发不出去，这也是一道安全防线。
- **生成接口文档**：就是下面的 OpenAPI。

**契约 ≠ 数据库结构**：库里存的是加密后的完整 key（以后调用模型要解密用），接口只返回 `key_last4`（让用户认出是哪一把）。两边分开，改存法（换加密方式）不影响前端；接口要多返回一个算出来的字段，也不用改数据库。

### 2. OpenAPI：把契约翻译成任何语言都读得懂的说明书

Pydantic 模型是 Python 代码，TypeScript 读不懂，中间需要一种和语言无关的格式。

**OpenAPI** 是描述 HTTP 接口的标准格式（一个 JSON / YAML 文件，前身叫 Swagger），写清楚：

- 有哪些路径和方法（`GET /me/llm-settings`）
- 每个接口收什么参数、请求体长什么样、返回什么、可能返回哪些状态码
- 所有数据结构的定义（放在 `components.schemas` 里）

FastAPI 读所有路由和 Pydantic 模型**自动生成**它，不用手写（`app.openapi()`；开发服务器的 `/docs` 页面就是把它画成能点着试的网页）。上面的 `Credential` 会变成：

```json
"Credential": {
  "type": "object",
  "properties": {
    "provider":   { "type": "string", "enum": ["anthropic", "openai", "gemini"] },
    "model":      { "type": "string" },
    "key_last4":  { "type": "string" },
    "updated_at": { "type": "string", "format": "date-time" }
  },
  "required": ["provider", "model", "key_last4", "updated_at"],
  "description": "存着的 key 的「名片」：不含 key 本身，只有后 4 位。"
}
```

Python 的 `Literal` 变成了 `enum`，`datetime` 变成带 `date-time` 格式的字符串，docstring 变成 `description`。这份 JSON 已经不属于任何语言。

NestJS 的对应做法：DTO 类加 `@nestjs/swagger` 的装饰器（`@ApiProperty()`），由 `SwaggerModule` 生成同样格式的文件。

### 3. 代码生成（codegen）：从说明书自动写出前端代码

codegen = code generation：用工具读 OpenAPI 文件，自动生成前端要用的代码。常见两样：

**类型**：`openapi-typescript` 把 OpenAPI 转成 TS 类型：

```typescript
Credential: {
    /** @enum {string} */
    provider: "anthropic" | "openai" | "gemini";
    model: string;
    key_last4: string;
    updated_at: string;
};
```

**带类型检查的请求客户端**：光有类型不够，URL 拼错、参数漏传也得能查出来。`openapi-fetch` 直接读生成的路径类型：

```typescript
const { data } = await client.GET("/me/llm-settings");
//                                 ^ 写一个不存在的路径：编译报错
// data 自动就是对应的响应类型：访问 data.credential.keyLast4 会直接标红
await client.PUT("/me/llm-settings/credential", { body: { provider: "openai", model: "gpt-5" } });
//                                                 ^ 漏了必填的 api_key：编译报错
```

### 整条链路，以及「忘了重新生成」怎么办

```text
后端 schemas（Pydantic / DTO）          ← 唯一手写的地方
   │  框架读路由 + 模型
   ▼
openapi.json（和语言无关的说明书）
   │  openapi-typescript
   ▼
TS 类型
   │  openapi-fetch 读这些类型
   ▼
前端请求：URL、参数、请求体、响应全部有类型检查
```

后端把 `key_last4` 改名为 `key_suffix`：重新生成一遍，前端所有用到旧字段的地方在**编译时**就报错，而不是上线后。

剩下一个漏洞：**后端改了，却忘了重新生成**，前端还拿着旧类型，检查照样通过。常见的堵法是在 CI 里，在干净的环境重新生成一遍，和提交的版本 `git diff`，有差异就失败。这类问题叫**契约漂移**（contract drift）：两边对接口的认识慢慢不一致了。

**对照代码（本项目）**：契约在各模块的 `schemas.py`（例子原型是 `app/modules/settings/schemas.py` 的 `LlmCredential`）；`apps/web` 里的 `pnpm gen:api` 一次做完：`scripts/export_openapi.py` 直接调 `app.openapi()` 导出（不用起后端、不连数据库）→ `openapi-typescript` 生成 `packages/core/src/api/api-types.ts`（网页和手机共用）；前端请求在 `apps/web/src/lib/api/client.ts`（`openapi-fetch`）；CI 的比对在 `.github/workflows/ci.yml` 的「Generated files must match the committed ones」。

---

## 八、总表

| 要做的事 | NestJS | FastAPI |
|---|---|---|
| 收发 HTTP 的底层 | Express / Fastify | Starlette（服务器是 uvicorn） |
| 组织代码 | Module（清单）+ Controller + Service（都是类） | Python 的 `import` + `APIRouter` + 普通函数 |
| 注册路由 | `@Controller` + `@Get`，从根模块往下扫描 | `@router.get`，`include_router` 一个个挂上 |
| 启动 / 关闭时做事 | `bootstrap()`、生命周期钩子 | `lifespan` |
| 依赖注入 | 容器按构造函数类型 `new` 好传进来，要登记进 providers | `Depends(函数)`，每个请求调用一次，不用登记 |
| 最外层 | Middleware | Middleware |
| 能不能进 | Guard | 依赖函数里抛异常 |
| 参数转换和校验 | Pipe（`ParseIntPipe`、`ValidationPipe` + DTO） | 参数的类型 + Pydantic 模型，失败默认 422 |
| 方法前后做事、改返回值 | Interceptor | Middleware；返回值的形状交给 `response_model` |
| 统一处理异常 | Exception Filter | `exception_handler` |
| 挂的范围 | 全局 / Controller / 方法（Pipe 还能到单个参数） | 全局 / 路由组 / 单个接口 |
| 测试时换实现 | `overrideProvider` | `app.dependency_overrides` |

两者的思路其实一样：**横切的事（鉴权、校验、统一返回、统一报错）从业务代码里拿出来，交给框架在固定的位置做**。区别在写法：Nest 给每种事起了一个专门的名字和接口（Guard、Pipe……），FastAPI 用「依赖 + 类型」两样东西覆盖了大部分。
