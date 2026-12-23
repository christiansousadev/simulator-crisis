# Q01 · Conferência dos testes E2E no Chromium

[Revisão integrada](README.md) · [Recapturas](recapturas.md) · [Guia de testes](../../../../docs/TESTING.md)

Em 22/12/2026, a listagem do Playwright em `frontend` retornou **112 casos em 36 arquivos**. Cada caso passou pelo menos uma vez. A contagem identifica cada teste pelo par arquivo e título completo, com o idioma e a resolução quando fazem parte do título. Os lotes foram executados em momentos diferentes da revisão, com correções entre eles. O total mede a cobertura acumulada dos roteiros e não equivale a uma execução contínua sobre um único commit.

Os primeiros quatro lotes passaram em 88 casos. A repetição cobriu os nove que falharam e habilitou os sete opcionais de evidência com `CAPTURE_EVIDENCE=1`. A ficha do personagem também falhou na primeira tentativa com as evidências habilitadas. A coluna de revalidação indica os casos com pelo menos uma falha anterior, inclusive a ficha. Na repetição completa do lote clássico, os 34 casos regulares passaram em 13,8 minutos. Os quatro casos opcionais desse lote foram verificados separadamente. O teste de clique no cartão de incidente passou três vezes consecutivas. Os cinco diagnósticos temporários de espanhol e leitura de vídeo, os dois testes da distribuição compilada e a homologação com Docker têm contagem separada.

| Arquivo em frontend/e2e | Casos aprovados | Revalidados após falha | Opcionais executados |
| --- | ---: | ---: | ---: |
| [campaign.spec.ts](../../../../frontend/e2e/campaign.spec.ts) | 3 | 0 | 0 |
| [capture-career-cto.spec.ts](../../../../frontend/e2e/capture-career-cto.spec.ts) | 2 | 0 | 0 |
| [capture-career.spec.ts](../../../../frontend/e2e/capture-career.spec.ts) | 3 | 0 | 0 |
| [capture-classic.spec.ts](../../../../frontend/e2e/capture-classic.spec.ts) | 2 | 1 | 0 |
| [capture-crisis-room.spec.ts](../../../../frontend/e2e/capture-crisis-room.spec.ts) | 3 | 0 | 0 |
| [capture-evidence.spec.ts](../../../../frontend/e2e/capture-evidence.spec.ts) | 4 | 1 | 4 |
| [capture-field-support.spec.ts](../../../../frontend/e2e/capture-field-support.spec.ts) | 3 | 0 | 1 |
| [capture-help-desk.spec.ts](../../../../frontend/e2e/capture-help-desk.spec.ts) | 4 | 0 | 0 |
| [capture-night-shift.spec.ts](../../../../frontend/e2e/capture-night-shift.spec.ts) | 3 | 0 | 0 |
| [capture-operations.spec.ts](../../../../frontend/e2e/capture-operations.spec.ts) | 6 | 0 | 0 |
| [capture-screenshots.spec.ts](../../../../frontend/e2e/capture-screenshots.spec.ts) | 2 | 1 | 0 |
| [capture-support-events.spec.ts](../../../../frontend/e2e/capture-support-events.spec.ts) | 8 | 0 | 0 |
| [capture-support-evidence.spec.ts](../../../../frontend/e2e/capture-support-evidence.spec.ts) | 1 | 0 | 1 |
| [capture-survival.spec.ts](../../../../frontend/e2e/capture-survival.spec.ts) | 3 | 0 | 0 |
| [capture-technical-investigation.spec.ts](../../../../frontend/e2e/capture-technical-investigation.spec.ts) | 7 | 0 | 1 |
| [capture-time-attack.spec.ts](../../../../frontend/e2e/capture-time-attack.spec.ts) | 3 | 0 | 0 |
| [field-support.spec.ts](../../../../frontend/e2e/field-support.spec.ts) | 3 | 0 | 0 |
| [help-desk.spec.ts](../../../../frontend/e2e/help-desk.spec.ts) | 4 | 2 | 0 |
| [hud-overlap.spec.ts](../../../../frontend/e2e/hud-overlap.spec.ts) | 3 | 2 | 0 |
| [incident-card-click.spec.ts](../../../../frontend/e2e/incident-card-click.spec.ts) | 1 | 1 | 0 |
| [layout-evolution.spec.ts](../../../../frontend/e2e/layout-evolution.spec.ts) | 13 | 2 | 0 |
| [mitigation-cooldown-toast.spec.ts](../../../../frontend/e2e/mitigation-cooldown-toast.spec.ts) | 2 | 0 | 0 |
| [night-shift.spec.ts](../../../../frontend/e2e/night-shift.spec.ts) | 2 | 0 | 0 |
| [ping-pong-ball-sync.spec.ts](../../../../frontend/e2e/ping-pong-ball-sync.spec.ts) | 1 | 0 | 0 |
| [responsive-matrix.spec.ts](../../../../frontend/e2e/responsive-matrix.spec.ts) | 3 | 0 | 0 |
| [smoke.spec.ts](../../../../frontend/e2e/smoke.spec.ts) | 2 | 0 | 0 |
| [support-academy.spec.ts](../../../../frontend/e2e/support-academy.spec.ts) | 2 | 0 | 0 |
| [support-career.spec.ts](../../../../frontend/e2e/support-career.spec.ts) | 2 | 0 | 0 |
| [support-crisis-room.spec.ts](../../../../frontend/e2e/support-crisis-room.spec.ts) | 2 | 0 | 0 |
| [support-daily.spec.ts](../../../../frontend/e2e/support-daily.spec.ts) | 3 | 0 | 0 |
| [support-operations.spec.ts](../../../../frontend/e2e/support-operations.spec.ts) | 3 | 0 | 0 |
| [support-survival.spec.ts](../../../../frontend/e2e/support-survival.spec.ts) | 3 | 0 | 0 |
| [support-time-attack.spec.ts](../../../../frontend/e2e/support-time-attack.spec.ts) | 2 | 0 | 0 |
| [technical-investigation.spec.ts](../../../../frontend/e2e/technical-investigation.spec.ts) | 2 | 0 | 0 |
| [wandering-employee-moves.spec.ts](../../../../frontend/e2e/wandering-employee-moves.spec.ts) | 1 | 0 | 0 |
| [wheel-zoom.spec.ts](../../../../frontend/e2e/wheel-zoom.spec.ts) | 1 | 0 | 0 |
| **Total** | **112** | **10** | **7** |

## Como repetir

Com as dependências do [guia de testes](../../../../docs/TESTING.md) instaladas, execute na pasta `frontend` em PowerShell. O primeiro comando lista os casos. O lote padrão cobre os 105 testes regulares. O último comando habilita os sete opcionais dos quatro arquivos com saída redirecionável. Restrinja a gravação a esses arquivos quando quiser preservar os vídeos oficiais das demais modalidades. O servidor de teste cria bancos descartáveis. Se a memória estiver limitada, forneça os nomes de arquivo da tabela ao Playwright em lotes sucessivos, com uma pasta de saída para cada lote.

```powershell
npm run test:e2e -- --list --reporter=list
$env:CAPTURE_EVIDENCE = '0'
$env:UPDATE_SCREENSHOTS = '0'
npm run test:e2e -- --workers=1 --reporter=list --trace=off
$env:CAPTURE_EVIDENCE = '1'
$env:EVIDENCE_OUTPUT_DIR = Join-Path $env:TEMP ("incidentzero-qa-" + [guid]::NewGuid())
npm run test:e2e -- capture-evidence.spec capture-support-evidence.spec capture-field-support.spec capture-technical-investigation.spec --grep "evidence" --workers=1 --reporter=list --trace=off
$env:CAPTURE_EVIDENCE = '0'
```

Na retomada, os lotes de capturas longas usaram `CAPTURE_TICK_SECONDS=0.5`. A última repetição de cinco casos usou `1.5`. Essa opção altera o intervalo entre ticks do servidor descartável. Os limites de SLA e as fórmulas do jogo permaneceram iguais. O ensaio de produção usou a velocidade normal.

## Conferência independente da lista final

O [registro de aprovações por título](evidencias/playwright.json) contém os 112 casos do inventário e os dois da PWA. O cruzamento usou nome de arquivo e título completo, incluindo idioma e resolução. A soma de cada arquivo foi comparada com a tabela acima. O registro indica o último lote com sucesso por caso. A ordem dos lotes no JSON identifica esta conferência adicional.

Após o primeiro registro, houve outra execução da Central e das três aulas da Academia nos dois idiomas, uma gravação do placar de M09 e a repetição dos quatro testes opcionais do clássico. Os dois primeiros lotes usaram `CAPTURE_TICK_SECONDS=2` para separar o tempo de renderização dos prazos simulados. No clássico o teste aguarda as falhas programadas antes de desacelerar a simulação para as fotos. Os lotes opcionais gravaram em pastas temporárias separadas.
