
require("dotenv").config();

// ==========================================
// ASHENFORD DISCORD BOT
// Compatible with FadeHost environment variables
// discord.js v14
// ==========================================

const {
  Client,
  GatewayIntentBits,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
  PermissionsBitField,
  ChannelType
} = require("discord.js");

// ==========================================
// CONFIGURATION
// ==========================================

// FadeHost supports multiple token variable names.
// Use whichever one is available.
const BOT_TOKEN =
  process.env.BOT_TOKEN ||
  process.env.DISCORD_BOT_TOKEN ||
  process.env.DISCORD_TOKEN ||
  process.env.TOKEN;

const CONFIG = {
  GUILD_ID: process.env.GUILD_ID,
  VERIFY_CHANNEL_ID: process.env.VERIFY_CHANNEL_ID,
  WELCOME_CHANNEL_ID: process.env.WELCOME_CHANNEL_ID,
  ASHENFOLK_ROLE_ID: process.env.ASHENFOLK_ROLE_ID,
  WELCOME_GIF_URL: process.env.WELCOME_GIF_URL
};

// CLIENT_ID is intentionally NOT required here.
// It is only needed when registering slash commands.

if (!BOT_TOKEN) {
  throw new Error(
    "Missing bot token. Configure BOT_TOKEN or DISCORD_TOKEN in hosting environment."
  );
}

for (const [key, value] of Object.entries(CONFIG)) {
  if (!value) {
    throw new Error(`Missing environment variable: ${key}`);
  }
}

// ==========================================
// DISCORD CLIENT
// ==========================================

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers
  ]
});

// ==========================================
// STARTUP
// ==========================================

client.once("ready", () => {
  console.log("========================================");
  console.log(`ASHENFORD ONLINE: ${client.user.tag}`);
  console.log("========================================");

  console.log("CONNECTED SERVERS:");

  client.guilds.cache.forEach(guild => {
    console.log(`Server: ${guild.name}`);
    console.log(`Server ID: ${guild.id}`);
  });

  console.log("----------------------------------------");
  console.log(`VERIFY CHANNEL: ${CONFIG.VERIFY_CHANNEL_ID}`);
  console.log(`WELCOME CHANNEL: ${CONFIG.WELCOME_CHANNEL_ID}`);
  console.log(`MEMBER ROLE: ${CONFIG.ASHENFOLK_ROLE_ID}`);
  console.log("========================================");
});

// ==========================================
// VERIFICATION PANEL
// ==========================================

async function postVerificationPanel() {
  const channel = await client.channels.fetch(
    CONFIG.VERIFY_CHANNEL_ID
  );

  if (!channel || channel.type !== ChannelType.GuildText) {
    throw new Error("Verification channel not found or invalid.");
  }

  const embed = new EmbedBuilder()
    .setColor(0x8B78B8)
    .setTitle("Welcome to Ashenford!")
    .setDescription(
      "Before accessing Ashenford, please verify yourself.\n\n" +
      "Click the button below to receive your **Ashenfolk** role and unlock the server.\n\n" +
      "Verification is quick and takes only one click."
    )
    .setFooter({
      text: "ASHENFORD • MEMBER VERIFICATION"
    });

  const button = new ButtonBuilder()
    .setCustomId("ashenford_verify")
    .setLabel("Verify Me")
    .setEmoji("🛡️")
    .setStyle(ButtonStyle.Success);

  const row = new ActionRowBuilder()
    .addComponents(button);

  await channel.send({
    embeds: [embed],
    components: [row]
  });

  console.log("VERIFICATION PANEL POSTED.");
}

// ==========================================
// WELCOME MESSAGE
// ==========================================

async function sendWelcomeMessage(member) {
  console.log("----------------------------------------");
  console.log("PREPARING WELCOME MESSAGE...");
  console.log(`MEMBER: ${member.user.tag}`);
  console.log(`TARGET CHANNEL: ${CONFIG.WELCOME_CHANNEL_ID}`);

  const channel = await client.channels.fetch(
    CONFIG.WELCOME_CHANNEL_ID
  );

  if (!channel || channel.type !== ChannelType.GuildText) {
    throw new Error("Welcome channel not found or invalid.");
  }

  const botMember = await member.guild.members.fetchMe();
  const permissions = channel.permissionsFor(botMember);

  if (!permissions) {
    throw new Error("Could not check welcome channel permissions.");
  }

  const requiredPermissions = [
    PermissionsBitField.Flags.ViewChannel,
    PermissionsBitField.Flags.SendMessages,
    PermissionsBitField.Flags.EmbedLinks
  ];

  const missingPermissions = requiredPermissions.filter(
    permission => !permissions.has(permission)
  );

  if (missingPermissions.length > 0) {
    throw new Error(
      `Missing welcome channel permissions: ${missingPermissions.join(", ")}`
    );
  }

  const embed = new EmbedBuilder()
    .setColor(0x8B78B8)
    .setTitle("A New Member Has Arrived!")
    .setDescription(
      `Welcome, ${member}!\n\n` +
      "**Welcome to Ashenford!**\n\n" +
      "We're glad to have you here. Enjoy your stay!\n\n" +
      `You are member **#${member.guild.memberCount}**.`
    )
    .setImage(CONFIG.WELCOME_GIF_URL)
    .setFooter({
      text: "ASHENFORD • OFFICIAL COMMUNITY"
    })
    .setTimestamp();

  await channel.send({
    content: `Everyone, please welcome ${member}!`,
    embeds: [embed],
    allowedMentions: {
      users: [member.id]
    }
  });

  console.log("WELCOME MESSAGE SENT SUCCESSFULLY!");
  console.log(`WELCOME MEMBER: ${member.user.tag}`);
  console.log("----------------------------------------");
}

// ==========================================
// INTERACTION HANDLER
// ==========================================

client.on("interactionCreate", async interaction => {

  // ----------------------------------------
  // SETUP VERIFICATION COMMAND
  // ----------------------------------------

  if (interaction.isChatInputCommand()) {
    if (interaction.commandName === "setup-verification") {
      await interaction.deferReply({
        flags: MessageFlags.Ephemeral
      });

      try {
        await postVerificationPanel();

        await interaction.editReply(
          "Ashenford verification panel posted successfully!"
        );

      } catch (error) {
        console.error("PANEL ERROR:", error);

        await interaction.editReply(
          "Could not post the verification panel. Check bot permissions."
        );
      }
    }

    return;
  }

  // ----------------------------------------
  // VERIFY BUTTON
  // ----------------------------------------

  if (
    interaction.isButton() &&
    interaction.customId === "ashenford_verify"
  ) {
    await interaction.deferReply({
      flags: MessageFlags.Ephemeral
    });

    try {
      const guild = interaction.guild;

      if (!guild || guild.id !== CONFIG.GUILD_ID) {
        throw new Error("Incorrect server or invalid guild configuration.");
      }

      // FETCH MEMBER
      const member = await guild.members.fetch(
        interaction.user.id
      );

      // FETCH ASHENFOLK ROLE
      const role = await guild.roles.fetch(
        CONFIG.ASHENFOLK_ROLE_ID
      );

      if (!role) {
        throw new Error("Ashenfolk role was not found.");
      }

      // CHECK BOT PERMISSIONS
      const botMember = await guild.members.fetchMe();

      if (!botMember.permissions.has(
        PermissionsBitField.Flags.ManageRoles
      )) {
        throw new Error("Bot is missing Manage Roles permission.");
      }

      if (
        botMember.roles.highest.comparePositionTo(role) <= 0
      ) {
        throw new Error(
          "Role hierarchy error. Move Ashenford Bot above Ashenfolk."
        );
      }

      // ASSIGN ROLE
      if (!member.roles.cache.has(role.id)) {
        await member.roles.add(
          role,
          "Completed Ashenford verification"
        );

        console.log(`ROLE ASSIGNED: ${member.user.tag}`);
      } else {
        console.log(`ROLE ALREADY EXISTS: ${member.user.tag}`);
      }

      // SEND WELCOME MESSAGE
      try {
        await sendWelcomeMessage(member);

        await interaction.editReply(
          "Verification successful! You now have access to Ashenford. Your welcome message has been posted!"
        );

      } catch (welcomeError) {
        console.error("WELCOME MESSAGE ERROR:", welcomeError);

        await interaction.editReply(
          "Your Ashenfolk role is confirmed, but the welcome message could not be sent. Please contact an administrator."
        );
      }

    } catch (error) {
      console.error("VERIFICATION ERROR:", error);

      await interaction.editReply(
        "Verification failed. Please contact an administrator."
      );
    }
  }
});

// ==========================================
// LOGIN
// ==========================================

client.login(BOT_TOKEN).catch(error => {
  console.error("DISCORD LOGIN FAILED:", error);
  process.exit(1);
});
