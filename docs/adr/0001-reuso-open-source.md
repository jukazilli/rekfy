# ADR 001 — Reutilizar código aberto seletivamente
Status: Proposto | 26/12/2026

## Contexto
Evitar reinventar a captura/composição de mídia, reduzindo esforço sem herdar serviços desnecessários.

## Decisão
Avaliar Contrast Recorder (MIT) como base React/TS/Vite; ScreenREC (MIT) como alternativa e fonte de componentes. Executar ambos isolados e escolher por estabilidade, compatibilidade, legibilidade, memória, manutenção, dependências e custo de adaptação. Importar apenas módulos necessários e adaptar UX própria. Fixar SHA upstream, manter copyright/licença originais e inventário THIRD_PARTY_NOTICES.md, revisar dependências e ativos de terceiros. Não importar marca, screenshots ou serviços de terceiros.

## Alternativas
Criar do zero (mais risco); ScreenREC inteiro (stack e conversão mais complexas); Screenity/Cap (extensão/desktop e copyleft GPL/AGPL); RecordRTC como biblioteca auxiliar, se necessário.

## Consequências e validação
Licença MIT permite uso comercial preservando os avisos. GPL/AGPL não proíbem monetização, mas introduzem obrigações de copyleft; usar apenas como referência funcional neste MVP. Auditoria completa do código e dependências ainda não feita. Se nenhum candidato passar, reavaliar arquitetura antes da importação. Ver [discovery](../DISCOVERY.md).
