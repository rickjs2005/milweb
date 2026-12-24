/**
 * Films of Rick's own that the light site (projetos/milweb) does not show, shown on the media floor
 * after its films, in sections.
 *
 * 3 Dec 2026, morning: Rick asked for the ones that catch the eye most, and four came in (AI
 * Evolution, Cérebro × LLM, Fala comigo, the Vingadores scroll). 3 Dec 2026, afternoon, his words:
 * "colocar os vídeos do Gojinho Dev nele também e vídeos do MilWeb também, também os vídeos de
 * música de IA, todos os vídeos que a gente já fez" — every finished film there is.
 *
 *   - Some carry somebody else's material, which each says, with its credit, and which the room
 *     labels as an unofficial piece: the Vingadores films (a fan's site about Marvel's film), the
 *     Ultron and Barba Negra edits (scenes of Marvel's and Toei's, and other people's TikTok
 *     edits — the Barba Negra one with a song by O Rappa), and the films that turn a song's lyrics
 *     into code (the songs are other artists').
 *   - Not here: the Halloween film, whose finished file is no longer on this machine; the
 *     Vingadores film v4, a shorter cut of the v5 that is here; rehearsals and captures.
 *
 * 3 Dec 2026, evening, his words: "você está esquecendo de colocar os vídeos com áudio também,
 * acho essa sala de mídia tinha [que] passar ideia que sei fazer edição de vídeos". So:
 *   - the lyrics films play with their song, laid from the moment each spec says the song starts
 *     in the app (`t0`), as the app would (remotion-video/out/…-com-musica.mp4);
 *   - the films found outside projetos/ come in too (`~/` is the home folder): the sites filmed a
 *     minute each (Videos/TERRAL), the reels and short ads in Downloads and OneDrive;
 *   - the approved pieces whose files were gone are rendered again (SiteImporta, Auditoria,
 *     Amateur) or joined again from their parts (the showreel, which, seen at two frames a
 *     second, shows the logistics site as "Logistics demo" and no other name); the Binance film
 *     is its captioned cut, with its sound;
 *   - not here: the Milo comic with two footballers' faces (real people's likeness), the Mike
 *     Wazowski song (somebody else's meme, only cropped), screen recordings with the desktop in
 *     them, five-second tests of a video model, and other people's videos kept as references.
 *
 * Each is written from nothing but what its own folder says of it — the piece's notes, its README,
 * its title-and-description file, the words it says aloud, what it shows. `source` is under
 * projetos/, or under the home folder when it starts with `~/`. A machine without it keeps the
 * film made from it before (public/portfolio/films); one without either leaves the film out.
 *
 * 15 Dec 2026, his words: "vamos organizar nossos videos no milweb sede. adiciona os videos que
 * forem feitos agora. ai já tem criar uma seção para cada um tipo esse são edit,esse são
 * comercial,esses são apresentação de projeto, esses são divulgação e etc". So:
 *   - the programme is in parts by what kind of film each is, no longer by whose it is: edits,
 *     commercials made for a client, projects shown, MilWeb's own ads, explainers, and the films
 *     made in code. Whose it is (MilWeb's, the Gojinho Dev channel's, nobody's) is `brand`, which
 *     the Creator Station still reads to put each film under a channel;
 *   - the films finished since 3 Dec came in: the headquarters' own (how it was made, for TikTok
 *     and Reels in two versions and for YouTube, and the four Reels of its floors), the Reels in
 *     the Minas Gerais accent (the site, the HQ, Kavita Drones), the "caso Xerex" series, the HQ
 *     for the Gojinho Dev channel and the Christmas tree made in code. None of them had Rick's
 *     verdict yet when they came in; the first cut of the YouTube one, which he turned down, is
 *     not here (it was made over: this is the second).
 * The list below is not in the programme's order: content:sync puts it in order, by part.
 *
 * 15 Dec 2026: a brief Rick pasted and approved ("sim") turns the room into a Central
 * Audiovisual: five categories by what a film is for (SECTIONS), the three channel cards of the
 * south wall replaced by a panel for each, and for each film what it is for, which networks it
 * was made for, when it was finished and where it was posted (FACTS, below the list). Where a
 * film went into two categories, the first was kept: the Xerex series with the edits (Rick calls
 * them edits), the films made in code with Edits & Motion, the headquarters' Reels with the
 * commercials, the YouTube film of the headquarters with the making-of.
 */
type Words = { pt: string; en: string; es: string };

/**
 * The parts of the programme, in the order they are shown: the five categories of the Central
 * Audiovisual (15 Dec 2026), by what each film is for. Edits & Motion, Presentations,
 * Commercial & Advertising, Content & Social, Behind the scenes & Experiments.
 */
export const SECTIONS = ["edits", "apresentacoes", "comercial", "social", "bastidores"] as const;
export type FilmSection = (typeof SECTIONS)[number];

/** A network a film was made for, or posted on. */
export type Platform = "youtube" | "instagram" | "tiktok";
/** Where and when a film was posted, as a record of Rick's says so. Nothing is posted that no record shows. */
export interface Posting {
  readonly on: Platform;
  readonly account: string;
  /** The day, as "2026-12-13". */
  readonly date: string;
}

/** Whose film it is: MilWeb's, the Gojinho Dev channel's, or nobody's (a site filmed, a film made in code). */
export type FilmBrand = "milweb" | "gojinho" | null;

/** The light site's own films are films made in code (motion), and nobody's brand. */
export const LIGHT_SECTION: FilmSection = "edits";

export interface ExtraFilm {
  readonly slug: string;
  readonly section: FilmSection;
  readonly brand: FilmBrand;
  readonly source: string;
  readonly title: Words;
  readonly description: Words;
  readonly tags: readonly string[];
  /** Its poster: a frame of the film, this far into it (a fraction of its length). */
  readonly poster: number;
  /**
   * Three frames that tell what the film goes through, in order (seconds into it): a sketch's
   * notebook shows them under its film, each a way into it from there (22 Dec 2026).
   */
  readonly moments?: readonly number[];
  /** The part of those frames that is shown (x, y, width, height, as fractions): a phone filmed in the middle of a wide picture. */
  readonly closeUp?: readonly [number, number, number, number];
  /** A fan's piece about somebody else's film, brand or song: the wall, the boards and the bar say so. */
  readonly unofficial: boolean;
}

const same = (text: string): Words => ({ pt: text, en: text, es: text });

const STUDY: Words = {
  pt: "Projeto de estudo, sem vínculo com a Marvel ou a Disney.",
  en: "A study project, not affiliated with Marvel or Disney.",
  es: "Proyecto de estudio, sin vínculo con Marvel ni Disney.",
};
/** A lyrics film: the song is laid from `start` ("0:40"), where its spec says it comes in. */
const lyric = (song: string, artist: string, start: string): Words => ({
  pt: `A letra de “${song}” (${artist}) digitada como código no tempo do canto, com a câmera colada no cursor; no fim ela se afasta e mostra o código inteiro. Com a música a partir de ${start}.`,
  en: `The lyrics of “${song}” (${artist}) typed as code in time with the singing, the camera close on the cursor; at the end it draws back to show the whole code. With the song from ${start}.`,
  es: `La letra de “${song}” (${artist}) tecleada como código al ritmo del canto, con la cámara pegada al cursor; al final se aleja y muestra el código entero. Con la música desde ${start}.`,
});

/**
 * A site filmed for a minute (Videos/TERRAL, 30 Jul–1 Aug 2026): a scroll recorded off the screen
 * and fitted to the minute (the files are FFmpeg's; the Terral notes, in the projects folder
 * C--Users-rickj-projetos-terral, say that one's scroll was driven by Puppeteer). Silent, as they
 * were made.
 */
const siteFilm = (name: string): Words => ({
  pt: `O site ${name} de ponta a ponta em um minuto: a rolagem gravada da tela e montada no tempo. Sem trilha.`,
  en: `The ${name} site end to end in one minute: its scroll recorded off the screen and cut to time. No soundtrack.`,
  es: `El sitio ${name} de punta a punta en un minuto: el scroll grabado de la pantalla y montado a tiempo. Sin banda sonora.`,
});

export const EXTRA_FILMS: readonly ExtraFilm[] = [
  {
    // remotion-video/src/ai-evolution/AIEvolutionVideo.tsx, its comment.
    slug: "ai-evolution",
    section: "edits",
    brand: null,
    source: "midia/_producao/remotion-video/out/ai-evolution.mp4",
    title: same("AI Evolution"),
    description: {
      pt: "Dos primeiros cálculos binários ao olho digital: sete cenas que nunca cortam, cada uma explode ou converge onde a anterior parou.",
      en: "From the first binary sums to the digital eye: seven scenes that never cut, each bursting or converging where the last one stopped.",
      es: "De los primeros cálculos binarios al ojo digital: siete escenas que nunca cortan; cada una explota o converge donde terminó la anterior.",
    },
    tags: ["Remotion", "React", "SVG"],
    poster: 0.94,
    unofficial: false,
  },
  {
    // remotion-video/src/cerebro-llm/README.md.
    slug: "cerebro-llm",
    section: "social",
    brand: null,
    source: "midia/_producao/remotion-video/out/cerebro-llm/cerebro-llm.mp4",
    title: { pt: "Cérebro × LLM", en: "Brain × LLM", es: "Cerebro × LLM" },
    description: {
      pt: "Documentário de bolso sobre o paralelo entre o cérebro humano e os modelos de linguagem, narrado, com a tokenização de verdade de uma frase.",
      en: "A pocket documentary on the parallel between the human brain and language models, with a sentence's real tokenization. Narrated in Portuguese.",
      es: "Un documental de bolsillo sobre el paralelo entre el cerebro humano y los modelos de lenguaje, con la tokenización real de una frase. Narrado en portugués.",
    },
    tags: ["Remotion", "Kokoro", "whisper.cpp"],
    // Its title card while the line under it is still one word: a moment later the line runs off the frame.
    poster: 0.02,
    unofficial: false,
  },
  {
    // remotion-video, branch reels-marketing: src/notebook/props.ts and .tts/narrate.py (v4, 13 Aug 2026).
    slug: "fala-comigo",
    section: "apresentacoes",
    brand: "milweb",
    source: "midia/_producao/remotion-video/out/notebook-showcase.mp4",
    title: { pt: "Fala comigo", en: "Talk to me", es: "Habla conmigo" },
    description: {
      pt: "A MilWeb num notebook em 3D: o site abrindo, o orçamento montado até cair no WhatsApp, a nota que o Google dá ao vivo e projetos entregues. O site como era em agosto de 2026.",
      en: "MilWeb on a 3D laptop: the site opening, a quote put together until it lands on WhatsApp, the score Google gives it live, and delivered projects. The site as it was in August 2026. Narrated in Portuguese.",
      es: "MilWeb en un portátil en 3D: el sitio abriéndose, el presupuesto armado hasta llegar a WhatsApp, la nota que Google le da en vivo y proyectos entregados. El sitio como era en agosto de 2026. Narrado en portugués.",
    },
    tags: ["Remotion", "React Three Fiber", "Kokoro"],
    poster: 0.3,
    unofficial: false,
  },
  {
    // remotion-video/src/showreel (PortfolioShowreel, commit 4087cb1 "peça final renderizada",
    // 4 Sep 2026): joined again on 3 Dec 2026 from its twelve parts with sound
    // (.tmp-render/showreel-voz), the final file being gone. Seen at two frames a second: the
    // logistics site reads "Logistics demo" all through.
    slug: "showreel",
    section: "apresentacoes",
    brand: "milweb",
    source: "midia/_producao/remotion-video/out/milweb-portfolio-showreel-vertical.mp4",
    title: { pt: "Eu fiz todos eles", en: "I made all of them", es: "Los hice todos" },
    description: {
      pt: "“Os sites mais absurdos que você vai ver hoje — e espera até ver o último”: uma logística que vira experiência interativa, um filme sobre café, tecnologia agrícola sem cara de site corporativo… e todos têm uma coisa em comum. Showreel narrado, com trilha e efeitos feitos em código. Entre os sites, um conceito não oficial do Real Madrid.",
      en: "“The most absurd sites you'll see today — and wait for the last one”: logistics turned into an interactive experience, a film about coffee, farm technology that doesn't look corporate… and they all have one thing in common. A narrated showreel, its score and effects made in code. Among the sites, an unofficial Real Madrid concept. Narrated in Portuguese.",
      es: "“Los sitios más absurdos que vas a ver hoy — y espera a ver el último”: una logística que se vuelve experiencia interactiva, una película sobre café, tecnología agrícola sin cara de sitio corporativo… y todos tienen algo en común. Showreel narrado, con banda sonora y efectos hechos en código. Entre los sitios, un concepto no oficial del Real Madrid. Narrado en portugués.",
    },
    tags: ["Remotion", "Kokoro"],
    poster: 0.74,
    unofficial: false,
  },
  {
    // kavita-comercial/README.md (v2).
    slug: "kavita-comercial",
    section: "comercial",
    brand: "milweb",
    source: "midia/_producao/kavita-comercial/entrega/kavita-comercial-v2.mp4",
    title: same("Kavita Drones · comercial"),
    description: {
      pt: "Comercial vertical de 60 s: por que considerar um drone agrícola, por que comprar da Kavita, onde encontrar as cinco unidades e como usar o site. Com vídeos da própria Kavita e trechos do vídeo da DJI do T55.",
      en: "A 60-second vertical commercial: why consider a farm drone, why buy from Kavita, where its five stores are and how to use its site. With Kavita's own footage and excerpts of DJI's T55 video. Narrated in Portuguese.",
      es: "Comercial vertical de 60 s: por qué considerar un dron agrícola, por qué comprar en Kavita, dónde están sus cinco tiendas y cómo usar el sitio. Con vídeos de la propia Kavita y fragmentos del vídeo de DJI del T55. Narrado en portugués.",
    },
    tags: ["Remotion", "Kokoro", "Playwright", "FFmpeg"],
    poster: 0.12,
    unofficial: false,
  },
  // The three below are remotion-video's SiteImporta, Auditoria and Amateur (commit 7147dcb, 15 Aug
  // 2026; milweb-video-studio lists them among the pieces of his already approved), rendered again
  // on 3 Dec 2026, their files being gone. Their words are what they say.
  {
    slug: "site-importa",
    section: "comercial",
    brand: "milweb",
    source: "midia/_producao/remotion-video/out/milweb/site-importa.mp4",
    title: { pt: "Site importa", en: "A site matters", es: "El sitio importa" },
    description: {
      pt: "“O principal é ter um site: é a única coisa que está sob o seu domínio.” Um trecho real do podcast @codigoearte — a voz e a abertura são dele — cortado em motion graphics, com legenda palavra por palavra e o milweb.com.br como prova.",
      en: "“What matters most is having a site: it's the one thing that is yours.” A real excerpt of the @codigoearte podcast — the voice and the opening are theirs — cut into motion graphics, with word-by-word captions and milweb.com.br as the proof. In Portuguese.",
      es: "“Lo principal es tener un sitio: es lo único que está bajo tu dominio.” Un fragmento real del pódcast @codigoearte —la voz y la apertura son suyas— cortado en motion graphics, con subtítulos palabra por palabra y milweb.com.br como prueba. En portugués.",
    },
    tags: ["Remotion"],
    poster: 0.1,
    unofficial: false,
  },
  {
    slug: "auditoria",
    section: "comercial",
    brand: "milweb",
    source: "midia/_producao/remotion-video/out/milweb/auditoria-ao-vivo.mp4",
    title: { pt: "Auditoria ao vivo", en: "A live audit", es: "Auditoría en vivo" },
    description: {
      pt: "A nota que o próprio Google dá ao milweb.com.br, ao vivo, sem editar nada — o que ela quer dizer para quem abre o site — e o convite: comenta “auditoria” que eu mando a do seu de graça.",
      en: "The score Google itself gives milweb.com.br, live, nothing edited — what it means to whoever opens the site — and the offer: comment “auditoria” and get yours for free. Narrated in Portuguese.",
      es: "La nota que el propio Google le da a milweb.com.br, en vivo, sin editar nada —lo que significa para quien abre el sitio— y la invitación: comenta “auditoria” y te mando la tuya gratis. Narrado en portugués.",
    },
    tags: ["Remotion", "Kokoro"],
    poster: 0.2,
    unofficial: false,
  },
  {
    slug: "parece-amador",
    section: "comercial",
    brand: "milweb",
    source: "midia/_producao/remotion-video/out/milweb/parece-amador.mp4",
    title: { pt: "Parece amador", en: "It looks amateur", es: "Parece amateur" },
    description: {
      pt: "O cliente decide em três segundos se confia em você: um site lento ou malfeito parece amador e ele vai embora; um rápido e bem feito muda o julgamento antes de qualquer palavra.",
      en: "A client decides in three seconds whether to trust you: a slow or badly made site looks amateur and they leave; a fast, well-made one changes the verdict before a word is said. Narrated in Portuguese.",
      es: "El cliente decide en tres segundos si confía en ti: un sitio lento o mal hecho parece amateur y se va; uno rápido y bien hecho cambia el juicio antes de cualquier palabra. Narrado en portugués.",
    },
    tags: ["Remotion", "Kokoro"],
    poster: 0.1,
    unofficial: false,
  },
  {
    // Downloads, 2 Jul 2026: what it says (heard) and shows. Its opening is the Milo clip of
    // OneDrive/Imagens/milweb/milo_video_corrigido.mp4, made with a video model (Veo, by the
    // names of its takes); the rest is the Nexus Geek concept site, then MilWeb's mark.
    slug: "milo-nexus",
    section: "apresentacoes",
    brand: "milweb",
    source: "~/Downloads/milo_nexus_reel.mp4",
    title: { pt: "O Milo e o Nexus Geek", en: "Milo and Nexus Geek", es: "Milo y Nexus Geek" },
    description: {
      pt: "“Milo, o que você tá arrumando aí?” — “Nada não, só tô vendo os sites criados pela MilWeb.” O robô da MilWeb abre o reel e o site conceito Nexus Geek passa seção por seção: universo geek, heróis, séries, tech gear.",
      en: "“Milo, what are you up to there?” — “Nothing, just looking at the sites MilWeb made.” MilWeb's robot opens the reel and the Nexus Geek concept site goes by section by section: the geek universe, heroes, series, tech gear. In Portuguese.",
      es: "“Milo, ¿qué estás haciendo ahí?” — “Nada, solo miro los sitios que hizo MilWeb.” El robot de MilWeb abre el reel y el sitio conceptual Nexus Geek pasa sección por sección: universo geek, héroes, series, tech gear. En portugués.",
    },
    tags: ["Veo"],
    poster: 0.12,
    unofficial: true,
  },
  {
    // Downloads, 25 Jun 2026, named by its prompt ("Prompt Veo…"): what it says and shows.
    slug: "milweb-invisivel",
    section: "comercial",
    brand: "milweb",
    source: "~/Downloads/Prompt_Veo_PT_ou_EN_EN_costu.mp4",
    title: { pt: "Sem site, você fica invisível", en: "Without a site, you're invisible", es: "Sin sitio, eres invisible" },
    description: {
      pt: "Anúncio de dez segundos feito com IA: o concorrente aparece no Google, quem não tem site some; a MilWeb cria o site profissional — “me chama no direct”.",
      en: "A ten-second ad made with AI: the competitor shows up on Google, whoever has no site disappears; MilWeb builds the professional site — “message me”. In Portuguese.",
      es: "Anuncio de diez segundos hecho con IA: la competencia aparece en Google, quien no tiene sitio desaparece; MilWeb crea el sitio profesional — “escríbeme”. En portugués.",
    },
    tags: ["Veo"],
    poster: 0.1,
    unofficial: false,
  },
  {
    // Downloads, 24 Jun 2026, named by its prompt ("Narração: Enquanto muitos lojistas…").
    slug: "milweb-lojas",
    section: "comercial",
    brand: "milweb",
    source: "~/Downloads/Narração__Enquanto_muitos_loji.mp4",
    title: { pt: "Sua loja precisa de um site", en: "Your shop needs a site", es: "Tu tienda necesita un sitio" },
    description: {
      pt: "Anúncio narrado de dez segundos feito com IA, para lojistas que dependem só das redes sociais: catálogo organizado, mais credibilidade, ser encontrado no Google, vender mais.",
      en: "A ten-second narrated ad made with AI, for shopkeepers who rely on social media alone: an organised catalogue, more credibility, being found on Google, selling more. In Portuguese.",
      es: "Anuncio narrado de diez segundos hecho con IA, para comerciantes que dependen solo de las redes: catálogo ordenado, más credibilidad, aparecer en Google, vender más. En portugués.",
    },
    tags: ["Veo"],
    poster: 0.08,
    unofficial: false,
  },
  {
    // OneDrive/Vídeos/Clipchamp, Video Project 6 (10 Jun 2026): the takes of a video model
    // (Downloads, same day) cut with music for the iPhone shop.
    slug: "iphone-vinheta",
    section: "comercial",
    brand: "milweb",
    source: "~/OneDrive/Vídeos/Clipchamp/Video Project 6/Exports/Video Project 7.mp4",
    title: { pt: "Loja de iPhone · vinheta", en: "iPhone shop · ident", es: "Tienda de iPhone · cortinilla" },
    description: {
      pt: "Dez segundos para a Loja de iPhone: o aparelho gira no escuro, aparecem dois e um raio corre entre eles. Tomadas geradas com IA, montadas com música no Clipchamp.",
      en: "Ten seconds for the iPhone shop: the phone turns in the dark, two appear and a bolt runs between them. Takes made with AI, cut to music in Clipchamp.",
      es: "Diez segundos para la tienda de iPhone: el teléfono gira en la oscuridad, aparecen dos y un rayo corre entre ellos. Tomas hechas con IA, montadas con música en Clipchamp.",
    },
    tags: ["Veo", "Clipchamp"],
    poster: 0.85,
    unofficial: false,
  },
  {
    // milweb-conteudos/marcas/milweb/pecas/2026-11-27-tiktok-reels-vingadores-rolagem/peca.md (v5).
    slug: "vingadores-rolagem",
    section: "apresentacoes",
    brand: "milweb",
    source: "midia/_producao/milweb-conteudos/marcas/milweb/pecas/2026-11-27-tiktok-reels-vingadores-rolagem/vingadores-doomsday-v5.mp4",
    title: { pt: "Vingadores: o site inteiro", en: "Avengers: the whole site", es: "Vengadores: el sitio entero" },
    description: {
      pt: `“Fiz o site que a Marvel não fez”: o site conceito de Vingadores: Doutor Destino numa rolagem só, do topo ao rodapé, sem corte. ${STUDY.pt}`,
      en: `“I built the site Marvel didn't”: the Avengers: Doomsday concept site in a single scroll, top to bottom, without a cut. ${STUDY.en}`,
      es: `“Hice el sitio que Marvel no hizo”: el sitio conceptual de Vengadores: Doomsday en un solo scroll, de arriba abajo, sin cortes. ${STUDY.es}`,
    },
    tags: ["Next.js", "GSAP", "Playwright"],
    poster: 0.297,
    unofficial: true,
  },
  {
    // …-vingadores-doomsday/peca.md (v2).
    slug: "vingadores-cortes",
    section: "apresentacoes",
    brand: "milweb",
    source: "midia/_producao/milweb-conteudos/marcas/milweb/pecas/2026-11-27-tiktok-reels-vingadores-doomsday/vingadores-doomsday-v2.mp4",
    title: { pt: "Vingadores: o site em cortes", en: "Avengers: the site in cuts", es: "Vengadores: el sitio en cortes" },
    description: {
      pt: `O mouse arrasta e o Tony Stark vira o Victor von Doom, as duas Terras colidem e o dossiê do Destino abre: o site conceito em 20 s de cortes. Mudo: a música entra no app que publica. ${STUDY.pt}`,
      en: `The mouse drags and Tony Stark becomes Victor von Doom, the two Earths collide and Doom's file opens: the concept site in 20 seconds of cuts. Silent: the song is laid on in the app that posts it. ${STUDY.en}`,
      es: `El ratón arrastra y Tony Stark se vuelve Victor von Doom, las dos Tierras chocan y se abre el expediente de Doom: el sitio conceptual en 20 s de cortes. Mudo: la música entra en la app que lo publica. ${STUDY.es}`,
    },
    tags: ["Next.js", "GSAP", "Playwright"],
    poster: 0.06,
    unofficial: true,
  },
  {
    // …-vingadores-notebook/peca.md (v3).
    slug: "vingadores-notebook",
    section: "apresentacoes",
    brand: "milweb",
    source: "midia/_producao/milweb-conteudos/marcas/milweb/pecas/2026-11-27-tiktok-reels-vingadores-notebook/vingadores-doomsday-v3.mp4",
    title: { pt: "Vingadores: o site no notebook", en: "Avengers: the site on a laptop", es: "Vengadores: el sitio en el portátil" },
    description: {
      pt: `O site conceito posto na tela de um notebook filmado (vídeo de banco da Mixkit), numa tomada só, com a tela rastreada quadro a quadro. Mudo. ${STUDY.pt}`,
      en: `The concept site put on the screen of a filmed laptop (Mixkit stock footage), in one take, the screen tracked frame by frame. Silent. ${STUDY.en}`,
      es: `El sitio conceptual puesto en la pantalla de un portátil filmado (vídeo de banco de Mixkit), en una sola toma, con la pantalla rastreada cuadro a cuadro. Mudo. ${STUDY.es}`,
    },
    tags: ["Next.js", "Playwright", "Python"],
    poster: 0.4,
    unofficial: true,
  },
  {
    // …-vingadores-antes-depois/ (v1): its marks file and the film's own titles.
    slug: "vingadores-antes-depois",
    section: "apresentacoes",
    brand: "milweb",
    source: "midia/_producao/milweb-conteudos/marcas/milweb/pecas/2026-11-27-tiktok-reels-vingadores-antes-depois/vingadores-antes-depois-v1.mp4",
    title: { pt: "Vingadores: antes e depois", en: "Avengers: before and after", es: "Vengadores: antes y después" },
    description: {
      pt: `Antes, o site oficial do filme; depois, o redesign conceito, em cortes no ritmo de 120 batidas por minuto. Mudo. ${STUDY.pt}`,
      en: `Before, the film's official site; after, the concept redesign, in cuts at 120 beats a minute. Silent. ${STUDY.en}`,
      es: `Antes, el sitio oficial de la película; después, el rediseño conceptual, en cortes a 120 pulsos por minuto. Mudo. ${STUDY.es}`,
    },
    tags: ["Next.js", "GSAP", "Playwright"],
    poster: 0.5,
    unofficial: true,
  },
  {
    // Videos/TERRAL/terral-60s-master.mp4 (30 Jul 2026), the one of the three still there.
    slug: "terral-filme",
    section: "apresentacoes",
    brand: null,
    source: "~/Videos/TERRAL/terral-60s-master.mp4",
    title: same("Terral · 60 s"),
    description: siteFilm("Terral"),
    tags: ["Puppeteer", "FFmpeg"],
    poster: 0.05,
    unofficial: false,
  },
  {
    slug: "kavita-drones-filme",
    section: "apresentacoes",
    brand: null,
    source: "~/Videos/TERRAL/kavita-drones-60s-divulgacao.mp4",
    title: same("Kavita Drones · 60 s"),
    description: siteFilm("da Kavita Drones"),
    tags: ["FFmpeg"],
    poster: 0.1,
    unofficial: false,
  },
  {
    slug: "kavita-institucional-filme",
    section: "apresentacoes",
    brand: null,
    source: "~/Videos/TERRAL/kavita-institucional-60s-web.mp4",
    title: same("Kavita · 60 s"),
    description: siteFilm("institucional da Kavita"),
    tags: ["FFmpeg"],
    poster: 0.05,
    unofficial: false,
  },
  {
    slug: "atelier-vertex-filme",
    section: "apresentacoes",
    brand: null,
    source: "~/Videos/TERRAL/atelier-vertex-v2-60s-web.mp4",
    title: same("Atelier Vertex · 60 s"),
    description: siteFilm("Atelier Vertex"),
    tags: ["FFmpeg"],
    poster: 0.05,
    unofficial: false,
  },
  {
    slug: "aurex-timepieces-filme",
    section: "apresentacoes",
    brand: null,
    source: "~/Videos/TERRAL/aurex-timepieces-60s-web.mp4",
    title: same("Aurex Timepieces · 60 s"),
    description: siteFilm("Aurex Timepieces"),
    tags: ["FFmpeg"],
    poster: 0.2,
    unofficial: false,
  },
  {
    slug: "aurex-motors-filme",
    section: "apresentacoes",
    brand: null,
    source: "~/Videos/TERRAL/aurex-motors-60s-web.mp4",
    title: same("Aurex Motors · 60 s"),
    description: siteFilm("Aurex Motors"),
    tags: ["FFmpeg"],
    poster: 0.45,
    unofficial: false,
  },
  {
    slug: "rockverse-filme",
    section: "apresentacoes",
    brand: null,
    source: "~/Videos/TERRAL/rockverse-60s-web.mp4",
    title: same("Rockverse · 60 s"),
    description: siteFilm("Rockverse"),
    tags: ["FFmpeg"],
    poster: 0.05,
    unofficial: true,
  },
  {
    slug: "one-piece-filme",
    section: "apresentacoes",
    brand: null,
    source: "~/Videos/TERRAL/one-piece-site-60s-web.mp4",
    title: same("One Piece · 60 s"),
    description: siteFilm("conceito de One Piece"),
    tags: ["FFmpeg"],
    poster: 0.45,
    unofficial: true,
  },
  {
    // Downloads, 25 Jun 2026: the iPhone shop and its admin panel, recorded, with music.
    slug: "loja-iphone-filme",
    section: "apresentacoes",
    brand: null,
    source: "~/Downloads/202606251548.mp4",
    title: { pt: "Loja de iPhone · a loja e o painel", en: "iPhone shop · the shop and its panel", es: "Tienda de iPhone · la tienda y el panel" },
    description: {
      pt: "A Loja de iPhone por dentro, com música: a vitrine, os modelos, o carrinho que fecha no WhatsApp e o painel onde se cadastram produtos e estoque.",
      en: "Inside the iPhone shop, with music: the window, the models, the basket that closes on WhatsApp and the panel where products and stock are entered.",
      es: "La tienda de iPhone por dentro, con música: el escaparate, los modelos, el carrito que cierra en WhatsApp y el panel donde se cargan productos y stock.",
    },
    // Its file does not say what it was cut with: no tool is named rather than one guessed.
    tags: [],
    poster: 0.1,
    unofficial: false,
  },
  {
    // gojinho-voz/README.md and TITULO-E-DESCRICAO.md.
    slug: "gojinho-voz",
    section: "social",
    brand: "gojinho",
    source: "midia/_producao/gojinho-voz/entrega/gojinho-voz.mp4",
    title: { pt: "Como uma IA copia a sua voz", en: "How an AI copies your voice", es: "Cómo una IA copia tu voz" },
    description: {
      pt: "O Gojinho Dev explica, sem complicar, como uma inteligência artificial copia uma voz: o que ela analisa (timbre, sotaque, ritmo, pronúncia), como vira uma “receita digital” e como um modelo diz frases que a pessoa nunca disse — e o golpe que pode vir junto.",
      en: "Gojinho Dev explains, plainly, how an artificial intelligence copies a voice: what it analyses (timbre, accent, rhythm, pronunciation), how that becomes a “digital recipe” and how a model says sentences the person never said — and the scam that can come with it. Narrated in Portuguese.",
      es: "Gojinho Dev explica, sin complicar, cómo una inteligencia artificial copia una voz: qué analiza (timbre, acento, ritmo, pronunciación), cómo eso se vuelve una “receta digital” y cómo un modelo dice frases que la persona nunca dijo —y la estafa que puede venir con ella—. Narrado en portugués.",
    },
    tags: ["Remotion", "Kokoro", "FFmpeg"],
    poster: 0.42,
    unofficial: false,
  },
  {
    // gojinho-landing/README.md and entrega/TITULO-E-DESCRICAO.md.
    slug: "gojinho-landing",
    section: "social",
    brand: "gojinho",
    source: "midia/_producao/gojinho-landing/entrega/gojinho-landing.mp4",
    title: { pt: "Landing page: criar ficou fácil. E fazer funcionar?", en: "A landing page: easy to make. And to make work?", es: "Landing page: crearla es fácil. ¿Y que funcione?" },
    description: {
      pt: "O que é uma landing page, para que serve e o que faz uma funcionar: público certo, oferta clara, confiança e uma página rápida e fácil de usar.",
      en: "What a landing page is, what it is for and what makes one work: the right audience, a clear offer, trust, and a page that is quick and easy to use. Narrated in Portuguese.",
      es: "Qué es una landing page, para qué sirve y qué hace que funcione: el público correcto, una oferta clara, confianza y una página rápida y fácil de usar. Narrado en portugués.",
    },
    tags: ["Remotion", "Kokoro", "FFmpeg"],
    poster: 0.36,
    unofficial: false,
  },
  // The "caso Xerex" series (11 to 14 Dec 2026) opens the edits: the Gojinho Dev channel's most seen film.
  {
    // remotion-video/src/sherex (roteiro.json) and the memory of the piece: "quero apenas um
    // edit", Rick's words of 12 Dec. Clips of El Gato's live from the El Gato Clipadas channel.
    slug: "quem-e-o-xerex",
    section: "edits",
    brand: "gojinho",
    source: "midia/_producao/remotion-video/out/sherex/quem-e-o-xerex.mp4",
    title: { pt: "Quem é o Xerex?", en: "Who is Xerex?", es: "¿Quién es Xerex?" },
    description: {
      pt: "Caso Xerex, parte 1. Na live do El Gato, o robô que fazia o jogo dele avisou que um tal de Xerex estava comendo 28 gigas: era o ShareX, um programa de tirar print, e na pasta havia mais de oito mil prints, quase seis mil de um rato do jogo. Contado como investigação policial por um robô narrador, com os cortes reais da live (canal El Gato Clipadas).",
      en: "The Xerex case, part 1. On El Gato's live stream, the AI building his game warned that something called Xerex was eating 28 GB: it was ShareX, a screenshot tool, and its folder held over eight thousand screenshots, almost six thousand of a rat from the game. Told as a police investigation by a robot narrator, with real clips of the stream (El Gato Clipadas channel). In Portuguese.",
      es: "Caso Xerex, parte 1. En el directo de El Gato, la IA que hacía su juego avisó que un tal Xerex se estaba comiendo 28 gigas: era ShareX, un programa de capturas, y en su carpeta había más de ocho mil capturas, casi seis mil de una rata del juego. Contado como investigación policial por un robot narrador, con los cortes reales del directo (canal El Gato Clipadas). En portugués.",
    },
    tags: ["Remotion", "Kokoro", "FFmpeg"],
    poster: 0.3,
    unofficial: true,
  },
  {
    // remotion-video/src/tribunal (roteiro.json). Clips from Clipa El Prompt and dudu void.
    slug: "xerex-no-tribunal",
    section: "edits",
    brand: "gojinho",
    source: "midia/_producao/remotion-video/out/tribunal/xerex-no-tribunal.mp4",
    title: { pt: "O Xerex foi parar no tribunal", en: "The Xerex case goes to court", es: "El caso Xerex llega al tribunal" },
    description: {
      pt: "Caso Xerex, parte 2: o mesmo robô era o réu, a acusação e o juiz, e sobrou para o El Gato ser o advogado de defesa. No meio, uma ideia de verdade: o robô não faz o que você quis dizer, faz o que você escreveu. Com cortes da live (canais Clipa El Prompt e dudu void) e um robô narrador.",
      en: "The Xerex case, part 2: the same AI was the defendant, the prosecution and the judge, which left El Gato as counsel for the defence. In the middle, a real idea: the AI does not do what you meant, it does what you wrote. With clips of the stream (Clipa El Prompt and dudu void channels) and a robot narrator. In Portuguese.",
      es: "Caso Xerex, parte 2: la misma IA era la acusada, la fiscalía y el juez, y a El Gato le tocó ser el abogado defensor. En medio, una idea de verdad: la IA no hace lo que quisiste decir, hace lo que escribiste. Con cortes del directo (canales Clipa El Prompt y dudu void) y un robot narrador. En portugués.",
    },
    tags: ["Remotion", "Kokoro", "FFmpeg"],
    poster: 0.1,
    unofficial: true,
  },
  {
    // remotion-video/src/processo (roteiro.json). Clips from dudu void.
    slug: "xerex-o-processo",
    section: "edits",
    brand: "gojinho",
    source: "midia/_producao/remotion-video/out/processo/xerex-o-processo.mp4",
    title: { pt: "Caso Xerex: o processo", en: "The Xerex case: the lawsuit", es: "Caso Xerex: el juicio" },
    description: {
      pt: "Caso Xerex, parte 3: o robô do El Gato fez um jogo de Roblox, um fã lançou outro com a mesma ideia e ele quis processar. O robô acertou: pela lei de direito autoral, ideia não tem dono; o que tem dono é o que foi feito, o código, o desenho, a música. Com cortes do canal dudu void e um robô narrador.",
      en: "The Xerex case, part 3: El Gato's AI made a Roblox game, a fan put out another with the same idea, and he wanted to sue. The AI got it right: under copyright law an idea has no owner; what is owned is what was made, the code, the drawing, the music. With clips from the dudu void channel and a robot narrator. In Portuguese.",
      es: "Caso Xerex, parte 3: la IA de El Gato hizo un juego de Roblox, un fan lanzó otro con la misma idea y él quiso demandar. La IA acertó: según la ley de derechos de autor, una idea no tiene dueño; lo que tiene dueño es lo que se hizo, el código, el dibujo, la música. Con cortes del canal dudu void y un robot narrador. En portugués.",
    },
    tags: ["Remotion", "Kokoro", "FFmpeg"],
    poster: 0.7,
    unofficial: true,
  },
  {
    // remotion-video/src/vorcaro (roteiro.json). Clips from the JvGm45 channel (the live itself is not on YouTube).
    slug: "xerex-o-dedo-duro",
    section: "edits",
    brand: "gojinho",
    source: "midia/_producao/remotion-video/out/vorcaro/xerex-o-dedo-duro.mp4",
    title: { pt: "Caso Xerex: o robô dedo-duro", en: "The Xerex case: the AI that told on him", es: "Caso Xerex: la IA soplona" },
    description: {
      pt: "Caso Xerex, parte 4: ao vivo, o robô do El Gato disse que a única regra dele era não montar banco do Vorcaro e, quando o El Gato negou, respondeu “foi ontem na live, gato”. Depois explicou por que tinha recusado o CDB de 150% ao ano: pirâmide, mesmo “leve”, é crime. No meio, uma ideia de verdade: para a IA, o que está na conversa pode ser usado. Com cortes do canal JvGm45 e um robô narrador.",
      en: "The Xerex case, part 4: live on stream, El Gato's AI said its one rule was not to build a Vorcaro bank and, when he denied ever asking, answered “it was on yesterday's stream, gato”. Then it explained why it had turned down a 150%-a-year deposit: a pyramid scheme, even a “light” one, is a crime. In the middle, a real idea: to an AI, whatever is in the conversation can be used. With clips from the JvGm45 channel and a robot narrator. In Portuguese.",
      es: "Caso Xerex, parte 4: en directo, la IA de El Gato dijo que su única regla era no montar un banco como el de Vorcaro y, cuando él lo negó, respondió “fue ayer en el directo, gato”. Después explicó por qué había rechazado un CDB al 150% anual: una pirámide, aunque sea “ligera”, es delito. En medio, una idea de verdad: para la IA, lo que está en la conversación se puede usar. Con cortes del canal JvGm45 y un robot narrador. En portugués.",
    },
    tags: ["Remotion", "Kokoro", "FFmpeg"],
    poster: 0.13,
    unofficial: true,
  },
  {
    // remotion-video/src/cenas/exemplos/apps-mudaram.json.
    slug: "apps-mudaram",
    section: "edits",
    brand: "gojinho",
    source: "midia/_producao/remotion-video/out/cenas/apps-mudaram.mp4",
    title: { pt: "Os aplicativos mudaram. O vício continuou.", en: "The apps changed. The habit stayed.", es: "Las apps cambiaron. El vicio siguió." },
    description: {
      pt: "Aos 9 anos, os jogos de celular; aos 17, as redes sociais; hoje, a programação: os aplicativos mudaram, o vício continuou.",
      en: "At 9, phone games; at 17, social media; today, programming: the apps changed, the habit stayed.",
      es: "A los 9 años, los juegos del móvil; a los 17, las redes sociales; hoy, la programación: las apps cambiaron, el vicio siguió.",
    },
    tags: ["Remotion", "React"],
    poster: 0.2,
    unofficial: false,
  },
  {
    // remotion-video/src/binance-ataque/BinanceAtaqueVideo.tsx, its comment, and script.json.
    slug: "binance-ataque",
    section: "social",
    brand: "gojinho",
    source: "midia/_producao/remotion-video/out/binance-ataque/binance-ataque-legendado.mp4",
    title: { pt: "Binance: o que já sabemos", en: "Binance: what we know so far", es: "Binance: lo que ya sabemos" },
    description: {
      pt: "O ataque à Binance contado pelo Gojinho Dev só com o que as fontes confirmavam na época, entre papéis, recortes e carimbos, com legenda palavra por palavra.",
      en: "The attack on Binance told by Gojinho Dev with only what the sources confirmed at the time, among papers, clippings and stamps, with word-by-word captions. Narrated in Portuguese.",
      es: "El ataque a Binance contado por Gojinho Dev solo con lo que las fuentes confirmaban entonces, entre papeles, recortes y sellos, con subtítulos palabra por palabra. Narrado en portugués.",
    },
    tags: ["Remotion", "Kokoro", "whisper.cpp"],
    poster: 0.03,
    unofficial: false,
  },
  {
    // remotion-video/src/ultron-tech/UltronTech.tsx, its comment; the opening's source in
    // milweb-conteudos/marcas/gojinho-dev/referencias/2026-11-09-tiktok-ultron-nogueira.
    slug: "ultron-tech",
    section: "social",
    brand: "gojinho",
    source: "midia/_producao/remotion-video/out/ultron-tech/ultron-tech-v1.mp4",
    title: { pt: "A tecnologia por trás do Ultron", en: "The technology behind Ultron", es: "La tecnología detrás de Ultrón" },
    description: {
      pt: "Abre com a fala original do Ultron e segue com a narração sobre o que da tecnologia do filme existe de verdade, com prints das fontes citadas. Cenas de Vingadores: Era de Ultron (Marvel Studios), abertura do edit de @nogueirarx7 no TikTok e imagens da Mixkit.",
      en: "It opens with Ultron's own line and goes on to a narration on what of the film's technology really exists, with captures of the sources cited. Scenes from Avengers: Age of Ultron (Marvel Studios), the opening of @nogueirarx7's TikTok edit, and Mixkit footage. Narrated in Portuguese.",
      es: "Abre con la frase original de Ultrón y sigue con la narración sobre qué de la tecnología de la película existe de verdad, con capturas de las fuentes citadas. Escenas de Vengadores: La era de Ultrón (Marvel Studios), apertura del edit de @nogueirarx7 en TikTok e imágenes de Mixkit. Narrado en portugués.",
    },
    tags: ["Remotion", "Kokoro", "whisper.cpp"],
    poster: 0.55,
    unofficial: true,
  },
  {
    // remotion-video/src/barba-negra/BarbaNegraVibes.tsx, its comment; the audio's source in
    // milweb-conteudos/marcas/gojinho-dev/referencias/2026-11-08-tiktok-barba-negra/nota.md.
    slug: "barba-negra",
    section: "edits",
    brand: "gojinho",
    source: "midia/_producao/remotion-video/out/barba-negra/barba-negra-vibes.mp4",
    title: same("Barba Negra vibes"),
    description: {
      pt: "A fala do Barba Negra, um print do VS Code e a vida que se quer com programação. Cenas de One Piece (Eiichiro Oda / Toei Animation) e o áudio do edit de @s.0uzar no TikTok, com “Anjos (Pra Quem Tem Fé)”, d'O Rappa.",
      en: "Blackbeard's speech, a VS Code screen and the life one wants from programming. Scenes from One Piece (Eiichiro Oda / Toei Animation) and the audio of @s.0uzar's TikTok edit, with O Rappa's “Anjos (Pra Quem Tem Fé)”.",
      es: "El discurso de Barbanegra, una captura de VS Code y la vida que se quiere con la programación. Escenas de One Piece (Eiichiro Oda / Toei Animation) y el audio del edit de @s.0uzar en TikTok, con “Anjos (Pra Quem Tem Fé)”, de O Rappa.",
    },
    tags: ["Remotion", "React"],
    poster: 0.7,
    unofficial: true,
  },
  {
    // gojinho-novela-nvidia/ESTADO.md and the piece's TITULO-E-DESCRICAO.md.
    slug: "novela-nvidia",
    section: "social",
    brand: "gojinho",
    source: "midia/_producao/gojinho-novela-nvidia/entrega/a-novela-da-nvidia.mp4",
    title: { pt: "A novela da Nvidia", en: "The Nvidia soap opera", es: "La telenovela de Nvidia" },
    description: {
      pt: "Hora da fofoca: o CEO da Nvidia saiu no meio de um escândalo e voltou 11 dias depois. Quem é Jensen Huang, como placas de vídeo viraram o motor da IA e por que a volta dele mexeu com a bolsa. Foto de Jensen Huang: Wikimedia Commons, CC BY 4.0.",
      en: "Gossip time: Nvidia's CEO left in the middle of a scandal and came back eleven days later. Who Jensen Huang is, how graphics cards became the engine of AI, and why his return moved the market. Photo of Jensen Huang: Wikimedia Commons, CC BY 4.0. Narrated in Portuguese.",
      es: "Hora del chisme: el CEO de Nvidia se fue en medio de un escándalo y volvió 11 días después. Quién es Jensen Huang, cómo las tarjetas gráficas se volvieron el motor de la IA y por qué su vuelta movió la bolsa. Foto de Jensen Huang: Wikimedia Commons, CC BY 4.0. Narrado en portugués.",
    },
    tags: ["Remotion", "Kokoro", "whisper.cpp"],
    poster: 0.1,
    unofficial: false,
  },
  {
    // gojinho-html-css/README.md and entrega/TITULO-E-DESCRICAO.md.
    slug: "resumo-html-css",
    section: "social",
    brand: "gojinho",
    source: "midia/_producao/gojinho-html-css/entrega/resumo-honesto-html-css.mp4",
    title: { pt: "Um resumo honesto de HTML e CSS", en: "An honest summary of HTML and CSS", es: "Un resumen honesto de HTML y CSS" },
    description: {
      pt: "Dez minutos de HTML e CSS com narração debochada e um desenho por ideia, em fundo branco: o HTML é um esqueleto de cabeça laranja e o CSS, um estilista azul. Tem palavrão, como no formato.",
      en: "Ten minutes of HTML and CSS with a mocking narration and a drawing for each idea, on white: HTML is a skeleton with an orange head and CSS a blue stylist. It swears, as the format does. Narrated in Portuguese.",
      es: "Diez minutos de HTML y CSS con narración burlona y un dibujo por idea, sobre fondo blanco: el HTML es un esqueleto de cabeza naranja y el CSS, un estilista azul. Tiene palabrotas, como el formato. Narrado en portugués.",
    },
    tags: ["Remotion", "Kokoro", "whisper.cpp"],
    poster: 0.2,
    unofficial: false,
  },
  {
    // gojinho-logica-pao/ESTADO.md and the piece's TITULO-E-DESCRICAO.md.
    slug: "resumo-logica",
    section: "social",
    brand: "gojinho",
    source: "midia/_producao/milweb-conteudos/marcas/gojinho-dev/pecas/2026-11-22-youtube-resumo-honesto-logica/resumo-honesto-logica-de-programacao.mp4",
    title: { pt: "Um resumo honesto da lógica de programação", en: "An honest summary of programming logic", es: "Un resumen honesto de la lógica de programación" },
    description: {
      pt: "A lógica de programação explicada numa padaria: um boneco, a tela do caixa e um recibo de R$ 42 — eu só queria comprar pão.",
      en: "Programming logic explained in a bakery: a figure, the till's screen and a receipt for R$ 42 — I only wanted to buy bread. Narrated in Portuguese.",
      es: "La lógica de programación explicada en una panadería: un muñeco, la pantalla de la caja y un recibo de R$ 42 —yo solo quería comprar pan—. Narrado en portugués.",
    },
    tags: ["Remotion", "Kokoro", "whisper.cpp"],
    poster: 0.2,
    unofficial: false,
  },
  {
    // Downloads, 23 Oct 2026: what it says (heard) and shows; remotion-video/src/rea.
    slug: "gojinho-rea",
    section: "social",
    brand: "gojinho",
    source: "~/Downloads/Gojinho_Dev_REA_30s.mp4",
    title: { pt: "REA: engenharia reversa com IA", en: "REA: reverse engineering with AI", es: "REA: ingeniería inversa con IA" },
    description: {
      pt: "Já quis saber como um aplicativo funciona sem ver o código? O Gojinho Dev explica em 30 s o que é REA — inteligência artificial aplicada à engenharia reversa —, o que ela investiga (sites, JavaScript, programas compilados) e o limite: não recupera o código original, e só com autorização.",
      en: "Ever wondered how an app works without seeing its code? In 30 seconds Gojinho Dev explains REA — artificial intelligence applied to reverse engineering —, what it looks into (sites, JavaScript, compiled programs) and its limit: it does not recover the original code, and only with permission. Narrated in Portuguese.",
      es: "¿Alguna vez quisiste saber cómo funciona una app sin ver su código? En 30 s Gojinho Dev explica qué es REA —inteligencia artificial aplicada a la ingeniería inversa—, qué investiga (sitios, JavaScript, programas compilados) y su límite: no recupera el código original, y solo con autorización. Narrado en portugués.",
    },
    tags: ["Remotion", "Kokoro"],
    poster: 0.1,
    unofficial: false,
  },
  {
    // remotion-video/src/buraco-negro/BuracoNegroEdit.tsx (v2, 15 Nov 2026), rendered on 3 Dec
    // 2026 and its song laid as its comment says: Cornfield Chase from 1:18, the rise (1:24.01) on
    // frame 180 — the official audio's loudness rises there, measured.
    slug: "buraco-negro-edit",
    section: "edits",
    brand: "gojinho",
    source: "midia/_producao/remotion-video/out/buraco-negro-edit-com-musica.mp4",
    title: { pt: "Do código ao buraco negro", en: "From code to a black hole", es: "Del código al agujero negro" },
    description: {
      pt: "A gravação real da tela — o código no VS Code, o Live Server — entra no código e mergulha no buraco negro que o Rick renderizou quadro a quadro com o próprio ray tracer. Com “Cornfield Chase” (Hans Zimmer, de Interstellar) a partir de 1:18: a subida da música cai no clarão do sexto segundo.",
      en: "The real recording of the screen — the code in VS Code, Live Server — goes into the code and dives into the black hole Rick rendered frame by frame with his own ray tracer. With “Cornfield Chase” (Hans Zimmer, from Interstellar) from 1:18: the music's rise lands on the flash at the sixth second.",
      es: "La grabación real de la pantalla —el código en VS Code, Live Server— entra en el código y se zambulle en el agujero negro que Rick renderizó cuadro a cuadro con su propio ray tracer. Con “Cornfield Chase” (Hans Zimmer, de Interstellar) desde 1:18: la subida de la música cae en el destello del sexto segundo.",
    },
    tags: ["Remotion", "FFmpeg"],
    poster: 0.6,
    unofficial: true,
  },
  {
    // Downloads, 5 Nov 2026: what it shows and says.
    slug: "gojinho-barulho",
    section: "edits",
    brand: "gojinho",
    source: "~/Downloads/video-com-audio.mp4",
    title: { pt: "O barulho que os códigos fazem", en: "The noise code makes", es: "El ruido que hace el código" },
    description: {
      pt: "O Gojinho Dev na trend “Dia 1 mostrando o barulho que as coisas fazem”: cada arquivo de código roda e o print vira a fala do áudio da trend.",
      en: "Gojinho Dev on the “Day 1 showing the noise things make” trend: each code file runs and its print becomes the line of the trend's audio. In Portuguese.",
      es: "Gojinho Dev en la trend “Día 1 mostrando el ruido que hacen las cosas”: cada archivo de código corre y su print se vuelve la frase del audio de la trend. En portugués.",
    },
    tags: ["Remotion"],
    poster: 0.36,
    unofficial: false,
  },
  {
    // remotion-video/src/lyric-code/starshopping.ts, its comment; the version with the song, made 29 Nov 2026.
    slug: "star-shopping-code",
    section: "edits",
    brand: "gojinho",
    source: "midia/_producao/remotion-video/out/star-shopping-code-com-musica.mp4",
    title: { pt: "Star Shopping em código", en: "Star Shopping in code", es: "Star Shopping en código" },
    description: lyric("Star Shopping", "Lil Peep", "1:35"),
    tags: ["Remotion", "React", "faster-whisper"],
    poster: 0.9,
    unofficial: true,
  },
  {
    // remotion-video/src/lyric-code/cinnamon.ts (approved by Rick on 15 Nov 2026), rendered again on 3 Dec 2026, the song laid from t0 that evening.
    slug: "cinnamon-code",
    section: "edits",
    brand: "gojinho",
    source: "midia/_producao/remotion-video/out/lyric/cinnamon-code-com-musica.mp4",
    title: { pt: "Cinnamon Girl em código", en: "Cinnamon Girl in code", es: "Cinnamon Girl en código" },
    description: lyric("Cinnamon Girl", "Lana Del Rey", "0:40"),
    tags: ["Remotion", "React", "faster-whisper"],
    poster: 0.9,
    unofficial: true,
  },
  {
    // remotion-video/src/lyric-code/mockingbird.ts, rendered again on 3 Dec 2026, the song laid from t0 that evening.
    slug: "mockingbird-code",
    section: "edits",
    brand: "gojinho",
    source: "midia/_producao/remotion-video/out/lyric/mockingbird-code-com-musica.mp4",
    title: { pt: "Mockingbird em código", en: "Mockingbird in code", es: "Mockingbird en código" },
    description: lyric("Mockingbird", "Eminem", "3:30"),
    tags: ["Remotion", "React", "faster-whisper"],
    poster: 0.9,
    unofficial: true,
  },
  {
    // remotion-video/src/lyric-code/kids.ts, rendered again on 3 Dec 2026, the song laid from t0 that evening.
    slug: "kids-code",
    section: "edits",
    brand: "gojinho",
    source: "midia/_producao/remotion-video/out/lyric/kids-code-com-musica.mp4",
    title: { pt: "Kids em código", en: "Kids in code", es: "Kids en código" },
    description: lyric("Kids", "Current Joys", "0:31"),
    tags: ["Remotion", "React", "faster-whisper"],
    poster: 0.9,
    unofficial: true,
  },
  {
    // remotion-video/src/lyric-code/nojo.ts, made 16 Dec 2026 from a TikTok by @eduardo.rkz; its sound laid from 0:00.
    slug: "nojo-code",
    section: "edits",
    brand: "gojinho",
    source: "midia/_producao/remotion-video/out/lyric/nojo-code-com-musica.mp4",
    title: { pt: "Nojo de bebida em Python", en: "“Nojo de bebida” in Python", es: "“Nojo de bebida” en Python" },
    description: {
      pt: "O refrão “Eu tô com nojo de bebida”, do áudio ao vivo que viralizou no TikTok com a marcação #thiagobrava, escrito em Python no tempo do canto: na primeira vez a letra é digitada; na segunda, o mesmo código acende palavra por palavra. No fim a câmera se afasta e mostra o código inteiro. Com o som a partir de 0:00.",
      en: "The chorus “Eu tô com nojo de bebida” (“I'm sick of booze”), from the live audio that went viral on TikTok tagged #thiagobrava, written in Python in time with the singing: the first time the lyrics are typed; the second, the same code lights up word by word. At the end the camera draws back to show the whole code. With the sound from 0:00.",
      es: "El estribillo “Eu tô com nojo de bebida” (“estoy harto de la bebida”), del audio en vivo que se hizo viral en TikTok con la etiqueta #thiagobrava, escrito en Python al ritmo del canto: la primera vez la letra se teclea; la segunda, el mismo código se enciende palabra por palabra. Al final la cámara se aleja y muestra el código entero. Con el sonido desde 0:00.",
    },
    tags: ["Remotion", "React", "Python", "faster-whisper"],
    poster: 0.9,
    unofficial: true,
  },
  // Finished from 4 to 15 Dec 2026, in the order of the programme's parts (the "caso Xerex" series is with the edits, above).
  {
    // kavita-comercial/pecas/2026-12-15-reels-mineiro/peca.md. Kavita's own footage, from its
    // public Instagram, as in the 60-second commercial.
    slug: "kavita-mineiro",
    section: "comercial",
    brand: "milweb",
    source: "midia/_producao/kavita-comercial/pecas/2026-12-15-reels-mineiro/kavita-mineiro.mp4",
    title: { pt: "Kavita Drones · bomba nas costas", en: "Kavita Drones · the backpack sprayer", es: "Kavita Drones · la mochila fumigadora" },
    description: {
      pt: "Reel de 26 s com sotaque mineiro e bordão: “Bomba nas costas é trem do passado!”. O drone da Kavita sobre o café, o kavita.com.br de verdade em tela cheia, do T25P de 20 litros ao T100 de 100, o filtro de baterias, o produto entrando no orçamento e a promessa de levar o drone na roça antes da compra. Com vídeos da própria Kavita; voz sintética, sem música.",
      en: "A 26-second Reel in a Minas Gerais accent, with a catchphrase: “a sprayer on your back is a thing of the past!”. Kavita's drone over the coffee, the real kavita.com.br full screen, from the 20-litre T25P to the 100-litre T100, the battery filter, a product going into the quote, and the offer to bring the drone to the farm before buying. With Kavita's own footage; a synthetic voice, no music. In Portuguese.",
      es: "Reel de 26 s con acento de Minas Gerais y un lema: “¡la mochila fumigadora es cosa del pasado!”. El dron de Kavita sobre el café, el kavita.com.br real a pantalla completa, del T25P de 20 litros al T100 de 100, el filtro de baterías, el producto entrando en el presupuesto y la promesa de llevar el dron a la finca antes de comprar. Con vídeos de la propia Kavita; voz sintética, sin música. En portugués.",
    },
    tags: ["Remotion", "Kokoro", "Playwright", "FFmpeg"],
    poster: 0.2,
    unofficial: false,
  },
  {
    // milweb-conteudos/marcas/milweb/pecas/2026-12-04-tiktok-reels-sede-como-foi-feita/peca.md.
    slug: "sede-como-foi-feita-a",
    section: "bastidores",
    brand: "milweb",
    source: "midia/_producao/milweb-conteudos/marcas/milweb/pecas/2026-12-04-tiktok-reels-sede-como-foi-feita/sede-como-foi-feita-A.mp4",
    title: { pt: "Como a sede foi feita · nascendo", en: "How the headquarters was made · rising", es: "Cómo se hizo la sede · naciendo" },
    description: {
      pt: "Um notebook numa mesa escura, como se filmado de celular, e na tela 144 capturas reais tiradas enquanto a sede era construída, de 28 de novembro a 3 de dezembro, na ordem em que foram tiradas. Aos 18 s o endereço vira milweb.com.br e entra a chegada gravada no site publicado. O notebook é uma cena do Blender. Mudo: a música entra no app que publica.",
      en: "A laptop on a dark desk, as if filmed on a phone, and on its screen 144 real captures taken while the headquarters was being built, from 28 November to 3 December, in the order they were taken. At 18 s the address becomes milweb.com.br and the arrival recorded on the live site comes in. The laptop is a Blender scene. Silent: the song is laid on in the app that posts it.",
      es: "Un portátil en una mesa oscura, como filmado con el móvil, y en su pantalla 144 capturas reales tomadas mientras se construía la sede, del 28 de noviembre al 3 de diciembre, en el orden en que se tomaron. A los 18 s la dirección pasa a milweb.com.br y entra la llegada grabada en el sitio publicado. El portátil es una escena de Blender. Mudo: la música entra en la app que lo publica.",
    },
    tags: ["Blender", "Python", "FFmpeg"],
    poster: 0.9,
    unofficial: false,
  },
  {
    // The same piece, its version B.
    slug: "sede-como-foi-feita-b",
    section: "bastidores",
    brand: "milweb",
    source: "midia/_producao/milweb-conteudos/marcas/milweb/pecas/2026-12-04-tiktok-reels-sede-como-foi-feita/sede-como-foi-feita-B.mp4",
    title: { pt: "Como a sede foi feita · o terminal", en: "How the headquarters was made · the terminal", es: "Cómo se hizo la sede · la terminal" },
    description: {
      pt: "O mesmo notebook com a tela dividida: à esquerda, dez pedidos reais do Rick ao Claude Code e o que veio depois de cada um, segundo os registros das sessões (arquivos editados, linhas de código, comandos); à direita, as capturas da sede entre um pedido e o seguinte. O último é “sobe para o GitHub”, com a saída real do push, e o navegador vira milweb.com.br. Mudo: a música entra no app que publica.",
      en: "The same laptop with a split screen: on the left, ten real requests of Rick's to Claude Code and what followed each, as the session logs record it (files edited, lines of code, commands); on the right, captures of the headquarters between one request and the next. The last is “push it to GitHub”, with the push's real output, and the browser becomes milweb.com.br. Silent: the song is laid on in the app that posts it.",
      es: "El mismo portátil con la pantalla dividida: a la izquierda, diez pedidos reales de Rick a Claude Code y lo que vino después de cada uno, según los registros de las sesiones (archivos editados, líneas de código, comandos); a la derecha, capturas de la sede entre un pedido y el siguiente. El último es “súbelo a GitHub”, con la salida real del push, y el navegador pasa a milweb.com.br. Mudo: la música entra en la app que lo publica.",
    },
    tags: ["Blender", "Python", "FFmpeg"],
    poster: 0.4,
    unofficial: false,
  },
  {
    // …/2026-12-04-youtube-sede-como-foi-feita/peca.md: the second cut (11 Dec 2026).
    slug: "sede-youtube",
    section: "bastidores",
    brand: "milweb",
    source: "midia/_producao/milweb-conteudos/marcas/milweb/pecas/2026-12-04-youtube-sede-como-foi-feita/sede-como-foi-feita-youtube.mp4",
    title: { pt: "Como foi feita a sede da MilWeb", en: "How the MilWeb headquarters was made", es: "Cómo se hizo la sede de MilWeb" },
    description: {
      pt: "Sete minutos e meio para o YouTube abrindo o prédio inteiro: cada parte da sede, a tecnologia que faz ela funcionar, por que foi escolhida e os repositórios que ajudaram. A gravação contínua do site é a espinha, com o código de cada parte entrando num painel ao lado. Narrado em primeira pessoa.",
      en: "Seven and a half minutes for YouTube opening up the whole building: each part of the headquarters, the technology that makes it work, why it was chosen and the repositories that helped. A continuous recording of the site runs underneath, with each part's code coming in on a panel beside it. Narrated in Portuguese.",
      es: "Siete minutos y medio para YouTube que abren el edificio entero: cada parte de la sede, la tecnología que la hace funcionar, por qué se eligió y los repositorios que ayudaron. La grabación continua del sitio va de fondo, con el código de cada parte entrando en un panel al lado. Narrado en portugués.",
    },
    tags: ["Kokoro", "Python", "FFmpeg", "Playwright"],
    poster: 0.06,
    unofficial: false,
  },
  {
    // remotion-video/src/hq-gojinho (roteiro.json) and the memory of the piece (14 Dec 2026).
    slug: "isso-nao-e-um-jogo",
    section: "apresentacoes",
    brand: "gojinho",
    source: "midia/_producao/remotion-video/out/hq-gojinho/isso-nao-e-um-jogo.mp4",
    title: { pt: "Isso não é um jogo", en: "This isn't a game", es: "Esto no es un juego" },
    description: {
      pt: "Parece um jogo, mas é uma empresa de seis andares com doze funcionários, e nenhum é humano: o MilWeb HQ, onde cada bonequinho é o Claude Code trabalhando de verdade no computador do dono. Juntos já entregaram setenta e cinco tarefas; quando acaba o limite do plano, todo mundo entra em pausa. Narrado por um robô, no formato do caso Xerex.",
      en: "It looks like a game, but it is a six-floor company with twelve employees, none of them human: the MilWeb HQ, where each little figure is Claude Code really working on its owner's computer. Together they have delivered seventy-five tasks; when the plan's limit runs out, everyone goes on pause. Narrated by a robot, in the shape of the Xerex case. In Portuguese.",
      es: "Parece un juego, pero es una empresa de seis pisos con doce empleados, y ninguno es humano: el MilWeb HQ, donde cada muñequito es Claude Code trabajando de verdad en el ordenador de su dueño. Juntos ya entregaron setenta y cinco tareas; cuando se acaba el límite del plan, todos entran en pausa. Narrado por un robot, en el formato del caso Xerex. En portugués.",
    },
    tags: ["Remotion", "Kokoro", "Playwright"],
    poster: 0.1,
    unofficial: false,
  },
  {
    // milweb-conteudos/marcas/milweb/pecas/2026-12-10-reels-sede-01-terreo-direto/peca.md.
    slug: "sede-01-terreo",
    section: "comercial",
    brand: "milweb",
    source: "midia/_producao/milweb-conteudos/marcas/milweb/pecas/2026-12-10-reels-sede-01-terreo-direto/sede-01-terreo-direto.mp4",
    title: { pt: "A sede · 1 · o térreo", en: "The headquarters · 1 · the lobby", es: "La sede · 1 · la planta baja" },
    description: {
      pt: "“Até no site, o empresário é enganado.” Um site de template, inventado para o vídeo, desmorona, e no lugar entra a sede de verdade: a recepção e um andar para cada parte do trabalho. Bordão “código que não vende é enfeite” e o convite para o WhatsApp. Primeiro Reel da série da sede, no estilo direto.",
      en: "“Even with websites, business owners get fooled.” A template site, made up for the film, falls apart, and the real headquarters takes its place: the lobby and a floor for each part of the work. The catchphrase “code that doesn't sell is decoration” and the call to WhatsApp. The first Reel of the headquarters series, in a direct style. Narrated in Portuguese.",
      es: "“Hasta con el sitio web, al empresario lo engañan.” Un sitio de plantilla, inventado para el vídeo, se desmorona, y en su lugar entra la sede de verdad: la recepción y un piso para cada parte del trabajo. El lema “código que no vende es adorno” y la invitación al WhatsApp. Primer Reel de la serie de la sede, en estilo directo. Narrado en portugués.",
    },
    tags: ["Blender", "Python", "Kokoro", "FFmpeg"],
    poster: 0.55,
    unofficial: false,
  },
  {
    // …/2026-12-11-reels-sede-02-projetos-direto/peca.md.
    slug: "sede-02-projetos",
    section: "comercial",
    brand: "milweb",
    source: "midia/_producao/milweb-conteudos/marcas/milweb/pecas/2026-12-11-reels-sede-02-projetos-direto/sede-02-projetos-direto.mp4",
    title: { pt: "A sede · 2 · projetos", en: "The headquarters · 2 · projects", es: "La sede · 2 · proyectos" },
    description: {
      pt: "“Até no portfólio, o empresário é enganado.” Te mostram marca bonita e você nem sabe se foi cliente; no andar de projetos da sede está escrito: a Kavita Drones é cliente de verdade, com o site no ar, e o resto é estudo, com o selo na tela. Segundo Reel da série da sede.",
      en: "“Even with portfolios, business owners get fooled.” You are shown fine brands and never know whether they were clients; on the headquarters' projects floor it is written: Kavita Drones is a real client, its site live, and the rest are studies, with a seal on screen. The second Reel of the headquarters series. Narrated in Portuguese.",
      es: "“Hasta con el portafolio, al empresario lo engañan.” Te muestran marcas bonitas y no sabes si fueron clientes; en el piso de proyectos de la sede está escrito: Kavita Drones es cliente de verdad, con el sitio publicado, y el resto es estudio, con el sello en pantalla. Segundo Reel de la serie de la sede. Narrado en portugués.",
    },
    tags: ["Blender", "Python", "Kokoro", "FFmpeg"],
    poster: 0.45,
    unofficial: false,
  },
  {
    // …/2026-12-11-reels-sede-03-midia-direto/peca.md. It says the floor had 47 films: it did then.
    slug: "sede-03-midia",
    section: "comercial",
    brand: "milweb",
    source: "midia/_producao/milweb-conteudos/marcas/milweb/pecas/2026-12-11-reels-sede-03-midia-direto/sede-03-midia-direto.mp4",
    title: { pt: "A sede · 3 · mídia", en: "The headquarters · 3 · media", es: "La sede · 3 · medios" },
    description: {
      pt: "“Até no vídeo, o empresário é enganado.” Contra o vídeo de banco de imagem que serve para qualquer empresa, um andar só de vídeo: comercial de cliente, site em filme, vídeo curto e vídeo longo, feitos pela mesma mão que faz o site. Terceiro Reel da série da sede.",
      en: "“Even with video, business owners get fooled.” Against stock footage that would do for any company, a floor just for film: a client's commercial, a site on film, short and long videos, made by the same hand that makes the site. The third Reel of the headquarters series. Narrated in Portuguese.",
      es: "“Hasta con el vídeo, al empresario lo engañan.” Frente al vídeo de banco de imágenes que sirve para cualquier empresa, un piso solo de vídeo: comercial de cliente, sitio en película, vídeo corto y vídeo largo, hechos por la misma mano que hace el sitio. Tercer Reel de la serie de la sede. Narrado en portugués.",
    },
    tags: ["Blender", "Python", "Kokoro", "FFmpeg"],
    poster: 0.45,
    unofficial: false,
  },
  {
    // …/2026-12-11-reels-sede-04-rascunho-direto/peca.md.
    slug: "sede-04-rascunho",
    section: "comercial",
    brand: "milweb",
    source: "midia/_producao/milweb-conteudos/marcas/milweb/pecas/2026-12-11-reels-sede-04-rascunho-direto/sede-04-rascunho-direto.mp4",
    title: { pt: "A sede · 4 · rascunho", en: "The headquarters · 4 · the sketch room", es: "La sede · 4 · borradores" },
    description: {
      pt: "“Até no teste, o empresário é enganado.” Contra quem aprende no site do cliente com o dinheiro dele, um andar só para errar: a sala de rascunho, com onze peças que ninguém pagou. Quando chega ao site do cliente, já foi testado. Quarto Reel da série da sede.",
      en: "“Even with testing, business owners get fooled.” Against those who learn on a client's site with the client's money, a floor just for getting it wrong: the sketch room, with eleven pieces nobody paid for. By the time it reaches a client's site, it has been tested. The fourth Reel of the headquarters series. Narrated in Portuguese.",
      es: "“Hasta con las pruebas, al empresario lo engañan.” Frente a quien aprende en el sitio del cliente con su dinero, un piso solo para equivocarse: la sala de borradores, con once piezas que nadie pagó. Cuando llega al sitio del cliente, ya está probado. Cuarto Reel de la serie de la sede. Narrado en portugués.",
    },
    tags: ["Blender", "Python", "Kokoro", "FFmpeg"],
    poster: 0.45,
    unofficial: false,
  },
  {
    // milweb-conteudos/marcas/milweb/pecas/2026-12-13-reels-site-mineiro-piloto/peca.md.
    slug: "site-mineiro",
    section: "comercial",
    brand: "milweb",
    source: "midia/_producao/milweb-conteudos/marcas/milweb/pecas/2026-12-13-reels-site-mineiro-piloto/site-mineiro-piloto.mp4",
    title: { pt: "O site mineiro", en: "The site, Minas Gerais style", es: "El sitio, al estilo de Minas Gerais" },
    description: {
      pt: "“Uai! Cê acha que isso é jogo? Isso é o meu site!” O milweb.com.br em tela cheia, com sotaque mineiro: a recepção, o elevador, o andar de projetos, um site fraco inventado que racha e cai, a Kavita Drones como cliente de verdade e o sofá onde se pergunta quanto tempo demora. Bordão: “Site que não vende é trem à toa!”.",
      en: "“Uai! You think this is a game? This is my site!” milweb.com.br full screen, in a Minas Gerais accent: the lobby, the lift, the projects floor, a weak made-up site that cracks and falls, Kavita Drones as a real client, and the sofa where one asks how long a site takes. The catchphrase: “a site that doesn't sell is good for nothing!”. In Portuguese.",
      es: "“¡Uai! ¿Crees que esto es un juego? ¡Esto es mi sitio!” milweb.com.br a pantalla completa, con acento de Minas Gerais: la recepción, el ascensor, el piso de proyectos, un sitio flojo inventado que se agrieta y cae, Kavita Drones como cliente de verdad y el sofá donde se pregunta cuánto tarda. El lema: “¡un sitio que no vende no sirve para nada!”. En portugués.",
    },
    tags: ["Remotion", "Kokoro", "Playwright"],
    poster: 0.1,
    unofficial: false,
  },
  {
    // remotion-video/src/hq-mineiro and scripts/hq-mineiro/voz.py (14 Dec 2026).
    slug: "hq-agencia-mineiro",
    section: "comercial",
    brand: "milweb",
    source: "midia/_producao/remotion-video/out/hq-mineiro/hq-agencia-mineiro.mp4",
    title: { pt: "A agência de IA, em mineiro", en: "The AI agency, Minas Gerais style", es: "La agencia de IA, al estilo de Minas Gerais" },
    description: {
      pt: "O MilWeb HQ no jeito do site mineiro: seis andares e doze funcionários, todos inteligência artificial; a Marina distribui o serviço, a Bia escreve, a Clara edita vídeo, o Vítor trabalha ao vivo, e são setenta e cinco serviços entregues. “Eles cuidam do conteúdo. O seu site, quem cuida sou eu.”",
      en: "The MilWeb HQ in the style of the Minas Gerais site: six floors and twelve employees, all of them artificial intelligence; Marina hands out the work, Bia writes, Clara edits video, Vítor works live, and seventy-five jobs have been delivered. “They look after the content. Your site, I look after.” In Portuguese.",
      es: "El MilWeb HQ al estilo del sitio de Minas Gerais: seis pisos y doce empleados, todos inteligencia artificial; Marina reparte el trabajo, Bia escribe, Clara edita vídeo, Vítor trabaja en directo, y son setenta y cinco trabajos entregados. “Ellos se ocupan del contenido. De tu sitio me ocupo yo.” En portugués.",
    },
    tags: ["Remotion", "Kokoro", "Playwright"],
    poster: 0.12,
    unofficial: false,
  },
  {
    // milweb-conteudos/marcas/gojinho-dev/pecas/2026-12-13-tiktok-arvore-de-natal/peca.md.
    slug: "arvore-de-natal",
    section: "bastidores",
    brand: "gojinho",
    source: "midia/gojinho-dev/videos/curtos/2026-12-13-arvore-de-natal-em-codigo.mp4",
    title: { pt: "Árvore de Natal em código", en: "A Christmas tree in code", es: "Árbol de Navidad en código" },
    description: {
      pt: "Primeiro o código, depois a árvore se montando, num plano só de 15 segundos: um programa em Python, com numpy e pygame, que desenha a árvore e grava o próprio vídeo. Sem som e sem texto na tela.",
      en: "The code first, then the tree putting itself together, in a single 15-second shot: a Python program, with numpy and pygame, that draws the tree and records its own film. No sound and no words on screen.",
      es: "Primero el código, después el árbol armándose, en un solo plano de 15 segundos: un programa en Python, con numpy y pygame, que dibuja el árbol y graba su propio vídeo. Sin sonido y sin texto en pantalla.",
    },
    tags: ["Python", "numpy", "pygame", "FFmpeg"],
    poster: 0.85,
    unofficial: false,
  },
  // 21 Dec 2026: the sketch room's pieces, each filmed for a minute from its site running locally.
  {
    slug: "imperio-cafe-60s",
    section: "apresentacoes",
    brand: null,
    source: "midia/milweb/videos/sites-em-1-minuto/2026-12-21-imperio-do-cafe-60s.mp4",
    title: same("Império do Café · 60 s"),
    description: {
      pt: "O jogo no celular: a fazenda é criada, as semanas passam até a época da colheita e as abas de loja, terras e mercado se abrem. Quadro a quadro do site rodando, sem trilha.",
      en: "The game on a phone: the farm is created, the weeks go by up to harvest time and the shop, land and market tabs open. Frame by frame from the running site, no soundtrack.",
      es: "El juego en el móvil: se crea la finca, pasan las semanas hasta la época de cosecha y se abren las pestañas de tienda, tierras y mercado. Cuadro a cuadro del sitio en marcha, sin banda sonora.",
    },
    tags: ["Playwright", "FFmpeg"],
    poster: 0.02,
    moments: [1.5, 10.5, 46],
    closeUp: [0.38, 0.085, 0.24, 0.24],
    unofficial: false,
  },
  {
    slug: "panico-de-estado-60s",
    section: "apresentacoes",
    brand: null,
    source: "midia/milweb/videos/sites-em-1-minuto/2026-12-21-panico-de-estado-60s.mp4",
    title: same("Pânico de Estado · 60 s"),
    description: {
      pt: "A sátira sendo jogada: a escolha do personagem, o bairro aberto para andar, o mapa da cidade e o outro Brasil. Quadro a quadro do site rodando, sem trilha.",
      en: "The satire being played: picking the character, the open neighbourhood, the city map and the other Brazil. Frame by frame from the running site, no soundtrack.",
      es: "La sátira en juego: la elección del personaje, el barrio abierto, el mapa de la ciudad y el otro Brasil. Cuadro a cuadro del sitio en marcha, sin banda sonora.",
    },
    tags: ["Playwright", "FFmpeg"],
    poster: 0.12,
    moments: [10, 28, 46],
    unofficial: false,
  },
  {
    slug: "one-piece-60s",
    section: "apresentacoes",
    brand: null,
    source: "midia/milweb/videos/sites-em-1-minuto/2026-12-21-one-piece-cinematic-60s.mp4",
    title: same("One Piece: os cinco capítulos · 60 s"),
    description: {
      pt: "Do trono de abertura aos cinco capítulos, os cartazes de procurado e as falas que ficaram. Quadro a quadro do site rodando, sem trilha. Projeto de estudo, sem vínculo com os donos da marca.",
      en: "From the throne at the opening to the five chapters, the wanted posters and the lines that stayed. Frame by frame from the running site, no soundtrack. A study project, not affiliated with the brand's owners.",
      es: "Del trono inicial a los cinco capítulos, los carteles de se busca y las frases que quedaron. Cuadro a cuadro del sitio en marcha, sin banda sonora. Proyecto de estudio, sin vínculo con los dueños de la marca.",
    },
    tags: ["Playwright", "FFmpeg"],
    poster: 0.425,
    moments: [3.8, 13.5, 28],
    unofficial: true,
  },
  {
    slug: "age-of-dragons-60s",
    section: "apresentacoes",
    brand: null,
    source: "midia/milweb/videos/sites-em-1-minuto/2026-12-21-age-of-dragons-60s.mp4",
    title: same("Age of Dragons · 60 s"),
    description: {
      pt: "O dragão desperta, sete mitologias, o mapa onde as lendas nasceram e o dragão no cinema. Quadro a quadro do site rodando, sem trilha. Projeto de estudo, sem vínculo com os donos da marca.",
      en: "The dragon wakes, seven mythologies, the map where the legends were born and the dragon on screen. Frame by frame from the running site, no soundtrack. A study project, not affiliated with the brand's owners.",
      es: "El dragón despierta, siete mitologías, el mapa donde nacieron las leyendas y el dragón en el cine. Cuadro a cuadro del sitio en marcha, sin banda sonora. Proyecto de estudio, sin vínculo con los dueños de la marca.",
    },
    tags: ["Playwright", "FFmpeg"],
    poster: 0.09,
    moments: [5.5, 19, 43],
    unofficial: true,
  },
  {
    slug: "spiderman-bnd-60s",
    section: "apresentacoes",
    brand: null,
    source: "midia/milweb/videos/sites-em-1-minuto/2026-12-21-spider-man-brand-new-day-60s.mp4",
    title: same("Spider-Man: Brand New Day · 60 s"),
    description: {
      pt: "O mergulho sobre Nova York, os quadrinhos, os vilões, a galeria e a linha dos filmes. Quadro a quadro do site rodando, sem trilha. Projeto de estudo, sem vínculo com os donos da marca.",
      en: "The dive over New York, the comic panels, the villains, the gallery and the line of films. Frame by frame from the running site, no soundtrack. A study project, not affiliated with the brand's owners.",
      es: "La zambullida sobre Nueva York, las viñetas, los villanos, la galería y la línea de películas. Cuadro a cuadro del sitio en marcha, sin banda sonora. Proyecto de estudio, sin vínculo con los dueños de la marca.",
    },
    tags: ["Playwright", "FFmpeg"],
    poster: 0.1,
    moments: [2.4, 6.2, 10.5],
    unofficial: true,
  },
  {
    slug: "vingadores-60s",
    section: "apresentacoes",
    brand: null,
    source: "midia/milweb/videos/sites-em-1-minuto/2026-12-21-vingadores-doomsday-60s.mp4",
    title: same("Vingadores: o site em um minuto"),
    description: {
      pt: "A abertura, o Destino no escuro, as duas Terras, os heróis, o arquivo de arte e o trailer. Quadro a quadro do site rodando, sem trilha. Projeto de estudo, sem vínculo com os donos da marca.",
      en: "The opening, Doom in the dark, the two Earths, the heroes, the art file and the trailer. Frame by frame from the running site, no soundtrack. A study project, not affiliated with the brand's owners.",
      es: "La apertura, Doom en la oscuridad, las dos Tierras, los héroes, el archivo de arte y el tráiler. Cuadro a cuadro del sitio en marcha, sin banda sonora. Proyecto de estudio, sin vínculo con los dueños de la marca.",
    },
    tags: ["Playwright", "FFmpeg"],
    poster: 0.025,
    moments: [1.5, 13.5, 19.5],
    unofficial: true,
  },
  {
    slug: "as-copas-60s",
    section: "apresentacoes",
    brand: null,
    source: "midia/milweb/videos/sites-em-1-minuto/2026-12-21-as-copas-60s.mp4",
    title: same("As Copas · 60 s"),
    description: {
      pt: "A história das Copas de cima a baixo e, no fim, o estádio dourado de Lusail girando em 3D. Quadro a quadro do site rodando, sem trilha. Projeto de estudo, sem vínculo com os donos da marca.",
      en: "The story of the World Cups top to bottom and, at the end, the golden Lusail stadium turning in 3D. Frame by frame from the running site, no soundtrack. A study project, not affiliated with the brand's owners.",
      es: "La historia de los Mundiales de arriba abajo y, al final, el estadio dorado de Lusail girando en 3D. Cuadro a cuadro del sitio en marcha, sin banda sonora. Proyecto de estudio, sin vínculo con los dueños de la marca.",
    },
    tags: ["Playwright", "FFmpeg"],
    poster: 0.75,
    moments: [1.5, 19.8, 45],
    unofficial: true,
  },
  {
    slug: "real-madrid-60s",
    section: "apresentacoes",
    brand: null,
    source: "midia/milweb/videos/sites-em-1-minuto/2026-12-21-real-madrid-legacy-60s.mp4",
    title: same("Real Madrid: The Legacy · 60 s"),
    description: {
      pt: "O estádio, as lendas, a era de domínio, as taças da Europa e o elenco atual. Quadro a quadro do site rodando, sem trilha. Projeto de estudo, sem vínculo com os donos da marca.",
      en: "The stadium, the legends, the era of dominance, the European Cups and today's squad. Frame by frame from the running site, no soundtrack. A study project, not affiliated with the brand's owners.",
      es: "El estadio, las leyendas, la era de dominio, las Copas de Europa y la plantilla actual. Cuadro a cuadro del sitio en marcha, sin banda sonora. Proyecto de estudio, sin vínculo con los dueños de la marca.",
    },
    tags: ["Playwright", "FFmpeg"],
    poster: 0.175,
    moments: [5, 28, 38],
    unofficial: true,
  },
  {
    slug: "atlas-politico-60s",
    section: "apresentacoes",
    brand: null,
    source: "midia/milweb/videos/sites-em-1-minuto/2026-12-21-atlas-politico-60s.mp4",
    title: same("Atlas Político · 60 s"),
    description: {
      pt: "As duas trajetórias na mesma escala, o mapa com as fontes e a praça em 3D para investigar. Quadro a quadro do site rodando, sem trilha.",
      en: "Both careers on the same scale, the map with its sources and the 3D square to investigate. Frame by frame from the running site, no soundtrack.",
      es: "Las dos trayectorias en la misma escala, el mapa con sus fuentes y la plaza en 3D para investigar. Cuadro a cuadro del sitio en marcha, sin banda sonora.",
    },
    tags: ["Playwright", "FFmpeg"],
    poster: 0.02,
    moments: [7.5, 28, 47],
    unofficial: false,
  },
  {
    slug: "akatsuki-60s",
    section: "apresentacoes",
    brand: null,
    source: "midia/milweb/videos/sites-em-1-minuto/2026-12-21-akatsuki-loja-animes-60s.mp4",
    title: same("Akatsuki · 60 s"),
    description: {
      pt: "A vitrine da loja e a Expansão de Domínio trocando o site inteiro de um mundo para o outro. Quadro a quadro do site rodando, sem trilha. Projeto de estudo, sem vínculo com os donos da marca.",
      en: "The shop's shelves and the Domain Expansion turning the whole site from one world into the other. Frame by frame from the running site, no soundtrack. A study project, not affiliated with the brand's owners.",
      es: "El escaparate de la tienda y la Expansión de Dominio cambiando el sitio entero de un mundo a otro. Cuadro a cuadro del sitio en marcha, sin banda sonora. Proyecto de estudio, sin vínculo con los dueños de la marca.",
    },
    tags: ["Playwright", "FFmpeg"],
    poster: 0.02,
    moments: [8, 33, 52],
    unofficial: true,
  },
  {
    slug: "nexus-geek-60s",
    section: "apresentacoes",
    brand: null,
    source: "midia/milweb/videos/sites-em-1-minuto/2026-12-21-nexus-geek-store-60s.mp4",
    title: same("Nexus Geek · 60 s"),
    description: {
      pt: "O site conceito seção por seção: heróis, quadrinhos, séries, games e tech gear. Quadro a quadro do site rodando, sem trilha. Projeto de estudo, sem vínculo com os donos da marca.",
      en: "The concept site section by section: heroes, comics, series, games and tech gear. Frame by frame from the running site, no soundtrack. A study project, not affiliated with the brand's owners.",
      es: "El sitio conceptual sección por sección: héroes, cómics, series, juegos y tech gear. Cuadro a cuadro del sitio en marcha, sin banda sonora. Proyecto de estudio, sin vínculo con los dueños de la marca.",
    },
    tags: ["Playwright", "FFmpeg"],
    poster: 0.02,
    moments: [1.5, 10.5, 50],
    unofficial: true,
  },
];

/** What the Central Audiovisual says of a film beside its title and description. */
export interface FilmFacts {
  /** What it is for, in a line. */
  readonly objective: Words;
  /** The networks it was made for, as its piece's notes say; none where they do not say. */
  readonly madeFor: readonly Platform[];
  /** Where it was posted: only what a record of Rick's shows. */
  readonly posted: readonly Posting[];
  /** The day it was finished ("2026-12-15"), as its file's name in midia/ or its notes say; null where nothing does. */
  readonly date: string | null;
}

const IG: Platform = "instagram";
const TT: Platform = "tiktok";
const YT: Platform = "youtube";
const facts = (objective: Words, date: string | null, madeFor: readonly Platform[] = [], posted: readonly Posting[] = []): FilmFacts => ({ objective, madeFor, posted, date });
const LYRICS: Words = {
  pt: "Sincronizar código digitado com a letra da música",
  en: "Sync typed code with the song's lyrics",
  es: "Sincronizar código tecleado con la letra de la canción",
};
const MINUTE: Words = { pt: "Mostrar o site inteiro em um minuto", en: "Show the whole site in one minute", es: "Mostrar el sitio entero en un minuto" };

/**
 * Every film of the room, the light site's included, by its slug. The dates are the finished
 * film's: the day in its name in midia/INDICE.md, or the day its notes give where the file was
 * made again later (the three ads of 15 Aug 2026 rendered again on 3 Dec). The one film posted
 * on record is "Quem é o Xerex?" (Instagram @gojinhodev, 13 Dec 2026: the numbers Rick pasted on 14 Dec).
 */
export const FACTS: Readonly<Record<string, FilmFacts>> = {
  // -- Edits & Motion --
  "quem-e-o-xerex": facts(
    { pt: "Contar um meme do momento com ritmo de investigação", en: "Tell a trending meme at the pace of an investigation", es: "Contar un meme del momento con ritmo de investigación" },
    "2026-12-11",
    [IG, TT],
    [{ on: IG, account: "@gojinhodev", date: "2026-12-13" }],
  ),
  "xerex-no-tribunal": facts(
    { pt: "Continuar a série e explicar como a IA lê um pedido", en: "Carry on the series and explain how an AI reads a request", es: "Seguir la serie y explicar cómo la IA lee un pedido" },
    "2026-12-14",
    [IG, TT],
  ),
  "xerex-o-processo": facts(
    { pt: "Fechar a trilogia explicando direito autoral", en: "Close the trilogy by explaining copyright", es: "Cerrar la trilogía explicando los derechos de autor" },
    "2026-12-14",
    [IG, TT],
  ),
  "xerex-o-dedo-duro": facts(
    { pt: "Continuar a série com um caso que se entende sozinho e menos corte de terceiros", en: "Carry on the series with a self-contained case and less third-party footage", es: "Seguir la serie con un caso que se entiende solo y menos cortes de terceros" },
    "2026-12-16",
    [IG, TT, YT],
  ),
  "apps-mudaram": facts({ pt: "Fazer quem programa se reconhecer em 20 segundos", en: "Make programmers see themselves in 20 seconds", es: "Que quien programa se reconozca en 20 segundos" }, "2026-11-03"),
  "barba-negra": facts({ pt: "Edit de cenas e música no ritmo de uma trend", en: "An edit of scenes and music on a trend's beat", es: "Edit de escenas y música al ritmo de una tendencia" }, "2026-11-08"),
  "buraco-negro-edit": facts({ pt: "Ir do código ao render no tempo da música", en: "Go from the code to the render on the music's beat", es: "Ir del código al render al ritmo de la música" }, "2026-11-15"),
  "gojinho-barulho": facts({ pt: "Entrar numa trend com código no lugar dos objetos", en: "Join a trend with code in place of the objects", es: "Sumarse a una tendencia con código en lugar de objetos" }, "2026-11-05"),
  "star-shopping-code": facts(LYRICS, "2026-11-29"),
  "cinnamon-code": facts(LYRICS, "2026-12-03"),
  "mockingbird-code": facts(LYRICS, "2026-12-03"),
  "kids-code": facts(LYRICS, "2026-12-03"),
  "nojo-code": facts(LYRICS, "2026-12-16", [TT]),
  cosmos: facts({ pt: "Um zoom contínuo em shader, sem nenhum corte", en: "A continuous shader zoom, without a single cut", es: "Un zoom continuo en shader, sin ningún corte" }, null),
  explosion: facts({ pt: "Física de partículas que vira interface", en: "Particle physics that turns into an interface", es: "Física de partículas que se vuelve interfaz" }, null),
  reel: facts({ pt: "Um site nascendo, todo animado em código", en: "A site being born, all animated in code", es: "Un sitio naciendo, todo animado en código" }, null),
  unveil: facts({ pt: "Revelar um produto em 3D com partículas", en: "Reveal a product in 3D with particles", es: "Revelar un producto en 3D con partículas" }, null),
  timescale: facts({ pt: "Uma história longa numa só jornada de câmera", en: "A long story in a single camera journey", es: "Una historia larga en un solo viaje de cámara" }, null),
  blackhole: facts({ pt: "Física real de buraco negro, com trilha feita em código", en: "Real black-hole physics, with a score made in code", es: "Física real de agujero negro, con banda sonora hecha en código" }, null),
  "ai-evolution": facts({ pt: "Sete cenas que se transformam sem cortar", en: "Seven scenes that transform without a cut", es: "Siete escenas que se transforman sin cortar" }, "2026-07-12"),
  // -- Presentations --
  "terral-filme": facts(MINUTE, "2026-07-30"),
  "kavita-drones-filme": facts(MINUTE, "2026-08-01"),
  "kavita-institucional-filme": facts(MINUTE, "2026-08-01"),
  "atelier-vertex-filme": facts(MINUTE, "2026-08-01"),
  "aurex-timepieces-filme": facts(MINUTE, "2026-08-01"),
  "aurex-motors-filme": facts(MINUTE, "2026-08-01"),
  "rockverse-filme": facts(MINUTE, "2026-08-01"),
  "one-piece-filme": facts(MINUTE, "2026-08-01"),
  "loja-iphone-filme": facts({ pt: "Mostrar a loja e o painel por dentro", en: "Show the shop and its dashboard from the inside", es: "Mostrar la tienda y su panel por dentro" }, "2026-06-25"),
  "vingadores-rolagem": facts({ pt: "Mostrar o site conceito numa rolagem só", en: "Show the concept site in a single scroll", es: "Mostrar el sitio conceptual en un solo scroll" }, "2026-11-27", [TT, IG]),
  "vingadores-cortes": facts({ pt: "Mostrar o site conceito em cortes rápidos", en: "Show the concept site in quick cuts", es: "Mostrar el sitio conceptual en cortes rápidos" }, "2026-11-27", [TT, IG]),
  "vingadores-notebook": facts({ pt: "Mostrar o site conceito num notebook", en: "Show the concept site on a laptop", es: "Mostrar el sitio conceptual en un portátil" }, "2026-11-27", [TT, IG]),
  "vingadores-antes-depois": facts({ pt: "Mostrar o antes e o depois do site conceito", en: "Show the concept site before and after", es: "Mostrar el antes y el después del sitio conceptual" }, "2026-11-27", [TT, IG]),
  "milo-nexus": facts({ pt: "Apresentar um site conceito pelo mascote da MilWeb", en: "Present a concept site through MilWeb's mascot", es: "Presentar un sitio conceptual con la mascota de MilWeb" }, "2026-07-02"),
  "fala-comigo": facts({ pt: "Apresentar a MilWeb e o caminho até o orçamento", en: "Present MilWeb and the way to a quote", es: "Presentar MilWeb y el camino hasta el presupuesto" }, "2026-08-13"),
  showreel: facts({ pt: "Mostrar vários sites da MilWeb num vídeo só", en: "Show many of MilWeb's sites in a single film", es: "Mostrar varios sitios de MilWeb en un solo vídeo" }, "2026-09-04"),
  "isso-nao-e-um-jogo": facts({ pt: "Apresentar o MilWeb HQ, a agência de IA", en: "Present the MilWeb HQ, the AI agency", es: "Presentar el MilWeb HQ, la agencia de IA" }, "2026-12-14", [IG]),
  // -- Commercial & Advertising --
  "kavita-comercial": facts({ pt: "Mostrar por que comprar o drone da Kavita", en: "Show why to buy Kavita's drone", es: "Mostrar por qué comprar el dron de Kavita" }, "2026-10-24", [IG]),
  "kavita-mineiro": facts({ pt: "Levar o produtor ao orçamento no site", en: "Bring the farmer to the quote on the site", es: "Llevar al productor al presupuesto en el sitio" }, "2026-12-15", [IG]),
  "iphone-vinheta": facts({ pt: "Abrir os anúncios da Loja de iPhone", en: "Open the iPhone shop's ads", es: "Abrir los anuncios de la tienda de iPhone" }, "2026-06-10"),
  "milweb-invisivel": facts({ pt: "Vender site para quem ainda não tem", en: "Sell a site to whoever has none yet", es: "Vender un sitio a quien todavía no tiene" }, "2026-06-25"),
  "milweb-lojas": facts({ pt: "Vender site para lojista que só usa rede social", en: "Sell a site to shopkeepers who only use social media", es: "Vender un sitio al comerciante que solo usa redes" }, "2026-06-24"),
  "site-importa": facts({ pt: "Convencer quem ainda não tem site", en: "Win over whoever has no site yet", es: "Convencer a quien todavía no tiene sitio" }, "2026-08-15"),
  auditoria: facts({ pt: "Trazer pedidos de auditoria grátis", en: "Bring in requests for a free audit", es: "Traer pedidos de auditoría gratis" }, "2026-08-15"),
  "parece-amador": facts({ pt: "Mostrar o custo de um site lento", en: "Show what a slow site costs", es: "Mostrar lo que cuesta un sitio lento" }, "2026-08-15"),
  "sede-01-terreo": facts({ pt: "Levar ao WhatsApp mostrando a sede", en: "Lead to WhatsApp by showing the headquarters", es: "Llevar al WhatsApp mostrando la sede" }, "2026-12-10", [IG, TT]),
  "sede-02-projetos": facts({ pt: "Mostrar que cliente é cliente e estudo é estudo", en: "Show that a client is a client and a study a study", es: "Mostrar que cliente es cliente y estudio es estudio" }, "2026-12-11", [IG, TT]),
  "sede-03-midia": facts({ pt: "Vender o vídeo junto com o site", en: "Sell the video along with the site", es: "Vender el vídeo junto con el sitio" }, "2026-12-11", [IG, TT]),
  "sede-04-rascunho": facts({ pt: "Mostrar que o erro fica na sala de rascunho", en: "Show that mistakes stay in the sketch room", es: "Mostrar que el error se queda en la sala de borradores" }, "2026-12-11", [IG, TT]),
  "site-mineiro": facts({ pt: "Chamar atenção com sotaque e bordão", en: "Catch the eye with an accent and a catchphrase", es: "Llamar la atención con acento y un lema" }, "2026-12-14", [IG]),
  "hq-agencia-mineiro": facts({ pt: "Vender o site, com a agência de prova", en: "Sell the site, with the agency as proof", es: "Vender el sitio, con la agencia como prueba" }, "2026-12-14", [IG]),
  // -- Content & Social --
  "cerebro-llm": facts({ pt: "Explicar como um modelo de linguagem funciona", en: "Explain how a language model works", es: "Explicar cómo funciona un modelo de lenguaje" }, "2026-10-20"),
  "gojinho-voz": facts({ pt: "Explicar como uma IA copia uma voz", en: "Explain how an AI copies a voice", es: "Explicar cómo una IA copia una voz" }, "2026-10-23"),
  "gojinho-landing": facts({ pt: "Explicar o que faz uma landing page funcionar", en: "Explain what makes a landing page work", es: "Explicar qué hace funcionar una landing page" }, "2026-10-29"),
  "binance-ataque": facts({ pt: "Explicar um ataque com o que já se sabe", en: "Explain an attack with what is known so far", es: "Explicar un ataque con lo que ya se sabe" }, "2026-11-02"),
  "ultron-tech": facts({ pt: "Separar o que é filme do que já existe", en: "Tell what is film from what already exists", es: "Separar lo que es película de lo que ya existe" }, "2026-11-09"),
  "novela-nvidia": facts({ pt: "Contar a história da Nvidia em capítulos", en: "Tell Nvidia's story in chapters", es: "Contar la historia de Nvidia en capítulos" }, "2026-11-23", [YT]),
  "resumo-html-css": facts({ pt: "Ensinar HTML e CSS sem enrolação", en: "Teach HTML and CSS without the padding", es: "Enseñar HTML y CSS sin rodeos" }, "2026-11-15", [YT]),
  "resumo-logica": facts({ pt: "Ensinar lógica de programação do zero", en: "Teach programming logic from scratch", es: "Enseñar lógica de programación desde cero" }, "2026-11-22", [YT]),
  "gojinho-rea": facts({ pt: "Explicar engenharia reversa com IA em 30 segundos", en: "Explain reverse engineering with AI in 30 seconds", es: "Explicar ingeniería inversa con IA en 30 segundos" }, "2026-10-23"),
  // -- Behind the scenes & Experiments --
  "sede-como-foi-feita-a": facts({ pt: "Mostrar a sede sendo construída, captura a captura", en: "Show the headquarters being built, capture by capture", es: "Mostrar la sede construyéndose, captura a captura" }, "2026-12-04", [TT, IG]),
  "sede-como-foi-feita-b": facts({ pt: "Mostrar os pedidos e o código por trás da sede", en: "Show the requests and the code behind the headquarters", es: "Mostrar los pedidos y el código detrás de la sede" }, "2026-12-04", [TT, IG]),
  "sede-youtube": facts({ pt: "Explicar cada parte da sede e a tecnologia dela", en: "Explain each part of the headquarters and its technology", es: "Explicar cada parte de la sede y su tecnología" }, "2026-12-11", [YT]),
  "arvore-de-natal": facts({ pt: "Testar uma animação feita só com Python", en: "Try out an animation made with nothing but Python", es: "Probar una animación hecha solo con Python" }, "2026-12-13", [TT]),
  // 21 Dec 2026: the sketch room's pieces, each filmed for a minute from its site running locally.
  "imperio-cafe-60s": facts(MINUTE, "2026-12-21"),
  "panico-de-estado-60s": facts(MINUTE, "2026-12-21"),
  "one-piece-60s": facts(MINUTE, "2026-12-21"),
  "age-of-dragons-60s": facts(MINUTE, "2026-12-21"),
  "spiderman-bnd-60s": facts(MINUTE, "2026-12-21"),
  "vingadores-60s": facts(MINUTE, "2026-12-21"),
  "as-copas-60s": facts(MINUTE, "2026-12-21"),
  "real-madrid-60s": facts(MINUTE, "2026-12-21"),
  "atlas-politico-60s": facts(MINUTE, "2026-12-21"),
  "akatsuki-60s": facts(MINUTE, "2026-12-21"),
  "nexus-geek-60s": facts(MINUTE, "2026-12-21"),
};

/**
 * The films that can be walked through on the Media Studio's floor (22 Dec 2026, Rick's brief for the
 * room: "Caminhar pelo vídeo"): one from each category, the first the one the room opens on. Each is a
 * short excerpt (`from` to `to`, seconds): the strip on the floor carries its frames, and walking along
 * it goes through them. `still` is the moment the main screen rests on, a clean frame of the film.
 * `source`, where the film's master is on this machine, gives sharper frames than the page's own copy.
 *
 * `cuts` are the hard cuts inside the excerpt, looked at one by one (the frame before and the frame
 * after): FFmpeg's scene score takes a title that comes in at once, or a fast scroll, for a cut. A film
 * with none is one take, and the room says so. Not here: the iPhone shop's film, which ends on the
 * placeholder text of the tool it was closed in.
 */
export interface Walk {
  readonly slug: string;
  readonly from: number;
  readonly to: number;
  readonly still: number;
  readonly cuts: readonly number[];
  readonly source?: string;
}

export const WALKS: readonly Walk[] = [
  { slug: "terral-filme", from: 3, to: 23, still: 1.5, cuts: [], source: "midia/milweb/videos/sites-em-1-minuto/2026-07-30-terral-60s-master.mp4" },
  { slug: "cosmos", from: 1, to: 21, still: 5, cuts: [] },
  { slug: "kavita-comercial", from: 3, to: 23, still: 7, cuts: [5.53, 10.23, 12.37, 16.73, 21.97] },
  { slug: "novela-nvidia", from: 20, to: 40, still: 28.5, cuts: [23.53, 27.2, 32.2] },
  { slug: "sede-youtube", from: 10, to: 30, still: 11, cuts: [12.17, 22.63] },
];

/** Films whose measured cuts are not cuts, looked at from end to end: what the measure takes for one is a title coming in, or a dissolve. */
export const ONE_TAKE: readonly string[] = ["terral-filme", "cosmos"];

/**
 * The skill the films are made with: Rick's, public on GitHub. Everything here is what its own
 * repository says (README.md and README.pt-BR.md of rickjs2005/milweb-video-studio, its LICENSE,
 * read on 3 Dec 2026): its description, its version, what it does — six of the lines its README
 * lists, in its words —, the order it works in, the tools it runs or guides, its licence.
 */
export const SKILL = {
  name: "MilWeb Video Studio",
  url: "https://github.com/rickjs2005/milweb-video-studio",
  description: {
    pt: "Skill para o Claude Code: pesquisa, direção, Higgsfield, edição, motion, áudio e revisão de vídeos para cada plataforma.",
    en: "A skill for Claude Code: research, direction, Higgsfield, editing, motion, audio and review of videos for each platform.",
    es: "Skill para Claude Code: investigación, dirección, Higgsfield, edición, motion, audio y revisión de vídeos para cada plataforma.",
  },
  version: "0.7.0",
  licence: "MIT",
  kind: {
    pt: "Skill em português com análise local de referências, projetos de vídeo editáveis em HyperFrames, verificações FFmpeg e voz/legendas locais opcionais.",
    en: "A Portuguese-language skill with local reference analysis, editable HyperFrames video projects, FFmpeg quality checks and optional local speech and subtitles.",
    es: "Skill en portugués con análisis local de referencias, proyectos de vídeo editables en HyperFrames, verificaciones con FFmpeg y voz y subtítulos locales opcionales.",
  },
  does: [
    {
      pt: "Pergunta a rede e faz perguntas aos poucos, sem repetir respostas.",
      en: "Asks for the network and asks specific questions gradually, without repeating answered ones.",
      es: "Pregunta la red y hace preguntas de a poco, sin repetir respuestas.",
    },
    {
      pt: "Analisa um vídeo de referência, adapta a linguagem visual e constrói a composição editável.",
      en: "Inspects a reference video, maps its visual language and authors an editable composition.",
      es: "Analiza un vídeo de referencia, adapta el lenguaje visual y construye la composición editable.",
    },
    {
      pt: "Coordena cinco especialistas: Pinterest, TikTok, Instagram, LinkedIn e YouTube Shorts.",
      en: "Coordinates five specialists: Pinterest, TikTok, Instagram, LinkedIn and YouTube Shorts.",
      es: "Coordina cinco especialistas: Pinterest, TikTok, Instagram, LinkedIn y YouTube Shorts.",
    },
    {
      pt: "Planeja roteiro, shot list, ritmo, transições e captura real de sites.",
      en: "Plans script, shot list, pacing, transitions and real website capture.",
      es: "Planifica guion, shot list, ritmo, transiciones y captura real de sitios.",
    },
    {
      pt: "Orienta a montagem com Remotion, FFmpeg, Higgsedit ou o editor do projeto.",
      en: "Guides editing with Remotion, FFmpeg, Higgsedit or the project's editor.",
      es: "Orienta el montaje con Remotion, FFmpeg, Higgsedit o el editor del proyecto.",
    },
    {
      pt: "Trabalha voz, trilha, SFX, legendas e revisão audiovisual.",
      en: "Handles voice, music, SFX, captions and audiovisual review.",
      es: "Trabaja voz, música, SFX, subtítulos y revisión audiovisual.",
    },
  ],
  flow: [
    { pt: "Briefing", en: "Briefing", es: "Briefing" },
    { pt: "Pesquisa", en: "Research", es: "Investigación" },
    { pt: "Direção", en: "Direction", es: "Dirección" },
    { pt: "Roteiro", en: "Script", es: "Guion" },
    { pt: "Cenas", en: "Scenes", es: "Escenas" },
    { pt: "Edição", en: "Editing", es: "Edición" },
    { pt: "Áudio", en: "Audio", es: "Audio" },
    { pt: "Revisão", en: "Review", es: "Revisión" },
  ],
  tools: ["HyperFrames", "FFmpeg", "Remotion", "Kokoro ONNX", "faster-whisper", "Higgsfield"],
} as const;
