# 续途 XUTU：身份选择 + 商家端 / 快递公司端 交接

这份文档写给接手这个工程的 Codex。它说明用户要什么、已经做到哪一步、哪些文件是新增或改过的，以及还需要你继续整合的事项。

## 用户的要求

1. 把「商家端 / 快递公司端」整合进现有的续途 App（消费者端原型），三端是同一个 App，不是独立后台。
2. App 一打开就能选择身份（消费者 / 商家 / 快递公司）。之后用户又点名了打开的顺序：开场引导 → 选择身份 → 对应身份的主页。

## 现在的状态

两件事的第一版都已经在 `repack/` 里实现并通过验证：

- 打开 App 先看开场引导 `/welcome`（三屏，三种身份都一样），再到身份选择页 `/identity`，选完直接进对应的主页：消费者 `/`，商家 `/biz/merchant`，快递公司 `/biz/courier`。直接打开网址时每次都从引导开始（`src/main.tsx`），身份选择页会默认选中上次的身份；在某一页上刷新则留在那一页。原来引导之后的「演示账号 / 进入续途」一页已删。
- 商家端 4 个底部 Tab：总览、订单、资产、我的。快递公司端 4 个：任务、扫码、网点、数据。顶栏的分段控件可以在两端之间切换，左上角按钮回到身份选择页。
- 消费者端「我的」里的入口改成了「切换身份」。之后「我的」页按用户给的参考图整页重新设计并精简过（浅色底、居中的圆形头像（3D 人物 `avatar`）、三个入口、当前包装卡、横向滑动的回收记录、两组入口），细节见 `AGENTS.md`。
- 视觉和品牌已经统一（用户确认过方向）：全 App 一套颜色变量，续途蓝 #1D6FD6、底色 #F7F9FC、白卡加 1px 边框、圆角 16；界面上的 RE:PACK 全部改成了续途。细节见 `AGENTS.md` 的「设计规范」。
- 界面按用户给的参考图加了 3D 表现：一套用 Blender 渲染的续途自有 3D 物件，共 77 张（`scripts/3d/`、`public/3d/`、`components/art.tsx` 的 `Art3D`）。已用在身份选择页、引导页、首页、「我的」页菜单、网点（卡片、地图标记、详情页，驿站 / 社区回收站 / 邮政网点各有专属物件）、所有包装图，以及商家端和快递公司端各页。首页「归还进度」和「包装追踪」页的包装图是按用户的包装实物单独建模的 `pack-bag`，用户只点名了这两处。网点详情页顶部换成了整幅 3D 街景（`Street3D`，按网点类型各一张）；「包装追踪」页按用户给的参考图精简过。「积分兑换」页按用户给的参考图重做了商品区：18 件商品各建了一个 3D 模型，商品卡右下角是「兑换」按钮，顶部加了搜索和筛选。快递公司端任务页的开场按用户给的参考图重做：主视觉是从车尾看的开门大货车（`truck-open`），旁边站着拿包裹的快递员（`courier`，这套素材里唯一的人物）和地上的货物，卡车从屏幕右边出画；下面是进度标题、主按钮和网点提醒。「包装追踪」页后来又改过：上半部分从平面地图换成整幅 3D 街景（`Street3D` 的 `track`，路线从家画到网点，循环袋立在当前位置），面板改成白色浅色系，包装图统一用对着实物照片修过的 `pack-track`。「积分兑换」页顶部后来又按用户要求调整：我的积分在右上角，四个入口换成 3D 方块，商品卡的按钮从「+」改成「兑换」。押金与免押三页（`DepositCredit.tsx`）按用户要求重新设计：换成 3D 主视觉、数据精简、保留免押金选项，领用页只有循环袋、只有 M 和 L 两个尺码。之后用户确认把**整个 App 的演示数据都改成只有循环袋、只有 M 和 L**：消费者端的包装、网点、合作商家、积分规则、环保口径，商家端 / 快递公司端的码型、库存、订单和任务，旧的 `/ops` 页，以及 3D 素材（循环箱的两张图已删除，引导页第一屏和商家端总览主视觉换成循环袋）都已改完；消费者端初始积分因此从 255 变成 195，本地保存的旧数据会自动换成新的初始数据。最新：快递公司端的大货车重新建模（`truck_v2`）；商家端和快递公司端所有页面顶部的筛选统一成下划线页签 `Tabs`，提示条 `Hint` 移到了 `kit.tsx`；状态（进行中、待接单、告警、已满、低于安全库存等）换了形式，不再是卡片右上角的小标签：卡片用顶部一整条的状态条 `Band`（图标、状态、一句说明），列表行用不带底色的图标加文字 `Status`，`Tag` 只剩「商家端」这个身份标识在用。再之后按用户要求，快递公司端任务页顶部的筛选页签删掉了，快递公司端所有状态只留图标不写字（`StatusIcon`，状态名在 `aria-label` 里）；`biz-walk.mjs` 里点「已完成」页签的那一步也去掉了。之前：商家端订单页的状态提示换了设计（下划线页签加角标、卡片里的提示条 `Hint`，见 `AGENTS.md`），`biz-walk.mjs` 里的按钮名从「一键扫码绑定」改成「扫码绑定」；演示数据里漏掉的两处 S 码袋体编号改成了 L 码。再之后：押金与免押三页换了一版更像袋子的循环袋模型（`pack_bag_v4`，只用在这三页）；商家端总览顶部去掉卡片框，只放放大的门店模型 `store-hero`；快递公司端任务页按新的参考图重做（筛选标签、侧面大货车 `truck-side`、一张当前任务卡、其余任务的简短列表），不重要的内容都删了，`biz-walk.mjs` 里点按钮的顺序跟着改过。更早一次改动：商家端总览顶部的门店模型放大、四张数据卡按参考图重排（右上角圆形图标）；网点详情页按另一张参考图重排（实色顶栏、街景上的浮动卡、精简后的白色面板、底部滑动条 `SlideBtn`），街景重新取景渲染过，模型没有改。用户的要求是**默认不改已有页面的排版，只换图标位置**；允许调整排版的范围和还没换的地方见 `AGENTS.md` 的「3D 物件」。商家端和快递公司端同时做了精简（去掉重复的口径说明、结算口径缩成一行、「返回用户端」改为「切换身份」）。
- 验证结果（2026-12-30）：`npx tsc --noEmit` 无输出；`npm test` 73 项通过；`vite build` 成功；`walk.mjs`（积分 195 → 195 → 195 → 290 → 110 → 140 → 140）、`sizes.mjs`、`ops-walk.mjs`、`biz-walk.mjs` 均为 `errors: none`，无横向溢出。

如果你就在这个 `repack/` 目录里工作，代码已经就位，直接看下面的「还需要你整合的事项」。如果你的工程是另一份拷贝，先按「合并到另一份工程」操作。

## 文件清单

压缩包 `xutu-biz-handoff.zip` 里的目录和这里一一对应。

**新增的文件**（包内 `files/`，路径和工程里相同，可以直接拷进去）

| 路径 | 内容 |
|---|---|
| `src/store/useIdentity.ts` | 身份状态，localStorage 键 `xutu-identity-v1`；`IDENTITIES`、`homeOf`、`identityLabel` |
| `src/store/useIdentity.test.ts` | 身份的 4 项测试 |
| `src/pages/Identity.tsx` | 身份选择页，用消费者端的组件和颜色变量 |
| `src/pages/Biz.tsx` | B 端外壳：顶栏、角色切换、底部 4 个 Tab、地址校验 |
| `src/pages/biz/kit.tsx` | B 端专用小组件：`Panel` `Band` `Status` `StatusIcon` `Tabs` `Hint` `Tag` `Mono` `Chip` `Seg` `Button` `Switch` `Bar` 等 |
| `src/pages/biz/Merchant.tsx` | 商家端 4 个页面和 4 个底部弹层 |
| `src/pages/biz/Courier.tsx` | 快递公司端 4 个页面 |
| `src/biz/rules.ts` | 规则（纯函数）：选袋校验、绑袋、健康分、质检判定、扫码流转、任务汇总、结算、占用率 |
| `src/biz/data.ts` | 演示数据 |
| `src/biz/store.ts` | `useBiz`，B 端会话状态和所有会改数据的操作，不持久化 |
| `src/biz/rules.test.ts` | 22 项规则测试 |
| `scripts/biz-walk.mjs` | 从身份选择页开始的走查脚本，截图存到 `shots/biz/` |
| `scripts/3d/render.py`、`scripts/3d/optimize.mjs` | 3D 物件的 Blender 渲染脚本和转 WebP 的脚本 |
| `public/3d/*.webp` | 渲染好的 76 张 3D 物件和场景图（含 5 张网点街景、10 张包装追踪街景、18 张兑换商品），共约 2.6 MB |

这些文件对工程里已有代码的依赖只有：`components/ui.tsx` 的 `cx` `toast` `Sheet` `Page` `Scroll` `Footer` `Btn` `Pill`，`components/art.tsx` 的 `Logo` `LogoMark`。没有新增 npm 依赖。

**改过的已有文件**（包内 `changed/` 是改完后的完整文件，仅供对照，不要整份覆盖）

身份和 B 端相关：

| 文件 | 改了什么 |
|---|---|
| `src/App.tsx` | 引入 `useIdentity` `homeOf` `IdentityPage` 和懒加载的 `Biz`；新增 `RequireIdentity`、`RequireConsumer` 两个守卫；路由嵌套改为下面的结构 |
| `src/pages/Profile.tsx` | `Profile` 整页按用户的参考图重新设计过（见 `AGENTS.md`），直接对照 `changed/` 里的版本；最初的改动是菜单加一项 `{ to: '/identity', icon: ArrowLeftRight, label: '切换身份', value: '当前：消费者' }`，并引入 `ArrowLeftRight` |
| `src/pages/Home.tsx`、`src/pages/MapPages.tsx`、`src/components/ui.tsx`、`src/index.css` | 首页「归还进度」换成带填充和步骤名的进度条 `ReturnProgress`，搜索框旁的按钮换成麦克风图标并改名「语音助手」；网点详情底部的滑动条只要网点能收袋就能滑（没有待归还包装时去扫码页），`SlideBtn` 加了滑过的蓝色轨迹和箭头提示；`index.css` 新增 `nudge`、`flow` 两个动画。之后：网点详情的回收容量去掉了后面的浅蓝色框，滑条文案统一为「滑动归还」；首页归还进度卡的按钮改成「扫码归还」，并导出 `focusPackage()`；再之后按用户要求精简了归还进度卡：只留编号、一行期限、状态、进度条，按钮统一为「查看进度」并进「包装追踪」页，押金行、长说明和「还有 N 件待归还」已删 |
| `src/pages/ScanFlow.tsx` | 扫码页取景框正中从循环袋模型换成一个演示二维码 |
| `src/pages/biz/Courier.tsx`、`src/pages/biz/kit.tsx` | 快递公司端：扫码页取景框里换成用户的包装设计 `deposit-bag`；网点页占用条末端加了小货车标志（`Bar` 新增 `rider`）；状态图标后面带一个英文词（`StatusIcon` 新增 `en`，对照表 `EN`） |
| `scripts/3d/render.py`、`public/3d/*.webp` | 全部袋子统一成用户的包装设计 `pack_bag_v4()`：旧的通用袋子和 v1、v2 两版模型已删，重新渲染了 21 张图（`bag` `bag-white` `pack-bag` `pack-track` `clean` `consumer` `bags` `return` `hero-home` `hero-merchant` `hero-courier` 和 10 张 `track-*`），文件名和尺寸不变，界面代码不用改 |
| `src/components/ui.tsx` | `StationPill`：网点状态标签只写英文名（Available / Limited / Full / Closed），不再带中文 |
| `src/components/Shell.tsx`、`src/pages/Home.tsx`、`src/components/ui.tsx`、`src/components/MapCanvas.tsx` | 用户点名的两处交互：首页左上角 Logo 加了链接，点了回身份选择页 `/identity`；全 App 往右滑返回上一页（`Shell.tsx` 新增 `useSwipeBack`，挂在 `#phone` 上）。`SlideBtn` 和可拖动的地图加了 `data-no-swipe`，在它们上面拖不算返回。规则见 `AGENTS.md` |
| `src/components/Shell.tsx` | 状态栏正中间加了续途标志（`Link` 到 `/identity`），在任何一页点它直接回主页面（身份选择页）；电脑显示完整状态栏，真手机也显示只保留标志的精简栏 |
| `index.html`、`src/index.css`、`Shell.tsx`、`ui.tsx`、`Biz.tsx` | iPhone 适配：刘海/灵动岛和 Home 指示条安全区、Safari 动态地址栏 `100dvh`、输入框防自动放大、滚动与触控优化；没有改页面信息结构 |
| `src/main.tsx`、`src/App.tsx`、`src/pages/Onboarding.tsx`、`src/pages/Identity.tsx`，6 个脚本 | 用户点名的打开顺序：开场引导 → 选择身份 → 对应身份的主页。`main.tsx` 把空地址换成 `#/welcome`；`/welcome` 移到身份守卫外面，`RequireIdentity` 改为送到 `/welcome`；`Onboarding.tsx` 删掉演示账号那一页，「跳过」「开始使用」都去 `/identity`；`Identity.tsx` 点进入时一并记为已看过引导。`walk` `sizes` `ops-walk` `biz-walk` `figma/export` `export-figma-blueprints` 的进入步骤跟着改了 |
| `src/pages/Profile.tsx` | 「我的」页「当前包装」卡改成和首页「归还进度」同一件包装（`focusPackage()`），右侧换成不裁切的 3D 循环袋，超期时显示超期说明；名字下面「会员等级 · 已归还 N 件」的胶囊按用户要求删掉了；「当前包装」卡的袋子换成用户的包装设计 `deposit-bag` |
| `scripts/walk.mjs` | 开头先走引导，再截 `03-identity.png`（原来 `03-login.png` 的位置）并点「以消费者身份进入」，后面的编号不变 |
| `scripts/sizes.mjs`、`scripts/ops-walk.mjs` | 进入时先点引导页的「跳过」，再点「以消费者身份进入」 |
| `scripts/export-figma-blueprints.mjs` | 清空 localStorage 后写入消费者身份，截取顺序和结果不变 |

统一视觉和品牌：

| 文件 | 改了什么 |
|---|---|
| `src/index.css` | `@theme` 里的颜色整段重写成一套；`xt` 开头的变量改为指向同一套；`--radius-card` 16、`--radius-inner` 12；`--shadow-card` 改成 1px 细边框；新增 `--animate-biz-scan` 和 `@keyframes biz-scan` |
| `src/components/ui.tsx`、`PartnerMark.tsx`，`src/pages/` 下 `Home` `Impact` `Packages` `ScanFlow` `DepositCredit` `Ops` | 浅色底上的琥珀色、红色文字改用 `text-amber-ink`、`text-clay-ink` |
| `src/components/art.tsx`、`MapCanvas.tsx`、`charts.tsx` | `art.tsx` 新增 `Art3D` 组件；`MapCanvas.tsx` 的网点标记换成 3D 物件（`STATION_ART`），白底圆片加状态色外圈；写死的旧蓝色 #2F74BD 改成 #1D6FD6；图表色阶 `RAMP` 换成续途蓝的 5 级单色阶（已重新校验） |
| `src/pages/Home.tsx`、`MapPages.tsx`、`Packages.tsx`、`Rewards.tsx`，`src/components/bits.tsx` | 首页「归还进度」和「包装追踪」用用户包装设计的模型；网点详情顶部换成 3D 街景；「包装追踪」精简；「积分兑换」商品区重做（3D 商品卡、搜索、筛选弹层），`RewardArt` 支持按商品编号显示 3D 模型 |
| `index.html`，`src/pages/` 下 `Onboarding` `Home` `MapPages` `Packages` `Partners` `Profile` `ScanFlow` `DepositCredit`，`src/lib/deposit.ts`、`src/data/rewards.ts`、`src/store/seed.ts`、`src/store/useStore.ts` | 界面文字里的 RE:PACK 改成续途（共 29 处）。包装编号 `RP-B-…` 和 localStorage 键 `repack-demo-v2` 没有改 |
| 4 个脚本 | 按文字点击的「进入 RE:PACK」改成「进入续途」 |
| `AGENTS.md`、`PRODUCT.md` | 设计规范一节按统一后的变量重写；品牌名改成续途 |

只有循环袋、只有 M 和 L（用户确认过全 App 都按这个改）：

| 文件 | 改了什么 |
|---|---|
| `src/lib/rules.ts`、`src/store/types.ts`、`src/lib/deposit.ts` | `PkgType` 只剩 `'bag'`；积分基础分、环保系数、设计寿命只留循环袋一档；尺码类型 `BagSize = 'M' \| 'L'`，押金 `BAG_DEPOSIT`（M ¥39、L ¥49，模拟金额，数字是暂定的） |
| `src/store/seed.ts`、`src/store/useStore.ts`、`src/store/rules.test.ts` | 演示包装全部是循环袋，编号 `RP-X-…` 改成 `RP-B-…`，S 号改成 M；`createPackageOrder(mode, size)`；持久化版本升到 3，旧数据打开时换成新的初始数据；初始积分 255 → 195，测试预期跟着改 |
| `src/data/stations.ts`、`src/data/partners.ts`，`src/pages/` 下 `Partners` `Impact` `ScanFlow` `Home` `Rewards` `DepositCredit` | 网点只收循环袋；文字里的循环箱去掉 |
| `src/ops/model.ts`、`src/ops/mock.ts`、`src/pages/Ops.tsx` | 旧运营页的包装类型只有循环袋，袋 / 箱筛选去掉 |
| `src/biz/rules.ts`、`data.ts`、`store.ts`、`rules.test.ts`，`src/pages/biz/Merchant.tsx` | 码型只有 M 和 L；原来 S 码的库存、回流、任务数量并进 M 码，测试预期跟着改 |
| `src/components/art.tsx`、`scripts/3d/render.py`、`public/3d/` | 删掉 `BoxArt` 和 `box` `pack-box` 两张图；`bags` `hero-home` `hero-merchant` 三个场景里的循环箱换成循环袋后重新渲染 |
| `scripts/walk.mjs`、`scripts/export-figma-blueprints.mjs` | 用到的包装编号改成 `RP-B-118205`，截图名 `choose-station-l` |

`src/App.tsx` 的路由结构：

```tsx
<Route element={<Shell />}>
  <Route path="/welcome" element={<Welcome />} />   {/* 开场引导，看完去 /identity */}
  <Route path="/identity" element={<IdentityPage />} />
  <Route element={<RequireIdentity />}>          {/* 没选身份 → /welcome */}
    <Route path="/biz/:role?/:tab?" element={…<Biz />…} />
    <Route path="/ops" element={…<Ops />…} />
    <Route element={<RequireConsumer />}>        {/* 商家、快递公司 → /biz/<角色> */}
      <Route element={<RequireOnboarded />}>
        {/* 原有的全部消费者端路由，未改动 */}
      </Route>
    </Route>
  </Route>
  <Route path="*" element={<Navigate to="/" replace />} />
</Route>
```

**没有放进包里的**：较早的一版「运营工作台」（`/ops`，`src/pages/Ops.tsx`、`src/ops/`、`scripts/ops-walk.mjs`、`scripts/ops-sheet.mjs`）。它还留在工程里，但菜单里没有入口。删还是留由用户决定，不要自行处理。

## 合并到另一份工程

只有当你的工程不是这个 `repack/` 目录时才需要。

1. 把 `files/` 下的文件按原路径拷进工程。
2. 按上表逐个改已有文件，对照 `changed/` 里的版本取需要的片段。`changed/src/App.tsx` 里有 `Ops` 的引入和 `/ops` 路由，如果你的工程没有 `src/pages/Ops.tsx`，这两处不要拷。
3. 执行下面「怎么验证」里的全部步骤。

## 还需要你整合的事项

下面是目前三端之间没有打通或不一致的地方，按建议的先后排列。标了「先问用户」的不要自己决定。

1. **三端数据没有联动。** 目前只有 B 端内部联动（商家「申请上门回收」会在快递公司端生成任务；取袋和扫码会改当天结算）。下面这些没有做：
   - 商家给订单绑袋，不会在消费者端「我的包装」里生成包装。
   - 快递公司端网点的「暂停 C 端显示」开关和占用率，不影响消费者端地图。B 端的网点是 `src/biz/data.ts` 里单独的一份，和 `src/data/stations.ts` 不是同一份数据。
   - 消费者归还的包装，不会进入快递公司端的待收、待质检列表。
   要做的话，建议先统一网点数据源，再打通包装。包装编号也需要先统一：消费者端是 `RP-B-240817`，B 端是 `XT-M-00001234`。
2. **B 端状态不持久化。** `useBiz` 刷新页面就回到初始数据，消费者端的 `useStore` 是持久化的。如果要持久化，同时在消费者端「演示控制台」的重置里把 B 端一起重置。
3. **Figma 导出没有包含新页面。** `scripts/export-figma-blueprints.mjs` 的 `screens` 里没有 `/identity` 和 `/biz` 的 8 个页面。B 端页面需要商家或快递公司身份才能打开，截取前要把 `xutu-identity-v1` 写成对应身份。
4. **产品文档的范围没有更新。** `PRODUCT.md` 的品牌名已改成续途，但仍然写「第一阶段为消费者端原型」「不包含商家、快递员后台」。
5. **旧的 `/ops` 页面（先问用户）。** 见上。

## 不能破坏的规则

消费者端的规则见 `AGENTS.md` 的「不能破坏的业务规则」。B 端和身份另有这些，都有测试覆盖：

- 没选身份时任何地址都先到开场引导，引导之后是身份选择页；身份选择页要保留「演示原型，不做真实身份验证」的说明。
- 选袋校验推荐能装下的最小码；装不下的码禁用并给出原因；禁寄品或超过 L 码的整单禁用。
- 一单只能绑一只袋；库存不够不能绑。
- 扫码只做识别，点确认才改变袋子状态。收袋 → 入库 → 质检不能跳步。
- 拉链或封口损坏、健康分不够时不能判「继续投放」；达到设计寿命只能退役。
- 结算 = 基础费 + 合格加成 − 异常扣减；同一个任务、同一只袋不重复计数。
- 所有模拟内容必须有标注：门店、分部、网点名带「演示」前缀，金额标「模拟金额」，扫码框标「模拟扫码 · 未调用摄像头」。
- 袋体编号用 `Mono` 组件显示（等宽），由 `bagIdOf` 生成。状态在商家端用 `Band`（卡片）和 `Status`（列表行），在快递公司端用只有图标的 `StatusIcon`；图标形状跟着状态走，不只靠颜色区分。
- 颜色只用 `index.css` 里的变量（B 端页面沿用 `xt` 开头的类名，和消费者端是同一套色值）。浅色底上的小字用 `-ink` 变体，例如 `text-xt-warn-ink`。

B 端里这些数字是为了演示自定的，不是用户给的，用户可能会改：袋型容量（S 8L/3kg、M 18L/8kg、L 35L/15kg），结算单价（基础费 ¥0.80、合格加成 ¥0.20、异常扣减 ¥2.00，每件），健康分的扣分办法，成本对比里的单价。都集中在 `src/biz/rules.ts`。

## 怎么验证

Node 在 `/opt/homebrew/bin`，找不到时先 `export PATH=/opt/homebrew/bin:$PATH`。下面的 `<端口>` 换成开发服务器实际的端口。

1. `npx tsc --noEmit`，应无输出。
2. `npm test`，应为 73 项全部通过。
3. 开发服务器运行时：
   - `BASE=http://127.0.0.1:<端口>/ node scripts/walk.mjs`，积分输出 195 → 195 → 195 → 290 → 110 → 140 → 140，最后一行 `errors: none`。
   - `BASE=http://127.0.0.1:<端口>/ node scripts/sizes.mjs`，输出 `horizontal overflow: none`。
   - `BASE=http://127.0.0.1:<端口>/ node scripts/biz-walk.mjs`，最后两行为 `errors: none` 和 `horizontal overflow: none`。中间应看到「商家身份访问 #/ → #/biz/merchant/overview」和「顶栏切到快递公司端后，已存身份 = courier」。
4. `npm run build`，应成功。

包内 `screenshots/` 是这次验证时的截图：身份选择页、切换身份时的样子，以及商家端和快递公司端全部页面的总览图 `sheet-1.png` 到 `sheet-4.png`。
