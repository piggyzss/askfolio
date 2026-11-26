# 专题 · 后端请求链路：NestJS 和 FastAPI 对照

> 通用知识：一个后端框架怎么组织代码、启动、注入依赖，一个请求进来按什么顺序流过各层。先讲 NestJS（Node），再讲 FastAPI（Python）的对应做法，最后一张总表。
> NestJS 部分原来在 `study/docs/后端完整知识体系.md` 第三节，2026-11-20 移到这里，和 FastAPI 放在一起对照着学。
> Python 的类型注解、Pydantic 见 [`python.md`](./python.md)；事件循环见 [`asyncio.md`](./asyncio.md)。

---

## 一、两个框架的定位

- **NestJS**：Node 上的后端框架，HTTP 层用的是 Express（也可以换成 Fastify）。Express 负责收发包，Nest 规定代码怎么分、请求按什么顺序流过各层。风格来自 Angular / Java Spring：**类 + 装饰器 + 依赖注入容器**。
- **FastAPI**：Python 上的后端框架，HTTP 层用的是 Starlette，数据校验用 Pydantic。风格是**函数 + 类型注解**：路由是普通函数，参数从哪来、要什么类型，都写在函数参数的类型上。

一句话区别：Nest 靠**装饰器和模块清单**告诉框架「这是什么」；FastAPI 靠**函数参数的类型注解**告诉框架「我要什么」（Python 的类型运行时还在，框架能读到，见 `python.md` 第一节）。

---

## 二、基本角色：谁处理请求，谁做业务

### NestJS：Module、Controller、Service

```typescript
// Module：启动时的名单
@Module({
  // A -> 这里只是告诉 Nest「这个类是 Controller，要注册」
  // 具体挂上什么路由，写在 Controller 自己的装饰器上 @Controller('orders') -> B处
  controllers: [OrderController],              // Controller 由 Nest 创建，用来挂路由
  providers: [OrderService, OrderRepository], // Controller 要 Service，Service 要仓库，两个都由 Nest 创建
})
export class OrderModule {}

// B -> Controller：处理这次 HTTP 请求
// 启动时 Nest 把两处拼起来：
// 从 controllers: [OrderController] 知道要处理 OrderController
// 读它的 @Controller('orders') 和 @Get(':id')
// 在底层的 Express 上登记一条路由：GET /orders/:id → OrderController.findOne
@Controller('orders')
export class OrderController {
  constructor(private readonly orderService: OrderService) {}

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.orderService.findOne(id);
  }
}

// Service：业务编排
@Injectable()
class OrderService {
  // 声明 this.repo，并在构造时把传入的仓库赋给它
  constructor(private repo: OrderRepository) {}

  findOne(id: number) {
    const order = this.repo.findById(id);
    if (!order) throw new NotFoundException('订单不存在'); // 只管抛，不管怎么返回
    return order;
  }
}

// 为什么 providers 里 OrderService 和 OrderRepository 都要写？
// 依赖链：OrderController（我们真正关注的） → OrderService → OrderRepository
// 链上每个被注入的类，Nest 都要先 new 出来，所以都写进 providers
// 仓库如果还依赖别的类，比如 OrderRepository 还依赖 ***，***也要让 Nest 找得到：
//   属于本模块的，写进 providers
//   属于别的模块的（如 PrismaService），imports 那个模块，不要重复写进 providers
```

- **Module** 声明「我有哪些 Controller 和 Service，我要用别人的什么」。`exports` 里没有的 Service，别的模块注入不到。
- **Controller** 处理 HTTP 请求，只负责「HTTP 协议层」的事：路由匹配、参数提取、返回 HTTP 状态码，真正的业务逻辑在 Service。
- **Service** 做业务编排，同一段业务逻辑可能被多个 Controller 调用，它不直接和数据库打交道。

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

## 三、启动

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
1. `AppModule` 是根模块，它 import 的模块都会被装上。
2. 一个类只在一个模块的 providers 里登记，它就属于那个模块。
3. 别的模块要用，就 import 这个模块，前提是它在 exports 里导出了这个类。
4. 例外是标了 `@Global()` 的模块，它导出的类不用 import 也能注入，比如 Redis、配置等。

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

## 四、依赖注入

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

```js
@Injectable()
class OrderService {
  constructor(private repo: OrderRepository) {} // 我需要一个 OrderRepository
}

@Module({ ...providers: [OrderService, OrderRepository] })
class OrderModule {}
```

Nest 怎么知道要传什么：`@Injectable()` 会让 TypeScript 编译时把构造函数的参数类型记下来，相当于在类上贴了一张纸条：「OrderService 需要 [OrderRepository]」。

- `imports` 装上别的模块。那个模块自己的类在它自己的清单里创建，不用抄过来
- `controllers` 放接 HTTP 的类。Nest 创建它，用来挂路由
- `providers` 是这个模块里，Nest 要创建、并且可以注入给别的类的名单，如 Service、Repository、Resolver。Nest 会 `new` 它们。构造函数里写到的类，必须也在这个数组里
- `exports` 放 `providers` 里允许别的模块注入的类，通常是 Service。别的模块通过 `imports` 引用整个模块，能注入的只有这里列出的类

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

## 五、请求经过的层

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

```js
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

改成在 `AppModule` 里登记，交给 Nest 去 `new`：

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

## 六、总表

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
