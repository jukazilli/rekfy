# Rekfy

Gravador de tela web da Satortenet, voltado a suporte técnico, implantação, TI e treinamento de clientes.

**Endereço planejado:** `rekfy.satortenet.com` (ainda não publicado).  
**Fase:** discovery v1.1 aprovado; PoC de motor executada parcialmente (fontes sintéticas e navegador headless); validação real/Drive pendente; protótipo navegável v01 pronto para revisão. Implementação do produto continua aguardando aprovação.

## Continuidade com Gemini
- [Passagem de contexto e plano de retomada](docs/HANDOFF.md)
- [Instruções para o agente](GEMINI.md)

## Documentação
- [Discovery e escopo do MVP](docs/DISCOVERY.md)
- [Índice de decisões de arquitetura (ADRs)](docs/adr/README.md)
- [Plano de execução e critérios de aceite](docs/EXECUTION.md)
- [Especificação de fluxos e UX](docs/UX-FLOWS.md)
- [PoC técnica — resultados e recomendação](docs/poc/RECORDER-POC.md)
- [Protótipo navegável v01 e roteiro de aceite](docs/design/prototypes/rekfy/v01/README.md)

## Princípios
- Uma ferramenta principal, sem instalação e sem login obrigatório para gravar ou baixar.
- Reutilizar código aberto após validação de funcionamento, licenças e dependências.
- Privacidade por padrão; nenhum vídeo enviado sem ação explícita. A Rekfy não hospeda, retransmite ou transcodifica vídeo: Google Drive do proprietário é a custódia única.
- Trilhas do criador correspondem a subpastas no Drive; playlists do espectador são referências pessoais, não cópias.
- Identidade visual própria, Poppins, editorial e baixa densidade.
- Monetização inicial via AdSense em páginas públicas e blog; sem anúncios no gravador ou player.

**Gate de execução:** autorização dada para a prova de conceito isolada e protótipo de UX, não para importar código de terceiros na aplicação, configurar produção ou implementar o produto definitivo. O motor foi testado com fontes sintéticas; captura real, Drive e aceite do protótipo pelo responsável ainda precisam de validação.
