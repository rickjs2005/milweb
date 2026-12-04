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
 */
type Words = { pt: string; en: string; es: string };

/** The sections of the programme, in the order they are shown. */
export const SECTIONS = ["code", "milweb", "sites", "gojinho", "music"] as const;
export type FilmSection = (typeof SECTIONS)[number];

/** The light site's own films are films made in code. */
export const LIGHT_SECTION: FilmSection = "code";

export interface ExtraFilm {
  readonly slug: string;
  readonly section: FilmSection;
  readonly source: string;
  readonly title: Words;
  readonly description: Words;
  readonly tags: readonly string[];
  /** Its poster: a frame of the film, this far into it (a fraction of its length). */
  readonly poster: number;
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
  // -- made in code ------------------------------------------------------------------------
  {
    // remotion-video/src/ai-evolution/AIEvolutionVideo.tsx, its comment.
    slug: "ai-evolution",
    section: "code",
    source: "remotion-video/out/ai-evolution.mp4",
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
    section: "code",
    source: "remotion-video/out/cerebro-llm/cerebro-llm.mp4",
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
  // -- MilWeb ------------------------------------------------------------------------------
  {
    // remotion-video, branch reels-marketing: src/notebook/props.ts and .tts/narrate.py (v4, 13 Aug 2026).
    slug: "fala-comigo",
    section: "milweb",
    source: "remotion-video/out/notebook-showcase.mp4",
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
    section: "milweb",
    source: "remotion-video/out/milweb-portfolio-showreel-vertical.mp4",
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
    section: "milweb",
    source: "kavita-comercial/entrega/kavita-comercial-v2.mp4",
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
    section: "milweb",
    source: "remotion-video/out/milweb/site-importa.mp4",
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
    section: "milweb",
    source: "remotion-video/out/milweb/auditoria-ao-vivo.mp4",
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
    section: "milweb",
    source: "remotion-video/out/milweb/parece-amador.mp4",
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
    section: "milweb",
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
    section: "milweb",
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
    section: "milweb",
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
    section: "milweb",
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
    section: "milweb",
    source: "milweb-conteudos/marcas/milweb/pecas/2026-11-27-tiktok-reels-vingadores-rolagem/vingadores-doomsday-v5.mp4",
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
    section: "milweb",
    source: "milweb-conteudos/marcas/milweb/pecas/2026-11-27-tiktok-reels-vingadores-doomsday/vingadores-doomsday-v2.mp4",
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
    section: "milweb",
    source: "milweb-conteudos/marcas/milweb/pecas/2026-11-27-tiktok-reels-vingadores-notebook/vingadores-doomsday-v3.mp4",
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
    section: "milweb",
    source: "milweb-conteudos/marcas/milweb/pecas/2026-11-27-tiktok-reels-vingadores-antes-depois/vingadores-antes-depois-v1.mp4",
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
  // -- sites on film --------------------------------------------------------------------------
  {
    // Videos/TERRAL/terral-60s-master.mp4 (30 Jul 2026), the one of the three still there.
    slug: "terral-filme",
    section: "sites",
    source: "~/Videos/TERRAL/terral-60s-master.mp4",
    title: same("Terral · 60 s"),
    description: siteFilm("Terral"),
    tags: ["Puppeteer", "FFmpeg"],
    poster: 0.05,
    unofficial: false,
  },
  {
    slug: "kavita-drones-filme",
    section: "sites",
    source: "~/Videos/TERRAL/kavita-drones-60s-divulgacao.mp4",
    title: same("Kavita Drones · 60 s"),
    description: siteFilm("da Kavita Drones"),
    tags: ["FFmpeg"],
    poster: 0.1,
    unofficial: false,
  },
  {
    slug: "kavita-institucional-filme",
    section: "sites",
    source: "~/Videos/TERRAL/kavita-institucional-60s-web.mp4",
    title: same("Kavita · 60 s"),
    description: siteFilm("institucional da Kavita"),
    tags: ["FFmpeg"],
    poster: 0.05,
    unofficial: false,
  },
  {
    slug: "atelier-vertex-filme",
    section: "sites",
    source: "~/Videos/TERRAL/atelier-vertex-v2-60s-web.mp4",
    title: same("Atelier Vertex · 60 s"),
    description: siteFilm("Atelier Vertex"),
    tags: ["FFmpeg"],
    poster: 0.05,
    unofficial: false,
  },
  {
    slug: "aurex-timepieces-filme",
    section: "sites",
    source: "~/Videos/TERRAL/aurex-timepieces-60s-web.mp4",
    title: same("Aurex Timepieces · 60 s"),
    description: siteFilm("Aurex Timepieces"),
    tags: ["FFmpeg"],
    poster: 0.2,
    unofficial: false,
  },
  {
    slug: "aurex-motors-filme",
    section: "sites",
    source: "~/Videos/TERRAL/aurex-motors-60s-web.mp4",
    title: same("Aurex Motors · 60 s"),
    description: siteFilm("Aurex Motors"),
    tags: ["FFmpeg"],
    poster: 0.45,
    unofficial: false,
  },
  {
    slug: "rockverse-filme",
    section: "sites",
    source: "~/Videos/TERRAL/rockverse-60s-web.mp4",
    title: same("Rockverse · 60 s"),
    description: siteFilm("Rockverse"),
    tags: ["FFmpeg"],
    poster: 0.05,
    unofficial: true,
  },
  {
    slug: "one-piece-filme",
    section: "sites",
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
    section: "sites",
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
  // -- Gojinho Dev ---------------------------------------------------------------------------
  {
    // gojinho-voz/README.md and TITULO-E-DESCRICAO.md.
    slug: "gojinho-voz",
    section: "gojinho",
    source: "gojinho-voz/entrega/gojinho-voz.mp4",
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
    section: "gojinho",
    source: "gojinho-landing/entrega/gojinho-landing.mp4",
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
  {
    // remotion-video/src/cenas/exemplos/apps-mudaram.json.
    slug: "apps-mudaram",
    section: "gojinho",
    source: "remotion-video/out/cenas/apps-mudaram.mp4",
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
    section: "gojinho",
    source: "remotion-video/out/binance-ataque/binance-ataque-legendado.mp4",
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
    section: "gojinho",
    source: "remotion-video/out/ultron-tech/ultron-tech-v1.mp4",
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
    section: "gojinho",
    source: "remotion-video/out/barba-negra/barba-negra-vibes.mp4",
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
    section: "gojinho",
    source: "gojinho-novela-nvidia/entrega/a-novela-da-nvidia.mp4",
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
    section: "gojinho",
    source: "gojinho-html-css/entrega/resumo-honesto-html-css.mp4",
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
    section: "gojinho",
    source: "milweb-conteudos/marcas/gojinho-dev/pecas/2026-11-22-youtube-resumo-honesto-logica/resumo-honesto-logica-de-programacao.mp4",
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
    section: "gojinho",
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
    section: "gojinho",
    source: "remotion-video/out/buraco-negro-edit-com-musica.mp4",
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
    section: "gojinho",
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
  // -- lyrics into code ----------------------------------------------------------------------
  {
    // remotion-video/src/lyric-code/starshopping.ts, its comment; the version with the song, made 29 Nov 2026.
    slug: "star-shopping-code",
    section: "music",
    source: "remotion-video/out/star-shopping-code-com-musica.mp4",
    title: { pt: "Star Shopping em código", en: "Star Shopping in code", es: "Star Shopping en código" },
    description: lyric("Star Shopping", "Lil Peep", "1:35"),
    tags: ["Remotion", "React", "faster-whisper"],
    poster: 0.9,
    unofficial: true,
  },
  {
    // remotion-video/src/lyric-code/cinnamon.ts (approved by Rick on 15 Nov 2026), rendered again on 3 Dec 2026, the song laid from t0 that evening.
    slug: "cinnamon-code",
    section: "music",
    source: "remotion-video/out/lyric/cinnamon-code-com-musica.mp4",
    title: { pt: "Cinnamon Girl em código", en: "Cinnamon Girl in code", es: "Cinnamon Girl en código" },
    description: lyric("Cinnamon Girl", "Lana Del Rey", "0:40"),
    tags: ["Remotion", "React", "faster-whisper"],
    poster: 0.9,
    unofficial: true,
  },
  {
    // remotion-video/src/lyric-code/mockingbird.ts, rendered again on 3 Dec 2026, the song laid from t0 that evening.
    slug: "mockingbird-code",
    section: "music",
    source: "remotion-video/out/lyric/mockingbird-code-com-musica.mp4",
    title: { pt: "Mockingbird em código", en: "Mockingbird in code", es: "Mockingbird en código" },
    description: lyric("Mockingbird", "Eminem", "3:30"),
    tags: ["Remotion", "React", "faster-whisper"],
    poster: 0.9,
    unofficial: true,
  },
  {
    // remotion-video/src/lyric-code/kids.ts, rendered again on 3 Dec 2026, the song laid from t0 that evening.
    slug: "kids-code",
    section: "music",
    source: "remotion-video/out/lyric/kids-code-com-musica.mp4",
    title: { pt: "Kids em código", en: "Kids in code", es: "Kids en código" },
    description: lyric("Kids", "Current Joys", "0:31"),
    tags: ["Remotion", "React", "faster-whisper"],
    poster: 0.9,
    unofficial: true,
  },
];

/**
 * The films on the Media Studio's Content Wall (3 Dec 2026, night: Rick's brief turns the media
 * floor into a studio), in the order they hang from the lifts' end towards the main screen:
 * upright and wide in turn, each in the shape it was made in (`exhibits` in floors.json says
 * which spot is wide). Real work only: the showreel, a commercial, a site filmed whole, the
 * channel's explainers and talks, a film made in code, a song typed as code. Stood at, each plays
 * its film with its sound (the site filmed whole has none: it was made silent); the rest of the
 * programme is chosen in the bar.
 */
export const FOYER: readonly string[] = [
  "showreel", "terral-filme", "kavita-comercial", "novela-nvidia", "cosmos",
  "loja-iphone-filme", "gojinho-voz", "resumo-logica", "cinnamon-code",
];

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
