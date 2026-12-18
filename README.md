# 心流物语 · FlowLaw

把自己的题目按科目和知识点整理起来，在本机练习、组卷、复盘。

[官方网站 · lawexam.testa.plus](https://lawexam.testa.plus) · [开始使用](#开始使用) · [导入题库](#导入题库) · [许可](#许可)

![心流物语学习主页，含练习进度、科目卡和模拟考试入口](docs/home.png)

## 开始使用

准备 Python 3.11 或更高版本。首次从源码启动还需要 Node.js 24、npm 和网络连接，用于安装前端依赖并构建页面。后端使用 Python 标准库和 SQLite。

Windows 用户可以双击 **start.cmd**。也可以在项目根目录打开终端，执行以下命令。

```sh
python start.py --open
```

macOS 和 Linux 上如果 Python 命令名为 `python3`，请使用 `python3 start.py --open`。默认访问 [本地学习主页](http://127.0.0.1:8765)，端口占用时可追加 `--port 8766`。按 Ctrl+C 停止服务。

第一次启动会生成 12 道数字推理示例题。点击「系统学习」，提交一道题，再到「科目分析」查看知识热力图。想先试用而不保存记录，可运行 `python start.py --temporary --open`。

## 练习与复盘

- **心流模式**按科目练习，每组最多 10 题。系统学习先做未练题，重点复习先做错题，再做未练题和较早答对的题。提交后显示答案和解析，手机上可左滑进入下一题。
- **科目分析**支持随机练习、错题重练和收藏。点击热力图中的知识点，可以单独练习这一组题。
- **物语模式**按所选科目随机生成一张 1 至 100 题的模拟卷，时长可设为 1 至 240 分钟。每题 1 分，多选题须全部选对。每次选择都会保存，刷新或退出不重新抽题。交卷后逐题查看结果。
- **学习记录**可以继续未完成的练习、回看已交的试卷。练习只保留已提交的答案。考试期间离开页面仍会计时，关闭服务后再回来，系统按原截止时间结算超时试卷。

每道题只按最近一次有效提交计算当前状态。热力图按知识点统计已练题目的正确率，灰色表示未练习，红色低于 50%，黄色从 50% 到不足 80%，绿色为 80% 及以上。使用键盘时，按 Tab 切换焦点，按空格或回车选择选项。

## 导入题库

打开「导入题库」下载 CSV 表头，或准备由题目对象组成的 JSON 数组。两者使用相同字段。文件采用 UTF-8 编码，每次最多 2 MiB、2,000 题。

| 字段 | 填写方法 |
| --- | --- |
| `subject`、`topic` | 科目和知识点，分别最多 40、80 字 |
| `type` | 1 单选，2 多选，3 不定项，4 判断 |
| `text` | 题干，最多 5,000 字，支持 Markdown 文本 |
| `A`、`B`、`C`、`D` | 选项文字，从 A 连续填写，至少两项。判断题只填 A 和 B |
| `answer` | 正确选项的字母。多选须有至少两个字母，连续填写，不加分隔符 |
| `analysis` | 可选的整体解析，最多 6,000 字 |

```csv
subject,topic,type,text,A,B,C,D,answer,analysis
```

相同内容重复导入会跳过。任意一条记录校验失败都会取消整批导入。修改题干、答案或解析后再次导入，会保留为新题，历史作答仍对应原来的题目。请使用自己有权使用的资料。

## 数据与隐私

### 可选的模型问答

正常练习和考试可离线完成。需要向模型提问时，在启动服务的终端中配置以下环境变量，再启动应用。

| 变量 | 含义 |
| --- | --- |
| `FLOWLAW_CHAT_URL` | 兼容 Chat Completions 的完整接口地址，例如 `http://127.0.0.1:11434/v1/chat/completions`。远程服务须使用 HTTPS |
| `FLOWLAW_MODEL` | 所用服务提供的模型名称 |
| `FLOWLAW_API_KEY` | 服务所需的访问密钥，本地免认证服务可以省略 |

提交练习或交卷后，展开「向模型提问」。只有点击「发送问题」才会将当前题目、选项、作答、正确答案、解析和问题发往指定服务。请先确认你有权分享这些内容，了解服务商的数据处理方式和费用。模型回复仅供参考，不参与判题。

## 开发与测试

前端使用 React、TypeScript 和 Vite。修改前端或拉取更新后，在根目录重新构建并启动。

```sh
npm --prefix frontend ci --ignore-scripts
npm --prefix frontend run build
npm --prefix frontend test
python -m unittest discover -s tests
python start.py
```

运行浏览器测试需安装 Playwright 的 Chromium，或将环境变量 `BROWSER_CHANNEL` 设为 `msedge` 使用已安装的 Edge。测试会在独立端口启动临时服务。

```sh
cd frontend
npx playwright install chromium
npm run e2e
```

## 许可

本项目的原创代码与文档按 [CC BY-NC 4.0 署名—非商业性使用](https://creativecommons.org/licenses/by-nc/4.0/deed.zh-hans) 提供。分享或改编时请保留署名和许可链接，注明所作修改，并遵守非商业性使用要求。详见 [LICENSE](LICENSE)。

第三方代码与依赖各自遵循原有许可，参见 [第三方声明](THIRD_PARTY_NOTICES) 和构建生成的 `frontend/dist/licenses.md`。
