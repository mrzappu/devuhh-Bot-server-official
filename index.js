require('dotenv').config();
const express = require('express');
const path = require('path');
const { 
  Client, 
  GatewayIntentBits, 
  EmbedBuilder, 
  PermissionFlagsBits, 
  REST, 
  Routes, 
  SlashCommandBuilder 
} = require('discord.js');

// ==========================================
// 1. EXPRESS WEB SERVER SETUP
// ==========================================
const app = express();
const PORT = process.env.PORT || 3000;

// Serve public directory statically (for hosting banner.gif)
app.use(express.static(path.join(__dirname, 'public')));

// Root endpoint
app.get('/', (req, res) => {
  res.send('MIMI Discord Bot (Slash Commands Edition) is active!');
});

// Health check endpoint for Render
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'OK', uptime: process.uptime() });
});

// Start Express Server
app.listen(PORT, () => {
  console.log(`[Express] Web server running on port ${PORT}`);
  if (process.env.PUBLIC_URL) {
    console.log(`[Express] Static banner available at: ${process.env.PUBLIC_URL}/banner.gif`);
  } else {
    console.log('[Express] PUBLIC_URL not configured. Using local fallback.');
  }
});

// ==========================================
// 2. DISCORD BOT SETUP
// ==========================================
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent
  ]
});

// Helper to extract Client ID from Token
function getClientIdFromToken(token) {
  try {
    const base64ClientId = token.split('.')[0];
    return Buffer.from(base64ClientId, 'base64').toString('utf-8');
  } catch (error) {
    return null;
  }
}

// Slash Command Builders
const commands = [
  new SlashCommandBuilder()
    .setName('help')
    .setDescription('Displays the MIMI bot command help menu'),
    
  new SlashCommandBuilder()
    .setName('testwelcome')
    .setDescription('Simulates a welcome join event for testing (Admins only)'),
    
  new SlashCommandBuilder()
    .setName('kick')
    .setDescription('Kicks a member from the server')
    .addUserOption(option => 
      option.setName('target')
        .setDescription('The member to kick')
        .setRequired(true)
    )
    .addStringOption(option => 
      option.setName('reason')
        .setDescription('Reason for kicking')
        .setRequired(false)
    ),
    
  new SlashCommandBuilder()
    .setName('ban')
    .setDescription('Bans a member from the server')
    .addUserOption(option => 
      option.setName('target')
        .setDescription('The member to ban')
        .setRequired(true)
    )
    .addStringOption(option => 
      option.setName('reason')
        .setDescription('Reason for banning')
        .setRequired(false)
    ),
    
  new SlashCommandBuilder()
    .setName('addrole')
    .setDescription('Adds a role to a member')
    .addUserOption(option => 
      option.setName('target')
        .setDescription('The member to give the role to')
        .setRequired(true)
    )
    .addRoleOption(option => 
      option.setName('role')
        .setDescription('The role to add')
        .setRequired(true)
    )
].map(cmd => cmd.toJSON());

// Bot Ready Event & Slash Command Registration
client.once('ready', async () => {
  console.log(`[Discord] Logged in as ${client.user.tag}!`);
  
  const token = process.env.DISCORD_TOKEN;
  const clientId = getClientIdFromToken(token);
  
  if (!clientId) {
    console.error('[Discord REST] Could not parse Client ID from token. Slash commands not registered.');
    return;
  }

  const rest = new REST({ version: '10' }).setToken(token);

  try {
    console.log('[Discord REST] Registering slash commands...');
    
    // Register commands in a specific guild if GUILD_ID is provided (instant registration for testing)
    if (process.env.GUILD_ID) {
      await rest.put(
        Routes.applicationGuildCommands(clientId, process.env.GUILD_ID),
        { body: commands }
      );
      console.log(`[Discord REST] Registered commands locally in guild: ${process.env.GUILD_ID}`);
    } else {
      // Register commands globally (takes up to 1 hour to propagate in all guilds)
      await rest.put(
        Routes.applicationCommands(clientId),
        { body: commands }
      );
      console.log('[Discord REST] Registered commands globally.');
    }
  } catch (error) {
    console.error('[Discord REST Error] Failed to register slash commands:', error);
  }

  // Handle local startup test if flag --test-on-startup is passed
  if (process.argv.includes('--test-on-startup')) {
    console.log('[Test] Running startup test welcome message...');
    try {
      const guild = client.guilds.cache.first();
      if (guild) {
        const member = await guild.members.fetch(client.user.id);
        console.log(`[Test] Simulating join event for ${member.user.tag} in guild ${guild.name}`);
        client.emit('guildMemberAdd', member);
      } else {
        console.error('[Test Error] Bot is not in any guilds. Please invite it to a server first.');
      }
    } catch (err) {
      console.error('[Test Error] Failed to run startup test:', err);
    }
  }
});

// Member Join Welcome Event
client.on('guildMemberAdd', async (member) => {
  console.log(`[Discord] Member joined: ${member.user.tag} (${member.id})`);
  
  const welcomeChannelId = process.env.WELCOME_CHANNEL_ID;
  if (!welcomeChannelId) {
    console.error('[Discord Error] WELCOME_CHANNEL_ID is not configured in environment variables.');
    return;
  }

  try {
    const channel = await client.channels.fetch(welcomeChannelId);
    if (!channel) {
      console.error(`[Discord Error] Channel ${welcomeChannelId} not found.`);
      return;
    }

    const chatChannelId = process.env.CHAT_CHANNEL_ID || '123456789012345678';
    const rulesChannelId = process.env.RULES_CHANNEL_ID || '123456789012345678';

    // The new welcome banner GIF URL
    const defaultFallbackBanner = 'https://cdn.discordapp.com/attachments/1529777508881404034/1538914122605924442/6x2bjhf.gif?ex=6a8468f6&is=6a831776&hm=0b1bff25b99e74f5403c88bbd293badf2018aa2caa97a43189a4c5b5504647f0&';
    
    // Automatically fall back to public Discord CDN URL if PUBLIC_URL is localhost (since Discord servers cannot access localhost)
    const isLocalUrl = process.env.PUBLIC_URL && (process.env.PUBLIC_URL.includes('localhost') || process.env.PUBLIC_URL.includes('127.0.0.1'));
    const bannerUrl = (process.env.PUBLIC_URL && !isLocalUrl)
      ? `${process.env.PUBLIC_URL.replace(/\/$/, '')}/banner.gif` 
      : defaultFallbackBanner;

    const embedColorString = process.env.EMBED_COLOR || '#ffffff';
    const embedColor = parseInt(embedColorString.replace('#', ''), 16);

    const welcomeEmbed = new EmbedBuilder()
      .setAuthor({ name: member.user.username })
      .setDescription(
        `## welcome to ***Devuhh's Universe***!!\n\n` +
        `🌸 3-say hi in <#${chatChannelId}>\n` +
        `🎀 3-read rules in <#${rulesChannelId}>\n` +
        `🧁 3-make sure to get comfortable`
      )
      .setThumbnail(member.user.displayAvatarURL({ dynamic: true, size: 256 }))
      .setImage(bannerUrl)
      .setFooter({ text: `We now have ${member.guild.memberCount} members <3` })
      .setColor(isNaN(embedColor) ? 0xffffff : embedColor);

    await channel.send({
      content: `<@${member.id}>`,
      embeds: [welcomeEmbed]
    });

    console.log(`[Discord] Sent welcome message for ${member.user.username}`);
  } catch (error) {
    console.error('[Discord Error] Failed to send welcome message:', error);
  }
});

// Interaction Create Event (Slash Command Handler)
client.on('interactionCreate', async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  const { commandName } = interaction;

  // 1. HELP COMMAND
  if (commandName === 'help') {
    const embedColorString = process.env.EMBED_COLOR || '#ffffff';
    const embedColor = parseInt(embedColorString.replace('#', ''), 16);

    const helpEmbed = new EmbedBuilder()
      .setAuthor({ name: client.user.username, iconURL: client.user.displayAvatarURL() })
      .setTitle('🌸 MIMI Bot Commands Guide')
      .setDescription('Here is a list of all commands you can use with **MIMI**:')
      .addFields(
        { name: '`/help`', value: 'Displays this command guide.' },
        { name: '`/testwelcome`', value: 'Simulates a join welcome event in the welcome channel (Admins only).' },
        { name: '`/kick @user [reason]`', value: 'Kicks a user from the server (requires Kick Members permission).' },
        { name: '`/ban @user [reason]`', value: 'Bans a user from the server (requires Ban Members permission).' },
        { name: '`/addrole @user @role`', value: 'Adds a role to a user (requires Manage Roles permission).' }
      )
      .setColor(isNaN(embedColor) ? 0xffffff : embedColor)
      .setFooter({ text: 'MIMI | Moderation & Welcome Bot' });

    await interaction.reply({ embeds: [helpEmbed] });
  }

  // 2. TESTWELCOME COMMAND
  else if (commandName === 'testwelcome') {
    if (!interaction.member.permissions.has(PermissionFlagsBits.Administrator)) {
      return interaction.reply({ content: '❌ Only administrators can use this command!', ephemeral: true });
    }

    await interaction.reply({ content: '🔄 Simulating member join welcome event...', ephemeral: true });
    client.emit('guildMemberAdd', interaction.member);
  }

  // 3. KICK COMMAND
  else if (commandName === 'kick') {
    if (!interaction.member.permissions.has(PermissionFlagsBits.KickMembers)) {
      return interaction.reply({ content: '❌ You need the **Kick Members** permission to use this command!', ephemeral: true });
    }
    if (!interaction.guild.members.me.permissions.has(PermissionFlagsBits.KickMembers)) {
      return interaction.reply({ content: '❌ I do not have permission to **Kick Members** in this server!', ephemeral: true });
    }

    const target = interaction.options.getMember('target');
    const reason = interaction.options.getString('reason') || 'No reason provided';

    if (!target) {
      return interaction.reply({ content: '❌ Target member not found!', ephemeral: true });
    }

    // Hierarchy Checks
    if (interaction.member.roles.highest.position <= target.roles.highest.position && interaction.guild.ownerId !== interaction.user.id) {
      return interaction.reply({ content: '❌ You cannot kick this user because they have an equal or higher role than you!', ephemeral: true });
    }
    if (interaction.guild.members.me.roles.highest.position <= target.roles.highest.position) {
      return interaction.reply({ content: '❌ I cannot kick this user because they have an equal or higher role than me!', ephemeral: true });
    }

    try {
      await target.kick(reason);
      await interaction.reply({ content: `✅ Successfully kicked **${target.user.tag}** | Reason: ${reason}` });
    } catch (err) {
      await interaction.reply({ content: `❌ Failed to kick user: ${err.message}`, ephemeral: true });
    }
  }

  // 4. BAN COMMAND
  else if (commandName === 'ban') {
    if (!interaction.member.permissions.has(PermissionFlagsBits.BanMembers)) {
      return interaction.reply({ content: '❌ You need the **Ban Members** permission to use this command!', ephemeral: true });
    }
    if (!interaction.guild.members.me.permissions.has(PermissionFlagsBits.BanMembers)) {
      return interaction.reply({ content: '❌ I do not have permission to **Ban Members** in this server!', ephemeral: true });
    }

    const target = interaction.options.getMember('target');
    const reason = interaction.options.getString('reason') || 'No reason provided';

    if (!target) {
      return interaction.reply({ content: '❌ Target member not found!', ephemeral: true });
    }

    // Hierarchy Checks
    if (interaction.member.roles.highest.position <= target.roles.highest.position && interaction.guild.ownerId !== interaction.user.id) {
      return interaction.reply({ content: '❌ You cannot ban this user because they have an equal or higher role than you!', ephemeral: true });
    }
    if (interaction.guild.members.me.roles.highest.position <= target.roles.highest.position) {
      return interaction.reply({ content: '❌ I cannot ban this user because they have an equal or higher role than me!', ephemeral: true });
    }

    try {
      await target.ban({ reason });
      await interaction.reply({ content: `✅ Successfully banned **${target.user.tag}** | Reason: ${reason}` });
    } catch (err) {
      await interaction.reply({ content: `❌ Failed to ban user: ${err.message}`, ephemeral: true });
    }
  }

  // 5. ADDROLE COMMAND
  else if (commandName === 'addrole') {
    if (!interaction.member.permissions.has(PermissionFlagsBits.ManageRoles)) {
      return interaction.reply({ content: '❌ You need the **Manage Roles** permission to use this command!', ephemeral: true });
    }
    if (!interaction.guild.members.me.permissions.has(PermissionFlagsBits.ManageRoles)) {
      return interaction.reply({ content: '❌ I do not have permission to **Manage Roles** in this server!', ephemeral: true });
    }

    const target = interaction.options.getMember('target');
    const role = interaction.options.getRole('role');

    if (!target || !role) {
      return interaction.reply({ content: '❌ Target member or role not found!', ephemeral: true });
    }

    // Hierarchy Checks
    if (interaction.member.roles.highest.position <= role.position && interaction.guild.ownerId !== interaction.user.id) {
      return interaction.reply({ content: '❌ You cannot assign a role that is equal to or higher than your own highest role!', ephemeral: true });
    }
    if (interaction.guild.members.me.roles.highest.position <= role.position) {
      return interaction.reply({ content: '❌ I cannot assign this role because it is equal to or higher than my own highest role!', ephemeral: true });
    }

    try {
      await target.roles.add(role);
      await interaction.reply({ content: `✅ Successfully added role **${role.name}** to **${target.user.tag}**` });
    } catch (err) {
      await interaction.reply({ content: `❌ Failed to add role: ${err.message}`, ephemeral: true });
    }
  }
});

// Login to Discord
const token = process.env.DISCORD_TOKEN;
if (!token || token === 'your_discord_bot_token_here') {
  console.error('[Discord Error] Please set a valid DISCORD_TOKEN in your environment variables.');
} else {
  client.login(token).catch(err => {
    console.error('[Discord Error] Failed to login to Discord:', err.message);
  });
}
