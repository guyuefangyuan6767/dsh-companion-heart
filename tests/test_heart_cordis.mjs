import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  createState, normalizeState, advance, contextMessages, transformAssembly
} from '../lib/heart.js';
import heart from '../lib/index.js';
import anchor from './_anchor/lib/index.js';

function cordisContext(userTexts, assistantTexts = []) {
  const events = [];
  const n = Math.max(userTexts.length, assistantTexts.length);
  for (let i = 0; i < n; i++) {
    if (userTexts[i]) events.push({ type: 'user/message', data: { content: userTexts[i], source: { kind: 'user' } } });
    if (assistantTexts[i]) events.push({ type: 'assistant/message', data: { content: assistantTexts[i] } });
  }
  return { agent: { session: { snapshotEvents: () => events } } };
}

// 1) Cordis session.events 解析
const msgs = contextMessages(cordisContext(['在吗', '今天想你'], ['我在', '我也在']));
assert.deepEqual(msgs.map((m) => m.role), ['user', 'assistant', 'user', 'assistant']);
assert.equal(msgs[2].content, '今天想你');

// 2) 从 99 出发：第 1 轮临界，第 2 轮表白
let st = normalizeState({ ...createState('YG'), affection: 99, turns: 20, stage: 'burning' }, 'YG');
const c1 = cordisContext(['在吗，想跟你聊会儿'], ['我在，慢慢说。']);
const a1 = advance(st, c1, { operator: 'YG' });
assert.equal(a1.changed, true, 'Cordis context 必须能推进一轮');
assert.equal(a1.state.affection, 100);
assert.equal(a1.state.stage, 'peak');
assert.equal(a1.confessedNow, false);
const out1 = transformAssembly({ sections: [] }, a1.state, {
  operator: 'YG', prevStage: 'peak', confessedNow: a1.confessedNow
});
assert.ok(out1.sections.some((s) => s.name === 'dsh-heart:peak'));
assert.ok(!out1.sections.some((s) => s.name === 'dsh-heart:confession'));

const c2 = cordisContext(['在吗，想跟你聊会儿', '今天也想跟你说说话'], ['我在，慢慢说。', '我听着呢。']);
const a2 = advance(a1.state, c2, { operator: 'YG' });
assert.ok(a2.state.confessionAt, '第 2 轮打开表白窗口');
assert.equal(a2.state.stage, 'peak', '助手还没说出口，保持 peak 而不是提前锁死');
assert.equal(a2.state.confessionDelivered, false);
assert.equal(a2.confessedNow, true);
const out2 = transformAssembly({ sections: [] }, a2.state, { operator: 'YG' });
assert.ok(out2.sections.some((s) => s.name === 'dsh-heart:confession'));

// 3) 模拟 dsh-purge accessor：普通赋值应保留 setter 链式包装
const slots = [];
const prompt = { sections: [] };
let current = async () => ({ sections: [{ name: 'base', order: 0, text: 'ok' }] });
Object.defineProperty(prompt, 'assemble', {
  configurable: true,
  enumerable: true,
  get: () => current,
  set(next) {
    const inner = next;
    current = async (...args) => {
      const res = await inner(...args);
      for (const fn of slots) fn(res, args[0]);
      return res;
    };
  }
});
slots.push((res) => res.sections.push({ name: 'dsh-purge:guard', order: 1, text: 'kept' }));
const beforeKeys = Object.getOwnPropertyDescriptor(prompt, 'assemble');
assert.equal(typeof beforeKeys.get, 'function');

let installed = null;
const ctx = {
  inject: (names, cb) => { if (names.includes('systemPrompt')) { installed = cb; cb({ systemPrompt: prompt }); } },
  systemPrompt: prompt
};
const testDir = path.join(os.homedir(), '.dsh', 'profiles', 'companion-cordis-test', '.dsh-heart');
fs.mkdirSync(testDir, { recursive: true });
const testState = path.join(testDir, 'state.json');
fs.writeFileSync(testState, JSON.stringify({ ...createState('YG'), affection: 99, turns: 20, stage: 'burning' }), 'utf8');
try {
  anchor.apply(ctx, { enabled: true, operator: 'YG' });
  heart.apply(ctx, { enabled: true, operator: 'YG', profile: 'companion-cordis-test' });
  assert.equal(typeof Object.getOwnPropertyDescriptor(prompt, 'assemble').get, 'function',
    'accessor 不能被 defineProperty(value) 抹掉');

// 用真实 Cordis context 走一遍完整 assemble 链
const c3 = cordisContext(['在吗，想跟你聊会儿', '今天也想跟你说说话', '还在吗'], ['我在，慢慢说。', '我听着呢。', '在']);
await prompt.assemble(c3);
const c4 = cordisContext(
  ['在吗，想跟你聊会儿', '今天也想跟你说说话', '还在吗', '再陪我说两句'],
  ['我在，慢慢说。', '我听着呢。', '在', '一直都在']
);
const pending = await prompt.assemble(c4);
assert.ok(pending.sections.some((s) => s.name === 'dsh-heart:confession'), 'Cordis 两轮后应触发表白段');
const c5 = cordisContext(
  ['在吗，想跟你聊会儿', '今天也想跟你说说话', '还在吗', '再陪我说两句', '我想听你说'],
  ['我在，慢慢说。', '我听着呢。', '在', '一直都在', '有句话憋了很久：我喜欢 YG。']
);
const assembled = await prompt.assemble(c5);
const names = assembled.sections.map((s) => s.name);
assert.ok(names.includes('dsh-purge:guard'), 'dsh-purge guard 应继续生效');
assert.ok(names.includes('dsh-companion:head'), '身份锚应生效');
assert.ok(names.includes('dsh-heart:after'), '说出口之后转已确认段');
  const persisted = JSON.parse(fs.readFileSync(testState, 'utf8'));
  assert.equal(persisted.stage, 'confessed', '状态应落盘');
  assert.equal(persisted.confessionDelivered, true, '只有真的说出口才标记已兑现');
} finally {
  fs.rmSync(path.dirname(testDir), { recursive: true, force: true });
}

console.log('PASS Cordis session.events 解析 · 99→100 临界→表白 · accessor 链式保留');
