const path = require('path');
const sqlite3 = require('sqlite3').verbose();

let sqliteDb = null;

// Helper to wrap SQLite operations in Promises
function sqliteRun(db, sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve(this);
    });
  });
}

function sqliteGet(db, sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
}

// Initialize SQLite Database
async function initDb() {
  console.log('[Database] Connecting to local SQLite database (devu.db)...');
  try {
    const dbPath = path.join(__dirname, 'devu.db');
    sqliteDb = new sqlite3.Database(dbPath);

    // Create SQLite table if not exists
    await sqliteRun(
      sqliteDb,
      `CREATE TABLE IF NOT EXISTS guild_logs (
        guild_id TEXT PRIMARY KEY,
        voice_log_channel_id TEXT,
        message_log_channel_id TEXT,
        server_log_channel_id TEXT,
        member_log_channel_id TEXT
      )`
    );
    console.log('[Database] SQLite database initialized successfully.');
  } catch (err) {
    console.error('[Database Error] Failed to initialize SQLite:', err.message);
    throw err;
  }
}

// Get Log Channels Config for a Guild
async function getGuildLogs(guildId) {
  if (!sqliteDb) return null;
  try {
    const row = await sqliteGet(
      sqliteDb, 
      'SELECT * FROM guild_logs WHERE guild_id = ?', 
      [guildId]
    );
    return row || null;
  } catch (err) {
    console.error(`[Database Error] Failed to query SQLite for guild ${guildId}:`, err.message);
    return null;
  }
}

// Save/Update Log Channels Config for a Guild
async function saveGuildLogs(guildId, config) {
  if (!sqliteDb) throw new Error('Database not initialized');
  try {
    await sqliteRun(
      sqliteDb,
      `INSERT INTO guild_logs (guild_id, voice_log_channel_id, message_log_channel_id, server_log_channel_id, member_log_channel_id)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (guild_id) DO UPDATE SET
         voice_log_channel_id = excluded.voice_log_channel_id,
         message_log_channel_id = excluded.message_log_channel_id,
         server_log_channel_id = excluded.server_log_channel_id,
         member_log_channel_id = excluded.member_log_channel_id`,
      [
        guildId, 
        config.voice_log_channel_id, 
        config.message_log_channel_id, 
        config.server_log_channel_id, 
        config.member_log_channel_id
      ]
    );
    console.log(`[Database] Saved log config to SQLite for guild ${guildId}`);
  } catch (err) {
    console.error(`[Database Error] Failed to save log config to SQLite for guild ${guildId}:`, err.message);
    throw err;
  }
}

module.exports = {
  initDb,
  getGuildLogs,
  saveGuildLogs
};
