import { CircleDot, FolderOpen, Link2, Monitor } from 'lucide-react';

interface LandingViewProps {
  readonly onNavigate: (path: string) => void;
}

export function LandingView({ onNavigate }: LandingViewProps) {
  return (
    <section className="rk-landing">
      <div className="rk-hero">
        <div>
          <div className="rk-eyebrow">Gravador de tela online</div>
          <h1 className="rk-hero-title">
            Explique uma vez.
            <br />
            <span>Compartilhe sempre.</span>
          </h1>
          <p className="rk-hero-copy">
            Grave sua tela, organize treinamentos em trilhas e envie um link direto para seus
            clientes. Seus vídeos ficam exclusivamente no seu Google Drive.
          </p>
          <div className="rk-row">
            <button
              type="button"
              className="rk-btn rk-btn--primary"
              onClick={() => onNavigate('/gravar')}
            >
              <CircleDot size={16} aria-hidden="true" />
              <span>Começar a gravar</span>
            </button>
            <button
              type="button"
              className="rk-btn rk-btn--outline"
              onClick={() => onNavigate('/inicio')}
            >
              <span>Abrir meu espaço</span>
            </button>
          </div>
          <p className="rk-hero-note">
            Sem instalação · Gravação e download local sem precisar criar conta · Acesso ao Google
            Drive limitado apenas aos arquivos criados pela Rekfy (<code>drive.file</code>).
          </p>
        </div>

        <div className="rk-hero-preview" aria-hidden="true">
          <div className="rk-hero-preview-bar">
            <span />
            <span />
            <span />
            <em>ERP · Treinamento</em>
          </div>
          <div className="rk-mock-erp">
            <div className="rk-mock-erp-aside">
              <strong>atlas / ERP</strong>
              <span>Visão geral</span>
              <span>Clientes</span>
              <span>Vendas</span>
              <span>Financeiro</span>
            </div>
            <div className="rk-mock-erp-main">
              <div className="rk-mock-erp-head">
                <strong>Pedidos de venda</strong>
                <span>+ Novo</span>
              </div>
              <div className="rk-mock-erp-table">
                <b>Cliente</b>
                <b>Pedido</b>
                <b>Situação</b>
                <span>Empresa Aurora</span>
                <span>00481</span>
                <span>Ativo</span>
                <span className="rk-mock-highlight">Comercial Beta</span>
                <span>00483</span>
                <span>Pendente</span>
                <span>Loja Central</span>
                <span>00484</span>
                <span>Ativo</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="rk-feature-strip">
        <div className="rk-feature-item">
          <span className="rk-feature-icon">
            <Monitor size={19} aria-hidden="true" />
          </span>
          <h3>Grave no navegador</h3>
          <p className="rk-sub">Tela, janela ou aba com microfone, áudio da fonte e webcam opcionais.</p>
        </div>
        <div className="rk-feature-item">
          <span className="rk-feature-icon">
            <FolderOpen size={19} aria-hidden="true" />
          </span>
          <h3>Organize por trilhas</h3>
          <p className="rk-sub">
            Cada trilha corresponde a uma subpasta em <strong>Meu Drive / Rekfy</strong>.
          </p>
        </div>
        <div className="rk-feature-item">
          <span className="rk-feature-icon">
            <Link2 size={19} aria-hidden="true" />
          </span>
          <h3>Envie um único link</h3>
          <p className="rk-sub">
            Seu cliente assiste sem cadastro quando houver acesso, em player limpo e sem anúncios.
          </p>
        </div>
      </div>
    </section>
  );
}
