// js/config.js — откуда берётся статус сервера и как часто он проверяется.
export const OWNER = "unxzst404";
export const REPO = "chatterz";
export const FILE = "chat-status.json";
export const BRANCH = "main";

export const API_URL = `https://api.github.com/repos/${OWNER}/${REPO}/contents/${FILE}?ref=${BRANCH}`;
export const RAW_URL = `https://raw.githubusercontent.com/${OWNER}/${REPO}/${BRANCH}/${FILE}`;

export const ACTIVE_POLL_MS = 10_000;     // проверка статуса на открытой вкладке
export const IDLE_POLL_MS = 10 * 60_000;  // в фоне/простое — не чаще раза в 10 минут
export const HEALTH_TIMEOUT_MS = 5_000;   // ждём ответ сервера (/api/health)
export const REDIRECT_DELAY_MS = 2_500;   // показываем «Переходим…» перед переходом
export const FRESH_EVERY_SEC = 5 * 60;    // перечитывать статус через GitHub API не чаще
export const API_TIMEOUT_MS = 8_000;      // ждём ответ GitHub API
