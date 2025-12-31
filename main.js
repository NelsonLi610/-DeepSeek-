/*************************************************
 * WebRPG 前端主逻辑
 * 作用：
 * 1. 维护跑团历史
 * 2. 发送玩家选择 + 骰子点数给后端
 * 3. 接收 AI GM 的 JSON 回复
 * 4. 动态渲染剧情与选项按钮
 *************************************************/

// ========================
// 游戏状态
// ========================
let character = {
  name: "",
  age: 25,
  gender: "男性",
  background: "",
  talents: [],
  world: "",
  customWorldDesc: "",
  customWorldTags: "",
  attributes: {
    strength: 5,
    dexterity: 5,
    intelligence: 5,
    charisma: 5,
    perception: 5,
    constitution: 5
  },
  level: 1,
  inventory: [],
  history: [],
  currentScene: "",
  diceHistory: []
};

let totalPoints = 15;
let remainingPoints = totalPoints;
let selectedTalents = [];
let maxTalents = 2;
let customChoiceEnabled = true;
let customChoiceText = "";
let waitingForCustomChoice = false;
let diceResult = null;
// ========================
// DOM 元素
// ========================
const storyDiv = document.getElementById("story");
const choicesDiv = document.getElementById("choices");
const diceResultSpan = document.getElementById("diceResult");
const diceHistoryDiv = document.getElementById("diceHistory");
const inventoryList = document.getElementById("inventoryList");
const talentsList = document.getElementById("talentsList");
const diceOutcomes = {
  criticalFailure: { min: 1, max: 5, description: "极差失败 - 事情向最坏方向发展" },
  failure: { min: 6, max: 10, description: "失败 - 未达到预期效果" },
  partialSuccess: { min: 11, max: 15, description: "部分成功 - 有代价的胜利" },
  success: { min: 16, max: 19, description: "成功 - 达到预期效果" },
  criticalSuccess: { min: 20, max: 20, description: "大成功 - 超出预期的好结果" }
};

// 骰子点数与剧情走向的映射关系
const diceToOutcome = {
  customChoice: {
    1: { effect: "灾难性后果", modifier: -3 },
    2: { effect: "严重失败", modifier: -2 },
    3: { effect: "不利情况", modifier: -1 },
    4: { effect: "轻微不利", modifier: -0.5 },
    5: { effect: "略有瑕疵", modifier: 0 },
    6: { effect: "勉强及格", modifier: 0.5 },
    7: { effect: "一般成功", modifier: 1 },
    8: { effect: "不错的结果", modifier: 1.5 },
    9: { effect: "很好", modifier: 2 },
    10: { effect: "优秀", modifier: 2.5 },
    11: { effect: "非常好", modifier: 3 },
    12: { effect: "出人意料的好", modifier: 3.5 },
    13: { effect: "精彩表现", modifier: 4 },
    14: { effect: "接近完美", modifier: 4.5 },
    15: { effect: "完美", modifier: 5 },
    16: { effect: "超越期待", modifier: 5.5 },
    17: { effect: "奇迹般的", modifier: 6 },
    18: { effect: "传奇级表现", modifier: 6.5 },
    19: { effect: "史诗级成就", modifier: 7 },
    20: { effect: "神级表现", modifier: 8 }
  }
};

// ========================
// UI 更新函数
// ========================
function updateUI() {
  // 角色信息
  document.getElementById("uiName").textContent = character.name || "无名者";
  document.getElementById("uiWorld").textContent = character.world;
  document.getElementById("uiBackground").textContent = character.background;
  document.getElementById("uiLevel").textContent = character.level;

  // 属性
  document.getElementById("uiStrength").textContent = character.attributes.strength;
  document.getElementById("uiDexterity").textContent = character.attributes.dexterity;
  document.getElementById("uiIntelligence").textContent = character.attributes.intelligence;
  document.getElementById("uiCharisma").textContent = character.attributes.charisma;
  document.getElementById("uiPerception").textContent = character.attributes.perception;
  document.getElementById("uiConstitution").textContent = character.attributes.constitution;

  // 物品栏
  updateInventory();

  // 特长
  updateTalents();
}

function updateInventory() {
  if (character.inventory.length === 0) {
    inventoryList.innerHTML = '<p class="empty-inventory">物品栏为空</p>';
  } else {
    inventoryList.innerHTML = character.inventory.map(item =>
      `<div class="inventory-item">${item}</div>`
    ).join('');
  }
}

function updateTalents() {
  if (character.talents.length === 0) {
    talentsList.innerHTML = '<p class="empty-inventory">无特长</p>';
  } else {
    talentsList.innerHTML = character.talents.map(talent =>
      `<div class="talent-item">${talent}</div>`
    ).join('');
  }
}

// ========================
// 页面切换函数
// ========================
function showWorldSelect() {
  document.getElementById("startScreen").style.display = "none";
  document.getElementById("worldSelect").style.display = "flex";
}

function showCustomWorld() {
  document.getElementById("worldSelect").style.display = "none";
  document.getElementById("customWorld").style.display = "flex";
}

function goBackToWorldSelect() {
  document.getElementById("customWorld").style.display = "none";
  document.getElementById("characterCreate").style.display = "none";
  document.getElementById("worldSelect").style.display = "flex";
}

// ========================
// 世界观选择
// ========================
function selectWorld(world) {
  character.world = world;
  document.getElementById("worldSelect").style.display = "none";
  document.getElementById("characterCreate").style.display = "flex";

  // 更新界面中的世界观标题
  document.getElementById("worldTitle").textContent = world;

  // 根据世界观调整天赋点
  adjustPointsByWorld(world);
}

function confirmCustomWorld() {
  const worldName = document.getElementById("worldName").value.trim();
  const worldDesc = document.getElementById("worldDesc").value.trim();
  const worldTags = document.getElementById("worldTags").value.trim();

  if (!worldName) {
    alert("请输入世界观名称");
    return;
  }

  character.world = worldName;
  character.customWorldDesc = worldDesc;
  character.customWorldTags = worldTags;

  document.getElementById("worldTitle").textContent = worldName;
  document.getElementById("customWorld").style.display = "none";
  document.getElementById("characterCreate").style.display = "flex";
}

function adjustSkill(skill, change) {
  const currentValue = character.attributes[skill];
  const newValue = currentValue + change;

  // 检查点数限制
  if (newValue < 3) return;
  if (newValue > 18) return;

  const pointsNeeded = Math.abs(change);

  if (change > 0 && remainingPoints < pointsNeeded) {
    alert("天赋点不足！");
    return;
  }

  character.attributes[skill] = newValue;

  if (change > 0) {
    remainingPoints -= pointsNeeded;
  } else {
    remainingPoints += pointsNeeded;
  }

  document.getElementById(`${skill}Value`).textContent = newValue;

  // 更新剩余点数显示
  document.getElementById("remainingPoints").textContent = remainingPoints;

  // 更新总点数显示
  document.getElementById("totalPoints").textContent = totalPoints;

  // 更新UI
  updateUI();
}

// 在 adjustPointsByWorld 函数中也需要更新显示
function adjustPointsByWorld(world) {
  let pointsBonus = 0;

  switch (world) {
    case '奇幻中世纪':
      pointsBonus = 2;
      break;
    case '赛博朋克':
      pointsBonus = 1;
      break;
    case '东方仙侠':
      pointsBonus = 3;
      break;
    case '克苏鲁神话':
      pointsBonus = 0;
      break;
    case '后末日废土':
      pointsBonus = 1;
      break;
    case '蒸汽朋克':
      pointsBonus = 2;
      break;
    default:
      pointsBonus = 1;
  }

  totalPoints = 15 + pointsBonus;
  remainingPoints = totalPoints;
  document.getElementById("totalPoints").textContent = totalPoints;
  document.getElementById("remainingPoints").textContent = remainingPoints; // 添加这一行
}

// ========================
// 角色背景选择
// ========================
function selectBackground(background) {
  character.background = background;

  // 高亮选中的背景
  document.querySelectorAll('.background-card').forEach(card => {
    card.classList.remove('selected');
  });
  event.currentTarget.classList.add('selected');

  // 显示选择结果
  document.getElementById("selectedBackground").textContent = background;

  // 根据背景调整天赋点
  applyBackgroundBonus(background);
}

function applyBackgroundBonus(background) {
  // 这里可以添加不同背景的特殊效果
  switch (background) {
    case '贵族后裔':
      character.inventory.push("家族徽章", "100金币");
      break;
    case '学院学者':
      character.attributes.intelligence += 1;
      updateUI();
      break;
    case '战场老兵':
      character.attributes.strength += 1;
      updateUI();
      break;
  }
}

// ========================
// 天赋点分配
// ========================
function adjustSkill(skill, change) {
  const currentValue = character.attributes[skill];
  const newValue = currentValue + change;

  // 检查点数限制
  if (newValue < 3) return;
  if (newValue > 18) return;

  const pointsNeeded = Math.abs(change);

  if (change > 0 && remainingPoints < pointsNeeded) {
    alert("天赋点不足！");
    return;
  }

  character.attributes[skill] = newValue;

  if (change > 0) {
    remainingPoints -= pointsNeeded;
  } else {
    remainingPoints += pointsNeeded;
  }

  document.getElementById(`${skill}Value`).textContent = newValue;

  // 更新剩余点数显示
  document.getElementById("remainingPoints").textContent = remainingPoints;

  // 更新总点数显示
  document.getElementById("totalPoints").textContent = totalPoints;

  // 更新UI
  updateUI();
}
function updatePointsDisplay() {
  document.getElementById("totalPoints").textContent = totalPoints;
  document.querySelectorAll('.skill-controls button').forEach(button => {
    const skill = button.parentElement.parentElement.querySelector('label').textContent;
    // 这里可以添加点数限制的逻辑
  });
}

// ========================
// 特长选择
// ========================
document.querySelectorAll('input[name="talent"]').forEach(checkbox => {
  checkbox.addEventListener('change', function () {
    if (this.checked) {
      if (selectedTalents.length >= maxTalents) {
        this.checked = false;
        alert(`最多只能选择${maxTalents}个特长`);
        return;
      }
      selectedTalents.push(this.value);
    } else {
      const index = selectedTalents.indexOf(this.value);
      if (index > -1) {
        selectedTalents.splice(index, 1);
      }
    }

    character.talents = selectedTalents;
    updateTalentsCount();
  });
});

function updateTalentsCount() {
  const count = selectedTalents.length;
  document.querySelector('.info-text').innerHTML =
    `选择特长 <span>${count}/${maxTalents}</span>`;
}

// ========================
// 确认角色
// ========================
function confirmCharacter() {
  // 获取基本信息
  character.name = document.getElementById("charName").value.trim() || "无名者";
  character.age = parseInt(document.getElementById("charAge").value);
  character.gender = document.getElementById("charGender").value;

  // 检查必填项
  if (!character.background) {
    alert("请选择角色背景");
    return;
  }

  if (selectedTalents.length === 0) {
    if (!confirm("您还没有选择特长，确定要继续吗？")) {
      return;
    }
  } else {
    character.talents = selectedTalents;
  }

  // 隐藏角色创建界面，显示游戏界面
  document.getElementById("characterCreate").style.display = "none";
  document.getElementById("game").style.display = "block";

  // 更新UI
  updateUI();

  // 开始游戏
  startGame();
}

// ========================
// 开始新游戏
// ========================
async function startGame() {
  character.history = [];
  character.currentScene = "";
  choicesDiv.innerHTML = "";

  storyDiv.textContent = "世界正在生成中……";

  // 构建角色信息
  let characterInfo = `【世界观】${character.world}\n`;

  if (character.customWorldDesc) {
    characterInfo += `【世界观描述】${character.customWorldDesc}\n`;
  }

  characterInfo += `【角色信息】\n`;
  characterInfo += `角色名：${character.name}\n`;
  characterInfo += `年龄：${character.age}\n`;
  characterInfo += `性别：${character.gender}\n`;
  characterInfo += `背景：${character.background}\n`;
  characterInfo += `属性：力量${character.attributes.strength} 敏捷${character.attributes.dexterity} 智力${character.attributes.intelligence} 魅力${character.attributes.charisma} 感知${character.attributes.perception} 体质${character.attributes.constitution}\n`;

  if (character.talents.length > 0) {
    characterInfo += `特长：${character.talents.join("，")}\n`;
  }

  if (character.inventory.length > 0) {
    characterInfo += `初始物品：${character.inventory.join("，")}\n`;
  }

  characterInfo += `请你在剧情中始终记住并体现该角色身份和背景。\n`;

  character.history.push(characterInfo);

  await requestAI();
}

// ========================
// 掷骰子系统
// ========================
function rollDice(sides) {
  const roll = Math.floor(Math.random() * sides) + 1;

  // 添加历史记录
  character.diceHistory.unshift({
    type: `D${sides}`,
    value: roll,
    time: new Date().toLocaleTimeString()
  });

  // 不再更新已删除的DOM元素
  // 只是返回骰子结果供自定义选项使用
  return roll;
}


// ========================
// 玩家点击选项
// ========================
async function onChoiceSelected(choiceText) {
  if (waiting) return;

  character.history.push(`玩家选择：${choiceText}`);
  await requestAI(choiceText);
}

// ========================
// AI 请求相关
// ========================
let waiting = false;
let lastDice = null;

async function requestAI(choiceText = null) {
  waiting = true;
  disableChoices();

  // 更新游戏状态
  updateGameState();

  // 显示 AI 正在思考
  const thinkingMsg = document.createElement('div');
  thinkingMsg.className = 'thinking-msg';
  thinkingMsg.textContent = "🧠 AI 主持人正在思考剧情……";
  storyDiv.appendChild(thinkingMsg);
  storyDiv.scrollTop = storyDiv.scrollHeight;

  try {
    // 构建历史信息
    const fullHistory = `
${character.history.join("\n")}

【当前状态】
时间：${gameState.dayNight}
天气：${gameState.weather}
地点：${gameState.location}
轮数：第${gameState.currentRound}轮

${choiceText ? `玩家选择：${choiceText}` : ''}
    `.trim();

    const response = await fetch("http://localhost:3000/api/rpg", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        history: fullHistory,
        dice: lastDice,
        isCustomChoice: false
      })
    });

    const data = await response.json();

    // 移除思考消息
    thinkingMsg.remove();

    // 将 AI 剧情写入历史
    character.history.push(`主持人：${data.story}\n`);
    character.currentScene = data.story;

    // 渲染剧情和选项
    renderAIResponse(data);

    // 检查随机事件
    await checkEvents();

    // 本回合消耗骰子
    lastDice = null;
    diceResult = null;

  } catch (err) {
    console.error("请求失败:", err);
    //storyDiv.innerHTML += "\n\n❌ 与 AI 主持人失去联系，请刷新页面重试。";
  } finally {
    waiting = false;
  }
}

function renderAIResponse(data) {
  storyDiv.innerHTML = data.story;
  choicesDiv.innerHTML = "";

  // 前三个选项由AI给出
  data.choices.forEach((choice, index) => {
    if (index < 3) { // 只取前三个
      const btn = createChoiceButton(choice, choice);
      choicesDiv.appendChild(btn);
    }
  });

  // 第四个选项：玩家自定义
  if (customChoiceEnabled) {
    const customChoiceSection = document.createElement('div');
    customChoiceSection.className = 'custom-choice-section';
    customChoiceSection.innerHTML = `
      <div class="custom-choice-header">
        <h4><i class="fas fa-pen"></i> 自定义行动</h4>
        <small>输入你自己的行动方案</small>
      </div>
      <div class="custom-choice-input">
        <input type="text" id="customChoiceInput" 
               placeholder="输入你想采取的行动..." 
               onkeypress="handleCustomChoiceKeyPress(event)">
        <button onclick="submitCustomChoice()" class="btn-custom-submit">
          <i class="fas fa-paper-plane"></i> 提交
        </button>
      </div>
      <div class="dice-info">
        <p><i class="fas fa-info-circle"></i> 自定义选项的结果将由骰子点数绝对决定</p>
        <p>1-5: 极差失败 | 6-10: 失败 | 11-15: 部分成功 | 16-19: 成功 | 20: 大成功</p>
      </div>
    `;
    choicesDiv.appendChild(customChoiceSection);

    // 焦点自动到输入框
    setTimeout(() => {
      document.getElementById('customChoiceInput').focus();
    }, 100);
  }

  // 如果需要掷骰子，显示提示
  if (data.needDice) {
    showDiceHint(data.diceReason, data.suggestedDice);
  }
}

function createChoiceButton(text, value) {
  const btn = document.createElement("button");
  btn.className = "choice-btn";
  btn.textContent = text;
  btn.onclick = () => onChoiceSelected(value);
  return btn;
}

// ========================
// 处理自定义选项键盘输入
// ========================
function handleCustomChoiceKeyPress(event) {
  if (event.key === 'Enter') {
    submitCustomChoice();
  }
}

// ========================
// 提交自定义选项
// ========================
function submitCustomChoice() {
  const input = document.getElementById('customChoiceInput');
  customChoiceText = input.value.trim();

  if (!customChoiceText) {
    alert('请输入自定义行动！');
    input.focus();
    return;
  }

  if (customChoiceText.length < 2) {
    alert('自定义行动太短了！');
    input.focus();
    return;
  }

  if (customChoiceText.length > 100) {
    alert('自定义行动太长了！请控制在100字以内');
    input.focus();
    return;
  }

  // 隐藏自定义输入界面
  document.querySelector('.custom-choice-section').style.display = 'none';

  // 显示掷骰子提示
  storyDiv.innerHTML += `\n\n🎲 你选择执行: "${customChoiceText}"`;
  storyDiv.innerHTML += '\n\n<span class="dice-required">现在掷骰子来决定这个行动的结果...</span>';
  storyDiv.scrollTop = storyDiv.scrollHeight;

  // 显示掷骰子按钮
  showCustomDiceRoller();
}

// ========================
// 显示自定义骰子投掷器
// ========================
function showCustomDiceRoller() {
  const diceSection = document.createElement('div');
  diceSection.className = 'custom-dice-section';
  diceSection.innerHTML = `
    <div class="dice-roller">
      <h4><i class="fas fa-dice-d20"></i> 掷骰子决定命运</h4>
      <p class="dice-instruction">骰子点数将绝对决定 "${customChoiceText}" 的结果</p>
      
      <div class="dice-buttons">
        <button onclick="rollCustomDice(20)" class="btn-dice-custom" title="标准冒险骰">
          🎲 D20
          <small>冒险挑战</small>
        </button>
        <button onclick="rollCustomDice(12)" class="btn-dice-custom" title="普通行动骰">
          🎲 D12
          <small>普通行动</small>
        </button>
        <button onclick="rollCustomDice(6)" class="btn-dice-custom" title="简单检定骰">
          🎲 D6
          <small>简单检定</small>
        </button>
      </div>
      
      <div class="dice-outcome-table">
        <table>
          <thead>
            <tr>
              <th>点数范围</th>
              <th>结果等级</th>
              <th>影响</th>
            </tr>
          </thead>
          <tbody>
            <tr class="critical-failure">
              <td>1-5</td>
              <td>极差失败</td>
              <td>事情向最坏方向发展</td>
            </tr>
            <tr class="failure">
              <td>6-10</td>
              <td>失败</td>
              <td>未达到预期效果</td>
            </tr>
            <tr class="partial-success">
              <td>11-15</td>
              <td>部分成功</td>
              <td>有代价的胜利</td>
            </tr>
            <tr class="success">
              <td>16-19</td>
              <td>成功</td>
              <td>达到预期效果</td>
            </tr>
            <tr class="critical-success">
              <td>20</td>
              <td>大成功</td>
              <td>超出预期的好结果</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  `;

  // 添加到选项区
  const choicesDiv = document.getElementById("choices");
  choicesDiv.innerHTML = '';
  choicesDiv.appendChild(diceSection);
}

// ========================
// 掷骰子处理自定义选项
// ========================
function rollCustomDice(sides) {
  const roll = Math.floor(Math.random() * sides) + 1;
  diceResult = roll;

  // 将非D20骰子映射到D20范围
  let mappedRoll;
  if (sides === 20) {
    mappedRoll = roll;
  } else if (sides === 12) {
    mappedRoll = Math.floor((roll / 12) * 20);
  } else if (sides === 6) {
    mappedRoll = Math.floor((roll / 6) * 20);
  }
  mappedRoll = Math.max(1, Math.min(20, mappedRoll));

  // 获取结果描述
  const outcome = getDiceOutcome(mappedRoll);

  // 显示结果
  showCustomDiceResult(mappedRoll, outcome, sides);
}

// ========================
// 获取骰子结果描述
// ========================
function getDiceOutcome(roll) {
  if (roll >= 1 && roll <= 5) {
    return {
      level: "criticalFailure",
      name: "极差失败",
      description: "事情向最坏的方向发展。你的行动不仅失败，还带来了严重的负面后果。",
      color: "#ff4444",
      icon: "💥"
    };
  } else if (roll >= 6 && roll <= 10) {
    return {
      level: "failure",
      name: "失败",
      description: "未能达到预期效果。你的行动没有成功，但也没有造成额外的损害。",
      color: "#ff8844",
      icon: "❌"
    };
  } else if (roll >= 11 && roll <= 15) {
    return {
      level: "partialSuccess",
      name: "部分成功",
      description: "有代价的胜利。你的行动取得了部分效果，但付出了相应的代价。",
      color: "#ffcc00",
      icon: "⚠️"
    };
  } else if (roll >= 16 && roll <= 19) {
    return {
      level: "success",
      name: "成功",
      description: "达到预期效果。你的行动顺利成功，实现了预期的目标。",
      color: "#44cc44",
      icon: "✅"
    };
  } else if (roll === 20) {
    return {
      level: "criticalSuccess",
      name: "大成功",
      description: "超出预期的好结果。你的行动取得了惊人的成功，带来了额外的收获。",
      color: "#00aa00",
      icon: "🎉"
    };
  }
}

// ========================
// 显示骰子结果
// ========================
function showCustomDiceResult(roll, outcome, sides) {
  // 应用属性修正
  const attributeBonus = calculateAttributeBonus(customChoiceText);
  const finalRoll = roll + attributeBonus;

  // 应用特长加成
  const talentBonus = calculateTalentBonus(customChoiceText);
  const finalOutcomeLevel = adjustOutcomeByTalent(outcome.level, talentBonus);

  const diceSection = document.querySelector('.custom-dice-section');
  diceSection.innerHTML = `
    <div class="dice-final-result">
      <div class="dice-header" style="background: ${outcome.color}">
        <h3>${outcome.icon} ${outcome.name}</h3>
        <div class="dice-roll-number">
          <span class="roll">D${sides}: ${diceResult}</span>
          <span class="mapped"> → D20: ${roll}</span>
          ${attributeBonus !== 0 ? `<span class="bonus"> +${attributeBonus}属性修正</span>` : ''}
          ${talentBonus ? `<span class="talent-bonus"> +特长加成</span>` : ''}
          <span class="final">最终: ${finalRoll}</span>
        </div>
      </div>
      
      <div class="outcome-description">
        <h4>行动: "${customChoiceText}"</h4>
        <p class="outcome-text">${outcome.description}</p>
        
        ${attributeBonus !== 0 ? `
          <div class="attribute-effect">
            <i class="fas fa-chart-line"></i>
            <strong>属性影响:</strong> 相关属性提供了${attributeBonus > 0 ? '+' : ''}${attributeBonus}的修正
          </div>
        ` : ''}
        
        ${talentBonus ? `
          <div class="talent-effect">
            <i class="fas fa-award"></i>
            <strong>特长加成:</strong> 相关特长改善了行动结果
          </div>
        ` : ''}
        
        <div class="consequences">
          <h5><i class="fas fa-exclamation-triangle"></i> 剧情后果:</h5>
          <p>${generateConsequences(finalOutcomeLevel, customChoiceText)}</p>
        </div>
      </div>
      
      <div class="dice-actions">
        <button onclick="proceedWithCustomChoice('${finalOutcomeLevel}', ${finalRoll})" class="btn-primary">
          <i class="fas fa-forward"></i> 继续剧情
        </button>
        <button onclick="rollCustomDice(${sides})" class="btn-secondary">
          <i class="fas fa-redo"></i> 重新掷骰
        </button>
      </div>
    </div>
  `;
}

// ========================
// 计算属性修正
// ========================
function calculateAttributeBonus(actionText) {
  let bonus = 0;

  // 根据行动文本判断相关属性
  const strengthKeywords = ['攻击', '力量', '推开', '举起', '破坏', '战斗', '打击'];
  const dexterityKeywords = ['敏捷', '闪避', '潜行', '偷窃', '平衡', '攀爬', '投掷'];
  const intelligenceKeywords = ['知识', '魔法', '研究', '分析', '解密', '记忆', '学习'];
  const charismaKeywords = ['说服', '魅惑', '谈判', '表演', '欺骗', '领导', '社交'];
  const perceptionKeywords = ['观察', '侦察', '察觉', '搜索', '注意', '发现', '聆听'];

  actionText = actionText.toLowerCase();

  // 检查关键词匹配
  if (strengthKeywords.some(keyword => actionText.includes(keyword))) {
    bonus += Math.floor((character.attributes.strength - 10) / 2);
  }
  if (dexterityKeywords.some(keyword => actionText.includes(keyword))) {
    bonus += Math.floor((character.attributes.dexterity - 10) / 2);
  }
  if (intelligenceKeywords.some(keyword => actionText.includes(keyword))) {
    bonus += Math.floor((character.attributes.intelligence - 10) / 2);
  }
  if (charismaKeywords.some(keyword => actionText.includes(keyword))) {
    bonus += Math.floor((character.attributes.charisma - 10) / 2);
  }
  if (perceptionKeywords.some(keyword => actionText.includes(keyword))) {
    bonus += Math.floor((character.attributes.perception - 10) / 2);
  }

  // 如果没匹配到任何关键词，使用综合修正
  if (bonus === 0) {
    const avgAttribute = Object.values(character.attributes).reduce((a, b) => a + b) / 6;
    bonus += Math.floor((avgAttribute - 10) / 3);
  }

  return Math.max(-3, Math.min(3, bonus)); // 限制在-3到+3之间
}

// ========================
// 计算特长加成
// ========================
function calculateTalentBonus(actionText) {
  const talentMap = {
    '剑术精通': ['攻击', '战斗', '剑', '武器', '斩杀'],
    '法术天赋': ['魔法', '法术', '咒语', '施法', '魔力'],
    '巧手': ['偷窃', '开锁', '机关', '拆卸', '制作'],
    '野兽亲和': ['动物', '野兽', '驯服', '骑乘', '沟通'],
    '草药学': ['草药', '治疗', '药剂', '植物', '采集'],
    '领袖气质': ['领导', '鼓舞', '指挥', '团队', '士气'],
    '鹰眼': ['观察', '侦察', '发现', '搜索', '瞄准'],
    '幸运星': ['赌注', '机会', '运气', '冒险', '尝试']
  };

  actionText = actionText.toLowerCase();

  for (const [talent, keywords] of Object.entries(talentMap)) {
    if (character.talents.includes(talent) &&
      keywords.some(keyword => actionText.includes(keyword))) {
      return true;
    }
  }

  return false;
}

// ========================
// 根据特长调整结果
// ========================
function adjustOutcomeByTalent(outcomeLevel, hasTalentBonus) {
  if (!hasTalentBonus) return outcomeLevel;

  const outcomeOrder = ['criticalFailure', 'failure', 'partialSuccess', 'success', 'criticalSuccess'];
  const currentIndex = outcomeOrder.indexOf(outcomeLevel);

  if (currentIndex < outcomeOrder.length - 1) {
    return outcomeOrder[currentIndex + 1]; // 提升一个等级
  }

  return outcomeLevel;
}

// ========================
// 生成剧情后果
// ========================
function generateConsequences(outcomeLevel, actionText) {
  const consequences = {
    criticalFailure: [
      `"${actionText}"的行动彻底失败，并引发了灾难性的后果。`,
      `你不仅没有完成目标，反而让情况变得更加糟糕。`,
      `这个糟糕的决定将给后续剧情带来持续的负面影响。`,
      `NPC对你的印象大幅下降，失去了重要的信任。`
    ],
    failure: [
      `"${actionText}"的行动未能成功，你需要寻找其他方法。`,
      `虽然没有造成额外损害，但宝贵的时间和机会已经失去。`,
      `这次失败让敌人获得了优势，局势变得更加不利。`,
      `你需要为这次失败付出相应的代价。`
    ],
    partialSuccess: [
      `"${actionText}"的行动取得了部分成功，但付出了相应的代价。`,
      `虽然达成了部分目标，但你也失去了一些重要的东西。`,
      `这个结果说不上好也说不上坏，后续发展取决于你的选择。`,
      `你获得了一些成果，但留下了新的问题和挑战。`
    ],
    success: [
      `"${actionText}"的行动顺利完成，达到了预期的目标。`,
      `你的决策和行动带来了积极的变化，剧情向着有利方向发展。`,
      `成功让你获得了新的机会和资源，为下一步行动打下基础。`,
      `NPC对你的表现印象深刻，关系得到了改善。`
    ],
    criticalSuccess: [
      `"${actionText}"的行动取得了惊人的成功！效果远超预期！`,
      `这个史诗级的成功将为你带来巨大的优势和奖励。`,
      `你的表现堪称传奇，所有人都为你的成就惊叹。`,
      `这次大成功将开启新的剧情线，带来意想不到的机会。`
    ]
  };

  const list = consequences[outcomeLevel];
  return list[Math.floor(Math.random() * list.length)];
}

// ========================
// 继续处理自定义选项
// ========================
async function proceedWithCustomChoice(outcomeLevel, finalRoll) {
  waiting = true;

  // 构建自定义选项的历史记录
  const customHistory = `${character.history.join("\n")}\n玩家自定义行动: "${customChoiceText}"\n骰子结果: ${finalRoll} (${outcomeLevel})`;

  // 显示处理中信息
  storyDiv.innerHTML += `\n\n<span class="processing">处理自定义行动结果中...</span>`;
  storyDiv.scrollTop = storyDiv.scrollHeight;

  try {
    const response = await fetch("http://localhost:3000/api/rpg", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        history: customHistory,
        dice: finalRoll,
        isCustomChoice: true,
        customAction: customChoiceText,
        outcomeLevel: outcomeLevel
      })
    });

    const data = await response.json();

    // 将 AI 剧情写入历史
    character.history.push(`玩家自定义行动: "${customChoiceText}" (骰子: ${finalRoll})`);
    character.history.push(`主持人: ${data.story}\n`);
    character.currentScene = data.story;

    // 渲染剧情和选项
    renderAIResponse(data);

    // 检查随机事件
    await checkEvents();

    // 重置自定义选项状态
    customChoiceText = "";
    diceResult = null;

  } catch (err) {
    console.error("请求失败:", err);
    //storyDiv.innerHTML += "\n\n❌ 与 AI 主持人失去联系，请刷新页面重试。";
  } finally {
    waiting = false;
  }
}

// ========================
// UI 辅助函数
// ========================
function disableChoices() {
  choicesDiv.querySelectorAll(".choice-btn").forEach(btn => {
    btn.disabled = true;
    btn.style.opacity = "0.5";
  });
}

function showDiceHint(reason = "未知检定", diceType = "D20") {
  diceResultSpan.innerHTML = `
    <div class="dice-hint">
      <i class="fas fa-exclamation-circle"></i>
      <strong>需要掷骰子:</strong> ${reason}
      <br>
      <small>建议使用 ${diceType}</small>
    </div>
  `;
}

// ========================
// 角色卡弹窗
// ========================
function showCharacterSheet() {
  const sheetContent = `
    <h3>${character.name}</h3>
    <p><strong>世界观：</strong>${character.world}</p>
    <p><strong>背景：</strong>${character.background}</p>
    <p><strong>年龄：</strong>${character.age}</p>
    <p><strong>性别：</strong>${character.gender}</p>
    
    <h4>属性</h4>
    <div class="sheet-stats">
      <div>力量：${character.attributes.strength}</div>
      <div>敏捷：${character.attributes.dexterity}</div>
      <div>智力：${character.attributes.intelligence}</div>
      <div>魅力：${character.attributes.charisma}</div>
      <div>感知：${character.attributes.perception}</div>
      <div>体质：${character.attributes.constitution}</div>
    </div>
    
    <h4>特长</h4>
    <div>${character.talents.length > 0 ? character.talents.join(", ") : "无"}</div>
    
    <h4>物品栏</h4>
    <div>${character.inventory.length > 0 ? character.inventory.join(", ") : "空"}</div>
    
    <h4>游戏历史</h4>
    <div class="history-box">${character.history.slice(-10).join("<br><br>")}</div>
  `;

  document.getElementById("characterSheetContent").innerHTML = sheetContent;
  document.getElementById("characterSheet").style.display = "flex";
}

function closeCharacterSheet() {
  document.getElementById("characterSheet").style.display = "none";
}

// ========================
// 游戏保存功能
// ========================
function saveGame() {
  const saveData = {
    character: character,
    timestamp: new Date().toISOString()
  };

  localStorage.setItem('webrpg_save', JSON.stringify(saveData));
  alert("游戏已保存！");
}

function loadGame() {
  const saveData = localStorage.getItem('webrpg_save');
  if (saveData) {
    if (confirm("发现保存的游戏，是否加载？")) {
      const data = JSON.parse(saveData);
      character = data.character;
      updateUI();

      // 显示游戏界面
      document.getElementById("startScreen").style.display = "none";
      document.getElementById("game").style.display = "block";

      // 继续游戏
      storyDiv.textContent = character.currentScene || "加载游戏中...";
    }
  }
}

// ========================
// 初始化
// ========================
window.onload = function () {
  // 尝试加载保存的游戏
  loadGame();

  // 初始化点数显示
  updatePointsDisplay();

  // 初始化特长计数
  updateTalentsCount();
};
