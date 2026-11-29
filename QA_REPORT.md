# NEON FIST — 上线验收报告

- 版本：Launch Edition v8
- 构建：纯静态 HTML5 Canvas
- 运行时图片：**348 张**，约 **15.78 MB**（WebP，动作表重绘后）
- 语音：**49 条 WAV**（40 角色 + 9 播报），约 **1.55 MB**
- 音乐：**4 条 MP3**（3 舞台 59 秒 + 菜单 27 秒），约 **4.08 MB**
- Web 上线包：`NEON_FIST_web.zip`，约 **34.7 MB**
- Windows 本地包：`NEON_FIST_local.zip`，约 **54.4 MB**（含动画 GIF/预览/帧审计）
- 测试环境：Windows + Playwright headless
- 引擎：Chromium（Edge）、Firefox 159、WebKit 27.2
- 桌面视口：1600×900
- 移动视口：iPhone 13 844×390、iPhone SE 667×375、Pixel 7 915×412
- 静态服务器：`python -m http.server`（loopback）

---

## 一、自动化回归（桌面 + 移动）

脚本：`test_launch.py`  
结果：**30 / 30 PASS**

覆盖：

- [x] 348/348 素材加载，加载层关闭
- [x] 无初始 JS 错误、无失败请求
- [x] 标题 → 街机选人 → 选舞台 → 战斗
- [x] 街机 3 场晋级 → ARCADE CLEAR → 结局 → CREDITS → 标题
- [x] 街机通关记录写入 localStorage
- [x] VS CPU 选人/选舞台/战斗
- [x] 暂停/恢复
- [x] 训练模式计时 `Infinity`
- [x] 训练 U 满气
- [x] 超必杀 cut-in
- [x] 修改设置 → 刷新后保留
- [x] 无桌面错误
- [x] 无失败请求
- [x] 触屏覆盖层显示
- [x] 触屏进入 TRAINING
- [x] 触屏选人/选舞台/进入战斗
- [x] 触屏 `live` 状态
- [x] 触屏 MAX 可见
- [x] 触屏 MAX 满气
- [x] 触屏超必杀
- [x] 触屏暂停/恢复
- [x] 触屏蹲防 `/` 投技按钮显示与布局
- [x] 无移动端错误

## 二、逐帧动画验收

- [x] 每名角色新增 80 帧：走 4、拳 4、腿 4、跳 4、防御 2、受击 2、必杀 2、胜利 2、空中拳 4、空中腿 4、KO 4、起身 2、挑衅 2、冲刺 4、蹲防 2、倒地 2、投技 4、空中必杀 2、后撤步 2、后投 4、空中投 4、蹲拳 2、蹲腿 2、指令投 4、左墙投 4、右墙投 4
- [x] 4 名角色共新增 320 帧，全部加载成功
- [x] 以原角色设定图作为参考生成，脸/发型/服装/比例一致
- [x] 走/拳/腿/跳/防御/胜利按状态切帧，不再单张姿势硬推
- [x] 空中拳/腿有独立帧、空中重力、落地硬直和单次空中攻击限制
- [x] KO 四帧倒地；下一回合败者播放起身两帧
- [x] T 键挑衅；训练模式 T 保持木桩防御
- [x] C 蹲防：蹲防挡低段，站防挡中/高，空中攻击为 overhead
- [x] 双击 A/D 冲刺/后撤步；后撤步 10 帧无敌
- [x] H 前投；后+H 后投（独立 4 帧）；C+H 指令投（独立 4 帧、不可拆）
- [x] 空中 H 空中投（独立 4 帧）；被投 10 帧内 H 拆投
- [x] 左/右墙投各 4 帧独立动作；近墙投技自动触发 WALL THROW，额外伤害、墙弹与震屏
- [x] C+J/K 蹲拳/蹲腿，低段判定
- [x] 空中 L 发动空中必杀，消耗 50 气
- [x] 倒地 H 受身；OTG 可多次追击，伤害 55%→34%→21% 递减
- [x] AI 会使用冲刺、蹲攻、前后投、指令投、空中投、OTG、拆投与受身
- [x] AI 增加对空、确反、空中抓、倒地追击、命中连段与气槽管理
- [x] 训练模式 B 键显示/隐藏判定框（hurtbox + 当前攻击 hitbox + 当前帧/帧数据）
- [x] 三张舞台不同左右墙位置；版边墙投与空间不同
- [x] 版边可见能量墙；墙投命中触发撞墙光效与冲击环
- [x] 40 条日语战斗语音：Kokoro-82M（Apache-2.0）离线生成，无截取原版配音
- [x] 9 条英文 ARCADE 播报；ROUND/FIGHT/K.O./TIME UP/SUPER FINISH 已接入
- [x] 男性角色用音高/语速区分 Rekka / Kage / Goro
- [x] 语音文件与 LICENSE_VOICE.txt 随包分发
- [x] 开场/胜利/必杀/超必杀/拳/腿/受击/KO/挑衅/投技语音触发
- [x] M 静音同时关闭 BGM/音效/语音
- [x] 音频预加载未产生失败请求；开场语音不会重复播放
- [x] ACE-Step 本地生成 3 张舞台 59 秒 BGM + 27 秒菜单曲
- [x] 舞台切换使用对应 MP3 循环；播放失败自动回退合成 BGM
- [x] 标题画面接入菜单曲；进入选人/战斗自动切换
- [x] 59 秒舞台曲做首尾 1.5 秒交叉淡化，改善循环接缝
- [x] HTTP/在线版用 Web Audio 解码 + 采样级 AudioBufferSourceNode 循环
- [x] 本地 play.bat 启动 127.0.0.1:8123 服务，本地版也启用采样循环
- [x] 服务启动失败时 file:// 自动回退 HTML Audio loop；两种模式都做了淡入
- [x] 超必杀/KO 时 BGM ducking，给语音与打击音效让位
- [x] M 静音同时暂停 AI BGM 与菜单曲
- [x] 音乐许可证 music/LICENSE_MUSIC.txt 随包
- [x] 角色比例：Rekka 1.13×、Kage 1.11×、Akane 0.96×、Goro 1.21×
- [x] 角色/状态/攻击帧 hurtbox：Rekka 380、Kage 400、Akane 345、Goro 435 基准
- [x] 攻击 box 高度随角色基准缩放；站姿高拳命中上身、蹲姿空振
- [x] 逐帧 alpha 轮廓简化为真实多边形 hurtbox；蹲/跳/倒地使用矩形
- [x] 围巾/紫内衬颜色剔除；外套下摆在中立帧裁剪
- [x] `sprite_polys.js` 336 帧、30,368 个顶点、约 484 KB
- [x] 全部动作表重新生成并重新切帧；4 张 640 基准图保留
- [x] 336 帧逐帧审计：9 个标记均为脚底留白/低姿态，无缺帧或全透明帧
- [x] `sprite_boxes.js` 340 帧、2717 个轮廓盒作为回退
- [x] 角色攻击距离：Rekka 1.00 / Kage 1.06 / Akane 0.92 / Goro 1.15
- [x] 投技距离：Rekka 200 / Kage 205 / Akane 178 / Goro 222；空中投 Goro 240
- [x] 伤害/耐久重调：Goro HP115/power1.12/def1.10；Akane HP92/power0.92；Kage power1.06
- [x] 多边形判定下站姿高拳/蹲姿空振/低腿磨血复测通过
- [x] 高段拳会从蹲姿头顶掠过；低段腿命中站防
- [x] AI 角色专属连段路线与气槽管理（Rekka / Kage / Akane / Goro 各不相同）
- [x] 受击按 hitstun 切 2 帧
- [x] 必杀起手/释放切 2 帧
- [x] KO 胜负结果使用胜利 2 帧
- [x] Chrome / Firefox / WebKit 均无缺帧、无控制台错误
- [x] 游戏内实机截图：Rekka / Kage / Akane / Goro 的走、拳、腿、跳、防御、必杀、胜利、空中拳/腿、KO、起身、挑衅

## 三、边界与补充测试

脚本：`test_extra_final.py`  
结果：**8 / 8 PASS**

- [x] 2P 本地对战：P2 小键盘攻击命中 P1
- [x] 默认 2 局制：第一次 KO 进入下一回合，第二次 KO 进入结算
- [x] 街机失败 → results
- [x] 继续 → 次数 3→2，重新开战
- [x] 超必杀 KO → KO Cinema（SUPER FINISH）
- [x] 失焦自动暂停
- [x] 无运行错误
- [x] 缺失舞台素材 → 加载层正常关闭、无 fatal
- [x] 缺失素材仍能进入战斗（简化背景兜底）

## 四、HTTP 静态部署

脚本：`test_http.py`  
结果：

- 桌面：`loading:none`，`28/28`，无 4xx/5xx，无 console error
- 移动：`touch:true`，`loading:none`，无 console error
- **Firefox 159**：28/28、训练模式、超必杀 cut-in，无错误
- **WebKit 27.2 / iPhone 13**（844×390）：触屏标题 → TRAINING → 选人 → 选舞台 → 战斗 → 超必杀，无错误
- **WebKit / iPhone SE**（667×375）：布局正常
- **WebKit / iPhone 竖屏**：显示“请横屏游玩”
- **Chromium / Pixel 7**（915×412）：触屏布局正常

说明：`index.html + game.js + assets/` 可直接部署到 Netlify / GitHub Pages / itch.io / 任意静态托管。  
`SET_SITE_URL.ps1` 已在临时副本上验证可正确写入绝对 `og:image`、`og:url`、`canonical`。

## 五、人工检查

- [x] 标题、选人、选舞台、战斗、暂停、结算、结局、Credits
- [x] 4 套超必杀 cut-in 与动作段
- [x] KO Cinema（普通 KO / SUPER FINISH）
- [x] 手机横屏布局：血条/气槽/计时器可见，虚拟按键不遮挡关键 HUD
- [x] 手机竖屏显示“请横屏游玩”
- [x] 手机菜单 A/B 与点选
- [x] 手机训练 MAX 按钮
- [x] 桌面 F 全屏（进入/退出均验证）、M 静音、ESC 暂停
- [x] play.bat 启动后窗口自动适配 16:9（1500×844）
- [x] 扫描线、静音、难度、回合数、计时设置
- [x] WebP 画面质量（角色/舞台/头像无明显损失）
- [x] 标准手柄模拟：A 进菜单、X 攻击、Start 暂停/恢复、震动 `dual-rumble` 参数被调用
- [x] Firefox / WebKit / Chromium 跨引擎
- [x] 域名配置脚本（OG/Canonical）

## 六、已知限制（不阻塞上线）

1. 无联机对战、无回滚网络代码。
2. 手机触屏只控制 1P；本地 2P 需要键盘或手柄。
3. 无角色配音、无训练木桩录制。
4. 超必杀为“演出型必中”，偏爽感，不是竞技平衡版本。
5. iOS Safari 不支持 `requestFullscreen` 时，用“添加到主屏幕”替代。
6. 手柄震动已用标准 Gamepad 模拟验证调用；真实手柄/驱动仍需人工确认。
7. 当前没有 Service Worker，不提供离线安装；静态缓存由浏览器/托管商处理。
8. Safari 直接以 `file://` 打开时可能因 origin null 拒绝本地图片；请用 HTTP 静态托管或本地服务器（Windows 本地用 Edge + play.bat）。
9. 名称检索发现已有多个同名/近似“Neon Fist”小游戏；商业发行前建议做商标检索或改名/加强副标题区分。技术层面不阻塞。

## 七、上线前还需人工确认

- [ ] 正式域名确定后，运行 `SET_SITE_URL.ps1 -SiteUrl https://你的域名`，再重新上传 `index.html`。
- [ ] 在目标托管商确认 `.webp` 返回 `image/webp`（本地 Python 测试服务器返回 octet-stream，但浏览器仍可加载；Netlify/GitHub 默认正确）。
- [ ] 在真实 iPhone / Android 上做最后一次横屏、全屏、音频解锁确认（WebKit/Pixel 模拟已通过）。
- [ ] 商用发行前做角色名、美术素材、标题商标的 IP 与授权排查。

## 八、结论

当前版本满足“可上线的小型 Web 街机游戏”标准：  
**可静态部署、桌面与移动可玩、核心流程完整、失败场景有兜底、无阻塞性错误。**

本次验收完成了 Chromium / Firefox / WebKit 三引擎，以及 iPhone / Pixel 触屏模拟、Gamepad 模拟、HTTP 部署和域名配置脚本验证。  
**尚未执行的动作**只有一个：把包上传到你的公开域名/托管账号（当前没有域名与部署凭据）。
