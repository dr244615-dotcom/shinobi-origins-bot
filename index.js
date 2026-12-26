
const {
  Client,
  GatewayIntentBits,
  REST,
  Routes,
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle
} = require("discord.js");

const fs = require("fs");

const client = new Client({
  intents: [GatewayIntentBits.Guilds]
});

const FILE = "./characters.json";

function loadData() {
  if (!fs.existsSync(FILE)) return {};
  return JSON.parse(fs.readFileSync(FILE, "utf8"));
}

function saveData(data) {
  fs.writeFileSync(FILE, JSON.stringify(data, null, 2));
}

const commands = [
  new SlashCommandBuilder()
    .setName("painel-fichas")
    .setDescription("Abre o painel de criação de personagens"),

  new SlashCommandBuilder()
    .setName("minha-ficha")
    .setDescription("Consulta sua ficha ninja")
];

client.once("ready", async () => {
  console.log(`${client.user.tag} está online!`);

  await client.application.commands.set(
    commands.map(c => c.toJSON()),
    process.env.GUILD_ID
  );
});

client.on("interactionCreate", async interaction => {
  const data = loadData();

  if (interaction.isChatInputCommand()) {

    if (interaction.commandName === "painel-fichas") {
      const embed = new EmbedBuilder()
        .setTitle("⚔️ SHINOBI ORIGINS RP")
        .setDescription(
          "Crie sua ficha ninja!\n\n" +
          "• Apenas 1 personagem por jogador.\n" +
          "• A ficha precisa ser aprovada pela staff.\n" +
          "• As informações devem respeitar o jogo."
        )
        .setColor("#2875D0");

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("criar_ficha")
          .setLabel("Criar personagem")
          .setStyle(ButtonStyle.Primary)
      );

      return interaction.reply({
        embeds: [embed],
        components: [row]
      });
    }

    if (interaction.commandName === "minha-ficha") {
      const ficha = data[interaction.user.id];

      if (!ficha) {
        return interaction.reply({
          content: "Você ainda não possui uma ficha.",
          ephemeral: true
        });
      }

      const embed = new EmbedBuilder()
        .setTitle("📜 Sua ficha ninja")
        .addFields(
          { name: "Personagem", value: ficha.nome },
          { name: "Vila", value: ficha.vila },
          { name: "Bloodline", value: ficha.bloodline },
          { name: "Elementos", value: ficha.elementos },
          { name: "Nível / Rank", value: ficha.rank },
          { name: "Status", value: ficha.status }
        )
        .setColor("#2875D0");

      return interaction.reply({
        embeds: [embed],
        ephemeral: true
      });
    }
  }

  if (interaction.isButton()) {

    if (interaction.customId === "criar_ficha") {
      if (data[interaction.user.id]) {
        return interaction.reply({
          content: "Você já possui uma ficha registrada!",
          ephemeral: true
        });
      }

      const modal = new ModalBuilder()
        .setCustomId("ficha_modal")
        .setTitle("Ficha Shinobi");

      const campos = [
        ["nome", "Nome do personagem"],
        ["vila", "Vila escolhida"],
        ["bloodline", "Bloodlines (até 2)"],
        ["elementos", "Elementos (até 2)"],
        ["rank", "Nível e Rank comprovados"]
      ];

      modal.addComponents(
        ...campos.map(([id, label]) =>
          new ActionRowBuilder().addComponents(
            new TextInputBuilder()
              .setCustomId(id)
              .setLabel(label)
              .setStyle(TextInputStyle.Short)
              .setRequired(true)
              .setMaxLength(100)
          )
        )
      );

      return interaction.showModal(modal);
    }

    if (
      interaction.customId.startsWith("aprovar:") ||
      interaction.customId.startsWith("rejeitar:")
    ) {
      const roleId = process.env.STAFF_ROLE_ID;

      if (!roleId || !interaction.member.roles.cache.has(roleId)) {
        return interaction.reply({
          content: "Apenas a staff pode analisar fichas.",
          ephemeral: true
        });
      }

      const [acao, userId] = interaction.customId.split(":");
      const ficha = data[userId];

      if (!ficha || ficha.status !== "Pendente") {
        return interaction.reply({
          content: "Esta ficha já foi analisada ou não existe.",
          ephemeral: true
        });
      }

      ficha.status = acao === "aprovar"
        ? "Aprovada"
        : "Rejeitada";

      saveData(data);

      await interaction.update({
        content: `Ficha ${ficha.status.toLowerCase()} pela staff.`,
        embeds: [],
        components: []
      });

      return interaction.followUp({
        content: `A ficha de ${ficha.nome} foi ${ficha.status.toLowerCase()}.`,
        ephemeral: true
      });
    }
  }

  if (interaction.isModalSubmit()) {
    if (interaction.customId !== "ficha_modal") return;

    if (data[interaction.user.id]) {
      return interaction.reply({
        content: "Você já possui uma ficha registrada!",
        ephemeral: true
      });
    }

    const channel = await client.channels.fetch(
      process.env.STAFF_CHANNEL_ID
    ).catch(() => null);

    if (!channel || !channel.isTextBased()) {
      return interaction.reply({
        content: "Canal da staff não configurado corretamente.",
        ephemeral: true
      });
    }

    const ficha = {
      nome: interaction.fields.getTextInputValue("nome"),
      vila: interaction.fields.getTextInputValue("vila"),
      bloodline: interaction.fields.getTextInputValue("bloodline"),
      elementos: interaction.fields.getTextInputValue("elementos"),
      rank: interaction.fields.getTextInputValue("rank"),
      status: "Pendente"
    };

    data[interaction.user.id] = ficha;
    saveData(data);

    const embed = new EmbedBuilder()
      .setTitle("📋 Nova ficha para análise")
      .addFields(
        { name: "Jogador", value: `<@${interaction.user.id}>` },
        { name: "Personagem", value: ficha.nome },
        { name: "Vila", value: ficha.vila },
        { name: "Bloodline", value: ficha.bloodline },
        { name: "Elementos", value: ficha.elementos },
        { name: "Nível / Rank", value: ficha.rank }
      )
      .setColor("#F1C40F");

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`aprovar:${interaction.user.id}`)
        .setLabel("Aprovar")
        .setStyle(ButtonStyle.Success),

      new ButtonBuilder()
        .setCustomId(`rejeitar:${interaction.user.id}`)
        .setLabel("Rejeitar")
        .setStyle(ButtonStyle.Danger)
    );

    await channel.send({
      embeds: [embed],
      components: [row]
    });

    return interaction.reply({
      content: "Sua ficha foi enviada para análise da staff!",
      ephemeral: true
    });
  }
});

client.login(process.env.DISCORD_TOKEN);
