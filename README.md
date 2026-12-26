# Rekfy

Gravador de tela web da Satortenet, voltado a suporte técnico, implantação, TI e treinamento de clientes.

**Endereço planejado:** `rekfy.satortenet.com` (ainda não publicado).  
**Fase:** discovery v1.1 aprovado quanto à infraestrutura e custódia; implementação aguardando autorização do responsável.

## Documentação
- [Discovery e escopo do MVP](docs/DISCOVERY.md)
- [Índice de decisões de arquitetura (ADRs)](docs/adr/README.md)
- [Plano de execução e critérios de aceite](docs/EXECUTION.md)
- [Especificação de fluxos e UX](docs/UX-FLOWS.md)

## Princípios
- Uma ferramenta principal, sem instalação e sem login obrigatório para gravar ou baixar.
- Reutilizar código aberto após validação de funcionamento, licenças e dependências.
- Privacidade por padrão; nenhum vídeo enviado sem ação explícita. A Rekfy não hospeda, retransmite ou transcodifica vídeo: Google Drive do proprietário é a custódia única.
- Trilhas do criador correspondem a subpastas no Drive; playlists do espectador são referências pessoais, não cópias.
- Identidade visual própria, Poppins, editorial e baixa densidade.
- Monetização inicial via AdSense em páginas públicas e blog; sem anúncios no gravador ou player.

**Gate de execução:** nenhuma importação de código de terceiros, configuração de infraestrutura, deploy ou implementação antes de autorização explícita do responsável. Depois disso, começar pela prova de conceito; a escolha da base é condicional aos testes.
