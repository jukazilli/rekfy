# ADR 008 — Qualidade e entrega por gates
Status: Proposto | 26/12/2026

## Contexto
Código aberto não é automaticamente seguro ou adequado à proposta. O responsável deseja autorizar a execução.

## Decisão
Primeiro documentação no Git; somente após autorização, PoC isolada dos candidatos. Avaliar e registrar resultados/commit upstream, atualizar ADR 001, produzir protótipo navegável e pedir aprovação antes da implementação. Depois desenvolver em incrementos testáveis, com revisão de licença, dependências, testes unitários/integrados/E2E e testes manuais em dispositivos reais. Infra e deploy somente nos gates apropriados. Não publicar mocks como recursos funcionais.

## Alternativas
Clonar e lançar imediatamente (rejeitada por risco e falta de evidência); prototipar tudo sem testar motor (risco de desenhar recursos inviáveis).

## Consequências e validação
Critérios no [plano de execução](../EXECUTION.md). Evidência por versão e ambiente, caminho feliz/triste, regressão de dados/autorização, teste de upload e reprodução, validação de custo e rollback. Se qualquer critério crítico falhar, registrar causa, ajustar decisão e revalidar antes de lançar.
