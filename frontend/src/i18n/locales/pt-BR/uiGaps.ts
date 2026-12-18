import type { UiGapsCopy } from "../../uiGaps";

export const uiGapsPt = {
  hire: {
    specialty: "Especialidade",
    service: "Cobre o serviço",
    recommended: "recomendado",
    vacant: "sem cobertura",
    matchLine: "Especialista: efeito total",
    mismatchLine: (quality) => `Fora da especialidade: qualidade ${quality}`,
    confirm: (cost) => `Contratar (${cost})`,
    needCash: (cost, short) => `Caixa insuficiente: a contratação custa ${cost} e faltam ${short}.`,
    covers: (service) => `Cobre ${service}`,
    reserve: "Mesa reserva (sem serviço)",
    vacancies: (services) => `Sem engenheiro em: ${services}`,
  },
  nodes: {
    heading: "Hardware instalado",
    paid: (amount) => `${amount} pagos`,
    asProducer: "como produtor",
  },
  observer: {
    badge: "Modo observador — somente leitura",
    hint: "Os comandos estão desativados nesta tela.",
  },
  builder: {
    startingBudget: "Caixa inicial ($)",
    startingTechDebt: "Dívida técnica inicial (TDI)",
    useDefault: "Usar o padrão da dificuldade",
    defaultBudget: (amount) => `Padrão: ${amount}`,
    defaultTechDebt: (value) => `Padrão: ${value}`,
    errBudgetRange: "O caixa inicial deve ficar entre $1.000 e $2.000.000.",
    errBudgetAboveFloor: (floor) => `O caixa inicial deve ficar acima do piso de caixa (${floor}).`,
    errTechDebt: "A dívida técnica inicial deve ser um inteiro de 0 a 100.",
    hintTechDebt: "Mais dívida deixa os incidentes mais prováveis desde o primeiro tick.",
  },
} satisfies UiGapsCopy;
