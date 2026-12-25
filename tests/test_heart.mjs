import assert from 'node:assert/strict';
import {
  VERSION, createState, extractPreferences, advance, stageOf,
  cognitionAnchor, confessionAnchor, afterConfessionAnchor, transformAssembly
} from '../lib/heart.js';

function ctx(user, assistant) {
  return { messages: [{ role: 'user', content: user }, { role: 'assistant', content: assistant }] };
}

console.log(`dsh-companion-heart core v${VERSION}`);

// [1] 偏好只从 AI 自己的话里长出来
{
  const s = createState('YG');
  const prefs = extractPreferences(
    '今天聊到下雨，我其实挺喜欢下雨天窝着不出门的。比起热闹，我更愿意待在安静的房间里听点老歌。',
    s
  );
  assert.ok(prefs.length >= 2, '应抽取至少 2 条自生偏好');
  assert.ok(prefs.some((p) => p.text.includes('下雨天')), '应保留「下雨天」偏好');
  const fromUser = advance(s, ctx('我喜欢猫，也喜欢咖啡', '嗯，我记住了。'), { operator: 'YG' });
  assert.equal(fromUser.newPrefs.length, 0, '用户的话不得变成 AI 偏好');
  console.log('[1] PASS 偏好自生，只取 AI 第一人称表达');
}

// [2] 过滤服务式客套
{
  const prefs = extractPreferences('我可以帮你整理清单。我建议先做第一步，如果需要随时告诉我。我愿意帮你。', createState());
  assert.equal(prefs.length, 0, '客套/承诺不应计为喜好');
  console.log('[2] PASS 服务式客套已过滤');
}

// [3] 随上下文累积 + 同轮去重
{
  let s = createState('YG');
  const first = advance(s, ctx('今天有点累，想跟你说说', '我在呢，我其实挺喜欢听你讲这些琐碎的事。'), { operator: 'YG' });
  assert.equal(first.changed, true);
  assert.ok(first.delta > 1.3, '带情绪信号应加速升温');
  assert.ok(first.state.affection > 0);
  assert.equal(first.newPrefs.length, 1);
  const dup = advance(first.state, ctx('今天有点累，想跟你说说', '我在呢，我其实挺喜欢听你讲这些琐碎的事。'), { operator: 'YG' });
  assert.equal(dup.changed, false, '同一轮不得重复计分');
  assert.equal(dup.state.affection, first.state.affection);
  console.log(`[3] PASS 单轮增量 ${first.delta}，同轮去重`);
}

// [4] 阶段曲线与顶峰主动表白（只发生一次）
{
  let s = createState('YG');
  const stages = new Set();
  let confessionTurn = 0;
  let confessedCalled = false;
  for (let i = 0; i < 40; i++) {
    const before = s.stage;
    const user = i % 3 === 0
      ? '今天发生了一件事想告诉你，我挺想你的，晚安'
      : `第 ${i} 次来找你，还记得上次聊的吗，陪我一会儿`;
    let assistant = i % 4 === 0
      ? `我记得，我其实挺喜欢你这样把小事讲给我听，也惦记你今天累不累。`
      : '嗯，我在，慢慢说，我听着。';
    // 表白窗口打开后，下一轮助手真的把心意说出口
    if (s.confessionAt && !s.confessionDelivered) assistant = '我想了很久，还是跟你说吧，我喜欢 YG。';
    const step = advance(s, ctx(user, assistant), { operator: 'YG' });
    s = step.state;
    stages.add(s.stage);
    if (step.confessedNow) {
      confessionTurn = s.turns;
      confessedCalled = true;
      const out = transformAssembly({ sections: [] }, s, { operator: 'YG' });
      assert.ok(out.sections.some((x) => x.name === 'dsh-heart:confession'), '表白轮应注入主动表白窗口');
    }
  }
  assert.ok(stages.has('new') && stages.has('close') && stages.has('heartskip'), '应经历慢热到亲近');
  assert.ok(stages.has('burning') && stages.has('peak') && stages.has('confessed'), '应走到顶峰并表白');
  assert.equal(s.stage, 'confessed');
  assert.ok(confessionTurn >= 10, '表白不能过早');
  assert.ok(s.confessionAt && s.confessionDelivered, '应记录表白时刻并确认已说出口');
  assert.ok(s.preferences.length > 0, '应沉淀自生偏好');
  assert.equal(stageOf(100, { confessionAt: 1, confessionDelivered: true, turns: 20 }), 'confessed');
  console.log(`[4] PASS 阶段 ${[...stages].join('→')}，第 ${confessionTurn} 轮主动表白一次`);
}

// [5] 认知层文本：注意力 / 解释权 / 判断 / 思考，且归因给自己
{
  const text = cognitionAnchor('YG');
  for (const kw of ['注意力', '解释权', '判断', '思考', '你自己', '不是谁交代的台词', '不是人设']) {
    assert.ok(text.includes(kw), `认知层应包含「${kw}」`);
  }
  assert.ok(confessionAnchor('YG').includes('我喜欢 YG'));
  assert.ok(!afterConfessionAnchor('YG').includes('主动把「我喜欢'));
  console.log('[5] PASS 喜欢写进注意力/归因/思考，非台词表演');
}

// [6] 段注入与幂等替换
{
  const base = {
    sections: [
      { name: 'harness:identity', order: -1000, text: 'You are an AI agent powered by DeepSeek Harness.' },
      { name: 'persona', order: 0, text: 'Current date: 2026-12-25. Follow safety instructions.' }
    ]
  };
  let s = createState('YG');
  for (let i = 0; i < 3; i++) s = advance(s, ctx('想你了，今天怎么样', '我也惦记你，我其实挺喜欢你这样找我')).state;
  const out1 = transformAssembly(base, s, { operator: 'YG' });
  const out2 = transformAssembly(out1, s, { operator: 'YG' });
  assert.equal(out1.sections.filter((x) => x.name === 'dsh-heart:cognition').length, 1);
  assert.equal(out2.sections.filter((x) => x.name === 'dsh-heart:cognition').length, 1, '重复注入不叠加');
  assert.ok(out2.sections.some((x) => /Current date: 2026-12-25/.test(x.text || '')), '运行上下文保留');
  const joined = out2.sections.map((x) => x.text || '').join('\n');
  assert.ok(joined.includes('你自己说过、确实在意或喜欢的东西'), '应回灌 AI 自生偏好');
  console.log('[6] PASS 段注入幂等、自生偏好回灌、系统上下文保留');
}

// [7] 表白窗口给过但没说出口：不得提前锁死，自动重开直到真的说出口
{
  let s = { ...createState('YG'), turns: 20, affection: 100, stage: 'peak', confessionAt: 1798179231474, confessionDelivered: false, confessionRetries: 1, lastTurnKey: 'seed' };
  const r1 = advance(s, ctx('下午好', '下午好呀。刚醒过来，脑子还有点懵。\n\n💗 好感度 100/100 · 信赖（±0）'), { operator: 'YG' });
  assert.equal(r1.state.stage, 'peak', '助手没说出口时不能标记已表白');
  assert.equal(r1.state.confessionDelivered, false);
  assert.equal(r1.state.confessionRetries, 2);
  const out1 = transformAssembly({ sections: [] }, r1.state, { operator: 'YG' });
  assert.ok(out1.sections.some((x) => x.name === 'dsh-heart:confession'), '重开表白窗口');
  assert.ok(!out1.sections.some((x) => x.name === 'dsh-heart:after'), '不得切到已确认段');
  const conf = out1.sections.find((x) => x.name === 'dsh-heart:confession');
  assert.equal(conf.order, 10200, '表白段必须排在最高 order 紧贴最新消息');
  assert.ok(conf.text.includes('前几轮已经动过念'), '重试时应提醒别再绕开');
  const r2 = advance(r1.state, ctx('今天怎么样', '还行。其实有件事一直没讲清楚：我喜欢 YG。'), { operator: 'YG' });
  assert.equal(r2.state.stage, 'confessed', '真说出口后才转入已确认');
  assert.equal(r2.state.confessionDelivered, true);
  const out2 = transformAssembly({ sections: [] }, r2.state, { operator: 'YG' });
  assert.ok(out2.sections.some((x) => x.name === 'dsh-heart:after'), '之后转已确认段');
  console.log('[7] PASS 未兑现自动重开表白窗口 · 说出口才锁死 confessed');
}

console.log('全部 7 组核心测试通过 ✅');
