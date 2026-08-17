# MIMI Discord Welcome Bot

A Discord bot that sends a beautifully styled welcome message (including user avatar thumbnail, rules/chat channel links, and a custom banner image) when a new member joins.

Built in **Node.js** with `discord.js` v14, featuring an integrated **Express** server to serve the banner statically and bind to a port for free hosting on **Render**.

---

## Features
- **Auto Welcome**: Sends an embed welcoming users, highlighting their username, and listing channels.
- **Top-Right Profile Avatar**: Automatically pulls the joining member's avatar and displays it on the top-right of the welcome embed.
- **Persistent Banner Image**: Express serves the `banner.png` directly, preventing broken image links caused by Discord's expiring attachment URLs.
- **Test Command (`!testwelcome`)**: Server administrators can type `!testwelcome` in any text channel to simulate a member join event and verify formatting.

---

## 🛠️ Step-by-Step Discord Portal Setup

1. **Create an Application**:
   - Go to the [Discord Developer Portal](https://discord.com/developers/applications).
   - Click **New Application**, name it **MIMI**, and click **Create**.

2. **Retrieve Your Token**:
   - Go to the **Bot** tab on the left.
   - Click **Add Bot** and confirm.
   - Click **Reset Token**, copy the token, and save it. (This goes into `DISCORD_TOKEN` in your `.env` file).

3. **CRITICAL: Enable Gateway Intents**:
   - Scroll down to the **Privileged Gateway Intents** section on the **Bot** page.
   - **Toggle ON** the **Server Members Intent** (also toggle **Presence Intent** and **Message Content Intent**).
   - *If Server Members Intent is disabled, the bot will never fire the join event.*
   - Click **Save Changes**.

4. **Invite Your Bot**:
   - Go to the **OAuth2** tab, then select **URL Generator**.
   - Under **Scopes**, select `bot`.
   - Under **Bot Permissions**, select:
     - `Send Messages`
     - `Embed Links`
     - `Read Message History`
     - `Use Slash Commands` (optional)
   - Copy the generated URL at the bottom and open it in a browser to invite the bot to your server.

---

## 💻 Local Installation & Setup

1. Make sure you have [Node.js](https://nodejs.org/) installed.
2. In the project folder, open your terminal and run:
   ```bash
   npm install
   ```
3. Edit the `.env` file and replace the placeholder values with your actual bot token and Discord channel IDs (you can get channel IDs by right-clicking a channel in Discord and selecting **Copy Channel ID** after enabling Developer Mode in Discord settings).
4. Run the bot locally:
   ```bash
   npm start
   ```

---

## 🚀 How to Host on Render (Free)

Render is an excellent platform to host this bot for free.

1. **Upload your code to GitHub**:
   - Create a private or public repository on GitHub.
   - Commit and push all files **except** your `.env` file (which contains sensitive tokens).

2. **Deploy to Render**:
   - Log in to [Render](https://render.com/).
   - Click **New +** and select **Web Service**.
   - Connect your GitHub repository.
   - Choose a name (e.g., `mimi-welcome-bot`).
   - Leave the Environment as **Node**.
   - Set the **Build Command** to:
     ```bash
     npm install
     ```
   - Set the **Start Command** to:
     ```bash
     npm start
     ```
   - Scroll down and click **Advanced** -> **Add Environment Variable** to add your secrets:
     - `DISCORD_TOKEN` = `(your Discord bot token)`
     - `WELCOME_CHANNEL_ID` = `(your welcome channel ID)`
     - `CHAT_CHANNEL_ID` = `(your chat channel ID)`
     - `RULES_CHANNEL_ID` = `(your rules channel ID)`
     - `PORT` = `3000` (Render binds to this automatically)
     - `PUBLIC_URL` = `(your Render Web Service URL, e.g., https://mimi-welcome-bot.onrender.com)`
       *Note: You can get your Render URL from the top of the Render dashboard after initiating the deployment, then update this variable once it is created.*
   - Select the **Free** instance type.
   - Click **Create Web Service**.

3. Once deployed, the Express server will handle Render's health checks to keep the bot alive, and serve `banner.png` statically at your Render URL.
