import { validatePhaseTransition } from './phase-transition';
import type { TeachingPhase } from '../types/db';

describe('validatePhaseTransition', () => {
  it('should return true for same phase (P0_ENGAGE -> P0_ENGAGE)', () => {
    expect(validatePhaseTransition('P0_ENGAGE', 'P0_ENGAGE')).toBe(true);
  });

  it('should return true for same phase (P1_WORLD -> P1_WORLD)', () => {
    expect(validatePhaseTransition('P1_WORLD', 'P1_WORLD')).toBe(true);
  });

  it('should return true for same phase (P2_PRACTICE_LOOP -> P2_PRACTICE_LOOP)', () => {
    expect(validatePhaseTransition('P2_PRACTICE_LOOP', 'P2_PRACTICE_LOOP')).toBe(true);
  });

  it('should return true for P0_ENGAGE -> P1_WORLD (normal progression)', () => {
    expect(validatePhaseTransition('P0_ENGAGE', 'P1_WORLD')).toBe(true);
  });

  it('should return true for P1_WORLD -> P2_PRACTICE_LOOP (normal progression)', () => {
    expect(validatePhaseTransition('P1_WORLD', 'P2_PRACTICE_LOOP')).toBe(true);
  });

  it('should return false for P0_ENGAGE -> P2_PRACTICE_LOOP (skip level)', () => {
    expect(validatePhaseTransition('P0_ENGAGE', 'P2_PRACTICE_LOOP')).toBe(false);
  });

  it('should return false for P2_PRACTICE_LOOP -> P0_ENGAGE (regress)', () => {
    expect(validatePhaseTransition('P2_PRACTICE_LOOP', 'P0_ENGAGE')).toBe(false);
  });

  it('should return false for P2_PRACTICE_LOOP -> P1_WORLD (regress)', () => {
    expect(validatePhaseTransition('P2_PRACTICE_LOOP', 'P1_WORLD')).toBe(false);
  });

  it('should return false for P1_WORLD -> P0_ENGAGE (regress)', () => {
    expect(validatePhaseTransition('P1_WORLD', 'P0_ENGAGE')).toBe(false);
  });

  it('should return false for undefined suggested', () => {
    expect(validatePhaseTransition('P0_ENGAGE', undefined as unknown as TeachingPhase)).toBe(false);
  });

  it('should return false for null suggested', () => {
    expect(validatePhaseTransition('P0_ENGAGE', null as unknown as TeachingPhase)).toBe(false);
  });

  it('should return false for empty string suggested', () => {
    expect(validatePhaseTransition('P0_ENGAGE', '' as unknown as TeachingPhase)).toBe(false);
  });

  it('should return true for same phase (P3_TRAINING -> P3_TRAINING)', () => {
    expect(validatePhaseTransition('P3_TRAINING', 'P3_TRAINING')).toBe(true);
  });

  it('should return true for same phase (P4_REVIEW -> P4_REVIEW)', () => {
    expect(validatePhaseTransition('P4_REVIEW', 'P4_REVIEW')).toBe(true);
  });

  it('should return true for P2_PRACTICE_LOOP -> P3_TRAINING (normal progression)', () => {
    expect(validatePhaseTransition('P2_PRACTICE_LOOP', 'P3_TRAINING')).toBe(true);
  });

  it('should return true for P3_TRAINING -> P4_REVIEW (normal progression)', () => {
    expect(validatePhaseTransition('P3_TRAINING', 'P4_REVIEW')).toBe(true);
  });

  it('should return false for P0_ENGAGE -> P3_TRAINING (skip multiple levels)', () => {
    expect(validatePhaseTransition('P0_ENGAGE', 'P3_TRAINING')).toBe(false);
  });

  it('should return false for P4_REVIEW -> P0_ENGAGE (regress to start)', () => {
    expect(validatePhaseTransition('P4_REVIEW', 'P0_ENGAGE')).toBe(false);
  });

  it('should return true for P4_REVIEW -> P2_PRACTICE_LOOP (next training cycle restart)', () => {
    expect(validatePhaseTransition('P4_REVIEW', 'P2_PRACTICE_LOOP')).toBe(true);
  });

  it('should return false for non-TeachingPhase string suggested', () => {
    expect(validatePhaseTransition('P0_ENGAGE', 'INVALID_PHASE' as unknown as TeachingPhase)).toBe(false);
  });
});
