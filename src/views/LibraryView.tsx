import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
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

  const [renamePlTarget, setRenamePlTarget] = useState<LibraryPlaylist | null>(null);
  const [renamePlTitle, setRenamePlTitle] = useState('');
  const [deletePlTarget, setDeletePlTarget] = useState<LibraryPlaylist | null>(null);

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

  const handleRenamePlaylist = async () => {
    const clean = renamePlTitle.trim();
    if (!renamePlTarget || !clean) return;
    setBusy(true);
    try {
      await rekfyApi.renamePlaylist(renamePlTarget.id, clean);
      setRenamePlTarget(null);
      await onRefresh();
      setNotice('Playlist renomeada.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Falha ao renomear playlist.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeletePlaylist = async () => {
    if (!deletePlTarget) return;
    setBusy(true);
    try {
      await rekfyApi.deletePlaylist(deletePlTarget.id);
      setDeletePlTarget(null);
      await onRefresh();
      setNotice('Playlist removida. Nenhum arquivo do Google Drive foi alterado.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Falha ao remover playlist.');
    } finally {
      setBusy(false);
    }
  };

  const handleReorderItem = async (
    playlist: LibraryPlaylist,
    index: number,
    delta: -1 | 1,
  ) => {
    const swapIdx = index + delta;
    if (swapIdx < 0 || swapIdx >= playlist.items.length) return;
    const reordered = [...playlist.items];
    const [moved] = reordered.splice(index, 1);
    if (!moved) return;
    reordered.splice(swapIdx, 0, moved);
    setBusy(true);
    try {
      await Promise.all(
        reordered.map((it, pos) =>
          rekfyApi.updatePlaylistItem(playlist.id, it.id, { position: pos }),
        ),
      );
      await onRefresh();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Falha ao reordenar itens.');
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
              <div className="rk-row">
                <button
                  type="button"
                  className="rk-icon-btn"
                  aria-label="Renomear playlist"
                  disabled={busy}
                  onClick={() => {
                    setRenamePlTarget(pl);
                    setRenamePlTitle(pl.title);
                  }}
                >
                  <Pencil size={15} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="rk-icon-btn rk-icon-btn--danger"
                  aria-label="Excluir playlist"
                  disabled={busy}
                  onClick={() => setDeletePlTarget(pl)}
                >
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </div>
            </div>
            {pl.items.length === 0 ? (
              <p className="rk-sub">Playlist vazia.</p>
            ) : (
              <div className="rk-list">
                {pl.items.map((item, idx) => (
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
                      {item.shareActive && (
                        <button
                          type="button"
                          className="rk-btn rk-btn--outline"
                          onClick={() => onNavigate(`/biblioteca/assistir/${item.id}`)}
                        >
                          <ExternalLink size={14} aria-hidden="true" />
                          <span>Assistir</span>
                        </button>
                      )}
                      <button
                        type="button"
                        className="rk-icon-btn"
                        aria-label="Mover item acima"
                        disabled={busy || idx === 0}
                        onClick={() => void handleReorderItem(pl, idx, -1)}
                      >
                        <ArrowUp size={15} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="rk-icon-btn"
                        aria-label="Mover item abaixo"
                        disabled={busy || idx === pl.items.length - 1}
                        onClick={() => void handleReorderItem(pl, idx, 1)}
                      >
                        <ArrowDown size={15} aria-hidden="true" />
                      </button>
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

      {renamePlTarget && (
        <Modal
          title="Renomear playlist"
          onClose={() => setRenamePlTarget(null)}
          footer={
            <>
              <button
                type="button"
                className="rk-btn rk-btn--outline"
                onClick={() => setRenamePlTarget(null)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="rk-btn rk-btn--primary"
                disabled={busy || !renamePlTitle.trim()}
                onClick={() => void handleRenamePlaylist()}
              >
                Salvar
              </button>
            </>
          }
        >
          <label className="rk-field">
            <span>Novo nome da playlist</span>
            <input
              className="rk-input"
              value={renamePlTitle}
              onChange={(e) => setRenamePlTitle(e.target.value)}
            />
          </label>
        </Modal>
      )}

      {deletePlTarget && (
        <Modal
          title="Excluir playlist?"
          onClose={() => setDeletePlTarget(null)}
          footer={
            <>
              <button
                type="button"
                className="rk-btn rk-btn--outline"
                onClick={() => setDeletePlTarget(null)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="rk-btn rk-btn--danger"
                disabled={busy}
                onClick={() => void handleDeletePlaylist()}
              >
                Confirmar exclusão
              </button>
            </>
          }
        >
          <p className="rk-sub">
            A playlist <strong>{deletePlTarget.title}</strong> e suas referências serão removidas
            da Rekfy. Nenhum arquivo do Google Drive será alterado.
          </p>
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
