# Relatório de validação · M02 · Investigação Técnica (`technical_investigation`)

[Auditorias da expansão](../README.md) · [Revisão integrada](../Q01/README.md) · [B04](../B04/README.md) · [M01](../M01/README.md) · [Guia PT-BR](../../../../README.pt-BR.md) · [Guide EN](../../../../README.md) · [Galeria](../../../../docs/screenshots/README.md)

## Identificação e escopo

| Campo | Registro |
| --- | --- |
| Data, responsável e situação | 21/12/2026 · Claude (Opus 5.5) · **Validada** (local) |
| Base e revisão avaliada | Branch `feature/living-office-and-professional-polish`, após `95a62f0`; regras `technical_investigation` versão `1.0.0` |
| Ambiente | Windows 11, Python 3.12.5, Node 22.15.0, Chromium do Playwright 1.63, 1600 × 1000 |
| Alterações | Servidor: `backend/app/engine/support/modes/technical_investigation.py` (ondas, cenários, coleta, vínculos, hipótese, procedimento, recuperação, objetivos, resumo), `correlation.py` (B04), casos `inv_*` em `cases.py`, estratégia de referência em `tests/support_bot.py`. Cliente: `components/support/InvestigationPanels.tsx` (seção no chamado e aba “Investigações”), cena no catálogo (`ModeScene.tsx`), atuação no escritório (`office/supportRoster.ts`), tipos e textos EN/PT-BR/ES |
| Compatibilidade | Reaproveita triagem, contato, alocação, prazos, confirmação, saves e histórico de B01–B03 e M01; nenhuma regra clássica alterada |

## Regras implementadas

- Turno de 96 ticks com N1, N2 e N3. Ondas em 0/42 (`intern`), 0/30/60 (`standard`) e 0/20/40/60 (`chaos`); 2/5/9 linhas de contexto por leitura; mínimos 8 de 10 / 13 de 15 / 18 de 20 fechados e SLA 70/80/85%.
- Cada onda: cinco chamados simultâneos embaralhados — quatro P2 com a mesma causa compartilhada e um P3 local parecido (perfil desatualizado, `sync_erp_profile` por N2). Três cenários sem reposição antes de repetir; a semente `202` abre com a perda de sessão.

| Cenário | Pista do solicitante | Sinal discriminante | Hipótese → procedimento |
| --- | --- | --- | --- |
| Perda de sessão | “acompanha a minha conta” | mudança de configuração de login antes das falhas | configuração incompatível → restaurar anterior |
| Pagamentos lentos | “o catálogo abre; só o pagamento trava” | fila cresce com o tráfego, versão estável | capacidade insuficiente → ampliar réplicas |
| Busca travando | “todo o resto funciona; só a busca trava” | esperas do gateway concentradas na busca | dependência lenta → isolar a busca |

- `collect_evidence {ticket_id, source_id}`: N2 ou N3 com o chamado, 1 tick; observação `OBS-NNN` com fonte, horário, serviço, sinal e linhas de contexto que nunca contradizem a solução; congelada por onda e fonte (repetir é grátis: `evidence_recalled`).
- `link_incident` / `unlink_incident` (ver B04). `submit_hypothesis {incident_id, cause_id, evidence_ids}`: exige uma pista do solicitante (`CLUE-<ticket>-<pergunta>`) de relato vinculado e uma observação da mesma onda; IDs duplicados ou de outra onda são recusados sem custo; causa incompatível devolve a contradição específica e ocupa o investigador 2 ticks.
- `apply_runbook {incident_id, agent_id, runbook_id}`: hipótese sustentada, relato vinculado, N3 livre **ou segurando um relato vinculado à mesma investigação** (ajuste documentado: sem ele o N3 que coletou a evidência precisava largar o chamado para intervir); 3 ticks; procedimento errado explica o sinal que persiste e libera nova tentativa; sucesso recupera o serviço uma única vez e resolve todos os vinculados, que confirmam individualmente um tick depois. O caso local agrupado recusa e perde o vínculo.
- Escritório: leitura de fonte, revisão de hipótese e procedimento são trabalho visível à mesa (digitando; revisão como conversa); o rack do serviço diagnosticado aparece degradado enquanto a hipótese está sustentada e volta ao normal com a recuperação (só exibição — o estado clássico não é alterado).
- Fim no tick 96: vitória com todas as causas recuperadas, nenhum caso local aberto e as duas metas (limites inclusivos; sem amostra de SLA reprova). Resumo com precisão/cobertura dos vínculos, ações perdidas e linha do tempo por onda.

## Critérios de aceite (semente 202)

| Dado | Teste | Esperado | Observado | Resultado |
| --- | --- | --- | --- | --- |
| Semente de referência | `test_reference_seed_opens_on_session_loss_with_one_investigation` | perda de sessão, uma investigação sem causa pública | conforme | aprovado |
| Quatro sessões e um perfil local, comparar em outra estação | `test_only_the_local_case_stops_on_another_station` | só o local deixa de reproduzir | conforme | aprovado |
| Linha selecionada duas vezes / de outra onda | `test_duplicate_or_foreign_evidence_is_rejected_without_cost` | recusa sem ticks nem causa conhecida | `duplicate_evidence`, `invalid_evidence` | aprovado |
| Hipótese e procedimento errados | `test_wrong_hypothesis_costs_two_ticks_and_wrong_runbook_explains_the_signal` | 2 ticks + contradição; sinal persistente | conforme | aprovado |
| Cinco vinculados, correção certa, +1 tick | `test_five_linked_reports_give_four_confirmations_one_reopening_and_one_recovery` | 4 confirmações, 1 reabertura, 1 recuperação | conforme | aprovado |
| Relato omitido vinculado após recuperação | `test_report_linked_after_recovery_is_retested_without_a_new_fix` | fechamento individual sem nova intervenção | conforme | aprovado |
| Salvo durante a coleta, retomado | `test_saved_during_collection_resumes_with_the_same_observations` | mesmos IDs e ordem, sem custo duplicado | conforme | aprovado |
| Volume atingido com caso local pendente | `test_volume_without_the_local_case_is_a_defeat` | derrota explicada | conforme | aprovado |
| Linha vencedora e perdedora por dificuldade | `test_each_difficulty_has_a_winning_and_a_losing_line` (×3) | vitória e derrota | conforme | aprovado |
| Ondas e linhas de contexto | `test_waves_per_difficulty_and_context_lines` | 2/3/4 ondas; 2/5/9 linhas | conforme | aprovado |
| Seleção, correlação, intervenção e recusa no navegador | `e2e/technical-investigation.spec.ts` | vínculo pelo painel, leitura, hipótese, procedimento, recuperação, recusa do local | aprovado | aprovado |
| Outra conta não vê as pistas | `test_hosted.py` (isolamento do bloco `support` por conta) | estado separado | conforme | aprovado |

**Ausência de respostas no cliente:** a projeção pública remove `cause_id`, `service` (até a recuperação) e `linked_ever` das investigações; observações não carregam causa; chamados não indicam se são locais. Verificado nos testes de projeção e no E2E (`expect(obs).not.toHaveProperty("cause_id")`).

### Balanceamento observado

Estratégia de referência (`support_bot.play_investigation_tick`: pergunta “acontece em outra estação?”, vincula os compartilhados, lê métricas, propõe a causa do sinal e aplica o procedimento; corrige o local com N2). Sementes 202, 7, 2026, 555, 9, 11, 42 e 99, com todas as fases de reação:

| Reação | Estagiário | Padrão | Caos |
| --- | --- | --- | --- |
| a cada 1–3 ticks | 100% | 100% | 100% |
| a cada 4 ticks | 0/32 | 0/32 | 8/32 |
| a cada 5 ticks | derrota | derrota | derrota |

O limite está no prazo P2 de 12 ticks para cinco relatos simultâneos: reagir em até 15 min vence em qualquer nível. A diferença entre níveis está no volume, no ruído das leituras e no SLA exigido, não na reação; o estagiário tem dicas das fontes a comparar. Valores da ficha mantidos.

## Execuções

| Comando | Resultado |
| --- | --- |
| `backend/` · `pytest tests -p no:cacheprovider -q --cov=app --cov-fail-under=74` | No commit `d68beb4`: 239 aprovados, ruff limpo (cobertura não medida nessa execução). Revalidado em `22f5863`: 253 aprovados, cobertura 88,46% |
| `frontend/` · `npx vitest run` | `d68beb4`: 90 arquivos, 822 aprovados. `22f5863`: 91 arquivos, 827 aprovados |
| `frontend/` · `npx playwright test` (exceto capturas) | Revalidado em `22f5863` (21/12, em três lotes com um único Chromium): 40 de 40 aprovados, incluindo `technical-investigation` (2) |
| `frontend/` · `UPDATE_SCREENSHOTS=1 CAPTURE_EVIDENCE=1 npx playwright test capture-technical-investigation` | Preenchido na revalidação de 21/12: a primeira geração usava nomes antigos (`ticket`, `runbook`, `recovered`) e deixava `correlation`, `diagnosis` e `verification` sem arquivo; regenerado com `UPDATE_SCREENSHOTS=1` (4 aprovados, vídeo opcional ignorado), imagens conferidas e os oito arquivos antigos removidos |

## Evidências visuais

| Cena (1600 × 1000, semente 202, padrão) | Inglês | Português |
| --- | --- | --- |
| `correlation` — cinco relatos parecidos na fila, resposta “acompanha a minha conta” e vínculo a INV-01 | [correlation.png](../../../../docs/screenshots/modos/technical_investigation/correlation.png) | [correlation-pt.png](../../../../docs/screenshots/modos/technical_investigation/correlation-pt.png) |
| `evidence` — leitura de métricas com o sinal entre linhas de rotina, pista do solicitante e causa selecionadas | [evidence.png](../../../../docs/screenshots/modos/technical_investigation/evidence.png) | [evidence-pt.png](../../../../docs/screenshots/modos/technical_investigation/evidence-pt.png) |
| `diagnosis` — hipótese sustentada e procedimento do N3 em andamento, equipe à mesa | [diagnosis.png](../../../../docs/screenshots/modos/technical_investigation/diagnosis.png) | [diagnosis-pt.png](../../../../docs/screenshots/modos/technical_investigation/diagnosis-pt.png) |
| `verification` — serviço recuperado e recusa individual do caso local no registro | [verification.png](../../../../docs/screenshots/modos/technical_investigation/verification.png) | [verification-pt.png](../../../../docs/screenshots/modos/technical_investigation/verification-pt.png) |

Vídeo: [investigation-loop.webm](evidencias/investigation-loop.webm) — vínculo pelo painel, leitura de métricas, hipótese, procedimento, recuperação e a reabertura/recusa do caso local. Espanhol verificado pelo teste de paridade de textos.

## Observações

- Reaproveitamento da ficha: a aba “Investigações” cumpre o papel do terminal de triagem de logs (marcar evidências) com componentes do suporte; o grafo de serviço e a cadeia causal do clássico não foram acoplados para não misturar o estado clássico com o da partida de suporte.
- O ajuste do N3 em `apply_runbook` está descrito acima e coberto por teste.

## Parecer

**Validada localmente.** O jogador distingue o caso local da falha compartilhada, sustenta a hipótese com uma pista e uma leitura técnica, recupera o serviço e vê cada pessoa confirmar ou recusar individualmente, sem que o cliente conheça a resposta.

## Revisão de 22/12/2026 · vínculo e reteste

Com a semente 202 em `standard`, um relato novo do tick 30 podia usar a recuperação de `INV-01` e obter um reteste de uma onda anterior. [O servidor](../../../../backend/app/engine/support/modes/technical_investigation.py) agora exige a onda correspondente antes de criar o vínculo.

[`test_later_wave_cannot_retest_against_previous_recovery_but_same_wave_is_eligible`](../../../../backend/tests/test_technical_investigation.py) demonstrou que `INV-01` recusa a nova queixa com `not_in_investigation` e preserva o estado. `INV-02` aceita o relato coletivo e o caso local semelhante. Ambos permanecem em `new` no tick seguinte, permitindo descobrir o falso positivo pelo atendimento.

O trabalho compartilhado também passou a ser rateado entre os chamados vinculados ativos. A [verificação B02](../B02/README.md) registrou TMA de cinco minutos nos quatro chamados confirmados do primeiro procedimento.

Os testes específicos do servidor fazem parte da [execução conjunta de B04](../B04/README.md) com 90 aprovações. As capturas anteriores permanecem identificadas pela rodada original.
