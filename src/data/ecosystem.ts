export const HUB_URL = 'https://satortenet.com';
export const ACCOUNT_URL = 'https://account.satortenet.com';

export type EcosystemIconKey = 'globe' | 'clock' | 'dumbbell' | 'link' | 'flag';

export interface EcosystemTool {
  readonly id: 'hub' | 'tic' | 'myfitpenpal' | 'linka' | 'festi';
  readonly name: string;
  readonly shortLabel: string;
  readonly description: string;
  readonly url: string | null;
  readonly accentColor: string;
  readonly icon: EcosystemIconKey;
  readonly comingSoon: boolean;
}

/**
 * Alinhado com c:\projetos\7venbox\packages\auth-core\src\products.ts
 * para manter links e descrições coerentes com o catálogo central Satortenet.
 */
export const SATORTENET_TOOLS: readonly EcosystemTool[] = [
  {
    id: 'hub',
    name: 'Satortenet',
    shortLabel: 'Hub central',
    description: 'Catálogo de ferramentas leves, privadas e conectadas por uma única conta.',
    url: HUB_URL,
    accentColor: '#182638',
    icon: 'globe',
    comingSoon: false,
  },
  {
    id: 'tic',
    name: 'Tic',
    shortLabel: 'Tempo e equipes',
    description: 'Horas trabalhadas, dias úteis, prazos, capacidade e escalas de equipe.',
    url: 'https://tic.satortenet.com',
    accentColor: '#2F5BEA',
    icon: 'clock',
    comingSoon: false,
  },
  {
    id: 'myfitpenpal',
    name: 'MyFitPenPal',
    shortLabel: 'Rotina e saúde',
    description: 'Aplicações, alimentação TACO/TBCA, medidas, treinos e diário privado.',
    url: 'https://sellmyfitpenpal.satortenet.com',
    accentColor: '#2859D6',
    icon: 'dumbbell',
    comingSoon: false,
  },
  {
    id: 'linka',
    name: 'Linka',
    shortLabel: 'Links e QR Code',
    description: 'Reúna seus links, gere QR Codes e compartilhe com facilidade.',
    url: null,
    accentColor: '#12805C',
    icon: 'link',
    comingSoon: true,
  },
  {
    id: 'festi',
    name: 'Festi',
    shortLabel: 'Eventos',
    description: 'Planeje do convite ao grande dia, sem perder nada pelo caminho.',
    url: null,
    accentColor: '#7446D6',
    icon: 'flag',
    comingSoon: true,
  },
] as const;
