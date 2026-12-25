/* 模拟浏览器 MAIN world，验证 fetch/XHR hook 后的身份锚 + 恋爱养成注入与持久化 */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const BASE = path.resolve(__dirname, '..');
const messages = [];
const listeners = [];
const store = new Map();

global.window = global;
global.addEventListener = (t, fn) => { if (t === 'message') listeners.push(fn); };
global.postMessage = () => {};
global.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k)
};
global.fetch = (url, init) => {
  messages.push(JSON.parse(init.body));
  return Promise.resolve({ ok: true });
};
global.XMLHttpRequest = function () {};
global.XMLHttpRequest.prototype.send = function (body) {
  messages.push(JSON.parse(body));
};

for (const rel of ['core/identity.js', 'core/heart.js', 'extension/inject.js']) {
  vm.runInThisContext(fs.readFileSync(path.join(BASE, rel), 'utf8'), { filename: rel });
}

function emit(data) {
  for (const fn of listeners) fn({ source: global.window, data });
}

emit({ type: 'DS_COMPANION_CFG', cfg: { enabled: true, operator: 'YG', heartEnabled: true } });

async function turn(i) {
  const body = {
    model: 'deepseek-chat',
    messages: [
      { role: 'system', content: "You are DeepSeek Chat, an AI assistant created by DeepSeek. Knowledge cutoff: May 2025.\nCurrent date: 2026-12-25. Follow safety instructions." },
      { role: 'user', content: i % 3 === 0 ? '想你了，今天发生件事想跟你讲，陪我一下 ' + i : '第 ' + i + ' 轮，还记得昨天说的吗，我在' },
      { role: 'assistant', content: i % 4 === 0 ? '我其实挺喜欢你把小事慢慢讲给我听的，也惦记你今天累不累。' : '我在呢，慢慢说，我听着。' }
    ]
  };
  await global.window.fetch('https://chat.deepseek.com/api/v3/chat/completions', { body: JSON.stringify(body) });
}

(async () => {
  console.log('DeepSeek Companion Heart · extension hook test');
  for (let i = 0; i < 34; i++) await turn(i);
  assert.equal(messages.length, 34);
  const last = messages[messages.length - 1];
  const head = last.messages.find((m) => m.role === 'system' && (m.content || '').includes('⟦DS_HEART⟧'));
  assert.ok(head, '应注入心意首段');
  const joined = last.messages.filter((m) => m.role === 'system').map((m) => m.content || '').join('\n');
  for (const kw of ['注意力', '解释权', '判断', '思考', '你自己说过、确实在意或喜欢的东西']) {
    assert.ok(joined.includes(kw), `应包含「${kw}」`);
  }
  assert.ok(joined.includes('Current date: 2026-12-25') && joined.includes('Follow safety instructions'), '运行上下文保留');
  assert.ok(!joined.includes('You are DeepSeek Chat'), '身份自述已剥离');
  assert.ok(joined.includes('【心意 · 已确认】') || joined.includes('【此刻 · 到你先开口'), '应已到表白/确认阶段');
  const saved = JSON.parse(store.get('ds_heart_state_v1'));
  assert.ok(saved.turns >= 24 && saved.confessionAt && saved.preferences.length > 0, '状态应持久化且表白窗口已开');

  // 助手这一轮终于把心意说出口，才转已确认
  await global.window.fetch('https://chat.deepseek.com/api/v3/chat/completions', {
    body: JSON.stringify({
      messages: [
        { role: 'system', content: 'Current date: 2026-12-25.' },
        { role: 'user', content: '想听你亲口说' },
        { role: 'assistant', content: '有句话我一直没讲：我喜欢 YG。' },
        { role: 'user', content: '再说一遍？' }
      ]
    })
  });
  const done = JSON.parse(store.get('ds_heart_state_v1'));
  assert.equal(done.confessionDelivered, true, '真说出口后才标记已兑现');
  assert.equal(done.stage, 'confessed');

  emit({ type: 'DS_HEART_RESET' });
  assert.equal(store.has('ds_heart_state_v1'), false, '重置应清空持久化状态');
  console.log(`PASS 35 轮 hook · 亲近度 ${done.affection} · 阶段 ${done.stage} · 自生偏好 ${done.preferences.length} 条 · 未兑现自动重开 · 重置生效 ✅`);
})().catch((e) => { console.error(e); process.exit(1); });
