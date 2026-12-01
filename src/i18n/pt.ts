import type { Dictionary } from "./types";

// Said on the loading screen and again on the screens after it: written once.
const tag = "MW — Sede / 001";
const lightSite = "Site leve";

export const pt: Dictionary = {
  loading: {
    tag,
    lightSite,
    languages: "Idioma",
    loading: "Carregando a sede",
    ready: "A sede está pronta",
    preparing: "Preparando",
    downloading: (received, total) => `Baixando o prédio · ${received} de ${total} MB`,
    raising: "Erguendo o prédio",
    compiling: "Preparando os materiais",
    reflecting: "Capturando os reflexos",
    done: "Tudo no lugar. Pode entrar.",
    enter: "Entrar",
    progress: "Carregamento da sede",
    slow: "Este navegador está desenhando sem a placa de vídeo: a sede vai andar devagar. No site leve o mesmo trabalho abre na hora.",
  },
  noscript: {
    before: "A sede da MilWeb é um prédio 3D interativo e precisa de JavaScript para funcionar. O mesmo estúdio está a um clique em",
    after: ".",
  },
  meta: {
    title: "Sede MilWeb",
    description: "Entre na sede da MilWeb: um prédio 3D explorável onde vivem os projetos, o laboratório e o fundador do estúdio.",
  },

  brand: {
    place: "Sede",
    tag,
    lightSite,
  },
  scene: {
    label: "Vista 3D em tempo real da sede da MilWeb",
  },

  select: {
    stage: "Protótipo · Estágio 03",
    stageName: "Jogador",
    title: "Escolha quem entra",
    start: "Entrar na sede",
    tour: "Vistas do prédio",
    provisional:
      "Elenco provisório: modelos substitutos, ainda não é a arte final. Os personagens do próprio estúdio entram depois.",
    name: {
      label: "Como quer ser chamado?",
      placeholder: "Seu nome",
      hint: "Opcional. Fica só neste navegador: é como a recepção vai chamar você.",
    },
  },
  characters: {
    rafa: { line: "Camiseta clara, jeans escuro, tênis laranja." },
    nina: { line: "Blusa escura, calça clara, sapato laranja." },
  },

  zones: {
    grounds: "Arredores",
    plaza: "Praça",
    stairs: "Escadaria",
    terrace: "Terraço",
    portal: "Portal",
    reception: "Recepção",
    lift: "Elevador",
    projects: "Projetos",
    media: "Mídia",
    sketches: "Sala de rascunho",
    lab: "Laboratório",
    office: "Escritório",
  },
  menu: {
    open: "Menu",
    character: "Personagem",
    provisional: "Modelo substituto, ainda não é a arte final.",
    change: "Trocar de personagem",
    controls: "Controles",
    floors: "Ir direto a um andar",
    networks: "Redes",
    visitor: (name, character) => `${name}, como ${character}`,
  },
  controls: {
    actions: {
      move: "andar",
      run: "correr",
      look: "olhar e virar",
      zoom: "aproximar / afastar",
      use: "usar",
      sound: "som",
    },
    keyboard: {
      move: "W A S D",
      run: "Shift",
      look: "Mouse",
      zoom: "Rolar",
      use: "E",
      sound: "M",
    },
    touch: {
      move: "Direcional",
      run: "Direcional até a borda",
      look: "Arrastar a tela",
      use: "Botão Usar",
    },
    stick: "Direcional de movimento: arraste para andar, leve até a borda para correr",
    pointer: {
      free: "Clique na cena para virar com o mouse",
      held: "Esc solta o cursor",
    },
  },

  graphics: {
    open: "Gráficos",
    title: "Qualidade gráfica",
    options: {
      auto: { label: "Automática", note: "pelo aparelho" },
      low: { label: "Baixa", note: "resolução reduzida" },
      medium: { label: "Média", note: "reflexos na praça" },
      high: { label: "Alta", note: "resolução total" },
    },
    tiers: { low: "baixa", medium: "média", high: "alta" },
    running: (tier) => `em uso: ${tier}`,
    override: (tier) => `Definida pela URL: ${tier}`,
    stats: (fps, pixelRatio) => `${fps === null ? "medindo" : `${fps} fps`} · ${pixelRatio}× pixels`,
  },

  tour: {
    title: "Vistas do prédio",
    back: "Voltar",
    views: "Vistas do exterior",
    previous: "Vista anterior",
    next: "Próxima vista",
  },
  shots: {
    approach: { title: "Chegada", note: "O eixo da praça, de onde o visitante chega" },
    threshold: { title: "Soleira", note: "Pela escadaria até o vestíbulo de aço; as portas respondem" },
    terrace: { title: "Sob o arco", note: "Ao longo do terraço, com a pedra inclinada por cima e o saguão ao lado" },
    signage: { title: "O nome", note: "As letras com halo de luz no muro de pedra, e a asa subindo atrás" },
    monolith: { title: "As três massas", note: "A asa, o arco e a laje, vistos do canto da praça" },
  },

  error: {
    label: "Algo deu errado",
    headline: {
      asset: "O prédio não chegou.",
      renderer: "A cena parou.",
      "context-lost": "A placa de vídeo derrubou a cena.",
    },
    reason: {
      building: "Não foi possível carregar o modelo do prédio.",
      lighting: "Não foi possível carregar a iluminação do prédio.",
      character: "Não foi possível carregar o modelo do personagem.",
      world: "Não foi possível montar o mundo.",
      warmup: "O prédio carregou, mas a placa de vídeo não conseguiu prepará-lo.",
      crash: "A cena 3D parou de repente.",
      memory: "O navegador pegou de volta a memória de vídeo. Recarregar a cena resolve.",
    },
    retry: "Tentar de novo",
  },
  fallback: {
    message:
      "Este navegador não consegue desenhar o prédio em 3D: o WebGL 2 está desligado ou não existe neste aparelho. Todo o trabalho do estúdio está no site leve.",
    open: "Abrir o site leve",
    tip: "Dica — ative a aceleração de hardware e recarregue",
  },
  notFound: {
    title: "Andar não encontrado",
    label: "Erro 404",
    message: "Este andar não está na planta. O endereço pode ter mudado, ou nunca foi construído.",
    back: "Voltar à entrada",
    home: "Sede MilWeb — voltar à entrada",
    studio: "MilWeb — estúdio de tecnologia criativa",
  },
  interact: {
    key: "E",
    button: "Usar",
    prompts: {
      lift: "Escolher o andar",
      reception: "Falar com a recepção",
      memorial: "Ler a frase",
      exhibit: "Ver este projeto",
      clip: "Passar este filme",
      contact: "Falar com o Rick",
      social: "Abrir",
    },
    stopFilm: "Parar o filme",
    close: "Fechar",
  },
  floors: {
    projects: { name: "Projetos", line: "Sites comerciais, landing pages e o CRM da casa." },
    media: { name: "Mídia", line: "Vídeos que o Rick criou e produziu em código, quadro a quadro." },
    sketches: { name: "Sala de rascunho", line: "Conceitos e estudos: ideias levadas até o fim sem cliente pedindo." },
    lab: { name: "Laboratório", line: "Experimentos e tecnologias fora do comum." },
    office: { name: "Escritório", line: "A mesa do Rick. Um projeto começa aqui: com uma conversa." },
  },
  lift: {
    title: "Para qual andar?",
    ground: "Térreo",
    groundLine: "Recepção, memorial e a praça.",
    here: "você está aqui",
    level: (number) => `Andar ${number}`,
    groundMark: "T",
    up: "Subindo",
    down: "Descendo",
    failed: "O andar não carregou. Confira a conexão e tente de novo.",
  },
  walls: {
    concept: "Conceito não oficial",
    client: "Cliente real",
    idle: "Escolha um filme nas paredes",
  },
  memorial: {
    title: "Memorial",
    quote:
      "Acho que todo mundo neste país deveria aprender a programar um computador, deveria aprender uma linguagem de computador, porque isso ensina a pensar.",
    original:
      "I think everybody in this country should learn how to program a computer, should learn a computer language, because it teaches you how to think.",
    author: "Steve Jobs",
    source: "Entrevista a Robert X. Cringely, 1995",
    note: "Dita em 1995, numa entrevista gravada por Robert X. Cringely para a série de TV “Triumph of the Nerds” e lançada inteira, anos depois, como “Steve Jobs: The Lost Interview”. Tradução livre; o original vem logo abaixo.",
  },
  sentences: {
    turing: {
      quote: "Só conseguimos ver um pouco adiante, mas já vemos ali muita coisa que precisa ser feita.",
      original: "We can only see a short distance ahead, but we can see plenty there that needs to be done.",
      author: "Alan Turing",
      source: "“Computing Machinery and Intelligence”, 1950",
      note: "É a frase que encerra o artigo “Computing Machinery and Intelligence”, publicado na revista Mind em outubro de 1950: o texto que propôs o jogo da imitação, hoje chamado teste de Turing. Tradução livre; o original vem logo abaixo.",
    },
    ng: {
      quote:
        "Assim como a eletricidade transformou quase tudo há 100 anos, hoje tenho dificuldade em pensar num setor que a IA não vá transformar nos próximos anos.",
      original:
        "Just as electricity transformed almost everything 100 years ago, today I actually have a hard time thinking of an industry that I don’t think AI will transform in the next several years.",
      author: "Andrew Ng",
      source: "Stanford Graduate School of Business, 2017",
      note: "Dita numa palestra à comunidade da Stanford Graduate School of Business e publicada pela escola em 11 de março de 2017, no texto “Andrew Ng: Why AI Is the New Electricity”. Tradução livre; o original vem logo abaixo.",
    },
    huang: {
      quote: "Você não vai perder o emprego para uma IA; vai perder para alguém que usa IA.",
      original: "You’re not going to lose your job to an AI, but you’re going to lose your job to someone who uses AI.",
      author: "Jensen Huang",
      source: "Milken Institute Global Conference, 2025",
      note: "Dita por Jensen Huang, fundador e CEO da Nvidia, na Global Conference do Milken Institute, em 6 de maio de 2025. Tradução livre; o original vem logo abaixo.",
    },
  },
  reception: {
    title: "Recepção",
    greeting: (name, visitor) =>
      `${visitor ? `Boas-vindas à MilWeb, ${visitor}.` : "Boas-vindas à MilWeb."} Meu nome é ${name}. Cada andar guarda uma parte do trabalho do Rick.`,
    hello: (name, visitor) => `${visitor ? `Olá, ${visitor}!` : "Olá!"} Sou a ${name}. Venha até o balcão que eu mostro o prédio.`,
    directory: "O que há em cada andar",
    way: "Os elevadores ficam à direita de quem entra. Dentro da cabine, é só escolher o andar.",
  },
  exhibit: {
    problem: "O problema",
    result: "O que foi entregue",
    stack: "Tecnologia",
    visit: "Abrir o site",
    caseStudy: "Ver o caso completo no site leve",
    concept: "Estudo de conceito, não oficial: feito por conta própria, sem vínculo com os donos da marca.",
    client: (name) => `Cliente: ${name}`,
    unnamedClient: "Trabalho para cliente",
  },
  contact: {
    title: "Fale com o Rick",
    lead: "Conte o que o seu negócio precisa. A resposta vem do próprio Rick, com uma proposta por escrito.",
    whatsapp: "Conversar no WhatsApp",
    message: (visitor) =>
      `Olá, Rick! ${visitor ? `Meu nome é ${visitor}. ` : ""}Vim da sede da MilWeb e quero conversar sobre um projeto.`,
    email: "Escrever um e-mail",
    linkedin: "LinkedIn",
    github: "GitHub",
    delivers: "O que a MilWeb entrega",
  },
  social: {
    networks: {
      github: { name: "GitHub", lead: "Veja o meu código.", line: "Projetos, repositórios e experimentos.", action: "Abrir o perfil" },
      youtube: { name: "YouTube", lead: "Assista ao canal.", line: "Vídeos feitos em código, quadro a quadro.", action: "Abrir o canal" },
      instagram: { name: "Instagram", lead: "Acompanhe o estúdio.", line: "Projetos entregues e o trabalho em andamento.", action: "Abrir o perfil" },
      whatsapp: {
        name: "WhatsApp",
        lead: "Fale direto com o Rick.",
        line: "Conte o que o seu negócio precisa. A resposta vem dele.",
        action: "Iniciar a conversa",
      },
      linkedin: { name: "LinkedIn", lead: "Conheça a trajetória.", line: "Experiência, formação e contato profissional.", action: "Abrir o perfil" },
    },
    soon: "Endereço a caminho",
    newTab: "abre em outra aba",
  },
  host: {
    hello: (visitor) => `${visitor ? `Olá, ${visitor}!` : "Olá!"} Sou o Rick. Chegue até a mesa: um projeto começa com uma conversa.`,
  },
  index: {
    title: "O que há no prédio",
    intro: "Esta página é um prédio em 3D para percorrer. Tudo o que ele mostra está também aqui, em texto, andar por andar.",
    light: "Ver o site sem 3D",
    watch: "Assistir ao vídeo",
  },
  sound: { label: "Som", on: "ligado", off: "desligado" },
  film: {
    playing: (title) => `Em cartaz: ${title}`,
  },
};
