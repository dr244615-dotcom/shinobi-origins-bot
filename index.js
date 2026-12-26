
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
  TextInputStyle,
  ChannelType,
  PermissionFlagsBits
} = require("discord.js");

const fs = require("fs");

const client = new Client({
  intents: [GatewayIntentBits.Guilds]
});

const FILE = "./characters.json";

function loadData() {
  try {
    if (!fs.existsSync(FILE)) return {};
    return JSON.parse(fs.readFileSync(FILE, "utf8"));
  } catch {
    return {};
  }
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
    .setDescription("Consulta sua ficha ninja"),

  new SlashCommandBuilder()
    .setName("configurar-servidor")
    .setDescription("Cria a estrutura do Shinobi Origins RP")
];

client.once("ready", async () => {
  console.log(`${client.user.tag} está online!`);

  await client.application.commands.set(
    commands.map(c => c.toJSON()),
    process.env.GUILD_ID
  );

  console.log("Comandos registrados!");
});

async function criarCanal(guild, nome, tipo, categoria) {
  let canal = guild.channels.cache.find(
    c => c.name === nome && c.type === tipo
  );

  if (canal) {
    if (canal.parentId !== categoria.id) {
      await canal.setParent(categoria.id);
    }
    return canal;
  }

  return guild.channels.create({
    name: nome,
    type: tipo,
    parent: categoria.id
  });
}

async function criarCategoria(guild, nome, privado = false) {
  let categoria = guild.channels.cache.find(
    c => c.name === nome && c.type === ChannelType.GuildCategory
  );

  if (categoria) return categoria;

  const permissions = [];

  if (privado) {
    permissions.push({
      id: guild.roles.everyone.id,
      deny: [PermissionFlagsBits.ViewChannel]
    });

    const staffId = process.env.STAFF_ROLE_ID;

    if (staffId) {
      permissions.push({
        id: staffId,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ReadMessageHistory
        ]
      });
    }
  }

  return guild.channels.create({
    name: nome,
    type: ChannelType.GuildCategory,
    permissionOverwrites: permissions
  });
}

async function configurarServidor(guild) {
  await guild.channels.fetch();

  const info = await criarCategoria(guild, "INFORMAÇÕES");
  const vila = await criarCategoria(guild, "VILA");
  const staff = await criarCategoria(guild, "STAFF", true);
  const voz = await criarCategoria(guild, "VOZ");

  const textos = [
    ["regras", info],
    ["avisos", info],
    ["como-jogar", info],
    ["criar-personagem", info],
    ["geral", vila],
    ["konoha", vila],
    ["kirigakure", vila],
    ["sunagakure", vila],
    ["missoes", vila],
    ["treinamentos", vila],
    ["staff", staff],
    ["analise-de-fichas", staff],
    ["punicoes", staff]
  ];

  for (const [nome, categoria] of textos) {
    await criarCanal(
      guild,
      nome,
      ChannelType.GuildText,
      categoria
    );
  }

  await criarCanal(
    guild,
    "call",
    ChannelType.GuildVoice,
    voz
  );

  await criarCanal(
    guild,
    "missoes",
    ChannelType.GuildVoice,
    voz
  );

  await criarCanal(
    guild,
    "staff",
    ChannelType.GuildVoice,
    voz
  );
}

client.on("interactionCreate", async interaction => {
  const data = loadData();

  if (interaction.isChatInputCommand()) {

    if (interaction.commandName === "configurar-servidor") {
      if (!interaction.memberPermissions?.has(
        PermissionFlagsBits.ManageChannels
      )) {
        return interaction.reply({
          content: "Você precisa da permissão Gerenciar canais.",
          ephemeral: true
        });
      }

      await interaction.deferReply({ ephemeral: true });

      try {
        await configurarServidor(interaction.guild);

        return interaction.editReply(
          "🍃 Servidor Shinobi Origins RP organizado com sucesso!"
        );
      } catch (error) {
        console.error(error);
        return interaction.editReply(
          "Não consegui criar todos os canais. Confira as permissões do bot."
        );
      }
    }

    if (interaction.commandName === "painel-fichas") {
      const embed = new EmbedBuilder()
        .setTitle("⚔️ SHINOBI ORIGINS RP")
        .setDescription(
          "Crie sua ficha ninja!\n\n" +
          "• Apenas 1 personagem por jogador.\n" +
          "• A ficha precisa ser aprovada pela staff."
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
          { name: "Rank", value: ficha.rank },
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

      if (
        !roleId ||
        !interaction.member.roles.cache.has(roleId)
      ) {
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

    await interaction.guild.channels.fetch();

    let channel = interaction.guild.channels.cache.find(
      c => c.name === "analise-de-fichas"
    );

    if (!channel && process.env.STAFF_CHANNEL_ID) {
      channel = await client.channels.fetch(
        process.env.STAFF_CHANNEL_ID
      ).catch(() => null);
    }

    if (!channel || !channel.isTextBased()) {
      return interaction.reply({
        content: "Canal de análise de fichas não encontrado.",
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
        { name: "Rank", value: ficha.rank }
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

