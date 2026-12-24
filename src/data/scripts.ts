import type { Localized } from "./portfolio";

/**
 * What Sofia and Caio say of each work (23 Dec 2026, Rick's brief "Projetos 03", its 27 scripts): her question,
 * what he asks the visitor to try, and his one remark, said only once what was tried has happened
 * (floors/projects/tries.ts) — never before, and never twice. With each, what is seen to change from the page on a
 * computer to the same page on a phone, read off the two pictures the bench shows.
 *
 * The Portuguese is the brief's own wherever the work bears it out. Where a picture of the work says otherwise,
 * the line says what the picture does (`changed`: why), and the test keeps the list honest.
 */
const l = (pt: string, en: string, es: string): Localized => ({ pt, en, es });

export interface Script {
  /** Sofia, as the work is opened. */
  readonly opens: Localized;
  /** Caio, once he is asked: one thing to do. */
  readonly tries: Localized;
  /** Caio, after it has been done: one thing that can be seen. */
  readonly shows: Localized;
  /** What changes on a phone, seen on the bench. */
  readonly phone: Localized;
  /** Why a line is not the brief's. */
  readonly changed?: string;
}

export const SCRIPTS: Readonly<Record<string, Script>> = {
  terral: {
    opens: l("Quer descobrir de onde vem esse café ou ir direto à torra?", "Would you like to see where this coffee comes from, or go straight to the roast?", "¿Quieres descubrir de dónde viene este café o ir directo al tueste?"),
    tries: l("Escolha Tambor. Depois volte ao Terreiro e repare na luz.", "Choose Drum. Then go back to the Drying yard and watch the light.", "Elige Tambor. Después vuelve al Patio y fíjate en la luz."),
    shows: l("O vermelho da torra deu lugar ao amarelo do terreiro. A cor localiza cada capítulo, mesmo sem ler o título.", "The red of the roast gave way to the yellow of the yard. Colour places each chapter, even without reading its title.", "El rojo del tueste dio paso al amarillo del patio. El color ubica cada capítulo, incluso sin leer el título."),
    phone: l("O menu dos capítulos some, e o nome desce para baixo do grão.", "The menu of chapters goes, and the name drops below the bean.", "El menú de capítulos desaparece y el nombre baja por debajo del grano."),
    changed: "the drying yard's page is a warm yellow too: what gives way is the red",
  },
  "kavita-drones": {
    opens: l("Você entrou procurando um drone. Qual detalhe precisa ver antes de pedir um orçamento?", "You came in looking for a drone. What do you need to see before asking for a quote?", "Entraste buscando un dron. ¿Qué detalle necesitas ver antes de pedir un presupuesto?"),
    tries: l("Escolha um modelo e abra o resumo. Confira se ele aparece ali.", "Choose a model and open the summary. Check that it is there.", "Elige un modelo y abre el resumen. Comprueba si aparece ahí."),
    shows: l("A escolha chegou ao resumo. Assim, a pessoa pode conferir o pedido antes de sair do catálogo.", "The choice reached the summary. So the order can be checked before leaving the catalogue.", "La elección llegó al resumen. Así se puede revisar el pedido antes de salir del catálogo."),
    phone: l("O botão de orçamento ocupa a largura da tela, e os modelos viram um link logo abaixo.", "The quote button takes the whole width, and the models become a link just below it.", "El botón de presupuesto ocupa todo el ancho y los modelos pasan a ser un enlace justo debajo."),
  },
  "mabrouk-zanzibar": {
    opens: l("Se você tivesse uma tarde em Zanzibar, começaria pela cidade ou pela costa?", "If you had one afternoon in Zanzibar, would you start with the town or the coast?", "Si tuvieras una tarde en Zanzíbar, ¿empezarías por la ciudad o por la costa?"),
    tries: l("Marque Stone Town no mapa e abra o roteiro da mesa.", "Mark Stone Town on the map and open the itinerary on the table.", "Marca Stone Town en el mapa y abre el itinerario de la mesa."),
    shows: l("O lugar que você viu na foto agora é uma parada do roteiro.", "The place you saw in the photo is now a stop on the itinerary.", "El lugar que viste en la foto ahora es una parada del itinerario."),
    phone: l("O menu recolhe, e uma barra para falar com o Mabrouk fica presa no pé da tela.", "The menu folds away, and a bar to talk to Mabrouk stays at the foot of the screen.", "El menú se recoge y una barra para hablar con Mabrouk queda fija al pie de la pantalla."),
  },
  "debby-tour": {
    opens: l("Quem chega a Melbourne pode querer um passeio ou uma carona do aeroporto. Qual é o seu caso?", "Someone arriving in Melbourne may want a tour, or a ride from the airport. Which are you?", "Quien llega a Melbourne puede querer un paseo o un traslado desde el aeropuerto. ¿Cuál es tu caso?"),
    tries: l("Alterne de Passeio para Transfer e acompanhe os pontos no mapa.", "Go from Tour to Transfer and follow the points on the map.", "Cambia de Paseo a Traslado y sigue los puntos en el mapa."),
    shows: l("As atrações deram lugar à origem e ao destino. O mesmo mapa responde a duas perguntas.", "The sights gave way to where one starts and where one goes. The same map answers two questions.", "Las atracciones dieron paso al origen y al destino. El mismo mapa responde a dos preguntas."),
    phone: l("Os dois botões ficam um embaixo do outro, com a mesma largura.", "The two buttons go one under the other, at the same width.", "Los dos botones quedan uno debajo del otro, con el mismo ancho."),
  },
  "ace-diving-miami": {
    opens: l("Quer explorar um recife ou encontrar um naufrágio?", "Would you like to explore a reef, or find a wreck?", "¿Quieres explorar un arrecife o encontrar un naufragio?"),
    tries: l("Gire a roda até o próximo marco e confira a régua.", "Turn the wheel to the next mark and check the ruler.", "Gira la rueda hasta la próxima marca y mira la regla."),
    shows: l("A profundidade virou uma referência de leitura. Dá para voltar ao trecho pela marca.", "Depth became a way to read the page. You can go back to a passage by its mark.", "La profundidad se volvió una referencia de lectura. Puedes volver al tramo por la marca."),
    phone: l("Surge uma barra no pé da tela só para reservar.", "A bar just for booking comes up at the foot of the screen.", "Aparece una barra al pie de la pantalla solo para reservar."),
  },
  "legends-of-hollywood-tours": {
    opens: l("Qual foto desse passeio você escolheria para abrir a história?", "Which picture of this tour would you choose to open the story?", "¿Qué foto de este paseo elegirías para abrir la historia?"),
    tries: l("Abra um quadro e troque para a vista móvel.", "Open a frame and change to the phone view.", "Abre un cuadro y cambia a la vista móvil."),
    shows: l("A mesma imagem ocupa outra proporção. Veja o que ficou dentro do recorte.", "The same picture takes another shape. Look at what stayed inside the crop.", "La misma imagen ocupa otra proporción. Mira lo que quedó dentro del recorte."),
    phone: l("A van sobe para o topo, e o texto vem embaixo dela.", "The van goes to the top, and the words come below it.", "La van sube a lo alto y el texto va debajo de ella."),
  },
  "serengeti-wildlife-safaris": {
    opens: l("Na Tanzânia você pode começar pela planície, pela montanha ou pelo litoral. Qual paisagem te chama?", "In Tanzania you can start with the plains, the mountain or the coast. Which one calls you?", "En Tanzania puedes empezar por la llanura, la montaña o la costa. ¿Qué paisaje te llama?"),
    tries: l("Leve o marcador da planície até o pico.", "Take the marker from the plains to the peak.", "Lleva el marcador de la llanura hasta la cima."),
    shows: l("A rota mantém sua posição na viagem enquanto a paisagem muda.", "The route keeps your place in the journey while the landscape changes.", "La ruta mantiene tu posición en el viaje mientras cambia el paisaje."),
    phone: l("O elefante dá lugar a um gnu, que cabe em pé na tela estreita.", "The elephant gives way to a wildebeest, which fits the narrow screen.", "El elefante da paso a un ñu, que cabe en la pantalla estrecha."),
  },
  "samira-store": {
    opens: l("Quer começar pela vitrine ou pela página?", "Would you start with the shop window, or with the page?", "¿Quieres empezar por la vitrina o por la página?"),
    tries: l("Arraste da vitrine até a página e compare a luz das duas.", "Drag from the window to the page and compare the light of both.", "Arrastra de la vitrina a la página y compara la luz de las dos."),
    shows: l("O dourado das lâmpadas virou a cor do botão, e o roxo do tecido ficou no fundo.", "The gold of the lamps became the button's colour, and the purple of the cloth stayed in the background.", "El dorado de las lámparas pasó al color del botón y el morado de la tela quedó en el fondo."),
    phone: l("O menu recolhe, e os botões ficam empilhados no centro.", "The menu folds away, and the buttons stack in the middle.", "El menú se recoge y los botones quedan apilados en el centro."),
    changed: "no picture of a niche is free to show: the one of fashion carries another brand's name",
  },
  rjjstore: {
    opens: l("Essa peça teria a mesma presença num fundo mais claro?", "Would this piece have the same presence on a lighter background?", "¿Esta prenda tendría la misma presencia sobre un fondo más claro?"),
    tries: l("Troque Areia por Branco sem mexer na peça.", "Change Sand for White without touching the piece.", "Cambia Arena por Blanco sin mover la prenda."),
    shows: l("A peça ficou no mesmo lugar. O contorno que você percebe agora vem da mudança no fundo.", "The piece stayed where it was. The outline you see now comes from the change of background.", "La prenda quedó en el mismo lugar. El contorno que notas ahora viene del cambio de fondo."),
    phone: l("O seletor de tom sai do topo. Ficam o menu, o nome e a sacola.", "The choice of tone leaves the top. The menu, the name and the bag stay.", "El selector de tono sale de arriba. Quedan el menú, el nombre y la bolsa."),
  },
  "rjs-laticinios": {
    opens: l("Como você conferiria um pedido de queijos antes de enviá-lo?", "How would you check an order of cheese before sending it?", "¿Cómo revisarías un pedido de quesos antes de enviarlo?"),
    tries: l("Acrescente uma unidade e confira a linha do pedido.", "Add one unit and check the line of the order.", "Agrega una unidad y revisa la línea del pedido."),
    shows: l("A etiqueta acompanhou a quantidade. Este resumo é só uma demonstração.", "The slip followed the amount. This summary is only a demonstration.", "La etiqueta siguió la cantidad. Este resumen es solo una demostración."),
    phone: l("O texto sobe, e o panda desce para o pé da tela.", "The words go up, and the panda goes down to the foot of the screen.", "El texto sube y el panda baja al pie de la pantalla."),
  },
  "loja-joias": {
    opens: l("Você quer ver o acabamento da joia ou o tamanho dela no rosto?", "Would you rather see the finish of the jewel, or its size on a person?", "¿Quieres ver el acabado de la joya o su tamaño en el rostro?"),
    tries: l("Escolha uma peça e alterne para o busto de demonstração.", "Choose a piece and change to the demonstration bust.", "Elige una pieza y cambia al busto de demostración."),
    shows: l("Agora há uma referência de escala. Usamos uma ilustração, sem acessar sua câmera.", "Now there is something to judge its size by. This is an illustration: your camera is not used.", "Ahora hay una referencia de escala. Usamos una ilustración, sin acceder a tu cámara."),
    phone: l("A foto do colar sai da primeira tela. Ficam o título e os dois botões.", "The photo of the necklace leaves the first screen. The title and the two buttons stay.", "La foto del collar sale de la primera pantalla. Quedan el título y los dos botones."),
  },
  millead: {
    opens: l("Quer acompanhar uma oportunidade da pesquisa até a revisão?", "Would you like to follow an opportunity from research to review?", "¿Quieres seguir una oportunidad desde la investigación hasta la revisión?"),
    tries: l("Mova o cartão de exemplo para Revisão e observe a tarefa ao lado.", "Move the example card to Review and watch the task beside it.", "Mueve la tarjeta de ejemplo a Revisión y observa la tarea de al lado."),
    shows: l("A etapa mudou e o rascunho ficou pronto para conferência. Nenhuma mensagem saiu daqui.", "The stage changed and the draft is ready to be checked. No message left this room.", "La etapa cambió y el borrador quedó listo para revisar. Ningún mensaje salió de aquí."),
    phone: l("A apresentação some e sobra só a entrada do sistema.", "The introduction goes, and only the way into the system is left.", "La presentación desaparece y queda solo el acceso al sistema."),
  },
  inkvision: {
    opens: l("O InkVision ainda está em desenvolvimento. Quer ver como seria revisar uma arte antes da sessão?", "InkVision is still being made. Would you like to see how a drawing would be reviewed before the session?", "InkVision aún está en desarrollo. ¿Quieres ver cómo sería revisar un diseño antes de la sesión?"),
    tries: l("Alterne entre o desenho plano e a aplicação ilustrada.", "Go between the flat drawing and the illustrated arm.", "Cambia entre el dibujo plano y la aplicación ilustrada."),
    shows: l("A curva do braço muda a leitura do desenho. Esta prévia é ilustrativa.", "The curve of the arm changes how the drawing reads. This preview is an illustration.", "La curva del brazo cambia la lectura del dibujo. Esta vista previa es ilustrativa."),
    phone: l("A foto de antes e depois sai da primeira tela, e o botão de simular fica no lugar dela.", "The before and after photo leaves the first screen, and the button to simulate takes its place.", "La foto de antes y después sale de la primera pantalla y el botón de simular ocupa su lugar."),
  },
  "ecommerce-do-agro": {
    opens: l("Como o mesmo pedido aparece para quem compra e para quem entrega?", "How does the same order look to whoever buys and to whoever delivers?", "¿Cómo aparece el mismo pedido para quien compra y para quien entrega?"),
    tries: l("Troque de Compra para Entrega e procure o identificador A01.", "Go from Buying to Delivery and look for the number A01.", "Cambia de Compra a Entrega y busca el identificador A01."),
    shows: l("O pedido é o mesmo. Cada pessoa vê os campos necessários para a própria tarefa.", "The order is the same. Each person sees the fields their own task needs.", "El pedido es el mismo. Cada persona ve los campos necesarios para su propia tarea."),
    phone: l("A busca sai do topo, e a faixa do café ocupa quase a tela toda.", "The search leaves the top, and the coffee banner takes almost the whole screen.", "La búsqueda sale de arriba y la franja del café ocupa casi toda la pantalla."),
  },
  ecoa: {
    opens: l("Quer comparar a leitura de uma publicação com a tela de revisão?", "Would you like to compare how a post reads with the screen that reviews it?", "¿Quieres comparar la lectura de una publicación con la pantalla de revisión?"),
    tries: l("Escolha uma mensagem fictícia e abra a segunda visualização.", "Choose a made-up message and open the review.", "Elige un mensaje ficticio y abre la segunda visualización."),
    shows: l("Você está vendo duas apresentações do mesmo texto. A demonstração não avalia a privacidade do serviço.", "You are looking at two presentations of the same text. This does not judge the service's privacy.", "Estás viendo dos presentaciones del mismo texto. La demostración no evalúa la privacidad del servicio."),
    phone: l("Quase nada muda: no computador a página já é uma coluna estreita.", "Almost nothing changes: on a computer the page is a narrow column already.", "Casi nada cambia: en la computadora la página ya es una columna estrecha."),
  },
  "alva-odontologia": {
    opens: l("Em que momento você percebe a manhã começando nessa clínica?", "At what moment do you notice the morning beginning in this clinic?", "¿En qué momento notas que empieza la mañana en esta clínica?"),
    tries: l("Deslize o arco entre o primeiro e o último plano.", "Slide the arc between the first shot and the last.", "Desliza el arco entre el primer plano y el último."),
    shows: l("A luz indica passagem de tempo. O arco ajuda a reconhecer a identidade da clínica.", "Light tells that time has passed. The arc helps to recognise the clinic.", "La luz indica el paso del tiempo. El arco ayuda a reconocer la identidad de la clínica."),
    phone: l("A foto desce para depois do texto, e o botão chega antes dela.", "The photo goes below the words, and the button comes before it.", "La foto baja después del texto y el botón llega antes que ella."),
  },
  "atelier-vertex": {
    opens: l("O que você gostaria de ver primeiro, a estrutura ou a fachada pronta?", "What would you like to see first, the structure or the finished façade?", "¿Qué te gustaría ver primero, la estructura o la fachada terminada?"),
    tries: l("Puxe a régua de volta até o andaime e ligue a planta.", "Pull the ruler back to the scaffolding and turn the plan on.", "Lleva la regla de vuelta al andamio y enciende el plano."),
    shows: l("O desenho continua alinhado à obra. A régua controla o filme e a maquete juntos.", "The drawing stays aligned with the building. The ruler moves the film and the model together.", "El dibujo sigue alineado con la obra. La regla controla la película y la maqueta juntas."),
    phone: l("O título quebra em três linhas, e a obra continua atrás dele.", "The title breaks into three lines, and the building stays behind it.", "El título se parte en tres líneas y la obra sigue detrás."),
  },
  "lumen-architecture": {
    opens: l("Qual vista você escolheria para apresentar esse espaço a alguém?", "Which view would you choose to show this space to somebody?", "¿Qué vista elegirías para presentar este espacio a alguien?"),
    tries: l("Troque o ponto de vista e acompanhe o marcador na maquete.", "Change the point of view and follow the marker on the model.", "Cambia el punto de vista y sigue el marcador en la maqueta."),
    shows: l("O marcador mostra de onde veio a imagem. A construção ficou no mesmo lugar.", "The marker shows where the picture was taken from. The building stayed where it was.", "El marcador muestra de dónde vino la imagen. La construcción quedó en el mismo lugar."),
    phone: l("O menu some, e a casa fica atrás do texto.", "The menu goes, and the house stays behind the words.", "El menú desaparece y la casa queda detrás del texto."),
  },
  "logistics-demo": {
    opens: l("Você consegue acompanhar a mesma carga da origem até o porto?", "Can you follow the same cargo from its origin to the port?", "¿Puedes seguir la misma carga desde el origen hasta el puerto?"),
    tries: l("Leve o marcador até a troca de transporte.", "Take the marker to where the transport changes.", "Lleva el marcador hasta el cambio de transporte."),
    shows: l("A caixa continua identificável. O desenho da rota explica por que mudou de veículo.", "The box can still be told apart. The drawing of the route explains why the vehicle changed.", "La caja sigue siendo identificable. El dibujo de la ruta explica por qué cambió de vehículo."),
    phone: l("O globo encolhe e vai para o canto de cima.", "The globe shrinks and goes to the top corner.", "El globo se encoge y va a la esquina de arriba."),
  },
  "aurex-timepieces": {
    opens: l("O que você abriria primeiro num relógio mecânico?", "What would you open first in a mechanical watch?", "¿Qué abrirías primero en un reloj mecánico?"),
    tries: l("Deslize o controle, escolha uma peça e depois use Reunir.", "Slide the control, choose a part, and then use Put together.", "Desliza el control, elige una pieza y después usa Reunir."),
    shows: l("Cada componente voltou ao encaixe. O mesmo controle percorre a montagem nos dois sentidos.", "Every part went back to its place. The same control goes through the assembly both ways.", "Cada componente volvió a su lugar. El mismo control recorre el montaje en los dos sentidos."),
    phone: l("O relógio passa da largura da tela, e o título fica inteiro sobre ele.", "The watch is wider than the screen, and the title sits whole on top of it.", "El reloj supera el ancho de la pantalla y el título queda entero sobre él."),
    changed: "the watch is opened by a slider here: its crown does not turn",
  },
  "aurex-motors": {
    opens: l("Como você compararia duas pinturas sem se deixar enganar pela iluminação?", "How would you compare two paints without being fooled by the lighting?", "¿Cómo compararías dos pinturas sin dejarte engañar por la iluminación?"),
    tries: l("Toque em duas amostras. Vou manter a câmera e a luz na mesma posição.", "Touch two samples. The camera and the light stay where they are.", "Toca dos muestras. Mantengo la cámara y la luz en la misma posición."),
    shows: l("Repare no reflexo sobre o capô. Só o acabamento mudou.", "Look at the reflection on the bonnet. Only the finish changed.", "Fíjate en el reflejo sobre el capó. Solo cambió el acabado."),
    phone: l("O carro sobe, e o título passa para baixo dele.", "The car goes up, and the title moves below it.", "El coche sube y el título pasa debajo de él."),
  },
  rockverse: {
    opens: l("Qual disco você puxaria da estante para começar a história?", "Which record would you pull from the shelf to start the story?", "¿Qué disco sacarías del estante para empezar la historia?"),
    tries: l("Gire o disco até a marca de um capítulo.", "Turn the record to the mark of a chapter.", "Gira el disco hasta la marca de un capítulo."),
    shows: l("A posição do disco escolheu o capítulo. Você pode navegar mesmo com o som desligado.", "Where the record is chose the chapter. You can go through it even with the sound off.", "La posición del disco eligió el capítulo. Puedes navegar incluso con el sonido apagado."),
    phone: l("O selo redondo sai da tela, e o título segue com o mesmo peso.", "The round seal leaves the screen, and the title keeps its weight.", "El sello redondo sale de la pantalla y el título sigue con el mismo peso."),
    changed: "the record lies on a deck here, not in a shelf with a mark",
  },
  milweb: {
    opens: l("Quer descobrir o que ocupava o lugar deste prédio antes da Sede 3D?", "Would you like to find out what stood here before this 3D building?", "¿Quieres descubrir qué ocupaba el lugar de este edificio antes de la Sede 3D?"),
    tries: l("Arraste o divisor e encontre o acesso aos projetos nas duas versões.", "Drag the divider and find the way to the projects in both versions.", "Arrastra el divisor y encuentra el acceso a los proyectos en las dos versiones."),
    shows: l("Antes você escolhia uma página. Agora também pode percorrer a coleção pelo espaço.", "Before, you chose a page. Now you can also walk through the collection.", "Antes elegías una página. Ahora también puedes recorrer la colección por el espacio."),
    phone: l("Os ícones descem e viram a tela de um celular, com a barra no pé.", "The icons go down and become a phone's home screen, with its bar at the foot.", "Los iconos bajan y se vuelven la pantalla de un celular, con la barra al pie."),
  },
  "kavita-institucional": {
    opens: l("A mesma Kavita também precisava contar quem era. Quer comparar as duas aberturas?", "The same Kavita also had to say who it was. Would you like to compare the two openings?", "La misma Kavita también necesitaba contar quién era. ¿Quieres comparar las dos aperturas?"),
    tries: l("Alterne Produto e Empresa. Observe a primeira ação disponível em cada página.", "Go between Product and Company. Look at the first thing each page lets you do.", "Alterna Producto y Empresa. Observa la primera acción disponible en cada página."),
    shows: l("Uma entrada pede o orçamento e mostra os modelos. A outra começa pelo campo e só depois chama para a conversa.", "One opening asks for a quote and shows the models. The other starts with the field and only then invites you to talk.", "Una entrada pide el presupuesto y muestra los modelos. La otra empieza por el campo y solo después invita a conversar."),
    phone: l("As placas do menu recolhem, e o botão continua logo abaixo do título.", "The signs of the menu fold away, and the button stays just below the title.", "Los letreros del menú se recogen y el botón sigue justo debajo del título."),
    changed: "both pages open with a button to WhatsApp: the difference is what stands around it",
  },
  "said-zanzibar": {
    opens: l("A demonstração é privada. Posso explicar a ideia com o que já foi publicado.", "The demo is private. I can explain the idea with what has already been published.", "La demostración es privada. Puedo explicar la idea con lo que ya se publicó."),
    tries: l("Abra a ficha pública para conferir o escopo disponível.", "Open the public sheet to see what there is.", "Abre la ficha pública para revisar el alcance disponible."),
    shows: l("O resumo é público. A prévia continua reservada ao guia.", "The summary is public. The preview is still kept for the guide.", "El resumen es público. La vista previa sigue reservada al guía."),
    phone: l("Uma barra para planejar a viagem fica presa no pé da tela.", "A bar to plan the trip stays at the foot of the screen.", "Una barra para planear el viaje queda fija al pie de la pantalla."),
  },
  "loja-de-iphone": {
    opens: l("E se o primeiro contato com a loja fosse abrir a caixa?", "What if the first thing you did in the shop was to open the box?", "¿Y si el primer contacto con la tienda fuera abrir la caja?"),
    tries: l("Deslize a tampa e volte até a metade do movimento.", "Slide the lid, and go back to the middle of the movement.", "Desliza la tapa y vuelve hasta la mitad del movimiento."),
    shows: l("O vídeo parou onde você escolheu. A tampa funciona como controle de tempo.", "The video stopped where you chose. The lid works as the control of time.", "El vídeo se detuvo donde elegiste. La tapa funciona como control del tiempo."),
    phone: l("A foto da caixa vira o fundo, com o texto por cima.", "The photo of the box becomes the background, with the words on top.", "La foto de la caja se vuelve el fondo, con el texto encima."),
  },
  "loja-iphone": {
    opens: l("Como a vitrine deveria reagir quando sai a última unidade?", "How should the shop window react when the last unit goes?", "¿Cómo debería reaccionar la vitrina cuando sale la última unidad?"),
    tries: l("Zere o estoque da amostra e olhe a vitrine ao lado.", "Take the example's stock to zero and look at the shop window beside it.", "Lleva el stock de la muestra a cero y mira la vitrina de al lado."),
    shows: l("A disponibilidade mudou nas duas vistas. Você pode restaurar o exemplo sem tocar em uma loja real.", "Availability changed in both views. You can restore the example without touching a real shop.", "La disponibilidad cambió en las dos vistas. Puedes restaurar el ejemplo sin tocar una tienda real."),
    phone: l("O botão do catálogo ocupa a largura, e o aparelho desce.", "The catalogue's button takes the whole width, and the phone goes down.", "El botón del catálogo ocupa el ancho y el teléfono baja."),
    changed: "the window and the back office stand side by side: there is no second view to go back to",
  },
};

export const scriptOf = (slug: string): Script | null => SCRIPTS[slug] ?? null;
