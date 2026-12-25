import type { BookWords } from "./types";

export const book: BookWords = {
  title: "Cuaderno del estudio",
  close: "Cerrar cuaderno",
  parts: "Partes del cuaderno",
  building: "La sede",
  turn: "Pasar la página",
  study: "Estudio",
  made: "Dibujo explicativo, hecho a partir de las medidas del edificio.",
  pages: [
    {
      title: "La línea",
      lines: [
        "Esta es la línea que apareció mientras la sede cargaba: el contorno del edificio visto desde la plaza.",
        "Avanza al ritmo de la carga, y el MW solo aparece cuando ya llegó todo.",
        "Afuera, busca los tres picos: el ala, el arco de la entrada y el bloque del MW.",
      ],
      drawing: {
        name: "La fachada de la sede en contorno",
        description: "Tres picos sobre la línea del suelo. A la izquierda, el ala; en el medio, el arco con la puerta; a la derecha, el bloque, el más alto, con el MW en naranja.",
      },
    },
    {
      title: "El volumen",
      lines: [
        "La misma forma, ahora con profundidad: el arco al frente, el ala a la izquierda y el bloque, el más alto, a la derecha.",
        "Rick guarda las medidas en un solo archivo, y de él salen el edificio, el suelo que pisas y este dibujo.",
        "De lado, desde la plaza, se nota: el arco sobresale más que el ala y el bloque.",
      ],
      drawing: {
        name: "La sede en volumen",
        description: "La misma fachada vista un poco desde arriba y desde la izquierda, con los techos hacia atrás, la terraza y la escalinata al frente.",
      },
    },
    {
      title: "La maqueta abierta",
      lines: [
        "La maqueta de aquí al lado usa estas mismas medidas, a escala 1:24.",
        "Abierta, muestra cinco bandejas en el hueco del arco, una por piso.",
        "La que señalas viene hacia adelante.",
      ],
      drawing: {
        name: "La maqueta de la sede, abierta",
        description: "El mismo volumen sin el frente del arco. En el hueco hay cinco bandejas, una sobre otra, y la del medio está adelantada, en naranja.",
      },
    },
  ],
  question: "¿Quieres ver cómo una idea se convierte en proyecto?",
  route: (floor) => `Trazar el camino a ${floor}`,
};
