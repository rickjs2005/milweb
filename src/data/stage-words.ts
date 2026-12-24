import type { Localized } from "./portfolio";

/**
 * What the small simulations of the Projects floor say: on their boards (floors/projects/props/boards.ts), on
 * the buttons that move them, and to whoever hears the page instead of seeing it. All of it is an example made
 * up here: no name, number or message is anybody's, and nothing of it is sent or kept.
 */
const l = (pt: string, en: string, es: string): Localized => ({ pt, en, es });

export const EXAMPLE = l("Exemplo", "Example", "Ejemplo");

export interface SimWords {
  /** What the one action does, and what takes it back. */
  readonly act: Localized;
  readonly undo: Localized;
  /** What is true before it and after it: read aloud when it changes. */
  readonly before: Localized;
  readonly after: Localized;
}

export const SIMS: Readonly<Record<string, SimWords>> = {
  millead: {
    act: l("Mover para revisão", "Move to review", "Mover a revisión"),
    undo: l("Desfazer", "Undo", "Deshacer"),
    before: l("O cartão está em Análise. Próxima tarefa: juntar o que falta para o diagnóstico.", "The card is in Analysis. Next task: gather what the diagnosis still needs.", "La tarjeta está en Análisis. Próxima tarea: reunir lo que falta para el diagnóstico."),
    after: l("O cartão foi para Revisão. Próxima tarefa: ler o rascunho antes de qualquer envio.", "The card moved to Review. Next task: read the draft before anything is sent.", "La tarjeta pasó a Revisión. Próxima tarea: leer el borrador antes de enviar nada."),
  },
  inkvision: {
    act: l("Aprovar o desenho", "Approve the drawing", "Aprobar el dibujo"),
    undo: l("Desfazer", "Undo", "Deshacer"),
    before: l("O desenho ainda espera a aprovação. É um exemplo.", "The drawing is still waiting for approval. This is an example.", "El dibujo aún espera la aprobación. Es un ejemplo."),
    after: l("Aprovado no exemplo. A próxima etapa seria a revisão do artista.", "Approved in the example. The artist's review would be the next step.", "Aprobado en el ejemplo. La próxima etapa sería la revisión del artista."),
  },
  "ecommerce-do-agro": {
    act: l("Avançar o pedido A01", "Move order A01 on", "Avanzar el pedido A01"),
    undo: l("Desfazer", "Undo", "Deshacer"),
    before: l("Pedido A01, separado no estoque.", "Order A01, set aside in the warehouse.", "Pedido A01, separado en el depósito."),
    after: l("Pedido A01, saiu para entrega. O número continua o mesmo nas três telas.", "Order A01, out for delivery. The number stays the same on all three screens.", "Pedido A01, salió para entrega. El número sigue igual en las tres pantallas."),
  },
  ecoa: {
    act: l("Publicar o exemplo", "Publish the example", "Publicar el ejemplo"),
    undo: l("Voltar para a prévia", "Back to the preview", "Volver a la vista previa"),
    before: l("Em prévia: só quem escreve está vendo.", "In preview: only the writer sees it.", "En vista previa: solo lo ve quien escribe."),
    after: l("Publicada no exemplo: quem lê vê só as palavras.", "Published in the example: the reader sees only the words.", "Publicada en el ejemplo: quien lee ve solo las palabras."),
  },
  "rjs-laticinios": {
    act: l("Trocar o produto", "Change the product", "Cambiar el producto"),
    undo: l("Trocar o produto", "Change the product", "Cambiar el producto"),
    before: l("O pedido de exemplo mudou.", "The example order changed.", "El pedido de ejemplo cambió."),
    after: l("O pedido de exemplo mudou.", "The example order changed.", "El pedido de ejemplo cambió."),
  },
  "loja-iphone": {
    act: l("Vender a última unidade", "Sell the last unit", "Vender la última unidad"),
    undo: l("Restaurar o estoque", "Restore the stock", "Restaurar el stock"),
    before: l("Uma unidade no estoque. A vitrine oferece a compra.", "One unit in stock. The shop window offers it.", "Una unidad en stock. La vitrina ofrece la compra."),
    after: l("Estoque zerado. A vitrine avisa e oferece a lista de espera.", "Out of stock. The shop window says so and offers the waiting list.", "Stock en cero. La vitrina avisa y ofrece la lista de espera."),
  },
};

export const BOARD = {
  millead: {
    columns: [l("Análise", "Analysis", "Análisis"), l("Revisão", "Review", "Revisión")],
    card: l("Padaria Modelo", "Model Bakery", "Panadería Modelo"),
    note: l("Contato fictício", "Made-up contact", "Contacto ficticio"),
    next: l("Próxima tarefa", "Next task", "Próxima tarea"),
    tasks: [l("Juntar o que falta para o diagnóstico", "Gather what the diagnosis still needs", "Reunir lo que falta para el diagnóstico"), l("Ler o rascunho antes de qualquer envio", "Read the draft before anything is sent", "Leer el borrador antes de enviar nada")],
    why: [l("Critério: faltam dois dados", "Rule: two facts are missing", "Criterio: faltan dos datos"), l("Critério: os dados estão completos", "Rule: the facts are complete", "Criterio: los datos están completos")],
  },
  agro: {
    order: l("Pedido A01", "Order A01", "Pedido A01"),
    item: l("Semente de milho, 2 sacas", "Maize seed, 2 bags", "Semilla de maíz, 2 sacos"),
    screens: [l("Quem compra vê", "The buyer sees", "Quien compra ve"), l("Quem administra vê", "The manager sees", "Quien administra ve"), l("Quem entrega vê", "The driver sees", "Quien entrega ve")],
    fields: [
      [l("Situação", "Status", "Estado"), l("Previsão", "Expected", "Previsión")],
      [l("Estoque", "Stock", "Stock"), l("Situação", "Status", "Estado")],
      [l("Parada", "Stop", "Parada"), l("Situação", "Status", "Estado")],
    ],
    before: [
      [l("Em preparação", "Being prepared", "En preparación"), l("Quinta", "Thursday", "Jueves")],
      [l("14 sacas", "14 bags", "14 sacos"), l("Separado", "Set aside", "Separado")],
      [l("Sítio Exemplo", "Example Farm", "Finca Ejemplo"), l("Aguardando", "Waiting", "Esperando")],
    ],
    after: [
      [l("A caminho", "On its way", "En camino"), l("Hoje", "Today", "Hoy")],
      [l("12 sacas", "12 bags", "12 sacos"), l("Saiu", "Gone out", "Salió")],
      [l("Sítio Exemplo", "Example Farm", "Finca Ejemplo"), l("Em rota", "On the route", "En ruta")],
    ],
  },
  ecoa: {
    sides: [l("Quem escreve", "The writer", "Quien escribe"), l("Quem lê", "The reader", "Quien lee"), l("Revisão", "Review", "Revisión")],
    /** What the screen that reviews has under the same text: made up, as all of it is. */
    review: { state: l("Aguarda leitura", "Waiting to be read", "Espera lectura"), acts: [l("Manter", "Keep", "Mantener"), l("Recolher", "Take down", "Retirar")] },
    messages: [l("Hoje eu vi o sol nascer da janela do ônibus.", "Today I saw the sunrise from the bus window.", "Hoy vi salir el sol desde la ventana del bus."), l("Alguém mais guarda bilhetes antigos na carteira?", "Does anybody else keep old notes in their wallet?", "¿Alguien más guarda notas viejas en la cartera?")],
    preview: l("Prévia, antes de publicar", "Preview, before publishing", "Vista previa, antes de publicar"),
    published: l("Publicada", "Published", "Publicada"),
    empty: l("Nada por aqui ainda.", "Nothing here yet.", "Nada por aquí todavía."),
    count: l("letras", "letters", "letras"),
    other: l("Outra mensagem", "Another message", "Otro mensaje"),
  },
  order: {
    products: [l("Queijo minas, 500 g", "Fresh cheese, 500 g", "Queso fresco, 500 g"), l("Iogurte natural, 1 L", "Plain yoghurt, 1 L", "Yogur natural, 1 L"), l("Manteiga, 200 g", "Butter, 200 g", "Mantequilla, 200 g")],
    title: l("Resumo do pedido", "Order summary", "Resumen del pedido"),
    greeting: l("Olá! Gostaria de pedir:", "Hello! I would like to order:", "¡Hola! Quisiera pedir:"),
    end: l("Texto de exemplo. Nada é enviado.", "Example text. Nothing is sent.", "Texto de ejemplo. No se envía nada."),
    amount: l("Quantidade", "Amount", "Cantidad"),
  },
  stock: {
    window: l("Vitrine", "Shop window", "Vitrina"),
    office: l("Painel da loja", "Back office", "Panel de la tienda"),
    phone: l("Aparelho de exemplo", "Example phone", "Teléfono de ejemplo"),
    left: l("em estoque", "in stock", "en stock"),
    buy: l("Comprar", "Buy", "Comprar"),
    last: l("Última unidade", "Last unit", "Última unidad"),
    gone: l("Esgotado", "Sold out", "Agotado"),
    wait: l("Avise quando chegar", "Tell me when it is back", "Avísame cuando llegue"),
  },
  /** Kavita Drones: a model chosen on the page's own shelf, and the summary it reaches. The names are the page's. */
  quote: {
    choose: l("Escolha um modelo", "Choose a model", "Elige un modelo"),
    models: ["DJI Agras T25P", "DJI Agras T70P", "DJI Agras T100"],
    title: l("Seu orçamento", "Your quote", "Tu presupuesto"),
    summary: l("Resumo", "Summary", "Resumen"),
    items: l("1 item", "1 item", "1 ítem"),
    next: l("Conferir antes de pedir", "Check before asking", "Revisar antes de pedir"),
    end: l("Resumo de exemplo. Nada é enviado.", "An example summary. Nothing is sent.", "Resumen de ejemplo. No se envía nada."),
    reached: (model: string): Localized => l(`${model} no resumo.`, `${model} in the summary.`, `${model} en el resumen.`),
  },
  /** Mabrouk Zanzibar: the itinerary on the table. Its places are the experiences the page names. */
  trip: {
    title: l("Roteiro da mesa", "Itinerary on the table", "Itinerario de la mesa"),
    empty: l("Nenhuma parada ainda. Escolha um lugar no mapa.", "No stop yet. Choose a place on the map.", "Ninguna parada todavía. Elige un lugar en el mapa."),
    stop: l("Parada", "Stop", "Parada"),
    end: l("Roteiro de exemplo. Nada é reservado.", "An example itinerary. Nothing is booked.", "Itinerario de ejemplo. No se reserva nada."),
    add: (place: string): Localized => l(`Marcar ${place}`, `Mark ${place}`, `Marcar ${place}`),
    remove: (place: string): Localized => l(`Tirar ${place}`, `Take ${place} off`, `Quitar ${place}`),
    open: l("Abrir o roteiro", "Open the itinerary", "Abrir el itinerario"),
    close: l("Voltar ao mapa", "Back to the map", "Volver al mapa"),
    count: (stops: number): Localized => (stops === 1 ? l("1 parada no roteiro", "1 stop on the itinerary", "1 parada en el itinerario") : l(`${stops} paradas no roteiro`, `${stops} stops on the itinerary`, `${stops} paradas en el itinerario`)),
  },
  /** Legends: the same place of the page, as a phone shows it. */
  view: { phone: l("Vista móvel", "Phone view", "Vista móvil"), computer: l("Vista de computador", "Computer view", "Vista de computadora") },
  /** AURÉA: the two pieces of the demonstration. */
  jewel: { choose: l("Escolha uma peça", "Choose a piece", "Elige una pieza"), pieces: [l("Medalha", "Medal", "Medalla"), l("Gota", "Drop", "Gota")] },
  ink: {
    sheets: [l("Desenho no papel", "Drawing on paper", "Dibujo en papel"), l("Aplicação simulada", "Simulated on skin", "Aplicación simulada")],
    waiting: l("Aguarda aprovação", "Waiting for approval", "Espera aprobación"),
    approved: l("Aprovado, segue para o artista", "Approved, goes to the artist", "Aprobado, sigue al artista"),
  },
} as const;
