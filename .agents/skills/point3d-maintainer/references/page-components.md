# 页面与组件参考

## 页面骨架

```text
app/page.tsx
└── KnowledgeApp
    ├── useKnowledgeTree（进入清单时启用）
    ├── AppHeader
    ├── ContextBar
    ├── WorkspaceNavigation
    ├── GraphWorkspace → KnowledgeGraph
    ├── KnowledgeList（消费共享的完整树控制器）
    ├── QuestionPanel → useRecommendedQuestions
    └── AiTutor → useAiConversation
        ├── AiChatMessage → MarkdownMessage
        ├── AiComposer
        └── AiContextPanel
```

## 状态放置决策

依次判断：

1. 状态是否只服务一个展示细节？留在展示组件。
2. 状态是否包含请求、取消、缓存或复杂派生？放入领域 Hook。
3. 状态是否由两个以上工作区共享？提升到 `KnowledgeApp` 或共享领域 Hook。
4. 状态是否逐帧或高频变化？优先用 Three.js/DOM ref，不提升到 React 页面状态。
5. 状态能否从现有 props/state 推导？直接计算或 `useMemo`，不要用 Effect 复制。

## 三类搜索

- 顶部搜索：星图视图搜索当前年级精选点；知识清单视图搜索同一份完整树数据，并显示与清单统计一致的数量。
- 知识清单搜索：搜索当前学科、当前年级完整树，并保留祖先路径。
- 完整清单统计：显示完整树中全部可学习 point 数量，不与星图精选数量混用。
- 浏览器没有跨所有学科/年级的全局索引；不要把占位文案写成全库搜索。

## 3D 星图不变量

- `gradeY = (grade - 5) * GRADE_GAP`，因此低年级在下、高年级在上。
- 年级节点位于中心主干；分类半径随分类数和展开数动态外扩，知识点按自身密度拆分为多环扇形并加入纵深错层。
- 年级主干和九个年级节点始终可见；`GraphWorkspace` 保存当前学科的展开年级集合，已按需加载的多个年级分支可同时渲染。
- 当前年级与展开集合是两个概念：当前年级决定搜索、题目和 AI 上下文，展开集合只决定星图可见分支；切换学科时展开集合重置。
- 分类默认收起；桌面端可以展开多个分类，移动端只保留一个分类且最多渲染 24 个具体知识点。收起年级时同步清除其分类展开状态。
- `OrbitControls` 允许旋转、缩放和平移并保留用户操作后的状态。
- `resetSignal` 是唯一的显式相机重置信号。
- 移动端竖向滑块改变场景 group 的 Y 偏移，不修改相机旋转。
- 点击年级节点走与顶部年级选择相同的 `changeContext` 数据流。

## 知识树不变量

- `treeCache` 以 `subjectId:grade` 为键，仅存当前页面会话。
- 切换上下文时取消旧请求。
- 默认展开两层；搜索时强制展开匹配路径。
- group 只负责结构，point 才能触发推荐题。
- 每个 group 的知识点数量包含全部后代 point。

## AI UI 不变量

- 会话按学科和年级隔离；切换上下文会中止当前生成。
- 本地欢迎语不提交给模型。
- 最多提交最近 12 条可发送历史，服务端仍执行更严格校验。
- 最后一条空 assistant 消息是流式占位；失败时连同对应 user 消息移除并还原输入。
- 用户主动停止时保留已经生成的文本，没有文本则显示“已停止生成”。
- Markdown 只为 assistant 消息加载；用户消息按纯文本显示。

## 响应式检查

### 桌面

- 左侧视图导航、中间工作区、右侧详情三栏正常。
- AI 视图跨中间和右侧，并显示上下文侧栏。
- 顶部搜索下拉不被 WebGL 或工作区遮挡。

### 780px 以下

- 顶栏和学科/年级栏吸顶。
- 左侧导航变为顶部移动视图导航。
- 详情变为可关闭的底部浮层。
- 星图出现竖向滑块，能查看低年级和高年级。
- 知识清单和 AI 消息区域独立滚动。

### 可访问性

- 所有图标按钮有 `aria-label` 或可见文本。
- 搜索使用 combobox/listbox 语义并支持上下键、Enter、Escape。
- 树节点提供 `aria-level`、`aria-selected` 和适用的 `aria-expanded`。
- 生成状态通过 `role=status` 表达，但流式过程中避免高频 live-region 播报。
- 保持 `prefers-reduced-motion` 降级。

## 组件修改检查清单

- 是否把 fetch 留在 `lib/api`，生命周期留在 Hook？
- 是否需要动态导入重型依赖？
- 是否存在旧异步结果覆盖新状态的竞争？
- 是否不必要地把对象/数组作为 Effect 依赖？
- 是否能使用函数式 `setState` 保持回调稳定？
- 是否在循环中重复线性查找，可以建立 `Map`/`Set`？
- 是否验证空数据、加载、错误、取消和重试状态？
- 是否验证移动端滚动、触摸、焦点和软键盘？
