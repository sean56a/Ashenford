
require("dotenv").config();

const {
  REST,
  Routes,
  SlashCommandBuilder,
  PermissionFlagsBits
} = require("discord.js");

const required = ["BOT_TOKEN", "CLIENT_ID", "GUILD_ID"];

for (const key of required) {
  if (!process.env[key]) {
    throw new Error(`Missing ${key} in .env`);
  }
}

const commands = [
  new SlashCommandBuilder()
    .setName("setup-verification")
    .setDescription("Post the Ashenford verification panel.")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .toJSON()
];

const rest = new REST({ version: "10" }).setToken(process.env.BOT_TOKEN);

async function deploy() {
  try {
    console.log("Registering Ashenford commands...");

    await rest.put(
      Routes.applicationGuildCommands(
        process.env.CLIENT_ID,
        process.env.GUILD_ID
      ),
      { body: commands }
    );

    console.log("Commands registered successfully!");
  } catch (error) {
    console.error("Command registration failed:", error);
    process.exitCode = 1;
  }
}

deploy();
