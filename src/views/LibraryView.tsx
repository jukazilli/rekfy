import { useState } from 'react';
import {
  Bookmark,
  ExternalLink,
  FolderPlus,
  LogIn,
  Pencil,
  Trash2,
} from 'lucide-react';
import {
  rekfyApi,
  type AuthState,
  type LibraryPlaylist,
  type PlaylistItemRecord,
} from '../api/rekfyApi';
import { Modal } from '../components/Modal';

interface LibraryViewProps {
  readonly auth: AuthState;
  readonly playlists: readonly LibraryPlaylist[];
  readonly onRefresh: () => Promise<void>;
  readonly onNavigate: (path: string) => void;
}

export function LibraryView({ auth, playlists, onRefresh, onNavigate }: LibraryViewProps) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const [newPlOpen, setNewPlOpen] = useState(false);
  const [newPlTitle, setNewPlTitle] = useState('');

  const [aliasTarget, setAliasTarget] = useState<PlaylistItemRecord | null>(null);
  const [aliasVal, setAliasVal] = useState('');

  const handleCreatePlaylist = async () => {
    const clean = newPlTitle.trim();
    if (!clean) return;
    setBusy(true);
    try {
      await rekfyApi.createPlaylist(clean);
      setNewPlTitle('');
      setNewPlOpen(false);
      await onRefresh();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Falha ao criar playlist.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeletePlaylist = async (id: string) => {
    setBusy(true);
    try {
      await rekfyApi.deletePlaylist(id);
      await onRefresh();
      setNotice('Playlist removida. Nenhum arquivo do Google Drive foi alterado.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Falha ao remover playlist.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveAlias = async () => {
    if (!aliasTarget) return;
    setBusy(true);
    try {
      await rekfyApi.updatePlaylistItem(aliasTarget.playlistId, aliasTarget.id, {
        alias: aliasVal.trim() || null,
      });
      setAliasTarget(null);
      await onRefresh();
      setNotice('Nome pessoal atualizado (sem alterar o vídeo original).');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Falha ao salvar nome.');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveItem = async (item: PlaylistItemRecord) => {
    setBusy(true);
    try {
      await rekfyApi.deletePlaylistItem(item.playlistId, item.id);
      await onRefresh();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Falha ao remover referência.');
    } finally {
      setBusy(false);
    }
  };

  if (!auth.authenticated) {
    return (
      <div className="rk-empty">
        <Bookmark size={32} aria-hidden="true" />
        <p>Entre na sua conta Satortenet para salvar treinamentos e organizar playlists pessoais.</p>
        <a className="rk-btn rk-btn--primary" href={rekfyApi.loginUrl('/biblioteca')}>
          <LogIn size={15} aria-hidden="true" />
          <span>Entrar na Satortenet</span>
        </a>
      </div>
    );
  }

  return (
    <div className="rk-stack">
      <div className="rk-page-head" style={{ marginBottom: 4 }}>
        <div>
          <h1>Minha biblioteca</h1>
          <p className="rk-sub">
            Referências pessoais a vídeos e trilhas recebidas (sem criar cópias no Google Drive).
          </p>
        </div>
        <button type="button" className="rk-btn rk-btn--outline" onClick={() => setNewPlOpen(true)}>
          <FolderPlus size={15} aria-hidden="true" />
          <span>Nova playlist</span>
        </button>
      </div>

      {notice && (
        <div className="rk-alert rk-alert--info" role="status">
          {notice}
        </div>
      )}

      {playlists.length === 0 ? (
        <div className="rk-empty">
          <Bookmark size={28} aria-hidden="true" />
          <p>
            Você ainda não salvou nenhum treinamento. Ao abrir um link compartilhado, clique em{' '}
            <strong>Salvar trilha</strong> ou <strong>Salvar vídeo</strong>.
          </p>
        </div>
      ) : (
        playlists.map((pl) => (
          <section key={pl.id} className="rk-card">
            <div className="rk-between">
              <div>
                <h2>{pl.title}</h2>
                <span className="rk-small-muted">{pl.items.length} referência(s)</span>
              </div>
              <button
                type="button"
                className="rk-icon-btn rk-icon-btn--danger"
                aria-label="Excluir playlist"
                disabled={busy}
                onClick={() => void handleDeletePlaylist(pl.id)}
              >
                <Trash2 size={16} aria-hidden="true" />
              </button>
            </div>
            {pl.items.length === 0 ? (
              <p className="rk-sub">Playlist vazia.</p>
            ) : (
              <div className="rk-list">
                {pl.items.map((item) => (
                  <div key={item.id} className="rk-list-row">
                    <span className="rk-pill">
                      {item.targetKind === 'trail_share' ? 'Trilha' : 'Vídeo'}
                    </span>
                    <div className="rk-list-meta">
                      <strong>{item.alias || item.resolvedTitle || 'Treinamento salvo'}</strong>
                      <span className="rk-small-muted">
                        {item.shareActive ? 'Disponível' : 'Link desativado ou indisponível'}
                      </span>
                    </div>
                    <div className="rk-row">
                      {item.shareToken && item.shareActive && (
                        <button
                          type="button"
                          className="rk-btn rk-btn--outline"
                          onClick={() =>
                            onNavigate(
                              `/${item.targetKind === 'trail_share' ? 't' : 'v'}/${item.shareToken}`,
                            )
                          }
                        >
                          <ExternalLink size={14} aria-hidden="true" />
                          <span>Assistir</span>
                        </button>
                      )}
                      <button
                        type="button"
                        className="rk-icon-btn"
                        aria-label="Editar nome pessoal"
                        onClick={() => {
                          setAliasTarget(item);
                          setAliasVal(item.alias || item.resolvedTitle || '');
                        }}
                      >
                        <Pencil size={15} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="rk-icon-btn rk-icon-btn--danger"
                        aria-label="Remover referência"
                        disabled={busy}
                        onClick={() => void handleRemoveItem(item)}
                      >
                        <Trash2 size={15} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        ))
      )}

      {newPlOpen && (
        <Modal
          title="Nova playlist"
          onClose={() => setNewPlOpen(false)}
          footer={
            <>
              <button type="button" className="rk-btn rk-btn--outline" onClick={() => setNewPlOpen(false)}>
                Cancelar
              </button>
              <button
                type="button"
                className="rk-btn rk-btn--primary"
                disabled={busy || !newPlTitle.trim()}
                onClick={() => void handleCreatePlaylist()}
              >
                Criar
              </button>
            </>
          }
        >
          <label className="rk-field">
            <span>Nome da playlist</span>
            <input
              className="rk-input"
              value={newPlTitle}
              onChange={(e) => setNewPlTitle(e.target.value)}
            />
          </label>
        </Modal>
      )}

      {aliasTarget && (
        <Modal
          title="Editar nome pessoal"
          onClose={() => setAliasTarget(null)}
          footer={
            <>
              <button type="button" className="rk-btn rk-btn--outline" onClick={() => setAliasTarget(null)}>
                Cancelar
              </button>
              <button type="button" className="rk-btn rk-btn--primary" disabled={busy} onClick={() => void handleSaveAlias()}>
                Salvar
              </button>
            </>
          }
        >
          <label className="rk-field">
            <span>Nome na sua biblioteca</span>
            <input
              className="rk-input"
              value={aliasVal}
              onChange={(e) => setAliasVal(e.target.value)}
            />
          </label>
          <p className="rk-sub">Não altera o título original do vídeo ou trilha.</p>
        </Modal>
      )}
    </div>
  );
}
