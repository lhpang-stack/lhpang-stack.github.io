# Linhan Pang（逄林汉）

[个人学术主页](https://lhpang-stack.github.io/)使用英文，面向 Windows 和 macOS 桌面浏览器。Node.js 生成静态页面，由 GitHub Pages 发布。页面使用本地样式、图标和系统字体，无第三方分析服务。禁用脚本时仍可浏览全部内容及链接。

## 日常更新

编辑 [content.json](content.json)，在本地构建后将静态页面与源文件一起提交。导航和小节共用 `sectionTitles`，列表按数据顺序显示。

| 字段 | 用途 |
| --- | --- |
| `profile` | 中英文姓名、年级、专业、院校、所在地、照片、邮箱、GitHub 和 ORCID |
| `about` | 研究简介与可选的公开 CV |
| `academicPerformance` | 核心学积分、GPA、获 A 或 A+ 的课程门数 |
| `venues` | 期刊与会议的简称、全称 |
| `publications` | 论文题名、作者顺序、刊会与年份、CCF 类别、状态、投稿日期与资料链接 |
| `projects` | 按科研计划、课程和个人软件分组，课程项目按 `courseCode` 归入对应课程 |
| `researchInterests` | 按行列出的研究兴趣与相关问题 |

学积分和 GPA 使用核心课程口径。A 或 A+ 的门数按全部独立记分课程统计，排除 A− 和汇总行。仓库只需要三个汇总数字。

## 论文与项目

- 论文和项目共用一组唯一的 `id`，用于直达链接。已有条目请保留原 ID，避免分享过的链接失效。研究兴趣的 `related` 按 `[条目 ID, 链接文字]` 列出对应成果。
- 论文的 `venue` 对应 `venues` 的键名。`year` 使用会议届次年份或期刊稿件的对应年份。`submitted` 使用 YYYY-MM-DD。作者顺序应与展示的论文版本一致，构建时会自动突出与 `profile.name` 相同的作者。
- CCF 类别对应刊会，参照[中国计算机学会推荐国际学术会议和期刊目录第七版](https://www.ccf.org.cn/Academic_Evaluation/By_category/2026-03-05/861526.shtml)。论文状态只用 `Processing` 和 `Accepted`。已接收论文和课程项目使用公开资料，保留第三方许可，排除隐私及无权再分发的内容。
- 卡片右上角只显示数字日期。`period` 控制项目展示，`sortDate` 用于跨类别按完成时间降序排列，同日保持原序。现有研究用投稿日或项目结束日，进行中项目暂用起始月。课程项目暂按报告、仿真结项和验收记录排序，展示仍保留原年份。
- 每篇论文使用 `pdf` 与 `repository`，每个项目使用 `repository`。每个链接均有 `href`，可以另设 `label`。附加资源写入 `links`。
- 项目条目中的 `domain`、`role`、`context`、`period` 记录领域、个人角色、课程或计划名称及时间。`advisor` 单独填写导师职称与姓名。`description` 说明个人贡献，`tags` 列出技术与方法，`paper` 对应论文 ID。每篇论文仍由 `authors` 单独记录完整作者顺序。
- 项目及研究兴趣用 `glyph` 选择图标，附加资源用 `icon` 标记类型，例如 `pdf`、`github`、`video`、`code`、`globe`。可用图标见 [icons.json](src/icons.json)。部分图标来自 Lucide 与 Feather，见[许可](src/lucide.LICENSE)。
- 受限链接设置 `"private": true` 后显示锁图标。这个标记只说明访问条件，访问控制由原始仓库负责。公开仓库中的路径和文字对所有访客可见。请勿提交匿名稿、投稿凭据或带授权参数的链接。
- 自动驾驶项目直接链接到私有源码仓库。
- [assets](assets/) 存放公开附件。生成网站时只复制当前引用的本地资源。JISA 文件是带作者稿标识、许可和 DOI 的作者版本，参见[出版社分享说明](https://www.elsevier.com/about/policies-and-standards/sharing)。

## 构建与验证

使用 Node.js 20 或更高版本。在项目根目录运行以下命令，无需安装 npm 依赖。

```sh
npm run build
npm test
python3 -m http.server 8000 --bind 127.0.0.1 --directory docs
```

打开 [本地预览](http://127.0.0.1:8000/)。[构建脚本](scripts/build.mjs) 和 [样式表](src/styles.css) 生成 `docs/`。该目录作为 GitHub Pages 的发布源，包含 `.nojekyll`、网页和仅供公开的资源。

每次更新先运行 `npm run build` 与 `npm test`，再将源码变更和 `docs/` 一同推送到 `main`。GitHub Pages 从该分支的 `/docs` 同步，无需手动触发工作流。推送后通过[线上页面](https://lhpang-stack.github.io/)核对内容。

## 桌面交互

[本地脚本](src/interactions.js) 负责栏目定位、活动页签、阅读进度、项目筛选、复制邮箱与条目链接，以及返回顶部。系统开启减少动态效果时，页面关闭平滑滚动、过渡动画和振动请求。物理反馈取决于系统、浏览器与硬件是否支持振动。

在装有 Chrome 的电脑上，可在构建后运行 `npm ci --ignore-scripts` 和 `npm run test:desktop -- chrome`。Playwright 只用于测试，网站运行与构建均无需安装。
