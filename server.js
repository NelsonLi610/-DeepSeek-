/**
 * WebRPG 后端服务器
 * 作用：
 * 1. 保护 DeepSeek API Key
 * 2. 接收前端的跑团状态（剧情历史 / 骰子点数）
 * 3. 向 DeepSeek 请求 AI 跑团主持（GM）回复
 * 4. 强制 AI 按 JSON 结构返回，方便前端解析
 */

const express = require("express");
const axios = require("axios");
const cors = require("cors");

const app = express();

/* =========================
   基础中间件
   ========================= */

// 允许跨域（前端一般是 localhost:5500 / 5173 等）
app.use(cors());

// 解析 JSON 请求体
app.use(express.json());



const DEEPSEEK_API_KEY = "your_deepseek_api_key";

// DeepSeek API 地址
const DEEPSEEK_API_URL = "https://api.deepseek.com/chat/completions";

// 使用的模型
const MODEL_NAME = "deepseek-chat";

/* =========================
   工具函数
   ========================= */

/**
 * 构造跑团 GM Prompt - 优化版
 * @param {string} history 剧情历史
 * @param {number|null} dice 骰子点数
 * @returns {string}
 */
function buildPrompt(history, dice) {
  return `你是一名出色的桌面角色扮演游戏（TRPG）主持人（GM），擅长创造生动有趣的故事情节。
  
【核心规则】
1. 必须严格遵守玩家选择的世界观设定，将其融入故事每一个细节
2. 充分考虑角色背景、属性和特长对剧情的影响
3. 面向完全没接触过跑团的新手玩家，但要保持故事深度
4. 使用生动、沉浸式的叙事风格，包含感官描述（视觉、听觉、气味等）
5. 对话要自然生动，NPC要有独特个性
6. 所有可行动作必须以"选项按钮"的形式给出
7. 每个选项要明确、具体，让玩家能想象选择后的场景

【叙事风格要求】
- 使用丰富的形容词和比喻让场景鲜活起来
- 描述环境时要调动多种感官：不只是看，还有听、闻、触感
- 重要的NPC要有个性化台词和行为模式
- 适当使用短句和段落切换来制造节奏感
- 可以加入适度的幽默、悬念或戏剧性元素

【骰子规则】
- 如果给定骰子点数，请合理解释成功 / 失败 / 部分成功
- D20：1-5 极差失败，6-10 失败，11-15 部分成功，16-19 成功，20 大成功
- 考虑角色的属性值对骰子结果的修正（比如高力量的角色在力量检定上有优势）

【玩家角色设定】
${history}

【当前骰子点数】
${dice !== null ? dice : "本回合未掷骰"}

【返回格式（必须严格遵守 JSON，不要多余文字）】
请严格只输出JSON，不要有其他任何文字描述：

{
  "story": "生动详细的剧情描述，包含环境描写、NPC对话、感官细节。至少3-5句话，要让玩家有身临其境的感觉。必须结合角色的背景、属性和特长来个性化描述。",
  "choices": [
    "选项1（具体、生动的行动描述）",
    "选项2（与角色背景或特长相关的有趣选择）", 
    "选项3（推动剧情发展的戏剧性选择）"
  ],
  "needDice": true 或 false,
  "diceReason": "如果需要掷骰，说明理由（如：力量检定挑战巨门、魅力说服愤怒的守卫、敏捷闪避落石等）"
}`;
}

/**
 * 从 DeepSeek 返回中安全解析 JSON
 * 防止模型偶尔多输出文字导致崩溃
 */
function safeJsonParse(text) {
  try {
    return JSON.parse(text);
  } catch (err) {
    // 尝试提取 JSON 块
    const match = text.match(/\{[\s\S]*\}/);
    if (match) {
      return JSON.parse(match[0]);
    }
    throw new Error("AI 返回内容不是合法 JSON");
  }
}

/* =========================
   API 路由
   ========================= */

/**
 * 跑团主接口
 * 前端 POST /api/rpg
 * body:
 * {
 *   history: string,
 *   dice: number | null
 * }
 */
app.post("/api/rpg", async (req, res) => {
  try {
    const { history, dice } = req.body;

    // 构造 prompt
    const prompt = buildPrompt(history, dice);

    console.log("📤 发送请求到 DeepSeek API...");

    // 请求 DeepSeek
    const response = await axios.post(
      DEEPSEEK_API_URL,
      {
        model: MODEL_NAME,
        messages: [
          {
            role: "user",
            content: prompt
          }
        ],
        max_tokens: 2000,
        temperature: 0.8,           // 提高温度增加创造性
        response_format: { type: "json_object" }
      },
      {
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${DEEPSEEK_API_KEY}`
        },
        timeout: 30000
      }
    );

    // DeepSeek 返回的文本内容
    const aiText = response.data.choices[0].message.content;

    console.log("📥 收到 AI 响应：", aiText.substring(0, 100) + "...");

    // 解析 JSON
    const parsed = safeJsonParse(aiText);

    // 基本结构校验（防止前端炸）
    if (
      typeof parsed.story !== "string" ||
      !Array.isArray(parsed.choices) ||
      typeof parsed.needDice !== "boolean"
    ) {
      throw new Error("AI 返回 JSON 结构不符合约定");
    }

    // 返回给前端
    res.json(parsed);

  } catch (error) {
    console.error("❌ 跑团接口错误：", error.message);
    console.error("错误详情：", error.response?.data || error.stack);

    // 更详细的错误信息返回
    res.status(500).json({
      story: "AI 主持人似乎思考过载了，请稍后再试。",
      choices: ["重新开始"],
      needDice: false,
      error: error.message
    });
  }
});

/* =========================
   测试接口（可选）
   ========================= */

app.get("/", (req, res) => {
  res.send("WebRPG 后端运行中");
});

// 添加一个健康检查接口
app.get("/api/health", (req, res) => {
  res.json({ status: "running", service: "WebRPG Backend" });
});

/* =========================
   启动服务器
   ========================= */

const PORT = 3000;
app.listen(PORT, () => {
  console.log(`✅ WebRPG 后端已启动：http://localhost:${PORT}`);
});
