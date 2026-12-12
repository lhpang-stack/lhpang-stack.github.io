# Linhan Pang · 逄林汉

[个人学术主页](https://lhpang-stack.github.io/)使用英文，页面由 Node.js 生成并通过 GitHub Pages 发布。网站只用本地样式和系统字体，无需前端脚本或第三方分析服务。

## 日常更新

编辑 [content.json](content.json) 即可更新主页。导航和小节共用 `sectionTitles`，列表按数据顺序显示。

| 字段 | 用途 |
| --- | --- |
| `profile` | 中英文姓名、照片、邮箱和 GitHub |
| `about` | 学校、年级、研究简介与可选的公开 CV |
| `academicPerformance` | 核心学积分、GPA、获 A 或 A+ 的课程门数 |
| `venues` | 期刊与会议的简称、全称 |
| `publications` | 论文题名、作者顺序、刊会与年份、CCF 类别、状态、投稿日期与资料链接 |
| `projects` | 按科研、课程和个人软件分类的项目及其仓库 |
| `researchInterests` | 按行列出的研究兴趣与相关问题 |

学积分和 GPA 使用核心课程口径。A 或 A+ 的门数按全部独立记分课程统计，排除 A− 和汇总行。仓库只需要三个汇总数字。

## 论文与项目

- 论文的 `venue` 对应 `venues` 的键名。`year` 使用会议届次年份或期刊稿件的对应年份。`submitted` 使用 YYYY-MM-DD。作者顺序应与展示的论文版本一致，构建时会自动突出与 `profile.name` 相同的作者。
- CCF 类别对应刊会，参照[中国计算机学会推荐国际学术会议和期刊目录第七版](https://www.ccf.org.cn/Academic_Evaluation/By_category/2026-03-05/861526.shtml)。按已确认的投稿记录填写状态。
- 每篇论文使用 `pdf` 与 `repository`，每个项目使用 `repository`。每个链接均有 `href`，可以另设 `label`。附加资源写入 `links`。
- 受限链接设置 `"private": true` 后显示锁图标。这个标记只说明访问条件，访问控制由原始仓库负责。公开仓库中的路径和文字对所有访客可见。请勿提交匿名稿、投稿凭据或带授权参数的链接。
- [日程管理系统](projects/schedule-management/)与[暑期科研见习](projects/autonomous-driving/)链接到本仓库的项目说明。有独立源码仓库后，可将对应 `repository` 替换为项目链接。
- [assets](assets/) 存放公开附件。生成网站时只复制当前引用的本地资源。JISA 文件是带作者稿标识、许可和 DOI 的作者版本，参见[出版社分享说明](https://www.elsevier.com/about/policies-and-standards/sharing)。

## 构建与验证

使用 Node.js 20 或更高版本。在项目根目录运行以下命令，无需安装 npm 依赖。

```sh
npm run build
npm test
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

打开 [本地预览](http://127.0.0.1:8000/)。[构建脚本](scripts/build.mjs) 和 [样式表](src/styles.css) 生成 `dist/`，该目录不提交。

推送到 `main` 后，[发布任务](https://github.com/lhpang-stack/lhpang-stack.github.io/actions/workflows/pages.yml) 会重新构建并部署。核对任务对应的提交、部署结果和[线上页面](https://lhpang-stack.github.io/)的实际内容后再确认发布。
