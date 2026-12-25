
require("dotenv").config();

const fs = require("fs");
const path = require("path");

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

if (!BOT_TOKEN) {
  throw new Error("Missing Discord bot token.");
}

for (const [key, value] of Object.entries(CONFIG)) {
  if (!value) {
    throw new Error(`Missing environment variable: ${key}`);
  }
}

// ==========================================
// MEMBER COUNT STORAGE
// ==========================================

const DATA_DIRECTORY = path.join(__dirname, "data");
const DATA_FILE = path.join(DATA_DIRECTORY, "member-count.json");

let memberData = null;

function saveMemberData() {
  fs.mkdirSync(DATA_DIRECTORY, { recursive: true });

  const tempFile = `${DATA_FILE}.tmp`;

  fs.writeFileSync(
    tempFile,
    JSON.stringify(memberData, null, 2),
    "utf8"
  );

  fs.renameSync(tempFile, DATA_FILE);
}

function loadMemberData(guild) {
  fs.mkdirSync(DATA_DIRECTORY, { recursive: true });

  if (fs.existsSync(DATA_FILE)) {
    memberData = JSON.parse(
      fs.readFileSync(DATA_FILE, "utf8")
    );

    if (
      !Number.isInteger(memberData.count) ||
      !Array.isArray(memberData.countedMemberIds) ||
      !Array.isArray(memberData.welcomedMemberIds)
    ) {
      throw new Error("Member count data is invalid.");
    }

    console.log("EXISTING MEMBER COUNT DATA LOADED.");
    console.log(`CURRENT COUNT: ${memberData.count}`);

    return;
  }

  // INITIALIZE WITH EVERYONE CURRENTLY IN THE SERVER.
  const existingMembers = guild.members.cache.map(
    member => member.id
  );

  memberData = {
    count: existingMembers.length,
    startingCount: existingMembers.length,
    countedMemberIds: existingMembers,
    welcomedMemberIds: []
  };

  saveMemberData();

  console.log("MEMBER COUNT INITIALIZED.");
  console.log(`STARTING COUNT: ${memberData.startingCount}`);
}

// Assign a number only once per Discord user.
function assignMemberNumber(memberId) {
  if (memberData.countedMemberIds.includes(memberId)) {
    return null;
  }

  memberData.count += 1;
  memberData.countedMemberIds.push(memberId);

  saveMemberData();

  console.log(`NEW MEMBER NUMBER: #${memberData.count}`);

  return memberData.count;
}

function hasReceivedWelcome(memberId) {
  return memberData.welcomedMemberIds.includes(memberId);
}

function markWelcomeSent(memberId) {
  if (!hasReceivedWelcome(memberId)) {
    memberData.welcomedMemberIds.push(memberId);
    saveMemberData();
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

// Prevent two simultaneous verification clicks from
// assigning the same number or sending duplicate welcomes.
const verificationLocks = new Set();

// ==========================================
// STARTUP
// ==========================================

client.once("ready", async () => {
  console.log("========================================");
  console.log(`ASHENFORD ONLINE: ${client.user.tag}`);
  console.log("========================================");

  try {
    const guild = await client.guilds.fetch(CONFIG.GUILD_ID);

    // Fetch the full member list before initializing.
    await guild.members.fetch();

    loadMemberData(guild);

    console.log("----------------------------------------");
    console.log(`SERVER: ${guild.name}`);
    console.log(`TOTAL MEMBERS: ${guild.memberCount}`);
    console.log(`STARTING COUNT: ${memberData.startingCount}`);
    console.log(`CURRENT COUNT: ${memberData.count}`);
    console.log("----------------------------------------");
    console.log(`VERIFY CHANNEL: ${CONFIG.VERIFY_CHANNEL_ID}`);
    console.log(`WELCOME CHANNEL: ${CONFIG.WELCOME_CHANNEL_ID}`);
    console.log(`MEMBER ROLE: ${CONFIG.ASHENFOLK_ROLE_ID}`);
    console.log("========================================");

  } catch (error) {
    console.error("STARTUP INITIALIZATION ERROR:", error);
  }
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

async function sendWelcomeMessage(member, memberNumber) {
  console.log("----------------------------------------");
  console.log("PREPARING WELCOME MESSAGE...");
  console.log(`MEMBER: ${member.user.tag}`);

  const channel = await client.channels.fetch(
    CONFIG.WELCOME_CHANNEL_ID
  );

  if (!channel || channel.type !== ChannelType.GuildText) {
    throw new Error("Welcome channel not found or invalid.");
  }

  const botMember = await member.guild.members.fetchMe();
  const permissions = channel.permissionsFor(botMember);

  const requiredPermissions = [
    PermissionsBitField.Flags.ViewChannel,
    PermissionsBitField.Flags.SendMessages,
    PermissionsBitField.Flags.EmbedLinks
  ];

  const missingPermissions = requiredPermissions.filter(
    permission => !permissions || !permissions.has(permission)
  );

  if (missingPermissions.length > 0) {
    throw new Error(
      `Missing welcome channel permissions: ${missingPermissions.join(", ")}`
    );
  }

  const memberDescription = memberNumber
    ? `You are Ashenford member **#${memberNumber}**.`
    : `You're one of the original members of Ashenford!`;

  const embed = new EmbedBuilder()
    .setColor(0x8B78B8)
    .setTitle("A New Member Has Arrived!")
    .setDescription(
      `Welcome, ${member}!\n\n` +
      "**Welcome to Ashenford!**\n\n" +
      "We're glad to have you here. Enjoy your stay!\n\n" +
      memberDescription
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

  markWelcomeSent(member.id);

  console.log("WELCOME MESSAGE SENT SUCCESSFULLY!");
  console.log(`MEMBER NUMBER: ${memberNumber || "EXISTING MEMBER"}`);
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

    const userId = interaction.user.id;

    if (verificationLocks.has(userId)) {
      await interaction.editReply(
        "Your verification is already being processed. Please wait."
      );
      return;
    }

    verificationLocks.add(userId);

    try {
      const guild = interaction.guild;

      if (!guild || guild.id !== CONFIG.GUILD_ID) {
        throw new Error("Incorrect server or invalid guild configuration.");
      }

      if (!memberData) {
        throw new Error("Member counting system is not initialized.");
      }

      // FETCH MEMBER
      const member = await guild.members.fetch(userId);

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
      const alreadyVerified = member.roles.cache.has(role.id);

      if (!alreadyVerified) {
        await member.roles.add(
          role,
          "Completed Ashenford verification"
        );

        console.log(`ROLE ASSIGNED: ${member.user.tag}`);
      }

      // ASSIGN MEMBER NUMBER
      const memberNumber = assignMemberNumber(member.id);

      // SEND WELCOME ONLY ONCE
      if (!hasReceivedWelcome(member.id)) {
        try {
          await sendWelcomeMessage(member, memberNumber);

          await interaction.editReply(
            "Verification successful! You now have access to Ashenford. Welcome!"
          );

        } catch (welcomeError) {
          console.error("WELCOME MESSAGE ERROR:", welcomeError);

          await interaction.editReply(
            "Your Ashenfolk role is confirmed, but the welcome message could not be sent. Please contact an administrator."
          );
        }

      } else {
        await interaction.editReply(
          alreadyVerified
            ? "You're already verified. Welcome back!"
            : "Verification successful! You now have access to Ashenford."
        );
      }

    } catch (error) {
      console.error("VERIFICATION ERROR:", error);

      await interaction.editReply(
        "Verification failed. Please contact an administrator."
      );

    } finally {
      verificationLocks.delete(userId);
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
