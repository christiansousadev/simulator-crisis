import type { Language } from "../i18n/language";
import type { ScenarioCatalogEntry, ScenarioId } from "../types/game";

export const chapters: ScenarioId[] = [
  "black_friday_rush", "chaos_engineering_drill", "ransomware_infiltration",
  "ddos_global", "deployment_rollback", "third_party_outage",
];

export function campaign(entries: ScenarioCatalogEntry[]) {
  const ordered = [...entries].sort((a, b) => chapters.indexOf(a.scenario_id) - chapters.indexOf(b.scenario_id));
  const wins = ordered.filter((e) => e.best_record?.outcome === "victory").length;
  const next = ordered.find((e) => e.unlocked !== false && e.best_record?.outcome !== "victory");
  return { ordered, wins, next };
}

export const campaignLabels = {
  "pt-BR": ["Campanha", "Próxima missão", "No modo livre, o risco sobe de 65% a 115% da taxa escolhida em 15 dias. Receita por hora de $400 e mais $75 com SLA ≥ 99,9%.", "Escolha o ritmo", "Vitórias", "O catálogo de missões está indisponível.", "Aprendizado", "Operação", "Crise"],
  en: ["Campaign", "Next mission", "In sandbox, risk rises from 65% to 115% of the selected rate over 15 days. Earn $400 per hour plus $75 for SLA ≥ 99.9%.", "Choose your pace", "Victories", "Mission catalog unavailable.", "Training", "Operations", "Crisis"],
  es: ["Campaña", "Siguiente misión", "En modo libre el riesgo pasa del 65% al 115% de la tasa elegida en 15 días. Gana $400 por hora y $75 extra con SLA ≥ 99,9%.", "Elige el ritmo", "Victorias", "Catálogo de misiones no disponible.", "Aprendizaje", "Operación", "Crisis"],
};

// A short briefing belongs on the launch screen. The live objective panel carries exact progress.
const summaries: Record<Exclude<Language, "en">, Record<ScenarioId, [string, string, string?]>> = {
  "pt-BR": {
    black_friday_rush: ["O comércio abriu as promoções e o tráfego quadruplicou. A nuvem custa 2,5 vezes mais.", "Mantenha o SLA em pelo menos 99% durante 48 horas."],
    chaos_engineering_drill: ["O treinamento provoca falhas aleatórias, mesmo em serviços saudáveis.", "Complete 40 horas sem infrações regulatórias.", "Conclua uma partida ou conquiste o Century Club."],
    ransomware_infiltration: ["O serviço de notificações foi comprometido. A cada quatro horas, o incidente pode se espalhar.", "Proteja os pagamentos e coloque todos os serviços afetados em quarentena.", "Conclua o exercício de caos ou acumule 75 pontos de prestígio."],
    ddos_global: ["O gateway recebe ondas de tráfego sintético. A filtragem da CDN diminui a carga.", "Mantenha o gateway acima de 80% de disponibilidade, resolva incidentes de pagamento em até seis horas e preserve o caixa.", "Conclua a Black Friday com SLA ≥ 99,5%."],
    deployment_rollback: ["Uma atualização provocou vazamentos de memória em autenticação e busca. Investigue antes da segunda onda.", "Faça a triagem dos dois serviços e recupere-os antes da hora 38. Mantenha mais de 20% do orçamento de erro.", "Vença um cenário no nível padrão ou superior."],
    third_party_outage: ["O provedor de pagamentos e notificações caiu. Cuide da equipe até a recuperação externa.", "Preserve o caixa, mantenha a satisfação em pelo menos 40% e a latência média de autenticação e gateway abaixo de 500 ms.", "Conclua um cenário no nível caos."],
  },
  es: {
    black_friday_rush: ["Las ofertas han cuadruplicado el tráfico. La nube cuesta 2,5 veces más.", "Mantén un SLA del 99% o más durante 48 horas."],
    chaos_engineering_drill: ["El simulacro genera fallos aleatorios incluso en servicios sanos.", "Completa 40 horas sin infracciones regulatorias.", "Completa una partida o consigue Century Club."],
    ransomware_infiltration: ["Notificaciones ha sido comprometido. Cada cuatro horas el incidente puede propagarse.", "Protege los pagos y pon en cuarentena los servicios afectados.", "Completa el simulacro de caos o acumula 75 puntos de prestigio."],
    ddos_global: ["El gateway recibe oleadas de tráfico sintético. La CDN reduce la carga.", "Mantén la disponibilidad del gateway por encima del 80%, resuelve incidentes de pagos en seis horas y conserva fondos.", "Completa Black Friday con SLA ≥ 99,5%."],
    deployment_rollback: ["Una actualización ha introducido fugas de memoria en autenticación y búsqueda.", "Diagnostica y recupera ambos servicios antes de la hora 38. Conserva más del 20% del presupuesto de error.", "Gana un escenario en nivel estándar o superior."],
    third_party_outage: ["El proveedor de pagos y notificaciones ha caído. Cuida al equipo hasta que vuelva.", "Conserva fondos, satisfacción del 40% o más y latencia media de autenticación y gateway inferior a 500 ms.", "Completa un escenario en nivel caos."],
  },
};

export function missionCopy(entry: ScenarioCatalogEntry, language: Language) {
  const local = language === "en" ? undefined : summaries[language][entry.scenario_id];
  return {
    description: local?.[0] ?? entry.description ?? "",
    objectives: local ? [local[1]] : entry.objectives ?? [],
    unlock: local?.[2] ?? entry.unlock_requirement ?? null,
  };
}
