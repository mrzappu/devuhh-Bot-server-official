require('dotenv').config();
const { EmbedBuilder } = require('discord.js');

// Mock a guild member object
const mockMember = {
  id: '123456789012345678',
  user: {
    username: 'zenoxbroi',
    tag: 'zenoxbroi#0000',
    displayAvatarURL: ({ dynamic, size }) => 'https://images.unsplash.com/photo-1511367461989-f85a21fda167?w=256&h=256&fit=crop'
  },
  guild: {
    memberCount: 41
  }
};

function generateMockWelcome(member) {
  const chatChannelId = process.env.CHAT_CHANNEL_ID || '111111111111111111';
  const rulesChannelId = process.env.RULES_CHANNEL_ID || '222222222222222222';
  
  const defaultFallbackBanner = 'https://cdn.discordapp.com/attachments/1530906875133038633/1538915235342196766/10qz0qp.png';
  const bannerUrl = process.env.PUBLIC_URL 
    ? `${process.env.PUBLIC_URL.replace(/\/$/, '')}/banner.png` 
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

  return {
    content: `<@${member.id}>`,
    embeds: [welcomeEmbed.toJSON()]
  };
}

console.log('=== SIMULATED WELCOME MESSAGE PAYLOAD ===');
const payload = generateMockWelcome(mockMember);
console.log(JSON.stringify(payload, null, 2));
console.log('=========================================');
console.log('\n[Success] Mock welcome payload generated successfully!');
console.log(`- Mention: ${payload.content}`);
console.log(`- Author: ${payload.embeds[0].author.name}`);
console.log(`- Thumbnail URL: ${payload.embeds[0].thumbnail.url}`);
console.log(`- Banner Image URL: ${payload.embeds[0].image.url}`);
console.log(`- Footer: ${payload.embeds[0].footer.text}`);
console.log(`- Color: #${payload.embeds[0].color.toString(16).padStart(6, '0')}`);
