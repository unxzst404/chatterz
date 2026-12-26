// js/device.js — мобильное это устройство или десктоп.
// Системные уведомления (Web Push) предлагаются только на мобильных, поэтому
// ошибиться в сторону «мобильное» безопаснее: смотрим и на указатель, и на
// строку браузера (Android с подключённой мышью остаётся мобильным).
const touch = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
const phone = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

export const IS_MOBILE = touch || phone;
