/**
 * Pieces Rick asked to hang in the building that the light site (projetos/milweb) has no page
 * for (2 Dec 2026). The light site stays the one place where a project is written; these are
 * the exception, and are written from nothing but what each repository says of itself — its
 * description on GitHub, its README, the title of its page, the dependencies in its
 * package.json — and shown with a picture that is the repository's own (pictures/). No problem,
 * no result, no client, no number is claimed here that the repository does not state: a piece
 * whose relation to a real company is not written down says nothing about it.
 *
 * When the light site gains a page for one of them, take it out of here: the light site's goes
 * first (tools/content/sync.mts).
 */
type Words = { pt: string; en: string; es: string };

export interface Extra {
  readonly slug: string;
  readonly title: string;
  readonly year: number | null;
  /** One line: what it is. */
  readonly tagline: Words;
  /** A sentence or two more, from the README, or null where it says no more. */
  readonly summary: Words | null;
  readonly stack: readonly string[];
  /** An address that was seen to answer and to be this piece (2 Dec 2026), or null. */
  readonly live: string | null;
  /** The file in pictures/, or null for a piece whose picture is a capture of its live address. */
  readonly picture: string | null;
  /** What it is, in the light site's vocabulary, where the repository says so; or null. */
  readonly status: Words | null;
  /** A fan's or an independent concept about somebody else's brand: the repository says so itself. */
  readonly unofficial: boolean;
}

const OWN: Words = { pt: "Projeto autoral", en: "Personal project", es: "Proyecto propio" };
const FAN: Words = { pt: "Conceito de fã · não oficial", en: "Fan concept · unofficial", es: "Concepto de fan · no oficial" };

export const EXTRAS: readonly Extra[] = [
  {
    slug: "milweb",
    title: "MilWeb",
    year: null,
    tagline: {
      pt: "O site anterior da MilWeb · portfólio freelancer full-stack",
      en: "MilWeb's previous site · full-stack freelance portfolio",
      es: "El sitio anterior de MilWeb · portafolio freelance full-stack",
    },
    summary: null,
    stack: ["Next.js", "TypeScript", "Tailwind", "GSAP"],
    // The site this building replaced at milweb.com.br on 4 Dec 2026: shown by its pictures, no longer live.
    live: null,
    picture: null,
    status: OWN,
    unofficial: false,
  },
  {
    slug: "samira-store",
    title: "Samira Store",
    year: null,
    tagline: {
      pt: "Boutique de moda, perfumaria e cosméticos",
      en: "Fashion, perfume and cosmetics boutique",
      es: "Boutique de moda, perfumería y cosméticos",
    },
    summary: null,
    stack: ["Next.js", "React", "GSAP", "Lenis", "Framer Motion"],
    live: null,
    picture: "samira-store.jpg",
    status: null,
    unofficial: false,
  },
  {
    slug: "spiderman-bnd",
    title: "Spider-Man: Brand New Day",
    year: 2026,
    tagline: {
      pt: "Site-conceito de fã · mergulho em 3D e história guiada pelo scroll",
      en: "Fan concept site · a 3D dive and a scroll-driven story",
      es: "Sitio-concepto de fan · inmersión en 3D e historia guiada por el scroll",
    },
    summary: {
      pt: "Página única cinematográfica em torno da campanha do filme: abre num mergulho em 3D, do olho da máscara a um diorama de Nova York, e segue numa história em quadros, vilões e trailer. Sem vínculo com Marvel, Sony Pictures ou Disney; nenhum logotipo oficial é usado como marca do site.",
      en: "A one-page cinematic site built around the film's campaign: it opens on a 3D dive, from the mask's eye into a New York diorama, and goes on as a story of comic panels, villains and the trailer. Not affiliated with Marvel, Sony Pictures or Disney; no official logo is used as the site's branding.",
      es: "Página única cinematográfica en torno a la campaña de la película: abre con una inmersión en 3D, del ojo de la máscara a un diorama de Nueva York, y sigue como una historia de viñetas, villanos y tráiler. Sin vínculo con Marvel, Sony Pictures o Disney; ningún logotipo oficial se usa como marca del sitio.",
    },
    stack: ["Next.js", "React", "Three.js", "React Three Fiber", "GSAP", "Lenis"],
    live: null,
    picture: "spiderman-bnd.jpg",
    status: FAN,
    unofficial: true,
  },
  {
    slug: "real-madrid-legacy",
    title: "Real Madrid — The Eternal Club",
    year: 2026,
    tagline: {
      pt: "Experiência cinematográfica de fã · a história do clube em 10 capítulos",
      en: "A fan's cinematic experience · the club's history in 10 chapters",
      es: "Experiencia cinematográfica de fan · la historia del club en 10 capítulos",
    },
    summary: {
      pt: "Página única guiada pelo scroll sobre a história do Real Madrid: filme de abertura controlado pelo scroll, central de partidas e sala de notícias com dados de um retrato editorial, não ao vivo. Sem vínculo com o Real Madrid C.F.",
      en: "A scroll-driven one-page experience about the history of Real Madrid: an opening film scrubbed by scroll, a match centre and a newsroom fed by an editorial snapshot, not live data. Not affiliated with Real Madrid C.F.",
      es: "Página única guiada por el scroll sobre la historia del Real Madrid: película de apertura controlada por el scroll, centro de partidos y sala de noticias con datos de una instantánea editorial, no en vivo. Sin vínculo con el Real Madrid C.F.",
    },
    stack: ["Vite", "React", "Three.js", "GSAP", "Lenis", "Tailwind"],
    live: null,
    picture: "real-madrid-legacy.webp",
    status: FAN,
    unofficial: true,
  },
  {
    slug: "vingadores-doutor-destino",
    title: "Vingadores: Doutor Destino",
    year: 2026,
    tagline: {
      pt: "Conceito cinematográfico independente para o filme",
      en: "An independent cinematic concept for the film",
      es: "Concepto cinematográfico independiente para la película",
    },
    summary: null,
    stack: ["Next.js", "React", "GSAP", "Lenis"],
    live: null,
    picture: "vingadores-doutor-destino.jpg",
    status: FAN,
    unofficial: true,
  },
  {
    slug: "vorcaro-film",
    title: "Daniel Vorcaro — Ascensão e Queda",
    year: 2026,
    tagline: {
      pt: "Filme documental interativo no navegador · o scroll é a linha do tempo",
      en: "An interactive documentary film in the browser · the scroll is the timeline",
      es: "Película documental interactiva en el navegador · el scroll es la línea de tiempo",
    },
    summary: {
      pt: "Filme documental dentro do navegador: 13 min 29 s em 34 cenas, num palco fixo de 1920 × 1080, feito para ser gravado da tela.",
      en: "A documentary film inside the browser: 13 min 29 s in 34 scenes, on a fixed 1920 × 1080 stage, made to be recorded from the screen.",
      es: "Película documental dentro del navegador: 13 min 29 s en 34 escenas, en un escenario fijo de 1920 × 1080, hecha para grabarse de la pantalla.",
    },
    stack: ["Next.js", "React", "GSAP", "Lenis"],
    live: "https://vorcaro-film.vercel.app",
    // A frame of the film's opening (the page itself marks it "conceptual image"), not its dark first second.
    picture: "vorcaro-film.jpg",
    status: OWN,
    unofficial: false,
  },
  // The Lab's new experiments (Rick chose them by number on 3 Dec 2026: 74, 80, 39, 28, 64). They
  // run on his machine, not at an address, except the interview trainer: their pictures are
  // captures of each one running, made for this (pictures/), with nothing private on them.
  {
    // projetos/ferramentas/milclip, README. The picture: its own test run (tests/.out/simples-pronto.png).
    slug: "milclip",
    title: "MilClip",
    year: 2026,
    tagline: {
      pt: "Lives gravadas viram cortes verticais com legenda · roda no próprio computador",
      en: "Recorded live streams become captioned vertical clips · it runs on one's own computer",
      es: "Directos grabados se convierten en cortes verticales con subtítulos · corre en el propio ordenador",
    },
    summary: {
      pt: "Cola-se o link da live (YouTube, Twitch ou TikTok): o vídeo é baixado e transcrito palavra a palavra, os trechos são sugeridos pelo volume, pelo movimento, pelas trocas de cena e pelo ritmo da fala, e os MP4 verticais saem com legenda, sem login. Na tela, cortes de teste do filme aberto Big Buck Bunny (© Blender Foundation, CC BY 3.0).",
      en: "Paste a live stream's link (YouTube, Twitch or TikTok): the video is downloaded and transcribed word by word, cuts are suggested from loudness, movement, scene changes and the pace of speech, and captioned vertical MP4s come out, with no login. On screen, test cuts of the open film Big Buck Bunny (© Blender Foundation, CC BY 3.0).",
      es: "Se pega el enlace del directo (YouTube, Twitch o TikTok): el vídeo se descarga y se transcribe palabra por palabra, los cortes se sugieren por el volumen, el movimiento, los cambios de escena y el ritmo del habla, y salen los MP4 verticales con subtítulos, sin login. En pantalla, cortes de prueba de la película abierta Big Buck Bunny (© Blender Foundation, CC BY 3.0).",
    },
    stack: ["Next.js", "Python", "FastAPI", "faster-whisper", "FFmpeg", "yt-dlp"],
    live: null,
    picture: "milclip.png",
    status: OWN,
    unofficial: false,
  },
  {
    // projetos/ferramentas/rick-clone, README (v0.2). The picture: its panel, with the voice and face services stopped.
    slug: "rick-clone",
    title: "Rick Clone",
    year: 2026,
    tagline: {
      pt: "Clone digital: rosto real, voz e respostas do Claude, rodando no próprio computador",
      en: "A digital clone: a real face, a voice and Claude's answers, running on one's own computer",
      es: "Un clon digital: rostro real, voz y respuestas de Claude, corriendo en el propio ordenador",
    },
    summary: {
      pt: "A boca do vídeo é redesenhada para acompanhar a fala (Wav2Lip na GPU integrada), a voz é sintetizada no próprio computador e as perguntas faladas são transcritas ali mesmo; a resposta do Claude chega em trechos, e cada trecho vira voz e vídeo.",
      en: "The mouth in the video is redrawn to follow the speech (Wav2Lip on the integrated GPU), the voice is synthesised on the computer itself and spoken questions are transcribed there too; Claude's answer comes in pieces, and each piece becomes voice and video.",
      es: "La boca del vídeo se redibuja para acompañar el habla (Wav2Lip en la GPU integrada), la voz se sintetiza en el propio ordenador y las preguntas habladas se transcriben allí mismo; la respuesta de Claude llega por partes, y cada parte se vuelve voz y vídeo.",
    },
    stack: ["Python", "FastAPI", "Wav2Lip", "OpenVINO", "faster-whisper", "Claude Code"],
    live: null,
    picture: "rick-clone.png",
    status: OWN,
    unofficial: false,
  },
  {
    // github.com/rickjs2005/my-company-ai (projetos/ferramentas/milweb-hq-publico), README. The picture: the
    // MilWeb HQ it is the public version of (milweb-hq/.hq-proof), its social media room.
    slug: "my-company-ai",
    title: "My Company AI",
    year: 2026,
    tagline: {
      pt: "Uma empresa de agentes de IA num escritório em pixel art · cada agente é uma sessão real do Claude Code",
      en: "A company of AI agents in a pixel-art office · every agent is a real Claude Code session",
      es: "Una empresa de agentes de IA en una oficina en pixel art · cada agente es una sesión real de Claude Code",
    },
    summary: {
      pt: "Versão pública do MilWeb HQ: a empresa ganha um nome, contrata agentes com funções (coordenação, pesquisa, criação, revisão), recebe pedidos em linguagem comum e entrega para revisão antes de qualquer coisa sair do computador.",
      en: "The public version of MilWeb HQ: the company gets a name, hires agents with roles (coordination, research, creation, review), takes requests in plain language and hands work in for review before anything leaves the computer.",
      es: "La versión pública de MilWeb HQ: la empresa recibe un nombre, contrata agentes con funciones (coordinación, investigación, creación, revisión), recibe pedidos en lenguaje común y entrega para revisión antes de que algo salga del ordenador.",
    },
    stack: ["React", "Vite", "Three.js", "Node.js", "SQLite", "Claude Code"],
    live: null,
    picture: "my-company-ai.png",
    status: OWN,
    unofficial: false,
  },
  {
    // github.com/rickjs2005/llm-interview-academy, README. Online: its picture is a capture of its address.
    slug: "llm-interview-academy",
    title: "LLM Interview Academy",
    year: 2026,
    tagline: {
      pt: "Treino por voz para entrevistas em inglês de avaliação de IA · corrige em português",
      en: "Voice training for English interviews in AI evaluation · it corrects in Portuguese",
      es: "Entrenamiento por voz para entrevistas en inglés de evaluación de IA · corrige en portugués",
    },
    summary: {
      pt: "O professor pergunta em áudio, a resposta vem pelo microfone e é avaliada e corrigida: 51 lições, 156 perguntas de entrevista e simulados em quatro níveis, com a voz e a escuta do próprio navegador (Web Speech API).",
      en: "The teacher asks out loud, the answer comes through the microphone and is assessed and corrected: 51 lessons, 156 interview questions and mock interviews at four levels, with the browser's own voice and listening (Web Speech API).",
      es: "El profesor pregunta en audio, la respuesta llega por el micrófono y se evalúa y corrige: 51 lecciones, 156 preguntas de entrevista y simulacros en cuatro niveles, con la voz y la escucha del propio navegador (Web Speech API).",
    },
    stack: ["Next.js", "React", "TypeScript", "Web Speech API"],
    live: "https://llm-interview-academy.vercel.app",
    picture: null,
    status: OWN,
    unofficial: false,
  },
  {
    // projetos/conceitos/buraco-negro, README. The picture: the page itself, rendered on the GPU.
    slug: "buraco-negro",
    title: "Buraco Negro",
    year: 2026,
    tagline: {
      pt: "Buraco negro realista em WebGL2, sem bibliotecas · um ray tracer que curva a luz",
      en: "A realistic black hole in WebGL2, with no libraries · a ray tracer that bends light",
      es: "Un agujero negro realista en WebGL2, sin bibliotecas · un ray tracer que curva la luz",
    },
    summary: {
      pt: "Um ray tracer de Schwarzschild curva a luz em volta do buraco negro, com disco de acreção (cor de corpo negro, Doppler relativístico, desvio gravitacional), anel de fótons e estrelas distorcidas pela gravidade.",
      en: "A Schwarzschild ray tracer bends light around the black hole, with an accretion disc (black-body colour, relativistic Doppler, gravitational shift), a photon ring and stars distorted by gravity.",
      es: "Un ray tracer de Schwarzschild curva la luz alrededor del agujero negro, con disco de acreción (color de cuerpo negro, Doppler relativista, desplazamiento gravitacional), anillo de fotones y estrellas distorsionadas por la gravedad.",
    },
    stack: ["WebGL2", "GLSL", "JavaScript"],
    live: null,
    picture: "buraco-negro.png",
    status: OWN,
    unofficial: false,
  },
];

export const extraBySlug = (slug: string): Extra | undefined => EXTRAS.find((extra) => extra.slug === slug);
