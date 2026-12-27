import { useMemo, useState } from 'react';
import { ArrowRight, Camera, Film, Folder, FolderOpen, HardDrive, Minus, Plus, X } from 'lucide-react';

export interface LessonDraft {
  readonly id: string;
  readonly title: string;
  readonly minutes: number;
}

export interface SimulatorPreset {
  readonly id: 'erp' | 'suporte' | 'onboarding' | 'comercial';
  readonly label: string;
  readonly folderName: string;
  readonly lessons: readonly LessonDraft[];
}

const DEFAULT_PRESET: SimulatorPreset = {
  id: 'erp',
  label: 'Implantação ERP',
  folderName: 'Implantação ERP',
  lessons: [
    { id: 'erp-1', title: 'Cadastro de clientes', minutes: 4 },
    { id: 'erp-2', title: 'Pedido de venda', minutes: 6 },
    { id: 'erp-3', title: 'Emissão de NF-e', minutes: 5 },
    { id: 'erp-4', title: 'Fechamento financeiro', minutes: 5 },
  ],
};

export const SIMULATOR_PRESETS: readonly SimulatorPreset[] = [
  DEFAULT_PRESET,
  {
    id: 'suporte',
    label: 'Suporte N1',
    folderName: 'Suporte N1',
    lessons: [
      { id: 'sup-1', title: 'Reset de acesso e senha', minutes: 2 },
      { id: 'sup-2', title: 'Configuração de impressora', minutes: 4 },
      { id: 'sup-3', title: 'Abertura de chamado', minutes: 3 },
    ],
  },
  {
    id: 'onboarding',
    label: 'Onboarding Cliente',
    folderName: 'Onboarding Cliente',
    lessons: [
      { id: 'onb-1', title: 'Primeiro acesso', minutes: 3 },
      { id: 'onb-2', title: 'Painel principal', minutes: 4 },
      { id: 'onb-3', title: 'Permissões de equipe', minutes: 5 },
      { id: 'onb-4', title: 'Relatórios essenciais', minutes: 4 },
    ],
  },
  {
    id: 'comercial',
    label: 'Treinamento Comercial',
    folderName: 'Treinamento Comercial',
    lessons: [
      { id: 'com-1', title: 'Funil de oportunidades', minutes: 5 },
      { id: 'com-2', title: 'Proposta em PDF', minutes: 4 },
      { id: 'com-3', title: 'Follow-up semanal', minutes: 3 },
    ],
  },
] as const;

const QUICK_ADD_LESSONS: readonly { readonly id: string; readonly title: string; readonly minutes: number }[] = [
  { id: 'qa-chamado', title: 'Abertura de chamado', minutes: 3 },
  { id: 'qa-nfe', title: 'Emissão de NF-e', minutes: 5 },
  { id: 'qa-caixa', title: 'Fechamento de caixa', minutes: 6 },
  { id: 'qa-faq', title: 'Dúvidas frequentes', minutes: 4 },
];

const DRIVE_FREE_MB = 15 * 1024;
const AUDIO_MBPS = 0.128;

export function estimateDriveSizeMb(
  totalMinutes: number,
  profile: '720p' | '1080p',
  includeCamera: boolean,
): number {
  if (totalMinutes <= 0) return 0;
  const videoMbps = profile === '1080p' ? 3.2 : 1.8;
  const rawMb = ((videoMbps + AUDIO_MBPS) * 1000) / 8 / 1000 * 60 * totalMinutes;
  return includeCamera ? rawMb * 1.12 : rawMb;
}

function formatEstimatedSize(mb: number): string {
  if (mb >= 1024) {
    return `${(mb / 1024).toFixed(2).replace('.', ',')} GB`;
  }
  return `${Math.round(mb)} MB`;
}

function slugFileSegment(title: string): string {
  return title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32) || 'aula';
}

interface TrailSimulatorProps {
  readonly onStartRecording: () => void;
}

export function TrailSimulator({ onStartRecording }: TrailSimulatorProps) {
  const [presetId, setPresetId] = useState<SimulatorPreset['id']>('erp');
  const [lessons, setLessons] = useState<LessonDraft[]>(() =>
    DEFAULT_PRESET.lessons.map((item) => ({ ...item })),
  );
  const [profile, setProfile] = useState<'720p' | '1080p'>('720p');
  const [includeCamera, setIncludeCamera] = useState(false);

  const activePreset = useMemo(
    () => SIMULATOR_PRESETS.find((p) => p.id === presetId) ?? DEFAULT_PRESET,
    [presetId],
  );

  const totalMinutes = useMemo(
    () => lessons.reduce((sum, lesson) => sum + lesson.minutes, 0),
    [lessons],
  );

  const estimatedMb = useMemo(
    () => estimateDriveSizeMb(totalMinutes, profile, includeCamera),
    [totalMinutes, profile, includeCamera],
  );

  const usedPercent = Math.min(100, (estimatedMb / DRIVE_FREE_MB) * 100);
  const tracksInFreeDrive = estimatedMb > 0 ? Math.floor(DRIVE_FREE_MB / estimatedMb) : 0;

  const handleSelectPreset = (preset: SimulatorPreset) => {
    setPresetId(preset.id);
    setLessons(preset.lessons.map((item) => ({ ...item })));
  };

  const handleAdjustMinutes = (index: number, delta: -1 | 1) => {
    setLessons((prev) =>
      prev.map((item, idx) =>
        idx === index
          ? { ...item, minutes: Math.min(30, Math.max(1, item.minutes + delta)) }
          : item,
      ),
    );
  };

  const handleRemoveLesson = (index: number) => {
    setLessons((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleQuickAdd = (opt: { readonly id: string; readonly title: string; readonly minutes: number }) => {
    setLessons((prev) => {
      const existingIdx = prev.findIndex((item) => item.title === opt.title);
      if (existingIdx >= 0) {
        return prev.map((item, idx) =>
          idx === existingIdx
            ? { ...item, minutes: Math.min(30, item.minutes + opt.minutes) }
            : item,
        );
      }
      return [...prev, { id: `${opt.id}-${Date.now()}`, title: opt.title, minutes: opt.minutes }];
    });
  };

  return (
    <div className="rk-sim">
      <div className="rk-sim__left">
        <div className="rk-sim__presets" role="group" aria-label="Modelos de trilha">
          {SIMULATOR_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className={`rk-sim__preset ${preset.id === presetId ? 'is-active' : ''}`}
              aria-pressed={preset.id === presetId}
              onClick={() => handleSelectPreset(preset)}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="rk-sim__quality">
          <div className="rk-sim__seg" role="group" aria-label="Qualidade de gravação">
            <button
              type="button"
              className={profile === '720p' ? 'is-active' : ''}
              aria-pressed={profile === '720p'}
              onClick={() => setProfile('720p')}
            >
              720p ERP (~1,8 Mbps)
            </button>
            <button
              type="button"
              className={profile === '1080p' ? 'is-active' : ''}
              aria-pressed={profile === '1080p'}
              onClick={() => setProfile('1080p')}
            >
              1080p Full HD (~3,2 Mbps)
            </button>
          </div>
          <label className="rk-sim__cam">
            <input
              type="checkbox"
              className="rk-switch"
              checked={includeCamera}
              onChange={(e) => setIncludeCamera(e.target.checked)}
            />
            <span className="rk-sim__cam-label">
              <Camera size={15} aria-hidden="true" />
              <span>Webcam circular (+12%)</span>
            </span>
          </label>
        </div>

        <div className="rk-sim__rows" aria-live="polite">
          {lessons.length === 0 ? (
            <div className="rk-sim__empty">
              Sua trilha está vazia. Escolha um modelo acima ou adicione uma aula rápida abaixo.
            </div>
          ) : (
            lessons.map((lesson, index) => {
              const lessonMb = estimateDriveSizeMb(lesson.minutes, profile, includeCamera);
              return (
                <div key={lesson.id} className="rk-sim-row">
                  <div className="rk-sim-row__meta">
                    <strong>
                      <span className="rk-sim-row__idx">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      {lesson.title}
                    </strong>
                    <span>~{formatEstimatedSize(lessonMb)} estimados no Drive</span>
                  </div>
                  <div className="rk-stepper">
                    <button
                      type="button"
                      className="rk-step-btn"
                      aria-label={`Diminuir 1 minuto de ${lesson.title}`}
                      disabled={lesson.minutes <= 1}
                      onClick={() => handleAdjustMinutes(index, -1)}
                    >
                      <Minus size={14} aria-hidden="true" />
                    </button>
                    <span className="rk-step-val">{lesson.minutes} min</span>
                    <button
                      type="button"
                      className="rk-step-btn"
                      aria-label={`Adicionar 1 minuto em ${lesson.title}`}
                      disabled={lesson.minutes >= 30}
                      onClick={() => handleAdjustMinutes(index, 1)}
                    >
                      <Plus size={14} aria-hidden="true" />
                    </button>
                  </div>
                  <button
                    type="button"
                    className="rk-sim-rm"
                    aria-label={`Remover ${lesson.title}`}
                    onClick={() => handleRemoveLesson(index)}
                  >
                    <X size={15} aria-hidden="true" />
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div className="rk-sim__add">
          <span className="rk-sim__add-lbl">Adicionar aula rápida:</span>
          <div className="rk-sim__chips">
            {QUICK_ADD_LESSONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className="rk-chip-add"
                onClick={() => handleQuickAdd(opt)}
              >
                + {opt.title} ({opt.minutes} min)
              </button>
            ))}
          </div>
        </div>
      </div>

      <aside className="rk-sim__panel" aria-label="Resumo estimado da trilha no Google Drive">
        <div className="rk-sim__panel-top">
          <span>
            <HardDrive size={14} aria-hidden="true" />
            ESTIMATIVA NO GOOGLE DRIVE
          </span>
          <span className="rk-sim__pill">{totalMinutes} min</span>
        </div>

        <div className="rk-sim__size">
          <strong data-testid="sim-size-value">{formatEstimatedSize(estimatedMb)}</strong>
          <span>
            {lessons.length} {lessons.length === 1 ? 'aula' : 'aulas'} · {profile}
            {includeCamera ? ' + webcam' : ''}
          </span>
        </div>

        <div className="rk-sim__meter">
          <div className="rk-sim__meter-row">
            <span>Ocupação sobre 15 GB gratuitos</span>
            <strong>{usedPercent < 1 && estimatedMb > 0 ? '< 1%' : `${usedPercent.toFixed(1).replace('.', ',')}%`}</strong>
          </div>
          <div className="rk-sim__track" aria-hidden="true">
            <div className="rk-sim__fill" style={{ width: `${Math.max(estimatedMb > 0 ? 2 : 0, usedPercent)}%` }} />
          </div>
          <p className="rk-sim__capacity" data-testid="sim-capacity">
            {tracksInFreeDrive > 0
              ? `Cabem ~${tracksInFreeDrive} ${tracksInFreeDrive === 1 ? 'trilha' : 'trilhas'} como esta em 15 GB gratuitos.`
              : 'Adicione pelo menos uma aula para estimar a capacidade.'}
          </p>
        </div>

        <div className="rk-sim__tree" aria-label="Estrutura de pastas no Google Drive">
          <div className="rk-sim__tree-head">Estrutura gerada no seu Drive</div>
          <ul>
            <li className="rk-tree-root">
              <FolderOpen size={14} aria-hidden="true" />
              <span>Meu Drive / Rekfy</span>
            </li>
            <li className="rk-tree-folder">
              <Folder size={14} aria-hidden="true" />
              <span>{activePreset.folderName}</span>
            </li>
            {lessons.length === 0 ? (
              <li className="rk-tree-file rk-tree-file--empty">
                <span>Nenhuma aula selecionada</span>
              </li>
            ) : (
              lessons.map((lesson, index) => (
                <li key={lesson.id} className="rk-tree-file">
                  <Film size={13} aria-hidden="true" />
                  <span>
                    {String(index + 1).padStart(2, '0')}-{slugFileSegment(lesson.title)}.mp4
                  </span>
                </li>
              ))
            )}
          </ul>
        </div>

        <button
          type="button"
          className="rk-btn rk-btn--light rk-btn--full rk-sim__cta"
          onClick={onStartRecording}
        >
          <span>Começar a gravar essa trilha</span>
          <ArrowRight size={17} aria-hidden="true" />
        </button>
      </aside>
    </div>
  );
}
