# IncidentZero · Galeria / Gallery

[Guia do jogo](../../README.pt-BR.md) · [Game guide](../../README.md) · [Validação](../../audits/2026-12-12/VALIDACAO.md)

Chromium · 1600 × 1000 · 12 de dezembro de 2026

| Português | English |
| --- | --- |
| [Abertura e empresas](title-screen-pt.png) | [Opening and local companies](title-screen.png) |
| [Campanha e dificuldade](campaign-pt.png) | [Campaign and difficulty](campaign.png) |
| [Escritório, equipe e progresso](office-hud-pt.png) | [Office, staffing and progress](office-hud.png) |
| [Mapa de serviços](service-map-pt.png) | [Service map](service-map.png) |
| [Sala de crise](war-room-pt.png) | [War room](war-room.png) |
| [Melhorias](upgrades-tree-pt.png) | [Upgrades](upgrades-tree.png) |
| [Incidente ativo](active-incident-pt.png) | [Active incident](active-incident.png) |
| [Inspeção e telemetria](incident-detail-pt.png) | [Incident inspection and telemetry](incident-detail.png) |
| [Ações de recuperação](mitigations-panel-pt.png) | [Mitigation options](mitigations-panel.png) |
| [Triagem de logs](log-triage-pt.png) | [Log triage](log-triage.png) |
| [Tutorial guiado](tutorial-pt.png) | [Guided tutorial](tutorial.png) |
| [Academia](flight-academy-pt.png) | [Academy](flight-academy.png) |
| [Glossário](glossary-pt.png) | [Glossary](glossary.png) |
| [Análise após a resolução](incident-causal-chain-pt.png) | [Post-incident causal chain](incident-causal-chain.png) |
| [Partidas salvas](saved-games-pt.png) | [Saved games](saved-games.png) |
| [Resultado da missão](post-match-debrief-pt.png) | [Mission results](post-match-debrief.png) |

As primeiras cenas usam dois engenheiros contratados no modo livre. Um incidente de treino gera as mensagens da sala de crise, a telemetria, as ações e a análise de causa. O salvamento e o resultado mostram uma missão personalizada de 24 horas com risco aleatório zero. A câmera e o texto refletem a operação em cada idioma. Os valores e as poses variam a cada execução.

The first scenes show a sandbox shift with two engineers. A training incident supplies the war room messages, live measurements, mitigation target and post-mortem. The checkpoint and result come from a separate 24-hour custom scenario with random hazards disabled.

## Regenerar as imagens / Refresh the gallery

Execute em `frontend/` com o ambiente do backend e o Chromium do Playwright instalados. O processo usa caminhos temporários para o SQLite e os relatórios.

```powershell
$env:UPDATE_SCREENSHOTS = "1"
try { npm.cmd run test:e2e -- capture-screenshots } finally { Remove-Item Env:UPDATE_SCREENSHOTS }
```

```bash
UPDATE_SCREENSHOTS=1 npm run test:e2e -- capture-screenshots
```
