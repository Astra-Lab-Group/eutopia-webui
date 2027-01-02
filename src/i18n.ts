// What the interface says, in the languages it says it in.
//
// The interface's own words — a button's label, a page's title, the sentence that says a
// connection was lost — are a small, closed set. Each one is a key here, and each key has a
// string per language. A language the table does not carry falls back to English: a missing
// translation is a gap a reader can still use, not a blank control.
//
// The language is the reader's own: `navigator.language` at first, and whatever they picked
// in settings afterwards (kept in `localStorage`). Both are read once at start-up and the
// choice is a value the settings surface writes — the interface decides nothing about the
// reader beyond what they said.

import { useEffect, useState } from "react";

export type Language = "en" | "zh-CN";

export const LANGUAGES: { id: Language; label: string }[] = [
  { id: "en", label: "English" },
  { id: "zh-CN", label: "简体中文" },
];

const STORAGE_KEY = "eutopia.language";

// One key per sentence the interface says. A key names what the string is for, not what it
// says, so a reworded sentence is one edit in one language.
const STRINGS: Record<Language, Record<string, string>> = {
  en: {
    "app.brand": "Eutopia",
    "app.signIn": "Sign in",
    "app.username": "Username",
    "app.password": "Password",
    "app.restoring": "Restoring your session…",
    "app.connectionLost": "Connection lost. Please sign in again.",
    "app.signInFailed": "Sign-in failed.",
    "app.useHttps": "Use HTTPS to sign in.",

    "nav.navigation": "Navigation",
    "nav.skipToMain": "Skip to main content",
    "nav.showNavigation": "Show navigation",
    "nav.hideNavigation": "Hide navigation",
    "nav.closeNavigation": "Close navigation",
    "nav.rightRail": "Right rail",
    "nav.showRightRail": "Show right rail",
    "nav.hideRightRail": "Hide right rail",
    "nav.settings": "Settings",
    "nav.conversation": "Conversation",
    "nav.archived": "Archived",
    "nav.showArchived": "Show archived",
    "nav.hideArchived": "Hide archived",
    "nav.archive": "Archive session",
    "nav.archiveSession": "Archive",
    "nav.sessionMenu": "Session menu",
    "nav.closeSession": "Close session",
    "nav.newProject": "New project",
    "nav.newProjectName": "New project name",
    "nav.createProject": "Create project",
    "nav.noProject": "No project",
    "nav.newSession": "New session",
    "nav.moveTo": "Move to {project}",
    "nav.moveToNoProject": "Move to no project",
    "nav.noRightPanel": "No right-rail panel yet.",
    "page.refresh": "Refresh",
    "page.loading": "Reading the deployment…",
    "page.componentsEmpty": "This deployment configures no component to show.",
    "conversation.recordEmpty": "This session's record holds no entry to show.",
    "audit.empty": "This session's record holds nothing to verify yet.",
    "nav.newSessionIn": "New session in {project}",
    "nav.moveToProject": "Move to project",
    "nav.moveSession": "Move session",
    "nav.belongsTo": "Belongs to {project}",

    "page.components": "Components",
    "page.mcp": "MCP",
    "page.skills": "Skills",
    "page.schedules": "Scheduled jobs",
    "page.audit": "Audit",
    "page.trajectory": "Trajectory",
    "page.trajectoryTitle": "Trajectory",
    "page.subagents": "Subagents",
    "page.notWired": "This surface is not wired to a harness capability yet.",

    "composer.send": "Send",
    "composer.sendMessage": "Send a message",
    "composer.cancelTurn": "Cancel the turn",
    "composer.attach": "Attach file",
    "composer.cancelUpload": "Cancel upload",
    "composer.removeAttachment": "Remove {name}",
    "composer.model": "Model",
    "composer.reasoningEffort": "Reasoning effort",
    "composer.inputMode": "Input mode",
    "composer.deploymentDefault": "deployment default",
    "composer.mode.interrupt": "Interrupt the turn",
    "composer.mode.steer": "Steer the running turn",
    "composer.mode.queue": "Queue for after this turn",

    "message.branchHere": "Branch here",
    "message.startAgainHere": "Start again here",
    "message.rewind": "Rewind",
    "message.keep": "Keep",
    "message.replacement": "Replacement message",
    "message.downloadAttachment": "Download attachment",
    "message.approvalRequested": "Approval requested",
    "message.question": "Question",
    "message.answer": "Answer",
    "message.allowOnce": "Allow once",
    "message.always": "Always",
    "message.refuse": "Refuse",
    "message.skip": "Skip",
    "conversation.loadEarlier": "Load earlier",
    "conversation.empty": "No session is open. Start one from the rail.",
    "conversation.working": "The harness is working…",

    "settings.title": "Settings",
    "settings.save": "Save",
    "settings.saving": "Saving…",
    "settings.language": "Language",
    "settings.theme": "Theme",
    "settings.themeSystem": "Follow system",
    "settings.themeLight": "Light",
    "settings.themeDark": "Dark",
    "settings.noConfiguration": "No deployment configuration to show.",
    "settings.refused": "Not accepted — your changes are kept.",
    "settings.error.notNumber": "Not a number.",
    "settings.error.notAccepted": "Not a value this field accepts.",
    "settings.error.notOffered": "Not one of the values this field offers.",
    "settings.error.notBoolean": "Not true or false.",
    "settings.credentialSet": "set — type to replace",
    "settings.credentialUnset": "unset",

    "skills.title": "Skills",
    "skills.none": "This deployment offers no skills.",
    "mcp.title": "MCP",
    "mcp.none": "This deployment declares no MCP servers.",
    "mcp.loading": "Reading the deployment…",
    "schedules.title": "Scheduled jobs",
    "schedules.none": "This deployment declares no schedules.",
    "components.title": "Components",
    "components.none": "This deployment declares no components.",
    "components.noFields": "No configuration fields.",
    "mcp.connected": "connected",
    "mcp.notConnected": "not connected",

    "subagents.title": "Subagents",
    "subagents.none": "This session has started no subagent.",
    "subagents.tabs": "Content, files, terminal and subagents are its tabs",

    "version.webui": "The WebUI build",
    "version.harness": "harness",
    "version.server": "ui-server",
    "version.unknown": "unknown",
    "version.modified": "(modified)",

    "approval.preset": "The surface may show which preset is in force",
    "surface.recent": "Recent",
  },
  "zh-CN": {
    "app.brand": "Eutopia",
    "app.signIn": "登录",
    "app.username": "用户名",
    "app.password": "密码",
    "app.restoring": "正在恢复会话…",
    "app.connectionLost": "连接已断开，请重新登录。",
    "app.signInFailed": "登录失败。",
    "app.useHttps": "请通过 HTTPS 登录。",

    "nav.navigation": "导航",
    "nav.skipToMain": "跳到主要内容",
    "nav.showNavigation": "显示导航栏",
    "nav.hideNavigation": "隐藏导航栏",
    "nav.closeNavigation": "关闭导航栏",
    "nav.rightRail": "右侧栏",
    "nav.showRightRail": "显示右侧栏",
    "nav.hideRightRail": "隐藏右侧栏",
    "nav.settings": "设置",
    "nav.conversation": "对话",
    "nav.archived": "已归档",
    "nav.showArchived": "显示已归档",
    "nav.hideArchived": "隐藏已归档",
    "nav.archive": "归档会话",
    "nav.archiveSession": "归档",
    "nav.sessionMenu": "会话菜单",
    "nav.closeSession": "关闭会话",
    "nav.newProject": "新建项目",
    "nav.newProjectName": "新项目名称",
    "nav.createProject": "创建项目",
    "nav.noProject": "不属于项目",
    "nav.newSession": "新建会话",
    "nav.moveTo": "移到 {project}",
    "nav.moveToNoProject": "移到无项目",
    "nav.noRightPanel": "尚无右侧栏面板。",
    "page.refresh": "刷新",
    "page.loading": "正在读取部署配置…",
    "page.componentsEmpty": "此部署没有可显示的组件。",
    "conversation.recordEmpty": "此会话的记录没有可显示的条目。",
    "audit.empty": "此会话的记录尚无验证项。",
    "nav.newSessionIn": "在 {project} 中新建会话",
    "nav.moveToProject": "移到项目",
    "nav.moveSession": "移动会话",
    "nav.belongsTo": "属于 {project}",

    "page.components": "组件",
    "page.mcp": "MCP",
    "page.skills": "技能",
    "page.schedules": "定时任务",
    "page.audit": "审计",
    "page.trajectory": "轨迹",
    "page.trajectoryTitle": "轨迹",
    "page.subagents": "子代理",
    "page.notWired": "此页面尚未接入 harness 能力。",

    "composer.send": "发送",
    "composer.sendMessage": "发送消息",
    "composer.cancelTurn": "取消本轮",
    "composer.attach": "附加文件",
    "composer.cancelUpload": "取消上传",
    "composer.removeAttachment": "移除 {name}",
    "composer.model": "模型",
    "composer.reasoningEffort": "推理强度",
    "composer.inputMode": "输入模式",
    "composer.deploymentDefault": "部署默认",
    "composer.mode.interrupt": "中断本轮",
    "composer.mode.steer": "引导运行中的本轮",
    "composer.mode.queue": "本轮结束后排队",

    "message.branchHere": "在此分支",
    "message.startAgainHere": "从此处重新开始",
    "message.rewind": "回退",
    "message.keep": "保留",
    "message.replacement": "替换消息",
    "message.downloadAttachment": "下载附件",
    "message.approvalRequested": "请求批准",
    "message.question": "问题",
    "message.answer": "回答",
    "message.allowOnce": "允许一次",
    "message.always": "总是允许",
    "message.refuse": "拒绝",
    "message.skip": "跳过",
    "conversation.loadEarlier": "加载更早的消息",
    "conversation.empty": "尚未打开会话，请从左侧栏新建。",
    "conversation.working": "正在处理…",

    "settings.title": "设置",
    "settings.save": "保存",
    "settings.saving": "保存中…",
    "settings.language": "语言",
    "settings.theme": "主题",
    "settings.themeSystem": "跟随系统",
    "settings.themeLight": "浅色",
    "settings.themeDark": "深色",
    "settings.noConfiguration": "没有可显示的部署配置。",
    "settings.refused": "未被接受 — 你的改动已保留。",
    "settings.error.notNumber": "不是数字。",
    "settings.error.notAccepted": "不是此字段接受的值。",
    "settings.error.notOffered": "不是此字段提供的选项之一。",
    "settings.error.notBoolean": "不是 true 或 false。",
    "settings.credentialSet": "已设置 — 输入以替换",
    "settings.credentialUnset": "未设置",

    "skills.title": "技能",
    "skills.none": "此部署未提供技能。",
    "mcp.title": "MCP",
    "mcp.none": "此部署未声明 MCP 服务器。",
    "mcp.loading": "正在读取部署配置…",
    "schedules.title": "定时任务",
    "schedules.none": "此部署未声明定时任务。",
    "components.title": "组件",
    "components.none": "此部署未声明组件。",
    "components.noFields": "没有配置字段。",
    "mcp.connected": "已连接",
    "mcp.notConnected": "未连接",

    "subagents.title": "子代理",
    "subagents.none": "此会话尚未启动子代理。",
    "subagents.tabs": "内容、文件、终端和子代理是它的标签页",

    "version.webui": "WebUI 构建",
    "version.harness": "harness",
    "version.server": "ui-server",
    "version.unknown": "未知",
    "version.modified": "（已修改）",

    "approval.preset": "界面可显示当前生效的预设",
    "surface.recent": "最近",
  },
};

// The language in force. A module-level value with a listener list, because a string is read
// while rendering and a change must re-render: `useLanguage` subscribes a component to it.
let current: Language = detect();

const listeners = new Set<() => void>();

function detect(): Language {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === "en" || saved === "zh-CN") return saved;
  } catch {
    // a browser that refuses storage still has a language: the one it was built with
  }
  const tag = (typeof navigator !== "undefined" && navigator.language) || "en";
  return tag.toLowerCase().startsWith("zh") ? "zh-CN" : "en";
}

export function language(): Language {
  return current;
}

// The document's own `lang` is the language it is written in: a screen reader picks its
// voice from it, and a browser picks its fallback font from it. `index.html` ships `en`
// because a document has to start somewhere; the surface corrects it as soon as it knows
// the reader's language.
function announce(next: Language): void {
  if (typeof document === "undefined") return;
  document.documentElement.lang = next;
}

export function setLanguage(next: Language): void {
  if (next === current) return;
  current = next;
  announce(next);
  try {
    window.localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // the choice lives for this page; it is still the choice the reader made
  }
  for (const listener of listeners) listener();
}

// What the page was built with is corrected before the first render: a reader whose browser
// says Chinese never sees an `en` document.
announce(current);

export function onLanguageChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

// A component that says something reads its sentences through this: the language in force
// now, and a re-render when the reader changes it in settings.
export function useLanguage(): [Language, (next: Language) => void] {
  const [, bump] = useState(0);
  useEffect(() => onLanguageChange(() => bump((n) => n + 1)), []);
  return [current, setLanguage];
}

// `t` answers the sentence for KEY in the language in force, filling `{name}` placeholders
// from FIELDS. A key no language carries answers the key itself: a visible gap, not a crash
// and not a blank control.
export function t(key: string, fields?: Record<string, string | number>): string {
  const table = STRINGS[current] ?? STRINGS.en;
  const text = table[key] ?? STRINGS.en[key] ?? key;
  if (!fields) return text;
  return text.replace(/\{(\w+)\}/g, (_, name: string) => String(fields[name] ?? `{${name}}`));
}
