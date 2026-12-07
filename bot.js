const http = require('http');
const TelegramBot = require('node-telegram-bot-api');

// ================= CONFIGURACIÓN =================
const TOKEN = process.env.BOT_TOKEN || '9239193304:AAEjJh8ZcP6kOkdOrSsXRhPQ2EWO5yqWN5Y';
const ADMIN_ID = Number(process.env.ADMIN_ID || 8613501107);
const FIREBASE_URL = process.env.FIREBASE_URL || 'https://keys-headtrick98-default-rtdb.firebaseio.com';
const PORT = process.env.PORT || 3000;

// Servidor HTTP ligero para mantener vivo el servicio en Render (plan gratuito)
http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('FLAWLESS 98% Telegram Bot Online');
}).listen(PORT, () => {
  console.log(`Servidor HTTP activo en puerto ${PORT}`);
});

const bot = new TelegramBot(TOKEN, { polling: true });

function generarKeyHeadTrick() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bloque = (len) =>
    Array.from({ length: len }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return `HEADTRICK-${bloque(8)}-${bloque(4)}`;
}

function parseDuracion(texto) {
  const match = (texto || '30d').trim().toLowerCase().match(/^(\d+)([hd])$/);
  if (!match) return null;
  const cantidad = parseInt(match[1], 10);
  const unidad = match[2];
  const ms = unidad === 'h' ? cantidad * 3600 * 1000 : cantidad * 86400 * 1000;
  const etiqueta = unidad === 'h' ? `${cantidad} hora(s)` : `${cantidad} día(s)`;
  return { ms, etiqueta };
}

function esAdmin(msg) {
  return msg.from && msg.from.id === ADMIN_ID;
}

bot.onText(/\/start|\/help/, (msg) => {
  if (!esAdmin(msg)) return;
  bot.sendMessage(
    msg.chat.id,
    `⚡ *PANEL ADMIN — FLAWLESS’ 98%*\n\n` +
    `• \`/gen 12h\` o \`/gen 7d\` — Crear key con tiempo\n` +
    `• \`/block KEY\` — Bloquear key al instante\n` +
    `• \`/unblock KEY\` — Desbloquear key\n` +
    `• \`/reset KEY\` — Quitar dispositivo vinculado\n` +
    `• \`/info KEY\` — Ver estado y tiempo restante\n` +
    `• \`/del KEY\` — Eliminar key`,
    { parse_mode: 'Markdown' }
  );
});

bot.onText(/\/gen(?:\s+([0-9]+[hdHD]))?/, async (msg, match) => {
  if (!esAdmin(msg)) return;
  const dur = parseDuracion(match[1] || '30d');
  if (!dur) {
    return bot.sendMessage(msg.chat.id, '❌ Formato inválido. Usa por ejemplo: `/gen 24h` o `/gen 7d`', { parse_mode: 'Markdown' });
  }

  const key = generarKeyHeadTrick();
  await fetch(`${FIREBASE_URL}/keys/${encodeURIComponent(key)}.json`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      activa: true,
      duracionMs: dur.ms,
      duracionTexto: dur.etiqueta,
      creada: new Date().toISOString()
    })
  });

  bot.sendMessage(
    msg.chat.id,
    `✅ *KEY VIP CREADA*\n\n` +
    `🔑 \`${key}\`\n` +
    `⏳ Tiempo: *${dur.etiqueta}* (inicia al primer uso)\n` +
    `📱 Dispositivos: *1 único dispositivo*`,
    { parse_mode: 'Markdown' }
  );
});

bot.onText(/\/block\s+(.+)/, async (msg, match) => {
  if (!esAdmin(msg)) return;
  const key = match[1].trim().toUpperCase();
  await fetch(`${FIREBASE_URL}/keys/${encodeURIComponent(key)}.json`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ activa: false })
  });
  bot.sendMessage(msg.chat.id, `⛔ Key *BLOQUEADA*: \`${key}\``, { parse_mode: 'Markdown' });
});

bot.onText(/\/unblock\s+(.+)/, async (msg, match) => {
  if (!esAdmin(msg)) return;
  const key = match[1].trim().toUpperCase();
  await fetch(`${FIREBASE_URL}/keys/${encodeURIComponent(key)}.json`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ activa: true })
  });
  bot.sendMessage(msg.chat.id, `✅ Key *DESBLOQUEADA*: \`${key}\``, { parse_mode: 'Markdown' });
});

bot.onText(/\/reset\s+(.+)/, async (msg, match) => {
  if (!esAdmin(msg)) return;
  const key = match[1].trim().toUpperCase();
  await fetch(`${FIREBASE_URL}/keys/${encodeURIComponent(key)}/deviceId.json`, { method: 'DELETE' });
  bot.sendMessage(msg.chat.id, `🔄 Dispositivo desvinculado de: \`${key}\``, { parse_mode: 'Markdown' });
});

bot.onText(/\/info\s+(.+)/, async (msg, match) => {
  if (!esAdmin(msg)) return;
  const key = match[1].trim().toUpperCase();
  const res = await fetch(`${FIREBASE_URL}/keys/${encodeURIComponent(key)}.json`);
  const data = await res.json();

  if (!data) {
    return bot.sendMessage(msg.chat.id, `❌ La key \`${key}\` no existe.`, { parse_mode: 'Markdown' });
  }

  let estadoTiempo = `Sin activar (${data.duracionTexto})`;
  if (data.expira) {
    const rest = data.expira - Date.now();
    estadoTiempo = rest > 0 ? `${Math.ceil(rest / 3600000)} hora(s) restantes` : 'EXPIRADA';
  }

  bot.sendMessage(
    msg.chat.id,
    `📊 *INFO DE KEY*\n\n` +
    `🔑 \`${key}\`\n` +
    `⚡ Estado: *${data.activa ? 'ACTIVA' : 'BLOQUEADA'}*\n` +
    `⏳ Tiempo: *${estadoTiempo}*\n` +
    `📱 Dispositivo: \`${data.deviceId || 'Ninguno aún'}\``,
    { parse_mode: 'Markdown' }
  );
});

bot.onText(/\/del\s+(.+)/, async (msg, match) => {
  if (!esAdmin(msg)) return;
  const key = match[1].trim().toUpperCase();
  await fetch(`${FIREBASE_URL}/keys/${encodeURIComponent(key)}.json`, { method: 'DELETE' });
  bot.sendMessage(msg.chat.id, `🗑️ Key eliminada: \`${key}\``, { parse_mode: 'Markdown' });
});

console.log('Bot Admin FLAWLESS 98% en línea...');
