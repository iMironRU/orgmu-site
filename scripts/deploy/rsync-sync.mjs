#!/usr/bin/env node
/**
 * Выкладка out/ на сервер вуза (hub, 82.148.245.97) по rsync поверх SSH.
 *
 * Почему не FTP (scripts/deploy/ftp-sync.mjs оставлен для отката):
 *  - канал GitHub→hub упирается в ~150 КБ/с, 628 МБ фтп-выкладкой шли 68 минут;
 *  - rsync с -z сжимает HTML/RSC в ~6 раз, а --checksum передаёт только
 *    изменившиеся файлы (сравнение по содержимому, а не по размеру/времени).
 *
 * SSH-ключ ограничен на сервере forced-command /usr/local/sbin/orgmu-site-rsync
 * (rrsync -wo ... + chown новых файлов admin:www-data/www-data).
 *
 * Требует:
 *   DEPLOY_HOST, DEPLOY_USER (root), DEPLOY_SSH_KEY_FILE, DEPLOY_KNOWN_HOSTS_FILE.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const HOST = process.env.DEPLOY_HOST;
const USER = process.env.DEPLOY_USER || "root";
const KEY = process.env.DEPLOY_SSH_KEY_FILE;
const KNOWN_HOSTS = process.env.DEPLOY_KNOWN_HOSTS_FILE;
const REMOTE_DIR = process.env.DEPLOY_REMOTE_DIR || "/home/admin/web/new.orgma.ru/public_html/";
const LOCAL_DIR = path.join(process.cwd(), "out");

if (!HOST || !KEY || !KNOWN_HOSTS) {
  console.error("Нет DEPLOY_HOST / DEPLOY_SSH_KEY_FILE / DEPLOY_KNOWN_HOSTS_FILE — выкладка отменена.");
  process.exit(1);
}
if (!fs.existsSync(KEY)) {
  console.error(`Нет SSH-ключа: ${KEY}`);
  process.exit(1);
}
if (!fs.existsSync(KNOWN_HOSTS)) {
  console.error(`Нет known_hosts: ${KNOWN_HOSTS}`);
  process.exit(1);
}
if (!fs.existsSync(LOCAL_DIR)) {
  console.error(`Нет каталога ${LOCAL_DIR} — сначала соберите сайт.`);
  process.exit(1);
}

const ssh = [
  "ssh",
  "-i", KEY,
  "-o", "BatchMode=yes",
  "-o", "IdentitiesOnly=yes",
  "-o", "StrictHostKeyChecking=yes",
  "-o", `UserKnownHostsFile=${KNOWN_HOSTS}`,
  "-o", "ConnectTimeout=30",
].join(" ");

const args = [
  "-rlptz",
  "--checksum",
  "--delete-after",
  "--stats",
  "--exclude=.deploy-manifest.json",
  ...(process.argv.includes("--dry-run") ? ["--dry-run"] : []),
  "-e", ssh,
  `${LOCAL_DIR}/`,
  `${USER}@${HOST}:${REMOTE_DIR}`,
];

console.log(`rsync → ${USER}@${HOST}:${REMOTE_DIR}`);
const res = spawnSync("rsync", args, { stdio: "inherit" });
if (res.error) {
  console.error("rsync не запустился:", res.error.message);
  process.exit(1);
}
process.exit(res.status ?? 1);
