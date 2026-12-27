import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { estimateDriveSizeMb, TrailSimulator } from '../TrailSimulator';

describe('estimateDriveSizeMb', () => {
  it('returns 0 for non-positive duration', () => {
    expect(estimateDriveSizeMb(0, '720p', false)).toBe(0);
    expect(estimateDriveSizeMb(-5, '1080p', true)).toBe(0);
  });

  it('calculates 720p and 1080p estimates with webcam overhead', () => {
    const base720 = estimateDriveSizeMb(20, '720p', false);
    const cam720 = estimateDriveSizeMb(20, '720p', true);
    const base1080 = estimateDriveSizeMb(20, '1080p', false);

    expect(base720).toBeCloseTo(289.2, 1);
    expect(cam720).toBeCloseTo(base720 * 1.12, 2);
    expect(base1080).toBeGreaterThan(base720);
  });
});

describe('TrailSimulator', () => {
  it('switches presets, adjusts durations and updates Drive folder tree', () => {
    const onStartRecording = vi.fn();
    render(<TrailSimulator onStartRecording={onStartRecording} />);

    // Default preset: Implantação ERP (4 lessons, 20 min total, 289 MB at 720p)
    expect(screen.getByText('20 min')).toBeInTheDocument();
    expect(screen.getByTestId('sim-size-value')).toHaveTextContent('289 MB');
    expect(screen.getByText('01-cadastro-de-clientes.mp4')).toBeInTheDocument();

    // Switch to Suporte N1 (3 lessons, 9 min total)
    fireEvent.click(screen.getByRole('button', { name: 'Suporte N1' }));
    expect(screen.getByText('9 min')).toBeInTheDocument();
    expect(screen.getByText('01-reset-de-acesso-e-senha.mp4')).toBeInTheDocument();

    // Adjust first lesson +1 min
    fireEvent.click(
      screen.getByRole('button', { name: 'Adicionar 1 minuto em Reset de acesso e senha' }),
    );
    expect(screen.getByText('10 min')).toBeInTheDocument();

    // Switch to 1080p and enable webcam
    fireEvent.click(screen.getByRole('button', { name: /1080p Full HD/i }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Webcam circular/i }));
    expect(screen.getByTestId('sim-capacity').textContent).toMatch(/trilhas como esta em 15 GB/i);

    // Quick add a lesson
    fireEvent.click(screen.getByRole('button', { name: /\+ Dúvidas frequentes/i }));
    expect(screen.getByText('14 min')).toBeInTheDocument();
    expect(screen.getByText('04-duvidas-frequentes.mp4')).toBeInTheDocument();

    // Trigger CTA
    fireEvent.click(screen.getByRole('button', { name: /Começar a gravar essa trilha/i }));
    expect(onStartRecording).toHaveBeenCalledTimes(1);
  });
});
