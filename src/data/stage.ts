import { worksOf, type Localized, type Work } from "./portfolio";

/**
 * What each work of the Projects floor does on its stage (22 Dec 2026, Rick's brief "Andar 01, Projetos v2"):
 * joined to the catalogue by the work's own id, and never a second one. The catalogue says what a work is,
 * whose it is and whether it has an address; this says which decision of it can be tried, and with what; what
 * Sofia and Caio say of it is in scripts.ts. The pictures are the work's own (tools/content/stage.mts); where the
 * scene is a reconstruction or an example, it says so (`example`).
 */

const l = (pt: string, en: string, es: string): Localized => ({ pt, en, es });

export const COLLECTIONS = ["clients", "travel", "commerce", "systems", "stories", "objects"] as const;
export type CollectionId = (typeof COLLECTIONS)[number];

/** What a work can be tried with: a few places to go to at once; one control from an end to the other; two states face to face; or a small simulation. */
export type ControlKind = "points" | "dial" | "pair" | "sim";

/** The scene on the plinth. */
export type PropId =
  | "relief" | "drone" | "sea" | "map" | "depth" | "prints" | "shelf" | "tone" | "order" | "jewel" | "cards" | "skin" | "parcel"
  | "feed" | "arc" | "works" | "house" | "route" | "watch" | "paint" | "vinyl" | "divider" | "company" | "box" | "stock";

export interface StageStep {
  readonly id: string;
  readonly label: Localized;
  /** What the panel shows there, or null for what the scene draws itself. */
  readonly image: string | null;
  /** The same place as a phone shows it, where there is a picture of that. */
  readonly phone?: string;
}

/** A continuous film as frames on one picture: the control goes along it either way. */
export interface StageSheet {
  readonly src: string;
  readonly columns: number;
  readonly rows: number;
  readonly frames: number;
  /** Width over height of a frame. */
  readonly shape: number;
}

export interface StageWork {
  readonly slug: string;
  readonly prop: PropId;
  readonly control: ControlKind;
  readonly collection: CollectionId;
  readonly tags: readonly string[];
  /** The decision, in one sentence. */
  readonly context: Localized;
  /** What opening it is called, where that is not simply its name. */
  readonly explore?: Localized;
  readonly steps: readonly StageStep[];
  readonly sheet?: StageSheet;
  /** The scene is a reconstruction, or its data an example: said on the panel. */
  readonly example: boolean;
  /** Another work this one leads to, and why; asked, never opened by itself. */
  readonly next: { readonly slug: string; readonly why: Localized };
}

const stage = (name: string) => `/portfolio/stage/${name}.webp`;
const shot = (name: string) => `/portfolio/${name}.webp`;
const device = (slug: string, which: "desktop" | "tablet" | "phone") => `/portfolio/devices/${slug}-${which}.webp`;
const step = (id: string, label: Localized, image: string | null): StageStep => ({ id, label, image });

export const STAGE: readonly StageWork[] = [
  {
    slug: "terral", prop: "relief", control: "points", collection: "stories", tags: ["scroll", "café", "gsap"], example: false,
    explore: l("Explorar o café", "Explore the coffee", "Explorar el café"),
    context: l("Cinco capítulos com a mesma estrutura: só mudam a cor, o número e a cena.", "Five chapters with the same structure: only the colour, the number and the scene change.", "Cinco capítulos con la misma estructura: solo cambian el color, el número y la escena."),
    steps: [
      step("caparao", l("Caparaó", "Caparaó", "Caparaó"), stage("terral-caparao")),
      step("terreiro", l("Terreiro", "Drying yard", "Patio"), stage("terral-terreiro")),
      step("tambor", l("Tambor", "Drum", "Tambor"), stage("terral-tambor")),
      step("moenda", l("Moenda", "Grind", "Molienda"), stage("terral-moenda")),
      step("xicara", l("Xícara", "Cup", "Taza"), stage("terral-xicara")),
    ],
    next: { slug: "atelier-vertex", why: l("Você controlou a torra. Quer usar o mesmo gesto para erguer um prédio?", "You controlled the roast. Want to raise a building with the same gesture?", "Controlaste el tueste. ¿Quieres levantar un edificio con el mismo gesto?") },
  },
  {
    slug: "kavita-drones", prop: "drone", control: "points", collection: "clients", tags: ["agro", "catálogo", "orçamento"], example: false,
    context: l("Aqui o caminho começa no produto e termina num pedido de orçamento.", "Here the path starts at the product and ends in a request for a quote.", "Aquí el camino empieza en el producto y termina en una solicitud de presupuesto."),
    steps: [
      step("produto", l("O drone", "The drone", "El dron"), device("kavita-drones", "desktop")),
      step("modelos", l("Os modelos", "The models", "Los modelos"), shot("kavita-drones-3")),
      step("resumo", l("O orçamento", "The quote", "El presupuesto"), stage("kavita-drones-resumo")),
    ],
    next: { slug: "kavita-institucional", why: l("Agora a mesma marca, contada pela empresa.", "Now the same brand, told by the company.", "Ahora la misma marca, contada por la empresa.") },
  },
  {
    slug: "mabrouk-zanzibar", prop: "sea", control: "points", collection: "clients", tags: ["turismo", "zanzibar", "viagens"], example: false,
    context: l("Primeiro a vontade de ir, depois o roteiro.", "First the wish to go, then the itinerary.", "Primero las ganas de ir, después el itinerario."),
    steps: [
      step("mar", l("O mar", "The sea", "El mar"), device("mabrouk-zanzibar", "desktop")),
      step("stone-town", l("Stone Town", "Stone Town", "Stone Town"), stage("mabrouk-stone-town")),
      step("ilha", l("Prison Island", "Prison Island", "Prison Island"), stage("mabrouk-prison-island")),
      step("costa", l("A costa", "The coast", "La costa"), stage("mabrouk-costa")),
      step("memorias", l("As memórias", "The memories", "Los recuerdos"), shot("mabrouk-zanzibar-3")),
    ],
    next: { slug: "ace-diving-miami", why: l("Do mar visto de cima para o mar por dentro.", "From the sea seen from above to the sea from inside.", "Del mar visto desde arriba al mar por dentro.") },
  },
  {
    slug: "debby-tour", prop: "map", control: "pair", collection: "travel", tags: ["turismo", "austrália", "bilíngue"], example: false,
    context: l("Passeio e transporte dividem a mesma marca e a mesma página.", "Tours and transfers share one brand and one page.", "Paseos y traslados comparten la misma marca y la misma página."),
    steps: [step("passeio", l("Passeio", "Tour", "Paseo"), stage("debby-tour-passeio")), step("transfer", l("Transfer", "Transfer", "Traslado"), stage("debby-tour-transfer"))],
    next: { slug: "serengeti-wildlife-safaris", why: l("Outra viagem em que a rota organiza a página.", "Another journey where the route organises the page.", "Otro viaje donde la ruta organiza la página.") },
  },
  {
    slug: "ace-diving-miami", prop: "depth", control: "dial", collection: "travel", tags: ["turismo", "mergulho", "scroll"], example: false,
    context: l("Descer a página é descer no mar. A régua daqui é cênica, não a profundidade de cada ponto.", "Going down the page is going down into the sea. The ruler here is scenic, not the depth of each site.", "Bajar la página es bajar en el mar. La regla de aquí es escénica, no la profundidad de cada punto."),
    steps: [
      step("superficie", l("Superfície", "Surface", "Superficie"), stage("ace-0")),
      step("recife", l("Recife", "Reef", "Arrecife"), stage("ace-1")),
      step("naufragio", l("Naufrágio", "Wreck", "Naufragio"), stage("ace-2")),
      step("noite", l("Mergulho noturno", "Night dive", "Buceo nocturno"), stage("ace-3")),
    ],
    next: { slug: "terral", why: l("O mesmo movimento, agora contando um processo.", "The same movement, now telling a process.", "El mismo movimiento, ahora contando un proceso.") },
  },
  {
    slug: "legends-of-hollywood-tours", prop: "prints", control: "points", collection: "travel", tags: ["turismo", "hollywood", "fotografia"], example: false,
    context: l("A página nasce das fotos da própria operadora.", "The page grows out of the operator's own photographs.", "La página nace de las fotos de la propia operadora."),
    steps: [
      { ...step("van", l("A van", "The van", "La van"), stage("legends-1")), phone: stage("legends-fone-1") },
      { ...step("fotos", l("As fotos", "The photos", "Las fotos"), stage("legends-2")), phone: stage("legends-fone-2") },
      { ...step("guia", l("Quem guia", "The guide", "Quién guía"), stage("legends-3")), phone: stage("legends-fone-3") },
    ],
    next: { slug: "debby-tour", why: l("Outro passeio, agora com transporte junto.", "Another tour, this time with transport.", "Otro paseo, ahora con transporte.") },
  },
  {
    slug: "serengeti-wildlife-safaris", prop: "map", control: "points", collection: "travel", tags: ["turismo", "tanzânia", "scroll"], example: false,
    context: l("Três paisagens viram três paradas. A marca é fictícia.", "Three landscapes become three stops. The brand is fictional.", "Tres paisajes se vuelven tres paradas. La marca es ficticia."),
    steps: [step("planicie", l("Planície", "Plains", "Llanura"), stage("serengeti-1")), step("pico", l("Kilimanjaro", "Kilimanjaro", "Kilimanjaro"), stage("serengeti-2")), step("mar", l("Litoral", "Coast", "Costa"), stage("serengeti-3"))],
    next: { slug: "mabrouk-zanzibar", why: l("A rota termina no mar de Zanzibar. Quer continuar por lá?", "The route ends in the sea of Zanzibar. Shall we go on from there?", "La ruta termina en el mar de Zanzíbar. ¿Seguimos por allí?") },
  },
  {
    slug: "samira-store", prop: "shelf", control: "pair", collection: "commerce", tags: ["moda", "boutique"], example: false,
    context: l("A luz da loja vira a luz da página.", "The light of the shop becomes the light of the page.", "La luz de la tienda se vuelve la luz de la página."),
    steps: [step("vitrine", l("A vitrine", "The window", "La vitrina"), shot("samira-store")), step("pagina", l("A página", "The page", "La página"), device("samira-store", "desktop"))],
    next: { slug: "rjjstore", why: l("Outra loja de moda, com dois tons de fundo para comparar.", "Another fashion shop, with two background tones to compare.", "Otra tienda de moda, con dos tonos de fondo para comparar.") },
  },
  {
    slug: "rjjstore", prop: "tone", control: "pair", collection: "commerce", tags: ["moda", "loja"], example: false,
    context: l("A mesma peça, na mesma página, em Areia e em Branco.", "The same piece, on the same page, in Sand and in White.", "La misma prenda, en la misma página, en Arena y en Blanco."),
    steps: [step("areia", l("Areia", "Sand", "Arena"), stage("rjjstore-areia")), step("branco", l("Branco", "White", "Blanco"), stage("rjjstore-branco"))],
    next: { slug: "loja-joias", why: l("Da roupa para a joia: o que muda é a escala.", "From clothes to jewellery: what changes is the scale.", "De la ropa a la joya: lo que cambia es la escala.") },
  },
  {
    slug: "rjs-laticinios", prop: "order", control: "sim", collection: "commerce", tags: ["catálogo", "whatsapp", "alimentos"], example: true,
    context: l("O catálogo monta o texto do pedido enquanto a pessoa escolhe.", "The catalogue writes the order while the person chooses.", "El catálogo arma el texto del pedido mientras la persona elige."),
    steps: [step("vitrine", l("A vitrine", "The shelf", "La vitrina"), shot("rjs-laticinios-4")), step("inicio", l("A página", "The page", "La página"), device("rjs-laticinios", "desktop"))],
    next: { slug: "ecommerce-do-agro", why: l("Quer seguir um pedido até a entrega?", "Want to follow an order all the way to delivery?", "¿Quieres seguir un pedido hasta la entrega?") },
  },
  {
    slug: "loja-joias", prop: "jewel", control: "points", collection: "commerce", tags: ["joias", "loja", "prova virtual"], example: false,
    context: l("O site original tem um espelho para provar. Aqui a sua câmera não é aberta.", "The original site has a mirror to try pieces on. Your camera is not opened here.", "El sitio original tiene un espejo para probar. Aquí tu cámara no se abre."),
    steps: [step("peca", l("Acabamento", "Finish", "Acabado"), device("loja-joias", "desktop")), step("escala", l("Em escala", "To scale", "A escala"), shot("loja-joias-3")), step("prova", l("A prova", "Trying on", "La prueba"), shot("loja-joias-4"))],
    next: { slug: "aurex-timepieces", why: l("De uma joia para uma máquina: quer abrir um relógio?", "From a jewel to a machine: want to open a watch?", "De una joya a una máquina: ¿quieres abrir un reloj?") },
  },
  {
    slug: "millead", prop: "cards", control: "sim", collection: "systems", tags: ["crm", "painel", "kanban"], example: true,
    context: l("Mudar de coluna muda também o que fazer em seguida.", "Changing columns also changes what to do next.", "Cambiar de columna también cambia lo que toca hacer."),
    steps: [step("analise", l("Análise", "Analysis", "Análisis"), null), step("revisao", l("Revisão", "Review", "Revisión"), null)],
    next: { slug: "ecommerce-do-agro", why: l("Um pedido visto por três pessoas diferentes.", "One order seen by three different people.", "Un pedido visto por tres personas distintas.") },
  },
  {
    slug: "inkvision", prop: "skin", control: "pair", collection: "systems", tags: ["tatuagem", "simulação"], example: true,
    context: l("O desenho é visto na pele antes de alguém marcar horário. Ilustração, sem foto de pessoa.", "The drawing is seen on skin before anybody books. An illustration, with no photo of a person.", "El dibujo se ve en la piel antes de reservar. Ilustración, sin foto de personas."),
    steps: [step("papel", l("No papel", "On paper", "En papel"), null), step("pele", l("Aplicada", "Applied", "Aplicada"), null)],
    next: { slug: "ecoa", why: l("Outro produto em construção: o que cada pessoa vê?", "Another product in the making: what does each person see?", "Otro producto en construcción: ¿qué ve cada persona?") },
  },
  {
    slug: "ecommerce-do-agro", prop: "parcel", control: "sim", collection: "systems", tags: ["agro", "loja", "painel"], example: true,
    context: l("Um pedido de exemplo, o A01, visto por quem compra, quem administra e quem entrega.", "One example order, A01, seen by whoever buys, manages and delivers.", "Un pedido de ejemplo, el A01, visto por quien compra, administra y entrega."),
    steps: [step("compra", l("Compra", "Buying", "Compra"), null), step("gestao", l("Gestão", "Managing", "Gestión"), null), step("entrega", l("Entrega", "Delivery", "Entrega"), null)],
    next: { slug: "inkvision", why: l("Outro produto em desenvolvimento, agora com um desenho no centro.", "Another product in development, this time around a drawing.", "Otro producto en desarrollo, ahora con un dibujo en el centro.") },
  },
  {
    slug: "ecoa", prop: "feed", control: "sim", collection: "systems", tags: ["rede social", "texto", "moderação"], example: true,
    context: l("O mesmo texto para quem escreve, para quem lê e para quem revisa. As mensagens daqui são inventadas.", "The same text for whoever writes, reads and reviews. The messages here are made up.", "El mismo texto para quien escribe, quien lee y quien revisa. Los mensajes de aquí son inventados."),
    steps: [step("escreve", l("Quem escreve", "The writer", "Quien escribe"), null), step("le", l("Quem lê", "The reader", "Quien lee"), null), step("revisa", l("Revisão", "Review", "Revisión"), null)],
    next: { slug: "millead", why: l("De uma conversa para um fluxo de trabalho.", "From a conversation to a workflow.", "De una conversación a un flujo de trabajo.") },
  },
  {
    slug: "alva-odontologia", prop: "arc", control: "dial", collection: "stories", tags: ["saúde", "scroll", "vídeo"], example: false,
    context: l("A abertura vai do escuro à manhã, conforme a pessoa rola a página.", "The opening goes from dark to morning as the page is scrolled.", "La apertura va de la oscuridad a la mañana mientras se desplaza la página."),
    steps: [
      l("Escuro", "Dark", "Oscuro"), l("Entrada", "Entrance", "Entrada"), l("Conversa", "Talk", "Conversación"), l("Corredor", "Corridor", "Pasillo"), l("Sala", "Room", "Sala"), l("Cuidado", "Care", "Cuidado"), l("Manhã", "Morning", "Mañana"),
    ].map((label, index) => step(`alva-${index + 1}`, label, stage(`alva-${index + 1}`))),
    next: { slug: "lumen-architecture", why: l("A luz também desenha uma casa.", "Light also draws a house.", "La luz también dibuja una casa.") },
  },
  {
    slug: "atelier-vertex", prop: "works", control: "dial", collection: "stories", tags: ["arquitetura", "scroll", "vídeo"], example: false,
    context: l("A obra avança e recua com a rolagem. A maquete é uma reconstituição.", "The building goes forward and back with the scroll. The model is a reconstruction.", "La obra avanza y retrocede con el scroll. La maqueta es una reconstrucción."),
    steps: [step("andaime", l("Andaime", "Scaffolding", "Andamio"), null), step("estrutura", l("Estrutura", "Structure", "Estructura"), null), step("vedacao", l("Vedação", "Walls", "Cerramiento"), null), step("fachada", l("Fachada", "Façade", "Fachada"), null)],
    sheet: { src: stage("atelier-vertex-obra"), columns: 4, rows: 4, frames: 16, shape: 640 / 332 },
    next: { slug: "ace-diving-miami", why: l("O mesmo controle, agora para descer no mar.", "The same control, now to go down into the sea.", "El mismo control, ahora para bajar en el mar.") },
  },
  {
    slug: "lumen-architecture", prop: "house", control: "points", collection: "stories", tags: ["arquitetura", "webgl", "3d"], example: false,
    context: l("A casa é a mesma do site, em código. Só a câmera muda de lugar.", "The house is the site's own, made in code. Only the camera moves.", "La casa es la misma del sitio, en código. Solo la cámara cambia de lugar."),
    steps: [step("frente", l("De frente", "Front", "De frente"), null), step("piscina", l("Da piscina", "From the pool", "Desde la piscina"), null), step("alto", l("De cima", "From above", "Desde arriba"), null)],
    next: { slug: "atelier-vertex", why: l("Agora uma obra vista no tempo, e não no espaço.", "Now a building seen in time instead of space.", "Ahora una obra vista en el tiempo y no en el espacio.") },
  },
  {
    slug: "logistics-demo", prop: "route", control: "dial", collection: "stories", tags: ["logística", "scroll"], example: true,
    context: l("A mesma carga troca de veículo e a rota continua. Conceito, sem operador real.", "The same cargo changes vehicle and the route goes on. A concept, with no real operator.", "La misma carga cambia de vehículo y la ruta sigue. Concepto, sin operador real."),
    steps: [step("inicio", l("Origem", "Origin", "Origen"), device("logistics-demo", "desktop")), step("estrada", l("Estrada", "Road", "Carretera"), shot("logistics-demo-2")), step("porto", l("Porto", "Port", "Puerto"), shot("logistics-demo-3")), step("destino", l("Destino", "Destination", "Destino"), shot("logistics-demo-4"))],
    next: { slug: "ecommerce-do-agro", why: l("De uma rota para um pedido: quer ver a caixa por dentro do sistema?", "From a route to an order: want to see the box inside the system?", "De una ruta a un pedido: ¿quieres ver la caja dentro del sistema?") },
  },
  {
    slug: "aurex-timepieces", prop: "watch", control: "dial", collection: "objects", tags: ["relógio", "webgl", "3d"], example: false,
    context: l("As peças são as do site, feitas em código: cada uma sai e volta pelo mesmo caminho.", "The parts are the site's own, made in code: each leaves and returns by the same path.", "Las piezas son las del sitio, hechas en código: cada una sale y vuelve por el mismo camino."),
    steps: [step("fechado", l("Reunido", "Together", "Reunido"), stage("aurex-timepieces-1")), step("aberto", l("Aberto", "Open", "Abierto"), stage("aurex-timepieces-2")), step("mecanismo", l("Mecanismo", "Movement", "Mecanismo"), stage("aurex-timepieces-3"))],
    next: { slug: "aurex-motors", why: l("Outra AUREX: agora a luz é que revela a forma.", "Another AUREX: this time light reveals the form.", "Otra AUREX: ahora es la luz la que revela la forma.") },
  },
  {
    slug: "aurex-motors", prop: "paint", control: "points", collection: "objects", tags: ["carro", "configurador", "3d"], example: false,
    context: l("Uma variável por vez, na mesma vista e com a mesma luz.", "One variable at a time, in the same view and the same light.", "Una variable a la vez, en la misma vista y con la misma luz."),
    steps: [step("grafite", l("Grafite", "Graphite", "Grafito"), stage("aurex-motors-grafite")), step("glacier", l("Glacier", "Glacier", "Glacier"), stage("aurex-motors-glacier")), step("vermelho", l("Vermelho", "Red", "Rojo"), stage("aurex-motors-vermelho"))],
    next: { slug: "lumen-architecture", why: l("Agora mude a câmera e deixe o objeto parado.", "Now move the camera and keep the object still.", "Ahora mueve la cámara y deja el objeto quieto.") },
  },
  {
    slug: "rockverse", prop: "vinyl", control: "dial", collection: "stories", tags: ["música", "história", "scroll"], example: false,
    context: l("Cada volta do disco abre uma década. Conceito não oficial, sem música tocando.", "Each turn of the record opens a decade. An unofficial concept, with no music playing.", "Cada vuelta del disco abre una década. Concepto no oficial, sin música sonando."),
    steps: [step("1950", l("Anos 50", "The 50s", "Años 50"), stage("rockverse-1")), step("1980", l("Anos 80", "The 80s", "Años 80"), stage("rockverse-2")), step("palco", l("Festivais", "Festivals", "Festivales"), stage("rockverse-3")), step("vinis", l("Vinis", "Records", "Vinilos"), stage("rockverse-4"))],
    next: { slug: "terral", why: l("Outra história contada em capítulos.", "Another story told in chapters.", "Otra historia contada en capítulos.") },
  },
  {
    slug: "milweb", prop: "divider", control: "dial", collection: "stories", tags: ["portfólio", "3d"], example: false,
    context: l("O mesmo estúdio, na versão anterior e na atual.", "The same studio, in its earlier version and in this one.", "El mismo estudio, en su versión anterior y en la actual."),
    steps: [step("anterior", l("Anterior", "Earlier", "Anterior"), device("milweb", "desktop")), step("atual", l("Atual", "Now", "Actual"), stage("milweb-projetos"))],
    next: { slug: "terral", why: l("E o trabalho que recebe quem chega hoje.", "And the work that greets whoever arrives today.", "Y el trabajo que recibe a quien llega hoy.") },
  },
  {
    slug: "kavita-institucional", prop: "company", control: "points", collection: "clients", tags: ["agro", "institucional", "vídeo"], example: false,
    context: l("Aqui o caminho começa no campo e termina na empresa.", "Here the path starts in the field and ends at the company.", "Aquí el camino empieza en el campo y termina en la empresa."),
    steps: [step("campo", l("O campo", "The field", "El campo"), stage("kavita-institucional-1")), step("pecuaria", l("A criação", "The herd", "La ganadería"), stage("kavita-institucional-2")), step("lavoura", l("A lavoura", "The crop", "El cultivo"), stage("kavita-institucional-3")), step("empresa", l("A empresa", "The company", "La empresa"), stage("kavita-institucional-4"))],
    next: { slug: "mabrouk-zanzibar", why: l("Outro cliente, outro convite: agora para viajar.", "Another client, another invitation: this time to travel.", "Otro cliente, otra invitación: ahora a viajar.") },
  },
  {
    slug: "said-zanzibar", prop: "sea", control: "pair", collection: "travel", tags: ["turismo", "zanzibar"], example: false,
    context: l("Uma onda vira o índice dos passeios. Só o que já está no catálogo aparece aqui.", "A wave becomes the index of the tours. Only what is already in the catalogue is shown here.", "Una ola se vuelve el índice de los paseos. Aquí solo aparece lo que ya está en el catálogo."),
    steps: [step("temas", l("Os temas", "The themes", "Los temas"), shot("said-zanzibar-2")), step("ritmo", l("O ritmo", "The pace", "El ritmo"), shot("said-zanzibar-3"))],
    next: { slug: "mabrouk-zanzibar", why: l("O mesmo lugar, contado por outra empresa.", "The same place, told by another company.", "El mismo lugar, contado por otra empresa.") },
  },
  {
    slug: "loja-de-iphone", prop: "box", control: "dial", collection: "commerce", tags: ["iphone", "loja", "vídeo"], example: false,
    context: l("Abrir a caixa é a primeira coisa que a loja oferece.", "Opening the box is the first thing the shop offers.", "Abrir la caja es lo primero que ofrece la tienda."),
    steps: [step("fechada", l("Fechada", "Closed", "Cerrada"), device("loja-de-iphone", "desktop")), step("abrindo", l("Abrindo", "Opening", "Abriendo"), null), step("aberta", l("Aberta", "Open", "Abierta"), null)],
    sheet: { src: stage("loja-de-iphone-caixa"), columns: 8, rows: 2, frames: 16, shape: 300 / 532 },
    next: { slug: "loja-iphone", why: l("Outra loja, e outra pergunta: o que acontece quando acaba o estoque?", "Another shop, and another question: what happens when stock runs out?", "Otra tienda y otra pregunta: ¿qué pasa cuando se acaba el stock?") },
  },
  {
    slug: "loja-iphone", prop: "stock", control: "sim", collection: "commerce", tags: ["iphone", "loja", "estoque"], example: true,
    context: l("Estoque e vitrine leem o mesmo número. O de cá é de exemplo.", "Stock and shop window read the same number. This one is an example.", "El stock y la vitrina leen el mismo número. El de aquí es de ejemplo."),
    steps: [step("vitrine", l("A vitrine", "The window", "La vitrina"), stage("loja-iphone-vitrine")), step("painel", l("O painel", "The back office", "El panel"), stage("loja-iphone-painel"))],
    next: { slug: "loja-de-iphone", why: l("A outra loja de iPhone começa por abrir a caixa.", "The other iPhone shop starts by opening the box.", "La otra tienda de iPhone empieza por abrir la caja.") },
  },
];

const BY_SLUG = new Map(STAGE.map((item) => [item.slug, item]));
export const stageOf = (slug: string): StageWork | null => BY_SLUG.get(slug) ?? null;

/** What a work is, as the catalogue says it: how it is told from its theme. */
export const NATURES = ["client", "proposal", "own", "internal", "development", "study", "presale", "other"] as const;
export type NatureId = (typeof NATURES)[number];
export function natureOf(work: Work): NatureId {
  if (work.client) return "client";
  const status = work.status?.pt.toLowerCase() ?? "";
  if (status.includes("proposta")) return "proposal";
  if (status.includes("interna")) return "internal";
  if (status.includes("pré-venda")) return "presale";
  if (/desenvolvimento|mvp/.test(status)) return "development";
  if (/estudo|conceitual/.test(status)) return "study";
  if (status.includes("autoral")) return "own";
  return "other";
}

/** Where a work's main button leads: only ever an address the catalogue has. A work without one shows what it can. */
export type WayIn = "site" | "demo" | "process" | "summary";
export function wayInto(work: Work): WayIn {
  if (work.live) return natureOf(work) === "proposal" ? "demo" : "site";
  return natureOf(work) === "presale" ? "summary" : "process";
}

/** Three ways through the exhibition, each optional: skipped, left or changed at any moment. (Whoever asks for a client's work is taken to the two pages of the same company, side by side: data/duet.ts.) */
export const ROUTES = [
  { id: "objects", works: ["aurex-timepieces", "aurex-motors", "lumen-architecture"] },
  { id: "systems", works: ["millead", "ecommerce-do-agro", "inkvision"] },
  { id: "story", works: ["terral", "atelier-vertex", "ace-diving-miami"] },
] as const;
export type RouteId = (typeof ROUTES)[number]["id"];
/** A route's works that the catalogue has today: one that is missing shortens it. */
export const routeWorks = (id: RouteId): readonly string[] => {
  const there = new Set(worksOf("projects").map((work) => work.slug));
  return ROUTES.find((route) => route.id === id)!.works.filter((slug) => there.has(slug));
};

/** Letters without their marks, in lower case: "aurea" finds "AURÉA". */
export const plain = (text: string): string => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export interface ArchiveFilter {
  readonly text: string;
  readonly collection: CollectionId | null;
  readonly nature: NatureId | null;
}
export const NO_FILTER: ArchiveFilter = { text: "", collection: null, nature: null };

/** The works a search and its filters leave, in the catalogue's order. Theme and nature are asked apart. */
export function searchWorks({ text, collection, nature }: ArchiveFilter, works: readonly Work[] = worksOf("projects")): Work[] {
  const words = plain(text).split(/\s+/).filter(Boolean);
  return works.filter((work) => {
    const item = stageOf(work.slug);
    if (collection && item?.collection !== collection) return false;
    if (nature && natureOf(work) !== nature) return false;
    if (words.length === 0) return true;
    const said = plain([work.title, work.kind, work.client === true ? "" : work.client, ...work.stack, ...Object.values(work.tagline), ...Object.values(work.status ?? {}), ...(item?.tags ?? [])].filter(Boolean).join(" "));
    return words.every((word) => said.includes(word));
  });
}
