# ADR 001 — Reutilizar código aberto seletivamente
Status: Aprovado pelo responsável em 26/12/2026 | Extração seletiva na Etapa 1

## Contexto
Evitar reinventar a captura/composição de mídia, reduzindo esforço sem herdar serviços desnecessários.

## Decisão
Avaliação inicial: Contrast Recorder (MIT) como base React/TS/Vite; ScreenREC (MIT) como alternativa. Após PoC de 26/12/2026, a recomendação se inverte no motor: ScreenREC useRecording, useMediaStreams, workerStreamCombiner e backgroundRenderer como fontes seletivas, com shell React/TS/Vite próprio (não copiar a UI nem stack Next/Express). Contrast audioMixer/composer como referência e fallback técnico, não misturar dois motores. Adotar a decisão somente após aprovação e validações pendentes. Ver [relatório](../poc/RECORDER-POC.md). Executar ambos isolados e escolher por estabilidade, compatibilidade, legibilidade, memória, manutenção, dependências e custo de adaptação. Importar apenas módulos necessários e adaptar UX própria. Fixar SHA upstream, manter copyright/licença originais e inventário THIRD_PARTY_NOTICES.md, revisar dependências e ativos de terceiros. Não importar marca, screenshots ou serviços de terceiros.

## Alternativas
Criar do zero (mais risco); ScreenREC inteiro (stack e conversão mais complexas); Screenity/Cap (extensão/desktop e copyleft GPL/AGPL); RecordRTC como biblioteca auxiliar, se necessário.

## Consequências e validação
Licença MIT permite uso comercial preservando os avisos. GPL/AGPL não proíbem monetização, mas introduzem obrigações de copyleft; usar apenas como referência funcional neste MVP. Auditoria completa do código e dependências ainda não feita. ScreenREC lock completo possui advisories de segurança (auditoria parcial reportou 5 críticas e 28 altas); não importar stack ou lockfile inteiro. Fixar versões compatíveis atuais, auditar dependências efetivamente adotadas, preservar MIT e verificar ativos/terceiros. Contrato 5 s, persistência de chunks, finalização por evento e liberação de recursos são adaptações obrigatórias. Se nenhum candidato passar, reavaliar arquitetura antes da importação. Ver [discovery](../DISCOVERY.md).
