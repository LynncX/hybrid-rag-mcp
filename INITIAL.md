部分一：当前 MCP 项目不足的详细总结
当前的 MCP 项目是基于通用的“文本检索”逻辑构建的，直接应用于 T5L/C51 这种对符号、地址、时序高度敏感的嵌入式开发场景时，存在严重的架构性缺陷。

1. 切分策略严重失效 (Atomicity & Structure Violation)
原子性破坏：项目使用的是 RecursiveCharacterTextSplitter（递归字符切分器）。

对于 .h 头文件（如 T5LOS8051.h），它无法识别寄存器定义 (sfr P0 = 0x80;) 的原子性。切分可能发生在寄存器名和地址之间，导致 LLM 知道有 P0 这个寄存器，但丢失了 0x80 这个关键地址。

对于 .md 技术文档（如 DGUS II 说明），它会切断长结构体（如 50 多行的 struct Touch_Command）。LLM 如果只检索到结构体的下半部分，将丢失基地址偏移量，无法计算正确的内存位置。

上下文断裂：在 二次开发讲义.md 中，Metadata（元数据）位于章节顶部，代码模板位于底部。通用切分会将它们分离，导致检索“代码”时丢失“元数据”的指导，检索“关键词”时找不到对应的“代码”。

2. 检索精度与语义理解错位 (Semantic vs. Symbolic)
对“魔术数字”不敏感：嵌入式开发依赖特定的十六进制值（如 0x5A, 0xA5, 0x2000）。通用 Embedding 模型将这些视为普通文本 token，0x5A（读指令）和 0x5B（无意义）在向量空间可能极近，导致检索混淆。

符号关联性缺失：代码中定义了 WDT_ON() 宏（在 sys.h），它依赖 MUX_SEL 寄存器（在 T5LOS8051.h）。目前的检索是独立的，RAG 不知道在检索到宏定义时，必须同时提供底层的寄存器定义，导致 LLM 产生幻觉（例如编造 MUX_SEL 的地址）。

3. 代码生成上下文缺失 (Context Injection)
缺乏文件来源：检索结果只返回文本片段（chunk text），未包含文件名。Claude 无法判断一段代码是来自 .c 实现文件还是 .h 声明文件，容易导致生成代码时忘记 #include 头文件或混淆变量作用域。

缺乏核（Core）区分：T5L 包含 OS 核（C51）和 GUI 核（DGUS）。文档混合了两者，RAG 未做区分。LLM 可能会尝试用 C51 代码去直接操作仅属于 GUI 核的配置变量，导致逻辑错误。

部分二：改进 MCP 的 Todo List (行动清单)
为了解决上述问题，建议按照以下优先级执行代码重构：

1. 重构切分器 (Core Priority)
目标：实现“代码感知”与“结构保持”的切分。

修改文件：src/chunker/index.ts

Todo 1.1 (文件类型判断)：修改 chunkText 方法，增加 fileExtension 参数，根据文件后缀分流处理逻辑。

Todo 1.2 (C/H 文件专用切分)：

弃用 RecursiveCharacterTextSplitter。

实现基于正则的切分：以 } (函数结束)、; (定义结束) 为高优先级分隔符。

关键：确保 sfr, sbit, #define 及其数值在同一块中。

Todo 1.3 (Markdown/结构体保护)：

实现“父标题级联”逻辑：将 Markdown 的 Header (## Module X) 强制拼接到该章节下的所有子块头部。

实现“结构体原子保护”：正则检测 struct ... { ... };，强制不切分结构体代码块，即使它超过了 chunkSize (适当允许 token 溢出)。

2. 增强上下文注入 (Context Injection)
目标：让 Claude 明确代码来源和依赖关系。

修改文件：src/server/index.ts

Todo 2.1 (文件名注入)：在 handleQueryDocuments 组装返回结果时，修改 text 字段：

TypeScript

// 格式化为：[Source: 文件名] \n [Type: 文件后缀] \n 内容
text: `[Source: ${result.metadata.fileName}]\n[Context: ${result.metadata.fileType}]\n${result.text}`
Todo 2.2 (显式依赖提示)：如果文件名包含 sys.h 或 uart.h 等驱动头文件，在 Prompt 或注入文本中追加提示：“使用此代码需包含对应的 header”。

3. 优化检索与重排序策略 (Search Strategy)
目标：用“暴力检索”+“智能重排”弥补向量模型的符号短板。

修改文件：src/server/index.ts 和 src/services/reranker/RerankerFactory.ts

Todo 3.1 (扩大初筛范围)：在 handleQueryDocuments 中，将向量检索的 candidateLimit 从默认的 5-10 提升至 60-100。让包含正确“寄存器名”但向量分较低的块先被捞上来。

Todo 3.2 (定制 Reranker 指令)：修改 Qwen Reranker 的 instruct 参数，专门针对 C51 场景：

Prompt 示例："你是T5L芯片C51嵌入式专家。请根据查询的相关性对文档块进行排序。优先保留包含精确寄存器地址定义（SFR）、特定十六进制指令代码或完整结构体定义的块。"

4. 数据清洗与元数据 (Data Prep - 可选但推荐)
修改文件：知识库源文件

Todo 4.1：在 T5LOS8051.h 等关键头文件中，如果可能，手动添加少量注释作为“锚点”，辅助切分器识别功能块（例如在 UART 寄存器组上方加 // SECTION: UART Registers）。

5. 验证与测试
测试用例：

搜索 "UART 波特率配置"，检查是否完整返回了 T5LOS8051.h 中的 SREL0H/L 定义以及 DGUS 文档中关于波特率计算的公式。

搜索 "触摸按键返回"，检查是否完整返回了 struct Touch_Command_0x05_KeyReturn 结构体，没有发生断裂。