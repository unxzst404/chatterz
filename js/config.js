// js/config.js — откуда берётся статус сервера и как часто он проверяется.
export const OWNER = "unxzst404";
export const REPO = "chatterz";
export const FILE = "chat-status.json";
export const BRANCH = "main";

export const API_URL = `https://api.github.com/repos/${OWNER}/${REPO}/contents/${FILE}?ref=${BRANCH}`;
export const RAW_URL = `https://raw.githubusercontent.com/${OWNER}/${REPO}/${BRANCH}/${FILE}`;

// Версия в адресах модулей и стилей (?v=...) — чтобы браузер не держал старые
// файлы после обновления страницы. Она вписана в index.html и в каждый
// относительный import; при любом изменении в js/ заменяется везде одной и той
// же строкой (иначе один файл загрузится двумя разными копиями).
export const VERSION = "2026-12-27.2";

export const INTRO_MS = 1_400;            // страница появляется, и только потом первая проверка
export const CYCLE_MS = 20_000;           // полоска одного цикла и минимум между запросами
export const IDLE_MS = 10 * 60_000;       // свёрнутая вкладка — раз в 10 минут
export const HEALTH_TIMEOUT_MS = 5_000;   // ждём ответ сервера (/api/health)
export const REDIRECT_DELAY_MS = 1_200;   // зелёный индикатор перед переходом в чат
export const FRESH_EVERY_SEC = 5 * 60;    // перечитывать статус через GitHub API не чаще
export const API_TIMEOUT_MS = 8_000;      // ждём ответ GitHub API
