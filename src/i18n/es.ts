import type { Dictionary } from "./types";

// Said on the loading screen and again on the screens after it: written once.
const tag = "MW — Sede / 001";
const lightSite = "Sitio ligero";

export const es: Dictionary = {
  loading: {
    tag,
    lightSite,
    languages: "Idioma",
    loading: "Cargando la sede",
    ready: "La sede está lista",
    preparing: "Preparando",
    downloading: (received, total) => `Descargando el edificio · ${received} de ${total} MB`,
    raising: "Levantando el edificio",
    compiling: "Preparando los materiales",
    reflecting: "Capturando los reflejos",
    done: "Todo en su lugar. Puedes entrar.",
    enter: "Entrar",
    progress: "Carga de la sede",
    slow: "Este navegador está dibujando sin la tarjeta gráfica: la sede irá lenta. En el sitio ligero el mismo trabajo abre al instante.",
  },
  noscript: {
    before: "La sede de MilWeb es un edificio 3D interactivo y necesita JavaScript para funcionar. El mismo estudio está a un clic en",
    after: ".",
  },
  meta: {
    title: "Sede MilWeb",
    description: "Entra en la sede de MilWeb: un edificio 3D explorable donde viven los proyectos, el laboratorio y el fundador del estudio.",
  },

  brand: {
    place: "Sede",
    tag,
    lightSite,
  },
  scene: {
    label: "Vista 3D en tiempo real de la sede de MilWeb",
  },

  select: {
    stage: "Prototipo · Etapa 03",
    stageName: "Jugador",
    title: "Elige quién entra",
    start: "Entrar a la sede",
    tour: "Vistas del edificio",
    provisional:
      "Elenco provisional: modelos sustitutos, todavía no es el arte final. Los personajes propios del estudio llegan después.",
    name: {
      label: "¿Cómo quieres que te llamemos?",
      placeholder: "Tu nombre",
      hint: "Opcional. Se queda en este navegador: así te llamará la recepción.",
    },
  },
  characters: {
    rafa: { line: "Camiseta clara, jeans oscuros, tenis naranjas." },
    nina: { line: "Blusa oscura, pantalón claro, zapatos naranjas." },
  },

  zones: {
    grounds: "Alrededores",
    plaza: "Plaza",
    stairs: "Escalinata",
    terrace: "Terraza",
    portal: "Portal",
    reception: "Recepción",
    lift: "Ascensor",
    projects: "Proyectos",
    media: "Medios",
    sketches: "Sala de bocetos",
    lab: "Laboratorio",
    office: "Oficina",
  },
  menu: {
    open: "Menú",
    character: "Personaje",
    provisional: "Modelo sustituto, todavía no es el arte final.",
    change: "Cambiar de personaje",
    controls: "Controles",
    floors: "Ir directo a un piso",
    visitor: (name, character) => `${name}, como ${character}`,
  },
  controls: {
    actions: {
      move: "caminar",
      run: "correr",
      look: "mirar y girar",
      zoom: "acercar / alejar",
      use: "usar",
      sound: "sonido",
    },
    keyboard: {
      move: "W A S D",
      run: "Shift",
      look: "Ratón",
      zoom: "Rueda",
      use: "E",
      sound: "M",
    },
    touch: {
      move: "Palanca",
      run: "Palanca hasta el borde",
      look: "Arrastrar",
      use: "Botón Usar",
    },
    stick: "Palanca de movimiento: arrastra para caminar, llévala hasta el borde para correr",
    pointer: {
      free: "Haz clic en la escena para girar con el ratón",
      held: "Esc libera el cursor",
    },
  },

  graphics: {
    open: "Gráficos",
    title: "Calidad gráfica",
    options: {
      auto: { label: "Automática", note: "según el equipo" },
      low: { label: "Baja", note: "resolución reducida" },
      medium: { label: "Media", note: "reflejos en la plaza" },
      high: { label: "Alta", note: "resolución completa" },
    },
    tiers: { low: "baja", medium: "media", high: "alta" },
    running: (tier) => `en uso: ${tier}`,
    override: (tier) => `Definida por la URL: ${tier}`,
    stats: (fps, pixelRatio) => `${fps === null ? "midiendo" : `${fps} fps`} · ${pixelRatio}× píxeles`,
  },

  tour: {
    title: "Vistas del edificio",
    back: "Volver",
    views: "Vistas del exterior",
    previous: "Vista anterior",
    next: "Vista siguiente",
  },
  shots: {
    approach: { title: "Llegada", note: "El eje de la plaza, por donde llega el visitante" },
    threshold: { title: "Umbral", note: "Por la escalinata hasta el vestíbulo de acero; las puertas responden" },
    terrace: { title: "Bajo el arco", note: "A lo largo de la terraza, con la piedra inclinada encima y el vestíbulo al lado" },
    signage: { title: "El nombre", note: "Las letras con halo de luz en el muro de piedra, y el ala subiendo detrás" },
    monolith: { title: "Las tres masas", note: "El ala, el arco y la losa, desde la esquina de la plaza" },
  },

  error: {
    label: "Algo salió mal",
    headline: {
      asset: "El edificio no llegó.",
      renderer: "La escena se detuvo.",
      "context-lost": "La tarjeta gráfica soltó la escena.",
    },
    reason: {
      building: "No se pudo cargar el modelo del edificio.",
      lighting: "No se pudo cargar la iluminación del edificio.",
      character: "No se pudo cargar el modelo del personaje.",
      world: "No se pudo armar el mundo.",
      warmup: "El edificio cargó, pero la tarjeta gráfica no pudo prepararlo.",
      crash: "La escena 3D se detuvo de repente.",
      memory: "El navegador recuperó la memoria gráfica. Recargar la escena la trae de vuelta.",
    },
    retry: "Intentar de nuevo",
  },
  fallback: {
    message:
      "Este navegador no puede dibujar el edificio en 3D: WebGL 2 está desactivado o no está disponible en este dispositivo. Todo el trabajo del estudio está en el sitio ligero.",
    open: "Abrir el sitio ligero",
    tip: "Consejo — activa la aceleración por hardware y recarga",
  },
  notFound: {
    title: "Piso no encontrado",
    label: "Error 404",
    message: "Este piso no está en los planos. Puede que la dirección haya cambiado, o que nunca se haya construido.",
    back: "Volver a la entrada",
    home: "Sede MilWeb — volver a la entrada",
    studio: "MilWeb — estudio de tecnología creativa",
  },
  interact: {
    key: "E",
    button: "Usar",
    prompts: {
      lift: "Elegir el piso",
      reception: "Hablar con recepción",
      memorial: "Leer la frase",
      exhibit: "Ver este proyecto",
      clip: "Reproducir este video",
      contact: "Hablar con Rick",
    },
    stopFilm: "Detener el video",
    close: "Cerrar",
  },
  floors: {
    projects: { name: "Proyectos", line: "Sitios comerciales, landing pages y el CRM de la casa." },
    media: { name: "Medios", line: "Videos que Rick creó y produjo en código, cuadro por cuadro." },
    sketches: { name: "Sala de bocetos", line: "Conceptos y estudios: ideas llevadas hasta el final sin que un cliente las pida." },
    lab: { name: "Laboratorio", line: "Experimentos y tecnologías fuera de lo común." },
    office: { name: "Oficina", line: "El escritorio de Rick. Un proyecto empieza aquí: con una conversación." },
  },
  lift: {
    title: "¿A qué piso?",
    ground: "Planta baja",
    groundLine: "Recepción, memorial y la plaza.",
    here: "estás aquí",
    level: (number) => `Piso ${number}`,
    groundMark: "PB",
    up: "Subiendo",
    down: "Bajando",
    failed: "El piso no cargó. Revisa la conexión e inténtalo de nuevo.",
  },
  walls: {
    concept: "Concepto no oficial",
    client: "Cliente real",
    idle: "Elige un video en las paredes",
  },
  memorial: {
    title: "Memorial",
    quote:
      "Creo que todo el mundo en este país debería aprender a programar una computadora, debería aprender un lenguaje de computación, porque eso te enseña a pensar.",
    original:
      "I think everybody in this country should learn how to program a computer, should learn a computer language, because it teaches you how to think.",
    author: "Steve Jobs",
    source: "Entrevista con Robert X. Cringely, 1995",
    note: "Dicha en 1995, en una entrevista grabada por Robert X. Cringely para la serie de TV “Triumph of the Nerds” y publicada completa, años después, como “Steve Jobs: The Lost Interview”. Traducción libre; el original está justo debajo.",
  },
  reception: {
    title: "Recepción",
    greeting: (name, visitor) =>
      `${visitor ? `Te damos la bienvenida a MilWeb, ${visitor}.` : "Te damos la bienvenida a MilWeb."} Me llamo ${name}. Cada piso guarda una parte del trabajo de Rick.`,
    hello: (name, visitor) => `${visitor ? `¡Hola, ${visitor}!` : "¡Hola!"} Soy ${name}. Acércate al mostrador y te enseño el edificio.`,
    directory: "Qué hay en cada piso",
    way: "Los ascensores están a la derecha de quien entra. Dentro de la cabina, solo hay que elegir el piso.",
  },
  exhibit: {
    problem: "El problema",
    result: "Lo que se entregó",
    stack: "Tecnología",
    visit: "Abrir el sitio",
    caseStudy: "Ver el caso completo en el sitio ligero",
    concept: "Estudio de concepto no oficial: hecho por cuenta propia, sin vínculo con los dueños de la marca.",
    client: (name) => `Cliente: ${name}`,
    unnamedClient: "Trabajo para cliente",
  },
  contact: {
    title: "Habla con Rick",
    lead: "Cuenta lo que tu negocio necesita. La respuesta viene del propio Rick, con una propuesta por escrito.",
    whatsapp: "Conversar por WhatsApp",
    message: (visitor) =>
      `¡Hola, Rick! ${visitor ? `Me llamo ${visitor}. ` : ""}Vengo de la sede de MilWeb y quiero conversar sobre un proyecto.`,
    email: "Escribir un correo",
    linkedin: "LinkedIn",
    github: "GitHub",
    delivers: "Lo que MilWeb entrega",
  },
  index: {
    title: "Qué hay en el edificio",
    intro: "Esta página es un edificio en 3D para recorrer. Todo lo que muestra está también aquí, en texto, piso por piso.",
    light: "Ver el sitio sin 3D",
    watch: "Ver el video",
  },
  sound: { label: "Sonido", on: "activado", off: "desactivado" },
  film: {
    playing: (title) => `En pantalla: ${title}`,
  },
};
