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
  SlashCommandBuilder,
  ChannelType,
  AuditLogEvent,
  Partials
} = require('discord.js');

// Import database helpers
const { initDb, getGuildLogs, saveGuildLogs } = require('./database');

// ==========================================
// 1. EXPRESS WEB SERVER SETUP
// ==========================================
const app = express();
const PORT = process.env.PORT || 3000;

// Serve public directory statically (for hosting banner.gif)
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => {
  res.send('MIMI Discord Bot (Advanced Logging Edition) is active!');
});

app.get('/health', (req, res) => {
  res.status(200).json({ status: 'OK', uptime: process.uptime() });
});

app.listen(PORT, () => {
  console.log(`[Express] Web server running on port ${PORT}`);
});

// ==========================================
// 2. DISCORD BOT SETUP
// ==========================================
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildVoiceStates
  ],
  partials: [
    Partials.Message,
    Partials.Channel,
    Partials.Reaction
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
    .setName('aio')
    .setDescription('All-in-one setup commands')
    .addSubcommand(subcommand =>
      subcommand
        .setName('log')
        .setDescription('Automatically creates and configures 4 logging channels for this server (Admins only)')
    ),
    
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
    if (process.env.GUILD_ID) {
      await rest.put(
        Routes.applicationGuildCommands(clientId, process.env.GUILD_ID),
        { body: commands }
      );
      console.log(`[Discord REST] Registered commands locally in guild: ${process.env.GUILD_ID}`);
    } else {
      await rest.put(
        Routes.applicationCommands(clientId),
        { body: commands }
      );
      console.log('[Discord REST] Registered commands globally.');
    }
  } catch (error) {
    console.error('[Discord REST Error] Failed to register slash commands:', error);
  }

  // Handle local startup test welcome message if flag --test-on-startup is passed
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

// Member Join Welcome Card (guildMemberAdd)
client.on('guildMemberAdd', async (member) => {
  console.log(`[Discord] Member joined: ${member.user.tag} (${member.id})`);
  
  // 1. Send the visual welcome card
  const welcomeChannelId = process.env.WELCOME_CHANNEL_ID;
  if (welcomeChannelId) {
    try {
      const channel = await client.channels.fetch(welcomeChannelId);
      if (channel) {
        const chatChannelId = process.env.CHAT_CHANNEL_ID || '123456789012345678';
        const rulesChannelId = process.env.RULES_CHANNEL_ID || '123456789012345678';

        const defaultFallbackBanner = 'https://cdn.discordapp.com/attachments/1529777508881404034/1538914122605924442/6x2bjhf.gif?ex=6a8468f6&is=6a831776&hm=0b1bff25b99e74f5403c88bbd293badf2018aa2caa97a43189a4c5b5504647f0&';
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
      }
    } catch (error) {
      console.error('[Discord Error] Failed to send welcome card:', error.message);
    }
  }

  // 2. Post to Member Logs if configured
  const logs = await getGuildLogs(member.guild.id);
  if (logs && logs.member_log_channel_id) {
    try {
      const logChannel = await client.channels.fetch(logs.member_log_channel_id);
      if (logChannel) {
        const createdAgo = Math.floor(member.user.createdTimestamp / 1000);
        const joinEmbed = new EmbedBuilder()
          .setTitle('👥 Member Joined')
          .setDescription(`**${member.user.tag}** (${member.id}) joined the server.`)
          .setThumbnail(member.user.displayAvatarURL({ dynamic: true }))
          .addFields(
            { name: 'User Mention', value: `<@${member.id}>`, inline: true },
            { name: 'Account Created', value: `<t:${createdAgo}:R> (<t:${createdAgo}:f>)`, inline: true }
          )
          .setColor(0x57f287) // Green
          .setTimestamp();
        await logChannel.send({ embeds: [joinEmbed] });
      }
    } catch (err) {
      console.error('[Logging Error] Failed to send join log:', err.message);
    }
  }
});

// Member Leave Log (guildMemberRemove)
client.on('guildMemberRemove', async (member) => {
  console.log(`[Discord] Member left: ${member.user.tag} (${member.id})`);
  const logs = await getGuildLogs(member.guild.id);
  if (logs && logs.member_log_channel_id) {
    try {
      const logChannel = await client.channels.fetch(logs.member_log_channel_id);
      if (logChannel) {
        const leaveEmbed = new EmbedBuilder()
          .setTitle('👥 Member Left')
          .setDescription(`**${member.user.tag}** (${member.id}) left the server.`)
          .setThumbnail(member.user.displayAvatarURL({ dynamic: true }))
          .setColor(0xed4245) // Red
          .setTimestamp();
        await logChannel.send({ embeds: [leaveEmbed] });
      }
    } catch (err) {
      console.error('[Logging Error] Failed to send leave log:', err.message);
    }
  }
});

// Member Update Log (guildMemberUpdate)
client.on('guildMemberUpdate', async (oldMember, newMember) => {
  const logs = await getGuildLogs(newMember.guild.id);
  if (!logs || !logs.member_log_channel_id) return;

  try {
    const logChannel = await client.channels.fetch(logs.member_log_channel_id);
    if (!logChannel) return;

    // 1. Nickname Change
    if (oldMember.nickname !== newMember.nickname) {
      const nickEmbed = new EmbedBuilder()
        .setTitle('👤 Nickname Changed')
        .setDescription(`**${newMember.user.tag}** updated their nickname.`)
        .addFields(
          { name: 'Old Nickname', value: oldMember.nickname || 'None (Default Username)', inline: true },
          { name: 'New Nickname', value: newMember.nickname || 'None (Default Username)', inline: true }
        )
        .setColor(0x5865f2) // Blurple
        .setTimestamp();
      await logChannel.send({ embeds: [nickEmbed] });
    }

    // 2. Avatar/Logo Change
    if (oldMember.displayAvatarURL() !== newMember.displayAvatarURL()) {
      const avatarEmbed = new EmbedBuilder()
        .setTitle('👤 Avatar Changed')
        .setDescription(`**${newMember.user.tag}** updated their server avatar.`)
        .setThumbnail(newMember.displayAvatarURL({ dynamic: true }))
        .setColor(0x5865f2)
        .setTimestamp();
      await logChannel.send({ embeds: [avatarEmbed] });
    }

    // 3. Role Updates
    const oldRoles = oldMember.roles.cache;
    const newRoles = newMember.roles.cache;

    if (oldRoles.size !== newRoles.size) {
      const addedRoles = newRoles.filter(role => !oldRoles.has(role.id));
      const removedRoles = oldRoles.filter(role => !newRoles.has(role.id));

      if (addedRoles.size > 0 || removedRoles.size > 0) {
        const roleEmbed = new EmbedBuilder()
          .setTitle('🛡️ Roles Updated')
          .setDescription(`**${newMember.user.tag}** roles were updated.`)
          .setColor(0x5865f2)
          .setTimestamp();

        if (addedRoles.size > 0) {
          roleEmbed.addFields({ name: 'Added Roles', value: addedRoles.map(r => `<@&${r.id}>`).join(', ') });
        }
        if (removedRoles.size > 0) {
          roleEmbed.addFields({ name: 'Removed Roles', value: removedRoles.map(r => `<@&${r.id}>`).join(', ') });
        }

        await logChannel.send({ embeds: [roleEmbed] });
      }
    }
  } catch (err) {
    console.error('[Logging Error] Failed to send member update log:', err.message);
  }
});

// Voice Logs (voiceStateUpdate)
client.on('voiceStateUpdate', async (oldState, newState) => {
  const guild = newState.guild;
  const logs = await getGuildLogs(guild.id);
  if (!logs || !logs.voice_log_channel_id) return;

  try {
    const logChannel = await client.channels.fetch(logs.voice_log_channel_id);
    if (!logChannel) return;

    const member = newState.member;
    if (!member) return;

    // 1. User Joined a Voice Channel
    if (!oldState.channelId && newState.channelId) {
      const joinEmbed = new EmbedBuilder()
        .setTitle('🔊 Voice Channel Joined')
        .setDescription(`**${member.user.tag}** joined voice channel <#${newState.channelId}>.`)
        .setColor(0x57f287) // Green
        .setTimestamp();
      await logChannel.send({ embeds: [joinEmbed] });
    }

    // 2. User Left a Voice Channel
    else if (oldState.channelId && !newState.channelId) {
      const leaveEmbed = new EmbedBuilder()
        .setTitle('🔊 Voice Channel Left')
        .setDescription(`**${member.user.tag}** left voice channel <#${oldState.channelId}>.`)
        .setColor(0xed4245) // Red
        .setTimestamp();
      await logChannel.send({ embeds: [leaveEmbed] });
    }

    // 3. User Moved/Dragged Voice Channels
    else if (oldState.channelId && newState.channelId && oldState.channelId !== newState.channelId) {
      // Check Audit logs to see if a moderator moved/dragged the user
      let moderator = null;
      try {
        if (guild.members.me.permissions.has(PermissionFlagsBits.ViewAuditLog)) {
          const auditLogs = await guild.fetchAuditLogs({
            limit: 5,
            type: AuditLogEvent.MemberMove
          });
          
          // Find a move log for this user in the last 5 seconds
          const recentLog = auditLogs.entries.find(entry => 
            entry.targetId === member.id && 
            (Date.now() - entry.createdTimestamp) < 5000
          );
          
          if (recentLog) {
            moderator = recentLog.executor;
          }
        }
      } catch (auditErr) {
        console.error('[Logging] Failed to fetch audit logs for member move:', auditErr.message);
      }

      const moveEmbed = new EmbedBuilder()
        .setTitle('🔊 Voice Channel Moved')
        .setColor(0xfee75c) // Yellow
        .setTimestamp();

      if (moderator) {
        moveEmbed.setDescription(
          `**${member.user.tag}** was **moved** from <#${oldState.channelId}> to <#${newState.channelId}> by **${moderator.tag}**.`
        );
      } else {
        moveEmbed.setDescription(
          `**${member.user.tag}** changed voice channel from <#${oldState.channelId}> to <#${newState.channelId}>.`
        );
      }

      await logChannel.send({ embeds: [moveEmbed] });
    }
  } catch (err) {
    console.error('[Logging Error] Failed to send voice log:', err.message);
  }
});

// Message Delete Log (messageDelete)
client.on('messageDelete', async (message) => {
  if (!message.guild || message.author?.bot) return;

  const logs = await getGuildLogs(message.guild.id);
  if (!logs || !logs.message_log_channel_id) return;

  try {
    const logChannel = await client.channels.fetch(logs.message_log_channel_id);
    if (!logChannel) return;

    const author = message.author ? message.author.tag : 'Uncached User';
    const content = message.content || '*No text content (likely an embed or attachment)*';

    const deleteEmbed = new EmbedBuilder()
      .setTitle('🗑️ Message Deleted')
      .setDescription(`A message from **${author}** was deleted in <#${message.channelId}>.`)
      .addFields({ name: 'Content', value: content.substring(0, 1024) })
      .setColor(0xed4245)
      .setTimestamp();

    await logChannel.send({ embeds: [deleteEmbed] });
  } catch (err) {
    console.error('[Logging Error] Failed to send message delete log:', err.message);
  }
});

// Message Edit Log (messageUpdate)
client.on('messageUpdate', async (oldMessage, newMessage) => {
  if (!newMessage.guild || newMessage.author?.bot) return;
  if (oldMessage.content === newMessage.content) return; // Ignore if content didn't change (pins, embeds loading, etc.)

  const logs = await getGuildLogs(newMessage.guild.id);
  if (!logs || !logs.message_log_channel_id) return;

  try {
    const logChannel = await client.channels.fetch(logs.message_log_channel_id);
    if (!logChannel) return;

    const author = newMessage.author ? newMessage.author.tag : 'Uncached User';
    const oldContent = oldMessage.content || '*None (Uncached or empty)*';
    const newContent = newMessage.content || '*None (Empty)*';

    const editEmbed = new EmbedBuilder()
      .setTitle('📝 Message Edited')
      .setDescription(`A message from **${author}** was edited in <#${newMessage.channelId}>. [Jump to Message](${newMessage.url})`)
      .addFields(
        { name: 'Before', value: oldContent.substring(0, 1024) },
        { name: 'After', value: newContent.substring(0, 1024) }
      )
      .setColor(0xfee75c)
      .setTimestamp();

    await logChannel.send({ embeds: [editEmbed] });
  } catch (err) {
    console.error('[Logging Error] Failed to send message edit log:', err.message);
  }
});

// Server Logs: Channel Created/Deleted/Updated
client.on('channelCreate', async (channel) => {
  if (!channel.guild) return;
  const logs = await getGuildLogs(channel.guild.id);
  if (!logs || !logs.server_log_channel_id) return;

  try {
    const logChannel = await client.channels.fetch(logs.server_log_channel_id);
    if (logChannel) {
      const embed = new EmbedBuilder()
        .setTitle('⚙️ Channel Created')
        .setDescription(`Channel **#${channel.name}** (${channel.id}) was created.`)
        .setColor(0x57f287)
        .setTimestamp();
      await logChannel.send({ embeds: [embed] });
    }
  } catch (err) {
    console.error('[Logging Error] Failed to send channel create log:', err.message);
  }
});

client.on('channelDelete', async (channel) => {
  if (!channel.guild) return;
  const logs = await getGuildLogs(channel.guild.id);
  if (!logs || !logs.server_log_channel_id) return;

  try {
    const logChannel = await client.channels.fetch(logs.server_log_channel_id);
    if (logChannel) {
      const embed = new EmbedBuilder()
        .setTitle('⚙️ Channel Deleted')
        .setDescription(`Channel **#${channel.name}** (${channel.id}) was deleted.`)
        .setColor(0xed4245)
        .setTimestamp();
      await logChannel.send({ embeds: [embed] });
    }
  } catch (err) {
    console.error('[Logging Error] Failed to send channel delete log:', err.message);
  }
});

// Server Logs: Role Created/Deleted
client.on('roleCreate', async (role) => {
  const logs = await getGuildLogs(role.guild.id);
  if (!logs || !logs.server_log_channel_id) return;

  try {
    const logChannel = await client.channels.fetch(logs.server_log_channel_id);
    if (logChannel) {
      const embed = new EmbedBuilder()
        .setTitle('⚙️ Role Created')
        .setDescription(`Role **${role.name}** (${role.id}) was created.`)
        .setColor(0x57f287)
        .setTimestamp();
      await logChannel.send({ embeds: [embed] });
    }
  } catch (err) {
    console.error('[Logging Error] Failed to send role create log:', err.message);
  }
});

client.on('roleDelete', async (role) => {
  const logs = await getGuildLogs(role.guild.id);
  if (!logs || !logs.server_log_channel_id) return;

  try {
    const logChannel = await client.channels.fetch(logs.server_log_channel_id);
    if (logChannel) {
      const embed = new EmbedBuilder()
        .setTitle('⚙️ Role Deleted')
        .setDescription(`Role **${role.name}** (${role.id}) was deleted.`)
        .setColor(0xed4245)
        .setTimestamp();
      await logChannel.send({ embeds: [embed] });
    }
  } catch (err) {
    console.error('[Logging Error] Failed to send role delete log:', err.message);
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
        { name: '`/aio log`', value: 'Automatically creates a Category and 4 logging channels: Voice, Message, Server, Member (Admins only).' },
        { name: '`/testwelcome`', value: 'Simulates a join welcome event in the welcome channel (Admins only).' },
        { name: '`/kick @user [reason]`', value: 'Kicks a user from the server (requires Kick Members permission).' },
        { name: '`/ban @user [reason]`', value: 'Bans a user from the server (requires Ban Members permission).' },
        { name: '`/addrole @user @role`', value: 'Adds a role to a user (requires Manage Roles permission).' }
      )
      .setColor(isNaN(embedColor) ? 0xffffff : embedColor)
      .setFooter({ text: 'MIMI | Moderation & Welcome Bot' });

    await interaction.reply({ embeds: [helpEmbed] });
  }

  // 2. AIO LOG SUBCOMMAND (Category and channel creation + Database saving)
  else if (commandName === 'aio') {
    const subcommand = interaction.options.getSubcommand();
    
    if (subcommand === 'log') {
      if (!interaction.member.permissions.has(PermissionFlagsBits.Administrator)) {
        return interaction.reply({ content: '❌ Only administrators can use this command!', ephemeral: true });
      }

      await interaction.deferReply({ ephemeral: true });

      try {
        const guild = interaction.guild;
        console.log(`[Setup] Initiating log channel setup for guild: ${guild.name} (${guild.id})`);

        // 1. Create the MIMI Logs Category
        const category = await guild.channels.create({
          name: 'MIMI Logs',
          type: ChannelType.GuildCategory,
          permissionOverwrites: [
            {
              id: guild.roles.everyone.id,
              deny: [PermissionFlagsBits.ViewChannel] // Hide logs from normal users
            }
          ]
        });

        // 2. Create the 4 logging channels inside the category
        const voiceChannel = await guild.channels.create({
          name: '🔊-voice-logs',
          type: ChannelType.GuildText,
          parent: category.id
        });

        const messageChannel = await guild.channels.create({
          name: '💬-message-logs',
          type: ChannelType.GuildText,
          parent: category.id
        });

        const serverChannel = await guild.channels.create({
          name: '⚙️-server-logs',
          type: ChannelType.GuildText,
          parent: category.id
        });

        const memberChannel = await guild.channels.create({
          name: '👥-member-logs',
          type: ChannelType.GuildText,
          parent: category.id
        });

        // 3. Save IDs in database (devu.db or PostgreSQL)
        await saveGuildLogs(guild.id, {
          voice_log_channel_id: voiceChannel.id,
          message_log_channel_id: messageChannel.id,
          server_log_channel_id: serverChannel.id,
          member_log_channel_id: memberChannel.id
        });

        const successEmbed = new EmbedBuilder()
          .setTitle('⚙️ Logging Setup Complete')
          .setDescription('Successfully created log channels under **MIMI Logs** category and updated database!')
          .addFields(
            { name: 'Voice Logs', value: `<#${voiceChannel.id}>`, inline: true },
            { name: 'Message Logs', value: `<#${messageChannel.id}>`, inline: true },
            { name: 'Server Logs', value: `<#${serverChannel.id}>`, inline: true },
            { name: 'Member Logs', value: `<#${memberChannel.id}>`, inline: true }
          )
          .setColor(0x57f287)
          .setFooter({ text: 'Logs have been locked. Only Admins can view this category.' });

        await interaction.editReply({ embeds: [successEmbed] });
      } catch (err) {
        console.error('[Setup Error] Failed to complete log setup:', err);
        await interaction.editReply({ content: `❌ Failed to set up logging channels: ${err.message}` });
      }
    }
  }

  // 3. TESTWELCOME COMMAND
  else if (commandName === 'testwelcome') {
    if (!interaction.member.permissions.has(PermissionFlagsBits.Administrator)) {
      return interaction.reply({ content: '❌ Only administrators can use this command!', ephemeral: true });
    }

    await interaction.reply({ content: '🔄 Simulating member join welcome event...', ephemeral: true });
    client.emit('guildMemberAdd', interaction.member);
  }

  // 4. KICK COMMAND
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

  // 5. BAN COMMAND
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

  // 6. ADDROLE COMMAND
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

// Database Initialization & Login
const token = process.env.DISCORD_TOKEN;
if (!token || token === 'your_discord_bot_token_here') {
  console.error('[Discord Error] Please set a valid DISCORD_TOKEN in your environment variables.');
} else {
  // Initialize Database first, then login bot
  initDb()
    .then(() => {
      client.login(token);
    })
    .catch(err => {
      console.error('[Startup Error] Failed to initialize database. Bot was not started:', err.message);
    });
}
