import type { BookWords } from "./types";

export const book: BookWords = {
  title: "Caderno do estúdio",
  close: "Fechar caderno",
  parts: "Partes do caderno",
  building: "A sede",
  turn: "Virar a página",
  study: "Estudo",
  made: "Desenho explicativo, feito a partir das medidas do prédio.",
  pages: [
    {
      title: "A linha",
      lines: [
        "Esta é a linha que apareceu enquanto a sede carregava: o contorno do prédio visto da praça.",
        "Ela avança no ritmo do carregamento, e o MW só aparece quando tudo chegou.",
        "Lá fora, procure os três picos: a asa, o arco da entrada e o bloco do MW.",
      ],
      drawing: {
        name: "A fachada da sede em contorno",
        description: "Três picos sobre a linha do chão. À esquerda, a asa; no meio, o arco com a porta; à direita, o bloco, o mais alto, com o MW em laranja.",
      },
    },
    {
      title: "O volume",
      lines: [
        "A mesma forma, agora com profundidade: o arco na frente, a asa à esquerda e o bloco, o mais alto, à direita.",
        "O Rick guarda as medidas em um só arquivo, e dele saem o prédio, o chão que você pisa e este desenho.",
        "De lado, lá da praça, dá para conferir: o arco avança mais do que a asa e o bloco.",
      ],
      drawing: {
        name: "A sede em volume",
        description: "A mesma fachada vista um pouco de cima e da esquerda, com os telhados indo para trás, o terraço e a escada na frente.",
      },
    },
    {
      title: "A maquete aberta",
      lines: [
        "A maquete aqui ao lado usa essas mesmas medidas, na escala 1:24.",
        "Aberta, ela mostra cinco bandejas no vão do arco, uma para cada andar.",
        "A que você aponta vem para a frente.",
      ],
      drawing: {
        name: "A maquete da sede, aberta",
        description: "O mesmo volume sem a frente do arco. No vão aparecem cinco bandejas, uma sobre a outra, e a do meio está puxada para a frente, em laranja.",
      },
    },
  ],
  question: "Quer ver como uma ideia vira um projeto?",
  route: (floor) => `Traçar caminho para ${floor}`,
};
